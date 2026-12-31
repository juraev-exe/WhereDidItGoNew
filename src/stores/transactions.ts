import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { format, subDays } from 'date-fns'
import { liveQuery } from 'dexie'
import { db } from '@/db'
import { parseLocalDay } from '@/lib/dates'
import { today } from '@/lib/today'
import { goalIdOf } from '@/lib/goalMove'
import { createId } from '@/lib/id'
import { nowISO, todayISO } from '@/lib/dates'
import { useAccountsStore } from '@/stores/accounts'
import { usePremiumStore } from '@/stores/premium'
import { recordTransactionForAdPacing } from '@/services/native/ads'
import { resolveUpdatedSplits, validateSplits } from '@/services/splits'
import type { Transaction, TransactionSplit, TransactionType } from '@/types/finance'

export interface TxInput {
  type: TransactionType
  amount: number
  accountId: string
  toAccountId?: string
  categoryId?: string
  subcategoryId?: string
  note?: string
  date?: string
  splits?: TransactionSplit[]
  /** Only for entries the app creates itself, which need the same id on every device. */
  id?: string
  updatedAt?: string
}

/** Keeps a goal's saved amount in step with the transfer that filled it. */
async function adjustGoal(tx: Transaction, direction: 1 | -1) {
  const goalId = goalIdOf(tx.id)
  if (!goalId || tx.type !== 'transfer' || tx.toAccountId) return
  const goal = await db.goals.get(goalId)
  if (!goal) return
  await db.goals.update(goalId, { currentAmount: Math.max(0, goal.currentAmount + tx.amount * direction) })
}

export const useTransactionsStore = defineStore('transactions', () => {
  const transactions = ref<Transaction[]>([])
  const loadState = ref<'loading' | 'ready' | 'error'>('loading')
  let hasLoaded = false
  let sub: { unsubscribe: () => void } | null = null

  function start() {
    if (sub) return
    if (!hasLoaded) loadState.value = 'loading'
    sub = liveQuery(() => db.transactions.orderBy('date').reverse().toArray()).subscribe({
      next: (rows) => {
        // Secondary sort by createdAt for same day
        transactions.value = rows.sort((a, b) => {
          if (a.date === b.date) return b.createdAt.localeCompare(a.createdAt)
          return b.date.localeCompare(a.date)
        })
        hasLoaded = true
        loadState.value = 'ready'
      },
      error: (err) => {
        console.error('Failed to subscribe to transactions liveQuery:', err)
        if (!hasLoaded) loadState.value = 'error'
      },
    })
  }

  function retry() {
    stop()
    hasLoaded = false
    loadState.value = 'loading'
    start()
  }

  function stop() {
    sub?.unsubscribe()
    sub = null
  }

  const recent = computed(() => transactions.value.slice(0, 5))

  const streak = computed(() => {
    const dates = new Set(transactions.value.map((t) => t.date.slice(0, 10)))
    const now = parseLocalDay(today.value)
    const todayKey = today.value
    const activeToday = dates.has(todayKey)

    let currentStreak = 0
    let checkDate = activeToday ? now : subDays(now, 1)

    while (dates.has(format(checkDate, 'yyyy-MM-dd'))) {
      currentStreak++
      checkDate = subDays(checkDate, 1)
    }

    return {
      current: currentStreak,
      activeToday,
    }
  })

  async function signedFlowDelta(accountId: string, flow: 'in' | 'out', amount: number) {
    const acc = await db.accounts.get(accountId)
    const isCredit = acc?.type === 'credit'
    // Assets: in +, out −. Credit `balance` is amount owed: spend/advance +, payment −.
    if (isCredit) return flow === 'out' ? amount : -amount
    return flow === 'out' ? -amount : amount
  }

  async function applyBalanceEffects(tx: Transaction, direction: 1 | -1) {
    const accounts = useAccountsStore()
    if (tx.type === 'expense') {
      const delta = await signedFlowDelta(tx.accountId, 'out', tx.amount)
      await accounts.adjustBalance(tx.accountId, delta * direction)
    } else if (tx.type === 'income') {
      const delta = await signedFlowDelta(tx.accountId, 'in', tx.amount)
      await accounts.adjustBalance(tx.accountId, delta * direction)
    } else if (tx.type === 'transfer') {
      const fromDelta = await signedFlowDelta(tx.accountId, 'out', tx.amount)
      await accounts.adjustBalance(tx.accountId, fromDelta * direction)
      if (tx.toAccountId) {
        const toDelta = await signedFlowDelta(tx.toAccountId, 'in', tx.amount)
        await accounts.adjustBalance(tx.toAccountId, toDelta * direction)
      }
    }
  }

  async function addTransaction(input: TxInput) {
    if (!Number.isFinite(input.amount) || input.amount <= 0) {
      throw new Error('Amount must be a valid positive number')
    }
    if (!input.accountId) {
      throw new Error('Account is required')
    }
    if (input.type === 'transfer' && input.toAccountId && input.accountId === input.toAccountId) {
      throw new Error('Source and destination accounts must be different')
    }
    if (input.splits?.length) {
      const v = validateSplits(input.splits, Math.round(input.amount))
      if (!v.valid) {
        throw new Error(v.error || 'Invalid splits')
      }
    }
    const tx: Transaction = {
      id: input.id ?? createId('tx'),
      type: input.type,
      amount: Math.round(input.amount),
      accountId: input.accountId,
      toAccountId: input.type === 'transfer' ? input.toAccountId : undefined,
      categoryId: input.type === 'transfer' ? undefined : input.categoryId,
      subcategoryId: input.type === 'transfer' ? undefined : input.subcategoryId || undefined,
      note: input.note?.trim() ?? '',
      date: input.date ?? todayISO(),
      splits: input.type === 'transfer' ? undefined : (input.splits?.length ? input.splits : undefined),
      createdAt: nowISO(),
      updatedAt: input.updatedAt ?? nowISO(),
    }
    await db.transaction('rw', db.transactions, db.accounts, async () => {
      await db.transactions.add(tx)
      await applyBalanceEffects(tx, 1)
    })
    const premium = usePremiumStore()
    recordTransactionForAdPacing(premium.isPremiumUser)
    return tx
  }

  async function updateTransaction(id: string, input: TxInput) {
    if (!Number.isFinite(input.amount) || input.amount <= 0) {
      throw new Error('Amount must be a valid positive number')
    }
    if (!input.accountId) {
      throw new Error('Account is required')
    }
    if (input.type === 'transfer' && input.toAccountId && input.accountId === input.toAccountId) {
      throw new Error('Source and destination accounts must be different')
    }
    if (input.splits?.length) {
      const v = validateSplits(input.splits, Math.round(input.amount))
      if (!v.valid) {
        throw new Error(v.error || 'Invalid splits')
      }
    }
    const existing = await db.transactions.get(id)
    if (!existing) throw new Error('Transaction not found')

    const next: Transaction = {
      ...existing,
      type: input.type,
      amount: Math.round(input.amount),
      accountId: input.accountId,
      toAccountId: input.type === 'transfer' ? input.toAccountId : undefined,
      categoryId: input.type === 'transfer' ? undefined : input.categoryId,
      subcategoryId: input.type === 'transfer' ? undefined : input.subcategoryId || undefined,
      note: input.note?.trim() ?? '',
      date: input.date ?? existing.date,
      splits: resolveUpdatedSplits(input.type, input.splits, existing.splits),
      updatedAt: nowISO(),
    }

    await db.transaction('rw', db.transactions, db.accounts, db.goals, async () => {
      await applyBalanceEffects(existing, -1)
      await db.transactions.put(next)
      await applyBalanceEffects(next, 1)
      await adjustGoal(existing, -1)
      await adjustGoal(next, 1)
    })
    return next
  }

  async function deleteTransaction(id: string) {
    const existing = await db.transactions.get(id)
    if (!existing) return
    await db.transaction('rw', db.transactions, db.accounts, db.goals, async () => {
      await applyBalanceEffects(existing, -1)
      await db.transactions.delete(id)
      await adjustGoal(existing, -1)
    })
    return existing
  }

  async function restoreTransaction(tx: Transaction) {
    await db.transaction('rw', db.transactions, db.accounts, db.goals, async () => {
      await db.transactions.put(tx)
      await applyBalanceEffects(tx, 1)
      await adjustGoal(tx, 1)
    })
    return tx
  }

  function byId(id: string) {
    return transactions.value.find((t) => t.id === id)
  }

  return {
    transactions,
    loadState,
    recent,
    streak,
    start,
    stop,
    retry,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    restoreTransaction,
    byId,
  }
})
