const EDGE_SIZE = 72
const MAX_SPEED = 0.85 // px per ms
const MAX_ELAPSED = 50

/** Pixels to scroll for `elapsed` ms of dragging: negative is up, 0 away from both edges. */
export function edgeScrollStep(y: number, top: number, bottom: number, elapsed: number): number {
  const maxStep = MAX_SPEED * Math.min(elapsed, MAX_ELAPSED)
  const intoTop = Math.min(top + EDGE_SIZE - y, EDGE_SIZE)
  if (intoTop > 0) return -(intoTop / EDGE_SIZE) * maxStep
  const intoBottom = Math.min(y - (bottom - EDGE_SIZE), EDGE_SIZE)
  if (intoBottom > 0) return (intoBottom / EDGE_SIZE) * maxStep
  return 0
}
