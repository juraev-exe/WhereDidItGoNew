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
    add: async (row) => {
      if (rows.has(row[key])) throw new Error(`duplicate key ${row[key]}`)
      rows.set(row[key], clone(row))
    },
    where: (index) => ({
      equals: (value) => {
        const names = index.replace(/[[\]]/g, '').split('+')
        const wanted = [value].flat()
        const hits = () => [...rows.values()].filter((r) => names.every((n, i) => r[n] === wanted[i])).map(clone)
        return { toArray: async () => hits(), count: async () => hits().length, first: async () => hits()[0] }
      },
    }),
    delete: async (id) => void rows.delete(id),
    clear: async () => rows.clear(),
    bulkAdd: async (list) => list.forEach((row) => rows.set(row[key], clone(row))),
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
let failOn = null // { table, action }: the network drops on this request
let keyedByUser = true // false: a database still keyed by id alone, as before the migration
const rowKey = (table, r) =>
  table === 'sync_deletions' ? `${r.user_id}:${r.table_name}:${r.row_id}` : keyedByUser ? `${r.user_id}:${r.id}` : r.id

/** What Postgres refuses: a conflict target that is no key, or another account's row. */
function upsertError(table, stored, payload, onConflict) {
  if (table === 'sync_deletions') return null
  if (onConflict !== (keyedByUser ? 'user_id,id' : 'id')) {
    return { code: '42P10', message: 'there is no unique or exclusion constraint matching the ON CONFLICT specification' }
  }
  const taken = payload.some((r) => (stored.get(rowKey(table, r))?.user_id ?? r.user_id) !== r.user_id)
  return taken ? { code: '42501', message: `new row violates row-level security policy for table "${table}"` } : null
}

supabase.from = (table) => {
  const filters = []
  let range = [0, PAGE_CAP - 1]
  let action = 'select'
  let payload
  let target
  const builder = {
    select: () => builder,
    order: () => builder,
    range: (from, to) => ((range = [from, to]), builder),
    eq: (col, val) => (filters.push((r) => r[col] === val), builder),
    in: (col, vals) => (filters.push((r) => vals.includes(r[col])), builder),
    upsert: (rows, options) => ((action = 'upsert'), (payload = rows), (target = options?.onConflict), builder),
    delete: () => ((action = 'delete'), builder),
    then: (resolve, reject) => {
      try {
        if (missingTables.has(table)) {
          return resolve({ data: null, error: { code: 'PGRST205', message: `no table ${table}` } })
        }
        if (failOn?.table === table && failOn.action === action) {
          return resolve({ data: null, error: { message: 'network lost' } })
        }
        const rows = (cloud[table] ??= new Map())
        if (action === 'upsert') {
          const refused = upsertError(table, rows, payload, target)
          if (refused) return resolve({ data: null, error: refused })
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
  failOn = null
  keyedByUser = true
  user.id = 'user-1'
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

// ---- interrupted sync ----------------------------------------------------
async function interrupted(device, table, action = 'upsert') {
  failOn = { table, action }
  await sync(device).catch(() => {})
  failOn = null
}
const cloudBalances = () => [...cloud.accounts.values()].map((a) => a.balance)
{
  const [a, b] = await pair()
  await spend(a, 'tx1', 1000, 'acc', 'cat')
  await interrupted(a, 'transactions')
  await sync(a)
  eq('retry after a half-finished upload counts the expense once', [await balances(a), cloudBalances()], [[9000], [9000]])
  await sync(b)
  eq('the other device agrees after the retry', await balances(b), [9000])
}
{
  const [a] = await pair()
  await spend(a, 'tx1', 1000, 'acc', 'cat')
  await interrupted(a, 'transactions')
  await spend(a, 'tx2', 200, 'acc', 'cat')
  await interrupted(a, 'transactions')
  await sync(a)
  eq('two failed attempts in a row still count each expense once', [await balances(a), cloudBalances()], [[8800], [8800]])
}
{
  const [a] = await pair()
  await spend(a, 'tx1', 1000, 'acc', 'cat')
  await sync(a)
  await unspend(a, 'tx1')
  await interrupted(a, 'transactions', 'delete')
  await sync(a)
  eq('a deletion cut off halfway restores the balance once', [await balances(a), cloudBalances()], [[10000], [10000]])
}
{
  const [a, b] = await pair()
  await spend(a, 'tx1', 1000, 'acc', 'cat')
  await interrupted(a, 'accounts') // nothing reached the cloud
  const acc = await b.accounts.get('acc')
  await b.accounts.put({ ...acc, balance: 12000 }) // corrected on the other device meanwhile
  await sync(b)
  await sync(a)
  eq('a failed sync does not undo a later correction from elsewhere', await balances(a), [11000])
}

{
  const [a, b] = await pair()
  await spend(a, 'tx1', 1000, 'acc', 'cat')
  await interrupted(a, 'transactions')
  await sync(b) // sees the half-finished upload
  await sync(a)
  await sync(b)
  eq('a device that synced in between recovers', [await balances(a), await balances(b), cloudBalances()], [[9000], [9000], [9000]])
}

// ---- same month opened on two devices before either syncs ----------------
{
  const { createPinia, setActivePinia } = await import('pinia')
  const { useBudgetsStore } = await import('../src/stores/budgets.ts')
  const { useRecurringStore } = await import('../src/stores/recurring.ts')
  const { monthKey, previousMonthKey } = await import('../src/lib/dates.ts')
  const [a, b] = await pair()
  const last = previousMonthKey(monthKey())
  await a.budgets.put({ id: 'bud-old', categoryId: 'cat', month: last, limitAmount: 5000, rollover: false })
  await a.recurring.put({
    id: 'rent', type: 'expense', amount: 300, accountId: 'acc', categoryId: 'cat', note: 'Rent',
    dayOfMonth: 1, lastPostedMonth: last, createdAt: '2020-01-01T00:00:00.000Z',
  })
  await sync(a)
  await sync(b)
  for (const device of [a, b]) {
    use(device)
    setActivePinia(createPinia())
    await useBudgetsStore().carryForwardIfNeeded()
    await useRecurringStore().postDue()
  }
  await sync(a)
  await sync(b)
  await sync(a)
  const thisMonth = (await a.budgets.toArray()).filter((r) => r.month === monthKey())
  eq('carried budget is not duplicated', thisMonth.length, 1)
  eq('recurring bill is posted once', (await a.transactions.toArray()).length, 1)
  eq('recurring bill is charged once', [await balances(a), await balances(b), cloudBalances()], [[9700], [9700], [9700]])
}

// ---- backup restore ------------------------------------------------------
{
  const { buildBackup, mergeFromBackup, replaceFromBackup } = await import('../src/services/backup.ts')
  const goal = (id, currentAmount) => ({
    id, name: 'Bike', targetAmount: 5000, currentAmount, color: '#000', icon: 'target', createdAt: stamp(),
  })

  const [a, b] = await pair()
  await a.goals.put(goal('g1', 0))
  use(a)
  const old = await buildBackup()
  await a.goals.put(goal('g1', 700))
  await a.categories.put(category('cat', 'Food shop'))
  use(a)
  await mergeFromBackup(old)
  eq('merging an old backup keeps newer goals and names', [(await a.goals.get('g1')).currentAmount, (await a.categories.get('cat')).name], [700, 'Food shop'])

  {
    const src = newDevice()
    await src.accounts.put(account('acc', 'Wallet', 1000))
    await src.categories.put(category('cat', 'Groceries'))
    await src.goals.put(goal('g2', 50))
    await spend(src, 'goalmove~g2~x1', 50, 'acc', 'cat', { type: 'transfer' })
    use(src)
    const withMove = await buildBackup()
    const dst = newDevice()
    await dst.accounts.put(account('acc', 'Wallet', 1000))
    await dst.categories.put(category('cat', 'Groceries'))
    await dst.goals.put(goal('g2', 0))
    use(dst)
    await mergeFromBackup(withMove)
    eq('a merged contribution reaches a goal this device had', [(await dst.goals.get('g2')).currentAmount, await balances(dst)], [50, [950]])
    use(dst)
    await mergeFromBackup(withMove)
    eq('merging the same backup twice counts it once', (await dst.goals.get('g2')).currentAmount, 50)
  }

  await spend(a, 'later', 500, 'acc', 'cat')
  await sync(a)
  use(a)
  await replaceFromBackup(old)
  await sync(a)
  await sync(b)
  eq('replace is not undone by the next sync', [await ids(a, 'transactions'), await ids(b, 'transactions'), cloudBalances()], [[], [], [10000]])

  // A row another device synced after this one last synced is not in this device's record.
  await spend(b, 'unseen', 300, 'acc', 'cat')
  await sync(b)
  use(a)
  await replaceFromBackup(old)
  await sync(a)
  await sync(b)
  eq('replace also removes rows this device had never seen', [await ids(a, 'transactions'), await ids(b, 'transactions'), await balances(a), cloudBalances()], [[], [], [10000], [10000]])
  await spend(a, 'after', 200, 'acc', 'cat')
  await sync(a)
  await sync(b)
  eq('the next sync after a replace works as usual', [await ids(b, 'transactions'), cloudBalances()], [['after'], [9800]])

  reset()
  const source = newDevice()
  await source.accounts.put(account('old-cash', 'Cash', 0))
  await source.categories.put(category('old-food', 'Food & Drink'))
  await spend(source, 'tx-old', 400, 'old-cash', 'old-food')
  use(source)
  const carried = await buildBackup()
  const fresh = newDevice()
  await fresh.accounts.put(account('new-cash', 'Cash', 0))
  await fresh.categories.put(category('new-food', 'Food & Drink'))
  use(fresh)
  await mergeFromBackup(carried)
  eq('restore on a new phone does not duplicate starters', [await ids(fresh, 'accounts'), await ids(fresh, 'categories'), await balances(fresh)], [['old-cash'], ['old-food'], [-400]])

  const used = newDevice()
  await used.accounts.put(account('mine-cash', 'Cash', 0))
  await used.categories.put(category('mine-food', 'Food & Drink'))
  await spend(used, 'tx-mine', 100, 'mine-cash', 'mine-food')
  use(used)
  await mergeFromBackup(carried)
  eq('merging two used installs folds the starters and keeps both entries', [await ids(used, 'accounts'), await ids(used, 'transactions'), await balances(used)], [['mine-cash'], ['tx-mine', 'tx-old'], [-500]])
}

// ---- goals follow their contributions ------------------------------------
{
  const { createPinia, setActivePinia } = await import('pinia')
  const { useGoalsStore } = await import('../src/stores/goals.ts')
  const { useTransactionsStore } = await import('../src/stores/transactions.ts')
  const d = newDevice()
  use(d)
  setActivePinia(createPinia())
  await d.accounts.put(account('acc', 'Wallet', 1000))
  await d.goals.put({ id: 'goal_1', name: 'Bike', targetAmount: 5000, currentAmount: 0, color: '#000', icon: 'target', createdAt: stamp() })
  await useGoalsStore().addToGoal('goal_1', 300, 'acc')
  const [move] = await d.transactions.toArray()
  const saved = async () => (await d.goals.get('goal_1')).currentAmount
  await useTransactionsStore().updateTransaction(move.id, { type: 'transfer', amount: 200, accountId: 'acc' })
  eq('editing a contribution updates the goal', await saved(), 200)
  const removed = await useTransactionsStore().deleteTransaction(move.id)
  eq('deleting a contribution updates the goal', [await saved(), await balances(d)], [0, [1000]])
  await useTransactionsStore().restoreTransaction(removed)
  eq('undo puts it back', await saved(), 200)
}

// ---- one device, two cloud accounts --------------------------------------
{
  const as = async (id, device) => {
    user.id = id
    await sync(device)
  }
  const cloudIds = (owner, table) =>
    [...(cloud[table]?.values() ?? [])].filter((r) => r.user_id === owner).map((r) => r.id).sort()
  /** A device synced to account one, then to account two. */
  const twoAccounts = async () => {
    reset()
    const d = newDevice()
    await d.accounts.put(account('acc', 'Wallet', 10000))
    await d.categories.put(category('cat', 'Groceries'))
    await spend(d, 'tx1', 1000, 'acc', 'cat')
    await as('user-1', d)
    await as('user-2', d)
    return d
  }
  /** Another phone that only ever uses `owner`. */
  const otherPhone = async (owner) => {
    const other = newDevice()
    await as(owner, other)
    return other
  }

  let d = await twoAccounts()
  await unspend(d, 'tx1')
  await as('user-1', d)
  eq('an entry deleted after switching back stays deleted', [await ids(d, 'transactions'), cloudIds('user-1', 'transactions'), await balances(d)], [[], [], [10000]])
  await as('user-1', d)
  eq('and does not return at the next sync', await ids(d, 'transactions'), [])

  d = await twoAccounts()
  await unspend(d, 'tx1')
  await as('user-2', d)
  await as('user-1', d)
  eq('deleting while signed into the second account leaves the first one alone', [cloudIds('user-2', 'transactions'), cloudIds('user-1', 'transactions'), await ids(d, 'transactions')], [[], ['tx1'], ['tx1']])

  d = await twoAccounts()
  let phone = await otherPhone('user-2')
  await unspend(phone, 'tx1')
  await as('user-2', phone)
  await as('user-2', d)
  await as('user-1', d)
  eq('a deletion from another phone stays in its own account', [cloudIds('user-1', 'transactions'), await ids(d, 'transactions')], [['tx1'], ['tx1']])

  d = await twoAccounts()
  phone = await otherPhone('user-1')
  await unspend(phone, 'tx1')
  await as('user-1', phone)
  await as('user-1', d)
  await as('user-2', d)
  await as('user-1', d)
  eq('the second account does not bring back what the first deleted', [cloudIds('user-1', 'transactions'), await ids(d, 'transactions')], [[], []])

  reset()
  d = newDevice()
  await d.accounts.put(account('acc', 'Wallet', 10000))
  await as('user-1', d)
  phone = await otherPhone('user-1')
  await phone.accounts.put({ ...(await phone.accounts.get('acc')), name: 'Savings' })
  await as('user-1', phone)
  await as('user-2', d)
  await as('user-1', d)
  eq('a rename made elsewhere survives a visit to the other account', [(await d.accounts.get('acc')).name, cloud.accounts.get('user-1:acc').name], ['Savings', 'Savings'])

  reset()
  d = newDevice()
  await d.accounts.put(account('acc', 'Wallet', 10000))
  await d.categories.put(category('cat', 'Groceries'))
  const { buildBackup, replaceFromBackup } = await import('../src/services/backup.ts')
  use(d)
  const beforeSpending = await buildBackup()
  await spend(d, 'tx1', 1000, 'acc', 'cat')
  await as('user-1', d)
  await as('user-2', d)
  use(d)
  await replaceFromBackup(beforeSpending)
  await as('user-1', d)
  eq('a replace restore does not reach into the account that was not signed in', [cloudIds('user-1', 'transactions'), await ids(d, 'transactions')], [['tx1'], ['tx1']])

  reset()
  d = newDevice()
  await d.accounts.put(account('acc', 'Wallet', 10000))
  await d.categories.put(category('cat', 'Groceries'))
  use(d)
  const asBackedUp = await buildBackup()
  await as('user-1', d)
  phone = await otherPhone('user-1')
  await phone.accounts.put({ ...(await phone.accounts.get('acc')), name: 'Savings' })
  await as('user-1', phone)
  use(d)
  await replaceFromBackup(asBackedUp)
  await as('user-1', d)
  eq('a replace restore wins over a later edit in the cloud', [(await d.accounts.get('acc')).name, cloud.accounts.get('user-1:acc').name], ['Wallet', 'Wallet'])

  // Each account was started on its own phone, so their starter rows have different ids.
  reset()
  const started = async (owner, prefix) => {
    const phoneOfOwner = newDevice()
    await phoneOfOwner.accounts.put(account(`${prefix}-cash`, 'Cash', 0))
    await phoneOfOwner.categories.put(category(`${prefix}-food`, 'Food & Drink'))
    await as(owner, phoneOfOwner)
  }
  await started('user-1', 'one')
  await started('user-2', 'two')
  d = newDevice()
  await as('user-1', d)
  await as('user-2', d)
  await as('user-1', d)
  eq('switching back neither duplicates nor deletes the starter rows', [await ids(d, 'accounts'), await ids(d, 'categories'), cloudIds('user-1', 'accounts'), cloudIds('user-1', 'categories')], [['one-cash'], ['one-food'], ['one-cash'], ['one-food']])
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


// ---- one device, a second cloud account ------------------------------------
const owners = () => [...cloud.accounts.values()].map((a) => a.user_id).sort()
{
  const [a] = await pair() // the first account now holds these ids
  user.id = 'user-2'
  const failed = await sync(a).then(() => null, (e) => e.message)
  eq('a second account can upload the same data', failed, null)
  eq('each account keeps its own copy', owners(), ['user-1', 'user-2'])
  user.id = 'user-1'
}
{
  reset()
  keyedByUser = false
  const a = newDevice()
  await a.accounts.put(account('acc', 'Wallet', 100))
  await a.categories.put(category('cat', 'Food'))
  await spend(a, 't1', 10, 'acc', 'cat')
  await sync(a)
  eq('sync still works before the key migration is applied', [owners(), cloud.transactions.size], [['user-1'], 1])
}

console.log(failures ? `\n${failures} FAILURES` : '\nAll sync checks passed.')
process.exit(failures ? 1 : 0)
