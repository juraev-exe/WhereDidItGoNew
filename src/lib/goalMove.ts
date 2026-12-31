import { db } from '@/db'
import { createId } from '@/lib/id'
import type { Transaction } from '@/types/finance'

/** Ids of goal contributions carry the goal they belong to. */
export const goalMoveId = (goalId: string) => `goalmove~${goalId}~${createId()}`
export const goalIdOf = (txId: string) => (txId.startsWith('goalmove~') ? txId.split('~')[1]! : null)

/** Keeps a goal's saved amount in step with the transfer that filled it. */
export async function adjustGoal(tx: Transaction, direction: 1 | -1) {
  const goalId = goalIdOf(tx.id)
  if (!goalId || tx.type !== 'transfer' || tx.toAccountId) return
  const goal = await db.goals.get(goalId)
  if (!goal) return
  await db.goals.update(goalId, { currentAmount: Math.max(0, goal.currentAmount + tx.amount * direction) })
}
