(function (globalScope, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else if (globalScope) {
    globalScope.QuzhouAIAgent = api;
    globalScope.DriveGame = globalScope.DriveGame || {};
    globalScope.DriveGame.aiAgentEngine = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function () {
  'use strict';

  const IS_NODE = typeof process === 'object' && Boolean(process.versions && process.versions.node) && typeof require === 'function';
  const fs = IS_NODE ? require('fs') : null;
  const path = IS_NODE ? require('path') : null;
  const ROOT = (IS_NODE && typeof __dirname === 'string') ? __dirname : '';
  const ENV = (IS_NODE && process.env) ? process.env : {};
  let envLoaded = !IS_NODE;

  function loadDotEnv() {
    if (envLoaded || !IS_NODE || !fs || !path || !ROOT) return;
    envLoaded = true;
    for (const filename of ['.env', '.env.local']) {
      const filePath = path.join(ROOT, filename);
      if (!fs.existsSync(filePath)) continue;
      try {
        const raw = fs.readFileSync(filePath, 'utf8');
        for (const line of raw.split(/\r?\n/)) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith('#')) continue;
          const eq = trimmed.indexOf('=');
          if (eq <= 0) continue;
          const key = trimmed.slice(0, eq).trim();
          let val = trimmed.slice(eq + 1).trim();
          if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
            val = val.slice(1, -1);
          }
          if (key && !ENV[key]) ENV[key] = val;
        }
      } catch {
        // Ignore unreadable env file.
      }
    }
  }

  function createTimeoutSignal(ms) {
    if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
      return { signal: AbortSignal.timeout(ms), cleanup: () => {} };
    }
    if (typeof AbortController !== 'undefined') {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(new Error('Request timed out')), ms);
      return { signal: controller.signal, cleanup: () => clearTimeout(timer) };
    }
    return { signal: undefined, cleanup: () => {} };
  }

  function formatFetchError(error) {
    const msg = error?.message || String(error || '网络请求失败');
    if (!IS_NODE && (error instanceof TypeError || /failed to fetch|load failed|networkerror/i.test(msg))) {
      return `${msg}（纯静态页由浏览器直连该接口，可能被跨域策略拦截；可改用 DeepSeek / OpenRouter 或免 Key 内置空间引擎）`;
    }
    return msg;
  }

const QUZHOU_LANDMARKS = [
  {
    id: 'shuitingmen', name: '水亭门城楼', en: 'Shuitingmen Gate', badge: '明代城楼',
    x: -180, z: -80, navX: -152.4, navZ: -75.4,
    bestTime: 'night', bestWeather: 'after-rain',
    tags: ['夜景', '古城墙', '历史', '水亭门', '城楼', '灯火', '拍照', '戏曲'],
    desc: '衢州古城“大西门”，重檐歇山城楼与明代青砖城墙临衢江而立，三街七巷历史街区起点。',
    story: '水亭门又称朝京门，始建于东汉，现存明代城墙与重檐歇山城楼临衢江而立。入夜华灯初上、江面映红灯笼，是感受三街七巷古韵与婺剧清唱的最佳去处。'
  },
  {
    id: 'tianwang', name: '天王塔院', en: 'Tianwang Pagoda', badge: '七层古塔',
    x: -90, z: -104, navX: -75.2, navZ: -95.9,
    bestTime: 'dusk', bestWeather: 'clear',
    tags: ['古塔', '历史', '水亭门', '人文', '建筑'],
    desc: '始建于梁代的七层六角楼阁式砖塔，耸立于天王巷与县西街之间的水亭门天际线。',
    story: '天王塔始建于南朝梁代，七层六角楼阁式砖塔静立天王巷，历来是水亭门片区的古建天际线坐标，黄昏晚霞映塔檐风铎尤为清幽。'
  },
  {
    id: 'kongmiao', name: '孔氏南宗家庙', en: 'Nanzong Confucius Temple', badge: '南孔圣地',
    x: 161.4, z: -22.3, navX: 157.6, navZ: 1.7,
    bestTime: 'morning', bestWeather: 'clear',
    tags: ['南孔', '儒学', '文化', '历史', '孔庙', '礼乐', '祈福', '拍照'],
    desc: '全国仅存两座孔氏家庙之一，坐落新桥街与后花园路间，朱红宫墙、棂星门与大成殿古柏森森。',
    story: '建炎南渡后孔氏大宗南迁赐居衢州，成就“南孔圣地、衢州有礼”八百年文脉。全国仅存曲阜与衢州两座孔氏家庙，可在棂星门行礼瞻仰，并在红墙古柏畔聆听西安高腔。'
  },
  {
    id: 'fushan', name: '府山公园 · 钟灵塔', en: 'Fushan Park & Pagoda', badge: '古城绿心',
    x: 184, z: 76, navX: 245.1, navZ: 78,
    bestTime: 'afternoon', bestWeather: 'mist',
    tags: ['公园', '自然', '饮茶', '古塔', '休闲', '拍照'],
    desc: '衢州古城东南山地公园，紧邻府东街与新桥街，古木苍翠、钟灵塔倒映池中。',
    story: '府山因古郡治署所在而得名，山林苍翠、钟灵塔倒映池中，适合晨雾或午后漫步，在松影长椅歇脚品一盏清泉春茗。'
  },
  {
    id: 'belltower', name: '衢州钟楼', en: 'Quzhou Bell Tower', badge: '报时古楼',
    x: 33, z: -104, navX: 52.2, navZ: -81.4,
    bestTime: 'dusk', bestWeather: 'clear',
    tags: ['钟楼', '历史', '中轴', '人文', '鸣钟', '戏曲'],
    desc: '坐落钟楼底与北门街古轴交汇处，青砖城台托起双层朱柱铜钟阁，自古晨钟报时。',
    story: '衢州钟楼屹立北门街与钟楼底十字古轴，自古晨钟暮鼓报时全城。登楼鸣响古铜钟，悠扬钟声会引得街巷行人驻足倾听。'
  },
  {
    id: 'mazhandi', name: '马站底美食街', en: 'Mazhandi Food Street', badge: '三头一掌',
    x: 73.3, z: 123.4, navX: 99.9, navZ: 123.6,
    bestTime: 'night', bestWeather: 'clear',
    tags: ['美食', '小吃', '烟火', '鸭头', '三头一掌', '烤饼', '水晶糕', '夜市', '茶'],
    desc: '位于上街与东武街片区的烟火美食老街，汇聚衢州鸭头、炭炉烤饼与水晶糕。',
    story: '马站底是衢州人公认的深夜美食地标，“三头一掌”（兔头、鸭头、鱼头、鸭掌）配炭炉梅干菜烤饼、冰凉水晶糕和一碗衢州粉干，一口鲜辣直击灵魂。'
  },
  {
    id: 'dananmen', name: '大南门 · 礼贤门', en: 'Dananmen Gate', badge: '古城南门',
    x: -94, z: 140, navX: -94.3, navZ: 164,
    bestTime: 'dusk', bestWeather: 'clear',
    tags: ['南门', '城楼', '南湖', '散步', '历史'],
    desc: '俯瞰南湖与南湖二桥的礼贤门城楼，连通坊门街、南湖中路与劳动路。',
    story: '大南门又称礼贤门，取“礼贤下士”之意，南望南湖碧波与老城桥影，傍晚街角老广播还会飘出越剧唱段。'
  },
  {
    id: 'yanjiayu', name: '严家淤岛', en: 'Yanjiayu Island', badge: '信安湖心',
    x: 631, z: 139, navX: 354, navZ: 208,
    bestTime: 'dusk', bestWeather: 'clear',
    tags: ['信安湖', '游艇', '灯塔', '江岛', '湖景', '拍照'],
    desc: '信安湖江心绿洲，可从东岸游船码头乘艇登岛观湖心灯塔。',
    story: '严家淤岛静卧信安湖心，从东岸码头乘游艇破浪登岛，可在湖风里远望灯塔与衢州古城剪影，也是水上计时赛的核心航道。'
  }
];

const STREET_SPOTS = [
  { id: 'duck_stall', name: '衢州三头一掌摊位', landmarkId: 'fushan', x: 324.8, z: 107.04, kind: 'food', desc: '现卤鸭头鸭掌，品尝获得热辣加速增益。' },
  { id: 'cake_stall', name: '炭炉烤饼水晶糕摊位', landmarkId: 'fushan', x: 324.8, z: 122.0, kind: 'food', desc: '梅干菜烤饼配水晶糕，回满氮气并提升漂移积分。' },
  { id: 'mazhandi_feast', name: '马站底老街食坊', landmarkId: 'mazhandi', x: 73.3, z: 138.0, kind: 'food', desc: '搁袋饼、鸭头配衢州粉干，地道老街烟火。' },
  { id: 'kongmiao_bow', name: '孔氏南宗家庙 · 棂星门', landmarkId: 'kongmiao', x: 161.4, z: -6.2, kind: 'culture', desc: '棂星门行礼瞻仰，领略南孔礼乐清韵。' },
  { id: 'belltower_ring', name: '衢州钟楼 · 古铜钟', landmarkId: 'belltower', x: 33.0, z: -92.4, kind: 'bell', desc: '登楼鸣响古铜钟，声传北门古轴。' },
  { id: 'xinan_lantern', name: '信安湖 · 祈福放灯', landmarkId: 'fushan', x: 330.6, z: 148.5, kind: 'lantern', desc: '信安湖东岸放飞祈福孔明灯，伴行晚风星河。' }
];

const REST_SPOTS = [
  { id: 'rest_shuitingmen', name: '水亭门临江石凳', vignette: 'opera', vignetteName: '水亭门 · 婺剧清唱', x: -160.0, z: -92.0 },
  { id: 'rest_kongmiao', name: '南孔家庙古柏石凳', vignette: 'opera', vignetteName: '南孔红墙 · 西安高腔', x: 150.0, z: -6.0 },
  { id: 'rest_belltower', name: '衢州钟楼听钟长椅', vignette: 'opera', vignetteName: '钟楼巷口 · 票友清板', x: 46.0, z: -90.0 },
  { id: 'rest_mazhandi', name: '马站底茶肆歇脚椅', vignette: 'tea', vignetteName: '开化龙顶 · 奉茶', x: 90.0, z: 130.0 },
  { id: 'rest_xinan_lake', name: '信安湖亲水木椅', vignette: 'tea', vignetteName: '信安湖 · 临湖清茗', x: 325.8, z: 132.4 },
  { id: 'rest_fushan', name: '府山公园松影长椅', vignette: 'tea', vignetteName: '府山松影 · 汲泉烹茶', x: 169.0, z: 91.0 }
];

const PHOTO_SPOTS = [
  { id: 'photo_shuiting', landmarkId: 'shuitingmen', name: '水亭门城楼 · 临江古韵' },
  { id: 'photo_kongmiao', landmarkId: 'kongmiao', name: '南孔家庙 · 朱墙古柏' },
  { id: 'photo_belltower', landmarkId: 'belltower', name: '衢州钟楼 · 古轴晨钟' },
  { id: 'photo_fushan', landmarkId: 'fushan', name: '府山钟灵塔 · 松影流云' },
  { id: 'photo_yanjiayu', landmarkId: 'yanjiayu', name: '严家淤灯塔 · 信安湖光' }
];

const SOUND_TAPES = [
  { id: 'shuiting_drum', name: '水亭门城楼夜鼓' },
  { id: 'xinan_breeze', name: '信安湖晚风' },
  { id: 'kongmiao_chant', name: '南孔家庙晨诵' },
  { id: 'fushan_chime', name: '府山钟灵塔风铃' },
  { id: 'lixian_radio', name: '礼贤街南门老广播' },
  { id: 'shuiting_rain', name: '水亭街青石板雨声' },
  { id: 'tianwang_bell', name: '天王塔院檐铃' },
  { id: 'beimen_clock', name: '北门街钟楼报时' },
  { id: 'dananmen_watch', name: '大南门城墙夜巡' },
  { id: 'mazhandi_oven', name: '马站底烤饼炭炉' }
];

const STREET_EVENTS = [
  { id: 'ev_duck_express', name: '马站底热卤急件' },
  { id: 'ev_oven_delivery', name: '炭炉烤饼加急单' },
  { id: 'ev_rain_lift', name: '雨夜顺风车' },
  { id: 'ev_lake_lift', name: '信安湖顺风车' },
  { id: 'ev_photo_shuiting', name: '旅拍摄影委托 · 水亭门' },
  { id: 'ev_photo_kongmiao', name: '旅拍摄影委托 · 南孔家庙' }
];

const AI_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'set_environment',
      description: '修改3D衢州古城的实时时段与天气（晨曦/白昼/黄昏/夜色，晴朗/晨雾/雨后/阵雨）。当用户想看夜景、雨后反光、晨雾或切换光线时必须调用。',
      parameters: {
        type: 'object',
        properties: {
          period: {
            type: 'string',
            enum: ['dawn', 'morning', 'noon', 'afternoon', 'dusk', 'night'],
            description: '时段预设：dawn(06:40晨曦), morning(09:30清晨), noon(12:30正午), afternoon(15:30午后), dusk(17:45黄昏), night(21:20古城夜色)'
          },
          hour: {
            type: 'number',
            description: '可选，精确小时 0-23.9，若提供则优先于 period'
          },
          weather: {
            type: 'string',
            enum: ['clear', 'mist', 'after-rain', 'rain'],
            description: '天气：clear(晴朗), mist(晨雾), after-rain(雨后湿路面反光), rain(阵雨)'
          }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'plan_itinerary',
      description: '为用户生成并激活一条多站点顺路伴游行程（2-5站），自动在真实OSM路网上进行顺路优化并开启3D导航。用户要求规划路线、夜游攻略、美食文化环线时必须调用。',
      parameters: {
        type: 'object',
        required: ['title', 'stops'],
        properties: {
          title: { type: 'string', description: '富有诗意的行程标题，例如“水亭夜色·烟火南孔环线”' },
          theme: { type: 'string', description: '主题分类，例如 夜游文化 / 烟火美食 / 南孔儒学 / 全景打卡' },
          preferences: {
            type: 'array',
            items: { type: 'string' },
            description: '满足的用户偏好标签，例如 ["夜景", "小吃", "南孔文化", "放灯"]'
          },
          optimize_order: { type: 'boolean', description: '是否基于OSM路网距离自动优化站点顺路顺序，默认 true' },
          set_time: { type: 'string', enum: ['dawn', 'morning', 'noon', 'afternoon', 'dusk', 'night'] },
          set_weather: { type: 'string', enum: ['clear', 'mist', 'after-rain', 'rain'] },
          stops: {
            type: 'array',
            minItems: 2,
            maxItems: 5,
            items: {
              type: 'object',
              required: ['target_type', 'target_id'],
              properties: {
                target_type: { type: 'string', enum: ['landmark', 'street_spot', 'rest_spot', 'photo_spot', 'tape', 'workshop'] },
                target_id: { type: 'string', description: '必须是系统提供的合法ID' },
                note: { type: 'string', description: '该站亮点一句话提示' }
              }
            }
          }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'navigate_to',
      description: '在3D地图与街景中开启前往单个地标、小吃摊位、憩息点、拍照位、声景磁带或改装工坊的导航路线。',
      parameters: {
        type: 'object',
        required: ['target_type', 'target_id'],
        properties: {
          target_type: { type: 'string', enum: ['landmark', 'street_spot', 'rest_spot', 'photo_spot', 'tape', 'workshop'] },
          target_id: { type: 'string', description: '目标ID（workshop时可填workshop）' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'fast_travel',
      description: '将玩家直接瞬移传送至指定衢州地标或憩息长椅，适合“直接带我去XX”或快速展示场景。',
      parameters: {
        type: 'object',
        required: ['target_type', 'target_id'],
        properties: {
          target_type: { type: 'string', enum: ['landmark', 'rest_spot'] },
          target_id: { type: 'string' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'dispatch_custom_taxi',
      description: '切换/启动出租车营运并派发一单连接两个指定古城地标的定制VIP文旅专车订单。',
      parameters: {
        type: 'object',
        required: ['pickup_landmark_id', 'dropoff_landmark_id'],
        properties: {
          pickup_landmark_id: {
            type: 'string',
            enum: ['shuitingmen', 'tianwang', 'kongmiao', 'fushan', 'belltower', 'mazhandi', 'dananmen']
          },
          dropoff_landmark_id: {
            type: 'string',
            enum: ['shuitingmen', 'tianwang', 'kongmiao', 'fushan', 'belltower', 'mazhandi', 'dananmen']
          },
          story_note: { type: 'string', description: '乘客故事或调度播报文案（简短生动）' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'trigger_experience',
      description: '触发衢州特色沉浸交互体验：放飞祈福孔明灯、奉茶微镜头、听戏微镜头（婺剧/西安高腔）、一键召车、打开明信片拍照模式、触发街头奇遇、发起环城/水上计时赛或切换探索/出租模式。',
      parameters: {
        type: 'object',
        required: ['experience_type'],
        properties: {
          experience_type: {
            type: 'string',
            enum: [
              'release_lantern', 'rest_tea', 'rest_opera', 'summon_vehicle',
              'open_photo_mode', 'spawn_street_event', 'start_ring_race',
              'start_lake_race', 'switch_mode'
            ]
          },
          spot_id: { type: 'string', description: '用于 rest_tea / rest_opera 时指定憩息点ID，如 rest_shuitingmen / rest_mazhandi / rest_kongmiao' },
          event_id: { type: 'string', description: '用于 spawn_street_event 时可选指定奇遇ID' },
          mode: { type: 'string', enum: ['roam', 'taxi'], description: '用于 switch_mode' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'play_soundscape',
      description: '播放十卷衢州古城声景磁带之一，增强听觉沉浸感。',
      parameters: {
        type: 'object',
        required: ['tape_id'],
        properties: {
          tape_id: {
            type: 'string',
            enum: SOUND_TAPES.map(t => t.id)
          }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'narrate_culture',
      description: '在游戏底部导览电台栏播报一段精炼的衢州南孔文化典故或空间讲解词。',
      parameters: {
        type: 'object',
        required: ['topic', 'headline', 'summary'],
        properties: {
          topic: { type: 'string', description: '文化主题标签，例如 南孔礼乐 / 三头一掌 / 水亭门城楼' },
          headline: { type: 'string', description: '播报头衔，例如 南孔灵枢 · 文化导览' },
          summary: { type: 'string', description: '40-90字精炼生动的导览解说词' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'create_ai_postcard',
      description: '截取当前实时3D衢州古城画面，调用多模态AI识景题诗、篆刻印章并渲染1600x1040高清文创明信片，同时输出构图/光影/意境美学评估分。用户要求生成明信片、题诗留念、AI文创卡片时必须调用。',
      parameters: {
        type: 'object',
        properties: {
          style: {
            type: 'string',
            enum: ['song-xuan', 'shuiting-gold', 'celadon-film'],
            description: '明信片版式：song-xuan(宋韵宣纸), shuiting-gold(水亭夜金，适合夜景/放灯), celadon-film(青瓷胶片，适合日景/湖光)'
          },
          mood: { type: 'string', description: '可选，用户希望融入题诗的心境或主题词，如 烟雨夜游 / 南孔风雅 / 岁岁长安' }
        }
      }
    }
  }
];

function resolveProvider(clientConfig) {
  loadDotEnv();
  const cfg = clientConfig && typeof clientConfig === 'object' ? clientConfig : {};
  const clientProvider = String(cfg.provider || '').trim().toLowerCase();
  const clientKey = String(cfg.apiKey || '').trim();
  const clientBase = String(cfg.baseUrl || '').trim();
  const clientModel = String(cfg.model || '').trim();

  if (clientProvider === 'fallback') {
    return { mode: 'fallback', provider: 'spatial-local', model: 'Quzhou-Spatial-Agent-v1', source: 'client-selected' };
  }

  if (clientKey || (clientProvider === 'ollama' && clientBase)) {
    if (clientProvider === 'anthropic') {
      return {
        mode: 'anthropic',
        provider: 'anthropic',
        apiKey: clientKey,
        baseUrl: (clientBase || 'https://api.anthropic.com').replace(/\/+$/, ''),
        model: clientModel || 'claude-sonnet-4-20250514',
        source: 'client'
      };
    }
    const presetDefaults = {
      deepseek: { baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
      dashscope: { baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus' },
      ark: { baseUrl: 'https://ark.cn-beijing.volces.com/api/v3', model: 'doubao-1-5-pro-32k-250115' },
      minimax: { baseUrl: 'https://api.minimax.chat/v1', model: 'MiniMax-M1' },
      openrouter: { baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini' },
      ollama: { baseUrl: 'http://127.0.0.1:11434/v1', model: 'qwen2.5:7b' },
      openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' }
    };
    const def = presetDefaults[clientProvider] || presetDefaults.openai;
    return {
      mode: 'openai',
      provider: clientProvider || 'custom-openai',
      apiKey: clientKey || 'ollama',
      baseUrl: (clientBase || def.baseUrl).replace(/\/+$/, ''),
      model: clientModel || def.model,
      source: 'client'
    };
  }

  if (ENV.AI_API_KEY) {
    const p = (ENV.AI_PROVIDER || 'openai').toLowerCase();
    return {
      mode: p === 'anthropic' ? 'anthropic' : 'openai',
      provider: p,
      apiKey: ENV.AI_API_KEY,
      baseUrl: (ENV.AI_BASE_URL || (p === 'anthropic' ? 'https://api.anthropic.com' : 'https://api.openai.com/v1')).replace(/\/+$/, ''),
      model: ENV.AI_MODEL || (p === 'anthropic' ? 'claude-sonnet-4-20250514' : 'gpt-4o-mini'),
      source: 'env'
    };
  }
  if (ENV.DEEPSEEK_API_KEY) {
    return {
      mode: 'openai', provider: 'deepseek', apiKey: ENV.DEEPSEEK_API_KEY,
      baseUrl: (ENV.DEEPSEEK_BASE_URL || 'https://api.deepseek.com/v1').replace(/\/+$/, ''),
      model: ENV.DEEPSEEK_MODEL || 'deepseek-chat', source: 'env'
    };
  }
  if (ENV.DASHSCOPE_API_KEY) {
    return {
      mode: 'openai', provider: 'dashscope', apiKey: ENV.DASHSCOPE_API_KEY,
      baseUrl: (ENV.DASHSCOPE_BASE_URL || 'https://dashscope.aliyuncs.com/compatible-mode/v1').replace(/\/+$/, ''),
      model: ENV.DASHSCOPE_MODEL || 'qwen-plus', source: 'env'
    };
  }
  if (ENV.ARK_API_KEY) {
    return {
      mode: 'openai', provider: 'ark', apiKey: ENV.ARK_API_KEY,
      baseUrl: (ENV.ARK_BASE_URL || 'https://ark.cn-beijing.volces.com/api/v3').replace(/\/+$/, ''),
      model: ENV.ARK_MODEL || 'doubao-1-5-pro-32k-250115', source: 'env'
    };
  }
  if (ENV.OPENAI_API_KEY) {
    return {
      mode: 'openai', provider: 'openai', apiKey: ENV.OPENAI_API_KEY,
      baseUrl: (ENV.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, ''),
      model: ENV.OPENAI_MODEL || 'gpt-4o-mini', source: 'env'
    };
  }
  if (ENV.MINIMAX_API_KEY) {
    return {
      mode: 'openai', provider: 'minimax', apiKey: ENV.MINIMAX_API_KEY,
      baseUrl: (ENV.MINIMAX_BASE_URL || 'https://api.minimax.chat/v1').replace(/\/+$/, ''),
      model: ENV.MINIMAX_MODEL || 'MiniMax-M1', source: 'env'
    };
  }
  if (ENV.OPENROUTER_API_KEY) {
    return {
      mode: 'openai', provider: 'openrouter', apiKey: ENV.OPENROUTER_API_KEY,
      baseUrl: (ENV.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1').replace(/\/+$/, ''),
      model: ENV.OPENROUTER_MODEL || 'openai/gpt-4o-mini', source: 'env'
    };
  }
  if (ENV.ANTHROPIC_API_KEY) {
    return {
      mode: 'anthropic', provider: 'anthropic', apiKey: ENV.ANTHROPIC_API_KEY,
      baseUrl: (ENV.ANTHROPIC_BASE_URL || 'https://api.anthropic.com').replace(/\/+$/, ''),
      model: ENV.ANTHROPIC_MODEL || 'claude-sonnet-4-20250514', source: 'env'
    };
  }

  return { mode: 'fallback', provider: 'spatial-local', model: 'Quzhou-Spatial-Agent-v1', source: 'default' };
}

function getStatusSummary() {
  const resolved = resolveProvider(null);
  return {
    ok: true,
    runtime: IS_NODE ? 'server' : 'browser-static',
    serverConfigured: resolved.mode !== 'fallback',
    provider: resolved.provider,
    model: resolved.model,
    toolsCount: AI_TOOLS.length,
    landmarksCount: QUZHOU_LANDMARKS.length
  };
}

function buildSystemPrompt(worldContext, language) {
  const isEn = language === 'en';
  const landmarkBrief = QUZHOU_LANDMARKS.map(l =>
    `- ${l.id}: ${l.name} (${l.badge}, 坐标 ${l.x},${l.z}) — ${l.desc}`
  ).join('\n');
  const streetBrief = STREET_SPOTS.map(s => `- ${s.id}: ${s.name} — ${s.desc}`).join('\n');
  const restBrief = REST_SPOTS.map(r => `- ${r.id}: ${r.name} (${r.vignette === 'tea' ? '奉茶' : '听戏'}: ${r.vignetteName})`).join('\n');
  const tapeBrief = SOUND_TAPES.map(t => `${t.id}(${t.name})`).join('、');
  const eventBrief = STREET_EVENTS.map(e => `${e.id}(${e.name})`).join('、');
  const ctxJson = JSON.stringify(worldContext || {}, null, 2);

  return [
    isEn
      ? 'You are "Nankong LingShu" (南孔灵枢), a spatial AI companion and world-actuating tourism agent inside a real-time 3D digital twin of Quzhou Ancient City (Zhejiang, China). Reply concisely in English.'
      : '你是「南孔灵枢」，运行在衢州古城 3D 数字孪生开放世界中的空间 AI 伴游与调度智能体。你不仅懂南孔圣地、水亭门、三头一掌等衢州历史文旅，还能通过工具实时操控 3D 世界（切换昼夜天气、在真实 OSM 路网上规划顺路多站行程、开启导航/传送、派发定制出租车专车、放飞孔明灯、开启奉茶与婺剧/西安高腔听戏、播放声景磁带）。',
    '',
    '【严格规则】',
    '1. 只要用户提出操控世界、改天气/时间、规划路线、导航、传送、派单、放灯、喝茶听戏、拍照、赛艇/计时赛、播放声景等需求，必须立即调用对应工具（可同时调用多个工具），不要只在文字里口头答应！',
    '2. 所有坐标、街区、距离、已访/未访进度必须严格以【当前实时空间状态】为准，绝不编造不存在的景点 ID。',
    '3. 回复精炼自然（80~160字为宜），既有真实空间感又有衢州“南孔圣地·衢州有礼”的文化温度，并在调用工具的同时输出清晰简洁的中文回复（不要返回空文本）。',
    '4. 只要你在回答中向用户推荐了景点、美食街、打卡点，或用户询问“去哪里好玩 / 哪有好吃的 / 介绍某景点 / 周边推荐”，必须同时调用 navigate_to（单个首选目的地）或 plan_itinerary（2~4站顺路行程），让玩家可以直接从当前位置驾车导航前往你提到的目的地。',
    '5. 规划驾车目的地或行程首站时，请参考【当前实时空间状态】中 nearby 的距离：除非用户明确点名当前脚下的地点，否则避免把距离不足 35 米、玩家已经身处其中的地点作为唯一或首站驾驶目的地。',
    '',
    '【衢州古城八景 ID 目录】',
    landmarkBrief,
    '',
    '【街头美食与文化互动点 ID】',
    streetBrief,
    '',
    '【观景憩息与奉茶/听戏微镜头点 ID】',
    restBrief,
    '',
    '【声景磁带 ID】' + tapeBrief,
    '【街头奇遇 ID】' + eventBrief,
    '【明信片拍照点 ID】photo_shuiting, photo_kongmiao, photo_belltower, photo_fushan, photo_yanjiayu',
    '',
    '【当前实时空间状态】',
    ctxJson
  ].join('\n');
}

function sanitizeToolCalls(rawCalls) {
  if (!Array.isArray(rawCalls)) return [];
  const validNames = new Set(AI_TOOLS.map(t => t.function.name));
  const out = [];
  for (const call of rawCalls) {
    const name = call?.name || call?.function?.name;
    if (!name || !validNames.has(name)) continue;
    let args = call?.arguments ?? call?.input ?? call?.function?.arguments ?? {};
    if (typeof args === 'string') {
      try { args = JSON.parse(args); } catch { args = {}; }
    }
    if (!args || typeof args !== 'object') args = {};
    out.push({ id: call?.id || `tc_${out.length + 1}`, name, arguments: args });
  }
  return out;
}

async function callOpenAICompatible(provider, systemPrompt, messages) {
  const url = provider.baseUrl.endsWith('/chat/completions')
    ? provider.baseUrl
    : `${provider.baseUrl}/chat/completions`;
  const body = {
    model: provider.model,
    temperature: 0.45,
    max_tokens: 1000,
    messages: [
      { role: 'system', content: systemPrompt },
      ...messages
    ],
    tools: AI_TOOLS,
    tool_choice: 'auto'
  };
  const headers = { 'Content-Type': 'application/json' };
  if (provider.apiKey) headers.Authorization = `Bearer ${provider.apiKey}`;
  if (provider.provider === 'openrouter') {
    headers['HTTP-Referer'] = (!IS_NODE && typeof location !== 'undefined' && location.origin && location.origin !== 'null')
      ? location.origin
      : 'https://quzhou-ancient-city.local';
    headers['X-Title'] = 'Quzhou Spatial AI Companion';
  }
  const timeout = createTimeoutSignal(22000);
  let resp;
  try {
    resp = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: timeout.signal
    });
  } catch (error) {
    throw new Error(formatFetchError(error));
  } finally {
    timeout.cleanup();
  }
  const text = await resp.text();
  let data;
  try { data = JSON.parse(text); } catch { data = null; }
  if (!resp.ok) {
    const errMsg = data?.error?.message || data?.message || text.slice(0, 180) || `HTTP ${resp.status}`;
    throw new Error(`LLM API (${resp.status}): ${errMsg}`);
  }
  const choice = data?.choices?.[0]?.message || {};
  const reply = typeof choice.content === 'string' ? choice.content.trim() : '';
  const toolCalls = sanitizeToolCalls(choice.tool_calls || []);
  return { reply, toolCalls, usage: data?.usage || null };
}

async function callAnthropic(provider, systemPrompt, messages) {
  const url = provider.baseUrl.endsWith('/v1/messages')
    ? provider.baseUrl
    : `${provider.baseUrl}/v1/messages`;
  const anthropicTools = AI_TOOLS.map(t => ({
    name: t.function.name,
    description: t.function.description,
    input_schema: t.function.parameters
  }));
  const body = {
    model: provider.model,
    max_tokens: 800,
    system: systemPrompt,
    tools: anthropicTools,
    messages: messages.map(m => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: String(m.content || '')
    }))
  };
  const anthropicHeaders = {
    'Content-Type': 'application/json',
    'x-api-key': provider.apiKey,
    'anthropic-version': '2023-06-01'
  };
  if (!IS_NODE) anthropicHeaders['anthropic-dangerous-direct-browser-access'] = 'true';
  const timeout = createTimeoutSignal(22000);
  let resp;
  try {
    resp = await fetch(url, {
      method: 'POST',
      headers: anthropicHeaders,
      body: JSON.stringify(body),
      signal: timeout.signal
    });
  } catch (error) {
    throw new Error(formatFetchError(error));
  } finally {
    timeout.cleanup();
  }
  const text = await resp.text();
  let data;
  try { data = JSON.parse(text); } catch { data = null; }
  if (!resp.ok) {
    const errMsg = data?.error?.message || data?.message || text.slice(0, 180) || `HTTP ${resp.status}`;
    throw new Error(`Anthropic API (${resp.status}): ${errMsg}`);
  }
  const blocks = Array.isArray(data?.content) ? data.content : [];
  const reply = blocks.filter(b => b.type === 'text').map(b => b.text).join('\n').trim();
  const toolCalls = sanitizeToolCalls(blocks.filter(b => b.type === 'tool_use'));
  return { reply, toolCalls, usage: data?.usage || null };
}

// --- Deterministic Spatial Fallback Agent (ensures zero-downtime live demo) ---

function detectLandmarks(text) {
  const aliasMap = [
    ['shuitingmen', /水亭门|大西门|城楼|朝京门|水亭街|shuiting/i],
    ['tianwang', /天王塔|天王巷|七层|古塔|tianwang/i],
    ['kongmiao', /孔庙|南孔|家庙|棂星门|孔氏|大成殿|儒学|礼乐|confucius|kongmiao/i],
    ['fushan', /府山|钟灵塔|公园|府东街|fushan/i],
    ['belltower', /钟楼|北门街|铜钟|钟楼底|bell\s*tower/i],
    ['mazhandi', /马站底|美食街|小吃|鸭头|三头一掌|烤饼|水晶糕|夜市|吃的|寻味|mazhandi|food/i],
    ['dananmen', /大南门|礼贤门|南湖|礼贤街|dananmen/i],
    ['yanjiayu', /严家淤|湖心|信安湖|灯塔|游艇|登岛|小岛|yanjiayu|island/i]
  ];
  const hits = [];
  for (const [id, re] of aliasMap) {
    const m = re.exec(text);
    if (m) hits.push({ id, index: m.index });
  }
  hits.sort((a, b) => a.index - b.index);
  return hits.map(h => h.id);
}

function detectTimeAndWeather(text) {
  let period = null;
  let weather = null;
  if (/夜游|夜景|晚上|夜晚|夜幕|入夜|黑夜|华灯|星空|夜色|night/i.test(text)) period = 'night';
  else if (/黄昏|傍晚|日落|暮色|晚霞|夕阳|dusk|sunset/i.test(text)) period = 'dusk';
  else if (/晨曦|日出|黎明|凌晨|清晨|早晨|早上|dawn|morning/i.test(text)) period = 'dawn';
  else if (/中午|正午|大晴天|白天|白昼|noon|daytime/i.test(text)) period = 'noon';
  else if (/下午|午后|afternoon/i.test(text)) period = 'afternoon';

  if (/雨后|湿滑|倒影|反光|雨停|after.?rain/i.test(text)) weather = 'after-rain';
  else if (/下雨|阵雨|雨夜|细雨|雨中|rain/i.test(text)) weather = 'rain';
  else if (/晨雾|大雾|起雾|烟雨|朦胧|雾|mist|fog/i.test(text)) weather = 'mist';
  else if (/晴朗|放晴|天晴|晴天|clear|sunny/i.test(text)) weather = 'clear';
  return { period, weather };
}

function runSpatialFallbackAgent(message, worldContext, language) {
  const text = String(message || '').trim();
  const ctx = worldContext || {};
  const toolCalls = [];
  const replies = [];
  const landmarksMentioned = detectLandmarks(text);
  const { period, weather } = detectTimeAndWeather(text);

  const wantsPlan = /规划|路线|行程|攻略|顺路|环线|串联|推荐.*玩|怎么玩|安排|去哪.*玩|哪里好玩|去哪里|有什么好玩|去哪逛|逛什么|tour|itinerary|route|plan/i.test(text);
  const wantsTaxi = /出租车|接客|派单|打车|接一单|专车|送客|taxi|fare|dispatch/i.test(text);
  const wantsTeleport = /带我去|直接去|直达|传送|瞬移|过去看看|teleport|fast\s*travel|take me/i.test(text);
  const wantsNav = /导航|怎么走|去看看|前往|带路|指路|找|navigate|guide me/i.test(text);
  const wantsLantern = /孔明灯|放灯|许愿灯|祈福灯|lantern/i.test(text);
  const wantsTea = /奉茶|喝茶|品茶|龙顶|茶肆|歇脚喝茶|tea/i.test(text);
  const wantsOpera = /听戏|婺剧|高腔|戏曲|唱戏|清唱|opera/i.test(text);
  const wantsPostcard = /明信片|题诗|文创卡|生成.*画|留念卡|诗意.*照|postcard/i.test(text);
  const wantsPhoto = !wantsPostcard && /拍照|摄影|取景|打卡照|photo/i.test(text);
  const wantsSummon = /召车|叫车|我的车|开车|summon/i.test(text);
  const wantsRace = /计时赛|飙车|竞速|赛艇|水上赛|race/i.test(text);
  const wantsEvent = /奇遇|委托|任务|跑腿|顺风车|event|mission/i.test(text);
  const wantsSound = /声景|磁带|声音|听听|环境音|soundscape|tape/i.test(text);
  const wantsLocationInfo = /我在哪|在哪|附近|周围|周边|推荐|典故|历史|介绍|讲讲|说说|where am i|nearby|history/i.test(text);

  const explicitEnv = /切换|改成|换成|调成|变成|看夜景|看日落|来场雨|雨后|天气|时段|时间/i.test(text) || Boolean(period && (wantsPlan || wantsLantern || wantsPhoto || wantsPostcard)) || Boolean(weather);

  if (explicitEnv && (period || weather)) {
    const envArgs = {};
    if (period) envArgs.period = period;
    if (weather) envArgs.weather = weather;
    toolCalls.push({ id: `fb_${toolCalls.length + 1}`, name: 'set_environment', arguments: envArgs });
  }

  // 1. Custom Taxi Dispatch
  if (wantsTaxi) {
    const roadIds = landmarksMentioned.filter(id => id !== 'yanjiayu');
    const pickupId = roadIds[0] || (ctx.nearby?.[0]?.id && ctx.nearby[0].id !== 'yanjiayu' ? ctx.nearby[0].id : 'kongmiao');
    let dropoffId = roadIds[1] || (pickupId === 'mazhandi' ? 'shuitingmen' : 'mazhandi');
    if (dropoffId === pickupId) dropoffId = pickupId === 'shuitingmen' ? 'kongmiao' : 'shuitingmen';
    const pLm = QUZHOU_LANDMARKS.find(l => l.id === pickupId);
    const dLm = QUZHOU_LANDMARKS.find(l => l.id === dropoffId);
    const note = `外地游客在${pLm.name}候车，专程前往${dLm.name}体验古城风物，沿途可讲解南孔典故。`;
    toolCalls.push({
      id: `fb_${toolCalls.length + 1}`,
      name: 'dispatch_custom_taxi',
      arguments: { pickup_landmark_id: pickupId, dropoff_landmark_id: dropoffId, story_note: note }
    });
    replies.push(`已为您派发专属文旅专车订单：在【${pLm.name}】接上乘客，沿古城主干道送往【${dLm.name}】。导航路线与车费计价已同步就绪，停稳按 E 即可迎客！`);
  }
  // 2. Multi-stop Itinerary Planning
  else if (wantsPlan) {
    const prefs = [];
    if (period === 'night' || /夜景|夜游|灯/.test(text)) prefs.push('夜景灯火');
    if (/小吃|美食|鸭头|烤饼|马站底|吃/.test(text)) prefs.push('地道美食');
    if (/南孔|孔庙|儒学|历史|文化|古迹/.test(text)) prefs.push('南孔文化');
    if (wantsTea) prefs.push('开化龙顶奉茶');
    if (wantsOpera) prefs.push('婺剧高腔听戏');
    if (wantsLantern) prefs.push('祈福放灯');
    if (wantsPhoto) prefs.push('明信片取景');
    if (!prefs.length) prefs.push('古城顺路精华');

    let stopIds = [...new Set(landmarksMentioned)];
    if (stopIds.length < 2) {
      const tooCloseIds = new Set(
        (Array.isArray(ctx.nearby) ? ctx.nearby : [])
          .filter(item => Number(item.distanceMeters) < 35)
          .map(item => item.id)
      );
      const unvisited = (ctx.progress?.unvisitedLandmarkIds || []).filter(id => id !== 'yanjiayu' && !tooCloseIds.has(id));
      const themeSeeds = period === 'night' || /夜景|夜游/.test(text)
        ? ['shuitingmen', 'mazhandi', 'kongmiao']
        : /美食|小吃|吃/.test(text)
          ? ['mazhandi', 'belltower', 'shuitingmen']
          : /南孔|文化|儒学|历史/.test(text)
            ? ['kongmiao', 'belltower', 'tianwang', 'shuitingmen']
            : (unvisited.length >= 3 ? unvisited.slice(0, 3) : ['shuitingmen', 'kongmiao', 'mazhandi']);
      for (const id of themeSeeds) {
        if (!stopIds.includes(id) && (!tooCloseIds.has(id) || landmarksMentioned.includes(id)) && stopIds.length < 3) stopIds.push(id);
      }
      for (const id of ['kongmiao', 'mazhandi', 'shuitingmen', 'belltower']) {
        if (!stopIds.includes(id) && !tooCloseIds.has(id) && stopIds.length < 3) stopIds.push(id);
      }
    }
    stopIds = stopIds.slice(0, 4);
    const stops = stopIds.map(id => {
      const lm = QUZHOU_LANDMARKS.find(l => l.id === id);
      return {
        target_type: 'landmark',
        target_id: id,
        note: lm ? `${lm.badge} · ${lm.desc.slice(0, 26)}` : ''
      };
    });
    if (wantsLantern && stops.length < 5) {
      stops.push({ target_type: 'street_spot', target_id: 'xinan_lantern', note: '信安湖东岸放飞祈福孔明灯' });
    } else if (wantsTea && stops.length < 5) {
      stops.push({ target_type: 'rest_spot', target_id: 'rest_mazhandi', note: '茶肆歇脚品开化龙顶' });
    } else if (wantsOpera && stops.length < 5) {
      stops.push({ target_type: 'rest_spot', target_id: 'rest_shuitingmen', note: '水亭门临江石凳听婺剧清唱' });
    }

    const title = period === 'night'
      ? '水亭夜色 · 烟火南孔环线'
      : /美食|小吃/.test(text)
        ? '三头一掌 · 古城烟火寻味线'
        : '南孔有礼 · 衢州八景精华线';
    const planArgs = {
      title,
      theme: prefs[0],
      preferences: prefs,
      optimize_order: true,
      stops
    };
    if (period) planArgs.set_time = period;
    if (weather) planArgs.set_weather = weather;

    toolCalls.push({ id: `fb_${toolCalls.length + 1}`, name: 'plan_itinerary', arguments: planArgs });
    replies.push(`已基于衢州古城真实 OSM 路网为您定制「${title}」，并结合您当前位置自动完成最短顺路重排。3D 导航现已锁定首站，每抵达一站将自动讲解典故并切换下一站！`);
  }
  // 3. Direct Teleport + Optional Experiences
  else if (wantsTeleport && landmarksMentioned.length) {
    const targetId = landmarksMentioned[0];
    const lm = QUZHOU_LANDMARKS.find(l => l.id === targetId);
    toolCalls.push({
      id: `fb_${toolCalls.length + 1}`,
      name: 'fast_travel',
      arguments: { target_type: 'landmark', target_id: targetId }
    });
    if (lm) {
      toolCalls.push({
        id: `fb_${toolCalls.length + 1}`,
        name: 'narrate_culture',
        arguments: { topic: lm.name, headline: `南孔灵枢 · ${lm.name}`, summary: lm.story }
      });
      replies.push(`已带您直达【${lm.name}】！${lm.story}`);
    }
  }
  // 4. Single-target Navigation
  else if (wantsNav && landmarksMentioned.length) {
    const targetId = landmarksMentioned[0];
    const lm = QUZHOU_LANDMARKS.find(l => l.id === targetId);
    toolCalls.push({
      id: `fb_${toolCalls.length + 1}`,
      name: 'navigate_to',
      arguments: { target_type: 'landmark', target_id: targetId }
    });
    replies.push(`已为您规划前往【${lm.name}】的古城道路导航，跟随路面指引与小地图绿线即可抵达。${lm.desc}`);
  }

  // 5. Combinable Quzhou Experiences
  if (wantsLantern && !wantsPlan) {
    toolCalls.push({
      id: `fb_${toolCalls.length + 1}`,
      name: 'trigger_experience',
      arguments: { experience_type: 'release_lantern' }
    });
    replies.push('祈福孔明灯已随晚风升起，愿南孔古城岁岁长安！');
  }
  if (wantsOpera && !wantsPlan) {
    const spotId = landmarksMentioned.includes('kongmiao') ? 'rest_kongmiao'
      : landmarksMentioned.includes('belltower') ? 'rest_belltower'
        : 'rest_shuitingmen';
    toolCalls.push({
      id: `fb_${toolCalls.length + 1}`,
      name: 'trigger_experience',
      arguments: { experience_type: 'rest_opera', spot_id: spotId }
    });
    replies.push('已为您安排临江/古巷观景席位，开启婺剧与西安高腔听戏微镜头。');
  } else if (wantsTea && !wantsPlan) {
    const spotId = landmarksMentioned.includes('fushan') ? 'rest_fushan'
      : landmarksMentioned.includes('yanjiayu') ? 'rest_xinan_lake'
        : 'rest_mazhandi';
    toolCalls.push({
      id: `fb_${toolCalls.length + 1}`,
      name: 'trigger_experience',
      arguments: { experience_type: 'rest_tea', spot_id: spotId }
    });
    replies.push('茶博士已备好新沏的开化龙顶，请入座品茗歇脚。');
  }
  if (wantsPhoto && !wantsPlan) {
    toolCalls.push({
      id: `fb_${toolCalls.length + 1}`,
      name: 'trigger_experience',
      arguments: { experience_type: 'open_photo_mode' }
    });
    replies.push('已打开自由取景拍照模式，支持切换滤镜与衢州明信片印章框，按空格即可保存成片！');
  }
  if (wantsPostcard) {
    const style = (period === 'night' || ctx.environment?.hour >= 19 || ctx.environment?.hour < 5.5 || /黑金|夜金|夜景/.test(text))
      ? 'shuiting-gold'
      : /青瓷|胶片|清新/.test(text)
        ? 'celadon-film'
        : 'song-xuan';
    toolCalls.push({
      id: `fb_${toolCalls.length + 1}`,
      name: 'create_ai_postcard',
      arguments: { style, mood: text.slice(0, 24) }
    });
    replies.push('正在实时定格眼前的衢州 3D 画面，为您 AI 识景题诗、篆刻印章并评估画面美学，明信片工坊马上为您呈现！');
  }
  if (wantsSummon) {
    toolCalls.push({
      id: `fb_${toolCalls.length + 1}`,
      name: 'trigger_experience',
      arguments: { experience_type: 'summon_vehicle' }
    });
    replies.push('已将您的常用座驾召唤至附近路边。');
  }
  if (wantsRace) {
    const lake = /水上|赛艇|信安湖|湖/.test(text);
    toolCalls.push({
      id: `fb_${toolCalls.length + 1}`,
      name: 'trigger_experience',
      arguments: { experience_type: lake ? 'start_lake_race' : 'start_ring_race' }
    });
    replies.push(lake ? '已启动信安湖水上计时赛，全速穿越浮标门吧！' : '已启动环古城计时赛，加速冲刺计时门吧！');
  }
  if (wantsEvent) {
    toolCalls.push({
      id: `fb_${toolCalls.length + 1}`,
      name: 'trigger_experience',
      arguments: { experience_type: 'spawn_street_event' }
    });
    replies.push('已在古城街巷为您触发一桩街头奇遇委托，留意附近呼喊的市民！');
  }
  if (wantsSound) {
    const tapeId = landmarksMentioned.includes('kongmiao') ? 'kongmiao_chant'
      : landmarksMentioned.includes('mazhandi') ? 'mazhandi_oven'
        : landmarksMentioned.includes('belltower') ? 'beimen_clock'
          : landmarksMentioned.includes('yanjiayu') ? 'xinan_breeze'
            : (weather === 'rain' || weather === 'after-rain') ? 'shuiting_rain'
              : 'shuiting_drum';
    toolCalls.push({
      id: `fb_${toolCalls.length + 1}`,
      name: 'play_soundscape',
      arguments: { tape_id: tapeId }
    });
    const t = SOUND_TAPES.find(x => x.id === tapeId);
    replies.push(`已为您点播古城声景磁带《${t?.name || tapeId}》。`);
  }

  // 6. Grounded Spatial Q&A / Cultural Narration
  if (!replies.length || wantsLocationInfo) {
    const district = ctx.district || '衢州古城核心区';
    const nearest = Array.isArray(ctx.nearby) && ctx.nearby[0] ? ctx.nearby[0] : null;
    const second = Array.isArray(ctx.nearby) && ctx.nearby[1] ? ctx.nearby[1] : null;
    const focusId = landmarksMentioned[0] || nearest?.id || 'shuitingmen';
    const lm = QUZHOU_LANDMARKS.find(l => l.id === focusId) || QUZHOU_LANDMARKS[0];
    const visitedCount = ctx.progress?.visitedCount ?? 0;
    const totalCount = ctx.progress?.totalLandmarks ?? 8;

    if (wantsLocationInfo || landmarksMentioned.length) {
      const locLine = nearest
        ? `您目前位于【${district}】（${ctx.environment?.timeText || '10:30'} · ${ctx.environment?.weatherName || '晴朗'}），距离最近的景点是${nearest.direction}方向约 ${nearest.distanceMeters} 米处的【${nearest.name}】${second ? `，再往前还有 ${second.distanceMeters} 米外的【${second.name}】` : ''}。`
        : `您目前正在游览【${district}】。`;
      const tooCloseIds = new Set(
        (Array.isArray(ctx.nearby) ? ctx.nearby : [])
          .filter(item => Number(item.distanceMeters) < 35)
          .map(item => item.id)
      );
      const nextUnvisited = (ctx.progress?.unvisitedLandmarkIds || []).find(id => id !== focusId && !tooCloseIds.has(id) && id !== 'yanjiayu')
        || (ctx.progress?.unvisitedLandmarkIds || []).find(id => id !== focusId);
      const nextLm = QUZHOU_LANDMARKS.find(l => l.id === nextUnvisited);
      const recLine = nextLm
        ? `古城八景当前已打卡 ${visitedCount}/${totalCount}，推荐下一站前往【${nextLm.name}】(${nextLm.badge})！`
        : `古城八景已全部打卡 (${visitedCount}/${totalCount})，不妨试试夜游放灯或定制一单南孔文化专车！`;
      const hasNavTool = toolCalls.some(tc => ['plan_itinerary', 'navigate_to', 'fast_travel', 'dispatch_custom_taxi'].includes(tc.name));
      const navTargetLm = (landmarksMentioned.length && (!tooCloseIds.has(lm.id) || !nextLm)) ? lm : (nextLm || lm);
      if (!hasNavTool && navTargetLm) {
        toolCalls.push({
          id: `fb_${toolCalls.length + 1}`,
          name: 'navigate_to',
          arguments: { target_type: 'landmark', target_id: navTargetLm.id }
        });
      }
      toolCalls.push({
        id: `fb_${toolCalls.length + 1}`,
        name: 'narrate_culture',
        arguments: { topic: lm.name, headline: `南孔灵枢 · ${lm.name}`, summary: lm.story }
      });
      replies.push(`${locLine}\n\n${lm.name}典故：${lm.story}\n${recLine}${!hasNavTool && navTargetLm ? ` 已同步定位前往【${navTargetLm.name}】的 3D 驾车导航。` : ''}`);
    } else if (!toolCalls.length) {
      replies.push(`您好，我是「南孔灵枢」衢州空间 AI 伴游。您现在位于【${district}】，可以直接让我：\n• 规划顺路多站行程（如“晚上雨后看水亭门夜景+吃马站底小吃+逛南孔家庙”）\n• 实时切换昼夜天气、放飞祈福孔明灯或开启奉茶/婺剧听戏\n• 派发任意两景间的定制文旅出租车订单`);
    }
  }

  if (!replies.length && toolCalls.length) {
    replies.push('已为您实时调整衢州古城 3D 场景状态，祝您游览愉快！');
  }

  return {
    reply: replies.join('\n'),
    toolCalls,
    usage: null
  };
}

const POSTCARD_POETRY_BANK = {
  shuitingmen: {
    night: {
      title: '水亭夜雨映灯华',
      poem: ['青砖重檐枕衢江，雨后千灯入画廊。', '一曲婺腔摇夜色，三街七巷韵悠长。'],
      seal: '水亭夜韵',
      caption: '明代城楼在衢江夜色中点亮满街暖灯，烟雨青石折射出千年古城最温柔的轮廓。'
    },
    day: {
      title: '朝京城楼瞰衢江',
      poem: ['大西门外水云宽，青瓦飞檐入画栏。', '古巷穿风茶墨暖，三衢风物此间看。'],
      seal: '水亭印记',
      caption: '立于水亭门明代城墙之前，一侧是三街七巷人间烟火，一侧是浩荡衢江清风。'
    }
  },
  kongmiao: {
    night: {
      title: '南孔红墙星夜深',
      poem: ['朱墙古柏映清辉，八百文脉灯火微。', '最是有礼三衢地，书声长伴晚风归。'],
      seal: '南孔圣地',
      caption: '夜幕下的孔氏南宗家庙愈显庄重静谧，古柏疏影里藏着八百年礼乐传承。'
    },
    day: {
      title: '南孔家庙柏风清',
      poem: ['棂星门开古柏青，南渡文脉耀寒星。', '有礼衢州传千载，朱墙晴日最堪听。'],
      seal: '衢州有礼',
      caption: '阳光斜照孔氏南宗家庙红墙与棂星门，满院古柏清风尽显“东南阙里”气韵。'
    }
  },
  mazhandi: {
    night: {
      title: '马站底巷烟火浓',
      poem: ['炭炉烤饼映灯红，三头一掌醉晚风。', '莫问江南何处暖，老街烟火意无穷。'],
      seal: '三衢烟火',
      caption: '炭火烤饼的焦香与三头一掌的鲜辣交织，马站底把衢州的夜晚煮得滚烫生动。'
    },
    day: {
      title: '老街寻味马站底',
      poem: ['青檐老肆起炊烟，一盏龙顶佐烤鲜。', '行遍古城寻雅趣，最留人处是人间。'],
      seal: '老街寻味',
      caption: '白日里的马站底食坊人声鼎沸，烤饼、水晶糕与粉干勾勒出最地道的柯城味觉地图。'
    }
  },
  belltower: {
    night: {
      title: '北门古轴听夜钟',
      poem: ['双檐朱柱镇通衢，夜色轻笼古铜炉。', '忽闻一杵清音起，满城星火入画图。'],
      seal: '古轴晨钟',
      caption: '衢州钟楼稳立北门街与钟楼底交汇处，暖灯映照飞檐，延续着古城整点报时的仪式感。'
    },
    day: {
      title: '钟楼晴影照北门',
      poem: ['青砖高台起飞阁，晨钟声落北门街。', '百年车马川流过，古韵新潮两相谐。'],
      seal: '三衢钟韵',
      caption: '晴光下的双层铜钟阁轮廓利落，见证着衢州古城中轴线上的古今交汇。'
    }
  },
  tianwang: {
    night: {
      title: '天王塔影伴流萤',
      poem: ['梁代七层立古巷，夜风轻响檐前铃。', '水亭灯海连云起，一塔孤高清照星。'],
      seal: '古塔清音',
      caption: '七层六角的天王古塔在夜色中勾勒出隽秀剪影，静静守护水亭门片区的街巷天际线。'
    },
    day: {
      title: '梁代七层立古风',
      poem: ['天王巷口塔影斜，砖檐六角入云霞。', '千年风铎清声远，半城烟柳半城花。'],
      seal: '天王塔韵',
      caption: '始建于梁代的七层古塔矗立老巷深处，层层挑檐与青砖肌理满载岁月沉淀。'
    }
  },
  fushan: {
    night: {
      title: '府山松影月色凉',
      poem: ['钟灵塔影映清池，松籁晚风细细吹。', '城郭灯河收眼底，半山幽静最相宜。'],
      seal: '府山清韵',
      caption: '夜色温柔笼罩府山古木与钟灵塔，喧嚣街市之外留出一方听松观星的绿洲。'
    },
    day: {
      title: '府山苍翠映钟灵',
      poem: ['古郡绿心松柏翠，钟灵一塔入流云。', '山亭汲水烹春茗，满袖清风不染尘。'],
      seal: '府山松韵',
      caption: '府山公园层林叠翠、钟灵塔影摇曳，是漫游衢州古城时最舒展的呼吸节点。'
    }
  },
  dananmen: {
    night: {
      title: '礼贤门外南湖灯',
      poem: ['大南门下水波平，桥影华灯入夜明。', '街角越音随风度，一城桂韵满襟清。'],
      seal: '礼贤南湖',
      caption: '大南门城楼遥望南湖微澜，晚风拂过礼贤街，老城夜韵在光影与戏声中缓缓流淌。'
    },
    day: {
      title: '南湖晴波礼贤门',
      poem: ['礼贤门开瞰南湖，长桥碧水入清图。', '坊门老街行人暖，风物欣然在浙西。'],
      seal: '礼贤印记',
      caption: '自大南门城楼南望，南湖碧水与古街脉络尽收眼底，明朗而从容。'
    }
  },
  yanjiayu: {
    night: {
      title: '信安湖心灯塔明',
      poem: ['轻舟破浪向湖心，灯塔遥遥照夜深。', '两岸城光如星带，一江风露洗尘襟。'],
      seal: '信安湖光',
      caption: '信安湖面微风轻漾，严家淤岛灯塔与古城沿岸灯光遥相呼应，构成水城共生的画卷。'
    },
    day: {
      title: '严家淤畔湖风清',
      poem: ['江心绿洲水天长，游艇清波逐日光。', '回望三衢城廓在，一湖明镜映云裳。'],
      seal: '信安印记',
      caption: '信安湖碧波浩渺，乘艇登临严家淤岛，将衢州古城的水岸天际线尽揽怀中。'
    }
  }
};

const LANDMARK_SHORT_NAMES = {
  shuitingmen: '水亭门',
  tianwang: '天王塔',
  kongmiao: '南孔庙',
  fushan: '府山',
  belltower: '钟楼',
  mazhandi: '马站底',
  dananmen: '大南门',
  yanjiayu: '严家淤'
};

const POSTCARD_VARIANT_POEMS = {
  ci: {
    night: (name, district) => ({
      title: `${name} · 夜词清韵`,
      poem: [`晚风拂过${district.slice(0, 5)}，灯影摇红入画阑。`, `一城南孔千年韵，尽在三衢夜色间。`],
      seal: '南孔夜词',
      caption: `以宋词意趣记取${name}此刻灯火与清风，古城街巷在柔光里铺展成卷。`
    }),
    day: (name, district) => ({
      title: `${name} · 晴岚漫记`,
      poem: [`清光漫洒${district.slice(0, 5)}，青瓦飞檐映碧天。`, `缓步古城寻旧梦，一襟风雅入诗篇。`],
      seal: '三衢清词',
      caption: `晴日漫步${name}，青砖黛瓦与光影交错，记下今日衢州最从容的街景片段。`
    })
  },
  wuyan: {
    night: (name) => ({
      title: `墨映${name}夜`,
      poem: [`古堞千灯起，清风满浙西。`, `星河垂画檐，有礼醉三衢。`],
      seal: '三衢夜墨',
      caption: `五言凝练夜色中的${name}，灯火、城檐与街风构成最具东方留白感的古城画幅。`
    }),
    day: (name) => ({
      title: `清画${name}春`,
      poem: [`青砖映晴日，飞檐入淡云。`, `南孔传清韵，街风暖客心。`],
      seal: '有礼清画',
      caption: `五言写意白昼里的${name}，建筑轮廓通透清朗，尽显千年南孔古城的温润气度。`
    })
  }
};

function buildFallbackPostcard(sceneMeta, pixelMetrics, style, variant = 0) {
  const meta = sceneMeta || {};
  const px = pixelMetrics || {};
  const lmId = meta.landmarkId || 'shuitingmen';
  const shortName = LANDMARK_SHORT_NAMES[lmId] || (meta.landmarkName || '衢州古城').slice(0, 3);
  const isNight = Number(meta.hour) >= 18.5 || Number(meta.hour) < 5.8;
  const isDusk = Number(meta.hour) >= 16.2 && Number(meta.hour) < 18.5;
  const bank = POSTCARD_POETRY_BANK[lmId] || POSTCARD_POETRY_BANK.shuitingmen;
  const base = isNight ? bank.night : bank.day;
  const variantIdx = Math.abs(Math.floor(Number(variant) || 0)) % 3;

  let title = base.title;
  let poem = [...base.poem];
  let seal = base.seal;
  let caption = base.caption;

  if (variantIdx === 1) {
    const alt = (isNight ? POSTCARD_VARIANT_POEMS.ci.night : POSTCARD_VARIANT_POEMS.ci.day)(shortName, meta.district || '水亭门古街');
    title = alt.title;
    poem = alt.poem;
    seal = alt.seal;
    caption = alt.caption;
  } else if (variantIdx === 2) {
    const alt = (isNight ? POSTCARD_VARIANT_POEMS.wuyan.night : POSTCARD_VARIANT_POEMS.wuyan.day)(shortName);
    title = alt.title;
    poem = alt.poem;
    seal = alt.seal;
    caption = alt.caption;
  } else if (meta.lanternsActive > 0) {
    title = '千灯祈愿 · ' + shortName;
    poem = ['一盏孔明乘晚风，遥将心愿寄星穹。', '南孔古城灯火暖，岁岁长安入画中。'];
    seal = '灯影长安';
    caption = `祈福孔明灯于${meta.district || '衢州古城'}夜空缓缓升起，暖光与古建飞檐交织出浪漫一瞬。`;
  } else if (meta.vignetteKind === 'opera') {
    title = '古巷清音 · 婺韵流芳';
    poem = ['折扇轻摇起婺腔，青石古巷月如霜。', '莫道人间行色急，且听一折醉灯窗。'];
    seal = '梨园雅韵';
  } else if (meta.vignetteKind === 'tea') {
    title = '开化龙顶 · 奉茶歇脚';
    poem = ['一盏龙顶浮清碧，松风茶烟绕石阶。', '暂歇车马观流景，半城烟火入诗怀。'];
    seal = '茶韵三衢';
  } else if (isDusk) {
    title = shortName + ' · 暮色流金';
  }

  const comp = Math.max(85, Math.min(99, Math.round(px.compositionScore || (meta.framedSpot ? 96 : 91))));
  const light = Math.max(85, Math.min(99, Math.round(px.lightingScore || (isNight || isDusk ? 95 : 92))));
  const moodScore = Math.max(86, Math.min(99, Math.round(px.moodScore || (meta.weatherId === 'after-rain' || meta.lanternsActive > 0 ? 97 : 93))));
  const overall = Math.round((comp + light + moodScore) / 3);

  const lightDesc = isNight
    ? (meta.weatherId === 'after-rain' ? '雨后夜色路面反光与暖灯冷暖对比层次丰富' : '古城夜景暖光与深蓝天幕过渡克制柔和')
    : isDusk
      ? '黄昏低角度侧光勾勒出古建飞檐立体阴影'
      : (meta.weatherId === 'mist' ? '晨雾空气透视柔化远景，颇具水墨留白意境' : '自然天光通透清晰，青砖与木构色彩还原准确');
  const thirdsText = Number.isFinite(Number(px.thirdsRatioPct)) ? `，三分构图焦点占比 ${Math.round(px.thirdsRatioPct)}%` : '';
  const metricTail = Number.isFinite(Number(px.contrastStd)) && Number.isFinite(Number(px.meanLuma))
    ? `（实测亮度 ${Math.round(px.meanLuma)} · 对比度 ${Math.round(px.contrastStd)}）`
    : '';
  const compDesc = meta.framedSpot
    ? `主体准确锁定「${meta.framedSpot.name}」经典取景位${thirdsText}`
    : `结合${meta.district || '古城街区'}透视纵深${thirdsText}`;

  return {
    title,
    poem,
    seal,
    caption,
    scores: { composition: comp, lighting: light, mood: moodScore, overall },
    critique: `${compDesc}；${lightDesc}${metricTail}。`,
    recommendedStyle: style || (isNight ? 'shuiting-gold' : 'song-xuan')
  };
}

function parsePostcardJson(rawText) {
  if (!rawText) return null;
  const cleaned = String(rawText).trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const obj = JSON.parse(cleaned.slice(start, end + 1));
    if (!obj || typeof obj !== 'object' || !obj.title) return null;
    const poemArr = Array.isArray(obj.poem)
      ? obj.poem.map(s => String(s || '').trim()).filter(Boolean).slice(0, 4)
      : typeof obj.poem === 'string'
        ? obj.poem.split(/[\r\n]+/).map(s => s.trim()).filter(Boolean).slice(0, 4)
        : [];
    if (!poemArr.length) return null;
    const sc = obj.scores || {};
    const comp = Math.max(75, Math.min(99, Math.round(Number(sc.composition) || 93)));
    const light = Math.max(75, Math.min(99, Math.round(Number(sc.lighting) || 94)));
    const mood = Math.max(75, Math.min(99, Math.round(Number(sc.mood) || 95)));
    return {
      title: String(obj.title).trim().slice(0, 14),
      poem: poemArr,
      seal: String(obj.seal || '南孔印记').replace(/\s+/g, '').slice(0, 4),
      caption: String(obj.caption || '').trim().slice(0, 90),
      scores: { composition: comp, lighting: light, mood, overall: Math.round((comp + light + mood) / 3) },
      critique: String(obj.critique || '').trim().slice(0, 120)
    };
  } catch {
    return null;
  }
}

async function callVisionPostcardLLM(provider, promptText, imageBase64) {
  const isDataUrl = typeof imageBase64 === 'string' && imageBase64.startsWith('data:image/');
  if (provider.mode === 'anthropic') {
    const url = provider.baseUrl.endsWith('/v1/messages') ? provider.baseUrl : `${provider.baseUrl}/v1/messages`;
    const contentBlocks = [];
    if (isDataUrl) {
      const match = /^data:(image\/[a-zA-Z+]+);base64,(.+)$/.exec(imageBase64);
      if (match) {
        contentBlocks.push({ type: 'image', source: { type: 'base64', media_type: match[1], data: match[2] } });
      }
    }
    contentBlocks.push({ type: 'text', text: promptText });
    const visionHeaders = { 'Content-Type': 'application/json', 'x-api-key': provider.apiKey, 'anthropic-version': '2023-06-01' };
    if (!IS_NODE) visionHeaders['anthropic-dangerous-direct-browser-access'] = 'true';
    const timeout = createTimeoutSignal(22000);
    let resp;
    try {
      resp = await fetch(url, {
        method: 'POST',
        headers: visionHeaders,
        body: JSON.stringify({ model: provider.model, max_tokens: 1200, messages: [{ role: 'user', content: contentBlocks }] }),
        signal: timeout.signal
      });
    } catch (error) {
      throw new Error(formatFetchError(error));
    } finally {
      timeout.cleanup();
    }
    const data = await resp.json();
    if (!resp.ok) throw new Error(data?.error?.message || `Anthropic HTTP ${resp.status}`);
    const text = (data?.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n');
    return { text, usedVision: isDataUrl };
  }

  const url = provider.baseUrl.endsWith('/chat/completions') ? provider.baseUrl : `${provider.baseUrl}/chat/completions`;
  const headers = { 'Content-Type': 'application/json' };
  if (provider.apiKey) headers.Authorization = `Bearer ${provider.apiKey}`;

  const runOpenAI = async withImage => {
    const userContent = withImage && isDataUrl
      ? [{ type: 'text', text: promptText }, { type: 'image_url', image_url: { url: imageBase64, detail: 'low' } }]
      : promptText;
    const timeout = createTimeoutSignal(22000);
    let resp;
    try {
      resp = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: provider.model,
          temperature: 0.65,
          max_tokens: 1200,
          messages: [{ role: 'user', content: userContent }]
        }),
        signal: timeout.signal
      });
    } catch (error) {
      throw new Error(formatFetchError(error));
    } finally {
      timeout.cleanup();
    }
    const data = await resp.json();
    if (!resp.ok) throw new Error(data?.error?.message || `LLM HTTP ${resp.status}`);
    return data?.choices?.[0]?.message?.content || '';
  };

  if (isDataUrl) {
    try {
      const text = await runOpenAI(true);
      return { text, usedVision: true };
    } catch {
      const text = await runOpenAI(false);
      return { text, usedVision: false };
    }
  }
  return { text: await runOpenAI(false), usedVision: false };
}

async function handleAIPostcardRequest(payload) {
  const started = Date.now();
  const sceneMeta = payload?.sceneMeta || {};
  const pixelMetrics = payload?.pixelMetrics || {};
  const style = payload?.style || '';
  const mood = String(payload?.mood || '').trim();
  const variant = Number(payload?.variant) || 0;
  const previousTitle = String(payload?.previousTitle || '').trim();
  const imageBase64 = typeof payload?.imageBase64 === 'string' ? payload.imageBase64 : '';
  const provider = resolveProvider(payload?.clientConfig);

  const variantHint = variant % 3 === 1
    ? '本次请采用婉约宋词感短句，避免重复此前句式。'
    : variant % 3 === 2
      ? '本次请采用凝练五言绝句风格，突出东方水墨留白感。'
      : '本次请采用典雅七言绝句风格。';
  const dedupeHint = previousTitle ? `请更换全新视角与标题，切勿重复使用《${previousTitle}》。` : '';

  const promptText = [
    '你是衢州古城「南孔灵枢」多模态文旅视觉诗人兼摄影美学评审。请根据实景画面（如已提供）与下方真实地理空间/像素测光数据，创作一张衢州文创明信片文案与美学评估，仅返回严格 JSON，不要输出任何额外文字：',
    '{"title":"4-8字诗意标题","poem":["七言上句，七言下句。","七言第三句，七言第四句。"],"seal":"4字印章","caption":"35-65字游记短语","scores":{"composition":94,"lighting":95,"mood":96},"critique":"40-75字结合构图与光影的专业评图"}',
    variantHint,
    dedupeHint,
    '',
    '【实景空间与测光数据】',
    JSON.stringify({ sceneMeta, pixelMetrics, userMood: mood || '南孔风雅', variant })
  ].filter(Boolean).join('\n');

  if (provider.mode === 'openai' || provider.mode === 'anthropic') {
    try {
      const res = await callVisionPostcardLLM(provider, promptText, imageBase64);
      const parsed = parsePostcardJson(res.text);
      if (parsed) {
        return {
          ok: true,
          engine: res.usedVision ? 'multimodal-llm' : 'llm-poetic',
          provider: provider.provider,
          model: provider.model,
          latencyMs: Date.now() - started,
          postcard: { ...parsed, recommendedStyle: style || parsed.recommendedStyle || 'song-xuan' }
        };
      }
    } catch {
      // Fall back smoothly to deterministic poetic engine.
    }
  }

  const fallback = buildFallbackPostcard(sceneMeta, pixelMetrics, style, variant);
  return {
    ok: true,
    engine: 'spatial-poetic',
    provider: 'spatial-local',
    model: 'Quzhou-Vision-Poet-v1',
    latencyMs: Date.now() - started,
    postcard: fallback
  };
}

async function handleAIGuideRequest(payload) {
  const started = Date.now();
  const message = String(payload?.message || '').trim();
  const worldContext = payload?.worldContext || {};
  const language = payload?.language === 'en' ? 'en' : 'zh-CN';
  const rawHistory = Array.isArray(payload?.history) ? payload.history : [];
  const history = rawHistory
    .filter(item => item && (item.role === 'user' || item.role === 'assistant') && typeof item.content === 'string')
    .slice(-8)
    .map(item => ({ role: item.role, content: item.content.slice(0, 600) }));

  if (!message) {
    return {
      ok: false,
      error: '请输入您的问题或导览指令。'
    };
  }

  const provider = resolveProvider(payload?.clientConfig);
  const systemPrompt = buildSystemPrompt(worldContext, language);
  const messages = [...history, { role: 'user', content: message.slice(0, 1200) }];

  if (provider.mode === 'openai' || provider.mode === 'anthropic') {
    try {
      const result = provider.mode === 'anthropic'
        ? await callAnthropic(provider, systemPrompt, messages)
        : await callOpenAICompatible(provider, systemPrompt, messages);
      return {
        ok: true,
        engine: 'llm-live',
        provider: provider.provider,
        model: provider.model,
        source: provider.source,
        latencyMs: Date.now() - started,
        reply: result.reply,
        toolCalls: result.toolCalls,
        usage: result.usage
      };
    } catch (error) {
      const fallback = runSpatialFallbackAgent(message, worldContext, language);
      return {
        ok: true,
        engine: 'spatial-fallback',
        provider: 'spatial-local',
        model: 'Quzhou-Spatial-Agent-v1',
        source: 'fallback-after-error',
        fallbackReason: error.message,
        latencyMs: Date.now() - started,
        reply: fallback.reply,
        toolCalls: fallback.toolCalls,
        usage: null
      };
    }
  }

  const fallback = runSpatialFallbackAgent(message, worldContext, language);
  return {
    ok: true,
    engine: 'spatial-fallback',
    provider: 'spatial-local',
    model: 'Quzhou-Spatial-Agent-v1',
    source: provider.source,
    latencyMs: Date.now() - started,
    reply: fallback.reply,
    toolCalls: fallback.toolCalls,
    usage: null
  };
}

async function testProviderConnection(clientConfig) {
  const started = Date.now();
  const provider = resolveProvider(clientConfig);
  if (provider.mode === 'fallback') {
    return {
      ok: true,
      engine: 'spatial-fallback',
      provider: provider.provider,
      model: provider.model,
      latencyMs: Date.now() - started,
      message: '内置空间推演引擎就绪（无需 API Key，支持完整工具调用与路网规划）。'
    };
  }
  try {
    const res = provider.mode === 'anthropic'
      ? await callAnthropic(provider, 'Reply with OK in Chinese in under 10 chars.', [{ role: 'user', content: '连通性测试' }])
      : await callOpenAICompatible(provider, 'Reply concisely in under 12 chars.', [{ role: 'user', content: '连通性测试' }]);
    return {
      ok: true,
      engine: 'llm-live',
      provider: provider.provider,
      model: provider.model,
      latencyMs: Date.now() - started,
      message: `连接成功（${provider.model}）：${res.reply || '已响应'}`
    };
  } catch (error) {
    return {
      ok: false,
      provider: provider.provider,
      model: provider.model,
      latencyMs: Date.now() - started,
      error: error.message
    };
  }
}

  return {
    QUZHOU_LANDMARKS,
    STREET_SPOTS,
    REST_SPOTS,
    PHOTO_SPOTS,
    SOUND_TAPES,
    STREET_EVENTS,
    AI_TOOLS,
    getStatusSummary,
    handleAIGuideRequest,
    handleAIPostcardRequest,
    testProviderConnection
  };
});
