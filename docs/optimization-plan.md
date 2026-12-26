# UniX 桌面版优化计划（cc-haha 布局移植 + 参赛版视觉接入）

> 状态：**计划文档，本轮不写任何产品代码**。
> 输入：`docs/cc-haha-analysis.md`（t1，1,643 行）、`docs/unix-brand-spec.md`（t2，1,238 行）、`D:\github\unix` 当前工程实测。
> 基线核对（2026-10-22 实测，非引用）：`npx vitest run` = **109 文件 / 786 passed / 1 skipped**；
> `src/renderer/src` 36 文件；`layout.css` **4,913 行**；`themes.css` **855 行 / 726 个 `--ds-*` 定义 / 26 个 `data-theme=` 块（13 套 × 2）/ `--ds-*` 在 layout.css 被引用 589 次**；
> 字号 **14 档**、圆角 **11 档 + full**、行高 **12 档**、字重 **5 档**；`sessions/` 目录当前 **0 个会话文件**。
> 用法：本文档会被反复对照，每一轮开工前先看第一节的边界，收工后更新第七节的轮次状态。

---

## 〇、用户已确认的八条边界（后续每一轮的准绳）

这八条是**约束**，不是建议。任何与本轮结论冲突的改进意见，先改边界，再改计划。

| # | 边界 | 落到计划里的意思 |
|---|---|---|
| 1 | **范围**：先看可移植清单，由用户圈定，不擅自全面对标 | 第六节给出排序清单，**只有用户圈过的项才进第七节的轮次**。未圈定项一律留在"候选池" |
| 2 | **agent 机制**：保留 UniX 当前四个固定 agent，但学习 cc-haha"每个 agent 自由选择 provider"的形式 | agent 仍是内置固定的 4 个；每个 agent 可以独立指向任意渠道（UniX 现状已满足，见 3.2）。**不改成 cc-haha 的"agent 只绑 model"** |
| 3 | **视觉**：字体与组件质感从参赛版 UniX 借，具体搬哪些由实施者判断 | 第五节给出必做项（字体链路）与可选项（组件质感），实施者可在可选项内自行取舍 |
| 4 | **布局**：cc-haha 的布局更成熟，**替换**现有的侧栏/右栏/面板设计 | 第四节是**替换**方案，不是并存。**不保留**当前的 Grid 三列 / 320px 定宽右栏 / 860px 断点隐藏面板 |
| 5 | **数据**：settings.json 与历史会话可以丢，允许一次性迁移，不必保证不丢 | 布局重构可以改数据形状，不必写向后兼容读逻辑。实测 `sessions/` 当前 0 个会话文件，这条代价当前为零。见 8.4 |
| 6 | **本轮只出计划文档，不写代码** | 本文档 + `docs/_work/` 草稿，无产品代码改动 |
| 7 | **必须保留的 UniX 特色**：固定 agent 机制本身——为小白用户预先配置好几个专用助手、内置好提示词、开箱即用。**这是产品灵魂** | 第三节单独成章，并给出 6 条可测的破坏判据（3.5），每轮验收必须过 |
| 8 | **测试**：允许改造过程中测试数短暂下降，但每次改动务必仔细审查 | 786 是基线不是红线；**但任何一轮收工时下降的测试必须逐条列出原因**，见 7.0 的轮次验收模板 |

---

## 一、背景与目标

### 1.1 三份输入各自解决了什么

| 输入 | 回答了什么 | 权威范围 |
|---|---|---|
| t1 `cc-haha-analysis.md` | cc-haha 的**骨架怎么搭、功能怎么分**：布局常量（侧栏 240–480/默认 280、标签条 52px、阅读列 800px、Activity 轨道 340px、工作区 860px）、会话渲染（三形态数据模型 + 两级折叠）、composer 九控件、设置 15 分区、编排四手段 | **功能层与结构层**。行号可核对，可信 |
| t2 `unix-brand-spec.md` | 参赛版 UniX 的**文字质感从哪来**：不是 MiSans/SmileySans（实测未被加载），而是「字体角色栈 + 非整数字重 620/640/720 + 单色纪律」；加完整 token 映射、4 条组件质感公式、禁止倒退 8 条 | **视觉层与 token 层**。已实测核验 |
| 当前工程实测 | UniX 已经**领先**的地方：13 套主题实测 WCAG AAA（实测输出：最低 `zenburn/primary` 7.60:1、正文 `light/primary` 17.40:1）、14 档字号全带 `--font-scale`、命令面板、双层路径边界、11 档圆角 | **基线**。用来看清哪些不能动 |

### 1.2 本轮目标

1. 把两份研究报告**合并成一张可执行的清单**，去重、排序、标来源（t1 / t2）。
2. 把"布局替换"从一句口号变成**逐区域可施工的方案**（第四节）。
3. 把"保留固定 agent 机制"从一句声明变成**可测的破坏判据**（第三节）。
4. 切出人能做完的轮次，每轮有明确验收（第七节）。

### 1.3 本轮不做

- 不写产品代码、不改 CSS、不动 `package.json`。
- 不做组件库安装（t2 §7.2 已论证：21st.dev 80% 是 shadcn + Tailwind，与"手写 CSS 只消费 token"的纪律冲突，**结论是全不装**）。
- 不做多窗口、对话内搜索、会话导出、i18n、IM 接入（t1 §G.9 + 当前 `KNOWN_LIMITS.md` 已明确不做）。

---

## 二、三方现状对比

### 2.1 一句话定位

| | cc-haha 0.7.5 | 参赛版 UniX v0.1.0 | 当前桌面版 UniX |
|---|---|---|---|
| 形态 | Electron 桌面 + Ink CLI 双产品线 | Capacitor 8 移动端（APP） | Electron 44 桌面 |
| 骨架 | flex + 可拖拽宽度 + 叠层保活 | 单列移动壳 + 底部胶囊导航 | CSS Grid 固定三列 |
| 主题 | 6 套（单层 `--cc-*` → `--color-*`） | **1 套**，11 个 token，单色纪律 | **13 套**，每套 ~56 个 `--ds-*`，`color-mix()` 派生 |
| 字号 | 8 级强制刻度（11–26），**有测试锁死** | 无 token，硬编码 10–29 + clamp | 14 档，每档 `calc(Npx * var(--font-scale))` |
| 字体角色 | body / serif / mono | **6 个**（body/mono/display/brand/meta/editorial） | **2 个**（sans/mono）+ display 别名 |
| agent 机制 | 6 个内置 + 用户可定义 + 7 层覆盖链；agent 只存 model id | 无 agent 概念 | **4 个内置固定 agent**，每个带工具白名单 + skill 包；每 agent 可 pin 渠道 |
| 权限 | 六档 PermissionMode + 逐次弹窗 + Diff 预览 | 无 | **工具白名单即权限，无逐次弹窗**（刻意决策） |
| 命令面板 | **没有**（只有 ⌘K 全局搜索模态） | 无 | **有**（`CommandPalette.tsx` + `core/commandSearch.ts` 自研打分器） |
| 消息渲染 | 三形态数据模型 + 两级折叠 + 虚拟化 | 无对话产品面 | 单文件 `Message.tsx` + `TurnProcess` 一级折叠，无虚拟化 |

### 2.2 逐维度对比（决定"搬谁、不搬谁"）

#### A. 布局与面板

| 维度 | cc-haha | 参赛版 UniX | 当前桌面版 | 结论 |
|---|---|---|---|---|
| 外壳 | `app-shell` flex + `min-w-0 flex-1`，侧栏拖拽 240–480/默认 280，折叠 72px rail | 单列 + 底部 5 项胶囊导航 | `.shell` CSS Grid `var(--ds-sidebar-width) 1fr`，侧栏只能折叠到 0 | **换 cc-haha**（用户边界 4） |
| 侧栏宽度真源 | **JS 常量**（`uiStore.ts:30-32`），拖拽期关过渡 | 无 | CSS `--ds-sidebar-width: clamp(240px, 275px, min(520px, calc(100vw - 320px)))` | **换**：改成 `--ds-sidebar-width` 由 JS 写入 + 拖拽 handle |
| 内容区 | 52px 标签条（`TabBar`，标签 28px chip，刻意无 `border-b`）+ `ContentRouter` **保活叠层**（`opacity-0 + pointer-events-none + inert`，不卸载） | 无 | 无标签条；`.chat` 直接渲染，切助手时 `key={activeId}` **强制重挂载** | **换**（第四节的 B 区） |
| 右侧 | 三种互斥物：工作区面板（`hidden/split/full`，至少给会话列留 401px）+ Activity 轨道（340px）+ 底部终端 | 无 | `WorkPanel` 固定 320px，`max-width:1180px` 时 `display:none` **功能直接消失** | **换**（B 区 C 区） |
| 阅读列 | `--chat-content-max-width: 800px`，正文 15px / 行高 1.7 | 无 | `--ds-chat-max-width: 760px` | **换成 800px**（低成本、观感直接对齐） |
| 空态 | `EmptySession` 与 `ChatInput` **共用同一张卡片几何**（`p-2` + `radius-xl`） | 有 hero 页 | `EmptyState.tsx` 有 hero + 3 条 starter，但**发出去后宽高跳变** | **换**：这是 cc-haha 最值得抄的一条（见 D 区） |

#### B. 对话渲染

| 维度 | cc-haha | 当前桌面版 | 结论 |
|---|---|---|---|
| 消息形态 | 三种：协议层 20+ 帧 / 存储层 12 种 `UIMessage` / 渲染层 `RenderItem` | `StoredMessage` 只有 `{role, text}` | **不换数据模型**（要改 `core/session.ts`，收益低于成本）。只借渲染聚合 |
| 工具折叠 | 两级：`ActivityGroup`（一行 28px 摘要）+ `ToolCallBlock`（按工具族分流） | 两级：`TurnProcess`（`"6 个步骤 · 2 次写入"`）+ `ToolCall`（单条，14 行预览） | **二级已存在**，只差**一级摘要按工具族分类** + 按族分流的结果渲染 |
| 摘要措辞 | `思考 2 次 · 读取 3 个文件 · 运行 1 条命令` | `6 个步骤 · 2 次写入 · 1 个失败` | **换 cc-haha 的分类摘要**（P1-2，投入产出比最高） |
| 动词来源 | `TOOL_VERB_KEYS` + `TOOL_VERBS` + 26 条 i18n 三层 | `ToolCall.tsx:30-39` 一个 `LABEL` 表 + `TurnProcess.summariseCalls` | **收敛成 `core/toolDisplay.ts` 单一来源** |
| 用户消息 | 按字面渲染不解析 Markdown；气泡 `max-w-[82%]` | 纯文本（`Message.tsx:11-13` 注释已论证）；**不用气泡** | **保持现状**（t2 §7.3-B 已裁定气泡整类不采用） |
| 长对话 | 120 项 / 12 万字符触发虚拟化，spacer 按 800px 分块 | 无虚拟化（`messages.map`） | **延后**（P3）。当前 `sessions/` 0 文件，不是阻塞项 |
| 权限卡 / 提问卡 | 卡片形态 + 已响应折叠成一行 9px | **无对应物**（白名单即权限） | **只吸收形态**（P3-5），不吸收流程 |

#### C. 主题与视觉

| 维度 | 参赛版 UniX | 当前桌面版 | 结论 |
|---|---|---|---|
| 主题数 | 1 套、11 个 token、单色（`--ink` 近黑） | 13 套、每套 ~56 个 `--ds-*`、`color-mix()` 派生 | **桌面版全面胜出**，进禁止倒退 D-01 |
| 字体角色 | body / mono / display / **brand** / **meta** / editorial | sans / mono / display(别名) | **补 brand / meta 两槽**（P0-2） |
| 真实可变字体 | `@fontsource-variable/noto-sans-sc` + `roboto-flex` | **无**（`--font-sans` 首位 `"Noto Sans SC"` 是系统字体名，Windows 未装 → 回退 Microsoft YaHei UI，只有 400/700） | **必须补**（P0-1，前置阻塞） |
| 非整数字重 | 720 / 640 / 620 / 540 / 520 | 400 / 500 / 520 / 560 / 600 | **补 620 / 640 / 720**（P0-3），但**前提是 P0-1 完成**，否则静默失效 |
| 字号 | 硬编码 10–29 + clamp | 14 档全带 `--font-scale` | **禁止倒退** D-02 |
| 圆角 | 1 个 `--radius: 18px` + 13 处硬编码（同一种"卡片"出现 14/15/16/18 四种） | 11 档 + full + round | **禁止倒退** D-04 |
| 组件质感 | 卡片 hover 上浮 1–2px + 阴影；按钮 `:active scale(0.98)`；输入框 focus 3px 同色光晕 | 卡片 hover 只改 border；按钮无按压反馈；输入框只有 border 变色 | **可借**（P1-3 / P1-4 / P1-5） |
| 特殊组件 | `comic-text` / `text-scramble` / `Variable_Font_Hover` / `notification-list` / `WavesBackground` | 无 | `notification-list` 值得写（P2-1），其余三项只取技巧，`WavesBackground` 不碰 |

#### D. 能力面

| 维度 | cc-haha | 当前桌面版 | 结论 |
|---|---|---|---|
| Provider 体系 | `SavedProvider` + `ModelMapping{main,fable,haiku,sonnet,opus}` + `requestCompatibility` 旋钮 + 4 个官方账号 + 拉取模型 | `Channel`{presetId, baseUrl, apiFormat, **auth**, model, visionModel, knownModels, image, notes} + 10 个预设 + 每个渠道独立 credentialKey | **UniX 已有更实用的等价物**（`core/models.ts:81-106`），只是缺"槽位映射"。**待用户确认**是否需要（见 6.2 说明） |
| agent ↔ provider | agent 只存 model id，provider 会话级 | agent 通过 `agentChannels: Record<agentId, channelId>` **直接 pin 渠道**（`core/settings.ts:35`），渠道里含 provider + model | **保留 UniX 现状**，见 3.2 |
| 编排 | Subagent / Agent Teams / 委派 / Worktree 四手段 | 无（单 agent 单会话） | **不搬**（t1 §G.9：1280px 画布与四个固定 agent 不匹配） |
| 设置页 | 15 分区 + 5 件骨架 + 强制 token 测试 | 4 分区（general / models / appearance / storage）+ `SettingsUi.tsx` 251 行原语 | **借骨架 + 借设计系统测试**（P1-6 / P2-2），**不扩分区数** |
| 快捷键 | 全局 6 / 工作区 10 / 可配置层（桌面未接） | Ctrl+K / Ctrl+, / Ctrl+N / Ctrl+Shift+B / Ctrl+B / Esc | **保持**，新增键位只在布局轮次里补 |
| 命令面板 | 无 | **有** | **禁止倒退 D-09** |

### 2.3 结论：谁搬谁

```
cc-haha  → 搬「结构」：外壳/侧栏/标签条/右栏三态/阅读列宽/composer 卡片几何/工具族摘要
参赛版    → 搬「字面」：字体链路（变量字体 + 角色栈 + 非整数字重）/ 4 条组件质感公式
当前工程  → 守「底子」：13 套主题 / 14 档字号 / 11 档圆角 / 命令面板 / 权限模型 / 固定 agent
```

一句话：**外壳学 cc-haha，字面学参赛版，地基不动。**

---

## 三、要保留的 UniX 特色：固定 agent 机制

这一章是产品的**灵魂条款**。任何改造如果让下面任何一条变差，该改造作废。

### 3.1 现状：它到底是什么

四个内置 agent，写在代码里（`src/core/agents.ts:42-87`），不是用户可编辑的数据：

| id | 名字 | 工具白名单 | 写入根 | skill 包（有序拼接进系统提示词） | 需要视觉 |
|---|---|---|---|---|---|
| `humanize` | 自然润色 | `read` | — | `humanize-zh`, `tone-academic` | 否 |
| `figure` | 科研绘图 | `read, ls, write, bash:python` | `figures` | `figure-design`, `mpl-style`, `cjk-font` | **是** |
| `files` | 资料整理 | `read, ls, write, edit, delete, find, grep` | `.` | `file-triage`, `naming-convention` | 否 |
| `schedule` | 日程编排 | `read, ls, write` | `calendar` | `schedule-parse`, `ics-export` | 否 |

三条机制属性，缺一条产品就变味：

1. **agent 是固定枚举**。`AgentId` 是字面量联合类型，`isValidAgentId()` 做收敛（`agents.ts:90-92`）。用户不能新增第五个助手，也不能删掉现有四个——这是"开箱即用"的前提：新人打开就有四个能干活的帮手，而不是一张空白的"创建你的助手"表单。
2. **提示词是预先写好的资产，不是用户填的表单**。9 个 `skills/<id>/SKILL.md`（`docs/SKILLS.md`）随安装包以 `extraResources` 落到 `resources/skills/`，不打进 asar，开箱即用且允许现场替换。四个 agent 的系统提示词 = "你是 UniX 的「X」助手" + 该 agent 的 skill 全文（顺序即优先级）+ 工具清单（`docs/SKILLS.md:43-58`）。
3. **权限 = 工具白名单 = 用户选的 agent**。用户选"科研绘图"，就不会被问"要不要允许删除文件"，因为 `delete` 根本不在这个 agent 的上下文里（`core/capability.ts:1-7` 注释明写：未声明的工具"never shown to the model at all"）。**这是刻意的产品决策**，不是简化。

### 3.2 agent 与 provider 的关系：UniX 现状 vs cc-haha，以及为什么保留现状

**cc-haha 的实际做法**（t1 §G.8，源码实测）：**agent 只保存 model id，不绑定 provider**；provider 是**会话级**运行时选择（`sessionRuntimeStore` 的 `RuntimeSelection{providerId, modelId, effortLevel}`）。i18n 原文：「Agent 配置只保存模型 ID，不绑定 Provider；运行时使用会话当前的 Provider」。所以：换渠道 = 换 provider，**所有 agent 跟着走**；换 agent ≠ 换 provider。

**UniX 的实际做法**（`core/settings.ts:29-35` + `core/models.ts:346-351`）：

```ts
agentChannels: Record<string, string>   // agent id → channel id
resolveChannel(config, preferred)       // preferred(agent 指定) ?? activeId(全局默认)
```

而 UniX 的 `Channel` **同时含 provider 与 model**（`baseUrl + apiFormat + auth + model`）。所以 UniX 的绑定粒度是"**agent → 一整套渠道（provider + model）**"，比 cc-haha 的"agent → model，provider 由会话定"**更细**。

**裁决：保留 UniX 现状，不改成 cc-haha 的形式。** 三条理由：

1. **对小白用户更直观**。"科研绘图助手用 DeepSeek 的 `deepseek-chat`，润色助手用 Kimi"这件事，在 UniX 里是一次点击勾选（`ModelsConfig.tsx:528-550` 的 `mdl-agent-chip`）；在 cc-haha 里要先切会话 provider、再改 agent model，两处联动。用户边界 7 要的正是"开箱即用"，UniX 的形态更贴。
2. **现状已是超集**。cc-haha 能表达的配置（"这个 agent 用 haiku"）在 UniX 里同样能表达（"这个 agent pin 到那个渠道，该渠道的 model 就是 haiku"）。反向不成立，但我们不需要反向。
3. **改动成本与风险不成比例**。要改成"agent 只存 model"，必须把 `Channel` 拆成 `Provider` + `Model` 两个实体，触及 `models.ts / settings.ts / credentials.ts / chat.ts / ModelsConfig.tsx / ChannelPicker.tsx` 六处以上，且会**削弱**用户边界 7。

**边界 2 的正确读法**（写清楚，避免下游做错）：
- ✅ 保留：四个 agent 固定不变。
- ✅ 保留：每个 agent 可以独立指向任意渠道（现状已满足）。
- ❌ 不做：把 agent 的绑定降级成"只绑 model"。
- ❌ 不做：引入"会话级 provider 选择器"来替代 agent 级绑定。
- ⚠️ **可选的增量（待用户确认）**：给 `Channel` 增加 `ModelMapping` 槽位（`main / fast / vision`），让"同一个渠道下，不同 agent 用不同 model"成为可能。这属于**扩大**而非削弱现有机制，但会动 `settings.json` 形状，需要用户点头。见 6.2。

### 3.3 改造中怎么不被破坏：五条硬规则

| # | 规则 | 违反的后果 | 怎么守住 |
|---|---|---|---|
| R-1 | **`AGENTS` 数组永远是代码，不是数据** | 一旦 agent 变成用户可增删的记录，"开箱即用"退化成"先配一个助手" | 布局/视觉改造**不得触碰** `src/core/agents.ts`；出现"新增助手""管理助手"入口即为违规 |
| R-2 | **工具白名单只增不减、只按 agent 隔离** | 给所有 agent 同一套工具 = 取消分工，等于把四个专用助手变成一个通用聊天框 | 任何新工具必须先决定它属于哪个 agent；`tests/capability.test.ts` + `tests/agents.test.ts` 必须继续绿 |
| R-3 | **skill 正文必须在系统提示词里，且顺序有意义** | 把 skill 变成"用户点开才注入"的开关，会让默认行为退化 | `core/prompt.ts` + `core/skillLoader.ts` 不动；`tests/prompt-integrity.test.ts` + `tests/skills.test.ts` 必须继续绿 |
| R-4 | **不引入逐次权限弹窗** | 训练用户无脑点"允许"，白名单的意义崩塌 | cc-haha 的 `PermissionDialog` **只取"已响应折叠成一行"的形态**，不取批准流程（t1 §G.5） |
| R-5 | **agent 的名字/tagline/可用工具必须在新界面上第一眼可见** | 布局重构把"这个助手能干什么"藏进二级页面，用户就不知道选哪个 | 见 3.4 的信息位置约定 |

### 3.4 新界面上"固定 agent"必须出现的位置

布局替换（第四节）后，这四处**必须**保留 agent 的可辨识性：

| 位置 | 现在（实测） | 替换后要求 |
|---|---|---|
| 侧栏 | `AgentSessionTree`：会话按 agent 分组嵌套（`App.tsx:676-704`） | **保留"按 agent 分组"这一层**。cc-haha 是扁平六档时间分组，**不采用**，因为"我上次跟这个助手做到哪"才是本产品的真实问题 |
| 顶栏 | `.topbar-title` 显示当前 agent 名（`App.tsx:740`） | 保留，并补 tagline |
| 空态 hero | `EmptyState`：agent 标题 + 3 条 starter + 工具列表（`EmptyState.tsx:15-48, 108-110`） | 保留三件，starter 换成 cc-haha 卡片几何（D 区） |
| composer | 当前**不显示 agent** | **建议**在能力抽屉里加"当前助手"项（P2-3），让换 agent 不必回侧栏。**待用户确认**是否必需 |

### 3.5 六条可测的破坏判据（每轮验收必过）

把"灵魂没被破坏"变成可以逐条打勾的东西：

- [ ] **B-1** 全新安装、未配置任何渠道时，侧栏仍列出 4 个助手，名字与 tagline 完整。
- [ ] **B-2** 4 个助手的工具白名单与 `agents.ts` 完全一致（`tests/agents.test.ts` 断言）。
- [ ] **B-3** 每个 agent 的系统提示词都包含自己全部 skill 的正文（`tests/prompt-integrity.test.ts` 断言）。
- [ ] **B-4** 界面中不存在"新增助手 / 删除助手 / 编辑助手提示词"入口。
- [ ] **B-5** 界面中不存在"允许这次操作？"式的逐次确认弹窗。
- [ ] **B-6** 换 agent 后，新会话的默认渠道解析顺序仍是 `agentChannels[id] ?? activeChannelId`（`core/models.ts:346-351`）。

---

## 四、布局替换方案（cc-haha 骨架 → 当前工程，逐区域）

> 用户边界 4：**替换**，不是并存。当前 Grid 三列、320px 定宽右栏、1180px 断点隐藏面板——全部淘汰。

### 4.0 当前骨架实测（替换的对象）

```css
/* layout.css:22-44，实测原文 */
.shell { display: grid; grid-template-columns: var(--ds-sidebar-width) 1fr; height: 100%; }
.shell.sidebar-collapsed { grid-template-columns: 0 1fr; }
.shell.panel-open { grid-template-columns: var(--ds-sidebar-width) 1fr 320px; }
@media (max-width: 1180px) { .shell.panel-open .workpanel { display: none; } }   /* 功能直接消失 */
@media (max-width: 860px)  { .shell { grid-template-columns: 0 1fr; } .sidebar { display: none; } }
```

```tsx
/* App.tsx:586-907，实测结构 */
<div class="shell">
  <aside class="sidebar">  brand row / cell toolbar / search / AgentSessionTree / foot  </aside>
  <main class="main">      topbar / (chat + Minimap) / Composer                     </main>
  {panelOpen && <WorkPanel />}      // Grid 第三列
  <Toasts /> <CommandPalette /> <Settings />
</div>
```

四个病灶：
1. **侧栏只有 0 或默认宽**，没有中间态，用户没法按自己屏幕调。
2. **右栏是固定 320px 的第三列**，宽度不可调、内容不可切。
3. **`max-width: 1180px` 时 WorkPanel 直接 `display:none`**——窄窗口下功能不可达（t2 §7.3-E 也点出了这个真实缺口）。
4. **切 agent 时 `<section className="chat" key={activeId}> `（`App.tsx:777`）强制重挂载**，滚动位置、草稿、已加载历史全部丢失。

### 4.1 目标骨架

```
┌──────────────┬───────────────────────────────────────────────────────────────┐
│              │  TabBar  52px   ← 会话标签（28px chip），无 border-b           │
│              ├───────────────────────────────────────────┬───────────────────┤
│  A 侧栏      │  C 会话列                                  │  D 右区（三选一）  │
│  flex        │  ┌─────────────────────────────────────┐   │                   │
│  240–480     │  │ Header：标题 15px + 元信息一行        │   │  D1 工作区 split  │
│  默认 280    │  ├─────────────────────────────────────┤   │     min 420       │
│  折叠 72     │  │ Transcript 阅读列 max 800px          │   │     default 860   │
│              │  │  （消息 + TurnProcess 两级折叠）      │   │  D2 工作区 full   │
│  ├ 品牌行    │  ├─────────────────────────────────────┤   │     （会话列隐藏  │
│  ├ 导航区    │  │ Composer 卡片 p-2 + radius-xl        │   │      不卸载）     │
│  ├ 搜索      │  └─────────────────────────────────────┘   │  D3 Activity 轨道 │
│  ├ 会话区    │                                            │     340px 悬浮    │
│  └ 底部 dock │                                            │                   │
└──────────────┴───────────────────────────────────────────┴───────────────────┘
```

### 4.2 逐区域替换表

| 区 | 替换成什么 | 具体常量（来自 cc-haha 实测） | 改哪些文件 | 阶段 |
|---|---|---|---|---|
| **A 侧栏** | Grid 第一列 → flex 兄弟；窄拖拽 handle | 最小 **240** / 最大 **480** / 默认 **280**；折叠态 **72**（rail）；拖拽期关过渡；`main` 必须 `min-w-0` 否则长标题撑出横向滚动 | `layout.css`（`.shell` `.sidebar`）、`App.tsx`、新增 `useSidebarResize` | 布局 1 |
| **A-2 侧栏内容** | 保留 `AgentSessionTree`（按 agent 分组），**不换成** cc-haha 的六档时间分组 | 折叠态文案必须同时 `aria-hidden` + `tabIndex={-1}`，否则读屏念出看不见的按钮 | `AgentSessionTree.tsx`、`layout.css` | 布局 1 |
| **B 标签条** | 新增 52px `TabBar` | 高 **52px**；底色用侧栏同色；**刻意无 `border-b`**（选中标签下缘直连内容）；chip **28px 高**、`min-w-[112px] max-w-[200px]`；三档用 `box-shadow` 描边**不用 `border`**（切换档位文字不位移） | 新增 `TabBar.tsx` + `tabChip` 常量、`layout.css`、`App.tsx` | 布局 2 |
| **B-2 内容路由** | 新增 `ContentRouter` 保活叠层 | 会话面板**始终渲染**，不可见时 `opacity-0 + pointer-events-none + inert`，**不用 `display:none`**（要用它保留滚动位置/已测量行高/草稿）；`retainedSessionId` 让切到设置再切回不重拉历史 | 新增 `ContentRouter.tsx`、`App.tsx` | 布局 2 |
| **C 会话列** | 阅读列宽 **800px**（现 760） | `--chat-content-max-width: 800px`；正文 15px / 行高 1.7（与现 `--text-base-plus` + `--leading-chat` 接近，微调） | `themes.ts` + 重新生成 `themes.css` | 布局 1（一行） |
| **C-2 会话头** | 新增 `SessionChatHeader`：标题 15px semibold + 一行元信息（竖线/圆点分隔的候选数组，空则跳过） | 顺序：项目名 → 分支 → 运行中脉冲 → worktree → token 数 → 最后更新 → 消息数；分隔符 `3×3px` 圆点 | 新增 `SessionChatHeader.tsx`、`layout.css` | 布局 2 |
| **D 右区** | 三种**互斥**形态，不是"一个 320px 面板" | D1 split：`min 420 / default 860 / max 1120`，**至少给会话列留 401px**；D2 full：会话列**隐藏不卸载**；D3 Activity 轨道 `340px`、`max-h min(620px, 100%-80px)`、z 用 **scrim(40)** 而非 dialog；打开 D1 时强制关 D3（抢同一块空间） | 新增`SessionSurface` 插槽组件、重写 `WorkPanel` 为 `WorkspaceSurface`、`layout.css` | 布局 3 |
| **E 空态** | `EmptyState` 与 `Composer` **共用同一张卡片几何** | 外壳 `p-2`(8px) 恒定 + `radius-xl` + `overflow-visible`；hero 态 `max-w-3xl`(768)，普通态 800；上方最后 28px 正文用 `mask`/渐隐过渡 | `Composer.tsx`、`EmptyState.tsx`、`layout.css` | 布局 2 |
| **F 顶栏** | 保留 `topbar`，但把面板开关改成右区三态切换 | 三键：隐藏 / split / full | `App.tsx`、`Icons.tsx` | 布局 3 |

### 4.3 三处必须保留的 UniX 特性（替换时不能一起换掉）

| 特性 | 为什么必须保留 | 融合方式 |
|---|---|---|
| **小地图 `Minimap`**（右侧锚点 + 高斯鱼眼） | 移植自 `dsh-conversation-minimap`（MIT），cc-haha **没有** | 挂在会话列右侧，与阅读列 800px 共存；锚点仍来自 `data-anchor-id`（`Message.tsx:69`） |
| **命令面板 `CommandPalette`**（Ctrl+K） | cc-haha 全项目 0 命中（t1 §E.12 实测） | 不动；新增的"右区三态切换""展开某助手"应补成 palette 命令 |
| **侧栏按 agent 分组** | 固定 agent 机制的外化（R-1 / 3.4） | 保留 `AgentSessionTree`，只改它外层容器从 Grid 边变成 flex 边 |

### 4.4 分步施工（避免一次性大爆炸）

布局是**风险最高**的一项（`.shell` 的列定义被 `layout.css` 里多条规则依赖）。**分三次做，每步单独可回滚**：

1. **布局 1（低风险，1 天）**：`.shell` 保持 Grid，但列宽改成 CSS 变量 + 拖拽 handle；阅读列 760 → 800。**不动右栏、不动内容路由。**
   验收：拖拽 240–480 生效、双击 handle 复位 280、`Ctrl+B` 折叠到 72 而非 0、窗口缩到 860 时侧栏变成 rail 而不是消失。
2. **布局 2（中风险，2–3 天）**：`Grid` → `flex`；新增 `TabBar` + `ContentRouter` 保活叠层；`EmptyState` 与 `Composer` 对齐卡片几何；新增 `SessionChatHeader`。
   验收：切标签不重挂载会话（滚动位置保持）、切设置再切回不重拉历史、空态发第一条消息时 composer **不位移**（用几何快照对比）。
3. **布局 3（中高风险，2–3 天）**：右区三态 + Activity 轨道。
   验收：split 下会话列 ≥ 401px；full 时会话列隐藏但状态不丢；窄窗口下右栏变成 overlay/sheet **而不是 `display:none`**。

### 4.5 布局替换的"红线"

- **禁止**在同一分支同时做布局 2 和布局 3。保活叠层和新右区都改 `App.tsx` 的同一段渲染树，同时改会无法定位回归。
- **禁止**保留旧的 `.shell.panel-open` 规则做兼容。用户边界 5 已允许丢数据，不必背兼容包袱。
- **禁止**把 `Minimap` 与命令面板顺手"统一"。见 5.3 禁止倒退 D-09 / D-10。


---

## 五、字体与视觉接入方案

> 用户边界 3：字体与组件质感从参赛版 UniX 借，**具体搬哪些由实施者判断**。
> 本章分两档：**5.1 必做**（不做则后续所有字重编排是空写）、**5.2 可选**（实施者判断）。

### 5.1 必做：字体链路（四步，顺序不能换）

#### 5.1.1 为什么要做——当前的真实缺陷（实测）

`src/renderer/src/themes.css:9`：

```css
--font-sans: "Noto Sans SC", "MiSans", "Avenir Next", -apple-system, BlinkMacSystemFont, ...
```

`"Noto Sans SC"` 是**系统字体名**，Windows 默认未安装 → 整条链回退到 `Microsoft YaHei UI`，**只有 400 / 700 两个真实字重**。
后果：`themes.css:32-35` 已经声明了 `--font-weight-medium-plus: 520` / `--font-weight-strong: 560`，**这两个值现在都在被浏览器舍入或合成**。
也就是说：UniX 已经有非整数字重 token，但它们**事实上不生效**。参赛版的 620/640/720 之所以好看，是因为它真的加载了变量字体。

**这不是"要不要学参赛版"的问题，是修一个已经存在的 bug。**

#### 5.1.2 四步落地

| 步 | 做什么 | 改哪些文件 | 关键细节 |
|---|---|---|---|
| 1 | 装变量字体 | `package.json` | `npm i @fontsource-variable/noto-sans-sc`。**不要**打包 MiSans（5.0MB，安装包 +2.8MB，且参赛版自己都没用它） |
| 2 | 引入字体 CSS | `src/renderer/src/main.tsx` | `import "@fontsource-variable/noto-sans-sc/wght.css";` **必须放在 `./themes.css` 之前**。当前 `main.tsx` 的 import 顺序是 themes → styles → layout |
| 3 | 改栈首位 | `src/core/themes.ts` 的 `FONT_STACK.sans[0]` | `"Noto Sans SC"` → `"Noto Sans SC Variable"`（`@fontsource` 注册的族名带空格和 Variable 后缀）。**改 themes.ts 后必须重新生成 themes.css，禁止手改 themes.css** |
| 4 | 补 CSP | `src/renderer/index.html:8` | 当前 `font-src 'self' data:`。`file://` 下 `'self'` 是否覆盖同目录资源取决于 Chromium 版本 → **显式加 `file:`** |

**Electron 坑（t2 §1.4，会直接 404）**：字体**不能**放 `src/renderer/public/`。Vite 会把 `public/` 原样复制到 `out/renderer/` 并用**根绝对路径** `/fonts/x.woff2` 引用，而 `file://` 下根绝对路径解析到磁盘根 → 404。
必须走 `src/assets/` 由 Vite 打包（产出带 hash 的相对 URL）。**实测 `electron-builder.yml` 的 `files: ["out/**/*"]` 已覆盖，无需改动。**
用 `@fontsource` 时这条自动满足（包内 CSS 的 `url()` 是相对路径，Vite 会 emit 到 `out/renderer/assets/`）。

#### 5.1.3 验收（可执行）

1. `npm test` 全绿（786 + 新增项）。
2. DevTools：`document.fonts.check('620 14px "Noto Sans SC Variable"')` → `true`。
3. 任一中文元素 Computed 的 `font-family` 首位是 `"Noto Sans SC Variable"`，Rendered Fonts 面板显示命中的是它而**不是** `Microsoft YaHei UI`。
4. `npm run build` 后 `out/renderer/assets/` 下有 `.woff2` 分片。
5. 打包版（`dist:dir`）启动后同一检查仍成立——**file:// 场景必须单独验一次**，这是坑所在。

### 5.2 必做：字体角色与字重 token

| 项 | 内容 | 改哪些文件 |
|---|---|---|
| `--font-brand` | 新槽：`"MiSans", "Noto Sans SC Variable", "Avenir Next", -apple-system, "PingFang SC", "Microsoft YaHei UI", "Segoe UI", system-ui, sans-serif` | `themes.ts` `FONT_STACK.brand` → 重新生成 |
| `--font-meta` | 新槽：`ui-monospace, "Cascadia Mono", "SFMono-Regular", Consolas, "Noto Sans SC Variable", monospace` | `themes.ts` `FONT_STACK.meta` → 重新生成 |
| `--font-weight-title` | `620`（卡片/区块标题） | `themes.ts` + 重新生成 |
| `--font-weight-heading` | `640`（页面 h1） | 同上 |
| `--font-weight-brand` | `720`（品牌字 / Splash） | 同上 |

**硬规则（t2 结论 C，违反即做错）**：`--font-brand` / `--font-meta` / `--font-display` 三槽**只允许用于拉丁字符与数字**（品牌字、eyebrow、计数、时间、路径、模型名、代码）。**任何含中文的标题一律走 `--font-sans`**——mono 栈没有 CJK 字形，中文会逐字回退到栈内倒数第二位的 Noto Sans SC，字距作用在回退字体上，看起来和旁边不是一套。

**已存在的一处违规，顺手修**：`layout.css:91` 的 `.sidebar-label` 用 `--font-mono`，英文区标签（`SESSIONS`/`AGENTS`）正确；但日期分组标签是中文（"今天""更早"），整行回退。改法：日期分组标签改用 `--font-sans` + `letter-spacing: 0.04em`，不要复用 `.sidebar-label`。（`layout.css:188-202` 的注释已承认这个问题。）

### 5.3 可选：组件质感（实施者判断，四条公式）

参赛版可搬的只有四条公式，全部是 **"参赛版手法 → 桌面版 token"**，不是照抄数值。

| # | 公式 | 当前桌面版差距 | 成本 | 建议 |
|---|---|---|---|---|
| V-1 | **卡片 hover 上浮 + 柔和阴影**：静态近乎无阴影，hover 才升到 `0 10px 28px rgba(0,0,0,.08)`，上浮 **1–2px**（1px = 被指尖轻触，4px = 跳起来） | `.mdl-card:hover` 只改 border 颜色 | S / 40min（含新 token `--ds-shadow-card-hover`，**深色 7 套置 `none`**） | **做**。t2 列为最高性价比的一条 |
| V-2 | **按钮按压反馈**：所有按钮 `:active { transform: scale(0.98) }` | 完全没有按压反馈 | S / 30min（3 组选择器 + reduced-motion 关掉） | **做**。纯视觉，零风险 |
| V-3 | **输入框 focus 光晕**：边框变深 + `box-shadow: 0 0 0 3px` 同色低透明；**不是蓝框** | `.settings-input:focus` 只有 border 变色 | S / 20min | **做**，但**只给小输入框**（`.settings-input` / `.sidebar-search-input`）。**禁止**动 `.composer-field`——大输入区加 accent 环会太响 |
| V-4 | **弹层入场**：`translateY(18px) → 0` + opacity，240ms | 设置对话框无动画 | S / 20min | **做** |

**明确不搬的视觉项**（t2 已逐项裁定，本节直接引用，不再重开讨论）：

| 项 | 结论 | 依据 |
|---|---|---|
| `comic-text` | 不移植 | 波点填充 + 描边 + 错位投影是漫画/潮牌语言；硬编码 `#EF4444/#FACC15` 不进主题系统（13 套里 12 套不协调）；参赛版里 0 处业务使用 |
| `text-scramble` 组件 | 只取**「隐形真字占位」**CSS 技巧（`inline-grid` 两层同格，真字 `visibility:hidden` 撑宽），用于流式光标不推动行尾。约 15 行 CSS，0 依赖 | 逐字乱码是流式输出的廉价替代品，与真流式打架 |
| `Variable_Font_Hover` 组件 | 只取两条规则：**CJK 无 `slnt` 轴 → 用 `skewX` 降级**、**容器钉死最重字重宽度**（否则 hover 时行宽跳动） | 依赖 `motion 14.3.0`，本项目无此依赖；为一个 hover 效果引大依赖不划算 |
| `notification-list` | **值得重写**（见第六节 P2-1），只借结构与状态机，视觉全部重来 | 桌面版缺"持久化 + 可回看 + 可清除"的消息中心；`Toast` 只能瞬时 |
| `WavesBackground` | **不移植**（用户已明确不要） | 性能（抢 GPU 导致流式掉帧）/ 对比度随背景变化不可控 / 与"安静无装饰"气质相反 / 4 色硬编码无法进 `color-mix` 派生链 / WebGL 失败时无降级 |

### 5.4 禁止倒退项（合并 t2 的 D-01～D-08 + t1 的两条反向发现）

**总纲**：桌面版的设计系统底子比参赛版强一个数量级。移植方向只能是「**参赛版的手法 → 桌面版的 token**」，**绝不能**反过来把桌面版的 token 体系降级成参赛版的硬编码模式。

> 数字已实测核对：主题 13 套、字号 14 档、行高 12 档、圆角 11 档 + full、字重 5 档、动效 6 个 token、几何 4 个具名 token（`--ds-control-size`/`--ds-toolbar-height`/`--ds-chat-max-width`/`--ds-sidebar-width`）、`themes.css` 726 个 `--ds-*` 定义、`layout.css` 589 处 `--ds-*` 引用。

| 编号 | 区域 | 桌面版现状 | 核心优势 | **施工红线** |
|---|---|---|---|---|
| **D-01** | 主题系统 | 13 套 × 每套 ~56 个 `--ds-*`，`color-mix(in oklab, ...)` 派生；实测最低正文对比度 `zenburn` 7.60:1，全部超 WCAG AAA | 参赛版单主题写死 11 token，无切换能力 | 不写十六进制色值；新语义色必须补全 **13 个主题块**（只补 light/dark 会让其余 11 套静默出错）；`contrast-light`/`contrast-dark` 必须单独目视 |
| **D-02** | 字号阶梯 | 14 档 `--text-3xs`(10.5) → `--text-2xl`(28)，**每档都写 `calc(Npx * var(--font-scale))`** | 参赛版硬编码 10–29 + clamp，无缩放 | 新字号必须带 `--font-scale`；不许新建裸 px 字号 |
| **D-03** | 行高阶梯 | 12 档语义命名（`none/heading/tighter/tight/compact/compact-plus/normal/body/relaxed/chat/prose/row`） | 参赛版无 token，1.4–1.8 散落，同页不一致 | 裸 `line-height: 1.7` 向最近 token 收敛；`--leading-row` 同时驱动 `--ds-field-height`，改它先搜引用 |
| **D-04** | 圆角阶梯 | 11 档连续阶梯 + `full` + `round` | 参赛版 1 个 `--radius:18px` + 13 处硬编码（"卡片"出现 14/15/16/18 四种） | 非阶梯值向最近档收敛；要更圆就**统一上调 token**，不给单组件写 22px |
| **D-05** | 选中/复制契约 | 全局 `user-select:none` + 文档区 opt-in + 控件区强制 `none`（`styles.css:66-86`） | 参赛版完全没有，移动端不需要 | 新增"像文档"的区域（消息体/代码块/工具输出）**必须**加进 opt-in 列表；新增"像控件"的区域不要继承 `text` |
| **D-06** | 滚动条 | 6px 无轨，静止完全透明，hover/focus/`[data-scrolling]` 才显形（`styles.css:127-145`） | 参赛版用系统默认，深色主题下是永久白色接缝 | **禁止**组件内覆盖 `::-webkit-scrollbar`；不要 `display:none` |
| **D-07** | 滚动边缘渐隐 | `@property` + 滚动驱动动画 + `mask-image`，零 JS 零重渲染（`styles.css:166-226`） | 参赛版裁切是硬边 | 新滚动容器**加进现有选择器组**，不复制 `@keyframes`；`mask-image` 会创建层叠上下文，浮层要挂 `body` 或容器外 |
| **D-08** | 焦点环 | `:focus-visible { outline: 1.5px solid color-mix(accent 80%) }`，13 套主题通用 | 参赛版是近黑环，7 套深色主题下完全不可见 | **禁止** `:focus { outline: none }`；要去掉鼠标点击的环用 `:focus-visible`；自定义控件隐藏原生 input 时必须在可见容器补回焦点环 |
| **D-09** | **命令面板**（t1 反向发现） | `CommandPalette.tsx`（Ctrl+K）+ `core/commandSearch.ts` 自研分级模糊打分器，覆盖操作/助手/会话/设置四组 | **cc-haha 全项目 0 命中**——它只有 ⌘K 全局搜索模态，没有命令面板 | 计划中**不得出现**「简化 / 统一 / 精简 / 用全局搜索替代」类改动。布局重构后必须补新命令（切右区三态、跳转标签） |
| **D-10** | **13 套主题 vs 6 套**（t1 反向发现） | 见 D-01 | cc-haha 只有 6 套（white/paper/warm-classic/celadon/dark/ink-blue），且不跟随系统 | **不得**因为"对齐 cc-haha"而裁剪主题数。新增组件必须 13 套全验 |

---

## 六、功能移植清单（合并 t1 + t2，按价值排序）

### 6.0 合并与排序的裁决

两份报告各有一份清单，**有重叠、有单边、有一处直接冲突**。裁决规则三条：

1. **前置阻塞优先于收益**。t2 的 P0-1（加载变量字体）不做的后果是"所有非整数字重静默失效"，让别的视觉项变成空写 → 必须排第一。
2. **同投入比收益**。t1 的 G.3（工具族分类摘要）提案低（300–400 行 + 一张映射表）、收益在**每一次对话**上可见；t2 的 V-1/V-2/V-3 是纯 CSS 补丁，S 级。这三项构成第一批。
3. **结构改造必须晚于容易回滚的改动**。布局替换触及 `layout.css` 里所有依赖列的规则 + `App.tsx` 渲染树，风险最高，放到最靠后。

**唯一冲突的处理**：t1 §G.10 建议"工具族摘要第一个做"，t2 建议 P0-1 第一个做。**裁决：P0-1 第一，工具族摘要第二。** 理由：不满足前置条件时，后面所有视觉工作的验收标准（"字重是否真的 620"）都无法判定，等于把验收标准建在沙上。

### 6.1 合并清单（19 项，P0 → P3）

**优先级定义**：P0 = 前置阻塞（不做则后续无效）；P1 = 高性价比（小时级投入，每次使用可感）；P2 = 结构改造（天级投入，需要单独一轮）；P3 = 延后（有价值但当前不是阻塞）。

#### P0-1　加载 Noto Sans SC Variable　【前置阻塞项】

- **做什么**：引入变量字体，让 `--font-sans` 首位命中真实可变字重。
- **来源**：t2 §7.4 / §1.7。
- **依赖**：无。
- **改哪些文件**：`package.json`、`src/renderer/src/main.tsx`、`src/core/themes.ts`（→ 重新生成 `src/renderer/src/themes.css`）、`src/renderer/index.html`（CSP）。
- **工时**：**S / 20min**。
- **验收**：见 §5.1.3 五条。
- **风险**：低。唯一坑是 `main.tsx` 的 import 顺序与 `file://` 下的 CSP。`electron-builder.yml` 无需改动（`files: ["out/**/*"]` 已覆盖）。
- **回滚**：删依赖 + 还原 `FONT_STACK.sans[0]`，无数据影响。

#### P0-2　补 `--font-brand` / `--font-meta` 两个角色槽

- **做什么**：把"品牌字"和"微标签"从 `--font-mono` 里分出来，给它们独立出口。
- **来源**：t2 §1.2 / §7.4 P0-2。
- **依赖**：P0-1（否则 brand 槽首位仍是系统字体名，形同虚设）。
- **改哪些文件**：`src/core/themes.ts`（`FONT_STACK` 新增 `brand`/`meta`）→ 重新生成 `themes.css`。
- **工时**：**S / 30min**。
- **验收**：两变量在 `:root` 可解析非空；全仓 grep 无未定义引用；**中文标题已全部改回 `--font-sans`**（含 §5.2 提到的 `.sidebar-label` 违规）。
- **风险**：低。真正的风险是**用错槽位**——中文放进 brand 会回退，视觉上像"字体不一致"。靠 §5.2 硬规则约束。

#### P0-3　补三档非整数字重 token（620 / 640 / 720）

- **做什么**：把参赛版最值钱的字面特征（非整数字重编排）接进 token 体系。
- **来源**：t2 §1.6 / §7.4 P0-3。
- **依赖**：**P0-1**。不满足则 token 存在但浏览器会舍入到 700，**静默失效**。
- **改哪些文件**：`src/core/themes.ts` 字重区 → 重新生成 `themes.css`。
- **工时**：**S / 10min**。
- **验收**：DevTools 对任一元素应用 `font-weight: var(--font-weight-title)`，Computed 显示 **620 而不是 700**。
- **风险**：低（前提是 P0-1 完成）。若 P0-1 未完成，这条会"看起来生效其实没生效"，是本计划最隐蔽的坑。

#### P1-1　按钮按压反馈 `:active scale(0.98)`

- **做什么**：补上参赛版所有按钮都有的按压反馈。
- **来源**：t2 §3.2 / P1-2。
- **依赖**：无。
- **改哪些文件**：`src/renderer/src/layout.css`（末尾新区块，改 `.config-button` / `.settings-button` / `.mdl-action` 三组）。
- **工时**：**S / 30min**。
- **验收**：按住按钮缩放到 0.98（Computed `transform` 可读）；系统"减少动态效果"下无缩放（与 `styles.css:147-152` 的全局 reduced-motion 规则配合）；按下前后布局不变（`transform` 不参与布局）。
- **风险**：低。

#### P1-2　工具族分类摘要（t1 首推）★★★★☆

- **做什么**：把 `TurnProcess` 的一级摘要从**计数**升级成**按工具族分类的计数**：
  现在 `6 个步骤 · 2 次写入` → 目标 `思考 2 次 · 读取 3 个文件 · 运行 1 条命令`。
- **来源**：t1 §G.3（t1 建议第一个做的项；本计划排第二，理由见 6.0）。
- **依赖**：`ToolCallState` 已有 `{id,name,target,status,output,durationMs}`（`ToolCall.tsx:19-28`），**需要补 `input` 完整入参**才能统计"读取了几个文件"。入参在 `src/main/chat.ts:188-209` 的 `event.args` 里已经拿到，只是当前只被 `summariseArgs` 压成一行 target。
- **改哪些文件**：
  - `src/core/toolDisplay.ts`（24 行 → 约 120 行）：新增 `TOOL_FAMILY` 映射（读/写/执行/检索/流程/其他）+ `TOOL_VERBS` + `summariseByFamily()`；**动词单一来源**（现在 `ToolCall.tsx:30-39` 的 `LABEL` 和 `TurnProcess.tsx:17-28` 的句式各写一份）
  - `src/main/chat.ts`：`onToolCall` 透传 `args`
  - `src/renderer/src/TurnProcess.tsx`：改用 `summariseByFamily`
  - `src/renderer/src/ToolCall.tsx`：改用共享动词表
- **工时**：**M / 1 天**（t1 估 300–400 行）。
- **验收**：
  1. 一次"读 4 个文件 + 跑 2 条命令"的 turn，折叠态是**一行**且显示 `读取 4 个文件 · 运行 2 条命令`；
  2. 中文量词正确（`1 个文件 / 3 个文件` 都显式写，不用复数规则）；
  3. 失败态仍强制展开（现 `TurnProcess.tsx:44` 的行为不退化）；
  4. `tests/tool-display.test.ts` + `tests/turn-process.test.ts` 扩展后全绿。
- **风险**：低-中。风险点是"入参透传"会增大 IPC 载荷；需给 `output` 保持现有 1MB 上限、对 `args` 单独截断。

#### P1-3　输入框 focus 光晕

- **做什么**：`.settings-input` / `.sidebar-search-input` 的 focus 加 3px 同色低透明光晕。
- **来源**：t2 §3.3 / P1-3。**依赖**：无。**工时**：**S / 20min**。
- **改哪些文件**：`layout.css` 两处 `&:focus`。
- **验收**：Tab 聚焦出现光晕；`.composer-field` 外观**与改动前完全一致**（回归项）；与全局 `:focus-visible` outline 不冲突（是叠加不是替换）。
- **风险**：低。红线：不要动 `.composer-field`。

#### P1-4　卡片 hover 上浮 + `--ds-shadow-card-hover`

- **做什么**：`.mdl-card:hover` 加 `translateY(-1px)` + 柔和阴影。
- **来源**：t2 §3.1 / P1-4。**依赖**：无。**工时**：**S / 40min**。
- **改哪些文件**：`themes.ts` 新增语义色/token → 重新生成 `themes.css`（**7 套深色主题置 `none`**）；`layout.css` `.mdl-card:hover`。
- **验收**：light 下 hover 有可见上浮 + 阴影；dark 下只有 border 变化无阴影；相邻卡片不抖动。
- **风险**：低。**必须遵守 D-01**：新 token 要在 13 套里都定义，深色 7 套为 `none`。

#### P1-5　设计系统强制测试（t1 低成本高收益）

- **做什么**：把 cc-haha `designSystem.test.ts` 的思路搬成 UniX 版：正则扫描 `layout.css`，断言字号/圆角/字重都在 token 阶梯内。
- **来源**：t1 §G.7（t1 标"最便宜的看得见的提升"）。
- **依赖**：无。
- **改哪些文件**：新增 `tests/design-system.test.ts`（只加测试，不改产品代码）。
- **工时**：**S / 2h**（含列出并修复越界处）。
- **验收**：测试全绿；运行一次能**列出所有越界处**（先宽松记录，收敛后收紧为硬断言）。
- **风险**：低。但**收敛过程可能改到大量 CSS**——建议第一版只断言"不得出现新的裸 px 圆角/字号"，对历史越界用白名单冻结，后续逐轮减少白名单。cc-haha 的原始问题是"36 种字号（含 12.5/13.5/11.5）和 41 种圆角"，UniX 目前**没有这个测试**，所以不知道 `layout.css` 4,913 行里收敛到什么程度。
- **注意**：UniX 已有 `tests/stylesheet-integrity.test.ts`（断言关键选择器存在 + 花括号平衡），本项是它的**正交补充**，不要合并。

#### P1-6　设置页五件套骨架 + 入场动画

- **做什么**：把 `SettingsUi.tsx` 收敛成六个可复用件：`SettingsPageHeader`（22px 标题 + 13px 说明）/ `SettingsSection`（13px semibold，`mt-7`）/ `SettingsGroup` / `SettingsRow` / `SettingsSwitchRow` / `SettingsStat`；页面容器 `max-w-[1120px]` + 40px gutter + 36px top **由外层提供**；设置对话框加 `sheet-in` 入场。
- **来源**：t1 §A.3 + §G.7；t2 §5.2 / P2-2。**依赖**：无。**工时**：**M / 3h**。
- **改哪些文件**：`SettingsUi.tsx`、`Settings.tsx`、`GeneralSettings.tsx`、`ModelsConfig.tsx`、`AppearanceSettings.tsx`、`layout.css`。
- **验收**：4 个分区的标题字号/间距一致；对话框有 240ms 上移淡入；reduced-motion 下直接出现；**分区数保持 4 个，不扩到 cc-haha 的 15 个**。
- **风险**：低-中。红线：不改设置分区数量（cc-haha 的 15 分区里绝大多数（voice/h5Access/adapters/terminal/mcp/plugins/pets/computerUse）在 UniX 没有对应物）。

#### P2-1　`.badge` 统一体系（替换 5 处散落徽章）

- **做什么**：把 `.settings-badge` / `.mdl-badge` / `.chan-item-warn` / `.ctx-badge` / `.notification-count` 五套收敛为 7 variant × 3 size + dot。
- **来源**：t2 §7.3-G / P1-1。**依赖**：`--ds-success/warning/error/info` 已存在。**工时**：**M / 2h**。
- **改哪些文件**：`layout.css`（删 5 组旧规则 + 新区块）、`SettingsUi.tsx`、`ModelsConfig.tsx`、`ChannelPicker.tsx`、`ContextMeter.tsx` 共 7 处类名。
- **验收**：grep 旧类名 0 命中；三个尺寸实测 16/18/22px；**13 套主题逐套目视**（重点验 `contrast-*` 两套）。
- **风险**：低。t2 已给出完整自洽的 CSS 实现（不依赖 21st.dev 源码）。

#### P2-2　composer 能力抽屉（`+` 菜单）

- **做什么**：用一个 `+` 按钮把 composer 的附加能力收进 288px 面板，控制行不再无限变长。
- **来源**：t1 §G.2 / §F（含 t1 给的完整尺寸与两段式信息架构）。
- **依赖**：**真正的工作量在 12 个 action 的接收方**——UniX 目前没有"技能注入""连接器""agent 团队"这些概念。
- **改哪些文件**：新增 `ComposerCapabilityMenu.tsx` + `capabilityMenuModel.ts` + `composerMenuStyles.ts`（6 个共享常量，**含 28px 工具栏控件单一来源**）；`Composer.tsx` 工具栏；`layout.css`。
- **工时**：**L / 2–3 天**。
- **验收**：根面板 288px，段一"给这次任务用"（模型渠道 / 工作区 / `@` 文件引用 / 当前助手）与段二"运行方式"分离；侧飞翼 320px、贴右侧、超界翻左；每个可点项有稳定 testid；Esc 关闭且不冒泡关掉外层弹窗。
- **风险**：中。第一版**只能收进已有能力**（渠道、工作区、文件引用、命令、agent 切换），不要为凑菜单而发明概念。
- **待用户确认**：本项是否本轮要做。它替代的是"控制行继续变长"这一未来问题，而当前控制行只有 5 个控件（实测 `Composer.tsx:231-311`：附件、上下文环、渠道、`/`、发送），**并不长**。若用户认为不急，可整体降到 P3。

#### P2-3　`NotificationList` 移植（唯一建议真正实现的特殊组件）

- **做什么**：新建 `Notifications.tsx` —— 持久化 + 可回看 + 可清除 + 可折叠详情的消息中心（`Toast` 只能瞬时）。
- **来源**：t2 §4.4 / P2-1。
- **依赖**：**挂载点尚未确定**——取决于布局替换后的信息架构（t2 原文把这条留给了本计划）。
- **改哪些文件**：新增 `Notifications.tsx`、`layout.css` 新区块、`App.tsx` 挂载。
- **工时**：**M / 3h**。
- **验收**：三种空态（关闭 / 无数据 / 有数据全读）；**四处必改点**：dot 色走 `--ds-warning`/`--ds-info` 不硬编码、已读态只降 `color` 不降 `opacity`、操作按钮 28px（`--ds-control-size`）、开关复用 `.config-switch`(34×20)；键盘可操作，`aria-expanded` 正确。
- **风险**：中。**最大风险是"挂在哪"**——放侧栏底部还是右侧 Activity 轨道，会决定这个组件是不是又一个"入口不明显"的功能。**待用户确认挂载点**。

#### P2-4　布局 1：可拖拽侧栏 + 阅读列 800px

- **做什么**：见 4.4 布局 1。
- **来源**：t1 §G.4 + §E.1。**工时**：**M / 1 天**。**风险**：中。
- 详细验收见 §4.4。

#### P2-5　布局 2：`TabBar` + `ContentRouter` 保活叠层 + 卡片几何对齐

- **做什么**：见 4.4 布局 2。**来源**：t1 §E.2 / §E.3 / §F.1。**工时**：**L / 2–3 天**。**风险**：中高。
- 详细验收见 §4.4。

#### P2-6　布局 3：右区三态 + Activity 轨道

- **做什么**：见 4.4 布局 3。**来源**：t1 §E.5。**工时**：**L / 2–3 天**。**风险**：中高。
- 顺带修掉 t2 指出的真实缺口：`.workpanel` 在 `max-width:1180px` 时 `display:none`（`layout.css:34-38`）。

#### P3-1　`.agent-group-body` 展开过渡

- **来源**：t2 §7.3-D / P3-1。**工时**：**S / 40min**。`grid-template-rows: 0fr → 1fr`；reduced-motion 瞬时切换。

#### P3-2　Popover 碰撞检测

- **来源**：t2 §7.3-H / P3-2。**工时**：**M / 3h**。手写两段式（先试下方、溢出翻上、侧边 `clamp()` 收口），**不引入 `@floating-ui/dom`**（与"无 UI 依赖库"纪律一致）。改 `ChannelPicker.tsx` / `ContextMeter.tsx`。

#### P3-3　附件上传预览条

- **来源**：t2 §7.4 P3-3。**工时**：**M / 3h**。
- **现状说明（实测）**：当前 `Composer.tsx:233-262` 的 `+` 按钮打开文件选择器后，把路径**插入草稿作为 `@引用`**，没有缩略预览条。所以这不是"从零做附件"，是"给已有的 @引用 加一个可视预览"。
- **待用户确认**：是否要做。当前行为（@引用真实路径）本身是可用且简洁的。

#### P3-4　长对话虚拟化

- **来源**：t1 §G.6 / §B.9。**工时**：**L / 3–4 天**。**依赖**：需先把消息列表从 `App.tsx` 抽成独立组件（`App.tsx:791-813` 现在是内联 `messages.map`）。
- **为什么延后**：`sessions/` 当前 **0 个会话文件**，长会话尚未出现。一旦用户开始跑长会话就变阻塞，届时再做。t1 给的阈值可直接用（120 项 **或** 120,000 字符触发；spacer 按 800px 分块——整块会让滚动条跳；`disclosureKey` 保证虚拟行重挂载后展开状态不丢）。

#### P3-5　"已响应折叠成一行"的卡片形态

- **来源**：t1 §G.5 + §B.11。
- **做什么**：**只吸收形态**——任何一次性确认（如删除会话的二次确认、清空回收站）完成后折叠成一行摘要，不继续占屏。
- **不做什么**：cc-haha 的 `PermissionDialog` 批准流程（与 R-4 冲突），`AskUserQuestion`（UniX 的工具集里没有提问工具）。
- **工时**：**S / 1h**。**风险**：低，但一旦读错成"做权限弹窗"就是重大事故。红线见 R-4。

### 6.2 明确不建议移植（含 t1 §G.9 + 本计划补充）

| 项 | 来源 | 理由 |
|---|---|---|
| 逐次权限弹窗（`PermissionDialog` 流程） | t1 §G.9 | 与"工具白名单即权限"的核心决策冲突（R-4） |
| 6 套主题替代 13 套 | t1 §G.9 / D-10 | UniX 13 套实测 WCAG AAA，更严格 |
| i18n 五语言体系 | t1 §G.9 | 纯中文产品，引入只增维护面 |
| IM 八平台适配 | t1 §G.9 | 与"纯本地、无账号、无服务器"冲突 |
| Agent Teams 1280px 画布 | t1 §G.9 | 四个固定 agent 用不上 |
| Computer Use | t1 §G.9 | 跨进程原生控制与工具白名单安全模型难对齐 |
| 子 Agent / 会话委派 / Worktree | t1 §D | 单 agent 单会话产品，无对应场景 |
| `ModelMapping{main,fable,haiku,sonnet,opus}` 五槽 | t1 §G.1 | **不适用**：那是给"CLI 只说 haiku/sonnet/opus"的别名体系。UniX 的 `Channel` 直接写真实 model 名，没有别名层。**待用户确认**是否要一个简化版（`main/fast/vision` 三槽），见 3.2 的 ⚠️ 项 |
| `requestCompatibility` 兼容性旋钮 | t1 §A.2 | 当前 `ApiFormat` 三选一已覆盖绝大多数；这类旋钮是"为不标准端点写数据分支"，UniX 的真实端点（DeepSeek/通义/Kimi/智谱/OpenAI/Anthropic/Gemini/Ollama/LM Studio）没有这个需求。**待用户确认** |
| `comic-text` / `WavesBackground` | t2 §4.1 / §6 | 见 5.3 |
| 消息气泡组件整类 | t2 §7.3-B | 桌面版刻意拒绝气泡化（`layout.css:404-413` 已论证） |
| 21st.dev 任何组件 | t2 §7.2 | 80% 硬依赖 shadcn + Tailwind，与"手写 CSS 只消费 token"冲突 |
| 设置页 15 分区 / 用户可定义 agent / 插件市场 | t1 §A | 与 R-1 直接冲突 |

### 6.3 清单总览表

| 优先级 | 项 | 来源 | 工时 | 主要风险 |
|---|---|---|---|---|
| **P0** | 字体链路三连（P0-1 + P0-2 + P0-3 打包为一轮） | t2 | 合计 S / 1h | 顺序错则后续视觉验收无意义 |
| **P1-2b** | 工具动词表收敛（P1-2 子项，可独立验收） | t1 | S / 2h | 与 P1-2 拆分时动词表易漂移 |
| **P1-6b** | 设置对话框入场动画（P1-6 子项，纯 CSS） | t2 | S / 20min | reduced-motion 未关则会超出预期 |
| **P0-1** | 加载 Noto Sans SC Variable | t2 | S / 20min | 前置阻塞，做错顺序则后续全废 |
| **P0-2** | `--font-brand` / `--font-meta` | t2 | S / 30min | 中文误用 brand 槽 |
| **P0-3** | 620/640/720 字重 token | t2 | S / 10min | 无 P0-1 则静默失效 |
| **P1-1** | 按钮按压反馈 | t2 | S / 30min | 低 |
| **P1-2** | 工具族分类摘要 | t1 | M / 1 天 | 入参透传的载荷 |
| **P1-3** | 输入框 focus 光晕 | t2 | S / 20min | 误伤 `.composer-field` |
| **P1-4** | 卡片 hover 上浮 | t2 | S / 40min | 深色主题阴影不可见 |
| **P1-5** | 设计系统强制测试 | t1 | S / 2h | 收敛时大改 CSS |
| **P1-6** | 设置页骨架 + 入场 | t1+t2 | M / 3h | 误扩分区数 |
| **P1-2b** | 工具动词表收敛（P1-2 子项，可独立验收） | t1 | S / 2h | 与 P1-2 拆分时动词表漂移 |
| **P1-6b** | 设置对话框入场动画（P1-6 子项，纯 CSS） | t2 | S / 20min | reduced-motion 未关 |
| **P2-1** | `.badge` 统一 | t2 | M / 2h | 13 套主题逐验 |
| **P2-2** | composer 能力抽屉 | t1 | L / 2–3 天 | 凑菜单发明概念；**待用户确认是否本轮做** |
| **P2-3** | `NotificationList` | t2 | M / 3h | 挂载点未定；**待用户确认** |
| **P2-4** | 布局 1：可拖拽侧栏 + 800px | t1 | M / 1 天 | 中 |
| **P2-5** | 布局 2：标签条 + 保活叠层 | t1 | L / 2–3 天 | 中高 |
| **P2-6** | 布局 3：右区三态 + Activity | t1 | L / 2–3 天 | 中高 |
| **P3-1** | 分组展开过渡 | t2 | S / 40min | 低 |
| **P3-2** | Popover 碰撞检测 | t2 | M / 3h | 低 |
| **P3-3** | 附件预览条 | t2 | M / 3h | **待用户确认** |
| **P3-4** | 长对话虚拟化 | t1 | L / 3–4 天 | 需先抽消息列表 |
| **P3-5** | 已响应折叠形态 | t1 | S / 1h | 误读成做权限弹窗 |

**合计**：P0 ≈ 1h；P1 ≈ 8.2h；P2 ≈ 6.5 天；P3 ≈ 4.5 天 + 1h。


---

## 七、分轮推进路线

### 7.0 轮次验收模板（每轮收工必须填）

用户边界 8：**允许改造过程中测试数短暂下降，但每次改动务必仔细审查。** 把"仔细审查"变成可填的表：

```
轮次：R-N
基线测试：N1 passed / M1 skipped（开工前 npx vitest run 的实测输出）
收工测试：N2 passed / M2 skipped
净变化：+X / -Y
每一条 -Y 的原因：
  - <文件名> > <用例名>：<为什么删/改>，<新覆盖度落在哪>
新增测试清单：
  - <文件名>：<断言什么>
B-1 ~ B-6 灵魂判据：逐条打勾结果
人工目视清单：<主题列表> / <窗口宽 860 / 1180 / 1440> / <reduced-motion>
```

**硬性要求**：`-Y > 0` 而"原因"栏写不出具体理由时，**该轮不算完成**。可以下降，但必须说得清。

### 7.1 轮次划分原则

1. **每轮 ≤ 1 天工作量**（P2-5 / P2-6 这类 2–3 天项单独成轮）。
2. **每轮结束时应用可运行、测试全绿**（允许下降，但必须可解释）。
3. **风险递增**：先做零风险纯 CSS，再做中等风险的结构改动，最后做最高风险的布局。
4. **视觉轮次早于布局轮次**，因为布局会重写大量 CSS，先建立 token 与测试再改结构，能防止改结构时悄悄违反 D-01～D-10。

---

### R0　计划评审（本轮，0 代码）

- **目标**：用户圈定范围。
- **产出**：本文档。用户逐项圈选第六节清单，圈入的进 R1+，未圈的留在候选池。
- **需要用户回答的 5 个问题**：
  1. P2-2（composer 能力抽屉）本轮做还是推到 P3？（当前控制行只有 5 个控件，并不长）
  2. P2-3（NotificationList）如果做，挂在哪：侧栏底部 / 右侧 Activity 轨道 / 独立标签页？
  3. P3-3（附件预览条）要不要做？（当前是 @引用真实路径，功能可用）
  4. §3.2 的 ⚠️ 项：是否要 `Channel` 增加简化版 `ModelMapping`（`main/fast/vision` 三槽）？
  5. 第六节里 P3 的三项（虚拟化 / Popover 碰撞 / 分组过渡）本轮是否全部推迟？
- **验收**：用户给出圈定结果，写回本文档 §7.7 的范围登记表。

### R1　字体链路（P0-1 + P0-2 + P0-3）

- **目标**：让已有的 5 档字重 token 真正生效，并补 3 档非整数字重。
- **做什么**：§5.1.2 四步 + §5.2 两个角色槽 + 三档字重。顺手修 `.sidebar-label` 的中文回退违规。
- **改哪些文件**：`package.json`、`src/renderer/src/main.tsx`、`src/core/themes.ts`、`src/renderer/src/themes.css`（重新生成）、`src/renderer/index.html`、`layout.css`（`.sidebar-label` 一处）。
- **工时**：半天。
- **验收**：
  1. §5.1.3 五条全过（含 `dist:dir` 打包版单独验一次）
  2. DevTools Computed 显示 620 / 640 / 720 为**真实值**，不是 700
  3. 主题数仍 13，字号档仍 14
 
### R2　零风险视觉补丁（P1-1 + P1-3 + P1-4 + P3-1）

- **目标**：把四条"参赛版手法 → 桌面版 token"的纯 CSS 公式一次性落完。
- **工时**：半天。
- **验收**：
  1. 按住按钮 scale(0.98)，reduced-motion 下无
  2. 设置输入框 focus 有光晕，`.composer-field` 外观不变（截图比对）
  3. `.mdl-card:hover` 上浮 + 阴影；**7 套深色主题下无阴影**
  4. `.agent-group-body` 展开有 150ms 过渡
  5. **13 套主题逐套目视**并记录

### R3　设计系统强制测试（P1-5）

- **目标**：先把"越界处"变成可见列表，再逐轮收敛。
- **工时**：半天（第一版宽松 + 白名单冻结）。
- **验收**：新增 `tests/design-system.test.ts` 全绿；**输出一份当前越界处清单**写进 `docs/_work/`；断言"不得新增裸 px 圆角/字号"。
- **为什么单独成轮**：它会产出**下一次布局重构的护栏**。放在布局轮之前，是为了让布局改造不能悄悄引入 41 种圆角。

### R4　工具族分类摘要（P1-2）

- **目标**：一次对话的可读性直接升级。
- **工时**：1 天。
- **验收**：见 P1-2 四条。
- **注意**：这是**唯一改动 `src/main/` 与 `src/core/toolDisplay.ts` 的轮次**。改 IPC 载荷的轮次不应与其他轮次并行。

### R5　徽章统一 + 设置页骨架（P2-1 + P1-6）

- **目标**：收敛两处视觉不一致，顺手拿到入场动画。
- **工时**：1 天。
- **验收**：见 P2-1 / P1-6；设置分区**仍为 4 个**；13 套主题逐验。

### R6　布局 1：可拖拽侧栏 + 阅读列 800px（P2-4）

- **目标**：在最保守的改动下拿到布局弹性。**Grid 保留**，只把列宽变成变量。
- **工时**：1 天。
- **验收**：见 §4.4 布局 1 四条 + 窗口宽 860/1180/1440 三档 + `Ctrl+B` 折叠到 72 而非 0。
- **回滚点**：这是最后一个"改错了能一行回滚"的布局轮。R7 起不可。

### R7　布局 2：标签条 + 保活叠层 + 卡片几何（P2-5）

- **目标**：Grid → flex；多会话标签；切页不重挂载；空态与 composer 卡片对齐（发第一条消息不位移）。
- **工时**：2–3 天（可拆成 R7a 标签条 / R7b 保活叠层 / R7c 卡片几何三次提交）。
- **验收**：见 §4.4 布局 2。
- **红线**：**不与 R8 并行**。

### R8　布局 3：右区三态 + Activity 轨道（P2-6）

- **目标**：淘汰 320px 定宽右栏与 `max-width:1180px → display:none` 的病灶。
- **工时**：2–3 天。
- **验收**：见 §4.4 布局 3 + 窄窗口下右栏变 overlay/sheet **而非消失**。

### R9+　候选池（用户圈定才启动）

| 项 | 建议时点 |
|---|---|
| P2-2 composer 能力抽屉 | 当控制行控件数 ≥ 7 时（当前 5 个） |
| P2-3 `NotificationList` | 挂载点确定后，建议紧跟 R8（Activity 轨道是自然宿主） |
| P3-2 Popover 碰撞检测 | 任意时点，独立小改 |
| P3-3 附件预览条 | 用户确认后 |
| P3-4 长对话虚拟化 | 用户开始跑长会话、或单会话消息数 > 120 时 |
| P3-5 已响应折叠形态 | 随"删除确认"类交互一起改 |

### 7.2 并行与串行约束

```
R0 ─→ R1 ─→ R2 ─→ R3 ─→ R4 ─→ R5 ─→ R6 ─→ R7 ─→ R8
                  │                        ↑
                  └─ R3 产出护栏 ──────────┘

可并行：R2 与 R4（前者纯 CSS，后者 core+main）
必须串行：R6 → R7 → R8（都改 App.tsx 渲染树）
必须串行：R1 → R4（字重验收依赖字体到位）
```

### 7.3 每轮必须回归的清单（不因轮次而变）

- [ ] `npm test` 输出记录到 §7.0 模板
- [ ] `npm run typecheck` 通过
- [ ] 13 套主题目视（至少 light / dark / contrast-light / contrast-dark 四套 + 本轮触及的语义色）
- [ ] 窗口 860 / 1180 / 1440 三档
- [ ] `prefers-reduced-motion` 开启下无动画异常
- [ ] B-1 ~ B-6 灵魂判据

### 7.4 每轮的 git 习惯

- 一个轮次一个分支；合并前跑完整 preflight。
- **不 commit `docs/_work/`**（草稿区）。
- 布局轮次（R6-R8）合并前**打 tag**，便于 R8 出问题时回到 R6。

### 7.7 范围登记表（R0 后由用户填写）

| 项 | 状态 | 用户决定 |
|---|---|---|
| P0-1 / P0-2 / P0-3 | | |
| P1-1 / P1-2 / P1-3 / P1-4 / P1-5 / P1-6 | | |
| P2-1 / P2-2 / P2-3 | | |
| P2-4 / P2-5 / P2-6 | | |
| P3-1 / P3-2 / P3-3 / P3-4 / P3-5 | | |

状态取值：`本轮做` / `后续做` / `不做` / `待定`。

---

## 八、风险与回滚

### 8.1 风险登记表

| # | 风险 | 概率 | 影响 | 触发信号 | 缓解 |
|---|---|---|---|---|---|
| **X-1** | **固定 agent 机制被悄悄拆解**（最大风险） | 中 | **致命**（产品灵魂） | 出现"配置助手/新增助手"入口；某轮把 `agents.ts` 从代码改成数据 | B-1～B-6 判据进每轮验收；R-1～R-5 五条硬规则写进 §3.3；任何触及 `agents.ts` 的改动单独评审 |
| **X-2** | 布局重构把 `.chat` 的滚动/小地图锚点打断 | 高 | 中 | 小地图锚点消失、回到底部失效、锚点 id 不再对应真实元素 | `Minimap` 依赖 `Message.tsx:69` 的 `data-anchor-id`，任何改消息列表的轮次必须保持该属性；`tests/minimap.test.ts` 必须绿 |
| **X-3** | 命令面板在布局重构中被"统一"掉 | 中 | 中 | `Ctrl+K` 变成打开全局搜索或消失 | D-09 红线；`tests/palette-coverage.test.ts` 必须绿；布局轮后**必须**补新命令进 palette |
| **X-4** | 非整数字重看起来生效其实被舍入 | 高（若跳过 P0-1） | 中 | Computed 显示 700 而不是 620 | P0-1 强制排在 P0-3 之前；用 `document.fonts.check()` 做机器验收 |
| **X-5** | 打包版字体 404（`file://` 根绝对路径） | 中 | 高（打包后字体全失效且不报错） | 打包版字体变雅黑；控制台有 CSP violation | 字体走 `src/assets` 由 Vite 打包，**不放 `public/`**；CSP 补 `file:`；**R1 必须单独验一次 `dist:dir`** |
| **X-6** | 新增语义色只补了 light/dark，其余 11 套静默出错 | 中 | 中 | 某套主题下新徽章不可读 | D-01 红线；13 套逐验；`tests/contrast.test.ts` 已有对比度扫描，新色纳入 |
| **X-7** | ``layout.css`` 在重构中丢段落（历史已发生 5 次） | 中 | 高 | 侧栏空白、设置对话框丢背景——**构建成功、测试也可能绿** | `tests/stylesheet-integrity.test.ts` 已有 `REQUIRED` 选择器清单，**每次重构后扩充该清单**，再开工 |
| **X-8** | 测试数大面积下降被"允许"掩盖 | 中 | 中 | 净下降 > 10 且原因栏空泛 | §7.0 模板硬性要求逐条列原因；下降项必须写出新覆盖度落在哪 |
| **X-9** | IPC 载荷被 `args` 透传撑大 | 低 | 中 | 长会话发送变慢 | 对 `args` 单独截断；`output` 保持 1MB 上限；`tests/truncate-semantics.test.ts` 扩展 |
| **X-10** | 布局 2/3 并行导致回归无法定位 | 中 | 中 | 出问题后不知是哪次改动 | §4.5 红线：禁止同分支并行；每步单独提交 + tag |

### 8.2 分层回滚策略

| 层 | 回滚方式 | 代价 |
|---|---|---|
| **token 层**（themes.ts / themes.css） | 还原 `themes.ts` 重新生成 | 零。无数据影响 |
| **样式层**（layout.css 补丁块） | 删掉对应区块 | 零 |
| **组件层**（新增 `TabBar` / `ContentRouter` / `Notifications`） | 删除文件 + 还原 `App.tsx` 挂载点 | 零（新增文件不参与旧路径） |
| **布局层**（R6-R8） | git tag 回退到 R6 前 | 低。会丢失标签条能力，但会话数据不受影响 |
| **core 层**（`toolDisplay.ts` / `chat.ts`） | 还原 commit | 低。R4 是唯一触及轮次 |

**共同前提**：每轮独立分支 + 合并前 preflight + 布局轮打 tag。

### 8.3 需要用户拍板的回滚决策点

1. **R7 失败时**：回到 R6（可拖拽侧栏，Grid），还是继续修 R7？——建议回 R6，因为 R6 本身已是完整可用状态。
2. **R8 失败时**：把右区退回 320px 定宽（但有 `display:none` 病灶），还是保留新右区但先只做 split（不做 Activity 轨道）？——建议后者：split 是真需求，Activity 轨道是增强。
3. **X-1 触发时**：任何"固定 agent 机制被削弱"的改动一律回滚，不接受"先这样后面再补"。

### 8.4 数据风险（用户边界 5 允许丢，但仍要说清）

| 数据 | 受影响轮次 | 是否可丢 | 建议 |
|---|---|---|---|
| `settings.json`（channels / agentChannels / activeChannelId / lastWorkspace） | R1（无）、§3.2 ⚠️ 项（若有） | **可以** | 若加 `ModelMapping`，直接改形状 + 丢弃旧的即可，不写兼容读逻辑。**但用户要重建一次渠道配置** |
| 历史会话（`sessions/*.jsonl`） | 布局轮次原则上不动 | 可以 | **实测当前 0 个会话文件**，这条代价目前为零。布局重构**不应**触碰 `core/session.ts` |
| `localStorage`（主题 `unix.theme` / 外观 `unix.appearance`） | R1 / R2 | 可以 | 键名稳定即可，丢了用户重选一次 |
| `%APPDATA%\UniX\` 凭据库 | 无 | **不建议丢** | 渠道重填只是麻烦，API Key 重填要重新去各平台取。任何轮次都**不触碰** `core/credentials.ts` |

### 8.5 三条"到此为止"的红线

1. **`src/core/agents.ts` 的 `AGENTS` 数组结构不改**（可加字段，不可改成数据驱动）。
2. **`src/core/capability.ts` 的"白名单即权限"语义不改**（不加逐次确认层）。
3. **13 套主题不减**（D-10）。

---

## 附录 A：本文档引用的实测行号索引

| 结论 | 出处 |
|---|---|
| 四个 agent 的工具/roots/skills 声明 | `src/core/agents.ts:42-87` |
| `AgentId` 枚举收敛 | `src/core/agents.ts:17, 90-92` |
| 每 agent 可 pin 渠道 | `src/core/settings.ts:29-35` |
| 渠道解析顺序 `preferred ?? activeId` | `src/core/models.ts:346-351` |
| `Channel` 完整字段（含 auth / visionModel / image） | `src/core/models.ts:81-106` |
| `AGENTS` 之外的自定义 agent 不存在 | `src/core/agents.ts:42`（`readonly AgentDef[]` 字面量） |
| 工具白名单即权限 | `src/core/capability.ts:1-7, 26-32` |
| `.shell` Grid 三列 + 1180 断点隐藏右栏 | `src/renderer/src/layout.css:22-44` |
| `--ds-sidebar-width` 当前值 | `src/renderer/src/themes.css`（`clamp(240px, 275px, min(520px, calc(100vw - 320px)))`） |
| `--ds-chat-max-width: 760px` | 同上 |
| 五档字重 token | `src/renderer/src/themes.css:31-35` |
| 六档动效 token | `src/renderer/src/themes.css:76-81` |
| `--font-sans` 首位是系统字体名 | `src/renderer/src/themes.css:9` |
| `FONT_STACK` 定义 | `src/core/themes.ts:555-586` |
| `TYPE_SCALE` 14 档 | `src/core/themes.ts:505-520` |
| `RADIUS_SCALE` 11 档 + full | `src/core/themes.ts:522-534` |
| CSP `font-src 'self' data:` | `src/renderer/index.html:8` |
| `main.tsx` 三个 CSS import 顺序 | `src/renderer/src/main.tsx:5-7` |
| 选中/复制契约 | `src/renderer/src/styles.css:66-86` |
| 滚动条契约 | `src/renderer/src/styles.css:127-145` |
| 滚动边缘渐隐 | `src/renderer/src/styles.css:166-226` |
| 全局 focus-visible | `src/renderer/src/styles.css:102-105` |
| `ToolCallState` 缺 `input` | `src/renderer/src/ToolCall.tsx:19-28` |
| 工具中文标签表（单一来源位置） | `src/renderer/src/ToolCall.tsx:30-39` |
| 现有摘要句式 | `src/renderer/src/TurnProcess.tsx:17-28` |
| 运行中/失败强制展开 | `src/renderer/src/TurnProcess.tsx:44` |
| `onToolCall` 已拿到 `args`（未透传） | `src/main/chat.ts:26-33, 188-209` |
| composer 控制行五控件 | `src/renderer/src/Composer.tsx:231-311` |
| `+` 按钮当前行为（插入 @引用，无预览条） | `src/renderer/src/Composer.tsx:233-262` |
| 消息列表内联 map（未抽组件） | `src/renderer/src/App.tsx:791-813` |
| 切 agent 强制重挂载 `key={activeId}` | `src/renderer/src/App.tsx:777` |
| 侧栏按 agent 分组 | `src/renderer/src/App.tsx:676-704` |
| 小地图锚点来源 | `src/renderer/src/Message.tsx:69` |
| 空态 hero 三件 | `src/renderer/src/EmptyState.tsx:15-48, 84-110` |
| 设置四分区 | `src/renderer/src/Settings.tsx:291-296` |
| 设置分区保活（visited mounted） | `src/renderer/src/Settings.tsx:104-111, 348-366` |
| 每 agent 渠道勾选 UI | `src/renderer/src/ModelsConfig.tsx:528-550` |
| 上下文环 popover 结构 | `src/renderer/src/ContextMeter.tsx:126-211` |
| 渠道 picker 结构 | `src/renderer/src/ChannelPicker.tsx:95-160` |
| `.workpanel` 窄屏消失 | `src/renderer/src/layout.css:34-38` |
| 已有样式完整性测试 | `tests/stylesheet-integrity.test.ts:1-60` |

### 附录 B：cc-haha 侧常量速查（施工时对照）

| 常量 | 值 | 用途 |
|---|---|---|
| `SIDEBAR_MIN/MAX/DEFAULT_WIDTH` | 240 / 480 / 280 | 侧栏拖拽 |
| `--sidebar-rail-width` | 72px | 折叠态 |
| `TabBar` 高度 | 52px | 标签条 |
| `TAB_CHIP` | h-7（28px）、`min-w-[112px] max-w-[200px]` | 标签 chip |
| `--chat-content-max-width` | 800px | 阅读列 |
| `--chat-font-size` | 15px，行高 1.7 | 正文 |
| `COMPOSER_TOOLBAR_CONTROL` | 28px 高 | 工具栏控件单一来源 |
| composer 卡片 | `rounded-xl + p-2` | 与空态共用 |
| `TOOLBAR_LOCATION_MIN_WIDTH` | 530px | composer 唯一断点 |
| Activity rail | `w-[340px]`，会话列让 352px | 活动轨 |
| Workspace split | `min-w min(420px,54%,100%-401px)` / `max-w min(70%,100%-401px)` | 至少留 401px |
| `WORKSPACE_SIDE_DEFAULT_WIDTH` | 860（min 420 / max 1120） | 工作区默认宽 |
| `ACTIVITY_AUTOCLOSE_GRACE_MS` | 2000 | 任务结束延迟关 |
| `SHELL_OUTPUT_COLLAPSED_LINES` | 12 | 终端输出折叠 |
| `MAX_HEADER_ICONS` | 3 | 折叠摘要图标上限 |
| `SEARCH_RESULT_MAX_ROWS` | 200 | grep/glob 结果表 |
| z 轴刻度 | base0 / raised10 / sticky20 / nav30 / scrim40 / drawer50 / dialog60 / sheet65 / dropdown70 / popover75 / tooltip80 / toast90 | 层级单一来源 |

---

*本文档基于 2026-10-22 对 `docs/cc-haha-analysis.md`、`docs/unix-brand-spec.md` 与 `D:\github\unix` 源码的实测读取。所有行号与常量均为实测，非引用转述。凡标「待用户确认」处未经用户拍板前不得施工。*
