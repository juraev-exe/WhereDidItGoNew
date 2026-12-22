/** How see-through the navigation bar is, from 0 (solid) to 100 (clear). */
export const DEFAULT_NAV_TRANSPARENCY = 80

export function parseNavTransparency(value: string | number | undefined | null): number {
  const parsed = Number.parseFloat(String(value ?? ''))
  if (!Number.isFinite(parsed)) return DEFAULT_NAV_TRANSPARENCY
  return Math.min(100, Math.max(0, Math.round(parsed)))
}

/** The page behind the bar gets clearer along with it, with a little blur left so the labels stay readable. */
export function navGlass(transparency: number) {
  const clear = transparency / 100
  return {
    fill: `${100 - transparency}%`,
    blur: `${Math.round(32 - 30 * clear)}px`,
    scrim: String(Math.round((1 - clear) * 100) / 100),
  }
}

export function applyNavGlass(transparency: number) {
  const { fill, blur, scrim } = navGlass(transparency)
  const { style } = document.documentElement
  style.setProperty('--nav-fill', fill)
  style.setProperty('--nav-blur', blur)
  style.setProperty('--nav-scrim', scrim)
}
