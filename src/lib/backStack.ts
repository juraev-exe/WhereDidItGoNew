import { onUnmounted, watch } from 'vue'

/** Open sheets and dialogs, newest last, so Android Back can close the top one. */
const stack: Array<() => void> = []

export function closeTopOverlay(): boolean {
  const close = stack.at(-1)
  close?.()
  return !!close
}

export function useBackToClose(isOpen: () => boolean, close: () => void) {
  const drop = () => {
    const i = stack.indexOf(close)
    if (i !== -1) stack.splice(i, 1)
  }
  watch(
    isOpen,
    (open) => {
      drop()
      if (open) stack.push(close)
    },
    { immediate: true },
  )
  onUnmounted(drop)
}
