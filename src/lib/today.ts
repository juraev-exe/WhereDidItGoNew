import { ref } from 'vue'
import { todayISO } from '@/lib/dates'

/** Today's date as reactive state, so screens left open move on at midnight. */
export const today = ref(todayISO())

export function refreshToday() {
  today.value = todayISO()
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  window.setInterval?.(refreshToday, 30_000)
  document.addEventListener?.('visibilitychange', refreshToday)
}
