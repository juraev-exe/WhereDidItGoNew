import { supabase, isSupabaseConfigured, getCurrentUser } from './supabase'
import { buildBackup, mergeFromBackup, replaceFromBackup } from './backup'
import { db } from '@/db'
import {
  SYNC_MANIFEST_KEY,
  SYNC_PARKED_PREFIX,
  SYNC_PENDING_KEY,
  SYNC_REPLACED_KEY,
  SYNC_TABLES,
  adoptRemoteRows,
  balanceEffects,
  forgetIds,
  parseManifest,
  type SyncManifest,
  type SyncRows,
  type SyncTable,
} from './syncMerge'
import type { BackupPayload, Account, Category, TransactionSplit } from '@/types/finance'
import type { Database, SyncStats, Json } from '@/types/supabase'

export interface CloudBackupItem {
  id: string
  version: number
  clientTimestamp: string
  createdAt: string
  accountCount: number
  transactionCount: number
}

/**
 * Upload a full snapshot backup to Supabase Cloud Vault
 */
export async function uploadCloudSnapshot(): Promise<{ id: string; timestamp: string }> {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured.')
  }
  const user = await getCurrentUser()
  if (!user) {
    throw new Error('You must be signed in to upload cloud backups.')
  }

  const payload = await buildBackup()
  const now = new Date().toISOString()

  const { data, error } = await supabase
    .from('cloud_backups')
    .insert({
      user_id: user.id,
      version: payload.version,
      payload: payload as unknown as Database['public']['Tables']['cloud_backups']['Insert']['payload'],
      client_timestamp: now,
    })
    .select('id, client_timestamp')
    .single()

  if (error) throw error

  return { id: data.id, timestamp: data.client_timestamp }
}

/**
 * List available cloud snapshot backups for the current user
 */
export async function listCloudSnapshots(): Promise<CloudBackupItem[]> {
  if (!isSupabaseConfigured) return []
  const user = await getCurrentUser()
  if (!user) return []

  const { data, error } = await supabase
    .from('cloud_backups')
    .select('id, version, client_timestamp, created_at, payload')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(10)

  if (error || !data) return []

  return data.map((item) => {
    const rawPayload = item.payload as unknown as BackupPayload
    return {
      id: item.id,
      version: item.version,
      clientTimestamp: item.client_timestamp,
      createdAt: item.created_at,
      accountCount: rawPayload?.accounts?.length || 0,
      transactionCount: rawPayload?.transactions?.length || 0,
    }
  })
}

/**
 * Restore a cloud snapshot into local Dexie database
 */
export async function restoreCloudSnapshot(snapshotId?: string, mode: 'merge' | 'replace' = 'merge'): Promise<void> {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured.')
  }
  const user = await getCurrentUser()
  if (!user) {
    throw new Error('You must be signed in to restore cloud backups.')
  }

  let query = supabase
    .from('cloud_backups')
    .select('payload')
    .eq('user_id', user.id)

  if (snapshotId) {
    query = query.eq('id', snapshotId)
  } else {
    query = query.order('created_at', { ascending: false }).limit(1)
  }

  const { data, error } = await query.single()
  if (error || !data) {
    throw new Error('No cloud backup found to restore.')
  }

  const payload = data.payload as unknown as BackupPayload
  if (mode === 'replace') {
    await replaceFromBackup(payload)
  } else {
    await mergeFromBackup(payload)
  }
}

/**
 * Pure timestamp comparison for two-way sync of entities carrying `updatedAt` / `updated_at`.
 * Never pushes a stale local row over a newer remote row.
 */
export function diffTimestampedRows<
  L extends { id: string; updatedAt: string },
  R extends { id: string; updated_at: string },
>(localRows: ReadonlyArray<L>, remoteRows: ReadonlyArray<R>): { toPush: L[]; toPull: R[] } {
  const remoteMap = new Map(remoteRows.map((r) => [r.id, r]))
  const localMap = new Map(localRows.map((l) => [l.id, l]))

  const toPush = localRows.filter((l) => {
    const r = remoteMap.get(l.id)
    if (!r) return true
    return new Date(l.updatedAt).getTime() > new Date(r.updated_at).getTime()
  })

  const toPull = remoteRows.filter((r) => {
    const l = localMap.get(r.id)
    if (!l) return true
    return new Date(r.updated_at).getTime() > new Date(l.updatedAt).getTime()
  })

  return { toPush, toPull }
}

/**
 * Pure diff for entities without local `updatedAt`, using `lastSyncAt` vs remote `updated_at`
 * and field equality so unchanged rows are skipped and remote updates after `lastSyncAt` win.
 */
export function diffUntimestampedRows<
  L extends { id: string },
  R extends { id: string; updated_at: string },
>(
  localRows: ReadonlyArray<L>,
  remoteRows: ReadonlyArray<R>,
  lastSyncAt: string | null,
  isEqual: (local: L, remote: R) => boolean,
): { toPush: L[]; toPull: R[] } {
  const remoteMap = new Map(remoteRows.map((r) => [r.id, r]))
  const localMap = new Map(localRows.map((l) => [l.id, l]))
  const lastSyncMs = lastSyncAt ? new Date(lastSyncAt).getTime() : Number.NaN

  const toPush: L[] = []
  const toPull: R[] = []

  for (const l of localRows) {
    const r = remoteMap.get(l.id)
    if (!r) {
      toPush.push(l)
      continue
    }
    if (isEqual(l, r)) continue
    const remoteMs = new Date(r.updated_at).getTime()
    if (!Number.isNaN(lastSyncMs) && remoteMs > lastSyncMs) continue
    toPush.push(l)
  }

  for (const r of remoteRows) {
    const l = localMap.get(r.id)
    if (!l) {
      toPull.push(r)
      continue
    }
    if (isEqual(l, r)) continue
    const remoteMs = new Date(r.updated_at).getTime()
    if (!Number.isNaN(lastSyncMs) && remoteMs > lastSyncMs) {
      toPull.push(r)
    }
  }

  return { toPush, toPull }
}

let activeSyncPromise: Promise<SyncStats> | null = null

/**
 * Two-way sync between local Dexie and Supabase tables.
 *
 * Deletions travel as rows in `sync_deletions`. A device learns that the user
 * deleted something by comparing its tables with the ids it held after its last
 * sync, so no delete path in the app has to remember to record anything.
 */
export async function syncTwoWay(): Promise<SyncStats> {
  if (activeSyncPromise) return activeSyncPromise
  activeSyncPromise = runSyncTwoWay().finally(() => {
    activeSyncPromise = null
  })
  return activeSyncPromise
}

/** PostgREST returns at most this many rows per request. */
const PAGE_SIZE = 1000
const ID_BATCH = 200

type Tables = Database['public']['Tables']
type RemoteRows = { [K in SyncTable]: Tables[K]['Row'][] }
type Deletion = Tables['sync_deletions']['Row']

async function fetchAll<T>(
  table: SyncTable | 'sync_deletions',
  userId: string,
): Promise<{ rows: T[]; error: { code?: string; message: string } | null }> {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from(table)
      .select('*')
      .eq('user_id', userId)
      .order(table === 'sync_deletions' ? 'row_id' : 'id')
      .range(from, from + PAGE_SIZE - 1)
    if (error) return { rows, error }
    rows.push(...((data ?? []) as unknown as T[]))
    if (!data || data.length < PAGE_SIZE) return { rows, error: null }
  }
}

/**
 * A row's key is its owner and id, so the same id can live in two accounts. A database
 * without that migration yet still keys rows by id alone and says so with 42P10.
 */
async function upsertRows(table: SyncTable, rows: unknown[]) {
  const result = await supabase.from(table).upsert(rows as never, { onConflict: 'user_id,id' })
  if (result.error?.code !== '42P10') return result
  return supabase.from(table).upsert(rows as never, { onConflict: 'id' })
}

/** `null` means the database migration that adds `sync_deletions` is not applied yet. */
async function fetchDeletions(userId: string): Promise<Deletion[] | null> {
  const { rows, error } = await fetchAll<Deletion>('sync_deletions', userId)
  if (!error) return rows
  if (error.code === 'PGRST205' || error.code === '42P01') {
    console.warn('[sync] sync_deletions table is missing; deletions will not sync until it is created.')
    return null
  }
  throw new Error(`Cloud sync pull failed: ${error.message}`)
}

/** Cloud rows in the same shape as local rows, so both sides compare directly. */
function fromRemote(r: RemoteRows): SyncRows {
  return {
    accounts: r.accounts.map((a) => ({
      id: a.id,
      name: a.name,
      type: a.type as Account['type'],
      balance: a.balance,
      currency: a.currency,
      color: a.color,
      archived: a.archived,
      createdAt: a.created_at,
    })),
    categories: r.categories.map((c) => ({
      id: c.id,
      name: c.name,
      kind: c.kind,
      icon: c.icon,
      color: c.color,
      sortOrder: c.sort_order,
      subcategories: Array.isArray(c.subcategories) ? (c.subcategories as unknown as Category['subcategories']) : [],
    })),
    budgets: r.budgets.map((b) => ({
      id: b.id,
      categoryId: b.category_id,
      month: b.month,
      limitAmount: b.limit_amount,
      rollover: b.rollover,
    })),
    goals: r.goals.map((g) => ({
      id: g.id,
      name: g.name,
      targetAmount: g.target_amount,
      currentAmount: g.current_amount,
      deadline: g.deadline || undefined,
      color: g.color,
      icon: g.icon,
      createdAt: g.created_at,
    })),
    transactions: r.transactions.map((t) => ({
      id: t.id,
      type: t.type,
      amount: t.amount,
      accountId: t.account_id,
      toAccountId: t.to_account_id || undefined,
      categoryId: t.category_id || undefined,
      subcategoryId: t.subcategory_id || undefined,
      note: t.note || '',
      date: t.date,
      ...(Array.isArray(t.splits) && t.splits.length > 0 ? { splits: t.splits as unknown as TransactionSplit[] } : {}),
      createdAt: t.created_at,
      updatedAt: t.updated_at,
    })),
    recurring: r.recurring.map((rec) => ({
      id: rec.id,
      type: rec.type,
      amount: rec.amount,
      accountId: rec.account_id,
      categoryId: rec.category_id,
      note: rec.note || '',
      dayOfMonth: rec.day_of_month,
      ...(rec.last_posted_month ? { lastPostedMonth: rec.last_posted_month } : {}),
      createdAt: rec.created_at,
    })),
    debts: r.debts.map((d) => ({
      id: d.id,
      type: d.type,
      personName: d.person_name,
      amount: d.amount,
      paidAmount: d.paid_amount,
      status: d.status,
      dueDate: d.due_date || undefined,
      note: d.note || undefined,
      createdAt: d.created_at,
      updatedAt: d.updated_at,
    })),
  }
}

function toRemote(rows: SyncRows, userId: string, now: string): { [K in SyncTable]: Tables[K]['Insert'][] } {
  return {
    accounts: rows.accounts.map((a) => ({
      id: a.id,
      user_id: userId,
      name: a.name,
      type: a.type,
      balance: a.balance,
      currency: a.currency,
      color: a.color,
      archived: a.archived,
      created_at: a.createdAt || now,
      updated_at: now,
    })),
    categories: rows.categories.map((c) => ({
      id: c.id,
      user_id: userId,
      name: c.name,
      kind: c.kind,
      icon: c.icon,
      color: c.color,
      sort_order: c.sortOrder,
      subcategories: (c.subcategories || []) as unknown as Json,
      created_at: now,
      updated_at: now,
    })),
    budgets: rows.budgets.map((b) => ({
      id: b.id,
      user_id: userId,
      category_id: b.categoryId,
      month: b.month,
      limit_amount: b.limitAmount,
      rollover: Boolean(b.rollover),
      created_at: now,
      updated_at: now,
    })),
    goals: rows.goals.map((g) => ({
      id: g.id,
      user_id: userId,
      name: g.name,
      target_amount: g.targetAmount,
      current_amount: g.currentAmount,
      deadline: g.deadline || null,
      color: g.color,
      icon: g.icon,
      created_at: g.createdAt || now,
      updated_at: now,
    })),
    transactions: rows.transactions.map((t) => ({
      id: t.id,
      user_id: userId,
      type: t.type,
      amount: t.amount,
      account_id: t.accountId,
      to_account_id: t.toAccountId || null,
      category_id: t.categoryId || null,
      subcategory_id: t.subcategoryId || null,
      note: t.note || '',
      date: t.date,
      splits: t.splits && t.splits.length > 0 ? (t.splits as unknown as Json) : null,
      created_at: t.createdAt || now,
      updated_at: t.updatedAt || now,
    })),
    recurring: rows.recurring.map((r) => ({
      id: r.id,
      user_id: userId,
      type: r.type,
      amount: r.amount,
      account_id: r.accountId,
      category_id: r.categoryId,
      note: r.note || '',
      day_of_month: r.dayOfMonth,
      last_posted_month: r.lastPostedMonth || null,
      created_at: r.createdAt || now,
      updated_at: now,
    })),
    debts: rows.debts.map((d) => ({
      id: d.id,
      user_id: userId,
      type: d.type,
      person_name: d.personName,
      amount: d.amount,
      paid_amount: d.paidAmount,
      status: d.status,
      due_date: d.dueDate || null,
      note: d.note || '',
      created_at: d.createdAt || now,
      updated_at: d.updatedAt || now,
    })),
  }
}

const sameSubcategories = (a: Category['subcategories'], b: Category['subcategories']) =>
  (a?.length ?? 0) === (b?.length ?? 0) &&
  (a ?? []).every((s, i) => s.id === b![i]!.id && s.name === b![i]!.name && (s.icon || '') === (b![i]!.icon || ''))

type UntimestampedTable = Exclude<SyncTable, 'transactions' | 'debts'>

/** Field equality for tables without a local `updatedAt`. Account balance is merged separately. */
const SAME: { [K in UntimestampedTable]: (l: SyncRows[K][number], r: SyncRows[K][number]) => boolean } = {
  accounts: (l, r) =>
    l.name === r.name && l.type === r.type && l.currency === r.currency && l.color === r.color && l.archived === r.archived,
  categories: (l, r) =>
    l.name === r.name &&
    l.kind === r.kind &&
    l.icon === r.icon &&
    l.color === r.color &&
    l.sortOrder === r.sortOrder &&
    sameSubcategories(l.subcategories, r.subcategories),
  budgets: (l, r) =>
    l.categoryId === r.categoryId &&
    l.month === r.month &&
    l.limitAmount === r.limitAmount &&
    Boolean(l.rollover) === Boolean(r.rollover),
  goals: (l, r) =>
    l.name === r.name &&
    l.targetAmount === r.targetAmount &&
    l.currentAmount === r.currentAmount &&
    (l.deadline || null) === (r.deadline || null) &&
    l.color === r.color &&
    l.icon === r.icon,
  recurring: (l, r) =>
    l.type === r.type &&
    l.amount === r.amount &&
    l.accountId === r.accountId &&
    l.categoryId === r.categoryId &&
    (l.note || '') === (r.note || '') &&
    l.dayOfMonth === r.dayOfMonth &&
    (l.lastPostedMonth || null) === (r.lastPostedMonth || null),
}

const emptyRows = (): SyncRows => ({
  accounts: [],
  categories: [],
  budgets: [],
  goals: [],
  transactions: [],
  recurring: [],
  debts: [],
})

/** Balances an unfinished upload was sending, and the opening amounts behind them. */
interface PendingUpload {
  userId: string
  sent: Record<string, number[]>
  bases: Record<string, number>
}

function parsePending(value: string | undefined, userId: string): PendingUpload | null {
  if (!value) return null
  try {
    const pending = JSON.parse(value) as PendingUpload
    return pending.userId === userId ? pending : null
  } catch {
    return null
  }
}

async function runSyncTwoWay(): Promise<SyncStats> {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured.')
  }
  const user = await getCurrentUser()
  if (!user) {
    throw new Error('You must be signed in to sync data.')
  }
  const now = new Date().toISOString()

  // 1. Read both sides before changing either.
  const original = emptyRows()
  const remoteRaw = {} as RemoteRows
  const parkedKey = SYNC_PARKED_PREFIX + user.id
  const [lastSyncAt, latestRow, parkedRow, pendingRow, replacedRow, deletions] = await Promise.all([
    getLastSyncAt(),
    db.meta.get(SYNC_MANIFEST_KEY),
    db.meta.get(parkedKey),
    db.meta.get(SYNC_PENDING_KEY),
    db.meta.get(SYNC_REPLACED_KEY),
    fetchDeletions(user.id),
    ...SYNC_TABLES.map(async (table) => {
      original[table] = (await db[table].toArray()) as never
      const { rows, error } = await fetchAll<never>(table, user.id)
      if (error) throw new Error(`Cloud sync pull failed: ${error.message}`)
      remoteRaw[table] = rows
    }),
  ])
  // If another account synced here since, this account's record was parked.
  const latest = parseManifest(latestRow?.value)
  const switched = latest !== null && latest.userId !== user.id
  const manifest = parseManifest((switched ? parkedRow : latestRow)?.value, user.id)
  const allRemote = fromRemote(remoteRaw)
  const replaced = replacedRow?.value === 'true' && manifest !== null

  // Opening balances: what each side holds once its own transactions are taken out.
  const basesOf = (rows: SyncRows) => {
    const effects = balanceEffects(rows.accounts, rows.transactions)
    return new Map(rows.accounts.map((a) => [a.id, a.balance - (effects.get(a.id) ?? 0)]))
  }
  const localBases = basesOf(original)
  const remoteBases = basesOf(allRemote)

  // An upload that stopped halfway leaves cloud balances ahead of cloud transactions, so
  // opening amounts worked out from them are wrong. Where the cloud still holds a balance
  // that upload sent, use the opening amount it was built from.
  const pending = parsePending(pendingRow?.value, user.id)
  for (const account of allRemote.accounts) {
    if (pending?.sent[account.id]?.includes(account.balance)) {
      remoteBases.set(account.id, pending.bases[account.id]!)
    }
  }

  // 2. Deletions.
  let local: SyncRows = { ...original }
  const remote: SyncRows = { ...allRemote }
  const newDeletions: Tables['sync_deletions']['Insert'][] = []
  const revived: Deletion[] = []
  const dead = new Map<SyncTable, Set<string>>(SYNC_TABLES.map((t) => [t, new Set<string>()]))
  if (deletions) {
    for (const d of deletions) dead.get(d.table_name as SyncTable)?.add(d.row_id)
    for (const table of SYNC_TABLES) {
      const gone = dead.get(table)!
      const present = new Set<string>(original[table].map((r) => r.id))
      const known = new Set(manifest?.ids[table] ?? [])
      // A deleted row that is back on a device which had dropped it was restored on purpose.
      for (const id of [...gone]) {
        // After a switch the row may have come from the other account, so it says nothing.
        const restored = !switched && present.has(id) && (manifest ? !known.has(id) : !lastSyncAt)
        if (restored) {
          gone.delete(id)
          revived.push({ user_id: user.id, table_name: table, row_id: id, deleted_at: now })
        }
      }
      // After a Replace restore, every cloud row the restored data lacks goes, including rows
      // another device synced that this device had never seen (so they are not in `known`).
      const doomed = replaced ? [...known, ...allRemote[table].map((r) => r.id)] : known
      for (const id of new Set(doomed)) {
        if (present.has(id) || gone.has(id)) continue
        gone.add(id)
        newDeletions.push({ user_id: user.id, table_name: table, row_id: id, deleted_at: now })
      }
      local[table] = local[table].filter((r) => !gone.has(r.id)) as never
      remote[table] = remote[table].filter((r) => !gone.has(r.id)) as never
    }
  }

  // 3. First sync from this device, or the first since another account's: reuse cloud
  // rows instead of duplicating them.
  const adoption = manifest && !switched ? null : adoptRemoteRows(local, remote, localBases, remoteBases)
  if (adoption) local = adoption.rows

  // 4. Decide which side wins for every row. After a switch the device's last sync time
  // belongs to the other account. Otherwise it stands: a Replace clears it to win.
  const since = switched ? (manifest?.syncedAt ?? lastSyncAt) : lastSyncAt
  const merged = emptyRows()
  const push = emptyRows()
  const pulledIds = new Set<string>()
  for (const table of SYNC_TABLES) {
    const stamps = new Map(remoteRaw[table].map((r) => [r.id, r.updated_at]))
    const stamped = remote[table].map((row) => ({ id: row.id, updated_at: stamps.get(row.id)!, row }))
    const diff =
      table === 'transactions' || table === 'debts'
        ? diffTimestampedRows(local[table] as SyncRows['debts'], stamped)
        : diffUntimestampedRows(local[table] as Array<{ id: string }>, stamped, since, (l, r) =>
            (SAME[table] as (a: unknown, b: unknown) => boolean)(l, r.row),
          )

    const rows = new Map<string, { id: string }>(local[table].map((r) => [r.id, r]))
    for (const { row } of diff.toPull) {
      rows.set(row.id, row)
      pulledIds.add(row.id)
    }
    const outgoing = new Set<string>(diff.toPush.map((r) => r.id))

    if (table === 'categories') {
      for (const cat of adoption?.changedCategories ?? []) {
        rows.set(cat.id, cat)
        outgoing.add(cat.id)
      }
    }
    if (table === 'recurring') {
      // Whichever device posted most recently sets the month, so nothing posts twice.
      const posted = new Map(remote.recurring.map((r) => [r.id, r.lastPostedMonth]))
      const mine = new Map(local.recurring.map((r) => [r.id, r.lastPostedMonth]))
      for (const rec of [...rows.values()] as SyncRows['recurring']) {
        const latest = [mine.get(rec.id), posted.get(rec.id), rec.lastPostedMonth].filter(Boolean).sort().at(-1)
        if (latest && latest !== rec.lastPostedMonth) {
          rows.set(rec.id, { ...rec, lastPostedMonth: latest } as SyncRows['recurring'][number])
        }
      }
    }
    merged[table] = [...rows.values()] as never
    push[table] = [...rows.values()].filter((r) => outgoing.has(r.id)) as never
  }

  // 5. Balances: merge the opening amounts, then apply every surviving transaction once.
  const bases: Record<string, number> = {}
  for (const acc of merged.accounts) {
    const mine = localBases.get(acc.id)
    const theirs = remoteBases.get(acc.id)
    let base = mine ?? theirs ?? 0
    if (mine !== undefined && theirs !== undefined) {
      const synced = manifest?.bases[acc.id]
      const useTheirs = synced === undefined ? pulledIds.has(acc.id) : mine === synced
      base = useTheirs ? theirs : mine
    }
    bases[acc.id] = base
  }
  const effects = balanceEffects(merged.accounts, merged.transactions)
  merged.accounts = merged.accounts.map((a) => ({ ...a, balance: bases[a.id]! + (effects.get(a.id) ?? 0) }))

  // 6. Upload.
  const upload = toRemote(push, user.id, now)
  const cloudAccounts = new Map(remoteRaw.accounts.map((a) => [a.id, a]))
  const editedAccountIds = new Set(push.accounts.map((a) => a.id))
  const accountsToSend = merged.accounts.filter(
    (a) => editedAccountIds.has(a.id) || cloudAccounts.get(a.id)?.balance !== a.balance,
  )
  upload.accounts = toRemote({ ...emptyRows(), accounts: accountsToSend }, user.id, now).accounts.map((row) => {
    // A balance-only change must not look like an edit, or it would beat a rename made elsewhere.
    const cloud = cloudAccounts.get(row.id)
    return cloud && !editedAccountIds.has(row.id) ? { ...row, updated_at: cloud.updated_at } : row
  })

  const check = (error: { message: string } | null, what: string) => {
    if (error) throw new Error(`Cloud sync ${what} failed: ${error.message}`)
  }
  for (const d of revived) {
    const { error } = await supabase
      .from('sync_deletions')
      .delete()
      .eq('user_id', user.id)
      .eq('table_name', d.table_name)
      .eq('row_id', d.row_id)
    check(error, 'restore')
  }
  // Earlier unfinished attempts stay listed: the cloud may still hold what one of them sent.
  const sent: PendingUpload['sent'] = { ...pending?.sent }
  for (const a of merged.accounts) sent[a.id] = [...new Set([...(sent[a.id] ?? []), a.balance])]
  await db.meta.put({
    key: SYNC_PENDING_KEY,
    value: JSON.stringify({ userId: user.id, sent, bases: { ...pending?.bases, ...bases } }),
  })

  let pushed = 0
  // Order matters: accounts and categories go up before the rows that point at them.
  for (const table of ['accounts', 'categories', 'transactions', 'budgets', 'goals', 'debts', 'recurring'] as const) {
    if (upload[table].length === 0) continue
    const { error } = await upsertRows(table, upload[table])
    check(error, `${table} push`)
    pushed += upload[table].length
  }
  // The deletion is recorded before the row is removed, so an interruption cannot lose it.
  if (newDeletions.length > 0) {
    const { error } = await supabase
      .from('sync_deletions')
      .upsert(newDeletions, { onConflict: 'user_id,table_name,row_id' })
    check(error, 'deletion record')
  }
  if (deletions) {
    for (const table of SYNC_TABLES) {
      const stale = remoteRaw[table].map((r) => r.id).filter((id) => dead.get(table)!.has(id))
      for (let i = 0; i < stale.length; i += ID_BATCH) {
        const { error } = await supabase
          .from(table)
          .delete()
          .eq('user_id', user.id)
          .in('id', stale.slice(i, i + ID_BATCH))
        check(error, `${table} deletion`)
      }
    }
  }

  // 7. Apply locally in one Dexie transaction, touching only rows this sync changed.
  await db.transaction(
    'rw',
    [db.accounts, db.categories, db.budgets, db.goals, db.transactions, db.recurring, db.debts, db.drafts, db.meta],
    async () => {
      // Rows this sync takes off the device or deletes for this account.
      const gone = new Map<SyncTable, Set<string>>()
      for (const table of SYNC_TABLES) {
        const before = new Map<string, string>(original[table].map((r) => [r.id, JSON.stringify(r)]))
        const after = new Set<string>(merged[table].map((r) => r.id))
        const removed = [...before.keys()].filter((id) => !after.has(id))
        const deleted = newDeletions.filter((d) => d.table_name === table).map((d) => d.row_id)
        gone.set(table, new Set([...removed, ...deleted]))
        if (removed.length > 0) await db[table].bulkDelete(removed)
        if (table === 'accounts') continue
        const changed = (merged[table] as Array<{ id: string }>).filter((r) => before.get(r.id) !== JSON.stringify(r))
        if (changed.length > 0) await (db[table] as unknown as { bulkPut: (rows: unknown[]) => Promise<unknown> }).bulkPut(changed)
      }

      // Recomputed from the table, so an entry added while the network was busy still counts.
      const current = balanceEffects(merged.accounts, await db.transactions.toArray())
      const before = new Map(original.accounts.map((r) => [r.id, JSON.stringify(r)]))
      const accounts = merged.accounts
        .map((a) => ({ ...a, balance: bases[a.id]! + (current.get(a.id) ?? 0) }))
        .filter((a) => before.get(a.id) !== JSON.stringify(a))
      if (accounts.length > 0) await db.accounts.bulkPut(accounts)

      if (adoption) await repointReferences(adoption.accountIds, adoption.categoryIds)

      const ids: SyncManifest['ids'] = {}
      for (const table of SYNC_TABLES) {
        // Without the deletions table, keep remembering old ids so they can be reported later.
        const kept = deletions ? [] : (manifest?.ids[table] ?? [])
        ids[table] = [...new Set<string>([...kept, ...merged[table].map((r) => r.id)])]
      }
      // None of that is a deletion for the other accounts, so their records must not hold it.
      const others = new Map(
        (await db.meta.toArray())
          .filter((row) => row.key.startsWith(SYNC_PARKED_PREFIX) && row.key !== parkedKey)
          .map((row) => [row.key, parseManifest(row.value)]),
      )
      if (switched) {
        others.set(SYNC_PARKED_PREFIX + latest.userId, { ...latest, syncedAt: latest.syncedAt ?? lastSyncAt ?? undefined })
      }
      for (const [key, other] of others) {
        if (other) await db.meta.put({ key, value: JSON.stringify(forgetIds(other, gone)) })
      }
      await db.meta.delete(parkedKey)
      await db.meta.put({ key: SYNC_MANIFEST_KEY, value: JSON.stringify({ userId: user.id, ids, bases, syncedAt: now }) })
      await db.meta.put({ key: 'supabaseLastSyncAt', value: now })
      await db.meta.delete(SYNC_PENDING_KEY)
      await db.meta.delete(SYNC_REPLACED_KEY)
    },
  )

  return { pulled: pulledIds.size, pushed, syncedAt: now }
}

/** Drafts and remembered picks may still name a row that was folded into another. */
async function repointReferences(accountIds: Map<string, string>, categoryIds: Map<string, string>): Promise<void> {
  for (const draft of await db.drafts.toArray()) {
    const accountId = draft.accountId && accountIds.get(draft.accountId)
    const categoryId = draft.categoryId && categoryIds.get(draft.categoryId)
    if (accountId || categoryId) {
      await db.drafts.update(draft.id, { ...(accountId ? { accountId } : {}), ...(categoryId ? { categoryId } : {}) })
    }
  }
  const remembered = [
    ['lastAccountId', accountIds],
    ['lastToAccountId', accountIds],
    ['lastExpenseCategoryId', categoryIds],
    ['lastIncomeCategoryId', categoryIds],
  ] as const
  for (const [key, map] of remembered) {
    const next = map.get((await db.meta.get(key))?.value ?? '')
    if (next) await db.meta.put({ key, value: next })
  }
}

/**
 * Get ISO timestamp of last successful Supabase sync
 */
export async function getLastSyncAt(): Promise<string | null> {
  const row = await db.meta.get('supabaseLastSyncAt')
  return row?.value || null
}
