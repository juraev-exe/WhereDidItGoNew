export interface ThemeTransitionOrigin {
  x: number
  y: number
}

export function getThemeTransitionOrigin(event: MouseEvent): ThemeTransitionOrigin {
  const target = event.currentTarget
  if (target instanceof HTMLElement) {
    const bounds = target.getBoundingClientRect()
    return {
      x: bounds.left + bounds.width / 2,
      y: bounds.top + bounds.height / 2,
    }
  }

  return { x: window.innerWidth - 64, y: 28 }
}
