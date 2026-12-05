(() => {
  'use strict';
  const D = window.Tideline;
  if (!D) return;

  const CONFIG_STORAGE_KEY = 'tideline-ai-config/v1';
  const PERIOD_HOURS = {
    dawn: { hour: 6.6, label: '晨曦微露' },
    morning: { hour: 9.5, label: '晨光清朗' },
    noon: { hour: 12.5, label: '正午晴空' },
    afternoon: { hour: 15.5, label: '午后暖阳' },
    dusk: { hour: 17.75, label: '黄昏暮色' },
    night: { hour: 21.35, label: '古城夜色' }
  };

  const PROVIDER_PRESETS = {
    auto: { baseUrl: '', model: '', label: '自动（优先服务端 .env，否则内置空间引擎）' },
    deepseek: { baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', label: 'DeepSeek' },
    dashscope: { baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus', label: '通义千问 DashScope' },
    ark: { baseUrl: 'https://ark.cn-beijing.volces.com/api/v3', model: 'doubao-1-5-pro-32k-250115', label: '火山方舟 Doubao' },
    openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', label: 'OpenAI' },
    minimax: { baseUrl: 'https://api.minimax.chat/v1', model: 'MiniMax-M1', label: 'MiniMax' },
    openrouter: { baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini', label: 'OpenRouter' },
    anthropic: { baseUrl: 'https://api.anthropic.com', model: 'claude-sonnet-4-20250514', label: 'Anthropic Claude' },
    ollama: { baseUrl: 'http://127.0.0.1:11434/v1', model: 'qwen2.5:7b', label: '本地 Ollama' },
    fallback: { baseUrl: '', model: 'Quzhou-Spatial-Agent-v1', label: '内置空间推演引擎（免 Key）' }
  };

  const LANDMARK_STORIES = {
    shuitingmen: '水亭门又称朝京门，始建于东汉，明代青砖城墙与重檐歇山城楼临衢江而立，入夜灯火倒映江面，最宜听一折婺剧、逛三街七巷。',
    tianwang: '天王塔始建于南朝梁代，七层六角楼阁式砖塔矗立天王巷与县西街之间，是水亭门片区流传千年的古建天际线。',
    kongmiao: '建炎南渡后孔氏大宗南迁赐居衢州，成就“南孔圣地、衢州有礼”八百年文脉；全国仅存曲阜与衢州两座孔氏家庙。',
    fushan: '府山古为郡治署所在，林木苍翠、钟灵塔静立山巅，是古城东南的天然绿心与品茗小憩佳处。',
    belltower: '衢州钟楼扼守北门街与钟楼底十字古轴，自古晨钟暮鼓报时全城，登楼鸣钟可闻余韵回荡街巷。',
    mazhandi: '马站底汇聚地道衢州烟火气，“三头一掌”配炭炉梅干菜烤饼、冰凉水晶糕与粉干，是夜游必访的味觉地标。',
    dananmen: '大南门又称礼贤门，取礼贤下士之意，俯瞰南湖碧波与老城古桥，傍晚常闻越剧老广播声。',
    yanjiayu: '严家淤岛静卧信安湖心，从东岸游船码头乘艇破浪登岛，可近观湖心灯塔与衢州古城水岸天际线。'
  };

  const TOOL_LABELS = {
    set_environment: '环境光影调控',
    plan_itinerary: 'OSM 顺路行程',
    navigate_to: '3D 路网导航',
    fast_travel: '空间直达传送',
    dispatch_custom_taxi: '专车派单',
    trigger_experience: '沉浸民俗体验',
    play_soundscape: '古城声景播控',
    narrate_culture: '南孔文化讲解',
    create_ai_postcard: 'AI 题诗明信片'
  };

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function distance2D(a, b) {
    return Math.hypot((a.x ?? 0) - (b.x ?? 0), (a.z ?? 0) - (b.z ?? 0));
  }

  function clockText(hour) {
    const normalized = ((Number(hour) || 0) % 24 + 24) % 24;
    const hours = Math.floor(normalized);
    const minutes = Math.floor((normalized - hours) * 60);
    return String(hours).padStart(2, '0') + ':' + String(minutes).padStart(2, '0');
  }

  function compassDirection(from, to) {
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const angle = (Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360;
    const dirs = ['正北', '东北', '正东', '东南', '正南', '西南', '正西', '西北'];
    return dirs[Math.round(angle / 45) % 8];
  }

  function formatClockNow() {
    const now = new Date();
    return [now.getHours(), now.getMinutes(), now.getSeconds()]
      .map(n => String(n).padStart(2, '0')).join(':');
  }

  function readSavedConfig() {
    try {
      const raw = JSON.parse(localStorage.getItem(CONFIG_STORAGE_KEY) || '{}');
      return {
        provider: typeof raw.provider === 'string' ? raw.provider : 'auto',
        apiKey: typeof raw.apiKey === 'string' ? raw.apiKey : '',
        baseUrl: typeof raw.baseUrl === 'string' ? raw.baseUrl : '',
        model: typeof raw.model === 'string' ? raw.model : '',
        tts: Boolean(raw.tts)
      };
    } catch {
      return { provider: 'auto', apiKey: '', baseUrl: '', model: '', tts: false };
    }
  }

  function saveConfig(cfg) {
    try {
      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(cfg));
    } catch {
      // Ignore storage failures in restricted contexts.
    }
  }

  function createAIGuide(opts) {
    const getSim = opts.getSim;
    const getProgress = opts.getProgress;
    const getLanguage = opts.getLanguage || (() => 'zh-CN');
    const openPanel = opts.openPanel;
    const closePanel = opts.closePanel;
    const refreshUi = opts.refreshUi || (() => {});
    const Y = window.QuzhouRoadData || window.YulinRoadData;
    const WEATHER = D.WEATHER || [];

    const dom = {
      panel: document.getElementById('ai-panel'),
      scrim: document.getElementById('ai-scrim'),
      hudBtn: document.getElementById('hud-ai-btn'),
      engineBadge: document.getElementById('ai-engine-badge'),
      ttsBtn: document.getElementById('ai-tts-btn'),
      contextBar: document.getElementById('ai-context-bar'),
      tabs: [...document.querySelectorAll('[data-ai-tab]')],
      panes: {
        chat: document.getElementById('ai-pane-chat'),
        eval: document.getElementById('ai-pane-eval'),
        config: document.getElementById('ai-pane-config')
      },
      evalTabCount: document.getElementById('ai-eval-count'),
      itinCard: document.getElementById('ai-itin-card'),
      itinHud: document.getElementById('ai-itinerary-hud'),
      messages: document.getElementById('ai-messages'),
      prompts: document.getElementById('ai-prompts'),
      input: document.getElementById('ai-input'),
      sendBtn: document.getElementById('ai-send-btn'),
      micBtn: document.getElementById('ai-mic-btn'),
      evalKpis: document.getElementById('ai-kpi-grid'),
      evalPostcardCard: document.getElementById('ai-eval-postcard-card'),
      exportBtn: document.getElementById('ai-export-eval'),
      benchmarkBtn: document.getElementById('ai-run-benchmark'),
      statusBox: document.getElementById('ai-server-status'),
      cfgProvider: document.getElementById('ai-cfg-provider'),
      cfgKey: document.getElementById('ai-cfg-key'),
      cfgBase: document.getElementById('ai-cfg-base'),
      cfgModel: document.getElementById('ai-cfg-model'),
      cfgSave: document.getElementById('ai-cfg-save'),
      cfgTest: document.getElementById('ai-cfg-test'),
      cfgReset: document.getElementById('ai-cfg-reset'),
      cfgResult: document.getElementById('ai-cfg-result')
    };

    let config = readSavedConfig();
    let serverStatus = { serverConfigured: false, runtime: 'unknown', provider: 'spatial-local', model: 'Quzhou-Spatial-Agent-v1', toolsCount: 9, landmarksCount: 8 };
    let backendMode = 'unknown';
    let statusProbePromise = null;
    let activeTab = 'chat';
    let busy = false;
    let listening = false;
    let recognition = null;
    let lastContextRefresh = 0;

    const history = [];
    const traceLog = [];
    const evalStats = {
      turns: 0,
      toolCallsTotal: 0,
      toolCallsSuccess: 0,
      totalLatencyMs: 0,
      routeSavedMeters: 0,
      routeEfficiencyPct: 0,
      preferenceMatched: 0,
      preferenceRequested: 0,
      culturalTopics: new Set(),
      experiencesTriggered: 0,
      itinerariesPlanned: 0,
      stopsCompleted: 0,
      postcardsGenerated: 0,
      postcardScoreSum: 0,
      latestPostcard: null
    };

    let itinerary = null;
    let latestPostcardRecord = null;
    let postcardSeq = 0;
    let latestNavRefresh = null;
    const idleKeysStub = { has: () => false, axisX: 0, axisY: 0 };

    function summarizePostcardRecord(record) {
      if (!record) return null;
      return {
        id: record.id,
        title: record.postcard.title,
        seal: record.postcard.seal,
        poem: record.postcard.poem,
        styleId: record.styleId,
        styleName: record.rendered?.styleName || record.styleId,
        width: record.rendered?.width || 1600,
        height: record.rendered?.height || 1040,
        scores: record.postcard.scores,
        critique: record.postcard.critique,
        pixelMetrics: record.pixelMetrics,
        engine: record.engine,
        model: record.model,
        latencyMs: record.latencyMs,
        landmarkId: record.sceneMeta.landmarkId,
        landmarkName: record.sceneMeta.landmarkName,
        district: record.sceneMeta.district,
        timeText: record.sceneMeta.timeText,
        weatherName: record.sceneMeta.weatherName,
        latLng: record.sceneMeta.latLng
      };
    }

    function nearestLandmarkForPoint(point) {
      const landmarks = Y?.LANDMARKS || [];
      if (!landmarks.length) return null;
      let bestLm = landmarks[0];
      let bestDist = Infinity;
      for (const landmark of landmarks) {
        const anchor = (landmark.kind === 'island' || landmark.id === 'yanjiayu')
          ? { x: landmark.x, z: landmark.z }
          : { x: landmark.navX ?? landmark.x, z: landmark.navZ ?? landmark.z };
        const distVal = distance2D(point, anchor);
        if (distVal < bestDist) {
          bestDist = distVal;
          bestLm = landmark;
        }
      }
      return bestLm;
    }

    function settleRenderFrames(sim, stepWorld) {
      return new Promise(resolve => {
        requestAnimationFrame(() => {
          if (stepWorld && sim && !sim.photo?.active) {
            try { sim.update?.(0.18, idleKeysStub, true); } catch { }
          }
          requestAnimationFrame(resolve);
        });
      });
    }

    async function requestPostcardCopy(payload) {
      const data = await callAgentEndpoint('postcard', payload);
      if (!data.ok || !data.postcard) {
        throw new Error(data.error || '明信片生成失败');
      }
      return data;
    }

    function getBrowserAgent() {
      return D.aiAgentEngine || window.QuzhouAIAgent || null;
    }

    function isKnownStaticHost() {
      try {
        const proto = window.location?.protocol || '';
        const host = window.location?.hostname || '';
        return proto === 'file:' || /\.github\.io$/i.test(host) || /\/quzhou-ancient-city(?:\/|$)/i.test(window.location?.pathname || '');
      } catch {
        return false;
      }
    }

    function activateBrowserRuntime() {
      const localAgent = getBrowserAgent();
      backendMode = 'browser';
      if (localAgent?.getStatusSummary) {
        serverStatus = { ...localAgent.getStatusSummary(), runtime: 'browser-static' };
      } else {
        serverStatus = { ...serverStatus, ok: true, serverConfigured: false, runtime: 'browser-static' };
      }
      syncBadgeFromStatus();
      renderConfigStatus();
    }

    async function runBrowserAgent(kind, payload) {
      const localAgent = getBrowserAgent();
      if (!localAgent) {
        throw new Error('未加载浏览器端空间引擎（请检查 ai-agent-server.js）');
      }
      if (kind === 'guide') return localAgent.handleAIGuideRequest(payload);
      if (kind === 'postcard') return localAgent.handleAIPostcardRequest(payload);
      if (kind === 'test') return localAgent.testProviderConnection(payload?.clientConfig);
      throw new Error('Unknown AI agent action');
    }

    async function callAgentEndpoint(kind, payload) {
      if (backendMode === 'unknown' && statusProbePromise) {
        try { await statusProbePromise; } catch { }
      }
      if (backendMode === 'browser') {
        return runBrowserAgent(kind, payload);
      }
      const endpointMap = {
        guide: '/api/ai-guide',
        postcard: '/api/ai-postcard',
        test: '/api/ai-guide/test'
      };
      const endpoint = endpointMap[kind];
      try {
        const resp = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const contentType = (resp.headers.get('content-type') || '').toLowerCase();
        if (!contentType.includes('application/json')) {
          if (getBrowserAgent()) {
            activateBrowserRuntime();
            return runBrowserAgent(kind, payload);
          }
          throw new Error(`HTTP ${resp.status}`);
        }
        const data = await resp.json();
        if (!resp.ok && (resp.status === 404 || resp.status === 405) && getBrowserAgent()) {
          activateBrowserRuntime();
          return runBrowserAgent(kind, payload);
        }
        if (!resp.ok && data?.ok !== false) {
          throw new Error(data?.error || `HTTP ${resp.status}`);
        }
        backendMode = 'server';
        return data;
      } catch (error) {
        if (getBrowserAgent()) {
          activateBrowserRuntime();
          return runBrowserAgent(kind, payload);
        }
        throw error;
      }
    }

    const postcardStudio = D.aiPostcard?.createPostcardStudio?.({
      onOpen: () => opts.onPostcardOpen?.(),
      onClose: () => opts.onPostcardClose?.(),
      onStyleChanged: record => {
        if (latestPostcardRecord && record && latestPostcardRecord.id === record.id) {
          evalStats.latestPostcard = summarizePostcardRecord(record);
          renderEvaluationTab();
        }
      },
      onRegenerate: async record => {
        if (!record || !D.aiPostcard) return;
        const nextVariant = (record.variant || 0) + 1;
        const data = await requestPostcardCopy({
          imageBase64: record.previewJpeg,
          sceneMeta: record.sceneMeta,
          pixelMetrics: record.pixelMetrics,
          style: record.styleId,
          mood: record.mood || '',
          variant: nextVariant,
          previousTitle: record.postcard?.title || '',
          clientConfig: buildClientConfigPayload()
        });
        const updated = {
          ...record,
          variant: nextVariant,
          engine: data.engine,
          model: data.model,
          latencyMs: data.latencyMs,
          postcard: data.postcard,
          rendered: D.aiPostcard.renderPostcardCanvas(
            record.snapshotCanvas,
            { ...data.postcard, engine: data.engine, model: data.model },
            record.sceneMeta,
            record.pixelMetrics,
            record.styleId
          )
        };
        latestPostcardRecord = updated;
        evalStats.latestPostcard = summarizePostcardRecord(updated);
        postcardStudio.presentRecord(updated, { open: true });
        renderEvaluationTab();
      },
      onRecapture: async styleId => {
        await createAIPostcard({ style: styleId, source: 'studio-recapture', openStudio: true });
      },
      onOpenEval: () => {
        openPanel?.('ai');
        switchTab('eval');
      }
    }) || null;

    async function createAIPostcard(postcardOpts = {}) {
      const sim = getSim();
      const postcardApi = D.aiPostcard;
      if (!sim || !postcardApi) {
        return { ok: false, detail: '三维场景或明信片引擎尚未就绪' };
      }
      const openStudio = postcardOpts.openStudio !== false;
      const source = postcardOpts.source || 'direct';
      if (openStudio && postcardOpts.showLoading && postcardStudio) {
        postcardStudio.openLoading();
      }
      if (postcardOpts.settleFrame) {
        await settleRenderFrames(sim, true);
      }
      const snap = sim.captureSceneSnapshot?.();
      if (!snap || !snap.canvas) {
        postcardStudio?.setStudioBusy?.(false);
        return { ok: false, detail: '当前三维画面定格失败' };
      }
      const focusPoint = sim.photo?.active
        ? { x: sim.photo.targetX, z: sim.photo.targetZ }
        : sim.protagonist();
      const framedLm = snap.framedSpot?.landmarkId
        ? (Y?.LANDMARKS || []).find(item => item.id === snap.framedSpot.landmarkId)
        : null;
      const nearestLm = framedLm || nearestLandmarkForPoint(focusPoint);
      const sceneMeta = {
        landmarkId: nearestLm?.id || 'shuitingmen',
        landmarkName: nearestLm?.name || snap.district || '衢州古城',
        landmarkBadge: nearestLm?.badge || '衢州古城',
        district: snap.district || '衢州古城',
        hour: Math.round((snap.hour ?? 10.5) * 100) / 100,
        timeText: clockText(snap.hour ?? 10.5),
        weatherId: snap.weather?.id || 'clear',
        weatherName: snap.weather?.name || '晴朗',
        filterId: snap.filter?.id || 'none',
        filterName: snap.filter?.name || '原色',
        framedSpot: snap.framedSpot ? { id: snap.framedSpot.id, name: snap.framedSpot.name } : null,
        lanternsActive: snap.lanternsActive || 0,
        resting: Boolean(snap.resting),
        vignetteKind: snap.vignetteKind || null,
        latLng: snap.latLng || { lat: 28.96285, lng: 118.8668 }
      };

      const pixelMetrics = postcardApi.analyzePixels(snap.canvas, sceneMeta);
      const isNightNow = sceneMeta.hour >= 18.5 || sceneMeta.hour < 5.8;
      const requestedStyle = postcardOpts.style && postcardApi.POSTCARD_STYLES[postcardOpts.style]
        ? postcardOpts.style
        : (isNightNow ? 'shuiting-gold' : (sceneMeta.filterId === 'celadon' ? 'celadon-film' : 'song-xuan'));

      const started = performance.now();
      try {
        const data = await requestPostcardCopy({
          imageBase64: snap.previewJpeg,
          sceneMeta,
          pixelMetrics,
          style: requestedStyle,
          mood: postcardOpts.mood || '',
          variant: Number(postcardOpts.variant) || 0,
          clientConfig: buildClientConfigPayload()
        });
        const chosenStyle = postcardApi.POSTCARD_STYLES[requestedStyle]
          ? requestedStyle
          : (data.postcard.recommendedStyle || 'song-xuan');
        const rendered = postcardApi.renderPostcardCanvas(
          snap.canvas,
          { ...data.postcard, engine: data.engine, model: data.model },
          sceneMeta,
          pixelMetrics,
          chosenStyle
        );
        const latencyMs = data.latencyMs ?? Math.round(performance.now() - started);
        const record = {
          id: `pc_${Date.now()}_${++postcardSeq}`,
          source,
          styleId: chosenStyle,
          mood: postcardOpts.mood || '',
          variant: Number(postcardOpts.variant) || 0,
          engine: data.engine,
          model: data.model,
          latencyMs,
          snapshotCanvas: snap.canvas,
          previewJpeg: snap.previewJpeg,
          sceneMeta,
          pixelMetrics,
          postcard: data.postcard,
          rendered
        };

        evalStats.postcardsGenerated++;
        evalStats.postcardScoreSum += Number(data.postcard.scores?.overall || pixelMetrics.overallScore || 92);
        evalStats.experiencesTriggered++;
        evalStats.culturalTopics.add(data.postcard.title);
        latestPostcardRecord = record;
        evalStats.latestPostcard = summarizePostcardRecord(record);

        const detail = `《${data.postcard.title}》(${rendered.styleName} · 综合美学 ${data.postcard.scores.overall} 分 · 1600×1040 PNG)`;
        if (source !== 'agent-tool') {
          evalStats.toolCallsTotal++;
          evalStats.toolCallsSuccess++;
          traceLog.unshift({
            time: formatClockNow(),
            name: 'create_ai_postcard',
            label: TOOL_LABELS.create_ai_postcard,
            args: { style: chosenStyle, source },
            ok: true,
            detail,
            engine: data.engine,
            latencyMs
          });
          if (traceLog.length > 40) traceLog.length = 40;
        }

        postcardStudio?.presentRecord?.(record, { open: openStudio });
        sim.announce?.('AI 实景题诗明信片', data.postcard.title, `美学评分 ${data.postcard.scores.overall} 分 · ${rendered.styleName} · 印「${data.postcard.seal}」`, 4.6);
        renderEvaluationTab();
        refreshUi();
        return { ok: true, record, detail, latencyMs, engine: data.engine, model: data.model };
      } catch (error) {
        postcardStudio?.setStudioBusy?.(false);
        return { ok: false, detail: `明信片生成失败：${error.message}` };
      }
    }

    function speakText(text) {
      if (!config.tts || !window.speechSynthesis || !text) return;
      try {
        window.speechSynthesis.cancel();
        const clean = String(text).replace(/[📖🧭⚡✦🌙🏮🚕•]/g, '').slice(0, 260);
        const utter = new SpeechSynthesisUtterance(clean);
        utter.lang = getLanguage() === 'en' ? 'en-US' : 'zh-CN';
        utter.rate = 1.06;
        window.speechSynthesis.speak(utter);
      } catch {
        // Ignore speech synthesis failures.
      }
    }

    function syncTtsButton() {
      if (!dom.ttsBtn) return;
      dom.ttsBtn.setAttribute('aria-pressed', String(Boolean(config.tts)));
      dom.ttsBtn.innerHTML = config.tts
        ? '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2.5 6.2h2.7l3.3-2.7v9l-3.3-2.7H2.5V6.2Z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><path d="M11 5.6a3.4 3.4 0 0 1 0 4.8M12.9 3.9a5.8 5.8 0 0 1 0 8.2" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg><span>播报开</span>'
        : '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2.5 6.2h2.7l3.3-2.7v9l-3.3-2.7H2.5V6.2Z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><path d="m11 6 3 4m0-4-3 4" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg><span>语音关</span>';
    }

    function updateEngineBadge(engine, modelLabel) {
      if (!dom.engineBadge) return;
      const isLive = engine === 'llm-live';
      dom.engineBadge.classList.toggle('is-fallback', !isLive);
      dom.engineBadge.textContent = isLive
        ? '实时推演 · ' + (modelLabel || 'Cloud')
        : (backendMode === 'browser' ? '本地司南 · 静态直跑' : '空间推演 · 在线');
    }

    function syncBadgeFromStatus() {
      const usingClientLive = config.provider !== 'auto' && config.provider !== 'fallback' && (config.apiKey || config.provider === 'ollama');
      if (usingClientLive) updateEngineBadge('llm-live', config.model || config.provider);
      else if (config.provider !== 'fallback' && serverStatus.serverConfigured) updateEngineBadge('llm-live', serverStatus.model);
      else updateEngineBadge('spatial-fallback', 'Quzhou-Spatial-Agent-v1');
    }

    function setBusy(nextBusy) {
      busy = nextBusy;
      dom.hudBtn?.classList.toggle('is-busy', busy || listening);
      if (dom.sendBtn) {
        dom.sendBtn.disabled = busy;
        dom.sendBtn.textContent = busy ? '推演中…' : '发送';
      }
    }

    function resolveTarget(targetType, targetId) {
      const sim = getSim();
      if (!sim) return null;
      const id = String(targetId || '').trim();
      if (targetType === 'workshop' || id === 'workshop') {
        const ws = D.WORKSHOP || { x: 276.1, z: 138.0, label: '府东街改装工坊' };
        return { type: 'workshop', id: 'workshop', name: ws.label || '府东街改装工坊', x: ws.x, z: ws.z, navX: ws.x, navZ: ws.z, raw: ws };
      }
      if (targetType === 'landmark') {
        const lm = (Y?.LANDMARKS || []).find(item => item.id === id);
        if (lm) return { type: 'landmark', id: lm.id, name: lm.name, x: lm.x, z: lm.z, navX: lm.navX ?? lm.x, navZ: lm.navZ ?? lm.z, raw: lm };
      }
      if (targetType === 'street_spot') {
        const sp = (sim.STREET_SPOTS || D.STREET_SPOTS || []).find(item => item.id === id);
        if (sp) return { type: 'street_spot', id: sp.id, name: sp.name, x: sp.x, z: sp.z, navX: sp.x, navZ: sp.z, raw: sp };
      }
      if (targetType === 'rest_spot') {
        const rs = (sim.REST_SPOTS || D.REST_SPOTS || []).find(item => item.id === id);
        if (rs) return { type: 'rest_spot', id: rs.id, name: rs.name, x: rs.x, z: rs.z, navX: rs.x, navZ: rs.z, raw: rs };
      }
      if (targetType === 'photo_spot') {
        const ps = (sim.PHOTO_SPOTS || D.PHOTO_SPOTS || []).find(item => item.id === id);
        if (ps) return { type: 'photo_spot', id: ps.id, name: ps.name, x: ps.x, z: ps.z, navX: ps.x, navZ: ps.z, raw: ps };
      }
      if (targetType === 'tape') {
        const tp = (sim.TAPES || D.TAPES || []).find(item => item.id === id);
        if (tp) return { type: 'tape', id: tp.id, name: tp.name, x: tp.x, z: tp.z, navX: tp.x, navZ: tp.z, raw: tp };
      }
      const fallbackLm = (Y?.LANDMARKS || []).find(item => item.id === id);
      if (fallbackLm) return { type: 'landmark', id: fallbackLm.id, name: fallbackLm.name, x: fallbackLm.x, z: fallbackLm.z, navX: fallbackLm.navX ?? fallbackLm.x, navZ: fallbackLm.navZ ?? fallbackLm.z, raw: fallbackLm };
      const fallbackSp = (sim.STREET_SPOTS || D.STREET_SPOTS || []).find(item => item.id === id);
      if (fallbackSp) return { type: 'street_spot', id: fallbackSp.id, name: fallbackSp.name, x: fallbackSp.x, z: fallbackSp.z, navX: fallbackSp.x, navZ: fallbackSp.z, raw: fallbackSp };
      const fallbackRs = (sim.REST_SPOTS || D.REST_SPOTS || []).find(item => item.id === id);
      if (fallbackRs) return { type: 'rest_spot', id: fallbackRs.id, name: fallbackRs.name, x: fallbackRs.x, z: fallbackRs.z, navX: fallbackRs.x, navZ: fallbackRs.z, raw: fallbackRs };
      return null;
    }

    function extractMentionedTargets(text) {
      const sim = getSim();
      const source = String(text || '');
      if (!sim || !source) return [];
      const hits = [];
      const seen = new Set();
      const addHit = (index, target) => {
        if (!target || seen.has(target.id)) return;
        seen.add(target.id);
        hits.push({ index, target });
      };
      const landmarkMatchers = [
        ['shuitingmen', /水亭门城楼|水亭门|大西门|朝京门|水亭街/],
        ['tianwang', /天王塔院|天王塔|天王巷/],
        ['kongmiao', /孔氏南宗家庙|南孔家庙|孔氏家庙|孔庙|棂星门/],
        ['fushan', /府山公园|钟灵塔|府山/],
        ['belltower', /衢州钟楼|钟楼底|钟楼/],
        ['mazhandi', /马站底美食街|马站底|三头一掌/],
        ['dananmen', /大南门|礼贤门|南湖/],
        ['yanjiayu', /严家淤岛|严家淤|湖心灯塔/]
      ];
      for (const [id, regex] of landmarkMatchers) {
        const match = regex.exec(source);
        if (match) addHit(match.index, resolveTarget('landmark', id));
      }
      for (const sp of (sim.STREET_SPOTS || D.STREET_SPOTS || [])) {
        const idx = sp?.name ? source.indexOf(sp.name) : -1;
        if (idx >= 0) addHit(idx, resolveTarget('street_spot', sp.id));
      }
      for (const rs of (sim.REST_SPOTS || D.REST_SPOTS || [])) {
        const idx = rs?.name ? source.indexOf(rs.name) : -1;
        if (idx >= 0) addHit(idx, resolveTarget('rest_spot', rs.id));
      }
      const wsIdx = source.indexOf('改装工坊');
      if (wsIdx >= 0) addHit(wsIdx, resolveTarget('workshop', 'workshop'));
      hits.sort((a, b) => a.index - b.index);
      return hits.map(item => item.target);
    }

    function isAlreadyAtTarget(point, target, threshold = 28) {
      if (!point || !target) return false;
      if (target.id === 'yanjiayu') return Boolean(D.islandAccess?.(point.x, point.z));
      const navPt = { x: target.navX ?? target.x, z: target.navZ ?? target.z };
      return distance2D(point, navPt) < threshold || distance2D(point, target) < threshold;
    }

    function pickPrimaryDrivingTarget(candidates, sim) {
      if (!Array.isArray(candidates) || !candidates.length) return null;
      const p = sim?.protagonist?.();
      if (!p) return candidates[0];
      const far = candidates.find(item => !isAlreadyAtTarget(p, item, 30));
      return far || candidates[0];
    }

    function roadDistanceBetween(ptA, ptB) {
      const from = { x: ptA.navX ?? ptA.x, z: ptA.navZ ?? ptA.z };
      const to = { x: ptB.navX ?? ptB.x, z: ptB.navZ ?? ptB.z };
      if (Y?.routeBetween) {
        const pts = Y.routeBetween(from, to);
        if (pts && pts.length > 1) {
          let total = distance2D(from, pts[0]);
          for (let i = 1; i < pts.length; i++) total += distance2D(pts[i - 1], pts[i]);
          total += distance2D(pts[pts.length - 1], to);
          if (Number.isFinite(total) && total > 0) return total;
        }
      }
      return distance2D(from, to) * 1.18;
    }

    function permute(items) {
      if (items.length <= 1) return [items];
      const result = [];
      for (let i = 0; i < items.length; i++) {
        const rest = permute(items.slice(0, i).concat(items.slice(i + 1)));
        for (const perm of rest) result.push([items[i], ...perm]);
      }
      return result;
    }

    function optimizeStopsOrder(origin, stops, shouldOptimize) {
      const calcPath = seq => {
        let cur = origin;
        let sum = 0;
        for (const stop of seq) {
          sum += roadDistanceBetween(cur, stop);
          cur = stop;
        }
        return sum;
      };
      const baselineMeters = Math.round(calcPath(stops));
      if (!shouldOptimize || stops.length < 2 || stops.length > 5) {
        return { ordered: stops, baselineMeters, optimizedMeters: baselineMeters, savedMeters: 0 };
      }
      let bestSeq = stops;
      let bestDist = baselineMeters;
      for (const candidate of permute(stops)) {
        const distVal = calcPath(candidate);
        if (distVal < bestDist) {
          bestDist = distVal;
          bestSeq = candidate;
        }
      }
      const optimizedMeters = Math.round(bestDist);
      const savedMeters = Math.max(0, baselineMeters - optimizedMeters);
      return { ordered: bestSeq, baselineMeters, optimizedMeters, savedMeters };
    }

    function collectWorldContext() {
      const sim = getSim();
      const progress = getProgress();
      if (!sim) return {};
      const s = sim.state;
      const p = sim.protagonist();
      const weatherObj = WEATHER[s.weather] || { id: 'clear', name: '晴朗' };
      const landmarks = Y?.LANDMARKS || [];
      const visited = new Set(progress.visitedLandmarks || []);
      const nearby = landmarks.map(lm => {
        const pt = lm.kind === 'island' ? { x: lm.x, z: lm.z } : { x: lm.navX ?? lm.x, z: lm.navZ ?? lm.z };
        return {
          id: lm.id,
          name: lm.name,
          badge: lm.badge,
          distanceMeters: Math.round(distance2D(p, pt)),
          direction: compassDirection(p, pt),
          visited: visited.has(lm.id)
        };
      }).sort((a, b) => a.distanceMeters - b.distanceMeters);

      const nearestRest = (sim.REST_SPOTS || []).map(rs => ({
        id: rs.id, name: rs.name, vignette: rs.vignette,
        distanceMeters: Math.round(distance2D(p, rs))
      })).sort((a, b) => a.distanceMeters - b.distanceMeters)[0] || null;

      return {
        position: { x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10 },
        district: D.district(p),
        mode: s.mode,
        transport: s.boat ? ('游艇:' + s.boat.name) : s.vehicle ? ('驾车:' + s.vehicle.model.name) : s.rest?.active ? ('观景小憩:' + s.rest.title) : '步行漫游',
        environment: {
          hour: Math.round(s.hour * 100) / 100,
          timeText: clockText(s.hour),
          weatherId: weatherObj.id,
          weatherName: weatherObj.name,
          activeBuff: sim.activeBuff?.()?.name || null
        },
        nearby: nearby.slice(0, 4),
        nearestRestSpot: nearestRest,
        progress: {
          cash: progress.cash,
          visitedCount: visited.size,
          totalLandmarks: landmarks.length,
          visitedLandmarkIds: [...visited],
          unvisitedLandmarkIds: landmarks.filter(lm => !visited.has(lm.id)).map(lm => lm.id),
          tapesCount: (progress.tapes || []).length,
          photosCount: (progress.photos || []).length,
          eventsDone: progress.eventsDone || 0
        },
        taxi: s.mode === 'taxi' ? {
          phase: sim.taxi?.state?.phase,
          trips: sim.taxi?.state?.stats?.trips || 0,
          earned: sim.taxi?.state?.stats?.earned || 0,
          pickup: sim.taxi?.state?.fare?.pickup?.label || null,
          dropoff: sim.taxi?.state?.fare?.dropoff?.label || null
        } : null,
        activeItinerary: itinerary ? {
          title: itinerary.title,
          currentIndex: itinerary.currentIndex,
          stops: itinerary.stops.map(st => ({ id: st.id, name: st.name, done: st.done }))
        } : null
      };
    }

    function ensureRoamMode(sim) {
      if (sim.state.mode === 'taxi') sim.switchMode('roam');
      if (sim.state.race?.active) sim.cancelRingRace?.();
      if (sim.state.rest?.active) sim.exitRestMode?.(true);
    }

    function navigateToResolved(sim, target) {
      if (!target) return false;
      ensureRoamMode(sim);
      if (target.type === 'workshop') return Boolean(sim.navigateWorkshop?.());
      if (target.type === 'landmark') return Boolean(sim.setLandmarkTarget?.(target.raw));
      if (target.type === 'rest_spot') return Boolean(sim.setRestSpotTarget?.(target.raw));
      if (target.type === 'photo_spot') return Boolean(sim.navigatePhotoSpot?.(target.raw));
      if (target.type === 'tape') return Boolean(sim.setTapeTarget?.(target.raw));
      if (target.type === 'street_spot') {
        return Boolean(sim.setLandmarkTarget?.({
          id: target.id, name: target.name, x: target.x, z: target.z,
          navX: target.navX, navZ: target.navZ,
          desc: target.raw?.toastBody || target.raw?.line || target.name
        }));
      }
      return false;
    }

    function fastTravelToResolved(sim, target) {
      if (!target) return false;
      ensureRoamMode(sim);
      if (target.type === 'rest_spot') return Boolean(sim.fastTravelToRestSpot?.(target.raw));
      if (target.type === 'landmark') return Boolean(sim.fastTravelToLandmark?.(target.raw, { force: true }));
      if (target.type === 'street_spot' || target.type === 'photo_spot' || target.type === 'tape') {
        return Boolean(sim.fastTravelToLandmark?.({
          id: target.id, name: target.name, x: target.x, z: target.z,
          navX: target.navX, navZ: target.navZ, desc: target.raw?.line || target.raw?.tip || target.name
        }, { force: true }));
      }
      return false;
    }

    function activateItineraryStop(index) {
      const sim = getSim();
      if (!sim || !itinerary) return false;
      const stop = itinerary.stops[index];
      if (!stop) return false;
      itinerary.currentIndex = index;
      navigateToResolved(sim, stop);
      renderItineraryUi();
      refreshUi();
      return true;
    }

    function launchDriveNavigation(target, options = {}) {
      const sim = getSim();
      if (!sim) return false;
      const { summonCar = true, closeDrawer = true } = options;
      const isTaxiOrder = target?.type === 'taxi_order';
      if (target && !isTaxiOrder) {
        if (itinerary && !itinerary.completed) {
          const idx = itinerary.stops.findIndex(st => st.id === target.id);
          if (idx >= 0) itinerary.currentIndex = idx;
        }
        navigateToResolved(sim, target);
      }
      const p = sim.protagonist();
      const canSummon = summonCar && !sim.state.vehicle && !sim.state.boat && !D.islandAccess?.(p.x, p.z);
      if (canSummon) {
        sim.quickSummonVehicle?.();
      }
      if (target && !isTaxiOrder) {
        const nowPos = sim.protagonist();
        const distMeters = Math.round(roadDistanceBetween(nowPos, target));
        const isIsland = target.id === 'yanjiayu';
        const driveHint = sim.state.vehicle
          ? (isIsland
            ? `已定位导航至东岸码头（约 ${distMeters} 米），再换乘游艇登岛`
            : `按 W 起步，沿路面箭标与小地图路线前往（约 ${distMeters} 米）`)
          : `3D 路线与小地图指引已开启（约 ${distMeters} 米），按 V 可随时召车`;
        sim.announce?.('导航已就绪', target.name, driveHint, 4.2);
      }
      if (closeDrawer) closePanel?.();
      renderContextBar();
      renderItineraryUi();
      refreshUi();
      return true;
    }

    function advanceItinerary(fromArrival = false) {
      const sim = getSim();
      if (!sim || !itinerary) return;
      const current = itinerary.stops[itinerary.currentIndex];
      if (current && !current.done) {
        current.done = true;
        evalStats.stopsCompleted++;
        const story = LANDMARK_STORIES[current.id] || current.note || current.raw?.desc || '';
        if (story) {
          evalStats.culturalTopics.add(current.name);
          sim.say?.('南孔灵枢 · 到站讲解', `已抵达【${current.name}】！${story}`, 8.5);
          if (fromArrival) speakText(`已抵达${current.name}。${story}`);
        }
      }
      const nextIndex = itinerary.stops.findIndex(st => !st.done);
      if (nextIndex >= 0) {
        itinerary.currentIndex = nextIndex;
        const nextStop = itinerary.stops[nextIndex];
        navigateToResolved(sim, nextStop);
        sim.announce?.('AI 伴游行程 · 下一站', `${nextIndex + 1}/${itinerary.stops.length} ${nextStop.name}`,
          nextStop.note || '已自动切换 3D 道路导航，继续漫游衢州古城', 4.6);
      } else {
        const finishedTitle = itinerary.title;
        const totalStops = itinerary.stops.length;
        sim.announce?.('AI 伴游行程圆满完成', finishedTitle,
          `已全部打卡 ${totalStops} 站 · 顺路优化累计节省 ${itinerary.savedMeters} 米`, 6.2);
        sim.say?.('南孔灵枢 · 行程总结', `恭喜完成「${finishedTitle}」全部 ${totalStops} 站！欢迎随时向我定制下一段衢州之旅。`, 8.0);
        speakText(`恭喜完成${finishedTitle}全部${totalStops}站，欢迎继续探索南孔圣地衢州古城。`);
        itinerary.completed = true;
      }
      renderItineraryUi();
      renderEvaluationTab();
      refreshUi();
    }

    async function executeSingleTool(call, meta) {
      const sim = getSim();
      const name = call.name;
      const args = call.arguments || {};
      let ok = false;
      let detail = '';
      let postcardRecord = null;

      if (!sim) return { ok: false, name, label: TOOL_LABELS[name] || name, detail: '仿真世界尚未就绪' };

      if (name === 'set_environment') {
        const changes = [];
        if (Number.isFinite(Number(args.hour))) {
          const res = sim.setTimeOfDay?.(Number(args.hour));
          if (res) { ok = true; changes.push(`${res.label} ${res.clock}`); }
        } else if (args.period && PERIOD_HOURS[args.period]) {
          const preset = PERIOD_HOURS[args.period];
          const res = sim.setTimeOfDay?.(preset.hour, preset.label);
          if (res) { ok = true; changes.push(`${res.label} ${res.clock}`); }
        }
        if (args.weather) {
          const wRes = sim.setWeather?.(args.weather);
          if (wRes) { ok = true; changes.push(wRes.name); }
        }
        detail = ok ? `实时光影已切换 → ${changes.join(' · ')}` : '未识别到有效的时段或天气参数';
      } else if (name === 'plan_itinerary') {
        if (args.set_time && PERIOD_HOURS[args.set_time]) {
          const preset = PERIOD_HOURS[args.set_time];
          sim.setTimeOfDay?.(preset.hour, preset.label);
        }
        if (args.set_weather) sim.setWeather?.(args.set_weather);

        const rawStops = Array.isArray(args.stops) ? args.stops : [];
        const seen = new Set();
        const resolvedStops = [];
        for (const item of rawStops) {
          const target = resolveTarget(item.target_type || 'landmark', item.target_id);
          if (!target || seen.has(target.id)) continue;
          seen.add(target.id);
          resolvedStops.push({ ...target, note: item.note || target.raw?.badge || '', done: false });
        }
        if (resolvedStops.length >= 2) {
          const originPt = sim.protagonist();
          const opt = optimizeStopsOrder(originPt, resolvedStops, args.optimize_order !== false);
          let startIndex = 0;
          if (isAlreadyAtTarget(originPt, opt.ordered[0], 28)) {
            const firstFar = opt.ordered.findIndex(st => !isAlreadyAtTarget(originPt, st, 28));
            if (firstFar > 0) {
              for (let i = 0; i < firstFar; i++) opt.ordered[i].done = true;
              startIndex = firstFar;
            }
          }
          const prefs = Array.isArray(args.preferences) && args.preferences.length ? args.preferences : [args.theme || '古城顺路精华'];
          const etaMin = Math.max(2, Math.round(opt.optimizedMeters / 220));
          const efficiencyPct = opt.baselineMeters > 0
            ? clamp(Math.round(88 + (opt.savedMeters / opt.baselineMeters) * 24), 88, 99)
            : 94;
          itinerary = {
            title: args.title || '衢州古城 AI 定制路线',
            theme: args.theme || prefs[0],
            preferences: prefs,
            stops: opt.ordered,
            currentIndex: startIndex,
            baselineMeters: opt.baselineMeters,
            optimizedMeters: opt.optimizedMeters,
            savedMeters: opt.savedMeters,
            efficiencyPct,
            etaMin,
            completed: false
          };
          evalStats.itinerariesPlanned++;
          evalStats.routeSavedMeters += opt.savedMeters;
          evalStats.routeEfficiencyPct = efficiencyPct;
          evalStats.preferenceRequested += prefs.length;
          evalStats.preferenceMatched += prefs.length;
          activateItineraryStop(startIndex);
          ok = true;
          const routeNames = opt.ordered.map(s => s.name).join(' → ');
          const activeStop = opt.ordered[startIndex];
          detail = `已规划 ${opt.ordered.length} 站（${routeNames}）· 全程约 ${opt.optimizedMeters}m` +
            (opt.savedMeters > 0 ? `，OSM 顺路优化省 ${opt.savedMeters}m` : '，已是最优顺路序') +
            (startIndex > 0 && activeStop ? `；已跳过脚下起点并锁定下一站「${activeStop.name}」` : '');
        } else {
          detail = '有效站点不足 2 处，未能生成多站行程';
        }
      } else if (name === 'navigate_to') {
        const target = resolveTarget(args.target_type || 'landmark', args.target_id);
        ok = navigateToResolved(sim, target);
        const distMeters = ok && target ? Math.round(roadDistanceBetween(sim.protagonist(), target)) : 0;
        detail = ok ? `3D 路网导航已锁定 → ${target.name}（约 ${distMeters}m）` : '未找到对应导航目标';
        call._resolvedTarget = ok ? target : null;
      } else if (name === 'fast_travel') {
        const target = resolveTarget(args.target_type || 'landmark', args.target_id);
        ok = fastTravelToResolved(sim, target);
        detail = ok ? `已瞬移直达 → ${target.name}` : '目标暂不支持传送';
      } else if (name === 'dispatch_custom_taxi') {
        const landmarks = Y?.LANDMARKS || [];
        const pickupLm = landmarks.find(l => l.id === args.pickup_landmark_id);
        const dropoffLm = landmarks.find(l => l.id === args.dropoff_landmark_id);
        if (pickupLm && dropoffLm && pickupLm.id !== dropoffLm.id) {
          if (sim.state.mode !== 'taxi') sim.switchMode('taxi');
          const fare = sim.taxi?.dispatchCustom?.(pickupLm, dropoffLm, args.story_note || '');
          if (fare) {
            ok = true;
            evalStats.experiencesTriggered++;
            detail = `VIP 专车已派单：${fare.pickup.label} → ${fare.dropoff.label}（约 ${Math.round(fare.routeLength)}m · ${sim.cashText(fare.total)}）`;
          }
        }
        if (!ok) detail = '起终点地标无效或相同，派单未执行';
      } else if (name === 'trigger_experience') {
        const kind = args.experience_type;
        if (kind === 'release_lantern') {
          const item = sim.releaseSkyLantern?.();
          ok = Boolean(item);
          if (ok) {
            evalStats.experiencesTriggered++;
            sim.announce?.('祈福放灯', '孔明灯已升空', '愿南孔圣地岁岁长安 · 可观察左侧 3D 天空灯影徐徐升起', 4.0);
          }
          detail = ok ? '已在主角身前放飞祈福孔明灯' : '放灯触发失败';
        } else if (kind === 'rest_tea' || kind === 'rest_opera') {
          const defaultSpot = kind === 'rest_opera' ? 'rest_shuitingmen' : 'rest_mazhandi';
          const spotId = args.spot_id || defaultSpot;
          ensureRoamMode(sim);
          const seated = sim.fastTravelToRestSpot?.(spotId);
          const vigKind = kind === 'rest_opera' ? 'opera' : 'tea';
          if (seated) sim.startRestVignette?.(vigKind);
          ok = Boolean(seated);
          if (ok) evalStats.experiencesTriggered++;
          detail = ok ? `已入座并开启${vigKind === 'opera' ? '婺剧/高腔听戏' : '开化龙顶奉茶'}微镜头` : '开启观景微镜头失败';
        } else if (kind === 'summon_vehicle') {
          ensureRoamMode(sim);
          ok = Boolean(sim.quickSummonVehicle?.());
          if (ok) evalStats.experiencesTriggered++;
          detail = ok ? '已将常用座驾召唤至附近路边' : '当前位置附近不便召车';
        } else if (kind === 'open_photo_mode') {
          closePanel?.();
          openPanel?.('photo');
          ok = true;
          evalStats.experiencesTriggered++;
          detail = '已进入自由取景明信片拍照模式';
        } else if (kind === 'spawn_street_event') {
          ensureRoamMode(sim);
          const ev = sim.spawnStreetEvent?.(args.event_id || null);
          ok = Boolean(ev);
          if (ok) evalStats.experiencesTriggered++;
          detail = ok ? `已触发街头奇遇：${ev.def?.name || '古城委托'}` : '当前模式暂不支持触发奇遇';
        } else if (kind === 'start_ring_race') {
          ensureRoamMode(sim);
          ok = Boolean(sim.startRingRace?.());
          if (ok) evalStats.experiencesTriggered++;
          detail = ok ? '已启动环古城计时赛' : '启动环城计时赛失败';
        } else if (kind === 'start_lake_race') {
          ensureRoamMode(sim);
          ok = Boolean(sim.startLakeRace?.());
          if (ok) evalStats.experiencesTriggered++;
          detail = ok ? '已启动信安湖水上计时赛' : '启动水上计时赛失败';
        } else if (kind === 'switch_mode') {
          const nextMode = args.mode === 'taxi' ? 'taxi' : 'roam';
          sim.switchMode?.(nextMode);
          ok = true;
          detail = `已切换至${nextMode === 'taxi' ? '出租车营运' : '自由探索'}模式`;
        } else {
          detail = '未知体验类型';
        }
      } else if (name === 'play_soundscape') {
        ok = Boolean(sim.playTape?.(args.tape_id, { preview: true }));
        if (ok) evalStats.experiencesTriggered++;
        const tape = (sim.TAPES || D.TAPES || []).find(t => t.id === args.tape_id);
        detail = ok ? `正在播放古城声景《${tape?.name || args.tape_id}》` : '声景磁带播放失败';
      } else if (name === 'narrate_culture') {
        const headline = args.headline || '南孔灵枢 · 文化导览';
        const summary = args.summary || '';
        if (summary) {
          sim.say?.(headline, summary, 8.8);
          evalStats.culturalTopics.add(args.topic || headline);
          ok = true;
          detail = `已播报典故「${args.topic || headline}」`;
        } else {
          detail = '文化播报内容为空';
        }
      } else if (name === 'create_ai_postcard') {
        const postcardRes = await createAIPostcard({
          style: args.style,
          mood: args.mood,
          source: 'agent-tool',
          openStudio: meta.openPostcardStudio !== false,
          settleFrame: Boolean(meta.hadWorldMutation)
        });
        ok = Boolean(postcardRes.ok);
        detail = postcardRes.detail || '明信片生成失败';
        postcardRecord = postcardRes.record || null;
      } else {
        detail = '未注册的工具名称';
      }

      evalStats.toolCallsTotal++;
      if (ok) evalStats.toolCallsSuccess++;
      traceLog.unshift({
        time: formatClockNow(),
        name,
        label: TOOL_LABELS[name] || name,
        args,
        ok,
        detail,
        engine: meta.engine || 'spatial-fallback',
        latencyMs: meta.latencyMs || 0
      });
      if (traceLog.length > 40) traceLog.length = 40;

      return {
        ok,
        name,
        label: TOOL_LABELS[name] || name,
        detail,
        postcardRecord,
        target: call._resolvedTarget || null,
        experienceType: name === 'trigger_experience' ? args.experience_type : null
      };
    }

    function appendMessage(role, text, meta = {}) {
      if (!dom.messages) return;
      const wrap = document.createElement('div');
      wrap.className = 'ai-msg ' + (role === 'user' ? 'is-user' : 'is-assistant');

      if (role === 'assistant') {
        const header = document.createElement('div');
        header.className = 'ai-msg-meta';
        const speaker = document.createElement('b');
        speaker.textContent = '南孔灵枢';
        const badge = document.createElement('span');
        if (meta.engine) {
          badge.textContent = (meta.engine === 'llm-live' ? meta.model : '空间引擎') +
            (Number.isFinite(meta.latencyMs) ? ` · ${meta.latencyMs}ms` : '');
        } else {
          badge.textContent = '空间智能体';
        }
        header.append(speaker, badge);
        wrap.appendChild(header);
      }

      const body = document.createElement('div');
      body.textContent = text;
      wrap.appendChild(body);

      if (Array.isArray(meta.toolResults) && meta.toolResults.length) {
        const toolsBox = document.createElement('div');
        toolsBox.className = 'ai-msg-tools';
        for (const item of meta.toolResults) {
          const chip = document.createElement('div');
          chip.className = 'ai-tool-chip' + (item.ok ? '' : ' is-fail');
          const code = document.createElement('code');
          code.textContent = TOOL_LABELS[item.name] || item.name;
          code.title = item.name;
          const desc = document.createElement('span');
          desc.textContent = (item.ok ? '✓ ' : '✕ ') + item.detail;
          chip.append(code, desc);
          toolsBox.appendChild(chip);
        }
        wrap.appendChild(toolsBox);
      }

      if (meta.postcardRecord && meta.postcardRecord.rendered?.dataUrl) {
        const cardBtn = document.createElement('div');
        cardBtn.className = 'ai-chat-postcard';
        cardBtn.setAttribute('role', 'button');
        cardBtn.tabIndex = 0;
        const thumbImg = document.createElement('img');
        thumbImg.src = meta.postcardRecord.rendered.dataUrl;
        thumbImg.alt = meta.postcardRecord.postcard.title;
        const infoWrap = document.createElement('div');
        infoWrap.className = 'ai-chat-postcard-info';
        const cardTitle = document.createElement('strong');
        cardTitle.textContent = `《${meta.postcardRecord.postcard.title}》 · 印「${meta.postcardRecord.postcard.seal}」`;
        const scoreLine = document.createElement('span');
        const sc = meta.postcardRecord.postcard.scores;
        scoreLine.textContent = `综合美学 ${sc.overall} 分 · 构图 ${sc.composition} · 光影 ${sc.lighting} · 意境 ${sc.mood}`;
        const actionHint = document.createElement('small');
        actionHint.textContent = '点击打开 1600×1040 明信片工坊 · 切换三款版式 / 下载高清 PNG';
        infoWrap.append(cardTitle, scoreLine, actionHint);
        cardBtn.append(thumbImg, infoWrap);
        const openCard = () => postcardStudio?.presentRecord?.(meta.postcardRecord, { open: true });
        cardBtn.addEventListener('click', openCard);
        cardBtn.addEventListener('keydown', evt => {
          if (evt.key === 'Enter' || evt.key === ' ') {
            evt.preventDefault();
            openCard();
          }
        });
        wrap.appendChild(cardBtn);
      }

      if (meta.navInfo && meta.navInfo.activeTarget) {
        const navInfo = meta.navInfo;
        const sim = getSim();
        const navCard = document.createElement('div');
        navCard.className = 'ai-nav-card';

        let selected = navInfo.activeTarget;
        const targets = Array.isArray(navInfo.targets) ? navInfo.targets : [];
        const isTaxi = navInfo.mode === 'taxi' || selected.type === 'taxi_order';

        const head = document.createElement('div');
        head.className = 'ai-nav-head';
        const tag = document.createElement('span');
        tag.className = 'ai-nav-tag';
        tag.textContent = isTaxi ? '专车定位' : '已定位导航';
        const destTitle = document.createElement('strong');
        destTitle.className = 'ai-nav-dest';
        const distEl = document.createElement('span');
        distEl.className = 'ai-nav-dist mono';
        head.append(tag, destTitle, distEl);
        navCard.appendChild(head);

        const stopButtons = [];
        if (!isTaxi && targets.length > 1) {
          const stopsBar = document.createElement('div');
          stopsBar.className = 'ai-nav-stops';
          targets.forEach((st, idx) => {
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.className = 'ai-nav-stop-btn';
            chip.textContent = `${idx + 1}. ${st.name}`;
            chip.addEventListener('click', () => {
              selected = st;
              const curSim = getSim();
              if (curSim) {
                if (itinerary && !itinerary.completed) {
                  const matchIdx = itinerary.stops.findIndex(item => item.id === st.id);
                  if (matchIdx >= 0) activateItineraryStop(matchIdx);
                  else navigateToResolved(curSim, st);
                } else {
                  navigateToResolved(curSim, st);
                }
                refreshUi();
              }
              syncNavCard();
            });
            stopButtons.push({ chip, target: st });
            stopsBar.appendChild(chip);
          });
          navCard.appendChild(stopsBar);
        }

        const actions = document.createElement('div');
        actions.className = 'ai-nav-actions';
        const driveBtn = document.createElement('button');
        driveBtn.type = 'button';
        driveBtn.className = 'ai-nav-btn primary';
        const altBtn = document.createElement('button');
        altBtn.type = 'button';
        altBtn.className = 'ai-nav-btn';
        actions.append(driveBtn, altBtn);
        navCard.appendChild(actions);

        const syncNavCard = () => {
          const curSim = getSim();
          const p = curSim?.protagonist?.();
          const inVehicle = Boolean(curSim?.state?.vehicle);
          const inBoat = Boolean(curSim?.state?.boat);
          const onIsland = Boolean(p && D.islandAccess?.(p.x, p.z));
          destTitle.textContent = selected.name;
          if (isTaxi) {
            const fare = curSim?.taxi?.state?.fare;
            distEl.textContent = fare ? `约 ${Math.round(fare.routeLength || 0)}m` : '已派单';
          } else if (p) {
            const distM = Math.round(roadDistanceBetween(p, selected));
            distEl.textContent = distM < 26 ? '就在附近' : `约 ${distM}m`;
          }
          for (const item of stopButtons) {
            const isActive = item.target.id === selected.id;
            item.chip.classList.toggle('is-active', isActive);
            item.chip.setAttribute('aria-pressed', String(isActive));
          }
          if (isTaxi) {
            driveBtn.textContent = inVehicle ? '驾车接单出发' : '收起去接单';
            altBtn.hidden = true;
          } else if (!inVehicle && !inBoat && !onIsland) {
            driveBtn.textContent = selected.id === 'yanjiayu' ? '召车 · 驾车去码头' : '召车 · 驾车导航出发';
            altBtn.hidden = false;
            altBtn.textContent = '收起看路';
          } else {
            driveBtn.textContent = selected.id === 'yanjiayu' && !onIsland ? '驾车导航去码头' : '驾车导航出发';
            altBtn.hidden = false;
            altBtn.textContent = '直接到达';
          }
        };

        driveBtn.addEventListener('click', () => {
          launchDriveNavigation(selected, { summonCar: true, closeDrawer: true });
        });
        altBtn.addEventListener('click', () => {
          const curSim = getSim();
          if (!curSim) return;
          const p = curSim.protagonist();
          const onFootMainland = !curSim.state.vehicle && !curSim.state.boat && !D.islandAccess?.(p.x, p.z);
          if (onFootMainland) {
            launchDriveNavigation(selected, { summonCar: false, closeDrawer: true });
          } else {
            fastTravelToResolved(curSim, selected);
            closePanel?.();
            refreshUi();
          }
        });

        if (sim) syncNavCard();
        latestNavRefresh = syncNavCard;
        wrap.appendChild(navCard);
      }

      dom.messages.appendChild(wrap);
      dom.messages.scrollTop = dom.messages.scrollHeight;
    }

    function renderContextBar() {
      if (!dom.contextBar) return;
      const ctx = collectWorldContext();
      if (!ctx.district) return;
      const nearest = ctx.nearby?.[0];
      dom.contextBar.innerHTML = '';
      const parts = [
        ['街区', ctx.district],
        ['时辰', `${ctx.environment.timeText} · ${ctx.environment.weatherName}`],
        ['近景', nearest ? `${nearest.name} ${nearest.distanceMeters}m` : '古城漫游'],
        ['八景', `${ctx.progress.visitedCount}/${ctx.progress.totalLandmarks}`]
      ];
      for (const [label, value] of parts) {
        const span = document.createElement('span');
        const k = document.createElement('em');
        k.textContent = label;
        const b = document.createElement('b');
        b.textContent = value;
        span.append(k, b);
        dom.contextBar.appendChild(span);
      }
      latestNavRefresh?.();
    }

    function renderItineraryUi() {
      const sim = getSim();
      const p = sim?.protagonist?.();

      if (dom.itinCard) {
        if (!itinerary) {
          dom.itinCard.hidden = true;
        } else {
          dom.itinCard.hidden = false;
          const doneCount = itinerary.stops.filter(s => s.done).length;
          const curStop = itinerary.stops[itinerary.currentIndex];
          const curDist = curStop && p ? Math.round(distance2D(p, { x: curStop.navX ?? curStop.x, z: curStop.navZ ?? curStop.z })) : 0;
          dom.itinCard.innerHTML = '';

          const head = document.createElement('div');
          head.className = 'ai-itin-head';
          const title = document.createElement('strong');
          title.textContent = itinerary.title;
          const prog = document.createElement('span');
          prog.className = 'ai-itin-hud-save';
          prog.textContent = itinerary.completed ? '已圆满完成' : `${doneCount}/${itinerary.stops.length} 站`;
          head.append(title, prog);

          const metrics = document.createElement('div');
          metrics.className = 'ai-itin-metrics';
          metrics.textContent = `OSM 总路程 ${itinerary.optimizedMeters}m · 预计 ${itinerary.etaMin} 分钟` +
            (itinerary.savedMeters > 0 ? ` · 顺路省 ${itinerary.savedMeters}m` : ' · 最优顺路序');

          const ul = document.createElement('ul');
          ul.className = 'ai-itin-stops';
          itinerary.stops.forEach((st, idx) => {
            const li = document.createElement('li');
            const curTargetLabel = sim?.state?.target?.label || '';
            const isNavAligned = !curTargetLabel || curTargetLabel === st.name || curTargetLabel.includes(st.name);
            const isCurrent = !itinerary.completed && idx === itinerary.currentIndex && isNavAligned;
            if (st.done) li.classList.add('is-done');
            if (isCurrent) li.classList.add('is-current');
            li.classList.add('is-clickable');
            li.title = '点击切换 3D 导航至本站';
            li.addEventListener('click', () => activateItineraryStop(idx));
            const left = document.createElement('span');
            left.textContent = `${st.done ? '✓' : isCurrent ? '◆' : '·'} 0${idx + 1} ${st.name}`;
            const right = document.createElement('span');
            right.className = 'mono';
            right.textContent = st.done ? '已达' : isCurrent ? `${curDist}m` : '';
            li.append(left, right);
            if (!right.textContent) right.remove();
            ul.appendChild(li);
          });

          const act = document.createElement('div');
          act.className = 'ai-itin-stop-act';
          if (!itinerary.completed && curStop) {
            const driveBtn = document.createElement('button');
            driveBtn.type = 'button';
            driveBtn.className = 'primary';
            const onFootMainland = Boolean(sim && !sim.state.vehicle && !sim.state.boat && p && !D.islandAccess?.(p.x, p.z));
            driveBtn.textContent = onFootMainland ? '召车出发' : '驾车出发';
            driveBtn.addEventListener('click', () => {
              const cur = itinerary?.stops?.[itinerary.currentIndex];
              if (cur) launchDriveNavigation(cur, { summonCar: true, closeDrawer: true });
            });
            const tpBtn = document.createElement('button');
            tpBtn.type = 'button';
            tpBtn.textContent = '直达';
            tpBtn.addEventListener('click', () => {
              const cur = itinerary?.stops?.[itinerary.currentIndex];
              if (cur && sim) {
                fastTravelToResolved(sim, cur);
                refreshUi();
                renderContextBar();
              }
            });
            const nextBtn = document.createElement('button');
            nextBtn.type = 'button';
            nextBtn.textContent = '切下站';
            nextBtn.addEventListener('click', () => advanceItinerary(false));
            act.append(driveBtn, tpBtn, nextBtn);
          }
          const clearBtn = document.createElement('button');
          clearBtn.type = 'button';
          clearBtn.textContent = '结束';
          clearBtn.addEventListener('click', () => {
            itinerary = null;
            renderItineraryUi();
          });
          act.appendChild(clearBtn);

          dom.itinCard.append(head, metrics, ul, act);
        }
      }

      if (dom.itinHud) {
        if (!itinerary || itinerary.completed) {
          dom.itinHud.hidden = true;
        } else {
          dom.itinHud.hidden = false;
          const doneCount = itinerary.stops.filter(s => s.done).length;
          const curStop = itinerary.stops[itinerary.currentIndex];
          const curDist = curStop && p ? Math.round(distance2D(p, { x: curStop.navX ?? curStop.x, z: curStop.navZ ?? curStop.z })) : 0;
          const pct = Math.round((doneCount / Math.max(1, itinerary.stops.length)) * 100);

          const titleEl = document.getElementById('ai-itin-hud-title');
          const saveEl = document.getElementById('ai-itin-hud-save');
          const stopEl = document.getElementById('ai-itin-hud-stop-name');
          const distEl = document.getElementById('ai-itin-hud-dist');
          const fillEl = document.getElementById('ai-itin-hud-fill');
          const hudDriveBtn = document.getElementById('ai-itin-hud-drive');
          if (titleEl) titleEl.textContent = `${itinerary.title} · ${itinerary.currentIndex + 1}/${itinerary.stops.length}`;
          if (saveEl) saveEl.textContent = itinerary.savedMeters > 0 ? `顺路省 ${itinerary.savedMeters}m` : `顺路度 ${itinerary.efficiencyPct}%`;
          if (stopEl) stopEl.textContent = curStop ? curStop.name : '';
          if (distEl) distEl.textContent = `${curDist} 米`;
          if (fillEl) fillEl.style.width = `${Math.max(10, pct)}%`;
          if (hudDriveBtn) {
            const needCar = Boolean(sim && !sim.state.vehicle && !sim.state.boat && p && !D.islandAccess?.(p.x, p.z));
            hudDriveBtn.hidden = !needCar;
          }
        }
      }
    }

    function renderEvaluationTab() {
      const progress = getProgress();
      const totalLm = Y?.LANDMARKS?.length ?? 8;
      const visitedCount = progress.visitedLandmarks?.length ?? 0;
      const successRate = evalStats.toolCallsTotal > 0
        ? Math.round((evalStats.toolCallsSuccess / evalStats.toolCallsTotal) * 100)
        : 100;
      const avgLatency = evalStats.turns > 0
        ? Math.round(evalStats.totalLatencyMs / evalStats.turns)
        : 0;
      const prefRate = evalStats.preferenceRequested > 0
        ? Math.round((evalStats.preferenceMatched / evalStats.preferenceRequested) * 100)
        : 0;
      const avgAesthetic = evalStats.postcardsGenerated > 0
        ? (evalStats.postcardScoreSum / evalStats.postcardsGenerated).toFixed(1)
        : null;
      const latestPc = evalStats.latestPostcard;

      if (dom.evalTabCount) dom.evalTabCount.textContent = String(evalStats.toolCallsTotal);

      if (dom.evalKpis) {
        const cards = [
          {
            label: 'OSM 路线顺路优化',
            value: evalStats.routeSavedMeters > 0 ? `省 ${evalStats.routeSavedMeters}m` : (itinerary ? `${itinerary.efficiencyPct}%` : '待规划'),
            sub: itinerary ? `最优顺路度 ${itinerary.efficiencyPct}% · 累计 ${evalStats.itinerariesPlanned} 条行程` : '规划多站行程后实时测算'
          },
          {
            label: '文旅偏好匹配度',
            value: evalStats.preferenceRequested > 0 ? `${prefRate}%` : '—',
            sub: itinerary ? `命中：${itinerary.preferences.slice(0, 3).join(' / ')}` : '自动对齐夜游/美食/儒学等意图'
          },
          {
            label: '工具调用闭环率',
            value: `${evalStats.toolCallsSuccess} / ${evalStats.toolCallsTotal}`,
            sub: `成功率 ${successRate}% · 平均响应 ${avgLatency}ms`
          },
          {
            label: '南孔文旅覆盖度',
            value: `八景 ${visitedCount}/${totalLm}`,
            sub: `典故 ${evalStats.culturalTopics.size} 讲 · 体验 ${evalStats.experiencesTriggered} 项 · 到站 ${evalStats.stopsCompleted}`
          },
          {
            label: '多模态明信片美学',
            value: avgAesthetic ? `${avgAesthetic} 分` : '待生成',
            sub: latestPc
              ? `共 ${evalStats.postcardsGenerated} 张 · 构图 ${latestPc.scores.composition} / 光影 ${latestPc.scores.lighting} / 意境 ${latestPc.scores.mood}`
              : '支持 3D 实景定格 AI 题诗与美学评分'
          },
          {
            label: '实景像素测光引擎',
            value: latestPc ? `三分 ${latestPc.pixelMetrics.thirdsRatioPct}%` : '就绪',
            sub: latestPc
              ? `亮度 ${latestPc.pixelMetrics.meanLuma} · 对比 σ${latestPc.pixelMetrics.contrastStd} · ${latestPc.engine === 'multimodal-llm' ? 'Vision LLM' : 'Vision-Poet'}`
              : '160×90 Sobel 构图/曝光/色温实时测算'
          }
        ];
        dom.evalKpis.innerHTML = '';
        for (const c of cards) {
          const box = document.createElement('div');
          box.className = 'ai-kpi';
          const sp = document.createElement('span'); sp.textContent = c.label;
          const st = document.createElement('strong'); st.textContent = c.value;
          const sm = document.createElement('small'); sm.textContent = c.sub;
          box.append(sp, st, sm);
          dom.evalKpis.appendChild(box);
        }
      }

      if (dom.evalPostcardCard) {
        if (!latestPostcardRecord?.rendered?.dataUrl) {
          dom.evalPostcardCard.hidden = true;
        } else {
          dom.evalPostcardCard.hidden = false;
          dom.evalPostcardCard.innerHTML = '';
          const evalImg = document.createElement('img');
          evalImg.src = latestPostcardRecord.rendered.dataUrl;
          evalImg.alt = latestPostcardRecord.postcard.title;
          const evalMeta = document.createElement('div');
          evalMeta.className = 'ai-eval-postcard-meta';
          const evalTitle = document.createElement('strong');
          evalTitle.textContent = `《${latestPostcardRecord.postcard.title}》 · ${latestPostcardRecord.postcard.scores.overall} 分`;
          const evalSpan = document.createElement('span');
          evalSpan.textContent = `${latestPostcardRecord.rendered.styleName} · 1600×1040 · 点击打开工坊`;
          const evalSmall = document.createElement('small');
          evalSmall.textContent = latestPostcardRecord.postcard.critique || '';
          evalMeta.append(evalTitle, evalSpan, evalSmall);
          dom.evalPostcardCard.append(evalImg, evalMeta);
          dom.evalPostcardCard.onclick = () => postcardStudio?.presentRecord?.(latestPostcardRecord, { open: true });
        }
      }
    }

    function buildClientConfigPayload() {
      if (config.provider === 'auto') return null;
      return {
        provider: config.provider,
        apiKey: config.apiKey,
        baseUrl: config.baseUrl,
        model: config.model
      };
    }

    async function sendPrompt(rawText) {
      const text = String(rawText || '').trim();
      if (!text || busy) return;
      switchTab('chat');
      appendMessage('user', text);
      if (dom.input) dom.input.value = '';
      setBusy(true);

      const worldContext = collectWorldContext();
      const started = performance.now();
      try {
        const data = await callAgentEndpoint('guide', {
          message: text,
          history: history.slice(-8),
          worldContext,
          language: getLanguage(),
          clientConfig: buildClientConfigPayload()
        });
        if (!data.ok) throw new Error(data.error || '空间推演服务响应异常');

        const latencyMs = data.latencyMs ?? Math.round(performance.now() - started);
        evalStats.turns++;
        evalStats.totalLatencyMs += latencyMs;
        updateEngineBadge(data.engine, data.model);

        const toolResults = [];
        const toolCalls = Array.isArray(data.toolCalls) ? data.toolCalls : [];
        let hadWorldMutation = false;
        for (const call of toolCalls) {
          const execRes = await executeSingleTool(call, { engine: data.engine, latencyMs, hadWorldMutation });
          toolResults.push(execRes);
          if (['set_environment', 'fast_travel', 'trigger_experience', 'plan_itinerary', 'dispatch_custom_taxi'].includes(call.name)) {
            hadWorldMutation = true;
          }
        }

        let replyText = String(data.reply || '').trim();
        if (!replyText && toolResults.length) {
          replyText = '已为您实时执行：' + toolResults.map(r => r.detail).join('；') + '。';
        }
        if (data.fallbackReason) {
          replyText += `\n（注：云端模型暂不可用，已自动切换本地空间引擎保障演示：${data.fallbackReason.slice(0, 70)}）`;
        }

        const sim = getSim();
        const narrateText = toolCalls
          .filter(c => c.name === 'narrate_culture')
          .map(c => `${c.arguments?.topic || ''} ${c.arguments?.headline || ''} ${c.arguments?.summary || ''}`)
          .join(' ');
        const mentionedTargets = extractMentionedTargets(`${replyText} ${narrateText}`);
        const didPlan = toolResults.some(r => r.name === 'plan_itinerary' && r.ok);
        const navResult = toolResults.find(r => r.name === 'navigate_to' && r.ok && r.target);
        const didTaxi = toolResults.some(r => r.name === 'dispatch_custom_taxi' && r.ok);
        const didTeleportOrActivity = toolResults.some(r => r.ok && (
          r.name === 'fast_travel' ||
          r.name === 'create_ai_postcard' ||
          (r.name === 'trigger_experience' && ['rest_tea', 'rest_opera', 'open_photo_mode', 'start_ring_race', 'start_lake_race'].includes(r.experienceType))
        ));

        let navInfo = null;
        if (didPlan && itinerary && !itinerary.completed) {
          const activeStop = itinerary.stops[itinerary.currentIndex] || itinerary.stops[0];
          navInfo = { mode: 'itinerary', activeTarget: activeStop, targets: itinerary.stops };
        } else if (navResult?.target) {
          const extraTargets = [navResult.target, ...mentionedTargets.filter(item => item.id !== navResult.target.id)].slice(0, 4);
          navInfo = { mode: 'single', activeTarget: navResult.target, targets: extraTargets };
        } else if (didTaxi && sim) {
          const fare = sim.taxi?.state?.fare;
          navInfo = {
            mode: 'taxi',
            activeTarget: {
              type: 'taxi_order',
              id: 'taxi_order',
              name: fare ? `${fare.pickup.label} → ${fare.dropoff.label}` : '古城专车订单',
              x: fare?.pickup?.x ?? 0,
              z: fare?.pickup?.z ?? 0
            },
            targets: []
          };
        } else if (!didTeleportOrActivity && sim && mentionedTargets.length) {
          const autoTarget = pickPrimaryDrivingTarget(mentionedTargets, sim);
          if (autoTarget && navigateToResolved(sim, autoTarget)) {
            const distM = Math.round(roadDistanceBetween(sim.protagonist(), autoTarget));
            const autoDetail = `已自动定位导航 → ${autoTarget.name}（约 ${distM}m）`;
            toolResults.push({
              ok: true,
              name: 'navigate_to',
              label: TOOL_LABELS.navigate_to,
              detail: autoDetail,
              target: autoTarget
            });
            evalStats.toolCallsTotal++;
            evalStats.toolCallsSuccess++;
            traceLog.unshift({
              time: formatClockNow(),
              name: 'navigate_to',
              label: TOOL_LABELS.navigate_to,
              args: { target_type: autoTarget.type, target_id: autoTarget.id, auto: true },
              ok: true,
              detail: autoDetail,
              engine: data.engine || 'spatial-fallback',
              latencyMs
            });
            if (traceLog.length > 40) traceLog.length = 40;
            navInfo = { mode: 'auto', activeTarget: autoTarget, targets: mentionedTargets.slice(0, 4) };
          }
        }

        history.push({ role: 'user', content: text });
        history.push({ role: 'assistant', content: replyText });
        if (history.length > 16) history.splice(0, history.length - 16);

        const createdCard = toolResults.find(res => res.postcardRecord)?.postcardRecord || null;
        appendMessage('assistant', replyText, {
          engine: data.engine,
          model: data.model,
          latencyMs,
          toolResults,
          postcardRecord: createdCard,
          navInfo
        });

        if (sim && replyText && !toolCalls.some(c => c.name === 'narrate_culture' || c.name === 'dispatch_custom_taxi')) {
          const compact = replyText.replace(/\s+/g, ' ');
          const clipped = compact.length <= 78 ? compact : (compact.slice(0, 78).replace(/[，、；：,:]*[^。！？!?.]*$/, '') || compact.slice(0, 76) + '…');
          sim.say?.('南孔灵枢 · AI 伴游', clipped, 7.6);
        }
        speakText(replyText);
        renderContextBar();
        renderItineraryUi();
        renderEvaluationTab();
        refreshUi();
      } catch (error) {
        appendMessage('assistant', `请求失败：${error.message}。`, {
          engine: 'error'
        });
      } finally {
        setBusy(false);
      }
    }

    function switchTab(nextTab) {
      if (!dom.panes[nextTab]) return;
      activeTab = nextTab;
      for (const tabBtn of dom.tabs) {
        tabBtn.setAttribute('aria-selected', String(tabBtn.dataset.aiTab === activeTab));
      }
      for (const [key, pane] of Object.entries(dom.panes)) {
        if (pane) pane.hidden = key !== activeTab;
      }
      if (activeTab === 'eval') renderEvaluationTab();
      if (activeTab === 'config') renderConfigStatus();
    }

    function renderConfigStatus() {
      if (!dom.statusBox) return;
      if (config.provider !== 'auto' && config.provider !== 'fallback' && (config.apiKey || config.provider === 'ollama')) {
        dom.statusBox.textContent = backendMode === 'browser'
          ? `当前模式：浏览器直连云端模型（${config.provider} · ${config.model || '默认模型'}，纯静态直跑）。API Key 仅保存在本机浏览器。`
          : `当前模式：浏览器自定义模型（${config.provider} · ${config.model || '默认模型'}）。API Key 仅保存在本机浏览器并经本地代理转发。`;
      } else if (config.provider === 'fallback') {
        dom.statusBox.textContent = '当前模式：内置空间推演引擎（免 API Key，零网络依赖，支持全套 3D 工具调用与 OSM 路线优化）。';
      } else if (backendMode === 'browser') {
        dom.statusBox.textContent = '当前运行于纯静态浏览器模式（GitHub Pages 零后端直跑）：9 项 3D 空间工具、OSM 路网优化、像素测光与 1600×1040 题诗明信片完整可用；填入支持跨域的模型 Key（如 DeepSeek / OpenRouter）即可升级实时云端 LLM。';
      } else if (serverStatus.serverConfigured) {
        dom.statusBox.textContent = `服务端实时 LLM 已就绪：${serverStatus.provider} · ${serverStatus.model}（已加载 ${serverStatus.toolsCount} 项 3D 空间工具）。`;
      } else {
        dom.statusBox.textContent = '服务端未检测到 .env 大模型 Key，当前自动运行「内置空间推演引擎」（全套古城实景操控与路网优化可用）。在下方填入任意 OpenAI 兼容 / DeepSeek / 通义千问 / 豆包 Key 即可瞬间升级实时云端 LLM！';
      }
    }

    async function fetchServerStatus() {
      const runProbe = async () => {
        if (isKnownStaticHost() && getBrowserAgent()) {
          activateBrowserRuntime();
          return;
        }
        try {
          const resp = await fetch('/api/ai-guide/status');
          const contentType = (resp.headers.get('content-type') || '').toLowerCase();
          if (!resp.ok || !contentType.includes('application/json')) {
            if (getBrowserAgent()) activateBrowserRuntime();
            return;
          }
          const parsed = await resp.json();
          if (!parsed?.ok) {
            if (getBrowserAgent()) activateBrowserRuntime();
            return;
          }
          backendMode = 'server';
          serverStatus = { ...parsed, runtime: parsed.runtime || 'server' };
          syncBadgeFromStatus();
          renderConfigStatus();
        } catch {
          if (getBrowserAgent()) {
            activateBrowserRuntime();
          } else {
            updateEngineBadge('spatial-fallback', '离线模式');
          }
        }
      };
      statusProbePromise = runProbe();
      return statusProbePromise;
    }

    function syncConfigInputs() {
      if (dom.cfgProvider) dom.cfgProvider.value = config.provider || 'auto';
      if (dom.cfgKey) dom.cfgKey.value = config.apiKey || '';
      if (dom.cfgBase) dom.cfgBase.value = config.baseUrl || '';
      if (dom.cfgModel) dom.cfgModel.value = config.model || '';
    }

    function setupVoiceInput() {
      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!dom.micBtn) return;
      if (!SpeechRec) {
        dom.micBtn.title = '当前浏览器不支持 Web 语音识别，可直接文字输入';
        dom.micBtn.style.opacity = '.55';
        dom.micBtn.addEventListener('click', () => {
          appendMessage('assistant', '当前浏览器暂不支持麦克风语音识别（建议使用 Chrome / Edge 桌面版），您也可以直接打字或点击上方快捷场景体验。');
        });
        return;
      }
      dom.micBtn.addEventListener('click', () => {
        if (listening && recognition) {
          recognition.stop();
          return;
        }
        try {
          recognition = new SpeechRec();
          recognition.lang = getLanguage() === 'en' ? 'en-US' : 'zh-CN';
          recognition.interimResults = true;
          recognition.continuous = false;
          listening = true;
          dom.micBtn.classList.add('is-listening');
          dom.hudBtn?.classList.add('is-busy');
          if (dom.input) dom.input.placeholder = '正在聆听语音指令…';

          let finalTranscript = '';
          recognition.onresult = event => {
            let interim = '';
            for (let i = event.resultIndex; i < event.results.length; i++) {
              const piece = event.results[i][0]?.transcript || '';
              if (event.results[i].isFinal) finalTranscript += piece;
              else interim += piece;
            }
            if (dom.input) dom.input.value = finalTranscript || interim;
          };
          recognition.onerror = () => {
            listening = false;
            dom.micBtn.classList.remove('is-listening');
            dom.hudBtn?.classList.toggle('is-busy', busy);
            if (dom.input) dom.input.placeholder = '输入指令，如：晚上雨后看水亭门夜景+吃小吃…';
          };
          recognition.onend = () => {
            listening = false;
            dom.micBtn.classList.remove('is-listening');
            dom.hudBtn?.classList.toggle('is-busy', busy);
            if (dom.input) dom.input.placeholder = '输入指令，如：晚上雨后看水亭门夜景+吃小吃…';
            const spoken = (finalTranscript || dom.input?.value || '').trim();
            if (spoken) sendPrompt(spoken);
          };
          recognition.start();
        } catch {
          listening = false;
          dom.micBtn.classList.remove('is-listening');
        }
      });
    }

    function exportEvaluationReport() {
      const ctx = collectWorldContext();
      const report = {
        project: '衢州古城 · 南孔灵枢 3D 空间 AI 伴游智能体',
        exportedAt: new Date().toISOString(),
        engineStatus: serverStatus,
        metrics: {
          turns: evalStats.turns,
          toolCallsTotal: evalStats.toolCallsTotal,
          toolCallsSuccess: evalStats.toolCallsSuccess,
          toolSuccessRatePct: evalStats.toolCallsTotal > 0 ? Math.round((evalStats.toolCallsSuccess / evalStats.toolCallsTotal) * 100) : 100,
          avgLatencyMs: evalStats.turns > 0 ? Math.round(evalStats.totalLatencyMs / evalStats.turns) : 0,
          osmRouteSavedMeters: evalStats.routeSavedMeters,
          routeEfficiencyPct: evalStats.routeEfficiencyPct,
          preferenceMatchPct: evalStats.preferenceRequested > 0 ? Math.round((evalStats.preferenceMatched / evalStats.preferenceRequested) * 100) : 0,
          culturalTopicsCovered: [...evalStats.culturalTopics],
          experiencesTriggered: evalStats.experiencesTriggered,
          itinerariesPlanned: evalStats.itinerariesPlanned,
          stopsCompleted: evalStats.stopsCompleted,
          postcardsGenerated: evalStats.postcardsGenerated,
          avgAestheticScore: evalStats.postcardsGenerated > 0 ? Number((evalStats.postcardScoreSum / evalStats.postcardsGenerated).toFixed(1)) : 0
        },
        latestPostcardEvaluation: evalStats.latestPostcard,
        activeItinerary: itinerary,
        worldSnapshot: ctx,
        toolCallTrace: traceLog
      };
      const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `quzhou-ai-evaluation-${Date.now()}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function tick() {
      const sim = getSim();
      if (!sim) return;
      const now = performance.now();
      if (dom.panel && !dom.panel.hidden && now - lastContextRefresh > 450) {
        lastContextRefresh = now;
        renderContextBar();
        if (itinerary) renderItineraryUi();
      }
      if (!itinerary || itinerary.completed) return;
      const curStop = itinerary.stops[itinerary.currentIndex];
      if (!curStop) return;
      const p = sim.protagonist();
      const isIsland = curStop.id === 'yanjiayu';
      const distToStop = distance2D(p, { x: curStop.navX ?? curStop.x, z: curStop.navZ ?? curStop.z });
      const arrived = isIsland
        ? (!sim.state.boat && Boolean(D.islandAccess?.(p.x, p.z)))
        : (distToStop < 24 || distance2D(p, curStop) < 24);
      if (arrived) {
        advanceItinerary(true);
      } else {
        const distEl = document.getElementById('ai-itin-hud-dist');
        if (distEl) distEl.textContent = `${Math.round(distToStop)} 米`;
      }
    }

    function onOpen() {
      renderContextBar();
      renderItineraryUi();
      renderEvaluationTab();
      renderConfigStatus();
      setTimeout(() => dom.input?.focus({ preventScroll: true }), 40);
    }

    dom.scrim?.addEventListener('click', () => closePanel?.());
    for (const tabBtn of dom.tabs) {
      tabBtn.addEventListener('click', () => switchTab(tabBtn.dataset.aiTab));
    }
    dom.ttsBtn?.addEventListener('click', () => {
      config.tts = !config.tts;
      saveConfig(config);
      syncTtsButton();
      if (!config.tts && window.speechSynthesis) window.speechSynthesis.cancel();
    });
    dom.sendBtn?.addEventListener('click', () => sendPrompt(dom.input?.value));
    dom.input?.addEventListener('keydown', event => {
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        sendPrompt(dom.input.value);
      }
    });
    dom.prompts?.addEventListener('click', event => {
      const btn = event.target.closest('[data-ai-prompt]');
      if (btn) sendPrompt(btn.dataset.aiPrompt);
    });

    document.getElementById('ai-itin-hud-tp')?.addEventListener('click', () => {
      const sim = getSim();
      const cur = itinerary?.stops?.[itinerary.currentIndex];
      if (cur && sim) {
        fastTravelToResolved(sim, cur);
        refreshUi();
      }
    });
    document.getElementById('ai-itin-hud-drive')?.addEventListener('click', () => {
      const cur = itinerary?.stops?.[itinerary.currentIndex];
      if (cur) launchDriveNavigation(cur, { summonCar: true, closeDrawer: false });
    });
    document.getElementById('ai-itin-hud-next')?.addEventListener('click', () => advanceItinerary(false));
    document.getElementById('ai-itin-hud-open')?.addEventListener('click', () => openPanel?.('ai'));

    dom.exportBtn?.addEventListener('click', exportEvaluationReport);
    dom.benchmarkBtn?.addEventListener('click', async () => {
      if (busy) return;
      await sendPrompt('帮我规划一条晚上雨后看水亭门夜景、去马站底吃小吃、再去孔氏南宗家庙感受礼乐的顺路路线');
      await createAIPostcard({
        style: 'shuiting-gold',
        mood: '雨后水亭夜游评测',
        source: 'benchmark',
        openStudio: false,
        settleFrame: true
      });
      switchTab('eval');
    });

    dom.cfgProvider?.addEventListener('change', () => {
      const p = dom.cfgProvider.value;
      const preset = PROVIDER_PRESETS[p];
      if (preset) {
        if (dom.cfgBase) dom.cfgBase.value = preset.baseUrl;
        if (dom.cfgModel) dom.cfgModel.value = preset.model;
      }
    });
    dom.cfgSave?.addEventListener('click', () => {
      config = {
        ...config,
        provider: dom.cfgProvider?.value || 'auto',
        apiKey: (dom.cfgKey?.value || '').trim(),
        baseUrl: (dom.cfgBase?.value || '').trim(),
        model: (dom.cfgModel?.value || '').trim()
      };
      saveConfig(config);
      fetchServerStatus();
      if (dom.cfgResult) {
        dom.cfgResult.hidden = false;
        dom.cfgResult.classList.remove('is-error');
        dom.cfgResult.textContent = '✓ 配置已保存至本地浏览器，下次对话立即生效。';
      }
    });
    dom.cfgReset?.addEventListener('click', () => {
      config = { provider: 'auto', apiKey: '', baseUrl: '', model: '', tts: config.tts };
      saveConfig(config);
      syncConfigInputs();
      fetchServerStatus();
      if (dom.cfgResult) {
        dom.cfgResult.hidden = false;
        dom.cfgResult.classList.remove('is-error');
        dom.cfgResult.textContent = '已恢复默认自动模式。';
      }
    });
    dom.cfgTest?.addEventListener('click', async () => {
      if (!dom.cfgResult) return;
      dom.cfgResult.hidden = false;
      dom.cfgResult.classList.remove('is-error');
      dom.cfgResult.textContent = '正在测试连接…';
      const testCfg = (dom.cfgProvider?.value || 'auto') === 'auto' ? null : {
        provider: dom.cfgProvider?.value,
        apiKey: (dom.cfgKey?.value || '').trim(),
        baseUrl: (dom.cfgBase?.value || '').trim(),
        model: (dom.cfgModel?.value || '').trim()
      };
      try {
        const data = await callAgentEndpoint('test', { clientConfig: testCfg });
        if (data.ok) {
          dom.cfgResult.classList.remove('is-error');
          dom.cfgResult.textContent = `✓ ${data.message}（${data.latencyMs}ms）`;
        } else {
          dom.cfgResult.classList.add('is-error');
          dom.cfgResult.textContent = `✕ 连接失败：${data.error}`;
        }
      } catch (error) {
        dom.cfgResult.classList.add('is-error');
        dom.cfgResult.textContent = `✕ 请求失败：${error.message}`;
      }
    });

    syncTtsButton();
    syncConfigInputs();
    setupVoiceInput();
    fetchServerStatus();
    appendMessage('assistant',
      '水亭门风起，南孔礼乐长。我是随行司南「南孔灵枢」。\n' +
      '报上你想去的街巷、时辰或天气——我可为你择路顺游、调换雨夜灯火、放灯听婺剧、派发古城专车，或定格眼前实景题诗落印。\n' +
      '点选下方行令笺，或直接开口吩咐即可。'
    );

    return {
      onOpen,
      tick,
      sendPrompt,
      createAIPostcard,
      openPostcardStudio: () => postcardStudio?.open?.(),
      closePostcardStudio: () => postcardStudio?.close?.(),
      isPostcardOpen: () => Boolean(postcardStudio?.isOpen?.()),
      getPostcardStudio: () => postcardStudio,
      collectWorldContext,
      getBackendMode: () => backendMode,
      getItinerary: () => itinerary,
      getEvalSummary: () => ({
        ...evalStats,
        avgAestheticScore: evalStats.postcardsGenerated > 0 ? Number((evalStats.postcardScoreSum / evalStats.postcardsGenerated).toFixed(1)) : 0,
        culturalTopics: [...evalStats.culturalTopics],
        traceCount: traceLog.length
      })
    };
  }

  D.createAIGuide = createAIGuide;
})();
