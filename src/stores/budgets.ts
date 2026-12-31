import { defineStore } from 'pinia'
import { ref } from 'vue'
import { liveQuery } from 'dexie'
import { db } from '@/db'
import { createId } from '@/lib/id'
import { monthKey, previousMonthKey } from '@/lib/dates'
import type { Budget } from '@/types/finance'

export const useBudgetsStore = defineStore('budgets', () => {
  const budgets = ref<Budget[]>([])
  let sub: { unsubscribe: () => void } | null = null

  function start() {
    if (sub) return
    sub = liveQuery(() => db.budgets.toArray()).subscribe({
      next: (rows) => {
        budgets.value = rows
      },
      error: (err) => {
        console.error('Failed to subscribe to budgets liveQuery:', err)
      },
    })
  }

  function stop() {
    sub?.unsubscribe()
    sub = null
  }

  function forMonth(month = monthKey()) {
    return budgets.value.filter((b) => b.month === month)
  }

  async function upsertBudget(
    categoryId: string,
    limitAmount: number,
    month = monthKey(),
    rollover?: boolean,
    newId = createId('bud'),
  ) {
    const existing =
      budgets.value.find((b) => b.categoryId === categoryId && b.month === month) ??
      (await db.budgets.where('[categoryId+month]').equals([categoryId, month]).first())
    if (existing) {
      if (limitAmount <= 0) {
        await db.budgets.delete(existing.id)
        return null
      }
      const nextRollover = rollover !== undefined ? rollover : existing.rollover
      await db.budgets.update(existing.id, { limitAmount, rollover: nextRollover })
      return { ...existing, limitAmount, rollover: nextRollover }
    }
    if (limitAmount <= 0) return null
    const budget: Budget = {
      id: newId,
      categoryId,
      month,
      limitAmount,
      rollover: rollover ?? false,
    }
    await db.budgets.add(budget)
    return budget
  }

  async function removeBudget(id: string) {
    const removed = await db.budgets.get(id)
    await db.budgets.delete(id)
    // Without this, removing a month's last budget copies last month straight back.
    if (removed) await skipCarry(removed.month)
  }

  async function copyMonth(fromMonth: string, toMonth: string) {
    if (fromMonth === toMonth) return []
    const source = await db.budgets.where('month').equals(fromMonth).toArray()
    const created: Budget[] = []
    for (const row of source) {
      // The id comes from what is copied, so two devices copying the same month sync as one row.
      const id = `bud_${row.categoryId}_${toMonth}`
      const next = await upsertBudget(row.categoryId, row.limitAmount, toMonth, row.rollover, id)
      if (next) created.push(next)
    }
    return created
  }

  async function clearMonth(month: string) {
    const rows = await db.budgets.where('month').equals(month).toArray()
    if (!rows.length) return
    await db.budgets.bulkDelete(rows.map((b) => b.id))
  }

  const carryPromises = new Map<string, Promise<'copied' | 'none'>>()

  async function carryForwardIfNeeded(month = monthKey()): Promise<'copied' | 'none'> {
    const inflight = carryPromises.get(month)
    if (inflight) return inflight
    const promise = (async (): Promise<'copied' | 'none'> => {
      const existingCount = await db.budgets.where('month').equals(month).count()
      if (existingCount) return 'none'
      const prev = previousMonthKey(month)
      const sourceCount = await db.budgets.where('month').equals(prev).count()
      if (!sourceCount) return 'none'
      const skipped = await db.meta.get(`budgetCopySkipped:${month}`)
      if (skipped?.value === 'true') return 'none'
      await copyMonth(prev, month)
      await db.meta.put({ key: `budgetAutoCopied:${month}`, value: 'true' })
      return 'copied'
    })().finally(() => {
      carryPromises.delete(month)
    })
    carryPromises.set(month, promise)
    return promise
  }

  async function skipCarry(month: string) {
    await db.meta.put({ key: `budgetCopySkipped:${month}`, value: 'true' })
  }

  return {
    budgets,
    start,
    stop,
    forMonth,
    upsertBudget,
    removeBudget,
    copyMonth,
    clearMonth,
    carryForwardIfNeeded,
    skipCarry,
  }
})
