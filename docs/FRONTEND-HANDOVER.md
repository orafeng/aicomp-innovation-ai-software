# UniX 前端交接说明

> 交接基线：`D:\github\unix` 当前工作树，HEAD 为 `2bdd0b0`。  
> 核对日期：2026-10-26。  
> 注意：这个仓库当前有大量未提交修改和未跟踪文件。本文描述的是工作树现状，不是 `2bdd0b0` 这个提交本身。接手时不要用 `git reset --hard` 或 `git checkout --` 清理它。

## 1. 先看结论

UniX 是一个面向高校学生的本地 AI 工作台。它把中文润色、科研绘图、资料整理、日程编排、灵感发散、情绪陪伴、论文写作和演示文稿拆成八个预置智能体。用户自己配置模型渠道，会话和产物留在这台电脑上。

前端共享一套 React 界面。桌面版通过 Electron preload 调 `window.unix`，网页预览通过 HTTP bridge 调同一个名字的接口。因此组件只认 `window.unix`，不需要判断自己跑在 Electron 还是浏览器里。

当前状态需要分清三件事：

1. **界面开发可用。** Web 端能构建、启动；类型检查通过；143 个测试文件通过，1070 项通过、3 项跳过。跳过的是没有设置 `UNIX_TEST_API_KEY` 的真实模型集成测试。
2. **Electron 生产构建暂时失败。** `npm run build` 会触发 Rolldown panic：`Symbol COMPACT_BUFFER_TOKENS in module src/core/compact.ts is not in any chunk`。这会阻断 `npm run dist:dir` 和 `npm run dist:win`。不能用“测试都过了”推断安装包能出。
3. **`release` 里的安装包不是当前源码。** `release\UniX-0.1.0-setup.exe` 的时间是 2026-10-25，大小 125,090,435 字节；其中的 `resources\skills` 只有 13 个技能，当前源码有 22 个。拿旧包验收论文写作或演示文稿会得到错误结论。

接手后的第一件事，是先按第 10 节跑一遍基线。暂时不要改依赖版本去“试试能不能打包”，那会把构建问题和依赖问题混在一起。

## 2. 产品定位与用户路径

目标用户是本科生和研究生。典型任务不是“随便聊聊”，而是把课程通知变成可勾选的计划、把实验数据变成能交的图、把一堆课件整理到能找的状态，或者把论文素材整理成稿。

产品不设账号、云同步或强制登录。没有配模型时，界面能打开，但对话和生成任务跑不起来。密钥存在本机；Electron 会尝试用系统密钥库加密，Web server 没有这个能力。

主要使用路径如下：

1. 第一次启动先看到产品图标、黑色动态加载块和状态文字。主界面准备好后，首次使用会弹出三步欢迎指引。
2. 在左下角选择工作区。需要文件工具的智能体没有工作区就不能新建会话或发送。
3. 在左侧选一个智能体，点该智能体的新建对话按钮。也可以在空状态里点示例提示词。欢迎指引建议的顺序是“选智能体 → 配置模型渠道 → 选择工作区”，它不是强制向导，可以关掉后继续操作。
4. 在输入框里输入任务，或拖拽、粘贴、选择文件。`Enter` 发送，`Shift+Enter` 换行。
5. 模型回复时可以看到思考过程、工具调用和文件产物。需要长时间等待时，窗口不在前台会发系统通知。
6. 结果可以直接在对话中预览和下载。日程智能体会另外打开可勾选的时间线，全部完成后提交一次反馈并归档。
7. 历史会话可以搜索、置顶、重命名、导出 Markdown、归档或删除。删除的会话进入会话回收站，保留三天。

## 3. 八个智能体

定义在 `src/core/agents.ts`。名字、标签、工具、可写目录和技能都在这里改。

| 名称 | 内部 ID | 主要用途 | 内置技能 | 实际边界 |
|---|---|---|---|---|
| 自然润色 | `humanize` | 去掉中文里的 AI 味，按用户语气改写 | `humanize-zh`、`tone-academic` | 可读工作区、导出文件、生成图片；不能直接改原文件 |
| 科研绘图 | `figure` | 数据图、科研示意图、图片生成 | `figure-design`、`mpl-style`、`cjk-font` | 写文件限于 `figures/`；会有图片素材库和绘图文件入口 |
| 资料整理 | `files` | 分类、改名、检索、归档 | `file-triage`、`naming-convention` | 唯一拥有 `delete` 的智能体；删除进应用回收站 |
| 日程编排 | `schedule` | 从资料提取时间节点，生成可勾选时间线 | `schedule-parse`、`schedule-planning`、`ics-export` | 写文件限于 `calendar/`；`.ics` 需要显式导出 |
| 灵感发散 | `inspiration` | 通过连续提问把模糊想法拆开 | `idea-brainstorming`、`creative-thinking-lenses` | 不需要工作区；不能读写用户文件 |
| 贴心闲聊 | `companion` | 倾听、陪伴、帮助整理情绪 | `supportive-conversation` | 不需要工作区；不是心理医生，高风险情况会引导现实支持 |
| 论文写作 | `paper` | 文献素材梳理、提纲、成稿、引用完整性检查 | `paper-research`、`paper-writing`、`citation-integrity`、`academic-humanizer` | 不能联网核验文献；资料不足时要标明缺口 |
| 演示文稿 | `slides` | 规划故事线并导出可编辑 PPTX | `ppt-master`、`presentation-brief`、`presentation-story`、`presentation-design`、`presentation-qa` | 目前是结构化原生版式，没有图片插入和模板导入 |

技能不是插件，也不执行代码。`skills/` 下的 `SKILL.md` 会被按数组顺序拼进系统提示词。真正的权限来自 `tools` 白名单：没有声明的工具，模型根本看不到。`roots` 限制写入范围，读取范围是整个工作区。

当前有 22 个技能目录，其中包括新增的论文写作和演示文稿技能。`release` 里的旧 Windows 包只有 13 个，不能用来验收这两个智能体。设置页没有智能体或技能管理入口，用户只能修改名称和头像，不能新增智能体或替换提示词。

## 4. 主界面与会话

### 左侧栏

侧栏顶部是产品图标和名称，下面是会话搜索。会话按智能体分组显示，每组默认显示 6 条，继续展开每次增加 20 条。每个智能体行有两个按钮：新建对话和编辑资料。

编辑资料只改名称和头像。头像有 8 个内置图片，名称和头像存在 `localStorage` 的 `unix.agentProfiles` 键下；它们不会写回 `agents.ts`，也不会同步到另一台机器。

每条会话的更多操作收在一个菜单里：重命名、置顶、导出 Markdown、归档和删除。删除会话需要再确认一次；归档则直接移出主列表。

底部的三个入口分别是设置、工作区面板和命令面板。工作区按钮显示当前文件夹名，Electron 会打开系统目录选择器，Web 会弹出一个路径输入框。

### 主区域

顶部栏显示当前智能体名称。科研绘图会额外显示图片素材库和绘图文件入口；日程编排会显示时间线按钮和 `.ics` 导出按钮。

对话为空时显示智能体专属标题、说明和三条示例提示词。有消息后显示用户消息、助手 Markdown、思考过程、工具调用、生成文件和用量。用户向上滚动阅读时，新 token 不会把视图强行拉回底部。

输入框附近有附件、图片生成、提示词模板、上下文环、模型与推理合并菜单和发送按钮。附件可以点选、拖拽或粘贴，最多 8 个，总计 128 MB。文本、PDF、Word、PowerPoint、Excel 等会在本地尽量提取文字；图片需要渠道配置视觉模型。

`/` 打开命令，`@` 引用工作区文件。输入法候选窗口打开时不会误发送。会话搜索要从侧栏的搜索按钮打开；按钮提示里写着 `Ctrl+F`，但当前 `App.tsx` 的全局快捷键处理只覆盖下面这些组合。

| 快捷键 | 动作 |
|---|---|
| `Ctrl/Cmd+K` | 打开命令面板，可跳设置页和搜索 |
| `Ctrl/Cmd+N` | 新建当前智能体的会话 |
| `Ctrl/Cmd+,` | 打开设置 |
| `Ctrl/Cmd+B` | 收起或展开侧栏 |
| `Ctrl/Cmd+Shift+B` | 打开工作区面板 |

### 会话归档和回收站

设置里的“会话”分“已归档”和“回收站”两类。归档只是从主侧栏隐藏，可以恢复。删除的会话进入回收站，界面显示剩余恢复时间，底层保留三天，超过时间后清理。恢复后会重新出现在对应智能体的会话组里。

删除工作区文件和删除会话不是同一套逻辑。工作区文件确实会进应用回收站，但目前设置页没有文件回收站入口，`StorageConfig.tsx` 是尚未接回设置路由的旧界面。不要把“文件删除可恢复”说成“界面已经能恢复”。

### 搜索

侧栏输入框会先筛会话标题，也会跨会话搜索正文。正文搜索至少输入两个字符，命中后可以跳到具体消息。命令面板也能搜设置项，适合找“默认上下文在哪里改”这类问题。

## 5. 模型、渠道、推理和上下文

### 渠道

模型配置在“设置 → 模型”。当前预设包括 DeepSeek、通义千问（DashScope）、Kimi、智谱 GLM、OpenAI、Anthropic、Gemini、Ollama、LM Studio 和自定义渠道。一个渠道包含名称、Base URL、协议、鉴权方式、凭据键、文本模型、视觉模型和图片生成设置。

支持的协议是 OpenAI Chat Completions、OpenAI Responses、Anthropic Messages 和 Google Generative AI。新增厂商通常只应该增加预设，不应该在聊天层再加一个分支。

渠道列表有一个默认渠道。新会话跟随默认渠道；当前会话可以切到别的渠道，选择会写进会话元数据。不要从旧的 `agentChannels` 字段推断界面还有“每个智能体单独绑渠道”的设置，那个用户入口已经被移除。

密钥存在 `credentials.json`，`settings.json` 只保存 `credentialKey`。桌面端会尝试用 Electron `safeStorage` 加密。Web server 是普通 Node 进程，不能解密桌面端保存的密钥，所以用 Web 预览时可能看到“缺少 API Key”或 `Provider is not configured: unix`。这是 Web 预览的边界；用户已确认不影响桌面 EXE，本轮不需要改代码。

Web 测试建议用独立的 `UNIX_DATA_DIR`，不要和桌面真实数据混在一起。

### 图片生成

图片生成挂在渠道上，默认关闭。启用后要填图片模型，必要时填图片协议、独立 Base URL 和独立凭据。聊天输入框的画图按钮和科研绘图智能体都会用这个配置。

普通生成保存到工作区的 `generated-images/`。参考图只接受 PNG、JPEG、WebP，最大 12 MB；返回图片最大 18 MB，超时 120 秒。生成前要先选工作区。图片接口失败、超时、返回格式不匹配都要当作正常错误分支处理。

### 推理和上下文

推理档位是 `minimal`、`low`、`medium`、`high`、`xhigh`。旧会话里的 `off` 和 `max` 仍可读取，分别归一化为默认档和 `xhigh`。当前默认推理档是 `low`。

上下文窗口允许 1,024 到 1,000,000 tokens，输入框接受 `200000` 或 `200K` 这样的写法。当前默认值是 500,000。设置页的“模型”分区保存新会话默认上下文窗口；单个会话可以单独调整。

上下文环显示的是估算值，不是 tokenizer 的精确结果。系统提示、历史消息、工具结果和当前草稿都会计入。压缩是用户主动触发的，`/compact` 或上下文面板都能开；自动压缩策略还没有接到运行时。

## 6. 文件、图片库、导出和日程

### 附件和生成文件

输入框支持任意格式的选择、拖拽和粘贴。能解析的文档会提取文本，无法解析的文件会在提示里标明，模型不应该假装读过。单轮提取文本上限 50,000 字符。

助手可以生成可下载的 DOCX、Markdown、TXT、HTML、CSV、JSON、TeX、XML 和 PPTX。聊天中的文件卡片负责预览和下载；工作区原文件可以用 `attach_file` 附到回复里，但超过 24 MB 不能从聊天下载。

PPTX 是 16:9 原生文件，支持标题、章节、内容、双栏、数据、引用和结束页等预设布局，还会保留 storyboard JSON。它不是任意模板复刻工具，目前没有图片插入。

### 科研绘图和图库

科研绘图顶部有两个入口：

- “绘图文件”读取当前工作区的 `figures/`，最多展示 12 个文件，可以下载。
- 图片素材库是应用数据目录里的独立库，支持文件夹新建、重命名、删除，以及 PNG/JPEG/WebP/GIF 图片上传、预览和删除。

素材库是个人图片管理，不会自动变成智能体的参考图。要让模型看图，还是要在对话里附图片；要生成图，则用图片生成按钮或让科研绘图智能体调用图片工具。

### 日程时间线

日程智能体会把从资料里提取的节点保存成结构化计划。打开时间线后，用户可以逐项勾选。全部完成后会要求选择完成体验并写可选备注，提交后计划归档。

归档后的计划不能继续勾选，要调整就新建一个日程会话。`.ics` 导出是显式动作，不是自动文件。Web 端导出写入数据目录的 `exports/`，桌面端走原生保存对话框；两边的返回结构和成功提示还没有完全对齐。

## 7. 设置页

当前只有五个分区：通用、模型、用量、外观、会话。

| 分区 | 现在能做什么 |
|---|---|
| 通用 | 长任务完成通知、重新查看欢迎指引、数据目录、密钥是否加密、版本号 |
| 模型 | 渠道增删改、默认渠道、测试连接、获取模型、保存密钥、图片生成、新会话默认上下文 |
| 用量 | 最近 30 天输入/输出/缓存读取/总 token、每日柱状图、按智能体分布 |
| 外观 | 13 套主题、跟随系统、自定义强调色、字号、对话宽度、代码字号 |
| 会话 | 已归档和回收站列表、恢复、查看原工作区和删除时间 |

用量只统计接口真实返回的 token。某些中转站不返回 usage，这些轮次会显示“未报告”并且不计入统计，这是数据事实，不是界面漏算。

## 8. 前端目录和组件地图

这是单一 Electron 应用，不是 monorepo。

```text
src/
  core/         会话、设置、凭据、提示词、工具、文件、主题等共享逻辑
  main/         Electron 主进程、IPC、聊天运行时
  preload/      contextBridge 暴露 window.unix
  renderer/
    index.html
    src/        React 组件、hooks、样式
server/         Web 静态服务、HTTP API、SSE、core-entry
tests/          领域测试和源码结构检查
scripts/        预检、主题生成等
```

`src/renderer/src` 是扁平目录，没有按 feature 分文件夹。这样找组件很快，但文件多了之后命名要克制，新增文件先看看现有职责能不能容纳。

| 文件 | 职责 |
|---|---|
| `App.tsx` | 顶层状态和页面编排，约 1500 行；会话、流式事件、弹层和侧栏都在这里汇合 |
| `AgentSessionTree.tsx` | 按智能体分组的会话树和会话操作菜单 |
| `AgentProfileDialog.tsx` | 修改智能体名称和头像 |
| `Composer.tsx` | 消息输入、附件、模板、模型/推理、上下文和发送 |
| `ChannelPicker.tsx` | 模型渠道与推理档位合并菜单 |
| `ContextMeter.tsx` | 上下文环、明细和压缩入口 |
| `Message.tsx` | 单条消息，聚合 Markdown、思考、工具和产物 |
| `TurnProcess.tsx` | 一个回合里的工具过程折叠面板 |
| `ToolCall.tsx` | 单个工具调用的状态、耗时和输出 |
| `GeneratedArtifactCard.tsx` | 生成文件的预览和下载 |
| `Settings.tsx` | 设置模态框和分区路由 |
| `ModelsConfig.tsx` | 渠道、密钥、模型探测、图片生成和默认上下文 |
| `SessionConfig.tsx` | 归档会话和回收站 |
| `ScheduleTimeline.tsx` | 日程节点、完成反馈和归档 |
| `FigureLibraryPopover.tsx` | 图片素材库的文件夹和图片管理 |
| `FigureFilesPopover.tsx` | 工作区 `figures/` 的产物列表 |
| `WelcomeGuide.tsx` | 首次使用指引 |
| `EmptyState.tsx` | 各智能体的空状态和示例提示词 |
| `Skeleton.tsx` | 启动画面：产品图标、黑色 Morphing Loader、状态文字 |

### 数据流

```text
React renderer
      │ window.unix
      ├─ Electron: preload → ipcRenderer.invoke → src/main → src/core
      └─ Web: bridge.ts → fetch/EventSource → server/index.mjs
                                              → server/core-entry.ts → src/core
```

新增接口时必须同步这些位置：

1. `src/renderer/src/env.d.ts` 的 `window.unix` 类型；
2. `src/preload/index.ts` 的桌面实现；
3. `src/renderer/src/bridge.ts` 的 Web 实现；
4. `src/main/ipc.ts` 或 `src/main/index.ts` 的主进程处理；
5. `server/index.mjs` 的路由；
6. `server/core-entry.ts` 的 core 适配；
7. 对应测试。

只改 renderer 或只改 preload，类型检查可能仍然过，Electron 和 Web 却会有一边坏掉。

## 9. 视觉和样式的约定

样式不是 Tailwind，也没有 CSS Modules 或 styled-components。全部是全局 CSS，入口来自 `main.tsx`，顺序是 `themes.css`、`styles.css`、`layout.css`、`figure-library.css`。

`themes.css` 是生成文件。主题的单一来源是 `src/core/themes.ts`，改完后运行 `scripts/gen-themes.mjs`。不要只改生成物；也不要忘了 `index.html` 里的首帧主题脚本和测试。

主题一共 13 套，另有 `auto` 跟随系统。自定义强调色会经过对比度修正，再派生 `--ds-accent-*` token。字体使用系统字体栈，没有远程 webfont；界面字号、对话宽度和代码字号通过 CSS 变量整体缩放。

常用 token 是 `--ds-text-primary`、`--ds-text-secondary`、`--ds-text-muted`、`--ds-accent` 和 `--text-*`。目前有几个已经确认的漂移：`ContextMeter.tsx` 用了不存在的 `--ds-text-tertiary`，`layout.css` 有一处不存在的 `--font-weight-regular`，`figure-library.css` 硬编码了不少 10px。新 UI 不要再复制这些写法。

响应式断点主要在 1180px 和 860px。桌面窗口最小宽度是 960×640；860px 以下隐藏侧栏的规则主要影响 Web 小窗。topbar 和 sidebar brand 是 Electron 可拖动区域，新增按钮必须确认 `-webkit-app-region: no-drag` 覆盖到它。

`.chat` 要保留 `display: block`。改成 flex column 可能改变滚动原点，导致首条消息看起来丢失，回到底部和 minimap 也会跟着出错。

## 10. 运行、检查和构建

环境要求 Node.js `>=22.19.0`。

```powershell
cd D:\github\unix
npm ci
npm run typecheck
npm test
```

常用命令如下：

| 目的 | 命令 | 说明 |
|---|---|---|
| Electron 开发 | `npm run dev` | 启动桌面窗口 |
| 类型检查 | `npm run typecheck` | 同时检查主进程/renderer 两个 tsconfig |
| 单元与源码检查 | `npm test` | Vitest；真实模型集成测试需要额外密钥 |
| Web 构建后启动 | `npm run web` | 构建 server 和 renderer，启动 `127.0.0.1:5178` |
| Web 热更新后端 | `npm run web:dev` | 构建并启动 API server |
| Web 热更新前端 | `npm run web:ui` | 单独启动 Vite UI，端口 5179，代理到 5178 |
| Web server 构建 | `npm run build:server` | 输出 `server/.build/core.mjs` |
| Web renderer 构建 | `npm run build:web` | 输出 `dist-web/` |
| Electron 构建 | `npm run build` | 当前失败，见下一节 |
| 磁盘预检 | `npm run preflight` | 只检查剩余空间，不跑类型检查或测试 |
| Windows 解包 | `npm run dist:dir` | 构建成功后才可能使用 |
| Windows 安装包 | `npm run dist:win` | NSIS x64，当前未验证 |

真实模型测试可以这样跑，但不要把密钥写进仓库或文档：

```powershell
$env:UNIX_TEST_API_KEY="..."
npm test -- tests/integration-agent.test.ts
```

### 当前构建故障

本次实测 `npm run build` 在 renderer 打包阶段崩溃：

```text
Symbol COMPACT_BUFFER_TOKENS in module src/core/compact.ts is not in any chunk
```

这是 Rolldown 的打包错误，类型检查发现不了。不要靠删掉 `compact.ts` 的导出、降低依赖或关闭安全检查来绕过；先记录完整日志、Node/npm 版本，再定位打包配置或上游问题。只有 `npm run build` 成功后，才谈安装包。

`npm run build:server` 和 `npm run build:web` 目前通过。`npm run web` 可以启动，但 Web 和桌面共用默认数据目录，测试时建议设置 `UNIX_DATA_DIR` 指向临时目录。

## 11. 已知限制和容易踩的坑

### 启动失败会卡在启动画面

`App.tsx` 的启动异步流程如果没有 catch，`setBooting(false)` 就不会执行。用户会一直看到启动画面。以后改 `appInfo`、`agents`、`sessions` 或 bridge 时，先补启动失败的错误提示和重试路径。

### Web 和桌面不完全等价

Web 文件操作发生在运行 server 的电脑上；浏览器拿不到服务器绝对路径之外的文件。Web 默认上下文的保存、日历导出的返回结构和首次图片生成的工作区校验都与桌面有差异。不要把 Web 预览当作桌面安装包的完整验收。

### 归档和删除

会话归档是隐藏，不是删除；回收站保留三天。文件回收站有后端但没有 UI 入口。删除文件后让用户去手工找 `%APPDATA%\UniX\trash` 不是可接受的产品体验，后续可以接回 `StorageConfig.tsx`。

### 自动压缩未接线

`compact.ts` 里有阈值和快速回填保护，但运行时没有自动调用 `decideAutoCompact`。现在只有用户主动压缩。文档和产品文案不要承诺“长对话会自动压缩”。

### 附件、图片和 PPT 的能力边界

能接受文件不等于能读懂所有内容。扫描件、无文本 PDF、解析失败或超过文本预算的附件会留缺口。图片必须配视觉模型。PPTX 目前没有图片插入，不要把图片生成和演示文稿导出说成已经打通。

### 文档陈旧

`README.md`、`docs/PROJECT_STATUS.md`、`docs/KNOWN_LIMITS.md` 和 `docs/USER-GUIDE.md` 里还有“四个智能体”“357/362 项测试”“不能搜索/导出”等旧说法。以本文和当前源码为准。`npm run preflight` 也只检查磁盘，不代表质量门禁。

### 没有端到端质量门禁

现有测试多是单元测试和源码字符串检查，没有真实安装包交互、真实 Provider 全链路、真实图片 API 和多显示器/高 DPI 验收。外部接口失败要把错误呈现清楚，不能把失败当成“模型没有回复”。

## 12. 前端继续开发时的建议

### 新增一个界面功能

先判断它属于现有页面还是独立弹层。把状态放在离使用处最近的组件；只有跨页面共享的状态才应该进 `App.tsx`。`App.tsx` 已经承担了太多流式协调状态，继续往里堆会让会话切换问题更难查。

改会话相关 UI 时，注意 `currentSessionIdRef` 和 `streamingSessionIdRef` 的作用：旧会话的 delta、thinking 和 tool 事件不能写进新会话。流式监听必须在发送前注册，在 `finally` 里注销。

### 新增一个智能体技能

1. 在 `skills/` 新建目录和 `SKILL.md`。
2. 在 `src/core/agents.ts` 的对应 `skills` 数组里加入，顺序会影响提示词。
3. 如果新增工具，先在 `src/core/tools.ts` 实现，再在 `agentTools.ts` 包装，并把工具名加入该智能体的 `tools`。
4. 写测试，至少覆盖技能文件存在、工具白名单和路径边界。

### 改主题或字体

先改 `src/core/themes.ts`，运行主题生成器，再检查 `index.html` 的首帧主题表、`themes.css` 和相关测试。不要把颜色、字号硬编码进组件；用 `--ds-*` 和 `--text-*`。

### 改模型设置

渠道字段的校验在 `src/core/models.ts`，设置读取在 `src/core/settings.ts`，界面在 `ModelsConfig.tsx`。改字段名要同时处理旧 `settings.json` 的兼容，否则升级后用户会看到渠道消失。密钥只通过 `credentialKey` 关联，不要把明文字段加进设置文件。

### 改文件操作

所有路径都要经过工作区边界检查。不要让 renderer 拼接绝对路径后直接读写；不要在 Web 端把文件能力扩展到浏览器本地。删除必须进回收站，写入应使用现有的原子写入逻辑。脚本工具只允许 `.py` 和 `.js`，有超时和输出上限。

### 改视觉

先读 `docs/unix-brand-spec.md` 和现有 token。不要用 `!important` 抢层叠；`layout.css` 里已经有重复选择器，先在文件里搜索同名规则。动效要支持 `prefers-reduced-motion`，表单和对话文本要保留可选中和焦点样式。

## 13. 接手验收清单

### 基础基线

- [ ] 用 Node 22.19 或更高版本执行 `npm ci`。
- [ ] `npm run typecheck` 通过。
- [ ] `npm test` 是 143 个文件、1070 通过、3 跳过；如有变化，记录原因。
- [ ] `npm run build:server` 和 `npm run build:web` 通过。
- [ ] 单独复现并记录 `npm run build` 的 Rolldown 错误。

### 页面和交互

- [ ] `npm run web` 打开首屏，确认产品图标、加载动画、欢迎指引。
- [ ] 1440×900 和 960×640 下检查侧栏、主区、输入栏和弹层。
- [ ] 新建会话、发送、流式输出、停止、重试、复制和压缩。
- [ ] Enter 发送、Shift+Enter 换行，中文输入法候选时不误发。
- [ ] 粘贴文件、拖拽文件、附件超限提示、图片视觉模型提示。
- [ ] 会话搜索跳到命中消息，归档后从主列表消失，回收站能恢复。
- [ ] 切换主题、字号、对话宽度，确认刷新后保留。

### 数据和安全

- [ ] Web 测试用独立 `UNIX_DATA_DIR`，不碰桌面真实会话。
- [ ] 新建一个只用于测试的渠道，确认密钥没有出现在 renderer 存储或日志。
- [ ] 工作区越界、`..`、符号链接和 Web 静态目录穿越仍被拒绝。
- [ ] 删除工作区文件后进入回收站底层目录；不要宣称已有文件回收站 UI。

### 交付

- [ ] 只有 `npm run build` 通过后才运行 `npm run dist:dir`。
- [ ] 检查 `release/win-unpacked/resources/skills/` 是否包含全部 22 个技能。
- [ ] 启动解包后的 `UniX.exe`，检查首屏、模型配置、会话和生成产物。
- [ ] `npm run dist:win` 产物记录大小和 SHA-256，再做安装/启动/卸载测试。
- [ ] 未签名安装包会触发 SmartScreen 未知发布者提示；这是配置事实，不是前端 bug。

## 14. 关键文件和快速定位

| 想改什么 | 先看哪里 |
|---|---|
| 智能体名称、技能、工具权限 | `src/core/agents.ts` |
| 系统提示词拼接 | `src/core/prompt.ts`、`src/core/skillLoader.ts` |
| 会话存储和归档/回收站 | `src/core/session.ts`、`src/core/sessionTypes.ts` |
| 工作区路径边界 | `src/core/paths.ts`、`src/core/workspaceSelection.ts` |
| 工具实现和白名单 | `src/core/tools.ts`、`src/core/agentTools.ts` |
| 模型渠道和协议 | `src/core/models.ts`、`src/main/chat.ts` |
| 凭据 | `src/core/credentials.ts`、`src/main/ipc.ts` |
| 上下文估算和压缩 | `src/core/contextUsage.ts`、`src/core/compact.ts` |
| 图片生成 | `src/core/imageGeneration.ts`、`src/renderer/src/ImageGenerationDialog.tsx` |
| PPTX | `src/core/presentation.ts`、`src/core/presentationExport.ts` |
| 日程 | `src/core/schedule.ts`、`src/renderer/src/ScheduleTimeline.tsx` |
| 主题 | `src/core/themes.ts`、`scripts/gen-themes.mjs`、`src/renderer/src/themes.css` |
| Web API 和 SSE | `server/index.mjs`、`server/core-entry.ts`、`src/renderer/src/bridge.ts` |
| 桌面 IPC | `src/preload/index.ts`、`src/main/ipc.ts` |

## 15. 一句话交接

先把“8 个智能体、22 个技能、本地数据、工具白名单即权限”作为产品事实；把“Web 能跑、Electron 打包待修、旧安装包不可验收”作为工程事实。前端可以继续在现有 `window.unix` 边界上迭代，但每次新增接口都要同时过桌面和 Web 两条链路。
