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

console.log(failures ? `\n${failures} FAILURES` : '\nAll UI state checks passed.')
process.exit(failures ? 1 : 0)
