import { createId } from '@/lib/id'

/** Ids of goal contributions carry the goal they belong to. */
export const goalMoveId = (goalId: string) => `goalmove~${goalId}~${createId()}`
export const goalIdOf = (txId: string) => (txId.startsWith('goalmove~') ? txId.split('~')[1]! : null)
