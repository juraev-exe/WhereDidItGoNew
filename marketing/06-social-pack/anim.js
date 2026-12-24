// Shared timing helpers. Each film exposes window.DURATION, window.ready, window.seek(t) and window.cues.
const clamp = (v) => Math.max(0, Math.min(1, v))
const out = (p) => 1 - Math.pow(1 - p, 3)
const inOut = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2)
const back = (p) => 1 + 2.2 * Math.pow(p - 1, 3) + 1.2 * Math.pow(p - 1, 2)
const ramp = (t, start, dur, ease = out) => ease(clamp((t - start) / dur))
const mix = (a, b, p) => a + (b - a) * p
const $ = (id) => document.getElementById(id)
const q = new URLSearchParams(location.search)
const tall = q.get('format') === 'vertical'
/** '' is English; 'ru' and 'tj' read strings.js and the screens captured in that language. */
const lang = q.get('lang') || ''
document.documentElement.lang = lang === 'tj' ? 'tg' : lang || 'en'
window.missing = []
const L = (s) => {
  if (!lang) return s
  if (window.STRINGS[lang][s] == null) window.missing.push(s)
  return window.STRINGS[lang][s] ?? s
}
for (const el of document.querySelectorAll('[data-l]')) el.innerHTML = L(el.innerHTML.trim())
const shot = (n) => `build/shots/${lang ? `${lang}-` : ''}${n}.png`
/** Opacity envelope for a scene that lives from a to b. */
const live = (t, a, b, fade = 0.25) => (t < a || t >= b ? 0 : Math.min(ramp(t, a, fade), 1 - ramp(t, b - fade, fade)))
const ready = () => Promise.all([...document.images].filter((i) => i.getAttribute("src")).map((i) => i.decode())).then(() => document.fonts.ready)
/** Words rise and unblur one after another. */
function words(el, t, start, gap = 0.12) {
  ;[...el.querySelectorAll('.w')].forEach((w, i) => {
    const p = ramp(t, start + i * gap, 0.45)
    w.style.opacity = p
    w.style.transform = `translateY(${mix(40, 0, p)}px)`
    w.style.filter = `blur(${mix(14, 0, p)}px)`
  })
}
const split = (s) => s.split(' ').map((w) => `<span class="w" style="display:inline-block">${w}</span>`).join(' ')
