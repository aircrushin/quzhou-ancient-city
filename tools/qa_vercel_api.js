const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const RUN_LIVE = process.argv.includes('--live') || process.env.QA_LIVE_LLM === '1';
const vercelConfig = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));

function attachVercelResponseHelpers(res) {
  res.status = code => {
    res.statusCode = code;
    return res;
  };
  res.json = data => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(data));
    return res;
  };
  return res;
}

function applyRewrites(rawUrl) {
  const parsed = new URL(rawUrl, 'http://localhost');
  for (const rule of (vercelConfig.rewrites || [])) {
    if (parsed.pathname === rule.source) {
      return rule.destination;
    }
  }
  return rawUrl;
}

function buildVercelBundleInTemp() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quzhou-vc-build-'));
  const ignoreRaw = fs.existsSync(path.join(ROOT, '.vercelignore'))
    ? fs.readFileSync(path.join(ROOT, '.vercelignore'), 'utf8')
    : '';
  const ignoredEntries = new Set(
    ignoreRaw.split(/\r?\n/).map(line => line.trim()).filter(line => line && !line.startsWith('#'))
  );
  ignoredEntries.add('.vercel');
  ignoredEntries.add('node_modules');

  function copyTree(srcDir, dstDir, relPrefix) {
    fs.mkdirSync(dstDir, { recursive: true });
    for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
      const relPath = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
      if (ignoredEntries.has(relPath) || ignoredEntries.has(entry.name)) continue;
      const srcPath = path.join(srcDir, entry.name);
      const dstPath = path.join(dstDir, entry.name);
      if (entry.isDirectory()) copyTree(srcPath, dstPath, relPath);
      else fs.copyFileSync(srcPath, dstPath);
    }
  }
  copyTree(ROOT, tmpDir, '');
  fs.mkdirSync(path.join(tmpDir, '.vercel'), { recursive: true });
  fs.writeFileSync(
    path.join(tmpDir, '.vercel', 'project.json'),
    JSON.stringify({ projectId: 'prj_local_qa', orgId: 'team_local_qa', settings: {} })
  );

  const vercelBin = process.platform === 'win32' ? 'vercel.cmd' : 'vercel';
  const res = spawnSync(vercelBin, ['build', '--prod', '--yes', '--non-interactive', '--cwd', tmpDir], {
    encoding: 'utf8',
    shell: process.platform === 'win32'
  });
  if (res.status !== 0) {
    throw new Error(`vercel build failed (${res.status}): ${res.stderr || res.stdout}`);
  }
  const outputDir = path.join(tmpDir, '.vercel', 'output');
  const outputConfig = JSON.parse(fs.readFileSync(path.join(outputDir, 'config.json'), 'utf8'));
  const guideVcConfig = JSON.parse(fs.readFileSync(path.join(outputDir, 'functions', 'api', 'ai-guide.func', '.vc-config.json'), 'utf8'));
  const postcardVcConfig = JSON.parse(fs.readFileSync(path.join(outputDir, 'functions', 'api', 'ai-postcard.func', '.vc-config.json'), 'utf8'));
  const builtGuideHandler = require(path.join(outputDir, 'functions', 'api', 'ai-guide.func', 'api', 'ai-guide.js'));
  const builtPostcardHandler = require(path.join(outputDir, 'functions', 'api', 'ai-postcard.func', 'api', 'ai-postcard.js'));

  return {
    tmpDir,
    buildMeta: {
      buildOk: true,
      guideRuntime: guideVcConfig.runtime,
      guideMaxDuration: guideVcConfig.maxDuration,
      postcardRuntime: postcardVcConfig.runtime,
      postcardMaxDuration: postcardVcConfig.maxDuration,
      hasStaticIndex: fs.existsSync(path.join(outputDir, 'static', 'index.html')),
      hasStaticServerJs: fs.existsSync(path.join(outputDir, 'static', 'server.js')),
      routesCount: Array.isArray(outputConfig.routes) ? outputConfig.routes.length : 0
    },
    guideHandler: builtGuideHandler,
    postcardHandler: builtPostcardHandler
  };
}

function startMockVercelServer(guideHandler, postcardHandler) {
  return new Promise(resolve => {
    const server = http.createServer((req, res) => {
      attachVercelResponseHelpers(res);
      const rewrittenUrl = applyRewrites(req.url || '/');
      req.url = rewrittenUrl;
      const parsed = new URL(rewrittenUrl, 'http://localhost');
      req.query = Object.fromEntries(parsed.searchParams.entries());
      if (parsed.pathname === '/api/ai-guide') {
        guideHandler(req, res).catch(err => {
          if (!res.headersSent) res.status(500).json({ ok: false, error: err.message });
        });
        return;
      }
      if (parsed.pathname === '/api/ai-postcard') {
        postcardHandler(req, res).catch(err => {
          if (!res.headersSent) res.status(500).json({ ok: false, error: err.message });
        });
        return;
      }
      res.status(404).json({ ok: false, error: 'Route Not Found: ' + parsed.pathname });
    });
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${address.port}` });
    });
  });
}

function auditDeployFootprint() {
  const ignoreRaw = fs.existsSync(path.join(ROOT, '.vercelignore'))
    ? fs.readFileSync(path.join(ROOT, '.vercelignore'), 'utf8')
    : '';
  const ignoredEntries = new Set(
    ignoreRaw.split(/\r?\n/).map(line => line.trim()).filter(line => line && !line.startsWith('#'))
  );
  let fileCount = 0;
  let totalBytes = 0;

  function walkDir(currentDir, relPrefix) {
    for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
      const relPath = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
      if (ignoredEntries.has(relPath) || ignoredEntries.has(entry.name) || entry.name === 'node_modules' || entry.name === '.vercel') {
        continue;
      }
      const absPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        walkDir(absPath, relPath);
      } else {
        fileCount++;
        totalBytes += fs.statSync(absPath).size;
      }
    }
  }
  walkDir(ROOT, '');
  return {
    fileCount,
    totalMB: Number((totalBytes / (1024 * 1024)).toFixed(2))
  };
}

function percentile(sortedNums, pct) {
  if (!sortedNums.length) return 0;
  const idx = Math.min(sortedNums.length - 1, Math.floor((pct / 100) * sortedNums.length));
  return sortedNums[idx];
}

(async () => {
  let builtBundle = null;
  let guideHandler;
  let postcardHandler;
  let buildMeta = { buildOk: false };
  try {
    builtBundle = buildVercelBundleInTemp();
    guideHandler = builtBundle.guideHandler;
    postcardHandler = builtBundle.postcardHandler;
    buildMeta = builtBundle.buildMeta;
  } catch (err) {
    console.error('VERCEL BUILD CHECK FAILED:', err.message);
    throw err;
  }
  if (!buildMeta.hasStaticIndex || buildMeta.hasStaticServerJs) {
    throw new Error('Unexpected static output layout: ' + JSON.stringify(buildMeta));
  }

  // Load local .env into process.env only when running --live check (mimics Vercel Dashboard Env Vars)
  if (RUN_LIVE && fs.existsSync(path.join(ROOT, '.env'))) {
    for (const line of fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq > 0) {
        const key = trimmed.slice(0, eq).trim();
        const val = trimmed.slice(eq + 1).trim();
        if (key && !process.env[key]) process.env[key] = val;
      }
    }
  }

  const { server, baseUrl } = await startMockVercelServer(guideHandler, postcardHandler);
  try {
    if (!vercelConfig.functions?.['api/*.js']?.maxDuration) {
      throw new Error('vercel.json missing api/*.js maxDuration');
    }
    const statusResp = await fetch(`${baseUrl}/api/ai-guide/status`);
    const statusJson = await statusResp.json();
    if (!statusResp.ok || !statusJson.ok || statusJson.toolsCount < 9) {
      throw new Error('Rewritten /api/ai-guide/status failed: ' + JSON.stringify(statusJson));
    }

    const testResp = await fetch(`${baseUrl}/api/ai-guide/test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientConfig: { provider: 'fallback' } })
    });
    const testJson = await testResp.json();
    if (!testResp.ok || !testJson.ok) {
      throw new Error('Rewritten /api/ai-guide/test failed: ' + JSON.stringify(testJson));
    }

    const corsGuide = await fetch(`${baseUrl}/api/ai-guide`, { method: 'OPTIONS' });
    const corsPostcard = await fetch(`${baseUrl}/api/ai-postcard`, { method: 'OPTIONS' });
    if (corsGuide.status !== 204 || corsPostcard.status !== 204) {
      throw new Error('CORS preflight failed');
    }

    const guidePrompts = [
      '帮我规划一条晚上雨后看水亭门夜景、逛马站底吃小吃、再去孔氏南宗家庙感受礼乐的顺路路线',
      '直接带我去水亭门城楼，切换夜晚放一盏祈福孔明灯并开启婺剧听戏',
      '帮我接一单从孔氏南宗家庙去马站底美食街的出租车特色专车单',
      '为眼前的衢州古城实景生成一张水亭夜金风格的AI题诗文创明信片并做美学评图'
    ];

    const guideLatencies = [];
    let guideOkCount = 0;
    await Promise.all(Array.from({ length: 24 }, async (_, idx) => {
      const started = performance.now();
      const resp = await fetch(`${baseUrl}/api/ai-guide`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: guidePrompts[idx % guidePrompts.length],
          worldContext: {
            district: '水亭门古街',
            environment: { hour: 21.2, weatherName: '雨后' },
            nearby: [{ id: 'shuitingmen', name: '水亭门城楼', distanceMeters: 45, direction: '正北' }]
          },
          clientConfig: { provider: 'fallback' }
        })
      });
      const data = await resp.json();
      guideLatencies.push(Math.round(performance.now() - started));
      if (resp.ok && data.ok && Array.isArray(data.toolCalls) && data.toolCalls.length > 0) {
        guideOkCount++;
      }
    }));

    const mockJpegDataUrl = 'data:image/jpeg;base64,' + Buffer.alloc(48 * 1024, 65).toString('base64');
    const postcardLatencies = [];
    let postcardOkCount = 0;
    await Promise.all(Array.from({ length: 24 }, async (_, idx) => {
      const started = performance.now();
      const resp = await fetch(`${baseUrl}/api/ai-postcard`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: mockJpegDataUrl,
          sceneMeta: {
            landmarkId: idx % 2 === 0 ? 'shuitingmen' : 'kongmiao',
            landmarkName: idx % 2 === 0 ? '水亭门城楼' : '孔氏南宗家庙',
            district: idx % 2 === 0 ? '水亭门古街' : '新桥街',
            hour: idx % 2 === 0 ? 21.2 : 9.5,
            weatherId: idx % 2 === 0 ? 'after-rain' : 'clear',
            weatherName: idx % 2 === 0 ? '雨后' : '晴朗'
          },
          pixelMetrics: { meanLuma: 62, contrastStd: 48, dynamicRange: 170, thirdsRatioPct: 64, compositionScore: 95, lightingScore: 94, moodScore: 96 },
          style: idx % 3 === 0 ? 'shuiting-gold' : idx % 3 === 1 ? 'song-xuan' : 'celadon-film',
          variant: idx % 3,
          clientConfig: { provider: 'fallback' }
        })
      });
      const data = await resp.json();
      postcardLatencies.push(Math.round(performance.now() - started));
      if (resp.ok && data.ok && data.postcard?.title && data.postcard?.scores?.overall >= 85) {
        postcardOkCount++;
      }
    }));

    guideLatencies.sort((left, right) => left - right);
    postcardLatencies.sort((left, right) => left - right);
    const footprint = auditDeployFootprint();
    let liveReport = null;
    if (RUN_LIVE) {
      const liveTestResp = await fetch(`${baseUrl}/api/ai-guide/test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientConfig: null })
      });
      const liveTest = await liveTestResp.json();
      const liveGuideResp = await fetch(`${baseUrl}/api/ai-guide`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: '帮我规划一条晚上雨后看水亭门夜景、逛马站底吃小吃、再去孔氏南宗家庙感受礼乐的顺路路线',
          worldContext: {
            district: '水亭门古街',
            environment: { hour: 15.0, weatherName: '晴朗' },
            nearby: [{ id: 'shuitingmen', name: '水亭门城楼', distanceMeters: 45, direction: '正北' }]
          }
        })
      });
      const liveGuide = await liveGuideResp.json();
      const sampleImgPath = path.join(ROOT, 'tools', 'qa_ai_05_postcard_studio.png');
      const sampleDataUrl = fs.existsSync(sampleImgPath)
        ? 'data:image/png;base64,' + fs.readFileSync(sampleImgPath).toString('base64')
        : '';
      const livePostcardResp = await fetch(`${baseUrl}/api/ai-postcard`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: sampleDataUrl,
          sceneMeta: { landmarkId: 'shuitingmen', landmarkName: '水亭门城楼', district: '水亭门古街', hour: 21.3, weatherId: 'after-rain', weatherName: '雨后', lanternsActive: 1 },
          pixelMetrics: { meanLuma: 35, contrastStd: 38, dynamicRange: 99, thirdsRatioPct: 67, compositionScore: 97, lightingScore: 92, moodScore: 99 },
          style: 'shuiting-gold',
          variant: 0
        })
      });
      const livePostcard = await livePostcardResp.json();
      liveReport = {
        statusServerConfigured: statusJson.serverConfigured,
        statusProvider: statusJson.provider,
        statusModel: statusJson.model,
        testOk: liveTest.ok,
        testEngine: liveTest.engine,
        testLatencyMs: liveTest.latencyMs,
        guideEngine: liveGuide.engine,
        guideTools: (liveGuide.toolCalls || []).map(call => call.name),
        guideLatencyMs: liveGuide.latencyMs,
        postcardEngine: livePostcard.engine,
        postcardTitle: livePostcard.postcard?.title,
        postcardLatencyMs: livePostcard.latencyMs
      };
      if (!liveTest.ok || liveGuide.engine !== 'llm-live' || !(liveGuide.toolCalls || []).length || !['multimodal-llm', 'llm-poetic'].includes(livePostcard.engine)) {
        throw new Error('Live LLM Vercel check failed: ' + JSON.stringify(liveReport));
      }
    }

    const summary = {
      vercelBuild: buildMeta,
      statusRewriteOk: true,
      testRewriteOk: true,
      corsOk: true,
      maxDurationSec: vercelConfig.functions['api/*.js'].maxDuration,
      guideStress: {
        total: 24,
        ok: guideOkCount,
        p50Ms: percentile(guideLatencies, 50),
        p95Ms: percentile(guideLatencies, 95),
        maxMs: guideLatencies[guideLatencies.length - 1]
      },
      postcardStress: {
        total: 24,
        ok: postcardOkCount,
        payloadKB: Math.round(mockJpegDataUrl.length / 1024),
        p50Ms: percentile(postcardLatencies, 50),
        p95Ms: percentile(postcardLatencies, 95),
        maxMs: postcardLatencies[postcardLatencies.length - 1]
      },
      deployFootprint: footprint,
      liveLLM: liveReport
    };
    console.log('VERCEL QA SUMMARY:', JSON.stringify(summary));
    if (guideOkCount !== 24 || postcardOkCount !== 24) {
      throw new Error('Stress test failure detected');
    }
  } finally {
    server.close();
    if (builtBundle?.tmpDir) {
      try { fs.rmSync(builtBundle.tmpDir, { recursive: true, force: true }); } catch { }
    }
  }
})();
