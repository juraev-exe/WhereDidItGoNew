/**
 * Pure merge rules for cloud sync: what was deleted, what a balance really is,
 * and which rows on a second device are the same thing under different ids.
 */
import en from '@/i18n/locales/en'
import ru from '@/i18n/locales/ru'
import tj from '@/i18n/locales/tj'
import type { Account, Budget, Category, Debt, Goal, Recurring, Subcategory, Transaction } from '@/types/finance'

export const SYNC_TABLES = ['accounts', 'categories', 'budgets', 'goals', 'transactions', 'recurring', 'debts'] as const
export type SyncTable = (typeof SYNC_TABLES)[number]

export interface SyncRows {
  accounts: Account[]
  categories: Category[]
  budgets: Budget[]
  goals: Goal[]
  transactions: Transaction[]
  recurring: Recurring[]
  debts: Debt[]
}

/** What this device and the cloud agreed on at the end of the last sync. */
export interface SyncManifest {
  userId: string
  ids: Partial<Record<SyncTable, string[]>>
  /** Account balance before any transaction, per account id. */
  bases: Record<string, number>
  /** When that sync ran. Records written before this was kept have none. */
  syncedAt?: string
}

/** The record of the latest sync on this device, whichever account it was for. */
export const SYNC_MANIFEST_KEY = 'supabaseSyncManifest'
/** Followed by a user id: the record of an account that synced here before another one did. */
export const SYNC_PARKED_PREFIX = 'supabaseSyncManifest:'
/** Written before an upload and removed after it, so a half-finished one can be recognised. */
export const SYNC_PENDING_KEY = 'supabaseSyncPending'
/**
 * Set by a Replace restore on a device that has synced: the next sync makes the cloud match
 * this device, removing rows this device never saw (synced by another device meanwhile) too.
 */
export const SYNC_REPLACED_KEY = 'supabaseReplacedFromBackup'

export function parseManifest(raw: string | undefined, userId?: string): SyncManifest | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as SyncManifest
    const wanted = userId === undefined ? Boolean(parsed.userId) : parsed.userId === userId
    return wanted && parsed.ids && parsed.bases ? parsed : null
  } catch {
    return null
  }
}

/** The record without rows that left the device for a reason that is not this account's deletion. */
export function forgetIds(manifest: SyncManifest, gone: ReadonlyMap<SyncTable, ReadonlySet<string>>): SyncManifest {
  const ids: SyncManifest['ids'] = {}
  for (const table of SYNC_TABLES) ids[table] = (manifest.ids[table] ?? []).filter((id) => !gone.get(table)?.has(id))
  return { ...manifest, ids }
}

/** How much a set of transactions moved each account's stored balance. */
export function balanceEffects(
  accounts: ReadonlyArray<{ id: string; type: string }>,
  transactions: ReadonlyArray<{ type: string; amount: number; accountId: string; toAccountId?: string | null }>,
): Map<string, number> {
  // A credit card balance is money owed, so it moves the opposite way.
  const sign = new Map(accounts.map((a) => [a.id, a.type === 'credit' ? -1 : 1]))
  const effects = new Map<string, number>()
  const add = (id: string, amount: number) => {
    const s = sign.get(id)
    if (s) effects.set(id, (effects.get(id) ?? 0) + s * amount)
  }
  for (const tx of transactions) {
    add(tx.accountId, tx.type === 'income' ? tx.amount : -tx.amount)
    if (tx.type === 'transfer' && tx.toAccountId) add(tx.toAccountId, tx.amount)
  }
  return effects
}

const LOCALES = [en, ru, tj]
const norm = (s: string) => s.trim().toLocaleLowerCase()
const defaultAccountNames = (type: string) =>
  type === 'cash' || type === 'checking' ? LOCALES.map((l) => norm(l.seed.accounts[type])) : []
const defaultCategoryNames = new Set(LOCALES.flatMap((l) => Object.values(l.seed.categories).map(norm)))

export interface Adoption {
  accountIds: Map<string, string>
  categoryIds: Map<string, string>
  /** Kept categories that gained subcategories and must be uploaded again. */
  changedCategories: Category[]
  rows: SyncRows
}

/**
 * On a device's first sync, fold its starter accounts, categories and budgets
 * into the matching cloud rows instead of adding a second copy of each.
 * An account holding different opening money is never folded: that would lose it.
 */
export function adoptRemoteRows(
  local: SyncRows,
  remote: SyncRows,
  localBases: ReadonlyMap<string, number>,
  remoteBases: ReadonlyMap<string, number>,
): Adoption {
  const accountIds = new Map<string, string>()
  const categoryIds = new Map<string, string>()
  const subcategoryIds = new Map<string, string>()
  const changedCategories: Category[] = []

  const localAccountIds = new Set(local.accounts.map((a) => a.id))
  const remoteAccountIds = new Set(remote.accounts.map((a) => a.id))
  const freeAccounts = remote.accounts.filter((a) => !localAccountIds.has(a.id))
  for (const acc of local.accounts) {
    if (remoteAccountIds.has(acc.id)) continue
    const base = localBases.get(acc.id) ?? 0
    const defaults = defaultAccountNames(acc.type)
    const index = freeAccounts.findIndex(
      (r) =>
        r.type === acc.type &&
        r.currency === acc.currency &&
        (norm(r.name) === norm(acc.name) || (defaults.includes(norm(r.name)) && defaults.includes(norm(acc.name)))) &&
        (base === 0 || base === remoteBases.get(r.id)),
    )
    if (index >= 0) accountIds.set(acc.id, freeAccounts.splice(index, 1)[0]!.id)
  }

  const localCategoryIds = new Set(local.categories.map((c) => c.id))
  const remoteCategoryIds = new Set(remote.categories.map((c) => c.id))
  const freeCategories = remote.categories.filter((c) => !localCategoryIds.has(c.id))
  for (const cat of local.categories) {
    if (remoteCategoryIds.has(cat.id)) continue
    const index = freeCategories.findIndex(
      (r) =>
        r.kind === cat.kind &&
        (norm(r.name) === norm(cat.name) ||
          (r.icon === cat.icon && defaultCategoryNames.has(norm(r.name)) && defaultCategoryNames.has(norm(cat.name)))),
    )
    if (index < 0) continue
    const kept = freeCategories.splice(index, 1)[0]!
    categoryIds.set(cat.id, kept.id)

    const subs: Subcategory[] = [...(kept.subcategories ?? [])]
    let grew = false
    for (const sub of cat.subcategories ?? []) {
      const same = subs.find((s) => norm(s.name) === norm(sub.name))
      if (same) subcategoryIds.set(sub.id, same.id)
      else {
        subs.push(sub)
        grew = true
      }
    }
    if (grew) changedCategories.push({ ...kept, subcategories: subs })
  }

  const account = (id: string) => accountIds.get(id) ?? id
  const category = (id: string) => categoryIds.get(id) ?? id
  const subcategory = (id: string) => subcategoryIds.get(id) ?? id
  const remoteBudgets = new Set(remote.budgets.map((b) => `${b.categoryId}|${b.month}`))
  const remoteBudgetIds = new Set(remote.budgets.map((b) => b.id))

  return {
    accountIds,
    categoryIds,
    changedCategories,
    rows: {
      ...local,
      accounts: local.accounts.filter((a) => !accountIds.has(a.id)),
      categories: local.categories.filter((c) => !categoryIds.has(c.id)),
      budgets: local.budgets
        .map((b) => ({ ...b, categoryId: category(b.categoryId) }))
        .filter((b) => remoteBudgetIds.has(b.id) || !remoteBudgets.has(`${b.categoryId}|${b.month}`)),
      transactions: local.transactions.map((t) => ({
        ...t,
        accountId: account(t.accountId),
        ...(t.toAccountId ? { toAccountId: account(t.toAccountId) } : {}),
        ...(t.categoryId ? { categoryId: category(t.categoryId) } : {}),
        ...(t.subcategoryId ? { subcategoryId: subcategory(t.subcategoryId) } : {}),
        ...(t.splits
          ? {
              splits: t.splits.map((s) => ({
                ...s,
                categoryId: category(s.categoryId),
                ...(s.subcategoryId ? { subcategoryId: subcategory(s.subcategoryId) } : {}),
              })),
            }
          : {}),
      })),
      recurring: local.recurring.map((r) => ({
        ...r,
        accountId: account(r.accountId),
        categoryId: category(r.categoryId),
      })),
    },
  }
}
