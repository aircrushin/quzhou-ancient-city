const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { chromium } = require(path.join(os.homedir(), 'AppData/Roaming/npm/node_modules/playwright'));

const ROOT = path.resolve(__dirname, '..');
const SUBPATH = '/quzhou-ancient-city';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.bin': 'application/octet-stream',
  '.glb': 'model/gltf-binary',
  '.ico': 'image/x-icon'
};

function startPureStaticServer() {
  let apiHits = 0;
  return new Promise(resolve => {
    const server = http.createServer((req, res) => {
      const parsed = new URL(req.url || '/', 'http://127.0.0.1');
      const pathname = decodeURIComponent(parsed.pathname);
      if (pathname.startsWith('/api/')) {
        apiHits++;
        res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<!doctype html><html><body><h1>404 Not Found (Static Host)</h1></body></html>');
        return;
      }
      if (!pathname.startsWith(SUBPATH)) {
        res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<!doctype html><html><body><h1>404 Not Found</h1></body></html>');
        return;
      }
      let relPath = pathname.slice(SUBPATH.length) || '/';
      if (relPath === '/') relPath = '/index.html';
      const absPath = path.normalize(path.join(ROOT, relPath));
      if (!absPath.startsWith(ROOT) || !fs.existsSync(absPath) || !fs.statSync(absPath).isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<!doctype html><html><body><h1>404 File Not Found</h1></body></html>');
        return;
      }
      const ext = path.extname(absPath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(absPath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      resolve({
        server,
        baseUrl: `http://127.0.0.1:${port}${SUBPATH}/`,
        getApiHits: () => apiHits
      });
    });
  });
}

async function runFullStaticFlow(page, targetUrl, expectZeroConsoleErrors) {
  const pageErrors = [];
  const consoleErrors = [];
  page.on('pageerror', err => pageErrors.push(err.message));
  page.on('console', msg => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(450);
  const langBtn = page.locator('button[data-language="zh-CN"]').first();
  if (await langBtn.isVisible().catch(() => false)) {
    await langBtn.click();
    await page.waitForTimeout(250);
  }
  await page.locator('#roam').click();
  await page.waitForFunction(() => window.__taxiDebug && window.__taxiDebug.view === 'game' && window.__taxiDebug.sim, { timeout: 60000 });
  await page.waitForTimeout(900);

  await page.locator('#hud-ai-btn').click();
  await page.waitForTimeout(350);

  const initial = await page.evaluate(() => ({
    backendMode: window.__taxiDebug.aiGuide.getBackendMode(),
    badgeText: document.getElementById('ai-engine-badge')?.textContent || '',
    hasBrowserAgent: Boolean(window.QuzhouAIAgent)
  }));
  if (initial.backendMode !== 'browser' || !initial.hasBrowserAgent) {
    throw new Error('Expected browser-static mode, got: ' + JSON.stringify(initial));
  }

  // Scenario 1: OSM itinerary planning without backend
  await page.locator('[data-ai-prompt]').nth(0).click();
  await page.waitForTimeout(800);
  const s1 = await page.evaluate(() => {
    const itin = window.__taxiDebug.aiGuide.getItinerary();
    return {
      title: itin?.title || null,
      stops: itin?.stops?.map(stop => stop.name) || [],
      savedMeters: itin?.savedMeters || 0,
      weather: window.__taxiDebug.sim.state.weather
    };
  });
  if (!s1.title || s1.savedMeters <= 0 || s1.stops.length < 3) {
    throw new Error('Static itinerary failed: ' + JSON.stringify(s1));
  }

  // Scenario 2: Lantern + Opera without backend
  await page.locator('[data-ai-prompt]').nth(1).click();
  await page.waitForTimeout(800);
  const s2 = await page.evaluate(() => ({
    lanterns: window.__taxiDebug.sim.state.releasedLanternsCount || 0,
    vignetteKind: window.__taxiDebug.sim.state.rest?.vignette?.kind || null
  }));
  if (s2.lanterns < 1 || s2.vignetteKind !== 'opera') {
    throw new Error('Static lantern/opera failed: ' + JSON.stringify(s2));
  }

  // Scenario 3: Chat-triggered AI Postcard Studio + style switch + regenerate
  await page.locator('[data-ai-prompt]').nth(4).click();
  await page.waitForFunction(() => window.__taxiDebug.aiGuide.isPostcardOpen(), { timeout: 15000 });
  await page.waitForTimeout(400);
  const pc0 = await page.evaluate(() => {
    const rec = window.__taxiDebug.aiGuide.getPostcardStudio().getActiveRecord();
    return {
      title: rec?.postcard?.title,
      width: rec?.rendered?.width,
      height: rec?.rendered?.height,
      overall: rec?.postcard?.scores?.overall,
      isPng: Boolean(rec?.rendered?.dataUrl?.startsWith('data:image/png;base64,'))
    };
  });
  await page.locator('[data-postcard-style="song-xuan"]').click();
  await page.waitForTimeout(200);
  await page.locator('#postcard-regen-btn').click();
  await page.waitForTimeout(400);
  const pc1Title = await page.evaluate(() => window.__taxiDebug.aiGuide.getPostcardStudio().getActiveRecord()?.postcard?.title);
  if (!pc0.isPng || pc0.width !== 1600 || pc0.height !== 1040 || pc1Title === pc0.title) {
    throw new Error('Static postcard studio failed: ' + JSON.stringify({ pc0, pc1Title }));
  }
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);

  // Scenario 4: Model Config -> Test Connection (must work in browser-static mode)
  await page.locator('[data-ai-tab="config"]').click();
  await page.waitForTimeout(200);
  const statusText = await page.locator('#ai-server-status').textContent();
  await page.locator('#ai-cfg-test').click();
  await page.waitForTimeout(350);
  const testResultText = await page.locator('#ai-cfg-result').textContent();
  if (!testResultText || !testResultText.includes('✓')) {
    throw new Error('Static config test failed: ' + testResultText);
  }

  // Scenario 5: Photo Mode -> AI Postcard Studio
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  await page.keyboard.press('KeyP');
  await page.waitForTimeout(400);
  await page.locator('#photo-ai-postcard-btn').click();
  await page.waitForFunction(() => window.__taxiDebug.aiGuide.isPostcardOpen(), { timeout: 15000 });
  await page.waitForTimeout(350);
  const galleryCount = await page.evaluate(() => window.__taxiDebug.aiGuide.getPostcardStudio().getGallery().length);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  // Scenario 6: Eval Tab 6 KPIs
  await page.locator('#hud-ai-btn').click();
  await page.waitForTimeout(250);
  await page.locator('[data-ai-tab="eval"]').click();
  await page.waitForTimeout(250);
  const evalSum = await page.evaluate(() => window.__taxiDebug.aiGuide.getEvalSummary());

  if (pageErrors.length > 0) {
    throw new Error('Page errors detected: ' + JSON.stringify(pageErrors));
  }
  if (expectZeroConsoleErrors && consoleErrors.length > 0) {
    throw new Error('Console errors detected on github.io: ' + JSON.stringify(consoleErrors));
  }

  return {
    initial,
    s1,
    s2,
    pc0,
    pc1Title,
    galleryCount,
    statusText,
    testResultText,
    evalTurns: evalSum.turns,
    evalTools: `${evalSum.toolCallsSuccess}/${evalSum.toolCallsTotal}`,
    postcards: evalSum.postcardsGenerated,
    avgScore: evalSum.avgAestheticScore,
    pageErrors,
    consoleErrors
  };
}

(async () => {
  const { server, baseUrl, getApiHits } = await startPureStaticServer();
  const browser = await chromium.launch({
    headless: true,
    args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=swiftshader']
  });
  try {
    // Test 1: Exact GitHub Pages origin (https://aircrushin.github.io/quzhou-ancient-city/)
    const ghPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    let ghApiAttempts = 0;
    await ghPage.route('https://aircrushin.github.io/**', async route => {
      const reqUrl = new URL(route.request().url());
      if (reqUrl.pathname.startsWith('/api/')) {
        ghApiAttempts++;
        await route.fulfill({ status: 404, contentType: 'text/html', body: '<h1>404</h1>' });
        return;
      }
      const localPath = reqUrl.pathname.replace(/^\/quzhou-ancient-city\/?/, '') || 'index.html';
      const absPath = path.normalize(path.join(ROOT, localPath));
      if (!absPath.startsWith(ROOT) || !fs.existsSync(absPath) || !fs.statSync(absPath).isFile()) {
        await route.fulfill({ status: 404, contentType: 'text/html', body: '<h1>404</h1>' });
        return;
      }
      const ext = path.extname(absPath).toLowerCase();
      await route.fulfill({
        status: 200,
        contentType: MIME_TYPES[ext] || 'application/octet-stream',
        body: fs.readFileSync(absPath)
      });
    });
    const ghResult = await runFullStaticFlow(ghPage, 'https://aircrushin.github.io/quzhou-ancient-city/?debug=1', true);
    await ghPage.screenshot({ path: path.join(__dirname, 'qa_ghpages_eval.png') });
    console.log('GITHUB.IO RESULT:', JSON.stringify({ ...ghResult, ghApiAttempts }));
    if (ghApiAttempts !== 0) {
      throw new Error('Expected 0 /api/* requests on github.io, got ' + ghApiAttempts);
    }
    await ghPage.close();

    // Test 2: Generic static host subpath (127.0.0.1/quzhou-ancient-city/, /api/* -> 404 HTML)
    const customPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const customResult = await runFullStaticFlow(customPage, `${baseUrl}?debug=1`, false);
    const apiHits = getApiHits();
    console.log('CUSTOM STATIC HOST RESULT:', JSON.stringify({
      backendMode: customResult.initial.backendMode,
      evalTools: customResult.evalTools,
      postcards: customResult.postcards,
      avgScore: customResult.avgScore,
      apiHits,
      pageErrors: customResult.pageErrors
    }));
    if (apiHits > 1) {
      throw new Error('Expected at most 1 /api/* status probe on custom static host, got ' + apiHits);
    }
    await customPage.close();
  } finally {
    await browser.close();
    server.close();
  }
})();
