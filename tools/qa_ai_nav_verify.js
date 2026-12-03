const path = require('path');
const os = require('os');
const { chromium } = require(path.join(os.homedir(), 'AppData/Roaming/npm/node_modules/playwright'));

const URL = process.env.QA_URL || 'http://127.0.0.1:8080/?debug=1';

(async () => {
  const browser = await chromium.launch({
    headless: true,
    args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=swiftshader']
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => {
    if (m.type() === 'error') errors.push('CONSOLE: ' + m.text());
  });

  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(400);
  const langBtn = page.locator('button[data-language="zh-CN"]').first();
  if (await langBtn.isVisible().catch(() => false)) {
    await langBtn.click();
    await page.waitForTimeout(250);
  }
  await page.locator('#roam').click();
  await page.waitForFunction(() => window.__taxiDebug && window.__taxiDebug.view === 'game' && window.__taxiDebug.sim, { timeout: 60000 });
  await page.waitForTimeout(900);

  // Step 1: On foot at spawn, open AI companion and ask "去哪里好玩"
  await page.locator('#hud-ai-btn').click();
  await page.waitForTimeout(300);
  await page.fill('#ai-input', '去哪里好玩');
  await page.click('#ai-send-btn');
  await page.waitForTimeout(150);
  await page.waitForFunction(() => {
    const b = document.getElementById('ai-send-btn');
    return Boolean(b && !b.disabled);
  }, { timeout: 30000 });
  await page.waitForTimeout(500);
  const step1 = await page.evaluate(() => {
    const d = window.__taxiDebug;
    const s = d.sim.state;
    const g = d.sim.roadGuide();
    const card = document.querySelector('.ai-nav-card');
    return {
      inVehicle: Boolean(s.vehicle),
      targetLabel: s.target?.label || null,
      roadGuide: g ? { maneuver: g.maneuver, meters: g.meters } : null,
      destText: card?.querySelector('.ai-nav-dest')?.textContent || null,
      distText: card?.querySelector('.ai-nav-dist')?.textContent || null,
      driveBtn: card?.querySelector('.ai-nav-btn.primary')?.textContent || null,
      stops: [...(card?.querySelectorAll('.ai-nav-stop-btn') || [])].map(b => b.textContent)
    };
  });
  console.log('STEP 1 (AI Reply + Auto Nav):', JSON.stringify(step1));
  await page.screenshot({ path: path.join(__dirname, 'verify_nav_01_reply.png') });

  // Step 2: Switch stop (if multiple) and click primary "召车 · 驾车导航出发"
  const stopChips = page.locator('.ai-nav-card .ai-nav-stop-btn');
  if (await stopChips.count() >= 2) {
    await stopChips.nth(1).click();
    await page.waitForTimeout(250);
  }
  await page.locator('.ai-nav-card .ai-nav-btn.primary').click();
  await page.waitForTimeout(650);
  const step2 = await page.evaluate(() => {
    const d = window.__taxiDebug;
    const s = d.sim.state;
    const g = d.sim.roadGuide();
    const p = d.sim.protagonist();
    const aim = s.target;
    return {
      panel: d.panel,
      inVehicle: Boolean(s.vehicle),
      car: s.vehicle?.model?.name || null,
      targetLabel: aim?.label || null,
      startDist: aim ? Math.round(Math.hypot(p.x - aim.x, p.z - aim.z)) : null,
      roadGuide: g ? { maneuver: g.maneuver, meters: g.meters } : null,
      roadGuideVisible: !document.getElementById('road-guide')?.hidden
    };
  });
  console.log('STEP 2 (Summon Car & Start Drive Nav):', JSON.stringify(step2));
  await page.screenshot({ path: path.join(__dirname, 'verify_nav_02_driving.png') });

  // Step 3: Actually drive forward along the route
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(1050);
  if (step2.roadGuide?.maneuver === 'right') {
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(600);
    await page.keyboard.up('KeyD');
  } else if (step2.roadGuide?.maneuver === 'left') {
    await page.keyboard.down('KeyA');
    await page.waitForTimeout(600);
    await page.keyboard.up('KeyA');
  }
  await page.waitForTimeout(850);
  const step3 = await page.evaluate(() => {
    const d = window.__taxiDebug;
    const s = d.sim.state;
    const g = d.sim.roadGuide();
    const p = d.sim.protagonist();
    const aim = s.target;
    return {
      speedKmh: Math.round((s.vehicle?.speed || 0) * 3.6),
      targetLabel: aim?.label || null,
      nowDist: aim ? Math.round(Math.hypot(p.x - aim.x, p.z - aim.z)) : null,
      roadGuide: g ? { maneuver: g.maneuver, meters: g.meters } : null,
      district: window.Tideline?.district?.(p) || null
    };
  });
  await page.screenshot({ path: path.join(__dirname, 'verify_nav_03_enroute.png') });
  await page.keyboard.up('KeyW');
  console.log('STEP 3 (Driving En Route):', JSON.stringify(step3));

  // Step 4: Re-open AI while driving and ask about a single landmark
  await page.waitForTimeout(300);
  await page.locator('#hud-ai-btn').click();
  await page.waitForTimeout(300);
  await page.fill('#ai-input', '水亭门有什么好玩的');
  await page.click('#ai-send-btn');
  await page.waitForTimeout(150);
  await page.waitForFunction(() => {
    const b = document.getElementById('ai-send-btn');
    return Boolean(b && !b.disabled);
  }, { timeout: 30000 });
  await page.waitForTimeout(500);
  const step4 = await page.evaluate(() => {
    const d = window.__taxiDebug;
    const s = d.sim.state;
    const cards = document.querySelectorAll('.ai-nav-card');
    const last = cards[cards.length - 1];
    return {
      inVehicle: Boolean(s.vehicle),
      targetLabel: s.target?.label || null,
      destText: last?.querySelector('.ai-nav-dest')?.textContent || null,
      distText: last?.querySelector('.ai-nav-dist')?.textContent || null,
      driveBtn: last?.querySelector('.ai-nav-btn.primary')?.textContent || null,
      altBtn: last?.querySelector('.ai-nav-btn:not(.primary)')?.textContent || null
    };
  });
  console.log('STEP 4 (Single Landmark Q&A Auto-Nav):', JSON.stringify(step4));
  await page.screenshot({ path: path.join(__dirname, 'verify_nav_04_single_qa.png') });

  console.log('ERRORS:', JSON.stringify(errors));
  await browser.close();
  if (errors.length) process.exit(1);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
