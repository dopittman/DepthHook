import assert from 'node:assert/strict';

export async function diveDriver(page, touch) {
  const cd = await page.context().newCDPSession(page);
  const state = () => page.evaluate(() => window.gravehookDive.snapshot());
  const saved = () => page.evaluate(async () => (await (await import('./profile-store.js')).createProfileStore().load()).profile);
  const view = name => page.locator('#survey-panel[data-view="' + name + '"]').waitFor();
  const press = async id => {
    const button = page.locator('#' + id + ':enabled');
    if (touch) await button.tap(); else await button.press('Enter');
  };
  const waitLive = () => page.waitForFunction(() => window.gravehookDive?.snapshot().phase === 'steering' &&
    document.querySelector('#survey-panel').dataset.view === 'dive').catch(async error => {
      const message = await page.locator('#survey-notice').textContent()
      const phase = await page.evaluate(() => window.gravehookDive?.snapshot()?.phase)
      throw new Error('Dive did not resume. '+message+' Phase '+phase, {cause:error})
    });
  async function steerTo(point, done) {
    const stage = page.locator('#dive-stage');
    await stage.scrollIntoViewIfNeeded();
    await stage.focus();
    let held = [], fingerDown = false;
    try {
      for (let i = 0; i < 110; i++) {
        const s = await state();
        if (done(s)) return;
        assert.equal(s.phase, 'steering', 'unexpected contact on approach');
        const dx = point.x - s.hook.x, dy = point.y - s.hook.y;
        if (touch) {
          const scale = Math.min(1, 65 / Math.max(1, Math.hypot(dx, dy)));
          const target = { x: s.hook.x + dx * scale, y: s.hook.y + dy * scale };
          const screen = await page.evaluate(p => window.gravehookDive.worldToScreen(p), target);
          await cd.send('Input.dispatchTouchEvent', { type: fingerDown ? 'touchMove' : 'touchStart', touchPoints: [screen] });
          fingerDown = true;
        } else {
          const desired = [];
          if (Math.abs(dx) > 7) desired.push(dx > 0 ? 'ArrowRight' : 'ArrowLeft');
          if (Math.abs(dy) > 7) desired.push(dy > 0 ? 'ArrowDown' : 'ArrowUp');
          for (const key of held.filter(key => !desired.includes(key))) await page.keyboard.up(key);
          for (const key of desired.filter(key => !held.includes(key))) await page.keyboard.down(key);
          held = desired;
        }
        await page.clock.runFor(80);
      }
      assert.fail('Destination not reached ' + JSON.stringify({ point, state: await state() }));
    } finally {
      if (fingerDown) await cd.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      for (const key of held) await page.keyboard.up(key);
    }
  }

  return { state, saved, view, press, waitLive, steerTo };
}
