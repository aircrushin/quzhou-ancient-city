# 衢州古城 · 「南孔灵枢」3D 空间 AI 伴游与多模态文创智能体

> **2026 衢州 Offmap-X AI Hackathon · Track E（AI + 自由命题 · 智慧文旅 × 数字创意）**
> 一句话定位：不是把聊天框贴在地图上，而是让 AI 真正“看得见 3D 实景、控得动古城光影与交通、算得清真实 OSM 路网、产出带得走的高清题诗明信片”。

---

## 1. 为什么贴合 Track E（能展示 · 能体验 · 能评估）

| 评判维度 | 本项目落地能力 |
| --- | --- |
| **AI 用得有新意** | **空间具身 Function Calling + 像素级多模态视觉评图**：AI 实时读取玩家三维坐标、街区、昼夜天气与八景进度，通过 9 项空间工具直接操控左侧 3D 世界，并对实时 3D 帧执行 `160×90` Sobel 测光与多模态识景题诗篆印。 |
| **能展示** | 右侧非阻塞玻璃抽屉 + 左侧实时 WebGL 古城同屏联演：一句话改昼夜雨后反光、放飞祈福孔明灯、开启婺剧听戏与奉茶微镜头、派发定制 VIP 文旅专车，1 秒切换三套 `1600×1040` 高清文创明信片版式。 |
| **能体验** | 浏览器即开即玩（桌面键鼠 + 移动端触屏 + Web Speech 语音输入/TTS 导览），内置「对话伴游」与「自由拍照 (`P`)」双入口，支持任意 OpenAI 兼容 / DeepSeek / 通义千问 / 豆包 / Claude / Ollama 模型热切换，断网自动无感降级零翻车。 |
| **能评估** | 内置「能力评估」实时看板与一键全链路评测：量化追踪 **6 维 KPI**（OSM 顺路省距、文旅偏好匹配度、工具调用闭环率、八景文化覆盖度、多模态明信片美学分、实景像素测光）及可审计 Function Calling Trace，一键导出结构化 JSON 评测报告。 |

---

## 2. 系统架构

```text
真实衢州 OSM 路网 (quzhou-roads.js) + 3D 古城八景/昼夜天气/民俗微镜头 (sim.js)
        │
        ├─ 1. 实时空间上下文采集 (坐标 / 街区 / 经纬度 / 天气 / 八景进度 / 行程状态)
        ▼
多模型空间 Agent 网关 (/api/ai-guide · ai-agent-server.js)
   ├─ 云端实时 LLM Function Calling (DeepSeek / Qwen / Doubao / OpenAI / Claude / Ollama)
   └─ 零 Key 确定性空间推演兜底 (Quzhou-Spatial-Agent-v1)
        │
        ├─ 2. 9 项 3D 世界操控工具 (ai-guide.js)
        │     set_environment · plan_itinerary (OSM 顺路求解) · navigate_to · fast_travel
        │     dispatch_custom_taxi · trigger_experience · play_soundscape · narrate_culture · create_ai_postcard
        ▼
多模态实景明信片工坊 (/api/ai-postcard · ai-postcard.js)
   ├─ 3D 帧定格 (sim.captureSceneSnapshot) + 160×90 Sobel 像素测光 (亮度/对比/三分构图/色温)
   ├─ Vision LLM / Quzhou-Vision-Poet-v1 识景题诗、篆刻 2×2 朱印、构图/光影/意境量化评图
   └─ 1600×1040 PNG 高清合成 (宋韵宣纸 / 水亭夜金 / 青瓷胶片 三版式即时切换)
        │
        ▼
6 维量化评估面板 & JSON 审计导出 (ai-guide.js)
```

---

## 3. 实测量化结果

所有指标均由自动化脚本实测验证（零手工造假数据）：

- **端到端 WebGL 全场景 QA (`npm run qa:ai`)**：
  - 3 站雨后夜游行程（水亭门 / 马站底 / 孔氏南宗家庙）真实 OSM 路网优化：基线 `1511m` → 最优 `964m`，**顺路节省 `547m`（最优顺路度 `97%`）**。
  - 跨 6 个核心场景（OSM 规划、放灯+婺剧微镜头、定制专车派单、AI 对话生明信片、三版式 `1600×1040` 切换与再题一首、拍照模式直出明信片）：工具调用 **`10 / 10` 全部成功**，平均明信片综合美学分 **`95.5 分`**，浏览器控制台 **`PAGE ERRORS: []`**。
- **Vercel Serverless 路由与并发压测 (`npm run qa:vercel`)**：
  - `/api/ai-guide/status`、`/api/ai-guide/test`（经 `vercel.json` Rewrites）、`/api/ai-guide`、`/api/ai-postcard` 及 CORS 预检全部通过。
  - 24 并发 `/api/ai-guide` 与 24 并发 `/api/ai-postcard`（单请求 64 KB 实景 Base64 载荷）全部 `24/24` 成功，**P95 延迟 `26ms`**。
  - 配合 `.vercelignore` 裁剪后线上部署包仅 **97 个文件 / `23.49 MB`**，`api/*.js` 函数超时已配置 `30s` 以适配云端视觉大模型。

---

## 4. 快速启动与部署

### 本地运行（零依赖，仅需 Node.js 18+）

```bash
node server.js
```

浏览器打开 `http://127.0.0.1:8080`：
1. 选择「自由探索 · 衢州古城」进入 3D 实景；
2. 按 **`I`** 或点击右上角「AI 伴游」打开「南孔灵枢」抽屉；
3. 按 **`P`** 进入自由拍照模式，构图后点击 **`✦ AI 题诗明信片`** 一键生成 `1600×1040` 高清文创成片。

### 部署到 GitHub Pages（纯静态零后端直跑）

项目内置通用同构引擎（`ai-agent-server.js`），推送到 GitHub `main` 分支即通过 `.github/workflows/pages.yml` 自动发布至 GitHub Pages：
- 自动识别纯静态托管环境，无需 Node 后端即可完整运行 9 项 3D 工具操控、OSM 顺路规划、实景像素测光、三版式 `1600×1040` 高清明信片及 6 维能力评估；
- 在页面内「AI 伴游 → 模型配置」填入支持跨域的 Key（如 DeepSeek / OpenRouter）即可在纯静态页面直连云端实时 LLM。

### 接入实时云端大模型（可选，支持视觉题诗）

方式一（推荐）：复制 `.env.example` 为 `.env`，填入任意一家 Key 后重启 `node server.js`：

```env
# 任选其一（支持视觉输入的模型如 qwen-vl-plus / gpt-4o-mini 将自动启用多模态识景题诗）
DASHSCOPE_API_KEY=sk-...
DASHSCOPE_MODEL=qwen-vl-plus
# 或 DEEPSEEK_API_KEY / ARK_API_KEY / AI_API_KEY
```

方式二：直接在游戏内「AI 伴游 → 模型配置」填入 Key 并点击「测试连接」（仅保存于本机浏览器）。

### 一键部署至 Vercel

```bash
vercel --prod
```

或在 Vercel 控制台导入本 GitHub 仓库（Framework Preset 保持 `Other` / 自动读取 `vercel.json`），在 `Settings → Environment Variables` 添加：

- `DEEPSEEK_API_KEY`：你的 DeepSeek API Key
- `DEEPSEEK_MODEL`：`deepseek-chat`（实测同时支持 9 项 3D Function Calling 与多模态识景题诗）

保存后触发一次 Production Redeploy，即可面向评委免填 Key 直连云端实时大模型；不配环境变量也能以内置空间引擎与诗画视觉引擎 100% 完整运行。

---

## 5. 自动化校验命令

```bash
npm run qa:vercel   # 验证 Vercel Serverless 路由、Rewrites、24 并发压测与部署包体积
npm run qa:ghpages  # 模拟 GitHub Pages 子路径纯静态环境（/api/* 全 404）端到端走查
npm run qa:ai       # 启动 Node 服务端 + 无头 Chromium WebGL 全链路端到端走查
```

---

## 6. 核心文件导览

- `ai-agent-server.js`：9 项 3D 空间 Function Calling 工具定义、多模型适配层、空间推演兜底与多模态明信片后端
- `ai-postcard.js`：`160×90` Sobel 像素美学测光引擎、`1600×1040` 三版式 Canvas 文创合成器与工坊弹窗控制器
- `ai-guide.js` / `ai-guide.css`：非阻塞右侧玻璃抽屉、OSM 顺路求解器、语音输入/TTS、6 维评估看板与 JSON 导出
- `api/ai-guide.js` / `api/ai-postcard.js` / `vercel.json`：Vercel Serverless 网关与路由重写配置
- `quzhou-roads.js` / `quzhou-landmarks.js` / `sim.js`：基于真实 OSM 数据构建的衢州古城 3D 开放世界与八景体验引擎
