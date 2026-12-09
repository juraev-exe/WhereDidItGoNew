import http from 'node:http'
import fs from 'node:fs/promises'
import path from 'node:path'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const publicDir = path.resolve('public')
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
}

const server = http.createServer(async (req, res) => {
  try {
    const clean = (req.url || '/landing.html').split('?')[0]
    const rel = clean === '/' ? 'landing.html' : clean.replace(/^\/+/, '')
    const filePath = path.join(publicDir, rel)
    const data = await fs.readFile(filePath)
    res.writeHead(200, { 'Content-Type': mime[path.extname(filePath)] || 'application/octet-stream' })
    res.end(data)
  } catch {
    res.writeHead(404)
    res.end('Not found')
  }
})

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const { port } = server.address()
const browser = await chromium.launch({ headless: true })

try {
  const page = await browser.newPage()
  await page.goto(`http://127.0.0.1:${port}/landing.html`, { waitUntil: 'networkidle' })

  const before = await page.evaluate(() => {
    const getFilters = (sel) => [...document.querySelectorAll(sel)].map((el) => getComputedStyle(el).filter)
    return {
      total: getFilters('.ttl-dash .ttl-total'),
      cards: getFilters('.ttl-dash .ttl-acc-bal'),
      sidebar: getFilters('.ttl-dash .ttl-side-acc small'),
      delta: getFilters('.ttl-dash .ttl-delta'),
      ledger: getFilters('.ttl-dash .ttl-led-amt'),
    }
  })

  assert.equal(before.cards.length, 3, 'Expected 3 wallet cards ($3,420, $12,500, $280)')
  assert.equal(before.sidebar.length, 3, 'Expected 3 sidebar wallet chips ($3.4K, $12.5K, $280)')
  assert.ok(before.cards.every((f) => f === 'none'), 'Wallet cards should start unblurred')
  assert.ok(before.sidebar.every((f) => f === 'none'), 'Sidebar chips should start unblurred')

  await page.getByRole('button', { name: 'Blur balance' }).click()

  const after = await page.evaluate(() => {
    const getFilters = (sel) => [...document.querySelectorAll(sel)].map((el) => getComputedStyle(el).filter)
    return {
      hasAttr: document.querySelector('.ttl-dash')?.hasAttribute('data-blur'),
      total: getFilters('.ttl-dash .ttl-total'),
      cards: getFilters('.ttl-dash .ttl-acc-bal'),
      sidebar: getFilters('.ttl-dash .ttl-side-acc small'),
      delta: getFilters('.ttl-dash .ttl-delta'),
      ledger: getFilters('.ttl-dash .ttl-led-amt'),
    }
  })

  assert.equal(after.hasAttr, true, '.ttl-dash must set data-blur when blurred')
  for (const [group, filters] of Object.entries(after)) {
    if (group === 'hasAttr') continue
    assert.ok(filters.length > 0, `Expected elements for ${group}`)
    assert.ok(filters.every((f) => f.includes('blur(')), `${group} failed blur check: ${JSON.stringify(filters)}`)
  }

  console.log('ok    landing balance blur masks hero total, $12,500 cards, $12.5K sidebar chips, delta, and ledger amounts')
} finally {
  await browser.close()
  server.close()
}
