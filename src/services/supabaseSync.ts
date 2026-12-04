import { supabase, isSupabaseConfigured, getCurrentUser } from './supabase'
import { buildBackup, mergeFromBackup, replaceFromBackup } from './backup'
import { db } from '@/db'
import type {
  BackupPayload,
  Account,
  Category,
  Budget,
  Goal,
  Transaction,
  TransactionSplit,
  Recurring,
  Debt,
} from '@/types/finance'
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

  await db.meta.put({ key: 'supabaseLastSyncAt', value: now })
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

  await db.meta.put({ key: 'supabaseLastSyncAt', value: new Date().toISOString() })
}

/**
 * Recalculate account balances after merging transactions during sync.
 * Preserves the manual starting base (initial balance) of each account while
 * ensuring all combined transactions are applied exactly once without double-counting.
 */
async function syncAccountBalances(
  localManualBases: Map<string, number>,
  remoteAccounts: Database['public']['Tables']['accounts']['Row'][],
  remoteTransactions: Database['public']['Tables']['transactions']['Row'][],
  pulledAccountIds: ReadonlySet<string> = new Set(),
): Promise<void> {
  const remoteManualBases = new Map<string, number>()
  const remoteAccMap = new Map(remoteAccounts.map((a) => [a.id, a]))
  for (const a of remoteAccounts) remoteManualBases.set(a.id, a.balance)

  for (const tx of remoteTransactions) {
    const acc = remoteAccMap.get(tx.account_id)
    if (acc) {
      const sign = acc.type === 'credit' ? -1 : 1
      const cur = remoteManualBases.get(acc.id) ?? 0
      if (tx.type === 'income') remoteManualBases.set(acc.id, cur - sign * tx.amount)
      else if (tx.type === 'expense' || tx.type === 'transfer') remoteManualBases.set(acc.id, cur + sign * tx.amount)
    }
    if (tx.type === 'transfer' && tx.to_account_id) {
      const toAcc = remoteAccMap.get(tx.to_account_id)
      if (toAcc) {
        const sign = toAcc.type === 'credit' ? -1 : 1
        const cur = remoteManualBases.get(toAcc.id) ?? 0
        remoteManualBases.set(toAcc.id, cur - sign * tx.amount)
      }
    }
  }

  const allAccs = await db.accounts.toArray()
  for (const acc of allAccs) {
    acc.balance = pulledAccountIds.has(acc.id)
      ? (remoteManualBases.get(acc.id) ?? localManualBases.get(acc.id) ?? 0)
      : (localManualBases.get(acc.id) ?? remoteManualBases.get(acc.id) ?? 0)
  }

  const allTxs = await db.transactions.toArray()
  const newAccMap = new Map(allAccs.map((a) => [a.id, a]))

  for (const tx of allTxs) {
    const acc = newAccMap.get(tx.accountId)
    if (acc) {
      const sign = acc.type === 'credit' ? -1 : 1
      if (tx.type === 'income') acc.balance += sign * tx.amount
      else if (tx.type === 'expense' || tx.type === 'transfer') acc.balance -= sign * tx.amount
    }
    if (tx.type === 'transfer' && tx.toAccountId) {
      const toAcc = newAccMap.get(tx.toAccountId)
      if (toAcc) {
        const sign = toAcc.type === 'credit' ? -1 : 1
        toAcc.balance += sign * tx.amount
      }
    }
  }

  await db.accounts.bulkPut(allAccs)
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
 * Two-way granular sync between local Dexie and Supabase tables.
 *
 * NOTE ON DELETIONS:
 * This performs an additive union merge (upsert). Deleting a record locally does not
 * automatically delete it in Supabase, and vice versa. Full bidirectional deletion sync
 * requires adding a `deleted_at: string | null` tombstone column or a local tombstone ledger.
 */
export async function syncTwoWay(): Promise<SyncStats> {
  if (activeSyncPromise) return activeSyncPromise
  activeSyncPromise = runSyncTwoWay().finally(() => {
    activeSyncPromise = null
  })
  return activeSyncPromise
}

async function runSyncTwoWay(): Promise<SyncStats> {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured.')
  }
  const user = await getCurrentUser()
  if (!user) {
    throw new Error('You must be signed in to sync data.')
  }

  let pulled = 0
  let pushed = 0
  const now = new Date().toISOString()

  // 1. Fetch Local Data & lastSyncAt
  const [
    localAccounts,
    localCategories,
    localBudgets,
    localGoals,
    localTxs,
    localRecurring,
    localDebts,
    lastSyncAt,
  ] = await Promise.all([
    db.accounts.toArray(),
    db.categories.toArray(),
    db.budgets.toArray(),
    db.goals.toArray(),
    db.transactions.toArray(),
    db.recurring.toArray(),
    db.debts.toArray(),
    getLastSyncAt(),
  ])

  // Track initial manual bases for local accounts to avoid balance corruption when remote txs arrive
  const localManualBases = new Map<string, number>()
  const localAccMap = new Map(localAccounts.map((a) => [a.id, a]))
  for (const a of localAccounts) localManualBases.set(a.id, a.balance)
  for (const tx of localTxs) {
    const acc = localAccMap.get(tx.accountId)
    if (acc) {
      const sign = acc.type === 'credit' ? -1 : 1
      const cur = localManualBases.get(acc.id) ?? 0
      if (tx.type === 'income') localManualBases.set(acc.id, cur - sign * tx.amount)
      else if (tx.type === 'expense' || tx.type === 'transfer') localManualBases.set(acc.id, cur + sign * tx.amount)
    }
    if (tx.type === 'transfer' && tx.toAccountId) {
      const toAcc = localAccMap.get(tx.toAccountId)
      if (toAcc) {
        const sign = toAcc.type === 'credit' ? -1 : 1
        const cur = localManualBases.get(toAcc.id) ?? 0
        localManualBases.set(toAcc.id, cur - sign * tx.amount)
      }
    }
  }

  // 2. Fetch Remote Data for User BEFORE pushing anything
  const [remoteAccs, remoteCats, remoteBudgets, remoteGoals, remoteTxs, remoteRecs, remoteDebts] =
    await Promise.all([
      supabase.from('accounts').select('*').eq('user_id', user.id),
      supabase.from('categories').select('*').eq('user_id', user.id),
      supabase.from('budgets').select('*').eq('user_id', user.id),
      supabase.from('goals').select('*').eq('user_id', user.id),
      supabase.from('transactions').select('*').eq('user_id', user.id),
      supabase.from('recurring').select('*').eq('user_id', user.id),
      supabase.from('debts').select('*').eq('user_id', user.id),
    ])

  const firstFetchError =
    remoteAccs.error ||
    remoteCats.error ||
    remoteBudgets.error ||
    remoteGoals.error ||
    remoteTxs.error ||
    remoteRecs.error ||
    remoteDebts.error
  if (firstFetchError) {
    throw new Error(`Cloud sync pull failed: ${firstFetchError.message}`)
  }

  // 3. Compute diffs across all 7 entities before mutating remote or local
  const accDiff = diffUntimestampedRows(
    localAccounts,
    remoteAccs.data || [],
    lastSyncAt,
    (l, r) =>
      l.name === r.name &&
      l.type === r.type &&
      l.balance === r.balance &&
      l.currency === r.currency &&
      l.color === r.color &&
      l.archived === r.archived,
  )

  const sameSubcategories = (
    localSubs: Category['subcategories'],
    remoteSubs: unknown,
  ): boolean => {
    const ls = localSubs || []
    const rs = Array.isArray(remoteSubs) ? (remoteSubs as Array<Record<string, unknown>>) : []
    if (ls.length !== rs.length) return false
    return ls.every((sub, idx) => {
      const rSub = rs[idx]
      return (
        rSub != null &&
        sub.id === rSub.id &&
        sub.name === rSub.name &&
        (sub.icon || '') === (typeof rSub.icon === 'string' ? rSub.icon : '')
      )
    })
  }

  const catDiff = diffUntimestampedRows(
    localCategories,
    remoteCats.data || [],
    lastSyncAt,
    (l, r) =>
      l.name === r.name &&
      l.kind === r.kind &&
      l.icon === r.icon &&
      l.color === r.color &&
      l.sortOrder === r.sort_order &&
      sameSubcategories(l.subcategories, r.subcategories),
  )

  const txDiff = diffTimestampedRows(localTxs, remoteTxs.data || [])

  const budgetDiff = diffUntimestampedRows(
    localBudgets,
    remoteBudgets.data || [],
    lastSyncAt,
    (l, r) =>
      l.categoryId === r.category_id &&
      l.month === r.month &&
      l.limitAmount === r.limit_amount &&
      Boolean(l.rollover) === Boolean(r.rollover),
  )

  const goalDiff = diffUntimestampedRows(
    localGoals,
    remoteGoals.data || [],
    lastSyncAt,
    (l, r) =>
      l.name === r.name &&
      l.targetAmount === r.target_amount &&
      l.currentAmount === r.current_amount &&
      (l.deadline || null) === (r.deadline || null) &&
      l.color === r.color &&
      l.icon === r.icon,
  )

  const debtDiff = diffTimestampedRows(localDebts, remoteDebts.data || [])

  const remoteRecMap = new Map((remoteRecs.data || []).map((r) => [r.id, r]))
  const localRecMap = new Map(localRecurring.map((l) => [l.id, l]))
  const recDiff = diffUntimestampedRows(
    localRecurring,
    remoteRecs.data || [],
    lastSyncAt,
    (l, r) =>
      l.type === r.type &&
      l.amount === r.amount &&
      l.accountId === r.account_id &&
      l.categoryId === r.category_id &&
      (l.note || '') === (r.note || '') &&
      l.dayOfMonth === r.day_of_month &&
      (l.lastPostedMonth || null) === (r.last_posted_month || null),
  )

  // 4. Push local-winning rows to Supabase (in dependency order: accounts/categories -> txs/budgets/goals/debts/recurring)
  if (accDiff.toPush.length > 0) {
    const accRows: Database['public']['Tables']['accounts']['Insert'][] = accDiff.toPush.map((a) => ({
      id: a.id,
      user_id: user.id,
      name: a.name,
      type: a.type,
      balance: a.balance,
      currency: a.currency,
      color: a.color,
      archived: a.archived,
      created_at: a.createdAt || now,
      updated_at: now,
    }))
    const { error } = await supabase.from('accounts').upsert(accRows, { onConflict: 'id' })
    if (error) throw new Error(`Cloud sync accounts push failed: ${error.message}`)
    pushed += accRows.length
  }

  if (catDiff.toPush.length > 0) {
    const catRows: Database['public']['Tables']['categories']['Insert'][] = catDiff.toPush.map((c) => ({
      id: c.id,
      user_id: user.id,
      name: c.name,
      kind: c.kind,
      icon: c.icon,
      color: c.color,
      sort_order: c.sortOrder,
      subcategories: (c.subcategories || []) as unknown as Json,
      created_at: now,
      updated_at: now,
    }))
    const { error } = await supabase.from('categories').upsert(catRows, { onConflict: 'id' })
    if (error) throw new Error(`Cloud sync categories push failed: ${error.message}`)
    pushed += catRows.length
  }

  if (txDiff.toPush.length > 0) {
    const txRows: Database['public']['Tables']['transactions']['Insert'][] = txDiff.toPush.map((t) => ({
      id: t.id,
      user_id: user.id,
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
    }))
    const { error } = await supabase.from('transactions').upsert(txRows, { onConflict: 'id' })
    if (error) throw new Error(`Cloud sync transactions push failed: ${error.message}`)
    pushed += txRows.length
  }

  if (budgetDiff.toPush.length > 0) {
    const budgetRows: Database['public']['Tables']['budgets']['Insert'][] = budgetDiff.toPush.map((b) => ({
      id: b.id,
      user_id: user.id,
      category_id: b.categoryId,
      month: b.month,
      limit_amount: b.limitAmount,
      rollover: Boolean(b.rollover),
      created_at: now,
      updated_at: now,
    }))
    const { error } = await supabase.from('budgets').upsert(budgetRows, { onConflict: 'id' })
    if (error) throw new Error(`Cloud sync budgets push failed: ${error.message}`)
    pushed += budgetRows.length
  }

  if (goalDiff.toPush.length > 0) {
    const goalRows: Database['public']['Tables']['goals']['Insert'][] = goalDiff.toPush.map((g) => ({
      id: g.id,
      user_id: user.id,
      name: g.name,
      target_amount: g.targetAmount,
      current_amount: g.currentAmount,
      deadline: g.deadline || null,
      color: g.color,
      icon: g.icon,
      created_at: g.createdAt || now,
      updated_at: now,
    }))
    const { error } = await supabase.from('goals').upsert(goalRows, { onConflict: 'id' })
    if (error) throw new Error(`Cloud sync goals push failed: ${error.message}`)
    pushed += goalRows.length
  }

  if (debtDiff.toPush.length > 0) {
    const debtRows: Database['public']['Tables']['debts']['Insert'][] = debtDiff.toPush.map((d) => ({
      id: d.id,
      user_id: user.id,
      type: d.type,
      person_name: d.personName,
      amount: d.amount,
      paid_amount: d.paidAmount,
      status: d.status,
      due_date: d.dueDate || null,
      note: d.note || '',
      created_at: d.createdAt || now,
      updated_at: d.updatedAt || now,
    }))
    const { error } = await supabase.from('debts').upsert(debtRows, { onConflict: 'id' })
    if (error) throw new Error(`Cloud sync debts push failed: ${error.message}`)
    pushed += debtRows.length
  }

  const recLocalPostedFixes: Array<{ id: string; lastPostedMonth: string }> = []
  if (recDiff.toPush.length > 0) {
    const recRows: Database['public']['Tables']['recurring']['Insert'][] = recDiff.toPush.map((rec) => {
      const remotePosted = remoteRecMap.get(rec.id)?.last_posted_month || undefined
      const maxPosted =
        [rec.lastPostedMonth, remotePosted].filter((v): v is string => Boolean(v)).sort().at(-1) || null
      if (maxPosted && maxPosted !== rec.lastPostedMonth) {
        recLocalPostedFixes.push({ id: rec.id, lastPostedMonth: maxPosted })
      }
      return {
        id: rec.id,
        user_id: user.id,
        type: rec.type,
        amount: rec.amount,
        account_id: rec.accountId,
        category_id: rec.categoryId,
        note: rec.note || '',
        day_of_month: rec.dayOfMonth,
        last_posted_month: maxPosted,
        created_at: rec.createdAt || now,
        updated_at: now,
      }
    })
    const { error } = await supabase.from('recurring').upsert(recRows, { onConflict: 'id' })
    if (error) throw new Error(`Cloud sync recurring push failed: ${error.message}`)
    pushed += recRows.length
  }

  // 5. Apply all remote-winning rows atomically in a single Dexie transaction
  await db.transaction(
    'rw',
    [db.accounts, db.categories, db.budgets, db.goals, db.transactions, db.recurring, db.debts, db.meta],
    async () => {
      let accountsNeedRecalculation = false

      if (accDiff.toPull.length > 0) {
        const incoming: Account[] = accDiff.toPull.map((r) => ({
          id: r.id,
          name: r.name,
          type: r.type as Account['type'],
          balance: r.balance,
          currency: r.currency,
          color: r.color,
          archived: r.archived,
          createdAt: r.created_at,
        }))
        await db.accounts.bulkPut(incoming)
        pulled += incoming.length
        accountsNeedRecalculation = true
      }

      if (catDiff.toPull.length > 0) {
        const incoming: Category[] = catDiff.toPull.map((r) => ({
          id: r.id,
          name: r.name,
          kind: r.kind,
          icon: r.icon,
          color: r.color,
          sortOrder: r.sort_order,
          subcategories: Array.isArray(r.subcategories)
            ? (r.subcategories as unknown as Category['subcategories'])
            : [],
        }))
        await db.categories.bulkPut(incoming)
        pulled += incoming.length
      }

      if (txDiff.toPull.length > 0) {
        const incoming: Transaction[] = txDiff.toPull.map((r) => {
          const splits =
            Array.isArray(r.splits) && r.splits.length > 0
              ? (r.splits as unknown as TransactionSplit[])
              : undefined
          return {
            id: r.id,
            type: r.type,
            amount: r.amount,
            accountId: r.account_id,
            toAccountId: r.to_account_id || undefined,
            categoryId: r.category_id || undefined,
            subcategoryId: r.subcategory_id || undefined,
            note: r.note || '',
            date: r.date,
            ...(splits ? { splits } : {}),
            createdAt: r.created_at,
            updatedAt: r.updated_at,
          }
        })
        await db.transactions.bulkPut(incoming)
        pulled += incoming.length
        accountsNeedRecalculation = true
      }

      if (accountsNeedRecalculation) {
        const pulledAccountIds = new Set(accDiff.toPull.map((r) => r.id))
        await syncAccountBalances(
          localManualBases,
          remoteAccs.data || [],
          remoteTxs.data || [],
          pulledAccountIds,
        )
      }

      if (budgetDiff.toPull.length > 0) {
        const incoming: Budget[] = budgetDiff.toPull.map((r) => ({
          id: r.id,
          categoryId: r.category_id,
          month: r.month,
          limitAmount: r.limit_amount,
          rollover: r.rollover,
        }))
        await db.budgets.bulkPut(incoming)
        pulled += incoming.length
      }

      if (goalDiff.toPull.length > 0) {
        const incoming: Goal[] = goalDiff.toPull.map((r) => ({
          id: r.id,
          name: r.name,
          targetAmount: r.target_amount,
          currentAmount: r.current_amount,
          deadline: r.deadline || undefined,
          color: r.color,
          icon: r.icon,
          createdAt: r.created_at,
        }))
        await db.goals.bulkPut(incoming)
        pulled += incoming.length
      }

      if (debtDiff.toPull.length > 0) {
        const incoming: Debt[] = debtDiff.toPull.map((r) => ({
          id: r.id,
          type: r.type,
          personName: r.person_name,
          amount: r.amount,
          paidAmount: r.paid_amount,
          status: r.status,
          dueDate: r.due_date || undefined,
          note: r.note || undefined,
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        }))
        await db.debts.bulkPut(incoming)
        pulled += incoming.length
      }

      if (recDiff.toPull.length > 0) {
        const incoming: Recurring[] = recDiff.toPull.map((r) => {
          const localPosted = localRecMap.get(r.id)?.lastPostedMonth
          const maxPosted =
            [localPosted, r.last_posted_month || undefined]
              .filter((v): v is string => Boolean(v))
              .sort()
              .at(-1)
          return {
            id: r.id,
            type: r.type,
            amount: r.amount,
            accountId: r.account_id,
            categoryId: r.category_id,
            note: r.note || '',
            dayOfMonth: r.day_of_month,
            ...(maxPosted ? { lastPostedMonth: maxPosted } : {}),
            createdAt: r.created_at,
          }
        })
        await db.recurring.bulkPut(incoming)
        pulled += incoming.length
      }

      for (const fix of recLocalPostedFixes) {
        await db.recurring.update(fix.id, { lastPostedMonth: fix.lastPostedMonth })
      }

      await db.meta.put({ key: 'supabaseLastSyncAt', value: now })
    },
  )

  return { pulled, pushed, syncedAt: now }
}

/**
 * Get ISO timestamp of last successful Supabase sync
 */
export async function getLastSyncAt(): Promise<string | null> {
  const row = await db.meta.get('supabaseLastSyncAt')
  return row?.value || null
}
