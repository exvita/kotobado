<div align="center">

<img src="./docs/images/hero-banner.jpg" alt="ことば道 · 大家的日本语闯关背词" width="100%" />

# ことば道 · 大家的日本语闯关背词

**把《大家的日本语》初级 I（第 1–25 课 · 1,007 词）变成好玩、顺手、可离线使用的日式背词 PWA**

[![React](https://img.shields.io/badge/React-19-24477A?style=flat-square&logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7.x-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8.x-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vite.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.x-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![PWA Offline](https://img.shields.io/badge/PWA-Offline_Ready-1B7A58?style=flat-square)](https://web.dev/progressive-web-apps/)
[![Zero API Key](https://img.shields.io/badge/API_Key-无需配置-B83B30?style=flat-square)](#数据隐私与本地备份)

[核心特色](#核心特色) · [四大背词游戏](#四大互动背词游戏) · [记忆与语音](#科学记忆与语音体验) · [双层主题](#双层特色主题与排版) · [快速开始](#本地开发与部署) · [项目结构](#项目结构)

</div>

---

## 项目简介

**ことば道（Kotoba-Michi）** 是一款专为手机与桌面端设计的《大家的日本语》初级 I 背词应用。它没有繁琐的注册登录，也不需要任何 API Key：打开网页或安装到手机主屏幕，即可一边闯关玩游戏，一边用**艾宾浩斯遗忘曲线**把全部 25 课核心词汇牢固记下。

<p align="center">
  <a href="https://ais-pre-bpixspkri4iwmrwky5cujj-335764356395.us-west2.run.app"><strong>在线体验应用 →</strong></a>
</p>

## 核心特色

- **完整词库覆盖**：收录《大家的日本语》初级第一册第 1–25 课全部去重词汇（共 **1,007 词**），含汉字、假名、罗马音、音调核、词性、中文释义及实用例句。
- **四大原创游戏**：切词忍者、假名气泡连线、立体金字塔日语麻将、词汇 2048，每局开场随机切换 **20 大日本名景矢量背景**，重开自动重新洗词换景。
- **统一读音释义卡**：所有游戏下方均配备实时读音释义卡（声调折线图、假名、例句、朗读按钮）与本局单词进度统计。
- **结算首屏即操作**：每局结算页将「返回闯关地图 / 再挑战一次 / 专练错词 / 进入下一课」放在得分栏正下方，第一屏即可一键操作。
- **双层级主题系统**：特色主题（原版 / 圣诞 / 羊年）与明暗模式（浅色 / 暗黑 / 跟随系统）自由组合，同时支持字体与字号调节。
- **纯粹本地离线**：所有学习进度与设置保存在浏览器 `localStorage` + `IndexedDB` 中，支持 JSON 一键导出备份与导入恢复，**零账号、零服务器、零 API Key**。

---

## 四大互动背词游戏

<p align="center">
  <img src="./docs/images/games-showcase.jpg" alt="四大背词游戏预览：切词忍者、假名气泡连线、立体日语麻将、词汇2048" width="100%" />
</p>

| 游戏 | 核心玩法 | 特色细节 |
| :--- | :--- | :--- |
| **切词忍者** | 划动刀光切开对应的日文词牌 | 游戏内实时调节下落速度；精致引线燃烧炸弹；连击音效与随机换景 |
| **假名气泡连线** | 按住一笔滑过相邻气泡拼出正确假名 | 支持斜角连线与回滑撤销；完整适配 iOS Safari 小屏比例不裁切 |
| **立体日语麻将** | 配对消除 `日文↔中文` 或 `汉字↔假名` | **真 3D 金字塔堆叠**（`4×5 → 3×4 → 2×3` 共 38 张 / `5×6 → 4×5 → 3×4 → 2×3` 共 68 张）；开局反向剥离算法**保证 100% 有解**；光束连线消除特效；避免同一对牌重复朗读两次 |
| **词汇 2048** | 滑动合并同阶词块逐级解锁新词汇 | **全区域智能触控滑动**（仅在明确下拉浏览词表时释放滚动）；等大棋格 + 下步虚线框提示；**每次合成必读**，多块同时合成时优先朗读累计听过次数最少的词 |

> 小提示：每款游戏都内置 **「重开」** 按钮，点击后会从词库中重新随机抽取词组并切换新的日本名景背景。

---

## 科学记忆与语音体验

<p align="center">
  <img src="./docs/images/learning-flow.jpg" alt="艾宾浩斯复习曲线、日语语音合成、声调图表与本地离线保护" width="100%" />
</p>

### 1. 艾宾浩斯间隔重复（SRS）
- 每次答题或游戏结算后，系统自动结合**正确与否、作答耗时与是否使用提示**更新每个词的记忆阶段（`Lv.0`–`Lv.8`）与下次复习时间。
- 顶部状态栏实时显示待复习词数（`待复习 N`）或今日打卡进度（`今日 X/Y`），一键直达复习队列或错词专练。

### 2. 日语自然发音与声调图
- 默认启用 **「软萌儿童音·葵风（推荐）」**，在当前开源语音基础上参考柔和清亮的年轻女声特点微调语速、音调与选声权重。
- 内置多级超时切换与健康状态缓存，防止慢速接口拖慢发音；离线或无网络时自动回退至本机系统日语语音。
- 自动对 iOS / macOS 重复列出的系统语音（如多个 `Kyoko`）进行去重，优先保留音质更高版本。
- 词卡配备直观的**日语高低音调折线图**（`[0]` 平板、`[1]` 头高、`[2]+` 中高/尾高）。

### 3. 数据统计与学习路线图
- 在「词库」中内置 **初级 I 全部 25 课学习路线图**，可按课浏览、收藏生词、按词性/掌握度筛选。
- 在「统计」中可视化近 7 天学习趋势、四种游戏模式准确率以及易错标签分析（长音 / 促音 / 浊音 / 拗音 / 片假名 / 动词 / 汉字读音）。

---

## 双层特色主题与排版

<p align="center">
  <img src="./docs/images/theme-preview.jpg" alt="两层级主题系统：原版、圣诞、羊年 × 浅色、暗黑、跟随系统" width="100%" />
</p>

外观设置采用**两层独立切换**设计，共 9 种视觉组合：

| 第一层级 · 特色主题 | 浅色模式 | 暗黑模式 | 跟随系统 |
| :--- | :--- | :--- | :--- |
| **原版（Classic）** | 纸感米白 `#F6F7F9` × 靛蓝 `#24477A` | 静谧深海 `#0E131B` × 柔蓝 `#6D9BE0` | 自动同步 OS |
| **圣诞（Christmas）** | 霜雪薄荷 `#F2F7F4` × 浆果红 + 冰蓝雪花 | 松针暗夜 `#0D1F1A` × 彩灯 + 白雪 | 自动同步 OS |
| **羊年（Sheep）** | 温润宣纸 `#FCF4E6` × 朱红 + 金云灯笼 | 喜庆漆红 `#1E1110` × 鎏金 + 红灯笼 | 自动同步 OS |

此外还提供：
- **字体选择**：系统 / 黑体 / 圆体 / 宋体
- **字号大小**：小 / 标准 / 大 / 特大
- **汉字显示**：汉字+假名（振假名） / 纯汉字 / 纯假名
- **罗马音开关**：卡片与词库按需显示或隐藏

---

## 桌面小组件与快捷启动

安装为手机主屏幕或桌面 PWA 应用后，可直接使用：
- **1×1 打卡提醒卡**：显示连续打卡天数与待复习词数，点击即开局。
- **2×1 今日一词卡**：实时朗读、标熟「认识了」或切换下一词。
- **2×2 记忆仪表面板**：展示今日进度条、7 天柱状趋势与 **4 款游戏快捷入口**。

---

## 本地开发与部署

### 环境要求
- Node.js `18+`（推荐 `20+`）
- npm / bun 任意包管理器

### 常用命令

```bash
# 1. 安装依赖
npm install

# 2. 启动本地开发服务器（默认端口 3000）
npm run dev

# 3. 类型检查
npm run lint

# 4. 打包生产环境静态资源（输出至 dist/）
npm run build

# 5. 本地预览打包结果
npm run preview
```

### 部署方式

本项目是**纯前端静态站点 + PWA**，无需配置后端或环境变量。执行 `npm run build` 后，将 `dist/` 目录里的全部文件上传至任意静态托管平台即可使用：

- **GitHub Pages / Cloudflare Pages / Vercel / Netlify**（推荐）
- **自有虚拟主机（如 cPanel / Nginx / Apache 子目录）**

> 如果部署到子目录（例如 `https://example.com/kotoba/`），建议确保路径配置为相对路径，并使用 HTTPS 访问以启用完整 PWA 离线缓存与“添加到主屏幕”功能。

---

## 数据隐私与本地备份

- 无需注册账号、无需连接外部数据库、**无需填写任何 API Key**。
- 学习记录、收藏词汇、错词统计、打卡天数及个性化设置全部保存在用户当前设备本地。
- 更换设备或清理浏览器缓存前，可在 **设置 → 本地数据备份与恢复** 中点击「导出备份」保存 `.json` 文件，在新设备点击「导入恢复」即可无缝延续进度。

---

## 项目结构

```text
.
├── docs/
│   └── images/                 # README 配图资源
│       ├── hero-banner.jpg
│       ├── games-showcase.jpg
│       ├── learning-flow.jpg
│       └── theme-preview.jpg
├── public/                     # PWA 图标、静态资源与可选部署配置
├── src/
│   ├── components/
│   │   ├── games/
│   │   │   ├── WordNinjaGame.tsx          # 切词忍者
│   │   │   ├── KanaBubbleGame.tsx         # 假名气泡连线
│   │   │   ├── MahjongGame.tsx            # 立体日语麻将（4×5 / 5×6 保证有解）
│   │   │   ├── Game2048.tsx               # 词汇 2048（全区域滑动 + 智能朗读）
│   │   │   ├── GameLearningPanel.tsx      # 统一读音释义卡 + 本局统计面板
│   │   │   ├── JapanLandmarkBackdrop.tsx  # 20 大日本名景矢量背景
│   │   │   └── RoundSummaryView.tsx       # 结算页（首屏快捷操作按钮）
│   │   ├── views/
│   │   │   ├── MapView.tsx                # 闯关首页（2×2 游戏卡片）
│   │   │   ├── ReviewView.tsx             # 艾宾浩斯复习闪卡
│   │   │   ├── LibraryView.tsx            # 词库浏览器与 25 课路线图
│   │   │   ├── StatsView.tsx              # 学习统计与易错标签分析
│   │   │   └── SettingsWidgetsView.tsx    # 小组件、双层主题、语音与本地备份
│   │   ├── JapaneseUI.tsx                 # 振假名、声调折线图等基础组件
│   │   └── ThemeDecorOverlay.tsx          # 圣诞彩灯雪花 / 羊年红灯笼祥云层
│   ├── data/                              # 初级 I 第 1–25 课完整词库（1,007 词）
│   ├── services/
│   │   ├── audio.ts                       # 多级日语语音、葵风调校与游戏音效
│   │   ├── srs.ts                         # 艾宾浩斯间隔重复算法
│   │   ├── romaji.ts                      # 假名与罗马音转换工具
│   │   └── storage.ts                     # localStorage / IndexedDB 持久化与主题迁移
│   ├── App.tsx                            # 应用主壳、导航与主题同步
│   ├── index.css                          # Tailwind CSS v4 与双层主题变量
│   └── types.ts                           # 全局 TypeScript 类型定义
├── index.html                             # 入口 HTML 与防闪烁主题预加载脚本
├── package.json
└── vite.config.ts
```

---

## 致谢

- 词库教学进度参考《大家的日本语（みんなの日本語）初級 I》第 1–25 课单元体系整理，仅供个人日语学习交流使用。
- 图标由 [Lucide](https://lucide.dev/) 提供，排版字体来自 Google Fonts（Noto Sans/Serif JP & SC、M PLUS Rounded 1c、IBM Plex Mono）。

---

<div align="center">

如果这个项目对你的日语学习有帮助，欢迎点亮一个 Star 或分享给一起学日语的朋友。

**楽しく続けよう · ことば道**

</div>
