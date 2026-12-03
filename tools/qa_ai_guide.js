const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { chromium } = require(path.join(os.homedir(), 'AppData/Roaming/npm/node_modules/playwright'));

const PORT = Number(process.env.QA_PORT) || 18181;
const ROOT = path.resolve(__dirname, '..');

async function waitServer() {
  for (let i = 0; i < 40; i++) {
    try {
      const resp = await fetch(`http://127.0.0.1:${PORT}/api/ai-guide/status`);
      if (resp.ok) return await resp.json();
    } catch {
      // Wait for startup.
    }
    await new Promise(resolve => setTimeout(resolve, 150));
  }
  throw new Error('Server did not start in time');
}

async function waitAiIdle(page, timeout = 25000) {
  await page.waitForTimeout(120);
  await page.waitForFunction(() => {
    const btn = document.getElementById('ai-send-btn');
    return Boolean(btn && !btn.disabled);
  }, { timeout });
  await page.waitForTimeout(250);
}

(async () => {
  const srv = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  try {
    const status = await waitServer();
    console.log('API STATUS:', JSON.stringify(status));

    const testResp = await fetch(`http://127.0.0.1:${PORT}/api/ai-guide/test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientConfig: { provider: 'fallback' } })
    });
    console.log('API TEST:', JSON.stringify(await testResp.json()));

    const postcardApiResp0 = await fetch(`http://127.0.0.1:${PORT}/api/ai-postcard`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sceneMeta: { landmarkId: 'shuitingmen', landmarkName: '水亭门城楼', district: '水亭门古街', hour: 21.3, weatherId: 'after-rain', weatherName: '雨后', lanternsActive: 1 },
        pixelMetrics: { meanLuma: 68, contrastStd: 54, dynamicRange: 178, thirdsRatioPct: 62, compositionScore: 95, lightingScore: 96, moodScore: 97 },
        style: 'shuiting-gold',
        variant: 0
      })
    });
    const pcApi0 = await postcardApiResp0.json();
    const postcardApiResp1 = await fetch(`http://127.0.0.1:${PORT}/api/ai-postcard`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sceneMeta: { landmarkId: 'shuitingmen', landmarkName: '水亭门城楼', district: '水亭门古街', hour: 21.3, weatherId: 'after-rain', weatherName: '雨后', lanternsActive: 1 },
        pixelMetrics: { meanLuma: 68, contrastStd: 54, dynamicRange: 178, thirdsRatioPct: 62, compositionScore: 95, lightingScore: 96, moodScore: 97 },
        style: 'shuiting-gold',
        variant: 1,
        previousTitle: pcApi0.postcard?.title || ''
      })
    });
    const pcApi1 = await postcardApiResp1.json();
    console.log('API POSTCARD V0/V1:', JSON.stringify({
      ok0: pcApi0.ok, engine0: pcApi0.engine, title0: pcApi0.postcard?.title, scores0: pcApi0.postcard?.scores,
      ok1: pcApi1.ok, title1: pcApi1.postcard?.title, diffTitle: pcApi0.postcard?.title !== pcApi1.postcard?.title
    }));
    if (!pcApi0.ok || !pcApi1.ok || pcApi0.postcard?.title === pcApi1.postcard?.title) {
      throw new Error('Postcard API schema or variant check failed');
    }

    const browser = await chromium.launch({
      headless: true,
      args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=swiftshader']
    });
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    page.on('console', msg => {
      if (msg.type() === 'error') errors.push('CONSOLE: ' + msg.text());
    });

    await page.goto(`http://127.0.0.1:${PORT}/?debug=1`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(500);
    const langBtn = page.locator('button[data-language="zh-CN"]').first();
    if (await langBtn.isVisible().catch(() => false)) {
      await langBtn.click();
      await page.waitForTimeout(300);
    }
    await page.locator('#roam').click();
    await page.waitForFunction(() => window.__taxiDebug && window.__taxiDebug.view === 'game' && window.__taxiDebug.sim, { timeout: 60000 });
    await page.waitForTimeout(1000);

    await page.locator('#hud-ai-btn').click();
    await page.waitForTimeout(350);
    console.log('PANEL OPEN:', await page.evaluate(() => window.__taxiDebug.panel));

    // Scenario 1: Night + after-rain + 3-stop OSM itinerary
    await page.locator('[data-ai-prompt]').nth(0).click();
    await waitAiIdle(page);
    const s1 = await page.evaluate(() => {
      const d = window.__taxiDebug;
      const s = d.sim.state;
      const itin = d.aiGuide.getItinerary();
      return {
        hour: Number(s.hour.toFixed(2)),
        weather: s.weather,
        targetLabel: s.target?.label || null,
        title: itin?.title || null,
        stops: itin?.stops?.map(x => x.name) || [],
        baselineMeters: itin?.baselineMeters || 0,
        optimizedMeters: itin?.optimizedMeters || 0,
        savedMeters: itin?.savedMeters || 0
      };
    });
    console.log('SCENARIO 1 (Itinerary):', JSON.stringify(s1));
    await page.screenshot({ path: path.join(__dirname, 'qa_ai_01_itinerary.png') });

    // Scenario 2: Fast-travel + Sky Lantern + Opera Vignette
    await page.locator('[data-ai-prompt]').nth(1).click();
    await waitAiIdle(page);
    await page.waitForTimeout(400);
    const s2 = await page.evaluate(() => {
      const s = window.__taxiDebug.sim.state;
      return {
        lanterns: s.releasedLanternsCount,
        resting: Boolean(s.rest?.active),
        restTitle: s.rest?.title || null,
        vignetteActive: Boolean(s.rest?.vignette?.active),
        vignetteKind: s.rest?.vignette?.kind || null
      };
    });
    console.log('SCENARIO 2 (Lantern+Opera):', JSON.stringify(s2));
    await page.screenshot({ path: path.join(__dirname, 'qa_ai_02_lantern_opera.png') });

    // Scenario 4: Chat-triggered Multimodal AI Postcard Studio + 3-style rendering + regenerate
    await page.locator('[data-ai-prompt]').nth(4).click();
    await page.waitForFunction(() => window.__taxiDebug.aiGuide.isPostcardOpen(), { timeout: 25000 });
    await page.waitForTimeout(450);
    const pcChat = await page.evaluate(() => {
      const rec = window.__taxiDebug.aiGuide.getPostcardStudio().getActiveRecord();
      return {
        open: window.__taxiDebug.aiGuide.isPostcardOpen(),
        engine: rec?.engine,
        model: rec?.model,
        styleId: rec?.styleId,
        width: rec?.rendered?.width,
        height: rec?.rendered?.height,
        isPng: Boolean(rec?.rendered?.dataUrl?.startsWith('data:image/png;base64,')),
        title: rec?.postcard?.title,
        seal: rec?.postcard?.seal,
        scores: rec?.postcard?.scores,
        pixelMetrics: rec?.pixelMetrics,
        dataUrl: rec?.rendered?.dataUrl || ''
      };
    });
    console.log('SCENARIO 4 (Chat Postcard):', JSON.stringify({ ...pcChat, dataUrl: `len:${pcChat.dataUrl.length}` }));
    if (!pcChat.open || pcChat.width !== 1600 || pcChat.height !== 1040 || !pcChat.isPng) {
      throw new Error('Chat-triggered postcard rendering failed');
    }
    await page.screenshot({ path: path.join(__dirname, 'qa_ai_05_postcard_studio.png') });
    fs.writeFileSync(
      path.join(__dirname, 'qa_ai_06_postcard_shuiting_gold.png'),
      Buffer.from(pcChat.dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64')
    );

    await page.locator('[data-postcard-style="song-xuan"]').click();
    await page.waitForTimeout(250);
    const songXuan = await page.evaluate(() => {
      const rec = window.__taxiDebug.aiGuide.getPostcardStudio().getActiveRecord();
      return { styleId: rec?.styleId, width: rec?.rendered?.width, height: rec?.rendered?.height, dataUrl: rec?.rendered?.dataUrl || '' };
    });
    fs.writeFileSync(
      path.join(__dirname, 'qa_ai_07_postcard_song_xuan.png'),
      Buffer.from(songXuan.dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64')
    );

    await page.locator('[data-postcard-style="celadon-film"]').click();
    await page.waitForTimeout(250);
    const celadonFilm = await page.evaluate(() => {
      const rec = window.__taxiDebug.aiGuide.getPostcardStudio().getActiveRecord();
      return { styleId: rec?.styleId, width: rec?.rendered?.width, height: rec?.rendered?.height, dataUrl: rec?.rendered?.dataUrl || '' };
    });
    fs.writeFileSync(
      path.join(__dirname, 'qa_ai_08_postcard_celadon_film.png'),
      Buffer.from(celadonFilm.dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64')
    );

    await page.locator('#postcard-regen-btn').click();
    await page.waitForTimeout(150);
    await page.waitForFunction(() => {
      const btn = document.getElementById('postcard-regen-btn');
      return Boolean(btn && !btn.disabled);
    }, { timeout: 25000 });
    await page.waitForTimeout(300);
    const afterRegenTitle = await page.evaluate(() => window.__taxiDebug.aiGuide.getPostcardStudio().getActiveRecord()?.postcard?.title);
    console.log('STYLES & REGEN:', JSON.stringify({
      songXuanOk: songXuan.styleId === 'song-xuan' && songXuan.width === 1600 && songXuan.height === 1040,
      celadonOk: celadonFilm.styleId === 'celadon-film' && celadonFilm.width === 1600 && celadonFilm.height === 1040,
      beforeRegen: pcChat.title,
      afterRegen: afterRegenTitle
    }));
    if (afterRegenTitle === pcChat.title) {
      throw new Error('Regenerate poem did not produce a fresh variant');
    }

    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    const afterPcEsc = await page.evaluate(() => ({
      postcardOpen: window.__taxiDebug.aiGuide.isPostcardOpen(),
      panel: window.__taxiDebug.panel,
      chatPostcards: document.querySelectorAll('.ai-chat-postcard').length
    }));
    console.log('AFTER POSTCARD ESC:', JSON.stringify(afterPcEsc));
    if (afterPcEsc.postcardOpen || afterPcEsc.panel !== 'ai' || afterPcEsc.chatPostcards < 1) {
      throw new Error('Postcard Escape dismiss or inline chat card failed');
    }

    // Scenario 3: Custom Taxi Dispatch (Kongmiao -> Mazhandi)
    await page.locator('[data-ai-prompt]').nth(2).click();
    await waitAiIdle(page);
    const s3 = await page.evaluate(() => {
      const s = window.__taxiDebug.sim.state;
      const fare = window.__taxiDebug.sim.taxi.state.fare;
      return {
        mode: s.mode,
        pickup: fare?.pickup?.label || null,
        dropoff: fare?.dropoff?.label || null,
        total: fare?.total || 0
      };
    });
    console.log('SCENARIO 3 (Custom Taxi):', JSON.stringify(s3));

    // Scenario 5: Photo Mode (P) -> AI Postcard Studio -> Escape back to Photo Mode -> Escape back to Game
    await page.keyboard.press('Escape');
    await page.waitForTimeout(250);
    await page.keyboard.press('KeyP');
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(__dirname, 'qa_ai_09_photo_mode.png') });
    await page.locator('#photo-ai-postcard-btn').click();
    await page.waitForFunction(() => {
      const ai = window.__taxiDebug.aiGuide;
      return ai.isPostcardOpen() && ai.getPostcardStudio().getGallery().length >= 2;
    }, { timeout: 25000 });
    await page.waitForTimeout(450);
    const photoPc = await page.evaluate(() => ({
      panel: window.__taxiDebug.panel,
      postcardOpen: window.__taxiDebug.aiGuide.isPostcardOpen(),
      galleryCount: window.__taxiDebug.aiGuide.getPostcardStudio().getGallery().length,
      engine: window.__taxiDebug.aiGuide.getPostcardStudio().getActiveRecord()?.engine,
      title: window.__taxiDebug.aiGuide.getPostcardStudio().getActiveRecord()?.postcard?.title
    }));
    console.log('SCENARIO 5 (Photo->Postcard):', JSON.stringify(photoPc));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(250);
    const backToPhoto = await page.evaluate(() => ({
      panel: window.__taxiDebug.panel,
      postcardOpen: window.__taxiDebug.aiGuide.isPostcardOpen()
    }));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(250);
    const backToGame = await page.evaluate(() => ({
      panel: window.__taxiDebug.panel,
      postcardOpen: window.__taxiDebug.aiGuide.isPostcardOpen()
    }));
    console.log('PHOTO ESC FLOW:', JSON.stringify({ backToPhoto, backToGame }));
    if (!photoPc.postcardOpen || photoPc.galleryCount < 2 || backToPhoto.panel !== 'photo' || backToPhoto.postcardOpen || backToGame.panel !== null) {
      throw new Error('Photo Mode to Postcard Studio roundtrip failed');
    }

    // Re-open AI panel -> Evaluation Tab
    await page.locator('#hud-ai-btn').click();
    await page.waitForTimeout(300);
    // Evaluation Tab
    await page.locator('[data-ai-tab="eval"]').click();
    await page.waitForTimeout(350);
    const evalSum = await page.evaluate(() => ({
      ...window.__taxiDebug.aiGuide.getEvalSummary(),
      kpiCount: document.querySelectorAll('#ai-kpi-grid .ai-kpi').length,
      evalCardVisible: !document.getElementById('ai-eval-postcard-card')?.hidden
    }));
    console.log('EVAL SUMMARY:', JSON.stringify(evalSum));
    if (evalSum.postcardsGenerated < 2 || evalSum.kpiCount < 6 || !evalSum.evalCardVisible) {
      throw new Error('Updated evaluation panel metrics missing');
    }
    await page.screenshot({ path: path.join(__dirname, 'qa_ai_03_eval.png') });

    // Re-plan and close panel to verify HUD Itinerary Pill
    await page.locator('[data-ai-tab="chat"]').click();
    await page.locator('[data-ai-prompt]').nth(0).click();
    await waitAiIdle(page);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(450);
    const hudPillVisible = await page.locator('#ai-itinerary-hud').isVisible();
    console.log('HUD PILL VISIBLE AFTER ESC:', hudPillVisible);
    await page.screenshot({ path: path.join(__dirname, 'qa_ai_04_hud_pill.png') });

    console.log('PAGE ERRORS:', JSON.stringify(errors));
    await browser.close();
    if (errors.length) process.exitCode = 1;
  } catch (err) {
    console.error('QA FAILED:', err);
    process.exitCode = 1;
  } finally {
    srv.kill();
  }
})();
