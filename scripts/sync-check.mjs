/**
 * Multi-device cloud sync checks. Runs the real syncTwoWay() against an
 * in-memory stand-in for Dexie and Supabase.
 */
process.env.VITE_SUPABASE_URL = 'http://sync-check.invalid'
process.env.VITE_SUPABASE_ANON_KEY = 'sync-check-key'

const { db } = await import('../src/db/index.ts')
const { supabase } = await import('../src/services/supabase.ts')
const { syncTwoWay } = await import('../src/services/supabaseSync.ts')

let failures = 0
function eq(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${ok ? '' : `\n        expected ${JSON.stringify(expected)}\n        got      ${JSON.stringify(actual)}`}`)
}

// ---- fake local database -------------------------------------------------
const TABLES = ['accounts', 'categories', 'budgets', 'goals', 'transactions', 'recurring', 'debts', 'drafts', 'meta']
const clone = (v) => structuredClone(v)

function fakeTable(key = 'id') {
  const rows = new Map()
  return {
    toArray: async () => [...rows.values()].map(clone),
    get: async (id) => clone(rows.get(id)),
    put: async (row) => void rows.set(row[key], clone(row)),
    bulkPut: async (list) => list.forEach((row) => rows.set(row[key], clone(row))),
    update: async (id, patch) => void (rows.has(id) && rows.set(id, { ...rows.get(id), ...clone(patch) })),
    delete: async (id) => void rows.delete(id),
    bulkDelete: async (ids) => ids.forEach((id) => rows.delete(id)),
  }
}
const newDevice = () => Object.fromEntries(TABLES.map((t) => [t, fakeTable(t === 'meta' ? 'key' : 'id')]))
function use(device) {
  for (const t of TABLES) Object.defineProperty(db, t, { value: device[t], configurable: true, writable: true })
}
db.transaction = async (...args) => args.at(-1)()

// ---- fake Supabase -------------------------------------------------------
const PAGE_CAP = 1000 // PostgREST's default max rows per response
let cloud = {}
let missingTables = new Set()
const rowKey = (table, r) => (table === 'sync_deletions' ? `${r.table_name}:${r.row_id}` : r.id)

supabase.from = (table) => {
  const filters = []
  let range = [0, PAGE_CAP - 1]
  let action = 'select'
  let payload
  const builder = {
    select: () => builder,
    order: () => builder,
    range: (from, to) => ((range = [from, to]), builder),
    eq: (col, val) => (filters.push((r) => r[col] === val), builder),
    in: (col, vals) => (filters.push((r) => vals.includes(r[col])), builder),
    upsert: (rows) => ((action = 'upsert'), (payload = rows), builder),
    delete: () => ((action = 'delete'), builder),
    then: (resolve, reject) => {
      try {
        if (missingTables.has(table)) {
          return resolve({ data: null, error: { code: 'PGRST205', message: `no table ${table}` } })
        }
        const rows = (cloud[table] ??= new Map())
        if (action === 'upsert') {
          for (const r of payload) rows.set(rowKey(table, r), { ...rows.get(rowKey(table, r)), ...clone(r) })
          return resolve({ data: null, error: null })
        }
        const hits = [...rows.entries()].filter(([, r]) => filters.every((f) => f(r)))
        if (action === 'delete') {
          hits.forEach(([k]) => rows.delete(k))
          return resolve({ data: null, error: null })
        }
        const data = hits.map(([, r]) => clone(r)).slice(range[0], Math.min(range[1] + 1, range[0] + PAGE_CAP))
        return resolve({ data, error: null })
      } catch (e) {
        return reject(e)
      }
    },
  }
  return builder
}
const user = { id: 'user-1' }
supabase.auth.getUser = async () => ({ data: { user }, error: null })
supabase.auth.getSession = async () => ({ data: { session: { user } }, error: null })

// ---- helpers -------------------------------------------------------------
function reset() {
  cloud = {}
  missingTables = new Set()
}
async function sync(device) {
  await new Promise((r) => setTimeout(r, 5)) // keep timestamps strictly ordered
  use(device)
  return syncTwoWay()
}
const stamp = () => new Date().toISOString()
const account = (id, name, balance = 0, type = 'cash') => ({
  id, name, type, balance, currency: 'USD', color: '#000000', archived: false, createdAt: stamp(),
})
const category = (id, name, icon = 'utensils', subcategories = []) => ({
  id, name, kind: 'expense', icon, color: '#000000', sortOrder: 0, subcategories,
})
/** Same effect the transactions store has: write the row and move the balance. */
async function spend(device, id, amount, accountId, categoryId, extra = {}) {
  await device.transactions.put({
    id, type: 'expense', amount, accountId, categoryId, note: '', date: '2026-12-01',
    createdAt: stamp(), updatedAt: stamp(), ...extra,
  })
  const acc = await device.accounts.get(accountId)
  await device.accounts.put({ ...acc, balance: acc.balance - amount })
}
async function unspend(device, id) {
  const tx = await device.transactions.get(id)
  await device.transactions.delete(id)
  const acc = await device.accounts.get(tx.accountId)
  await device.accounts.put({ ...acc, balance: acc.balance + tx.amount })
}
const ids = async (device, table) => (await device[table].toArray()).map((r) => r.id).sort()
const balances = async (device) => (await device.accounts.toArray()).map((a) => a.balance)

/** Two devices holding the same synced data: one account at 10000. */
async function pair() {
  reset()
  const a = newDevice()
  const b = newDevice()
  await a.accounts.put(account('acc', 'Wallet', 10000))
  await a.categories.put(category('cat', 'Groceries'))
  await sync(a)
  await sync(b)
  return [a, b]
}

// ---- 1. deletions --------------------------------------------------------
{
  const [a, b] = await pair()
  await spend(a, 'tx1', 1000, 'acc', 'cat')
  await sync(a)
  await sync(b)
  await unspend(a, 'tx1')
  await sync(a)
  eq('deleted transaction stays deleted on the same device', await ids(a, 'transactions'), [])
  await sync(b)
  eq('deletion reaches the other device', await ids(b, 'transactions'), [])
  eq('balance is restored on the other device', await balances(b), [10000])
  await sync(a)
  eq('deleted transaction does not come back', await ids(a, 'transactions'), [])

  // Restoring a backup brings the row back on purpose.
  await spend(a, 'tx1', 1000, 'acc', 'cat')
  await sync(a)
  await sync(b)
  eq('a restored row is kept and shared again', await ids(b, 'transactions'), ['tx1'])
}
{
  const [a, b] = await pair()
  await a.goals.put({ id: 'g1', name: 'Bike', targetAmount: 1, currentAmount: 0, color: '#000', icon: 'target', createdAt: stamp() })
  await sync(a)
  await sync(b)
  await b.goals.delete('g1')
  await sync(b)
  await sync(a)
  eq('deleted goal is removed everywhere', [await ids(a, 'goals'), await ids(b, 'goals')], [[], []])
}

// ---- 2. balances ---------------------------------------------------------
{
  const [a, b] = await pair()
  await spend(a, 'txa', 1000, 'acc', 'cat')
  await spend(b, 'txb', 500, 'acc', 'cat')
  await sync(a)
  await sync(b)
  const c = newDevice()
  await sync(c)
  eq('new device gets the right balance after two devices spent', await balances(c), [8500])
  await sync(a)
  eq('first device agrees', await balances(a), [8500])
  eq('second device agrees', await balances(b), [8500])
}
{
  const [a, b] = await pair()
  const acc = await a.accounts.get('acc')
  await a.accounts.put({ ...acc, balance: 12000 }) // manual correction
  await spend(b, 'txb', 500, 'acc', 'cat')
  await sync(b)
  await sync(a)
  await sync(b)
  eq('manual balance correction survives the other device spending', [await balances(a), await balances(b)], [[11500], [11500]])
}

// ---- 3. duplicates on a second device ------------------------------------
{
  reset()
  const a = newDevice()
  const b = newDevice()
  await a.accounts.put(account('a-cash', 'Cash'))
  await a.categories.put(category('a-food', 'Food & Drink', 'utensils', [{ id: 'a-sub', name: 'Lunch' }]))
  await a.budgets.put({ id: 'a-bud', categoryId: 'a-food', month: '2026-12', limitAmount: 5000 })
  await sync(a)
  // Second install: same starter rows with different ids, in another language.
  await b.accounts.put(account('b-cash', 'Наличные'))
  await b.categories.put(category('b-food', 'Еда и напитки', 'utensils', [{ id: 'b-sub', name: 'Coffee' }]))
  await b.budgets.put({ id: 'b-bud', categoryId: 'b-food', month: '2026-12', limitAmount: 7000 })
  await spend(b, 'txb', 300, 'b-cash', 'b-food', { subcategoryId: 'b-sub' })
  await b.meta.put({ key: 'lastAccountId', value: 'b-cash' })
  await sync(b)
  eq('starter account is not duplicated', await ids(b, 'accounts'), ['a-cash'])
  eq('starter category is not duplicated', await ids(b, 'categories'), ['a-food'])
  eq('budget is not duplicated', await ids(b, 'budgets'), ['a-bud'])
  const tx = await b.transactions.get('txb')
  eq('transaction is moved to the kept account and category', [tx.accountId, tx.categoryId], ['a-cash', 'a-food'])
  const food = await b.categories.get('a-food')
  eq('subcategories from both devices are kept', food.subcategories.map((s) => s.id), ['a-sub', 'b-sub'])
  eq('balance includes the second device spending', await balances(b), [-300])
  eq('remembered account follows the merge', (await b.meta.get('lastAccountId')).value, 'a-cash')
  await sync(a)
  eq('first device sees no duplicates', [await ids(a, 'accounts'), await ids(a, 'categories')], [['a-cash'], ['a-food']])
}
{
  reset()
  const a = newDevice()
  const b = newDevice()
  await a.accounts.put(account('a-cash', 'Cash', 5000))
  await sync(a)
  await b.accounts.put(account('b-cash', 'Cash', 900))
  await sync(b)
  eq('accounts with different opening money are both kept', await ids(b, 'accounts'), ['a-cash', 'b-cash'])
}

// ---- safety --------------------------------------------------------------
{
  const [a] = await pair()
  for (let i = 0; i < 1100; i++) await spend(a, `t${i}`, 1, 'acc', 'cat')
  await sync(a)
  const c = newDevice()
  await sync(c)
  eq('more than 1000 rows are all downloaded', (await c.transactions.toArray()).length, 1100)
  eq('balance is right with more than 1000 rows', await balances(c), [8900])
}
{
  const [a, b] = await pair()
  cloud = {} // cloud project reset
  await sync(b)
  eq('an emptied cloud never deletes local data', await ids(b, 'accounts'), ['acc'])
  void a
}
{
  reset()
  missingTables = new Set(['sync_deletions'])
  const a = newDevice()
  await a.accounts.put(account('acc', 'Wallet', 100))
  await sync(a)
  eq('sync still works before the database update is applied', cloud.accounts.size, 1)
}

console.log(failures ? `\n${failures} FAILURES` : '\nAll sync checks passed.')
process.exit(failures ? 1 : 0)
