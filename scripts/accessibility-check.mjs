import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { serve } from './serve.mjs'

// Exercise sequential keyboard navigation without directly focusing the destination.
async function tabTo(page, target) {
  const maximum = await page.locator('a,button,summary,input,select,textarea,[tabindex]').count() + 3
  for (let index = 0; index < maximum; index++) {
    if (await target.evaluate(node => node === document.activeElement)) return
    await page.keyboard.press('Tab')
  }
  assert.fail('Unreachable by Tab: ' + target)
}

async function activate(page, target) {
  await tabTo(page, target)
  await page.keyboard.press('Enter')
}

// Simulate text-only enlargement, including sizes declared in px, at a fixed layout width.
async function enlargeText(page) {
  await page.evaluate(() => {
    const sizes = Array.from(document.querySelectorAll('body,body *'), node =>
      [node, parseFloat(getComputedStyle(node).fontSize)])
    for (const [node, size] of sizes) node.style.setProperty('font-size', size * 2 + 'px', 'important')
  })
}

async function inspectWidth(page, scope) {
  return page.evaluate(selector => {
    const overflows = Array.from(document.querySelectorAll(selector + ' *')).filter(node => {
      if (!node.checkVisibility()) return false
      const rect = node.getBoundingClientRect()
      return rect.right > innerWidth + 1 || rect.left < -1
    })
    return [...new Set(overflows.map(node => node.id || node.tagName + ' in ' + node.parentElement.id))]
  }, scope)
}

const server = await serve()
let browser
try {
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const url = 'http://127.0.0.1:' + server.address().port + '/?seed=42'
  await page.clock.install()
  await page.goto(url)
  const action = page.locator('#survey-action')
  await page.locator('#survey-action:enabled').waitFor()
  await page.evaluate(async () => {
    const model = await import('./contract.js')
    const store = (await import('./profile-store.js')).createProfileStore()
    const profile = await store.peek()
    const run = model.beginSurvey(profile, 42)
    await store.save(profile, model.endSurvey(model.settleSurvey(run, run.survey.attemptId, 'hauled', 'chain-eater', 98)))
  })
  await page.reload()
  await page.locator('#survey-action:enabled').waitFor()
  const shortTargets = await page.locator('#survey-panel summary').evaluateAll(nodes => nodes
    .filter(node => node.checkVisibility() && node.getBoundingClientRect().height < 44)
    .map(node => node.textContent.trim() + ' (' + Math.round(node.getBoundingClientRect().height) + 'px)'))
  await enlargeText(page)
  const saved = () => page.evaluate(async () => (await import('./profile-store.js')).createProfileStore().peek())
  const enlarged = await page.locator('#survey-notice').evaluate(node => parseFloat(getComputedStyle(node).fontSize))
  assert.equal(enlarged, 30)
  const widthIssues = new Set()
  async function checkWorkshop() {
    for (const id of await inspectWidth(page, '#survey-panel')) widthIssues.add(id)
  }
  const settings = page.locator('#input-settings')
  await activate(page, page.getByText('Keyboard, sound & thumb controls', { exact: true }))
  await checkWorkshop()
  const mirror = settings.getByLabel('Mirror thumb controls')
  await tabTo(page, mirror)
  // Interrupt this one write after the primary put to verify retry and atomicity.
  const before = await saved()
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function(value, key) {
      if (key === 'backup') {
        IDBObjectStore.prototype.put = put
        throw new DOMException('Simulated interrupted settings save', 'QuotaExceededError')
      }
      return put.call(this, value, key)
    }
  })
  await page.keyboard.press('Space')
  await page.getByRole('button', {name: 'Retry', exact: true}).waitFor()
  assert.ok(await action.evaluate(node => document.activeElement === node), 'retry must receive focus')
  assert.deepEqual(await saved(), before)
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => document.body.classList.contains('mirror-controls'))
  const down = settings.getByLabel('Steer down')
  await tabTo(page, down)
  await page.keyboard.press('q')
  await page.waitForFunction(() => document.querySelector('#survey-action').textContent === 'Preview survey')
  assert.equal((await saved()).settings.bindings?.ArrowDown, 'KeyQ')
  await activate(page, page.locator('#field-kit-bench summary').first())
  await checkWorkshop()
  await activate(page, page.locator('#hollow-orders > summary'))
  await checkWorkshop()
  await activate(page, page.locator('#survey-storage > summary'))
  await checkWorkshop()
  assert.ok(await page.locator('#survey-item').isVisible(), 'banked gear should be available')
  await tabTo(page, page.locator('#survey-item'))
  assert.ok(await page.evaluate(() => window.scrollY > 0), 'keyboard should scroll to banked gear')

  const files = page.locator('#save-files')
  await activate(page, files.locator('summary'))
  await checkWorkshop()
  const original = await saved()
  assert.equal(original.settings.bindings?.ArrowDown, 'KeyQ', 'binding remains after keyboard navigation')
  const file = files.locator('input')
  const upload = async profile => {
    const chosen = page.waitForEvent('filechooser')
    await activate(page, file)
    await (await chosen).setFiles({name: 'save.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(profile))})
  }
  await upload({ ...original, schemaVersion: 999 })
  await files.getByText(/Import failed/).waitFor()
  assert.deepEqual(await saved(), original)
  await upload({ ...original, tutorial: 'dismissed' })
  await activate(page, files.locator('[data-apply]'))
  await files.getByText('Imported save restored.', {exact: true}).waitFor()
  assert.equal((await saved()).tutorial, 'dismissed')
  if (!(await files.evaluate(node => node.open))) await activate(page, files.locator('summary'))
  const pendingDownload = page.waitForEvent('download')
  await activate(page, files.locator('[data-original]'))
  const downloaded = await pendingDownload
  assert.equal(downloaded.suggestedFilename(), 'gravehook-before-import.json')
  assert.deepEqual(JSON.parse(await readFile(await downloaded.path(), 'utf8')), original)
  if (widthIssues.size) console.log('Off-screen in the enlarged workshop:', [...widthIssues].join(', '))
  console.log('Populated portrait workshop: Tab reached settings, gear and save controls at 200% text. A failed write focused Retry, retried once, and the original save downloaded intact.')

  await page.goto(url + '&mode=practice')
  await page.waitForFunction(() => window.gravehookDive?.snapshot().phase === 'steering')
  const reel = await page.locator('#dive-reel').boundingBox()
  const pause = await page.locator('#dive-pause').boundingBox()
  assert.ok(reel.x > pause.x, 'mirrored reel must be to the right of pause')
  const stage = page.locator('#dive-stage')
  assert.match(await stage.getAttribute('aria-label'), /down Q\b/i)
  assert.ok((await stage.getAttribute('aria-keyshortcuts')).split(' ').includes('Q'))
  await tabTo(page, stage)
  const hook = () => page.evaluate(() => window.gravehookDive.snapshot().hook)
  const start = await hook()
  await page.keyboard.down('ArrowDown')
  await page.clock.runFor(350)
  await page.keyboard.up('ArrowDown')
  assert.deepEqual(await hook(), start, 'old movement key must be released')
  await page.keyboard.down('q')
  await page.clock.runFor(350)
  await page.keyboard.up('q')
  const finish = await hook()
  assert.ok(finish.y > start.y + 5, 'Q should steer the hook down from ' + start.y + ', observed ' + finish.y)
  assert.deepEqual(errors, [])
  console.log('Mirrored portrait reel and remapped live movement passed, including the previous key after reload.')

  const broken = {primary: { damaged: 'primary' }, backup: { damaged: 'backup' }, revision: original.revision}
  await page.evaluate(record => new Promise((resolve, reject) => {
    const req = indexedDB.open('gravehook-profile')
    req.onsuccess = () => {
      const db = req.result
      const tx = db.transaction('checkpoint', 'readwrite')
      for (const [key, value] of Object.entries(record)) tx.objectStore('checkpoint').put(value, key)
      tx.oncomplete = () => { db.close(); resolve() }
      tx.onabort = () => { db.close(); reject(tx.error) }
    }
    req.onerror = () => reject(req.error)
  }), broken)
  await page.goto(url)
  await page.getByRole('button', {name: 'Retry', exact: true}).waitFor()
  assert.ok(await action.evaluate(node => node === document.activeElement), 'failed load should focus Retry')
  await activate(page, files.locator('summary'))
  const downloadRecovery = page.waitForEvent('download')
  await activate(page, files.locator('[data-export]'))
  const raw = JSON.parse(await readFile(await (await downloadRecovery).path(), 'utf8'))
  assert.deepEqual(raw, { format: 'gravehook-recovery-copies', ...broken })
  await upload(original)
  await activate(page, files.locator('[data-apply]'))
  await files.getByText('Imported save restored.', {exact: true}).waitFor()
  const recovered = await saved()
  assert.deepEqual(recovered, { ...original, revision: original.revision + 1 })
  const previous = page.waitForEvent('download')
  await activate(page, files.locator('[data-original]'))
  assert.deepEqual(JSON.parse(await readFile(await (await previous).path(), 'utf8')), raw)
  assert.deepEqual(errors, [])
  console.log('Unreadable primary and backup: Retry received focus, both raw copies downloaded, recovery restored the imported gear and preserved both previous copies.')
  assert.deepEqual([...widthIssues], [], 'Off-screen workshop elements at 390px and 200% text')
  assert.deepEqual(shortTargets, [], 'Workshop disclosure touch targets below 44 CSS px at normal text size')
} finally {
  await browser?.close()
  await new Promise(resolve => server.close(resolve))
}
