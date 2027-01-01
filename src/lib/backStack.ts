import { onUnmounted, watch } from 'vue'

interface Entry {
  close: () => void
  /** Part of the PIN lock screen, so Back may close it while the app is locked. */
  lockLayer: boolean
}

/** Open sheets and dialogs, newest last, so Android Back can close the top one. */
const stack: Entry[] = []

/**
 * Closes the newest open sheet or dialog. While the app is locked, only one that
 * belongs to the lock screen counts: the page behind the lock must not react.
 */
export function closeTopOverlay(options: { locked?: boolean } = {}): boolean {
  const top = stack.at(-1)
  if (!top || (options.locked && !top.lockLayer)) return false
  top.close()
  return true
}

export function useBackToClose(
  isOpen: () => boolean,
  close: () => void,
  options: { lockLayer?: () => boolean } = {},
) {
  const entry: Entry = { close, lockLayer: false }
  const drop = () => {
    const i = stack.indexOf(entry)
    if (i !== -1) stack.splice(i, 1)
  }
  watch(
    isOpen,
    (open) => {
      drop()
      if (open) {
        entry.lockLayer = options.lockLayer?.() ?? false
        stack.push(entry)
      }
    },
    { immediate: true },
  )
  onUnmounted(drop)
}
