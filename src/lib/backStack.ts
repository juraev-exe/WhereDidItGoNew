import { onScopeDispose, watch } from 'vue'

interface Overlay {
  close: () => void
  onLockScreen: () => boolean
}

/** Open sheets and dialogs, newest last, so Android Back can close the top one. */
const stack: Overlay[] = []

/** While `locked`, only the lock screen's own dialogs may close. */
export function closeTopOverlay(locked = false): boolean {
  const top = [...stack].reverse().find((o) => !locked || o.onLockScreen())
  top?.close()
  return !!top
}

export function useBackToClose(isOpen: () => boolean, close: () => void, onLockScreen: () => boolean = () => false) {
  const overlay: Overlay = { close, onLockScreen }
  const drop = () => {
    const i = stack.indexOf(overlay)
    if (i !== -1) stack.splice(i, 1)
  }
  watch(
    isOpen,
    (open) => {
      drop()
      if (open) stack.push(overlay)
    },
    { immediate: true },
  )
  onScopeDispose(drop)
}
