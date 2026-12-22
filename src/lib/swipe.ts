/** Decisions shared by every sideways swipe: is it one, where does it go, how fast does it settle. */

export const DECIDE_DISTANCE = 10
const HORIZONTAL_RATIO = 1.2
const FLICK_VELOCITY = 0.2
const MAX_COMMIT_DISTANCE = 140
const MIN_SETTLE = 160
const MAX_SETTLE = 300

/** Null until the finger has moved far enough to tell a swipe from a scroll. */
export function swipeAxis(dx: number, dy: number): 'horizontal' | 'vertical' | null {
  if (Math.abs(dx) < DECIDE_DISTANCE && Math.abs(dy) < DECIDE_DISTANCE) return null
  return Math.abs(dx) > Math.abs(dy) * HORIZONTAL_RATIO ? 'horizontal' : 'vertical'
}

/**
 * Where a released swipe goes: 1 for next, -1 for previous, 0 to go back.
 * A flick decides by its own direction, so flicking back cancels a long drag.
 */
export function swipeStep(offset: number, velocity: number, width: number): 1 | -1 | 0 {
  if (offset === 0) return 0
  const step = offset < 0 ? 1 : -1
  if (Math.abs(velocity) > FLICK_VELOCITY) return velocity < 0 === offset < 0 ? step : 0
  return Math.abs(offset) > Math.min(width * 0.35, MAX_COMMIT_DISTANCE) ? step : 0
}

/** The settle curve starts 2.25x faster than its average, so this carries on at the finger's speed. */
export function settleDuration(distance: number, velocity: number): number {
  const matched = velocity ? (Math.abs(distance) * 2.25) / Math.abs(velocity) : MAX_SETTLE
  return Math.min(MAX_SETTLE, Math.max(MIN_SETTLE, matched))
}

// One finger moves one thing. The innermost element sees each event first, so it gets first refusal.
let claimedBy: number | null = null

export function claimGesture(pointerId: number): boolean {
  if (claimedBy === pointerId) return false
  claimedBy = pointerId
  return true
}

export function releaseGesture() {
  claimedBy = null
}
