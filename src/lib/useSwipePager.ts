import { nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch, type Ref } from 'vue'
import { rubberband, VelocityTracker } from '@/lib/motion'
import { claimGesture, DECIDE_DISTANCE, releaseGesture, settleDuration, swipeAxis, swipeStep } from '@/lib/swipe'

type Direction = 1 | -1

interface SwipePagerOptions {
  /** Listens for the swipe. */
  root: Ref<HTMLElement | null>
  /** Holds the panes: direct children marked with `data-pane="<key>"`. */
  track: Ref<HTMLElement | null>
  /** The key that should be showing. Changing it slides there. */
  current: () => string
  neighbour: (direction: Direction) => string | null
  /** 0 fades instead of sliding. */
  direction: (from: string, to: string) => Direction | 0
  /** Called when a swipe is released far enough. Must end up changing `current`. */
  commit: (key: string) => unknown
  enabled?: () => boolean
  /** How far the page is towards `key`, or null when the finger lets go. */
  onDrag?: (key: string | null, progress: number) => void
  /** New panes start at the top of the page instead of keeping the scroll position. */
  scrollToTop?: boolean
  /** Leaves the swipe to an outer pager when there is nothing to show in that direction. */
  nested?: boolean
}

const EASING = 'cubic-bezier(0.32, 0.72, 0, 1)'
const NO_SWIPE = 'input, textarea, select, [contenteditable="true"], [role="dialog"], [data-h-scroll], [data-no-swipe]'

function startsOnOwnGesture(target: EventTarget | null, root: HTMLElement) {
  if (!(target instanceof Element)) return false
  if (target.closest(NO_SWIPE)) return true
  for (let el: Element | null = target; el && el !== root; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true
  }
  return false
}

const shift = (px: number) => `translate3d(${px}px, 0, 0)`

/**
 * Panes that follow the finger, with the next one visible beside the current one.
 * Taps and swipes share one path: both change `current`, and the panes slide
 * from wherever they are now, so a new move can take over a running one.
 */
export function useSwipePager(options: SwipePagerOptions) {
  const { root, track } = options
  const current = ref(options.current())
  const keys = shallowRef<string[]>(current.value ? [current.value] : [])
  const moving = ref(false)

  let other: string | null = null
  let side: Direction = 1
  let offset = 0
  let animations: Animation[] = []
  let releaseVelocity = 0

  let pointerId: number | null = null
  let dragging = false
  let startX = 0
  let startY = 0
  let dragBase = 0
  let suppressClick = false
  const tracker = new VelocityTracker()

  const width = () => track.value?.clientWidth || window.innerWidth
  const pane = (key: string | null) =>
    Array.from(track.value?.children ?? []).find(
      (el): el is HTMLElement => el instanceof HTMLElement && el.dataset.pane === key,
    )

  function place() {
    const now = pane(current.value)
    const beside = pane(other)
    if (now) now.style.transform = shift(offset)
    if (beside) beside.style.transform = shift(offset + side * width())
  }

  /** Lines a floating pane up with the screen, ending at its bottom edge so it can't stretch the page. */
  function anchor(el: HTMLElement, top: number) {
    const trackTop = track.value?.getBoundingClientRect().top ?? 0
    el.style.top = `${top}px`
    el.style.height = `${Math.max(0, window.innerHeight - trackTop - top)}px`
  }

  function release(el: HTMLElement | undefined) {
    if (!el) return
    el.style.transform = ''
    el.style.top = ''
    el.style.height = ''
  }

  function showOnly(...wanted: Array<string | null>) {
    // Panes keep their place in the DOM: moving a node restarts its animations.
    const kept = keys.value.filter((key) => wanted.includes(key))
    keys.value = [...kept, ...wanted.filter((key): key is string => key !== null && !kept.includes(key))]
  }

  /** Freezes a running slide where it is on screen. */
  function halt() {
    if (!animations.length) return
    const el = pane(current.value)
    if (el) offset = new DOMMatrixReadOnly(getComputedStyle(el).transform).m41
    animations.forEach((animation) => animation.cancel())
    animations = []
    place()
  }

  function finish() {
    animations = []
    offset = 0
    other = null
    release(pane(current.value))
    showOnly(current.value)
    moving.value = false
  }

  function settle(velocity: number) {
    const from = offset
    offset = 0
    place()
    if (!from || matchMedia('(prefers-reduced-motion: reduce)').matches) return finish()

    const timing = { duration: settleDuration(from, velocity), easing: EASING }
    const slide = (el: HTMLElement | undefined, rest: number) =>
      el?.animate([{ transform: shift(from + rest) }, { transform: shift(rest) }], timing)
    const running = [slide(pane(current.value), 0), slide(pane(other), side * width())].filter(
      (animation): animation is Animation => Boolean(animation),
    )
    animations = running
    Promise.all(running.map((animation) => animation.finished)).then(
      () => animations === running && finish(),
      () => {}, // Cancelled: whatever took over also cleans up.
    )
  }

  function showNeighbour(direction: Direction) {
    const key = options.neighbour(direction)
    if (key === other && (key === null || side === direction)) return
    const pageHeight = document.documentElement.scrollHeight
    other = key
    side = direction
    showOnly(current.value, key)
    if (!key) return
    void nextTick(() => {
      const el = pane(key)
      if (other !== key || !el) return
      // Show it where it will be once open, when a shorter page may have scrolled up.
      const shorter = (pane(current.value)?.offsetHeight ?? 0) - el.offsetHeight
      const scrollAfter = options.scrollToTop
        ? 0
        : Math.min(window.scrollY, Math.max(0, pageHeight - window.innerHeight - shorter))
      anchor(el, window.scrollY - scrollAfter)
      place()
    })
  }

  watch(options.current, async (to) => {
    const from = current.value
    if (!to || to === from) return
    halt()
    // Going back mid-swipe ends the drag here, because its release is no longer ours to see.
    if (dragging) options.onDrag?.(null, 0)
    pointerId = null
    dragging = false
    const scrollBefore = window.scrollY
    const direction = from ? options.direction(from, to) : 0
    const velocity = releaseVelocity
    releaseVelocity = 0

    if (to === other) {
      offset += side * width()
      side = side === 1 ? -1 : 1
      other = from
    } else {
      offset = direction ? offset + direction * width() : 0
      side = direction === 1 ? -1 : 1
      other = direction ? from : null
    }
    current.value = to
    moving.value = true
    showOnly(to, other)
    await nextTick()
    if (current.value !== to) return

    const entering = pane(to)
    const leaving = pane(other)
    release(entering)
    if (leaving) leaving.style.height = '0px'
    if (options.scrollToTop) window.scrollTo({ top: 0, behavior: 'instant' })
    if (leaving) anchor(leaving, window.scrollY - scrollBefore)
    settle(velocity)
    if (!direction && from) entering?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' })
  })

  function onPointerDown(e: PointerEvent) {
    if (dragging || !e.isPrimary || e.button !== 0) return
    releaseGesture()
    pointerId = null
    const el = root.value
    if (!el || !current.value || options.enabled?.() === false || startsOnOwnGesture(e.target, el)) return
    pointerId = e.pointerId
    startX = e.clientX
    startY = e.clientY
    tracker.reset(e.clientX, e.clientY, e.timeStamp)
  }

  function beginDrag(e: PointerEvent, dx: number) {
    const leaveToOuter = options.nested && !animations.length && !options.neighbour(dx < 0 ? 1 : -1)
    if (leaveToOuter || !claimGesture(e.pointerId)) return false
    halt()
    // Skip only the distance used to recognise the swipe: a quick flick can arrive as one big move.
    dragBase = offset - Math.sign(dx) * Math.min(Math.abs(dx), DECIDE_DISTANCE)
    dragging = true
    moving.value = true
    root.value?.setPointerCapture(e.pointerId)
    window.getSelection()?.removeAllRanges()
    return true
  }

  function onPointerMove(e: PointerEvent) {
    if (e.pointerId !== pointerId) return
    tracker.addSample(e.clientX, e.clientY, e.timeStamp)
    const dx = e.clientX - startX
    if (!dragging) {
      const axis = swipeAxis(dx, e.clientY - startY)
      if (!axis) return
      if (axis === 'vertical' || !beginDrag(e, dx)) {
        pointerId = null
        return
      }
    }
    const raw = dragBase + dx
    if (raw) showNeighbour(raw < 0 ? 1 : -1)
    const limit = width()
    offset = other ? Math.max(-limit, Math.min(limit, raw)) : rubberband(raw, limit, 0.25)
    place()
    options.onDrag?.(other, Math.abs(offset) / limit)
  }

  function onPointerEnd(e: PointerEvent) {
    if (e.pointerId !== pointerId) return
    pointerId = null
    if (!dragging) return
    dragging = false
    suppressClick = true
    setTimeout(() => (suppressClick = false), 0)

    tracker.addSample(e.clientX, e.clientY, e.timeStamp)
    const velocity = tracker.getVelocity().vx
    const step = e.type === 'pointercancel' ? 0 : swipeStep(offset, velocity, width())
    options.onDrag?.(null, 0)
    const target = other
    if (!target || step !== side) return settle(velocity)

    releaseVelocity = velocity
    void Promise.resolve(options.commit(target))
      .catch(() => {})
      .then(() => nextTick())
      .then(() => {
        if (current.value === target || dragging) return
        releaseVelocity = 0
        settle(0)
      })
  }

  function onClick(e: MouseEvent) {
    if (!suppressClick) return
    e.preventDefault()
    e.stopPropagation()
  }

  // Dragging a link or image with a mouse would otherwise end the swipe.
  function onDragStart(e: DragEvent) {
    if (pointerId !== null) e.preventDefault()
  }

  onMounted(() => {
    const el = root.value
    if (!el) return
    el.addEventListener('pointerdown', onPointerDown)
    el.addEventListener('pointermove', onPointerMove)
    el.addEventListener('pointerup', onPointerEnd)
    el.addEventListener('pointercancel', onPointerEnd)
    el.addEventListener('dragstart', onDragStart)
    el.addEventListener('click', onClick, true)
  })

  onBeforeUnmount(() => animations.forEach((animation) => animation.cancel()))

  return { current, keys, moving }
}
