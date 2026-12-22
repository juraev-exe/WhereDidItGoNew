/**
 * Theme persistence and category ordering checks. Runs the real stores with an
 * in-memory stand-in for the two Dexie tables they touch.
 */
import { createPinia, setActivePinia } from 'pinia'

const attributes = { setAttribute() {}, removeAttribute() {}, animate() {}, style: { setProperty() {} }, classList: { add() {}, remove() {}, toggle() {} }, dataset: {} }
globalThis.window ??= globalThis
globalThis.innerWidth ??= 390
globalThis.innerHeight ??= 800
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} })
globalThis.document ??= { documentElement: attributes, body: attributes, querySelector: () => null, addEventListener() {} }

const { db } = await import('../src/db/index.ts')
const { useSettingsStore } = await import('../src/stores/settings.ts')
const { useCategoriesStore } = await import('../src/stores/categories.ts')

let failures = 0
function eq(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}${ok ? '' : `\n        expected ${JSON.stringify(expected)}\n        got      ${JSON.stringify(actual)}`}`)
}

const meta = new Map()
const cats = new Map()
const define = (name, value) => Object.defineProperty(db, name, { value, configurable: true, writable: true })
define('meta', { put: async (row) => void meta.set(row.key, row.value) })
define('categories', {
  orderBy: () => ({ toArray: async () => saved().map((id) => ({ ...cats.get(id) })) }),
  where: () => ({ equals: (kind) => ({ toArray: async () => [...cats.values()].filter((c) => c.kind === kind) }) }),
  update: async (id, patch) => void cats.set(id, { ...cats.get(id), ...patch }),
})
db.transaction = async (...args) => args.at(-1)()
setActivePinia(createPinia())

// ---- theme ---------------------------------------------------------------
const settings = useSettingsStore()
document.startViewTransition = (apply) => {
  apply()
  const skipped = Promise.reject(new DOMException('Transition was skipped', 'AbortError'))
  return { ready: skipped, updateCallbackDone: Promise.resolve(), finished: Promise.resolve() }
}
await settings.setTheme('light').catch(() => {})
eq('theme is saved when the browser skips the animation', meta.get('theme'), 'light')
eq('theme can be changed again afterwards', settings.themeTransitioning, false)

document.startViewTransition = () => {
  throw new Error('not allowed right now')
}
await settings.setTheme('oled').catch(() => {})
eq('theme still changes when the animation cannot start', [settings.theme, meta.get('theme')], ['oled', 'oled'])

// ---- category order ------------------------------------------------------
const row = (id, kind, sortOrder) => ({ id, name: id, kind, icon: 'x', color: '#000', sortOrder })
const saved = () => [...cats.values()].sort((a, b) => a.sortOrder - b.sortOrder || (a.id < b.id ? -1 : 1)).map((c) => c.id)
function seed(...rows) {
  cats.clear()
  rows.forEach((r) => cats.set(r.id, r))
  store.categories = saved().map((id) => ({ ...cats.get(id) }))
}
const store = useCategoriesStore()

{
  seed(row('a', 'expense', 0), row('b', 'expense', 1), row('c', 'expense', 2))
  // Two moves in a row, the second made before the first save returns.
  const moveDown = (id) => {
    const order = store.categories.map((c) => c.id)
    const i = order.indexOf(id)
    order.splice(i + 1, 0, ...order.splice(i, 1))
    return store.reorderCategories('expense', order)
  }
  await Promise.all([moveDown('a'), moveDown('a')])
  eq('two quick moves in a row both count', saved(), ['b', 'c', 'a'])
}
{
  seed(row('a', 'expense', 0), row('b', 'expense', 1))
  await store.reorderCategories('expense', ['b', 'a', 'missing']).catch(() => {})
  eq('a rejected order leaves the list as it was', store.categories.map((c) => c.id), ['a', 'b'])
}

const { withKindOrder } = await import('../src/lib/category-order.ts').catch(() => ({ withKindOrder: () => [] }))
{
  seed(row('e1', 'expense', 0), row('e2', 'expense', 1), row('i1', 'income', 0), row('i2', 'income', 1))
  const preview = withKindOrder(store.categories, 'expense', ['e2', 'e1']).map((c) => c.id)
  await store.reorderCategories('expense', ['e2', 'e1'])
  eq('mixed-list preview matches what gets saved', preview, saved())
}

// ---- edge scrolling ------------------------------------------------------
const { edgeScrollStep } = await import('../src/lib/edge-scroll.ts').catch(() => ({ edgeScrollStep: () => NaN }))
eq('no scrolling in the middle', edgeScrollStep(400, 0, 700, 16), 0)
eq('scrolls up near the top', edgeScrollStep(20, 0, 700, 16) < 0, true)
eq('scrolls down near the bottom', edgeScrollStep(690, 0, 700, 16) > 0, true)
eq('scrolls faster closer to the edge', edgeScrollStep(695, 0, 700, 16) > edgeScrollStep(650, 0, 700, 16), true)
eq('scroll speed is the same at 60 and 120 frames a second', edgeScrollStep(690, 0, 700, 8) * 2, edgeScrollStep(690, 0, 700, 16))
eq('a stalled frame does not cause a jump', edgeScrollStep(690, 0, 700, 2000) < 60, true)
eq('speed is capped beyond the edge', edgeScrollStep(2000, 0, 700, 16), edgeScrollStep(700, 0, 700, 16))

// ---- swiping between pages -----------------------------------------------
const swipe = await import('../src/lib/swipe.ts').catch(() => ({ swipeAxis: () => NaN, swipeStep: () => NaN, settleDuration: () => NaN }))
const { swipeAxis, swipeStep, settleDuration } = swipe
eq('a tiny movement is not a swipe yet', swipeAxis(6, 2), null)
eq('a sideways movement is a swipe', swipeAxis(-14, 5), 'horizontal')
eq('scrolling down is not a swipe', swipeAxis(9, 20), 'vertical')
eq('a diagonal movement scrolls instead of swiping', swipeAxis(14, 13), 'vertical')
eq('a short slow drag goes back', swipeStep(-60, -0.05, 390), 0)
eq('a long slow drag left opens the next page', swipeStep(-170, 0, 390), 1)
eq('a long slow drag right opens the previous page', swipeStep(170, 0, 390), -1)
eq('a short quick flick opens the next page', swipeStep(-40, -0.8, 390), 1)
eq('flicking back cancels a long drag', swipeStep(-200, 0.8, 390), 0)
eq('a wide screen does not need a longer drag', swipeStep(-170, 0, 1200), 1)
eq('a fast release settles sooner than a slow one', settleDuration(300, 4) < settleDuration(300, 0), true)
eq('settling is never slower than 300 ms', settleDuration(5000, 0) <= 300, true)
eq('settling is never too fast to see', settleDuration(5, 9) >= 160, true)

// ---- category icons by topic ----------------------------------------------
const { CATEGORY_ICON_GROUPS } = await import('../src/lib/categoryIcons.ts')
const { readFileSync } = await import('node:fs')
const iconMap = readFileSync(new URL('../src/components/ui/IconByName.vue', import.meta.url), 'utf8')
const isDrawn = (name) => iconMap.includes(`  '${name}': `) || iconMap.includes(`  ${name}: `)
const iconsFor = (kind) => (CATEGORY_ICON_GROUPS?.[kind] ?? []).flatMap((group) => group.icons.map((entry) => entry.icon))
for (const kind of ['expense', 'income']) {
  const names = iconsFor(kind)
  eq(`${kind} has icons grouped by topic`, names.length > 40, true)
  eq(`${kind} shows no icon twice`, names.filter((name, i) => names.indexOf(name) !== i), [])
  eq(`every ${kind} icon can be drawn`, names.filter((name) => !isDrawn(name)), [])
  eq(`${kind} has no icon from another topic`, ['navigation', 'compass', 'activity', 'brain', 'folder', 'circle'].filter((name) => names.includes(name)), [])
  for (const locale of ['en', 'ru', 'tj']) {
    const { default: messages } = await import(`../src/i18n/locales/${locale}.ts`)
    eq(`${kind} topics are translated (${locale})`, (CATEGORY_ICON_GROUPS?.[kind] ?? [{ key: 'missing' }]).filter((group) => !messages.settings.iconGroups?.[group.key]).map((group) => group.key), [])
  }
}
eq('starter expense icons can be picked', ['utensils', 'car', 'home', 'shopping-bag', 'receipt', 'clapperboard', 'heart-pulse', 'circle-ellipsis'].filter((name) => !iconsFor('expense').includes(name)), [])
eq('starter income icons can be picked', ['briefcase', 'gift', 'plus-circle', 'wallet'].filter((name) => !iconsFor('income').includes(name)), [])
eq('an ordinary quick flick changes the page', swipeStep(60, 0.24, 390), -1)

// ---- navigation bar transparency -----------------------------------------
const glass = await import('../src/lib/nav-glass.ts').catch(() => ({ parseNavTransparency: () => NaN, navGlass: () => ({}) }))
const { DEFAULT_NAV_TRANSPARENCY, parseNavTransparency, navGlass } = glass
eq('a new user gets the default transparency', parseNavTransparency(undefined), DEFAULT_NAV_TRANSPARENCY ?? 'missing')
eq('a damaged saved value falls back to the default', parseNavTransparency('abc'), DEFAULT_NAV_TRANSPARENCY ?? 'missing')
eq('zero is a real choice, not a missing one', parseNavTransparency('0'), 0)
eq('out-of-range values are limited', [parseNavTransparency('-5'), parseNavTransparency('400')], [0, 100])
eq('no transparency is a solid bar', navGlass(0).fill, '100%')
eq('full transparency has no fill', navGlass(100).fill, '0%')
await settings.setNavTransparency?.(35)
eq('the chosen transparency is saved', [settings.navTransparency, meta.get('navTransparency')], [35, '35'])

console.log(failures ? `\n${failures} FAILURES` : '\nAll UI state checks passed.')
process.exit(failures ? 1 : 0)
