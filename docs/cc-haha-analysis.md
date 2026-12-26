# cc-haha 0.7.5 源码分析报告

> 目的：把 cc-haha 的功能设计与 UI 结构移植到 UniX 桌面版。
> 方法：读源码，结论写到文件名 + 行号，可核对。
> 源码根：`D:\\github\\_ref\\cc-haha-075\\cc-haha-0.7.5`

---

## 全文导航

| 章 | 内容 |
|---|---|
| **0** | 覆盖范围（读了什么、没读什么） |
| **1** | 三个必答问题（先看这一章） |
| **2** | UI 与布局：骨架、composer、浮层、状态、快捷键 |
| **3** | 功能设计：一级模块、Provider/模型/Agent、对话、设置、编排 |
| **4** | 可移植清单（按价值排序，含依赖与难度） |

长文共 7 个二级章（A–G）：A 模块与设置、B 对话渲染、C UI 原语、D 编排、
E 布局骨架、F Composer、G 可移植清单。

---

## 0. 覆盖范围

**一句话**：桌面端（`desktop/src`）精读，CLI 运行时（`src/`、`adapters/`、`native/`、`runtime/`）跳过
——那是 cc-haha 的另一条产品线（命令行版），与桌面 UI 移植无关。

### 覆盖统计

| 目录 | 文件数 | 读了几个 | 状态 |
|---|---:|---:|---|
| `desktop/src/components/chat/` | 144（含测试） | 核心 14 个 | **精读** |
| `desktop/src/components/controls/` | 5 非测试 | 3 | **精读** |
| `desktop/src/components/layout/` | 22 非测试 | 9 | **精读** |
| `desktop/src/components/settings/` | 21 非测试 | 3（AgentManager 精读） | **精读 + 速读** |
| `desktop/src/components/activity/` | 5 非测试 | 2 | **精读** |
| `desktop/src/components/agentTeams/` | 21 含测试 | 4 | **精读** |
| `desktop/src/components/workbench/` | 30 含测试 | 3 | **速读** |
| `desktop/src/components/ui/` | 55 含测试 | 9 | **精读** |
| `desktop/src/components/trajectory/` | 10 非测试 | 3 | **速读** |
| `desktop/src/components/mobile/` | 6 非测试 | 3 | **速读** |
| `desktop/src/components/market/` | 12 非测试 | 2 | **速读** |
| `desktop/src/components/composite/` | 5 非测试 | 0 | **未读**（仅在引用处了解） |
| `desktop/src/pages/` | 主要 8 个 | 5 | **精读** |
| `desktop/src/pages/settings/` | 30 | 3（ProviderSettings 约 70%） | **精读 1 + 速读 2，其余 27 个未读**（用 i18n 键反推职责） |
| `desktop/src/stores/` | 48 非测试 | 9 | **精度不一**（chatStore 只读关键函数） |
| `desktop/src/theme/` | 10 | 2 | **精读** |
| `desktop/src/hooks/` | 42 | 4 | **精读** |
| `desktop/src/types/` | 23 | 5 | **精读** |
| `desktop/src/i18n/` | 5 locales | zh.ts 按命名空间取样 | **抽样**（当"功能词典"用） |
| `desktop/electron/` | 49 | 0 | **未读** |
| `desktop/src/assets/` | — | 0 | **跳过**（7.3 MB 图片） |
| `src/`（Ink TUI / CLI / tools / commands） | 约 2,100 | 3 | **跳过** |
| `adapters/` `native/` `runtime/` | 259 | 0 | **跳过** |
| `scripts/` `tests/` `site/` | — | 0 | **跳过** |
| 文档 `docs/internals/` `docs/desktop/` `AGENTS.md` | 7 篇 | 7 | **全读**（交叉验证用） |

可信度分级：**精读**=结论来自源码行号可核对；**速读**=读了入口与关键常量；
**推断**=从 i18n 键名/类型/文档反推，未读实现（正文已标注）；**未读**=不给结论。

---

## 1. 三个必答问题

### 1.1 cc-haha 的 agent 与 provider / model 是什么关系？怎么绑定？

**答案：Agent 只保存 model id，不绑定 provider；provider 是会话级运行时选择。**

三句原文证据：

1. i18n 明文（`i18n/locales/zh.ts`，键 `settings.agents.form.modelProviderHint`）：
   > "Agent 配置只保存模型 ID，不绑定 Provider；运行时使用会话当前的 Provider。"
2. `api/agents.ts:12-37` 的 `AgentDefinition` 里 `model` 是 `string | undefined`，**没有 `providerId` 字段**。
3. `components/settings/AgentManager.tsx:582-583` 写盘时：`modelChoice === 'inherit' ? null : modelChoice`
   —— 只存 id 或 null（继承）。

**绑定链路**：

```
用户会话选择（stores/sessionRuntimeStore.ts）
  RuntimeSelection = { providerId, modelId, effortLevel, openAIFastMode? }
        持久化 key "cc-haha-session-runtime"（:12），草稿用 "__draft__"（:29）
        ↓
components/controls/ModelSelector.tsx 显示 / 修改
        ↓
Agent 定义里的 model 只是"建议覆盖"：spawn 时若 agent.model 存在则用它替换 modelId
  值域 = useSettingsStore(state => state.availableModels)（当前 provider 的模型并集）
```

**七层覆盖优先级**（同名 agent，`AgentManager.tsx:78-86` `AGENT_SOURCE_ORDER`）：
`userSettings → projectSettings → localSettings → policySettings → plugin → flagSettings → built-in`。

**内置 Agent 的例外**：模型与 effort 可单独覆盖，但覆盖写在 `settings.json` 而非源文件，
`source` 仍是 `built-in`（`AgentManager.tsx:1011-1064`）。
`DEFAULT_CHOICE = "__default__"`（`:94`）表示"用构建自带的默认"。

**唯一例外是 Agent Teams 成员**：`types/team.ts:31-46` 的 `TeamMember` **同时有 `model` 和 `providerId`**
——组队时要能"这个成员用便宜的 haiku、那个用 opus"，且可跨 provider。

**有没有"预置 agent + 内置提示词"？有，六个**（`docs/internals/agent.md:27-131`）：

| 内置 Agent | 工具池 | 模型 | 用途 |
|---|---|---|---|
| `general-purpose` | 全部 | 继承 | 通用 |
| `Explore` | 全部减编辑类（**Bash 保留**） | Haiku | 快速探索，不改文件 |
| `Plan` | 同 Explore | 继承 | 架构规划 |
| `verification` | 同 Explore（可写 tmp） | 继承 | 独立验证，输出 PASS/FAIL/PARTIAL |
| `claude-code-guide` | Glob/Grep/Read/WebFetch/WebSearch | Haiku | 文档问答 |
| `statusline-setup` | Read + Edit | Sonnet | 状态栏配置 |

> 与 UniX 的关系：UniX 的"四个功能性智能体 + 9 个技能"是同一思路的更收敛版本，
> **不需要改**。要补的只有 `model` 字段（见 §4 第 8 位）。

### 1.2 对话界面的 composer 由哪些控件组成、怎么分组、什么顺序？

**九个控件、三段分组、一个唯一可伸缩项。**

`components/chat/ChatInput.tsx:1730-1946`：

```
┌──────────────────────────────────────────────────────────────────────┐
│ [ + ] [团队chip] [权限模式] [ 位置/分支/worktree   flex-1      ]      │  工具栏行
│                        [上下文环] [模式] [模型] [语音] [停止] [发送] │
└──────────────────────────────────────────────────────────────────────┘
```

实测顺序（左 → 右）：

| # | 控件 | 桌面尺寸 | 手机尺寸 | 行号 |
|---|---|---|---|---|
| 1 | `+` 能力抽屉 | 28×28，图标 16 | 44×44，图标 18 | `:1750-1764` |
| 2 | Agent Team chip（条件） | — | — | `:1795-1797` |
| 3 | 权限模式选择器 | h-7 | h-11 圆钮 | `:1799-1808` |
| 4 | 位置 / 分支 / worktree | `min-w-0 flex-1` **唯一可伸缩** | 移出工具栏 | `:1810-1845` |
| 5 | 上下文用量环 | 28 高 | 隐藏（收进抽屉） | `:1858-1873` |
| 6 | 精简/标准模式 | 28 高 | sheet | `:1874-1878` |
| 7 | 模型选择器 | `h-7 max-w-[220px]` 无填充 | `max-w-[112px]` | `:1879-1893` |
| 8 | 语音输入 | 28 高 | 28 高 | `:1894` |
| 9 | 停止（条件）+ 发送 | 32×32 圆形 `accent` | 44×44 | `:1895-1946` |

**分组规则**（`ChatInput.tsx:1730-1734`）：

```
[leading: + ]   [location: flex-1 min-w-0 truncate]   [trailing: 5 个 28px ghost 控件 + 发送]
                                              gap-2（手机 gap-1）
```

- trailing 的 `gap` 固定 **4px**，控件之间**不分组、不加分隔线**。
- 九个控件里八个是 28px 高的同款 ghost 控件——这是"一行不散"的根本原因。
- 统一常量 `COMPOSER_TOOLBAR_CONTROL`（`chat/composerMenuStyles.ts:31-32`）就是这条 28px 的单一来源。

**唯一断点是 530px**（`TOOLBAR_LOCATION_MIN_WIDTH`，`:130`；判定在 `:377`）：

| 宽度 | 行为 |
|---|---|
| ≥530px | 全在一行 |
| <530px 或手机 | 模型 chip 收到 112px；权限选择器只留图标；**位置控件移到卡片下方独立一行**；`+` 与发送放大到 44px |
| 手机且已有消息 | 位置行完全不渲染（项目名已在顶栏） |

**卡片几何**（`ChatInput.tsx:1417-1452`，与 `EmptySession.tsx:1031-1038` **完全相同**）：

```html
<div class="glass-panel glass-panel--composer relative flex flex-col overflow-visible
            rounded-[var(--radius-xl)] p-2">
```

- 外壳 padding 恒 `p-2`（8px），编辑器与工具栏各自带内缩 → **任何一行增删都不改卡片外框**。
- 这就是"草稿发出去变成会话时卡片不位移"的原因。
- hero 态 `max-w-3xl`（768px），普通态 `max-w-[var(--chat-content-max-width)]`（800px）。
- `composer-fade` 让卡片上方最后 28px 正文渐隐进页面底，而非被硬切线切断。
- `overflow-visible` 是必需的：`+` 抽屉、模型下拉、@ 引用菜单都要从卡片里溢出去。

**提交路径的 8 道判断**（`handleSubmit`，`:890` 起）：
问题未答早退(`:893`) → lean+plan toast(`:895`) → `/btw` 侧聊(`:908`) →
slash UI 动作分派(`:918-944`) → **显示内容与发送内容分离**(`:960-965`) → 团队包装(`:959`) →
可发送判定(`:423-427`) → 发送成功后清草稿(`:1075-1089`)。

### 1.3 哪些功能是 UniX 现在缺、且值得移植的？

按价值排序，完整论证见 §4：

| 排名 | 功能 | 依赖 | 难度 | 一句话理由 |
|---|---|---|---|---|
| 1 | **Provider / 模型映射体系** | settings.json 持久化；模型能力表；OAuth（可延后） | 中 | UniX 只有 openai-compatible/ollama/offline 三个实现，没有槽位抽象 |
| 2 | **Composer 能力抽屉（`+` 菜单）** | 技能/连接器/agent 列表 | 中 | 一个 288px 面板收起 9 个子系统，控制行不必再变长 |
| 3 | **工具调用的工具族分类摘要** | 需要透传工具入参 | **低** | UniX 是"6 个步骤 · 2 次写入"，cc-haha 是"思考 2 次 · 读取 3 个文件 · 运行 1 条命令" |
| 4 | **可拖拽侧栏 + Activity 轨道 + 工作区三态** | 布局从 Grid 改 Flex | 中 | UniX 侧栏只能折叠到 0，不能拖 |
| 5 | **设计系统强制测试** | 无 | **低** | cc-haha 用测试锁死 8 级字号/圆角刻度，UniX 无此约束 |
| 6 | **权限/提问卡片的形态**（非流程） | — | 低 | ⚠️ 与 UniX"白名单即权限"决策冲突，只吸收"已响应折叠成一行"等形式 |
| 7 | **虚拟化 + 滚动位置管理** | 消息列表需先从 App.tsx 抽出 | 中 | 优先级低，长会话出现后变阻塞 |

**明确不建议移植**：逐次权限弹窗（与核心决策冲突）、五语言 i18n、IM 八平台、
Agent Teams 1280px 画布、Computer Use（与工具白名单安全模型难对齐）。

---

---

## A. 一级模块与设置体系

## A.1 一级功能模块（14 个）

按"解决什么问题"归类，全部对应到具体代码位置：

| # | 模块 | 解决什么问题 | 主入口 |
|---|---|---|---|
| 1 | **会话（Session）** | 一个工作目录 = 一条可续的对话；重启后接得上 | `pages/ActiveSession.tsx`、`stores/chatStore.ts`、`src/server/services/sessionService.ts`(5424 行) |
| 2 | **工作区（Workspace）** | 让用户在对话旁边看文件、看 diff、开浏览器、开终端，不用切窗口 | `components/workbench/WorkspaceSurface.tsx`、`lib/workspace/types.ts` |
| 3 | **模型接入（Providers）** | 一个界面接任意 Anthropic/OpenAI 兼容端点，四个官方账号免密钥 | `pages/settings/ProviderSettings.tsx`(2438 行) |
| 4 | **Agent 定义（Agents）** | 把"用哪个模型、哪些工具、什么提示词"存成可复用的 Markdown | `components/settings/AgentManager.tsx`(1425 行)、`src/tools/AgentTool/loadAgentsDir.ts`(737 行) |
| 5 | **子 Agent（Subagent）** | 把大任务拆给多个并行探索者，主线程不被淹没 | `src/tools/AgentTool/AgentTool.tsx`(1377 行)、`pages/SubagentRunPage.tsx`(956 行) |
| 6 | **Agent Teams** | 多个 agent 组队、共享任务板、互发消息、有 leader | `components/agentTeams/*`、`src/server/services/teamService.ts`(3112 行) |
| 7 | **会话委派（Delegation）** | 把当前会话上下文交给另一条会话继续，而不复制粘贴 | `components/sessionDelegation/*`、`sessionDelegationStore.ts` |
| 8 | **Worktree 隔离** | 让实验性改动不污染主工作区 | `src/server/services/workspaceService.ts`(1926 行) |
| 9 | **技能（Skills）** | 领域知识打包成可注入的片段，按需挂载 | `components/skills/*`、`src/skills/`(58 文件)、`src/services/skillSearch/` |
| 10 | **MCP / 连接器** | 外部工具与数据源 | `pages/McpSettings.tsx`(1150 行)、`src/services/mcp/`(36 文件) |
| 11 | **插件 / 市场** | 技能+Agent+Hook+MCP 打包分发 | `components/plugins/*`、`components/market/*` |
| 12 | **定时任务** | Cron 触发无人值守的会话 | `pages/ScheduledTasks.tsx`、`src/server/services/cronScheduler.ts`(1102 行) |
| 13 | **记忆** | 项目级 Markdown 记忆，跨会话累积 | `pages/settings/MemorySettings.tsx`、`src/services/SessionMemory/` |
| 14 | **诊断 / 用量** | 出问题时能定位；平时看 token 花在哪 | `pages/settings/DiagnosticsSettings.tsx`、`features/tokenUsage/*` |

另有两个横切能力：**Computer Use**（截图/点击/输入，`src/server/api/computer-use.ts` 1196 行）与
**IM 接入**（`adapters/`，8 个平台）。

## A.2 模型 / Provider 体系

### 1.15.1 三层数据结构

`types/provider.ts`：

```ts
ApiFormat        = anthropic | openai_chat | openai_responses      (:3)
ModelApiFormat   = ApiFormat | gemini
ProviderAuthStrategy = 5 种                                         (:8-13)
ProviderRuntimeKind  = anthropic_compatible | openai_oauth
                     | grok_oauth | deepseek_oauth                  (:15)
ModelMapping = { main, fable?, haiku, sonnet, opus }                (:17-23)
```

`SavedProvider`（`:55-74`）是一个 provider 的完整定义：
`id / name / presetId / apiFormat / baseUrl / apiKey / authStrategy / models: ModelMapping /
model1mSupport / autoCompactWindow / modelContextWindows / toolSearchEnabled /
disableExperimentalBetas / supportsNestedToolResultMedia / requestCompatibility /
imageGeneration / notes / order`。

**ModelMapping 的五个槽位是全系统最关键的抽象**：CLI 内部永远只说"用 haiku/sonnet/opus"，
每个 provider 自己声明这三个别名指向哪个真实 model id。所以换供应商不需要改任何业务代码。
`main` 是默认槽，`fable` 可选（`BUILT_IN_MODELS = ['haiku','sonnet','opus','fable']`，`AgentManager.tsx:88`）。

`requestCompatibility`（`:44-53`）是"兼容性旋钮"：非标准端点经常在
`max_tokens` 字段名、采样参数、推理参数、并行工具调用、结构化输出上各有怪癖，
这些不写成代码分支而写成数据。

### 1.15.2 ProviderSettings 页面设计（2438 行）

结构（`:290-314`）：`SettingsPageHeader` + 两个 action（"导入 cc-switch" / "添加模型"）。

列表是**可拖拽排序**的卡片栈（`@dnd-kit`，`:2-4` import；`SortableContext` 在 `:322-326`）：
- 排序持久化到 `providerOrder`，`defaultProviderOrder`（`:115-120`）保证四个官方项永远在末尾、
  且未知 id 被丢弃（`normalizeProviderOrder`，`:122-141`）。
- 每张卡：name + subtitle + badges + 展开后是完整表单。
- **四个官方 provider 是内建项而非记录**（`ProviderListItem`，`:157-162`）：
  `claude-official / openai-official / grok-official / deepseek-account`。
  它们没有 baseUrl/apiKey，只有登录按钮；激活即"默认"（`Badge tone="brand"` + "默认"）。
- cc-switch 导入（`CcSwitchImportModal`）：这是从竞品配置一键迁移的入口，是拉新设计。

添加/编辑表单（`:1923-2310`）字段顺序：
1. 配置名称（`name`）
2. 预设选择（`presetLabel`，`:1734`，带赞助商星标 `:1742`）
3. 接口地址（`baseUrl`，placeholder `https://api.example.com/anthropic`，
   帮助文案明确"填 /v1 之前的部分，系统自动补全"）
4. API 密钥（`sk-...`，带显示/隐藏切换 `:1985`）
5. 获取密钥 / 推广链接 chip（`:1995-2023`）
6. **模型映射**五项（`MODEL_SLOT_LABEL_KEYS`，`:107-113`）：
   主模型 / Fable / Haiku / Sonnet / Opus，每行带一个 **"1M"** 复选框（`:2096`）
   和一个上下文窗口输入（`:2245-2248`）
7. "拉取模型"按钮（`handleFetchModels`，`:1660`）——探测 `/models` 端点，
   失败区分"上游拒绝"与"我们自己的服务不可达"（`:1668-1670` 注释）
8. 未知模型兜底窗口 `autoCompactWindow`（`:2268`）
9. 高级兼容设置 `ProviderRequestCompatibilityFields`（`:2180-2189`）
10. 图片生成 `ProviderImageGenerationFields`
11. 备注
12. 直接编辑 `settings.json` 的入口（`:2305`）

**"1M" 复选框是一个非常具体的设计**（tooltip 在 `:2091` 附近的 i18n 键 `model1mSupportTooltip`）：
勾上时模型名追加 `[1m]`、上下文窗口自动填 1,000,000；
勾错会让自动压缩不触发、请求撞上服务商硬限制。所以它配了长 tooltip 而非一句话。

### 1.15.3 ModelSelector（1046 行）——会话内换模型

不是"一个下拉框"，而是**per-session 运行时的完整选择器**：

`stores/sessionRuntimeStore.ts`：
- `RuntimeSelection = { providerId, modelId, effortLevel, openAIFastMode? }`。
- 每条会话一份，持久化 key `cc-haha-session-runtime`（`:12`）；
  草稿会话用哨兵 key `DRAFT_RUNTIME_SELECTION_KEY = '__draft__'`（`:29`）。
- `pendingRuntimes` 是一个 `WeakSet`（`:17`），用途：**服务器返回的会话列表可能比本地选择旧**，
  在服务器确认之前不允许它覆盖用户刚点的选择。这是一个很细的竞态修复。
- `RETIRED_GROK_MODEL_IDS`（`:18-27`）：下线的模型 id 列表，用于把旧选择迁移到替代模型，
  而不是显示一个选不中的幽灵。

`lib/runtimeSelection.ts` 四个纯函数负责全部折算：
`resolveDefaultRuntimeSelection / normalizeRuntimeSelection / reconcileRuntimeSelection /
resolveProviderSlotModelId / resolveActiveProviderRuntimeSelection`。

effort 折算是最复杂的一段（`ModelSelector.tsx:799-833`）：
每个模型声明 `supportedReasoningEfforts` 与 `defaultReasoningEffort`；
换模型时按"显式选择 → 新模型默认 → 当前档 → 第一档"四级回退，且要过
`normalizeModelReasoningEffort`（供应商相关的合法值映射）。
`OFFICIAL_MODELS`（`constants/modelCatalog.ts:5-74`）里除 `Haiku 4.5`（200k）外全部标 `context: '1m'`，
且都支持五档 effort。

### 1.15.4 AgentManager（1425 行）——Agent 的定义与作用域

`components/settings/AgentManager.tsx` 常量：
- `AGENT_COLORS`：8 色映射到主题 token（`:67-76`），不是硬编码 hex。
- `AGENT_SOURCE_ORDER`（`:78-86`）：
  `userSettings → projectSettings → localSettings → policySettings → plugin → flagSettings → built-in`
  ——**这是同名 agent 的覆盖优先级**，用户自己的覆盖项目、项目覆盖插件、内置永远最后。
- `NAME_PATTERN = /^[a-z0-9](?:[a-z0-9_-]{0,62}[a-z0-9])?$/ `（`:95`）：小写开头结尾，中间允许 `_-`，总长 64。
- `ToolAccessMode = 'inherit' | 'none' | 'custom'`（`:96`）：继承父 / 不给工具 / 自选。
- `TOOL_CATEGORY_ORDER = readSearch | modify | execute | workflow | other`（`:99`），
  `TOOL_METADATA`（`:100-117`）给 17 个工具逐个标分类 + 描述键：
  Read/Glob/Grep/WebFetch/WebSearch（读）/ Edit/Write/NotebookEdit（改）/
  Bash/PowerShell（执行）/ TodoWrite/Skill/ToolSearch/EnterWorktree/ExitWorktree（流程）/
  StructuredOutput（其他）。

`api/agents.ts`（121 行）的 `AgentDefinition`（`:12-37`）区分了三件事：
- **来源** `source` + `baseDir`：文件在哪个目录、由谁提供；
- **可写性** `editable` / `overridable`：内置的只能"覆盖"，不能改源文件；
- **覆盖链** `overriddenBy` / `override` / `isActive`：谁被谁盖掉了。

REST 端点（`:87-121`）：`GET/POST /api/agents`、`PUT/DELETE /api/agents/:name`、
`PUT /api/agents/:name/override`、`DELETE .../override`、`POST /api/agents/reload?sessionId=`。
最后这个 `reload` 是热重载：在运行中的会话里改 agent 定义，下一次 spawn 立即生效。

Agent 定义文件格式（`src/tools/AgentTool/loadAgentsDir.ts:74-102` 的 `AgentJsonSchema`）：
`description / tools / disallowedTools / prompt / model / effort / permissionMode / mcpServers /
hooks / maxTurns / skills / initialPrompt / memory / background / omitClaudeMd / color / isolation`。
——`isolation: 'worktree'` 让这个 agent 在独立 git worktree 里跑。

## A.3 设置体系：15 个分区

`pages/Settings.tsx:53-69` 的 `SETTINGS_NAV`（顺序即右侧导航顺序）：

| # | key | 中文名 | 负责什么 | 页面文件 |
|---|---|---|---|---|
| 1 | providers | 模型配置 | 供应商、密钥、模型映射、兼容性、图片生成 | `settings/ProviderSettings.tsx`(2438) |
| 2 | general | 通用 | 主题、语言、缩放、发送方式、权限默认、effort、思考、编辑器、Agent Teams、并发上限、自动回答、Ultracode、自动做梦、通知、网络、WebSearch、Trace、会话保留、存储位置 | `settings/GeneralSettings.tsx`(1862) |
| 3 | voice | 语音输入 | 录音设备、语言、模型下载、转写测试、快捷键 | `settings/VoiceInputSettings.tsx`(580) |
| 4 | h5Access | H5 访问 | 手机浏览器访问同一会话（开关、端口、令牌、二维码） | `settings/H5AccessSettings.tsx`(543) |
| 5 | adapters | IM 接入 | Telegram/飞书/微信/钉钉/WhatsApp/企微/QQ/Slack 八平台配置 + 配对管理 | `AdapterSettings.tsx`(1653) |
| 6 | terminal | 终端 | 宿主机 Shell、Windows 下启动 Shell 与 Bash 路径 | `settings/TerminalSettings.tsx` |
| 7 | mcp | MCP | STDIO/HTTP/SSE 三类传输、三种作用域（项目私有/项目共享/全局） | `McpSettings.tsx`(1150) |
| 8 | agents | Agents | 见 1.15.4 | `components/settings/AgentManager.tsx` |
| 9 | skills | 技能 | 按来源分组列出所有技能，可读正文与源码 | `settings/SkillsSettings.tsx` |
| 10 | memory | 记忆 | 三栏：项目 → 记忆文件 → 编辑器/预览 | `settings/MemorySettings.tsx` |
| 11 | plugins | 插件 | 已装插件、健康状态、暴露能力，批量启用/禁用/更新/卸载 | `settings/PluginsSettings.tsx` |
| 12 | pets | 宠物 | 桌面悬浮机器人窗口 | `settings/PetsSettings.tsx` |
| 13 | computerUse | Computer Use | 开关 + 风险确认 + Python 解释器 + 平台检测 | `ComputerUseSettings.tsx` |
| 14 | activity | Token 用量 | 90 天热力图、模型构成、技能/连接器排行、分享图 | `pages/ActivitySettings.tsx`(224) |
| 15 | diagnostics | 诊断 | 日志大小/事件数/24h 警告、最近事件、导出诊断包、Doctor、重置 UI、重建索引 | `settings/DiagnosticsSettings.tsx` |
+1 | about | 关于 | 版本、更新日志、检查更新、更新代理 | `settings/AboutSettings.tsx`（分隔线之下，`Settings.tsx:72`） |

### 设置页骨架组件 SettingsSection.tsx（五个件 + 一个 KPI）
`components/settings/SettingsSection.tsx`：

| 件 | 用途 | 关键度量 | 行号 |
|---|---|---|---|
| `SettingsPageHeader` | 页面头 | 标题 **22px** semibold + 说明 **13px** tertiary，右上 actions | `:41-55` |
| `SettingsSection` | 分组标题 | **13px** semibold，`mt-7` | `:72-87` |
| `SettingsGroup` | 分组容器 | 白卡 + 发丝分隔行 | — |
| `SettingsRow` / `SettingsSwitchRow` | 单行设置 | 左标签右控件，开关行整行可点 | — |
| `SettingsBlock` | 块级内容 | 无行内边距，用于嵌套表单 | — |
| `SettingsStat` | KPI 磁贴 | **12px** 标签 + **22px** 数字 | `:297-312` |

页面容器约定（`:21-24` 注释）：`max-w-[1120px]` 居中、40px 水平 gutter、36px 顶部间距，
**由外层滚动容器提供**而不是每页各写一遍。

### 通用设置的分区行号（GeneralSettings.tsx）
`uiZoom`(779) → `appearance`(868) → `language`(929/931/940) → `agentPreferences`(966) →
`notifications`(1198) → `network`(1231) → `webSearch`(1365) → `trace`(1460) →
`sessionRetention`(1482) → `storage`(1540)。
顺序即"改得越频繁越靠上"，低频的存储位置放最后。

### UserSettings 全字段（`types/settings.ts:155-186`）
`theme / locale / uiZoom / responseLanguage / outputStyle / chatSendBehavior / defaultPermissionMode /
effortLevel / thinkingEnabled / defaultEditor / leanModeEnabled / agentTeamsEnabled /
maxConcurrentSubagents / autoDreamEnabled / autoQuestion / autoQuestionTimeoutMinutes /
cleanupPeriodDays / desktopTerminal / network / webSearch / updateProxy`。
`PermissionMode` 六值（`:3`）、`EffortLevel` 五值（`:5`）、`THEME_MODES` 六项（`:15`）。

保留期常量：`DEFAULT_CLEANUP_PERIOD_DAYS = 365`、`MAX = 3650`（`settingsStore.ts:60-62`）；
`UI_ZOOM_MIN/MAX/STEP/DEFAULT`（`:53-56`）。

---

## B. 对话与消息渲染

## B.1 数据模型：一条消息的三种形态

`types/chat.ts` 里三个类型贯穿全链：

1. **协议层** `ServerMessage`（`:91-195`）：来自 WebSocket 的原始帧，
   `content_start / content_delta / tool_use_complete / tool_result / message_complete /
   api_retry / streaming_fallback / team_* / paged_history` 等 20 余种。
2. **存储层** `UIMessage`（`:364-425`）：12 种 message，按"一条消息一件事"拆分：
   `user_text / assistant_text / thinking / tool_use / tool_result / background_task /
   system / compact_summary / goal_event / memory_event / task_summary / error`。
   拆分的意义：`tool_use` 与 `tool_result` 是**两条**消息，靠 `toolUseId` 配对，
   这样流式到达时可以先渲染卡片再填结果。
3. **渲染层** `RenderItem`（`MessageList.tsx:865` `buildRenderModel`）：
   把存储层的平铺列表聚成可折叠单元，见下节。

`ChatState`（`:212`）只有 6 个值：`idle / thinking / compacting / tool_executing /
streaming / permission_pending`——UI 的"现在在干嘛"完全由这一个枚举驱动。

## B.2 渲染模型：从平铺消息到可折叠单元

`components/chat/MessageList.tsx:865` 的 `buildRenderModel` 做五件事：

1. **工具聚合**：连续的 `tool_use`/`tool_result` 收成一个 `tool_group` RenderItem。
2. **团队卡片**：`team_*` 事件收成 `team_card`。
3. **提问卡片**：`AskUserQuestion` 的工具调用提升为 `ask_user_question` 独立卡（不折叠进 group）。
4. **后台任务**：`background_task` 单独一条，不参与折叠。
5. **thinking 与文本分离**：`thinking` 块独立渲染，不混进正文。

结果：一次"读 4 个文件 + 跑 2 条命令"的 turn 在屏幕上只占 **1 行**，
展开才见 6 个子行。

## B.3 工具调用的两级折叠

### 第一级：ActivityGroup（一次 run 的折叠摘要）
`components/chat/ActivityGroup.tsx`（515 行）：

折叠态是**一行 28px**（`:288-333`）：
```
[图标] 思考 2 次 · 读取 3 个文件 · 运行 1 条命令        3.2s
```
- 图标 14px，最多显示 3 个不同工具族的图标（`MAX_HEADER_ICONS=3`，`:57`）。
- 文字 13px；耗时用 **mono 11px**（`tabular-nums`）。
- 状态色：失败红 / 待批琥珀 / 进行中蓝 / 完成中性（`rowStatus` 推导在
  `ToolCallBlock.tsx:206-218`）。
- 摘要文案来自 `toolGroup.*` i18n 键（`toolGroup.readMany = '读取 {count} 个文件'`、
  `toolGroup.thoughtMany = '思考 {count} 次'` 等 26 条），**复数形式是中英文分开写的**，
  不用 Intl.PluralRules——中文没有复数但"1 个/3 个"都要显式写。

展开态（`:339-351`）：竖向时间轴。
- 轨道：`left-[10.5px]` 的 1px 竖线（`.timeline-rail`，`:70-80`）。
- 每个 think 步骤是**空心 2px 圆点**，内容 `pl-[30px]`。
- 每个工具步骤是 `ActivityToolRow`，比折叠态多一行结果预览。
- **点击行会 pin 住**：默认"进行中展开、完成后折叠"，一旦用户手动点过，
  该 run 的展开状态就固定为用户的选择，不再被自动折叠覆盖。

手机端（`:184-272`）：同样的内容改成 `MobileBottomSheet`（`presentation='sheet'`），
因为屏幕宽度放不下时间轴缩进。

### 第二级：ToolCallBlock 单条详情（1784 行）
`chrome: 'card' | 'row'`（`:58`）：
- `row` 是嵌在 ActivityGroup 里的紧凑行；
- `card` 是独立卡片（例如 `AskUserQuestion` 提升出来的、或轨迹视图里的）。

`ToolRowStatus` 六态（`:65` + `:206-218` 推导）：
`idle / running / waiting / done / error / stopped`。

按工具类型分流渲染（`toolCallPresentation.ts` 152 行 + `ToolCallBlock` 内多个 `renderXxx`）：

| 工具族 | 渲染 | 关键常量 |
|---|---|---|
| `Bash` / `PowerShell` | 终端块：输入 `$ command` + 输出等宽文本，默认折叠 12 行 | `SHELL_OUTPUT_COLLAPSED_LINES=12`（`:113`） |
| `Edit` | DiffViewer 内嵌（old_string/new_string） | — |
| `Write` | 内容预览，120 行 / 30000 字符上限 | `:95-96` |
| `Read` | 行数统计，剔除 `<system-reminder>` 后计数 | `toolCallPresentation.ts:139-143` |
| `Grep` / `Glob` | 解析成结构化结果表，最多 200 行 | `SEARCH_RESULT_MAX_ROWS=200`（`:97`），解析在 `toolCallPresentation.ts:79-109` |
| `TodoWrite` | 勾选清单 | `parseTodos`（`:124-136`） |

**三项去重规则**（都写进了注释，说明踩过坑）：
1. 终端块的输入 JSON 不再显示 `command`/`description`（`SHELL_ECHOED_INPUT_KEYS`，`:111`）
   ——`$ command` 那行已经显示了，再列一遍是纯噪音。
2. `Edit` 去重：同一 `file_path` 的多次编辑在摘要里只算一个"编辑 N 个文件"（`activityGroupModel.ts:124-160`）。
3. 空结果替换：CLI 侧永不发空 `tool_result`，会用
   `(<Tool> completed with no output)` 占位（`ToolCallBlock.tsx:121-125` 注释），
   因为 prompt 尾部一个空结果会让部分模型输出乱码。

## B.4 动词与措辞（自然语言的单一来源）

`toolCallPresentation.ts:12-32` `TOOL_VERB_KEYS`：每个工具 → 一个人话动词键。
`activityGroupModel.ts:59-73` `TOOL_VERBS`：折叠摘要用的动名词。
`toolGroup.*` 26 条 i18n：摘要句式的模板。

三层分离的好处：同一工具在"单行摘要"、"卡片标题"、"轨迹表"三处措辞一致，
但句式可以不同（"读取 3 个文件" vs "读取" vs "Read"）。

## B.5 ThinkingBlock（196 行）
- 折叠：**一行 28px**（`h-7`），Brain 图标 15px + 单行截断预览（`:66-74`）。
- 展开：`max-h-[300px]` 内部滚动，左侧 1px 发丝线做视觉引用（`:76-98`）。
- 流式时标题用 shimmer 动词（"思考中"），完成后变成"思考了 N 秒"。

## B.6 AssistantMessage（307 行）
- **文档式布局判定** `shouldUseDocumentLayout`（`:294-307`）：
  内容超过一定长度或含标题/代码块时切成"文档段落"排版（更紧的段距、无气泡），
  否则用气泡。这是"短回复像聊天、长回复像文档"的分界。
- 最多 3 张附带卡片（`MAX_CARDS=3`，`:49`），再多收进"还有 N 项"。
- 流式光标：`h-4 w-0.5 animate-shimmer bg-[var(--color-brand)]`（`:232-234`）。
- **只有 turn 结束**才渲染 `MessageActionBar` + `TurnCompletionStamp`（`:278-287`）
  ——流式中的每一帧都挂复制/编辑按钮会让 DOM 每秒重建。

## B.7 UserMessage（307 行）
- 气泡：`max-w-[82%] lg:max-w-[640px]` + `rounded-[var(--radius-lg)]
  bg-[var(--color-surface-user-msg)] px-3.5 py-2.5`（`:88-96`）。
  右对齐；82% 是防止长用户消息吃掉整行、看不出是"我"说的。
- **用户文本按字面渲染，不解析 Markdown**（`:93-95` 注释）：
  用户打了 `# 标题` 就该看到 `# 标题`，不能被渲染成 H1——那会让人以为自己写了格式。
  头像/文件引用另行处理。
- teammate 消息例外：走 Markdown + 带边框卡片（`:209-219`），因为它本质是 agent 产出。
- 编辑态 `UserMessageEditor`（`:238-257`），编辑后可重新发送并 fork 分支。

## B.8 MessageActionBar（169 行）——hover 条的三个细节
- 三种动作：复制 / 分支（fork）/ 编辑。统一 `h-6 w-6` 的 chip（`:27-32`）。
- `placement: 'inline' | 'overlay'`（`:66`）：
  `overlay` 是 **零高度、向下溢出**的盒子，不占正文高度；
  但仍留在文档流里而不是绝对定位——因为绝对定位时短消息（"hi"）的 hover 壳比它窄，
  指针移向编辑按钮的途中就离开了壳，条会闪掉（`:52-65` 注释，issue #1616）。
- `alwaysVisible`（`:46-51`）：turn 收尾那一条不需要 hover 门控。

## B.9 长对话虚拟化（MessageList 的核心工程）

阈值（`MessageList.tsx:1631-1657`）：

| 常量 | 值 | 含义 |
|---|---|---|
| `VIRTUALIZE_MIN_RENDER_ITEMS` | 120 | 渲染项超过 120 才开始虚拟化 |
| `VIRTUALIZE_MIN_CONTENT_CHARS` | 120_000 | 内容超过 12 万字符才开始 |
| `TOUCH_H5_*` | 减半 | 触屏设备阈值减半（滚动更卡） |
| `VIRTUAL_OVERSCAN_PX` | 1200 | 视口上下各多渲染 1200px |
| `VIRTUAL_MIN_ITEM_HEIGHT` | 24 | 行高下限 |
| `VIRTUAL_MAX_ITEM_HEIGHT` | 24_000 | 行高上限（防止单条超长消息把窗口撑爆） |
| `VIRTUAL_DEFAULT_VIEWPORT_HEIGHT` | 720 | 首帧未测量时的兜底视口高 |
| `AUTO_SCROLL_BOTTOM_THRESHOLD_PX` | 48 | 距底 48px 内算"在底部"，自动跟随 |
| `SCROLL_BOTTOM_SENTINEL` | 1_000_000_000 | 滚到底用一个巨大 scrollTop，不依赖实际高度 |
| `MAX_SCROLL_SNAPSHOTS` | 100 | 滚动位置快照上限 |

关键实现：
- `buildVirtualTranscriptWindow`（`:2186`）：按累计高度二分找可视窗口。
- `VirtualSpacer`（`:2228-2255`）：未渲染区的占位按 **800px 分块**，
  不是一整块——一整块的 spacer 高度变化会让滚动条位置跳。
- 行高是**测量后缓存**的，`disclosureKey`（`ToolCallBlock.tsx:80`）保证虚拟行卸载/重挂载后展开状态不丢。
- 两个虚拟化条件是 "或" 关系：短但密的会话（120 项）和长但稀的会话（12 万字符）都会触发。

## B.10 滚动与"回到底部"
- `isAwayFromLatest` → 右下角浮出圆形按钮
  `glass-panel absolute bottom-4 right-5 z-20 rounded-full`（`:4004-4018`），
  带新消息计数徽标。
- z-20 是刻意的：它要盖过正文（z-0）但在 Activity 面板（`--z-scrim`=40）之下。
- 自定义滚动条 `CHAT_SCROLL_AREA_CLASS`（`:1672-1685`）：滚动条只在 hover 时变宽可见，
  避免常驻的灰条割裂阅读列。

## B.11 权限对话框 PermissionDialog（437 行）
三个尺寸常量（`:50-59`）：
- `PENDING_CARD`：待批卡片。
- `RESOLVED_ROW`：已响应折叠成**一行 9px 高**（`:122-137`）——已处理的事不该继续占屏。
- `INSET_BLOCK`：卡片内的代码块。

待批卡片结构（`:146-165`）：30px 图标块 + warning 徽章 + 标题 + 预览。
预览按工具分流（`renderPermissionPreview`，`:61-84`）：
`Edit`/`Write` 出 DiffViewer（让用户在批准前看到**具体改哪几行**），
`Bash` 出 `$ command` 等宽块。

动作区（`:214-241`）：主按钮"允许"、"本会话始终允许"（`allowForSession`），
右侧 ghost "拒绝"。**危险操作把 allow 放在左边、deny 在右**，遵循"主行动在左"的阅读顺序。

`ExitPlanModePermissionDialog`（`:246` 起）是独立分支：计划模式退出时展示完整计划，
且可携带 `executionRuntime` 覆盖（批准后用什么模型/effort 执行）。

## B.12 提问卡片 AskUserQuestion（687 行）
- 头部 42px（`:468`）：图标 + 问题标题。
- 多问题时的问题页签：`h-7` chip（`:487-513`），已答的显示勾。
- 选项卡（`:549-553`）：选中态 `bg-[var(--color-brand-soft)] shadow-[inset_0_0_0_1.5px_var(--color-brand)]`
  ——用 inset box-shadow 而非 border，避免 1.5px 边框引起的布局抖动。
- 自由文本输入：`min-h-[72px] max-h-48` 的 textarea（`:592-608`）。
- 提交后整卡折叠成一行（`:615-639`）。
- **"聊聊这个问题"**（`:405-441`）：走 denial 通道，把问题变成一条用户消息让模型解释
  ——不是简单忽略，而是让用户能追问。

## B.13 Turn 完整流程

```
用户按 Enter
 → ChatInput.handleSubmit（:890）八道前置判断
 → chatStore.sendMessage（:3432）
     ├─ 乐观插入 user_text（awaitingReplay: true，:3510）
     ├─ 启动 elapsedSeconds 每秒累加定时器（:3515-3519）
     └─ ws.send({type:'user_message', content, contentForModel})
 → 服务端 SSE/WS 帧
     ├─ content_start     → 追加 assistant_text 空壳
     ├─ content_delta     → 尾部追加（思维链进 thinking 消息）
     ├─ tool_use_complete → 插入 tool_use 消息 → buildRenderModel 聚合
     ├─ tool_result       → 按 toolUseId 配对填充
     ├─ message_complete  → 落定，清 awaitingReplay
     └─ api_retry / streaming_fallback → 出重试卡
 → 会话空闲 → ChatState=idle → ActivityGroup 折叠 → MessageActionBar 出现
```

`respondToPermission`（`chatStore.ts:3627`）走独立通道；`setSessionRuntime`（`:3687`）
与 `setSessionPermissionMode`（`:3698`）在**运行中**修改会同步到服务端并重启 CLI。
`stopGeneration`（`:3704`）发 `interrupt`，且区分"停当前 turn"与"停后台任务"
（COMPSER 里两个不同的停止按钮，`ChatInput.tsx:1895-1908` vs `:1926-1946`）。

---

## C. UI 原语与主题体系

## C.1 Button：12 种 variant 与 5 档尺寸

`components/ui/Button.tsx`（254 行），`ButtonVariant`（`:6-37`）：

| variant | 用途 | 关键点 |
|---|---|---|
| `primary` | 主按钮 | **墨黑填充**，hover 变浅墨。注释明确："刻意不是品牌色——陶土色留给品牌、发送键和选中"（`:88-94`） |
| `accent` | 发送键专用 | 静息即陶土实心；拆出来而非替换 primary 的理由写在注释里 |
| `secondary` | 次级 | |
| `tonal` | 柔和底 | 只在软底上，**从不反色** |
| `tonal-outline` | 陶土描边 → hover 实心 | 市场页"安装"按钮 |
| `ghost` | 幽灵 | |
| `danger` / `danger-outline` / `danger-ghost` | 三档危险 | ghost 版给"很少用、不该和主操作抢视线"的删除 |
| `link` | 文字链 | |
| `inverse` | 反色实心 | 浅色主题上变深、深色上变浅；注释说此模式在应用里手写过 3 次 |

`ButtonSize = 'xs'|'sm'|'base'|'md'|'lg'`（`:46`）——`base` 是 **h-8**，
注释说明它"字母序不对但才是实际最常用的高度"，是在 `pages/` 全量清查后补的（`:39-45`）。

`ButtonShape = 'default'|'circle'`（`:60`）：`circle` 要求 `aria-label`。
做成 `Button` 的 shape 而不是 `IconButton` 的一个 tone，理由（`:48-59`）：
circle 需要的是 primary 的**不透明禁用底**；`IconButton` 的 `opacity-50` 让半透明墨色盖在页面上
会读成"还在加载"而非"不可用"。

`DISABLED_FILL`（`:84-85`）与 `DISABLED_FADE`（`:86`）分开：
前者给实心按钮（不透明底），后者给幽灵/链接（变淡）。禁用样式写在 variant 内而非基类，
因为单个 `disabled:opacity-50` 表达不了这一区分。

## C.2 IconButton：7 档尺寸与 4 种表面

`components/ui/IconButton.tsx`：
- `IconButtonSize` 七档：`2xs(20) / xs(24) / sm(28) / md(32) / lg(36) / xl(40) / 2xl(44)`（`SIZE_CLASSES`，`:88-96`）。
- `ICON_PX` 对应 11/13/14/16/18/20/22（`:98-100`）——**图标尺寸与盒子不相等**，
  比例约 0.55-0.7，这是"看起来不臃肿"的关键。
- `IconButtonTone` 5 种 + `IconButtonSurface` 4 种（default / sidebar / terminal / media）。
  `surface` 是为了让同一个按钮在侧栏、终端、媒体层上有不同的 hover 底色。
- `label` **必填**，`icon` **拒收字符串**（防止传 emoji/字形当图标）。

## C.3 Modal / MobileBottomSheet / 三个浮层 hook

见 `01-layout.md` §2.10，此处只补三条实现细节：

1. `Modal` 自己实现了焦点陷阱（`Modal.tsx:53-84`）而非引库：
   Tab 到最后一个可聚焦元素时回到第一个，Shift+Tab 反向；
   打开时记录 `previousFocus`，关闭时还原（`:39-51`）。
2. `MobileBottomSheet` 关闭时**若原触发者是文本输入则不还焦点**（`:13-18`）——
   在触屏上还焦点会立刻弹软键盘，用户看到的是"关了又弹出来"。
3. `useRoomAbove` 用 `IntersectionObserver` 模拟 Floating UI 的 `observeMove`（`:27-70`），
   因为打开底部终端会把 composer 顶上去却不触发 `ResizeObserver`。

## C.4 空状态 / 加载态 / 错误态

`components/ui/` 三件 + 骨架屏：

| 组件 | variant | 关键设计 |
|---|---|---|
| `EmptyState`（120 行） | `dashed` / `plain` / `inline` | title 渲染成**真正的 heading**（`headingLevel 2/3/4`，`:69`）；注释记录它替换了 15 个文件里 22 处手写空态，其中只有 2 处用了语义标签（`:55-57`） |
| `LoadingState` | `inline` / 块级 | `role="status" aria-live="polite"`；`labelHidden` 时文字 `sr-only` |
| `ErrorState` | 同上 + `as='span'` | `as` 是为了能嵌进 Markdown 段落的 phrasing content |

`Skeleton / SkeletonRows / SkeletonCards`（`ui/Skeleton.tsx`）。
**市场页的骨架屏列数是测量出来的**（`market/useMarketGridFill.ts:59-90`）：
按容器宽度算 `floor((width+gap)/(floor+gap))`，按视口高度算行数，`MAX_CARDS=24` 封顶。
注释（`:44-48`）说明固定 6 张卡在宽窗口下的问题：只占两行，
下方大片空白让页面在加载期间读成"加载完了，几乎是空的"。

聊天内的流式状态三形态（`StreamingIndicator.tsx`）：
- `api_retry`（`:94-149`）：warning 容器 + 旋转图标 + 三枚 mono Badge（第几次 / HTTP 状态 / 剩余秒数）。
- `streaming_fallback`（`:130-148`）：降级说明 + 已耗时。
- 正常进行中（`:153-186`）：**无边框裸行**，旋转环 + shimmer 动词 + 耗时 + `↓ tokens`。
  注释（`:160-162`）明确："有边框的 chip 在这里会读成第二个、与之竞争的状态对象"。
- shimmer 用 `background-clip:text` + 2.2s 线性扫光，`prefers-reduced-motion` 下停用（`:198-217`）。

## C.5 主题体系（六套）

`theme/globals.css`（2984 行）：

| 主题 | 块起始行 |
|---|---:|
| `white` | 752 |
| `paper` | 842 |
| `warm-classic` | 926 |
| `celadon` | 1010 |
| `dark` | 1094 |
| `ink-blue` | 1180 |

**两层映射**：主题块只定义 `--cc-*` 原始色，再由 `:root`（`:1273-1400`）映射到语义 `--color-*`：
`--color-surface → var(--cc-bg)`、`--color-surface-sidebar → var(--cc-s0)`、
`--color-surface-user-msg → var(--cc-s1)`、`--color-brand → var(--cc-ac)`、
`--color-border → var(--cc-bd)`、`--color-text-primary → var(--cc-t1)` 等等。
业务代码只认 `--color-*`，换主题只换 `--cc-*`。

**状态色成对**（`:1284-1375`）：每个状态都有 `-container` 与 `-on-container`
（如 `--color-warning` / `--color-warning-container` / `--color-on-warning-container`），
保证"浅底 + 深字"这一对永远一起用，不会出现浅底配浅字。

**尺寸刻度**（全部是单一来源）：

| 刻度 | 值 | 行号 |
|---|---|---|
| z-index | base 0 / raised 10 / sticky 20 / nav 30 / scrim 40 / drawer 50 / dialog 60 / **sheet 65** / **dropdown 70** / popover 75 / tooltip 80 / toast 90 | `:651-662` |
| 字体栈 | `--font-body` Inter + CJK 回退、`--font-serif` Noto Serif SC、`--font-mono` JetBrains Mono | `:725-729` |
| 圆角 | xs 4 / sm 6 / md 8 / lg 12 / xl 16 / 2xl 16 / 3xl 20 / full 9999 | `:733-740` |
| 侧栏 | `--sidebar-width: 280px` / `--sidebar-rail-width: 72px` | `:1275-1276` |
| 正文 | `--chat-content-max-width: 800px` / `--chat-font-size: 15px` | `:2167-2168` |

**两条刻意的 z 轴反序**：`dropdown(70) > dialog(60)`、`sheet(65) > dialog(60)`。
理由（`components/AGENTS.md`）：模态框挡住背景，所以打开的下拉必然属于最上面的对话框。

**对话排版**（`:2170-2219`）：正文 15px / 行高 1.7；代码与表格比正文小两级（13px）；
思考块也比正文小两级；标题放大 3/7px。

---

## D. 编排：Subagent / Teams / Delegation / Worktree

## D.1 四种编排手段的分工

| 手段 | 谁发起 | 生命周期 | 数据落点 |
|---|---|---|---|
| **Subagent** | 主 Agent 调 `Agent` 工具 | 一次性，返回结果或后台通知 | `~/.claude/temp/.../tasks/<id>.output` |
| **Agent Teams** | 用户或主 Agent 调 `TeamCreate` | 长期，成员可反复接任务 | `~/.claude/teams/<name>/config.json` + `~/.claude/tasks/<name>/` |
| **会话委派** | 用户在 UI 上点"委派" | 把当前会话上下文 fork 给另一条会话 | 服务端会话存储 |
| **Worktree** | Agent `isolation:'worktree'` 或启动时勾选 | git worktree，独立分支 | 磁盘上的独立目录 |

## D.2 Subagent

`src/tools/AgentTool/AgentTool.tsx`（1377 行）的 `inputSchema`：
`description / prompt / subagent_type / model / run_in_background / name / team_name / mode / isolation`。
schema 是 **lazy 构建**并带 feature flag 裁剪（`:113-116`）——某些构建不暴露 `cwd`。

两种执行模式：
- **前台**：阻塞主 Agent，返回结果。
- **后台**：立即返回 `async_launched` + taskId，完成后发 `<task-notification>`。
  当 `tengu_auto_background_agents` 开启时，前台跑超过 **120 秒**自动转后台。

进度追踪四件事：token 消耗、工具使用次数、最近 5 个工具调用（循环缓冲）、最后活动时间（检测卡死）。

UI 侧 `pages/SubagentRunPage.tsx`（956 行）：
`LIVE_RUN_REFRESH_MS = 2000`（`:45`）——运行中每 2 秒拉一次，
复用 `SessionChatSurface surfaceKind="agent"` + `SessionChatHeader`
（标题 + 状态徽章 + 模型 mono 徽章 + 刷新 + 活动按钮，`:743-830`）。
即"子 agent 的运行页面 = 一条只读会话"，不另设计一套 UI。

## D.3 Agent Teams

### 数据模型 `types/team.ts`（122 行）
- `TeamMember`（`:31-46`）：`status / activity / lastError / autoRetry / currentTask / color /
  model / providerId` ——**成员自己有 model 和 providerId**。
- `TeamDetail`（`:48-55`）：team + members。
- `TeamWorkbenchTask`（`:57-68`）：`pending|in_progress|completed` + `blocks / blockedBy / taskListId`
  ——依赖关系是双向存的，所以能画"谁在等谁"。
- `TeamWorkbenchMessage`（`:70-82`）：`direct | broadcast | system` 三种。
- `TeamWorkbenchSnapshot`（`:84-93`）：一次性快照。
- `teamMemberSessionId(agentId, incarnationId)`（`:114-117`）：
  **成员会话 id 带 incarnation**，成员重启过一次就是新的会话，旧记录不会被接上。
- `AGENT_LIFECYCLE_TYPES`（`:120-126`）。

### 单一事实源：快照流
`AgentTeamsWorkbench.tsx`（644 行）的核心设计：
**live 与 replay 共享同一条快照流**，没有两条代码路径。
`REPLAY_SPEEDS = [0.5, 1, 2, 4]`、`MESSAGE_FLIGHT_MS = 1500`（`:30-32`）——回放就是把同一串快照
按倍数重放，消息"飞行"动画固定 1.5 秒。

头部三块（`:327-385`）：团队信息 / 阶段+四计数（完成·运行·可用·阻塞）/ 直播控制。

### 画布 `AgentTeamsCanvas.tsx`（1205 行）
`CANVAS_MIN_WIDTH = 1280`，布局常量（`:76-90`）：

```
LEAD_TOP=20       leader 卡片顶部
LEAD_FOOT=150     leader 卡片高度下界
LEAD_BUS_Y=196    leader 到成员的总线 y
MEMBER_TOP=222    成员卡片顶部
MEMBER_PITCH=200  成员间距
TASK_WIDTH=200 / TASK_HEIGHT=92
LANE_TOP=410      任务泳道顶部
```

### 泳道布局 `agentTeamsModel.ts`（702 行）
`layoutWorkbenchTasks`（`:56-65`）**按依赖深度分泳道**：
深度 0 的任务在第一条泳道，依赖它的在第二条……`LANE_WIDTH=216, LANE_GAP=20`。
这样"任务图的拓扑层"直接变成"屏幕上的列"，不需要用户读箭头。

成员头像 8 种职业（`MemberAvatarKey`，`:11-19`），由 `WORKER_AVATARS` 正则匹配角色名（`:78-89`）
——"frontend-dev" 自动得到前端头像，是低成本的人格化。

### 状态 `teamStore.ts`（2067 行）
`MEMBER_POLL_INTERVAL_MS = 1500`、`MEMBER_TRANSCRIPT_MATCH_WINDOW_MS = 120_000`、
`WORKBENCH_HISTORY_LIMIT = 200`、`TEAM_DISCOVERY_TTL_MS = 5_000`（`:31-34`）。

## D.4 会话委派

`components/sessionDelegation/sessionDelegationModel.ts`：
- `DelegatedSessionStatus` **9 态**（`:15`）。
- `DelegatedSessionRow`（`:18-30`）带 `pendingSwitch` 三阶段：
  `afterTurn → waiting → applying`——切换模型/provider 必须等当前 turn 跑完，
  这个状态机把"等"这件事显式化了，用户能看到"将在本轮结束后切换"。
- `delegationEntries`（`:41-51`）：**取消批次只保留已启动的**，未启动的直接消失，不留残影。

`sessionDelegationStore.ts`：`useSessionDelegationSync` 每 **2000ms** 轮询（`:85-92`）。

UI 三件在 `ActiveSession.tsx:1071-1082` 的决策坞里：
`AgentTeamsPlanCard` + `SessionDelegationReviewBar` + `SessionDelegationDialog`。

## D.5 Worktree

- 启动时勾选：`RepositoryLaunchControls`（`ChatInput.tsx:1826-1827` `useWorktree`）。
- Agent 级：`isolation: 'worktree'`（`AgentJsonSchema.isolation`）。
- 自动建独立分支，改动完成后返回 worktree 路径与分支名，无改动则自动清理。
- UI 提示：会话 header 的第 4 个 metadata（`ActiveSession.tsx:821-841`）显示 🔀 worktree 名，
  Tooltip 里展开完整路径。

## D.6 Activity 面板：编排状态的统一视图

`components/activity/sessionActivityModel.ts`（1462 行）：
- `ActivitySectionId` **8 段**（`:20`）：
  `output / tasks / team / workflow / backgroundTasks / subagents / sessions / sources`。
- `ActivityRow` 字段（`:22-62`）：id / kind / title / subtitle / status / progress / actions / targets…
- 显示顺序 `VISIBLE_ACTIVITY_SECTION_ORDER`（`:126-138`）：
  `tasks → workflow → subagents → sessions → team → backgroundTasks → sources`
  ——"用户要等的"排前面，"日志性质的"排后面。
- `BADGE_STATUSES`（`:140`）：哪些状态算进徽标计数。

`SessionActivityPanel.tsx`（885 行）：三种 placement（`overlay|rail|sheet`，`:31`）；
任务进度条宽 `w-[52px]`（`:756-769`）；
`ActivityRowView` 两行布局：13px 主 + 12px 次（`:465-500`）。

## D.7 「有更深机制，建议单开调研」的位置

以下子系统复杂度明显超过本次范围，本次只到"知道它在哪、做什么"：

1. **`src/server/services/sessionService.ts`（5424 行）** —— 会话生命周期、断连宽限期、
   权限有界清理、checkpoint 预算、冻结证据。这是 cc-haha 最厚的一块，涉及 CLI 子进程管理。
2. **`src/server/ws/handler.ts`（5448 行）** —— WebSocket 协议全量帧处理。
3. **`components/` 之外的 `src/components/`（420 文件 9.4MB）** —— Ink TUI 渲染层，
   与桌面 UI 移植无关，本次跳过。
4. **`adapters/`（135 文件）** —— 8 个 IM 平台桥接，桌面端只用到其配置页。
5. **`src/tools/`（233 文件，62 个工具）** —— 工具实现本身的细节。
6. **Computer Use** —— `src/server/api/computer-use.ts`(1196) + `runtime/*.py`，跨进程原生控制。

---

## E. 整体骨架

## E.1 三栏骨架（不含右面板时的两栏）

入口链：`desktop/src/main.tsx` → `App.tsx` → `AppShell.tsx` → `ContentRouter.tsx` → `pages/ActiveSession.tsx`

`AppShell.tsx:236-263` 是最外层的真实结构：

```
<div class="app-shell">                       ← globals.css:1946，100dvh
  <div>                                        ← 侧栏包裹 + 拖拽把手（:236-250）
    <Sidebar />                                ← components/layout/Sidebar.tsx
    <div class="sidebar-resize-handle" />      ← :240-249，role="separator"，aria-orientation=vertical
  </div>
  <main id="content-area" data-sidebar-state={open|closed}>   ← :251
    <WorkspaceHeaderProvider>
      <TabBar />                               ← :257，52px 标签条
      <ContentRouter />                        ← :258
    </WorkspaceHeaderProvider>
  </main>
  <ToastContainer />                           ← :261
  <UpdateChecker />                            ← :262
</div>
```

关键点：
- 侧栏宽度由 **JS 常量**控制而非 CSS：`uiStore.ts:30-32` 定义 `SIDEBAR_MIN_WIDTH=240 / MAX=480 / DEFAULT=280`，
  `globals.css:1275-1276` 只定义 `--sidebar-width: 280px` 与折叠态 `--sidebar-rail-width: 72px`。
  拖拽在 `hooks/useSidebarResize.ts`（129 行）；拖拽期间 `.sidebar-shell--resizing` 关掉过渡
  （`globals.css:1969-1972`），否则每一帧都在追上一帧、边缘滞后于光标。
- `main` 上是 `min-w-0 flex-1 flex flex-col overflow-hidden`——`min-w-0` 是必需的，否则长标题会把整页撑出横向滚动。

## E.2 标签条 TabBar（会话工作区）

`components/layout/TabBar.tsx`（2284→实际 968 行主体，43KB）：

- 高度固定 **52px**，底色 `--color-surface-sidebar`（与侧栏同一块地，`:614`）。
  刻意**没有** `border-b`：选中标签的下边缘必须直接连着下方内容（`:611-612` 注释）。
- 标签是 **28px 高的 chip**，样式集中在 `components/ui/tabChip.ts`：
  `TAB_CHIP_BASE` 高度 `h-7`（`tabChip.ts:23`），宽度 `min-w-[112px] max-w-[200px]`（`:32`）。
- 三档视觉严格递进（`tabChip.ts:6-21`）：
  | 档 | 背景 | 描边 | 文字 |
  |---|---|---|---|
  | idle | 无填充 | 无 | `--color-text-tertiary` |
  | hover | `--color-surface` | `--color-tab-separator` 1px box-shadow | `--color-text-primary` |
  | active | `--color-surface` | `--color-tab-edge` 1px + `--shadow-raised` | primary + **font-medium** |
- 描边用 `box-shadow` 而不是 `border`，这样切换档位时标签文字**不发生位移**（`tabChip.ts:19-20`）。
- 非聊天标签有类型图标（`TabBar.tsx:89-99`）：settings=Settings、scheduled=CalendarClock、market=Store、
  connectors=Link、terminal=SquareTerminal、workbench=PanelRight、subagent=Bot、team=Network、team-member=Bot。
  **聊天标签刻意无图标**——一屏几乎都是聊天，每个都挂气泡纯噪声（`:82-85`）。
- 溢出处理：左右各有 28px 滚动箭头（`:618-623`），滚动步长是可视宽度的 0.75
  （`SCROLL_STEP_RATIO`，`:50`），因为标签宽度随标题变化，固定像素步长会overshoot或undershoot。
- 右侧固定区：`WorkspaceLayoutControls`（三键）+ `WindowControls`（Windows 下自绘最小化/最大化/关闭，`:766`）。

## E.3 内容区 ContentRouter 的"保活叠层"模型

`components/layout/ContentRouter.tsx:111-169` 不是简单的 if/else 换页，而是一个**绝对定位叠层**：

| 层 | z | 何时可见 | 说明 |
|---|---|---|---|
| session-tab-panel | z-10 / z-0 | 有会话标签时 | `:118-130`，**始终渲染**，不可见时 `opacity-0 pointer-events-none` + `inert` |
| new-session-draft-panel | z-10 | 无标签时 | `:131-139`，`EmptySession` 以 `draft.revision` 为 key |
| page（settings/market/team…） | z-10 | 特殊标签 | `:140-144` |
| terminal-tab-panel | z-20 | 终端标签时 | `:145-167`，每个终端一个层 |

三条硬规则：
1. **切换标签不卸载会话面板**（`:113-117` 注释）：浏览器页面层的元素一旦移除就被销毁，移动则重新加载。
2. 隐藏用 `opacity-0`+`pointer-events-none`+`inert`，不用 `display:none`——保留滚动位置、已测量的行高与草稿。
3. `retainedSessionId`（`:30-34`）让会话在切到 Settings 期间仍保留在树上，切回时不重新拉历史。

## E.4 会话主区 ActiveSession

`pages/ActiveSession.tsx`（1138 行）纵向从上到下：

1. **SessionChatHeader**（`:978-1021`，非移动端才渲染）——标题 15px semibold + 一行 metadata + 右侧动作。
2. **轨迹/对话切换**：`TrajectoryViewSwitch`（`:985`）在 header 的 actions 里，`SegmentedControl` 两档（对话 / 轨迹）。
3. **MessageList**（`:1036`）或 **TrajectoryView**（`:1040-1051`，lazy + Suspense）。
4. **决策坞 session-decision-dock**（`:1071-1082`）：`AgentTeamsPlanCard` + `SessionDelegationReviewBar`，
   `max-h-[min(45dvh,440px)]` 可滚动，紧跟 composer 之上。
5. **ChatInput**（`:1091-1098`）：`variant={isEmpty && !showRightPanel ? 'hero' : 'default'}`，`compact={showRightPanel}`。
6. **NewSessionStarter**（`:1100-1109`）：空会话时在 composer **下方**，`flex-[1.3]` 撑开。
7. **底部终端面板**（`:1111-1130`）：可调高度，隐藏时仍挂载（xterm 重新 attach 会按 0 宽度测量）。

### SessionChatHeader 的一行元信息（可移植性最高的组件之一）

`components/chat/SessionChatSurface.tsx:8-70` 定义壳，`ActiveSession.tsx:779-878` 定义内容。
metadata 是**竖线分隔的候选数组**，每项 `{key, content}`，为空则跳过：

| 顺序 | 内容 | 条件 | 行号 |
|---|---|---|---|
| 1 | 📁 项目名（`max-w-[160px]` truncate） | 有项目名 | `:780-793` |
| 2 | 🌿 分支名（`max-w-[160px]`） | 有 git 分支 | `:795-808` |
| 3 | 运行中脉冲点 + "运行中" | 该会话在跑 | `:810-820` |
| 4 | 🔀 worktree 名（`max-w-[260px]`，Tooltip 展开详情） | 会话用了 worktree | `:821-841` |
| 5 | Token 数（title 里给 input/output/cacheRead/cacheWrite 明细） | 有用量 | `:842-862` |
| 6 | 最后更新时间 | 有 | `:863-868` |
| 7 | 消息数 | 右面板关闭且 >0 | `:869-874` |

分隔符实现：`SessionChatSurface.tsx:54-57`，两项之间插一个 `h-[3px] w-[3px]` 圆点。

## E.5 右侧面板（工作区）与 Activity 轨道

右侧不是"一个面板"，而是**三种互斥的东西**，全部由 `SessionChatSurface` 的插槽渲染：

```
SessionChatSurface (SessionChatSurface.tsx:106-135)
  └─ contentRow (flex)
       ├─ chatColumn        ← 会话列；activityRailOpen 时 padding-right: 352px（:119）
       ├─ activityRail      ← 活动面板，absolute 定位（不是 flex 兄弟）
       └─ sidePanel         ← 工作区 <aside>（ActiveSession.tsx:904-937）
```

### 右侧工作区面板
- 宽度：`WORKSPACE_SPLIT_PANEL_BOUNDS`（`ActiveSession.tsx:193`）=
  `max-w-[min(70%,calc(100%_-_401px))] min-w-[min(420px,54%,calc(100%_-_401px))]`
  ——**至少给会话列留 401px**，这是硬约束。
- 三种布局 `hidden | split | full`（`lib/workspace/types.ts:28`）。`full` 时会话列**隐藏而不卸载**
  （`chatColumnHidden`，`SessionChatSurface.tsx:104`），回来时滚动位置/草稿/订阅都还在。
- 面板内是 `WorkspaceSurface`（`components/workbench/WorkspaceSurface.tsx`），自带标签条 + 内容：
  五种标签 `file | browser | review | terminal | side-chat`（`lib/workspace/types.ts:19`）。
- 尺寸常量：`workspaceStore.ts:26-32`
  `WORKSPACE_SIDE_DEFAULT_WIDTH=860 / MIN=420 / MAX=1120`；
  `WORKSPACE_BOTTOM_DEFAULT_HEIGHT=420 / MIN=260 / MAX=760`；
  每个 dock 最多 60 个标签（`MAX_TABS_PER_DOCK`，`:44`，防止恶意页面 window.open 循环）。

### Activity 轨道（右侧悬浮面板）
`components/activity/SessionActivityPanel.tsx:846-853`：

| placement | 位置与尺寸 |
|---|---|
| `rail` | `right-5 w-[340px] max-h-[min(620px,calc(100%-80px))]`，会话列让出 352px padding |
| `overlay` | `right-4 w-[min(340px,calc(100%-32px))]`，手机/窄屏浮于正文之上 |
| `sheet` | 手机底部弹层（`MobileBottomSheet`） |

外壳用 `glass-panel` + `rounded-[var(--radius-xl)]` + `animate-overlay-in`，z 级 `--z-scrim`(40)
——**刻意不是 z-dialog**：它要盖过 MessageList 的 z-20 回底按钮，但压在 z-50 的固定 pill 之下（`:842-845` 注释）。

自动开合规则（`ActiveSession.tsx:668-714`）：
- 新任务出现（`badgeCount` 从 0 变正）且面板未开 → 自动打开（`:682-684`），但**手机不自动开**
  （手机上它是覆盖式 sheet，会盖住 agent 正在写的内容）。
- 任务全部结束 → 延迟 `ACTIVITY_AUTOCLOSE_GRACE_MS = 2000`（`:91`）才关闭，
  因为历史加载/重连瞬间缓存会短暂为空，立即关会让"闪一下"变成永久（`:695-709` 注释）。
- 打开工作区面板时强制关 Activity（`:711-714`），二者竞争同一块右侧空间。

## E.6 侧栏 Sidebar

`components/layout/Sidebar.tsx`（实际 101KB / 2284 行）。自上而下：

1. **标题区** `:994-1064`：`data-desktop-drag-region`；macOS 非 Windows 时 `pt-[44px]` 给红绿灯让位。
   展开时显示文字 wordmark `cc-haha`（品牌色后半段），折叠时只留 `BrandSeal` 图标（`:1008-1019`）。
2. **导航区** `:1066-1100`：新建会话（快捷键 `⌘N` 直接印在行尾）、定时任务、扩展市场（三个 `NavItem`）。
3. **搜索按钮** `:1109-1119`：`h-[30px]`，右侧 kbd `⌘K`。
4. **会话滚动区** `:1168-1173`：`flex-1 overflow-y-auto px-2 pb-20`——`pb-20` 是为底部 dock 预留的。
5. **底部 dock** `:1473-1500`：`absolute bottom-0`，设置入口 + 版本号 `v{appVersion}`（mono 11px）。
6. **折叠态**：`data-state="closed"` 时宽度变 `--sidebar-rail-width`(72px)，
   所有文案用 `.sidebar-copy--hidden`（`max-width:0; opacity:0`）收起，
   且必须同时 `aria-hidden`+`tabIndex={-1}`——否则读屏会念出看不见的按钮（`:1021-1024` 注释）。

### 两种列表视图
`SidebarTaskList.tsx:12-19` 定义分组：
`running / today / yesterday / last7Days / last30Days / earlier` 六档，标题 12px semibold。
分组标题用 `--color-text-secondary` 而非 tertiary——tertiary 在四个纸系主题下只有 4.31:1，
低于项目 4.5 的对比度线（`:67-68` 注释）。

### 批量管理
`:1126-1167`：批量模式下顶部出现选择条（全选/取消全选 + 批量删除），
`⌘A` 全选、`Esc` 退出（`:967-986`），且键处理会跳过 input/textarea/contenteditable。

## E.7 移动端/平板壳层

`components/mobile/mobileShellLayout.ts:16-31`：

| 布局 | 判定 | 行为 |
|---|---|---|
| `desktop` | Electron，或非触摸且宽度 ≥768 | 标准三栏 |
| `phone` | <768px | 一次一页，返回栈，新任务从底部升起 |
| `tablet` | ≥768px 且触摸 | 会话列表常驻左侧，页面在右，但用触摸控件（44px 目标、无 hover-only 按钮） |

断点常量只有一个：`TABLET_MIN_WIDTH_PX = 768`。

## E.8 主题与 token（视觉语言的真正来源）

`theme/globals.css`（2984 行）：
- **六套主题**（`types/settings.ts:15`）：`white / paper / warm-classic / celadon / dark / ink-blue`，
  通过 `<html data-theme>` 切换，**不跟随系统**（只有"跟随系统"开关在 white↔dark 之间选择）。
- 每套主题块：`[data-theme="white"]` `:752`、`paper` `:842`、`warm-classic` `:926`、
  `celadon` `:1010`、`dark` `:1094`、`ink-blue` `:1180`。
- 语义层再映射一层（`:1273-1400`）：`--color-surface → var(--cc-bg)` 等，
  所以业务代码只认 `--color-*`，主题只改 `--cc-*`。
- **字号刻度是全项目强制**的：`theme/designSystem.test.ts:63` 定义
  `TYPE_SCALE = {11,12,13,14,15,18,22,26}`，任何 `text-[17px]` 直接测试红。
  同一测试还禁止 `font-bold/extrabold/black`、禁止 `italic`（CJK 无斜体）、禁止 `tracking-wide`、
  禁止 `rounded-md/lg/xl`（必须用 `rounded-[var(--radius-*)]`）、禁止 Material Symbols 图标。
- **圆角刻度**（`:733-740`）：`xs 4 / sm 6 / md 8 / lg 12 / xl 16 / 2xl 16 / 3xl 20`。
- **z 轴刻度**（`:651-662`）是唯一允许的层级来源：
  `base 0 → raised 10 → sticky 20 → nav 30 → scrim 40 → drawer 50 → dialog 60 → sheet 65 → dropdown 70 → popover 75 → tooltip 80 → toast 90`。
  两条刻意排序：**dropdown(70) > dialog(60)**（下拉总是属于最上层对话框）、**sheet(65) > dialog(60)**。
- **聊天阅读宽度** `--chat-content-max-width: 800px`（`:2167`），正文 `--chat-font-size: 15px`，
  行高 1.7；代码与表格比正文小两级（13px），标题比正文大 3/7px（`:2164-2219`）。

## E.9 空状态、加载态、错误态的既有做法

三个原子组件（`components/ui/`），有契约测试防止再手写：

| 组件 | 文件 | 关键设计 |
|---|---|---|
| `EmptyState` | `EmptyState.tsx` | 三种 variant：`dashed`（虚线边框占位框）/ `plain` / `inline`（单行）；三档尺寸 sm/md/lg；title 渲染成真正的 heading（`:69`），因为旧的 22 处手写空态里只有 2 处用了 heading 标签（`:55-57` 注释）；action 只有一个按钮 |
| `LoadingState` | `LoadingState.tsx` | `role="status" aria-live="polite"`；variant `inline` 是行内 spinner+文字，块级是 spinner+标签；`labelHidden` 时文字 `sr-only` |
| `ErrorState` | `ErrorState.tsx` | 支持 `as='span'`（行内 Markdown 里需要 phrasing content） |

骨架屏另有 `Skeleton / SkeletonRows / SkeletonCards`（`ui/Skeleton.tsx`）。
市场页的骨架屏列数是**测量出来的**而不是断点表（`market/useMarketGridFill.ts:59-90`）：
按容器宽度算 `floor((width+gap)/(floor+gap))`，按视口高度算行数，`MAX_CARDS=24` 封顶
——固定 6 张卡在宽窗口下会让"加载完还是一片空"（`:44-48` 注释）。

聊天内的错误/重试有三档特殊形态（`components/chat/StreamingIndicator.tsx`）：
- `api_retry` 态（`:94-149`）：warning 容器 + 旋转图标 + 三枚 mono Badge（第几次 / HTTP 状态 / 剩余等待秒数）。
- `streaming_fallback` 态（`:130-148`）：降级说明 + 已耗时。
- 正常进行中（`:153-186`）：**无边框的裸行**，旋转环 + 动词 shimmer 文字 + 耗时 + `↓ tokens`。
  刻意不写成 pill："有边框的 chip 在这里会读成第二个、与之竞争的状态对象"（`:160-162` 注释）。
- shimmer 用 `background-clip:text` + 2.2s 线性扫光，`prefers-reduced-motion` 下停用（`:198-217`）。

## E.10 弹窗 / 抽屉 / 气泡的层级与开合规则

四个原子 + 三个 hook 是全部浮层能力的来源：

| 能力 | 实现 | 关键约束 |
|---|---|---|
| 模态对话框 | `ui/Modal.tsx` | portal 到 body，`z-[var(--z-dialog)]`，`max-h-[85vh]`；**自己实现焦点陷阱**（`:53-84`，Tab/Shift+Tab 环）+ 打开时记录并恢复 previousFocus（`:39-51`）；背景 `--color-modal-scrim`，点击背景即 `onClose` |
| 手机底部弹层 | `ui/MobileBottomSheet.tsx` | `z-[var(--z-sheet)]`；默认 `max-h-[min(78dvh,640px)]`，`tall` 时 `max-h-[92dvh]`（`:96`）；头部 40px 关闭按钮；**关闭时若原触发者是文本输入则不还焦点**（会弹软键盘，`:13-18`） |
| 下拉/气泡 | `hooks/useDismissable.ts` + `hooks/useAnchoredPosition.ts` + `hooks/useRoomAbove.ts` | 见下 |

**三个 hook 的分工**（`components/AGENTS.md` 明文规定不要再手写）：
1. `useDismissable`（130 行）：点外面/Esc 关闭。默认监听 `pointerdown` 而非 `mousedown`
   ——触屏上 mousedown 不可靠，这是"H5 上点外面菜单不关"的根因类别（`useDismissable.ts:41-52` 注释）。
   **浮层开在 Modal 里时必须传 `stopEscapePropagation: true`**，否则一次 Esc 会同时关下拉和对话框。
2. `useAnchoredPosition`（143 行）：贴触发器定位，带 flip（超界翻面）、shift（横向夹取）、
   `clampHeight`（按可用空间限高，opt-in，因为 tooltip 不需要）。
   返回 `ready`——首帧测量前应 `visibility:hidden` 渲染，否则会看到它从猜测位置跳到正确位置（`:37-42`）。
3. `useRoomAbove`（143 行）：给向上展开的 `bottom-full` 浮层算"上方还有多少空间"。
   内含一个仿 Floating UI `observeMove` 的 IntersectionObserver 实现（`:27-70`），
   因为打开底部终端会把 composer 顶上去却不触发 ResizeObserver。

**层级排序的两条刻意理由**（`components/AGENTS.md` §3.4）：
- dropdown(70) 高于 dialog(60)：模态框挡住了背景，所以打开的下拉必然属于最上面的那个对话框；
- sheet(65) 高于 dialog(60)：手机上底部弹层要能盖住对话框。

**组件放置契约**（`components/AGENTS.md` §二 + `ui/contract.test.ts` 等）：
- `ui/` 无业务语义，禁止 import stores/api，禁止硬编码 hex，禁止 Tailwind 圆角名；
- `composite/` 是复合件，**必须有 ≥2 个调用方**（`composite/contract.test.ts` 对每个文件断言）；
- 单调用方的组件必须放回调用方所在的功能目录；
- `shared/` 与 `common/` 已删除且**禁止重建**（曾混装原语与业务件，35% 是伪公共件）。

## E.11 键盘快捷键

分三层，互不覆盖：

1. **全局**：`hooks/useKeyboardShortcuts.ts`（挂在 AppShell）
   | 键 | 动作 | 行号 |
   |---|---|---|
   | ⌘/Ctrl + N | 新建会话（macOS 只认 ⌘，因为 Ctrl+N 是文本域里的"下一行"） | `:55-58` |
   | ⌘/Ctrl + K | 全局搜索 | `:61-64` |
   | ⌘/Ctrl + F | 页内查找 | `:69-72` |
   | Esc | 关模态 | `:75-79` |
   | ⌘/Ctrl + . | 停止生成 | `:82-87` |
   | ⌘/Ctrl + = - 0 | 界面缩放 | `:40-47` |
2. **工作区**：`lib/workspace/shortcuts.ts:51-90`，纯函数 `matchWorkspaceShortcut` 便于测试
   | 键 | 动作 |
   |---|---|
   | Ctrl + ` | 切换终端面板；加 Shift 为新终端（任何平台都用 Ctrl，因为 ⌘` 被系统窗口循环占用） |
   | Ctrl + Shift + G | 打开 review |
   | ⌘/Ctrl + Shift + B | 切换右侧工作区（macOS 另有 ⌥⌘B） |
   | ⌘/Ctrl + Shift + F | 工作区全屏 |
   | ⌘/Ctrl + Shift + T | 重开已关标签 |
   | ⌘/Ctrl + P | 快速打开文件 |
   | ⌘/Ctrl + T | 新建浏览器标签 |
   | ⌘/Ctrl + J | 切换底部面板 |
   | ⌘/Ctrl + W | 关闭标签 |
   | Ctrl + Tab / Shift+Tab | 下一个/上一个标签 |
   
   **上下文保留表** `CONTEXT_RESERVED`（`:39-41`）：终端里 `close-tab` 与 `new-terminal` 被让出
   ——终端里 ⌘W 是 readline 的删词，抢走会让终端不可用；终端只能从标签关闭。
3. **可配置键位**：`src/keybindings/`（15 个文件）——`defaultBindings.ts`(335)、`loadUserBindings.ts`(415)、
   `reservedShortcuts.ts`(116)、`validate.ts`(441)。这是 CLI/TUI 侧的键位系统，桌面端**没有**接入这套可配置层，
   只有上面两层硬编码。

## E.12 命令面板与搜索

- **没有"命令面板"**（无 `CommandPalette` 组件、无 `quickOpen` 命令面板）。桌面端的等价物是两个模态：
  - `components/search/GlobalSearchModal.tsx`（`⌘K`）：跨会话全文搜索 + 无输入时列最近 8 条会话。
    250ms 防抖（`DEBOUNCE_MS`，`:13`）、AbortController 取消旧请求、`isComposing` 时暂停搜索（中文输入法，`:97`）、
    结果上限 50 条（`SEARCH_LIMIT`，`:15`）、每个会话最多预览 3 处匹配（`:16`）、`truncated` 时底部提示。
    底部固定键位提示条：↑↓ 导航 / ↵ 选择 / esc 关闭（`:350-358`），kbd 样式统一为
    `h-[18px] mono 11px --radius-xs`（`KEYCAP_CLASS`，`:366`）。
  - `components/search/FindInPageModal.tsx`（`⌘F`）：页内查找。
- 斜杠命令面板 `LocalSlashCommandPanel.tsx`（1011 行）是**会话内**的命令入口，不是全局命令面板。

---

## F. Composer 控制行

## F.1 输入卡片的单一几何

`components/chat/ChatInput.tsx`（1882 行）与 `pages/EmptySession.tsx`（1258 行）**共用同一张卡片的几何**，
这是全项目最重要的"不跳动"设计决策：草稿（新会话页）发出去变成真实会话时，卡片不能位移。

两者都渲染：

```html
<div data-testid="chat-input-shell" class="composer-fade bg-[var(--color-surface)] px-6 pb-5 pt-1">
  <div class="mx-auto max-w-[var(--chat-content-max-width)]">     ← 800px，与正文同宽
    <div data-testid="chat-input-panel"
         class="glass-panel glass-panel--composer relative flex flex-col
                overflow-visible rounded-[var(--radius-xl)] p-2">
      ... 编辑器区 ...
      <div data-testid="chat-input-toolbar" class="flex min-w-0 items-center justify-between pt-1.5 gap-2">
```

行号：ChatInput `:1417-1452`（外壳 + 卡片）、`:1729-1734`（工具栏）；
EmptySession `:1031-1038`（同样两个常量 `max-w-3xl` / `glass-panel--composer` / `rounded-[var(--radius-xl)] p-2`）。

四条几何事实：
1. **卡片外壳 padding 恒为 `p-2`（8px）**，编辑器与工具栏各自带内缩，所以任何一行增删都不改卡片外框。
2. **hero 态是 `max-w-3xl`（768px）**，普通态是 `--chat-content-max-width`（800px）——`:1439` vs `:1441`。
   两个值不同，但 hero 只在空会话出现，不是同一屏内切换，所以不感知跳动。
3. **`composer-fade`**（`globals.css`）让卡片上方最后 28px 的正文渐隐进页面底，而非被硬切线切断
   （`ChatInput.tsx:1422-1425` 注释）。hero 态不加，因为它坐在空地里。
4. 卡片是 `overflow-visible` 而非 `hidden`：`+` 抽屉、模型下拉、@ 引用菜单都要从卡片里溢出去。

## F.2 控制行的控件顺序（左 → 右，共 9 个位）

实测顺序（`ChatInput.tsx:1747-1946`）：

| # | 控件 | 尺寸 | 行号 | 说明 |
|---|---|---|---|---|
| 1 | `+` 能力抽屉按钮 | 28×28（手机 44×44） | `:1750-1764` | 图标 16（手机 18）；`rounded-[var(--radius-sm)]`；无填充，hover 才出背景 |
| 2 | Agent Team chip | 条件出现 | `:1795-1797` | 已"武装"团队模式时显示可移除 chip |
| 3 | 权限模式选择器 | 28 高 | `:1799-1808` | `trigger={手机 ? 'elevatedOnly' : 'chip'}` |
| 4 | 位置/分支/worktree | `min-w-0 flex-1` | `:1810-1845` | 唯一可伸缩项；新会话时是 `RepositoryLaunchControls`，否则是 `ProjectContextChip` |
| 5 | 上下文用量指示器 | 28 高圆环 | `:1858-1873` | 手机隐藏（`hideTrigger`），改在抽屉里 |
| 6 | 精简/标准模式 | 28 高 | `:1874-1878` | `AgentProfileControl`，手机走 sheet |
| 7 | 模型选择器 | 28 高 | `:1879-1893` | toolbar 形态无填充；lean 模式包一层 `w-0 min-w-[128px] max-w-max grow` |
| 8 | 语音输入 | 28 高 | `:1894` | |
| 9 | 停止（条件）+ 发送 | 32×32 圆形（手机 44×44） | `:1895-1946` | 发送是 `accent`（陶土色），运行中变 `primary`（墨色）+ 实心方块 |

**分组规则**（`ChatInput.tsx:1730-1734` 的三段式）：

```
[leading: + ]  [location: min-w-0 flex-1 ]  [trailing: 上下文·模式·模型·语音·发送]
```

- 只有 **location** 是 `flex-1`，它吃掉所有剩余宽度并 `truncate`。
- trailing 是 `flex min-w-0 items-center justify-end gap-1`——gap 固定 **4px**，控件之间不分组、
  不加分隔线。九个控件里八个是 28px 高的同款 ghost 控件，这是"一行不散"的原因。
- leading/trailing 的 `min-w-0` 与 `min-w-max` 二选一由 `leanControlOnRow` 决定（`:1854-1856`）：
  lean 模式下模型名必须完整可见，宁可让整行换行也不截断。

### 响应式降级（三个阈值/条件）

`ChatInput.tsx:367-427` 全部布局判定集中在这 60 行：

| 变量 | 定义 | 行号 | 作用 |
|---|---|---|---|
| `isHeroComposer` | `variant==='hero' && !isMemberSession && !compact` | `:367` | 空会话大卡片 |
| `showLaunchControls` | `!isMemberSession && !sideChat && messageCount===0` | `:369` | 未发消息才显示"选仓库/分支/worktree" |
| `useCompactControls` | `isMobileComposer || !fitsAtLeast(530)` | `:377` | **唯一断点 530px**（`TOOLBAR_LOCATION_MIN_WIDTH`，`:130`） |
| `showLocationInToolbar` | `!useCompactControls && !isMemberSession` | `:416` | 窄了就把位置行挪到卡片下方独立一行 |
| `leanControlOnRow` | lean 且非紧凑 | `:418` | 精简模式的特殊布局 |
| `embedLaunchControlsInToolbar` | 见 `:419` | | 新会话把仓库选择器嵌进工具栏 |

降级阶梯（宽 → 窄）：

1. **≥530px 桌面**：全部 9 个控件在一行，位置控件 `flex-1`。
2. **<530px 或手机**：`useCompactControls` 为真 →
   - 模型选择器 `max-w-[112px]`（桌面 220px）；
   - 权限选择器只剩图标、文字隐去（`compactButtonClass`，`PermissionModeSelector.tsx:175-179`）；
   - 位置控件从工具栏移除，落到卡片下方的独立行（`:1956-1962`）；
   - `+` 和发送键放大到 44×44（平台最小触控目标）。
3. **手机且已有消息**：位置行彻底不渲染（项目名已在顶栏，`:1954-1956` 注释）。

## F.3 各控件的具体尺寸规范

### 模型选择器 ModelSelector（1046 行）
触发器 `ModelSelector.tsx:957-1025`：
- `appearance='toolbar'`：`h-7`（28px）+ `rounded-[var(--radius-sm)]` + `text-xs`（12px）
  + `max-w-[220px]`（compact 时 `112px`）+ **无填充**，只在 hover/focus 出 `--color-surface-hover`。
- effort pill 紧贴其后：`h-[18px] rounded-full px-1.5 text-[11px]`（`:1001-1025`）。
  18px 是**唯一低于 28px 高度的可点元素**，因为它只是"档位标识"，点击目标是它所在的整块触发器。
- `appearance='field'`：设置页表单里用，占满宽度、有边框。

下拉面板（`createPortal` + `fixed`）：
`DROPDOWN_WIDTH=360, GAP=8, VIEWPORT_MARGIN=16, MAX_HEIGHT=420, MIN_HEIGHT=180`（`:103-107`）。
结构（`:750-870`）：
1. **固定在滚动区之外的头部**（`:757-759`）——搜索框。注释明确说明不用 `sticky`：
   `overflow-y-auto` 里的 sticky 依赖合成层，桌面壳上滚动项会画穿头部。
2. 滚动区内按 provider 分组，每组一个小节标题（`COMPOSER_MENU_SECTION`，11px semibold 大写间距）。
3. 每行模型是 `COMPOSER_MENU_ITEM`（`min-h-8`=32px，13px 字），
   两行布局：模型名用 **mono 13px**（"模型 id 是标识符，与路径、token 数同一字面"），
   描述用 12px tertiary；手机上加高到 `min-h-[56px] py-3`（`:846`）。
4. 选中行加 `COMPOSER_MENU_ITEM_ACTIVE` + 右侧 `Check` 14px 品牌色（`:861-863`）。

### 权限模式选择器 PermissionModeSelector（490 行）
- 六档：`default / acceptEdits / auto / plan / bypassPermissions / dontAsk`（`types/settings.ts:3`）。
- 风险用**小圆点颜色**编码（`MODE_DOT_TONE`，`:36-43`）：绿（只读）/ 琥珀（会写）/ 红（绕过）。
  颜色之外还有图标（`MODE_ICONS`，`:45-52`）——不只靠颜色传达含义。
- 触发器三形态：`chip`（图标+文字）/ `elevatedOnly`（手机，浮起圆钮）/ `compact`（仅图标）。
- 菜单方向自动判断：`bottom-full mb-2`（上方不够时）/ `top-full mt-2`（`:181-184`）。

### 上下文用量指示器 ContextUsageIndicator（671 行）
常量全部集中（`:47-67`）：
`ACTIVE_REFRESH_MS=30_000 / CONTEXT_REQUEST_TIMEOUT_MS=30_000 / AUTO_REFRESH_MIN_INTERVAL_MS=10_000 /
USAGE_POLL_MS=3_000 / FORCED_REFRESH_RETRY_MS=5_000 / POPOVER_WIDTH=340 / POPOVER_GAP=8 /
VIEWPORT_MARGIN=16 / POPOVER_MAX_HEIGHT=340`。

行为：只有会话在跑时才每 30s 自动刷新；idle 时只在打开 popover 时拉一次。
3s 轮询的是 `usage`（token 计数），因为它在流式过程中会变；上下文百分比按压缩后窗口算。

### `+` 能力抽屉 ComposerCapabilityMenu（343 行） + capabilityMenuModel（476 行）
这是 composer 里最复杂的一块，也是 UniX 最值得抄的一块。

尺寸（`ComposerCapabilityMenu.tsx:36-42`）：
`ROOT_WIDTH=288 / FLYOUT_WIDTH=320 / PANEL_GAP=4 / FLYOUT_HEADER_HEIGHT=40 / VIEWPORT_MARGIN=8`。
两种呈现：`presentation: 'popover' | 'sheet'`（`:25-34`），手机走 `MobileBottomSheet`。

**两段式结构**（`capabilityMenuModel.ts:32-36` 文档注释 + `:88-96`）：

```
根菜单（288px）
├─ 段一 "给这次任务用"（sectionUse）   ← 一次性注入到当前 prompt 的东西
│   ├─ 技能       → 侧飞翼（320px，最近用过 / 全部 / 市场热门）
│   ├─ 连接器     → 侧飞翼（已连接 / 需要处理 / 推荐）
│   ├─ Agent      → 侧飞翼（选一个 agent 执行）
│   ├─ 智能体团队 → 开关式（武装/解除）
│   └─ 操作电脑   → 开关式（平台不支持时显示"不可用 — 打开设置"）
└─ 段二 "运行方式"（sectionRun）       ← 改变这次运行的模式
    ├─ 工作流
    └─ ...
    "更多"（sectionMore）→ agents / workflows / slash-commands
```

`CapabilityAction` 是 12 种动作的联合类型（`:39-56`），
`CapabilityMenuItem`（`:64-86`）带 `id / label / description / icon / action / tone / disabled / badge`。
testid 生成器：`getCapabilityMenuOptionId` / `getCapabilityMenuSubOptionId`（`:47-53`）——
给每个可点项稳定 id，使 E2E 不依赖文案。

侧飞翼用 `useAnchoredPosition` 贴根菜单右侧，超界翻到左侧，
头部固定 40px（返回按钮 + 标题），列表滚动。

### 共享样式常量 composerMenuStyles.ts（32 行）
所有 composer 弹出层必须复用这 6 个常量，避免各写各的：

| 常量 | 值 | 行号 |
|---|---|---|
| `COMPOSER_POPOVER` | 面板外壳（`--radius-lg` + `--shadow-dropdown` + `--z-dropdown`） | `:9-10` |
| `COMPOSER_MENU_ITEM` | `min-h-8` + 13px + `rounded-[var(--radius-sm)]` | `:13-14` |
| `COMPOSER_MENU_ITEM_ACTIVE` | 选中底 `--color-surface-selected` | `:17` |
| `COMPOSER_MENU_SECTION` | 11px semibold 小节标题 | `:20-21` |
| `COMPOSER_MENU_SEPARATOR` | 1px 发丝线 | `:24` |
| `COMPOSER_KBD` | mono 11px / 18px 高的 kbd | `:27-28` |
| `COMPOSER_TOOLBAR_CONTROL` | **28px 高工具栏控件** | `:31-32` |

`COMPOSER_TOOLBAR_CONTROL` 就是"工具栏九宫格全是 28px"这一条规则的单一来源。

## F.4 提交路径（handleSubmit，ChatInput.tsx:890 起）

按顺序的 8 个前置判断，每个都有明确理由：

| # | 判断 | 行号 | 行为 |
|---|---|---|---|
| 1 | `questionPending` | `:893` | 有未回答的 AskUserQuestion 时**直接 return**，先答问题 |
| 2 | lean + plan 模式 | `:895-898` | toast 提示不支持 |
| 3 | `/btw` 前缀 | `:908-916` | 开侧聊（side chat）而非发送 |
| 4 | slash UI 动作 | `:918-944` | `panel` / `settings` / `model` 三类直接执行，不发给模型 |
| 5 | 内容分离 | `:960-965` | `displayContent`（气泡显示）与 `contentForModel`（实际发送）**分开** |
| 6 | Agent Team 包装 | `:959-960` | 武装团队时把 prompt 包成团队任务 |
| 7 | 空内容检查 | `canSubmit` | `:423-427`（纯附件也算有效） |
| 8 | 发送后清草稿 | `:1075-1089` | 草稿只在**发送成功后**清，失败保留 |

第 5 条是关键：用户看到的气泡文字与模型收到的内容可以不同（例如 `@files` 展开成真实路径、
skill 注入前缀等），但用户回看历史时看到的是自己打的那句。

## F.5 键盘行为

- Enter 发送 / Shift+Enter 换行是默认；`chatSendBehavior` 设置可改成 `Cmd/Ctrl+Enter` 发送
  （`types/settings.ts:155-186` 的 `chatSendBehavior`）。
- `⌘/Ctrl + .` 停止生成。
- 输入法组合期间（`isComposing`）不触发发送与 @ 搜索——中文输入法选词时按 Enter 不能发送。
- 编辑器是 **contenteditable 富文本**（`MarkdownEditor`），不是 textarea：
  需要保留 @mention chip 作为不可分割节点。

---

## G. 可移植清单（按价值排序）

## G.0 UniX 现状基线（用于做差集）

UniX 现在有什么（实测 `D:\github\unix\src\renderer\src\`，32 个文件共约 9,700 行）：

| 文件 | 行数 | 现状 |
|---|---:|---|
| `layout.css` | 4294 | 全部样式；`.shell` 用 CSS Grid 三列 `var(--ds-sidebar-width) 1fr [320px]`（`:24-36`） |
| `App.tsx` | 843 | 单体，持有 agents/sessions/messages/status/input/toasts 全部状态 |
| `themes.css` | 828 | 13 套主题的 `--ds-*` token |
| `ModelsConfig.tsx` | 589 | 模型与密钥配置 |
| `Settings.tsx` | 451 | 设置壳，**4 个分区**：general / models / appearance / storage（`App.tsx:43-48`） |
| `Composer.tsx` | 300 | 输入区 |
| `SettingsUi.tsx` | 251 | 设置原语 |
| `AgentSessionTree.tsx` | 224 | 助手（agent）树 |
| `FileTree.tsx` | 223 | 文件树 |
| `ContextMeter.tsx` | 199 | 上下文用量 |
| `WorkPanel.tsx` | 160 | 工作面板 |
| `ChannelPicker.tsx` | 159 | 渠道选择 |
| `CommandPalette.tsx` | 131 | **有**命令面板 |
| `ToolCall.tsx` | 146 | 工具调用单行 |
| `TurnProcess.tsx` | 68 | 一次 turn 的折叠 |
| `Minimap.tsx` | 108 | 会话小地图 |
| `Toast.tsx` | 89 | 通知 |

UniX 的架构（`docs/ARCHITECTURE.md`）：Electron + React 19 + `pi-agent-core`，
`src/core` 零改动双构建（Electron / Web）。四个固定 agent，**权限模型 = 工具白名单本身**
（无逐次弹窗），数据在 `%APPDATA%\UniX\`。

**与 cc-haha 的关键差异（决定移植策略）**：
1. UniX 用 **CSS Grid 固定三列**；cc-haha 用 **flex + 可拖拽宽度 + 叠层保活**。
2. UniX 状态全在 `App.tsx`；cc-haha 是 **49 个 Zustand store**。
3. UniX **没有 provider 概念**（只有 openai-compatible / ollama / offline 三个实现，
   `Settings.tsx:28`），**没有模型映射槽位**，**没有 per-agent provider**。
4. UniX **有**命令面板（cc-haha 没有），这是 UniX 反而领先的一项。

---

## G.1｜Provider / 模型映射体系 ★★★★★

### cc-haha 怎么做的
- 数据：`SavedProvider`（`types/provider.ts:55-74`）+ `ModelMapping = {main, fable, haiku, sonnet, opus}`（`:17-23`）。
  CLI 只认槽位名，provider 自己声明槽位指向哪个真实 model id。
- 四种官方账号（Claude/ChatGPT/Grok/DeepSeek）是**内建项而非记录**（`ProviderSettings.tsx:157-162`），
  零密钥登录。
- `requestCompatibility`（`:44-53`）把各家的怪癖做成数据而非代码分支。
- 兼容性 UI 在 `ProviderSettings.tsx:2180-2289`；模型映射 UI 在 `:2025-2100`；
  "1M" 复选框在 `:2096`（勾上则模型名加 `[1m]`、窗口填 1,000,000）。
- 拉取模型：`handleFetchModels`（`:1660-1700`）探测 `/models`，区分上游错误与本地服务不可达。

### 依赖什么数据
- `SavedProvider` 持久化在服务端 settings.json（`~/.claude/cc-haha/settings.json`）。
- 官方账号需要 OAuth（`src/services/oauth/`、`openaiAuth/`、`grokAuth/`、`deepseekAuth/`）。
- 模型能力表 `constants/modelCatalog.ts:5-74`（`OFFICIAL_MODELS`：id/name/description/
  context/defaultReasoningEffort/supportedReasoningEfforts）。

### 移植难度：**中**（不需要 OAuth 就是"低-中"）
UniX 的 `core/models.ts` 已经是"槽位 + 回退 + 凭据"的结构（`ARCHITECTURE.md:33`），
加 ModelMapping 是**在同一抽象上扩字段**，不是重构。
工作量集中在 `ModelsConfig.tsx`（589 行 → 约 1200 行）与一个 `providerStore`。
**建议先做不带 OAuth 的版本**：自定义 provider + 模型映射 + 兼容性旋钮，
官方账号登录留第二期（OAuth 涉及四条不同流程 + 令牌刷新 + 回调端口）。

---

## G.2｜Composer 的能力抽屉（`+` 菜单）★★★☆☆

### cc-haha 怎么做的
`ComposerCapabilityMenu.tsx`(343) + `capabilityMenuModel.ts`(476)。

**两段式根菜单**（`capabilityMenuModel.ts:88-96`，段 id `use|run|more`）：
- **"给这次任务用"**（`sectionUse`）= 技能 / 连接器 / Agent / 智能体团队 / 操作电脑
  ——这些是**注入到当前 prompt 的一次性附加物**；
- **"运行方式"**（`sectionRun`）= 工作流等——这些**改变这次运行的模式**；
- **"更多"**（`sectionMore`，`:446-475`）= agents / workflows / slash-commands。

尺寸：根面板 **288px**、侧飞翼 **320px**、间隙 4px、飞翼头 40px（`ComposerCapabilityMenu.tsx:36-42`）。
侧飞翼用 `useAnchoredPosition` 贴右侧、超界翻左。手机走 `MobileBottomSheet`。

每个可点项都有稳定 testid：`getCapabilityMenuOptionId` / `...SubOptionId`（`:47-53`）。

### 为什么值得抄
UniX 的 `Composer` 目前只有左（附件）+ 右（上下文环、模型 chip、`/`、发送）。
cc-haha 用**一个 `+` 按钮把 9 个子系统收进 288px**，而不是让控制行无限变长。
而且"给这次任务用 vs 运行方式"这个二分法是真正的信息架构，不是随便分组。

### 依赖什么数据
- 技能列表（`skillStore`）、连接器（`connectorStore`）、
  agent 列表（`agentStore`）、团队开关（`settings.agentTeamsEnabled`）。
- 12 种 `CapabilityAction`（`capabilityMenuModel.ts:39-56`）需要一个 dispatcher 落地。

### 移植难度：**中**
UI 部分（菜单 + 飞翼 + 定位）约 600 行可基本照搬思路；
真正的工作量在 **12 个 action 的接收方**——UniX 现在没有"技能注入"、"连接器"这些概念，
所以第一版只能收进已有能力（模型、工作区、文件引用、命令），留扩展槽。

---

## G.3｜工具调用的两级折叠 + 动词化摘要 ★★★★☆

### cc-haha 怎么做的
1. **一级：ActivityGroup**（`components/chat/ActivityGroup.tsx`，515 行）
   一次 run 折成**一行 28px**：`[图标] 思考 2 次 · 读取 3 个文件 · 运行 1 条命令    3.2s`
   （`:288-333`）。最多 3 个工具族图标（`MAX_HEADER_ICONS=3`，`:57`）。
   展开是竖向时间轴：`left-[10.5px]` 的 1px 轨道（`:70-80`），
   think 步骤是空心 2px 圆点，工具步骤是 `ActivityToolRow`。
   **用户点过后 pin 住**，不再被"进行中展开/完成后折叠"覆盖。
2. **二级：ToolCallBlock**（1784 行）单条详情，按工具族分流：
   - Bash/PowerShell → 终端块，输出默认折叠 **12 行**（`SHELL_OUTPUT_COLLAPSED_LINES=12`，`:113`）
   - Edit → 内嵌 DiffViewer
   - Write → 120 行 / 30000 字符上限（`:95-96`）
   - Grep/Glob → 结构化结果表，最多 200 行（`:97`，解析在 `toolCallPresentation.ts:79-109`）
3. **措辞单一来源**：`toolCallPresentation.ts:12-32` `TOOL_VERB_KEYS`（每个工具一人话动词）、
   `activityGroupModel.ts:59-73` `TOOL_VERBS`（折叠摘要动名词）、`toolGroup.*` 26 条 i18n 句式模板。
4. **三项去重**：终端输入不再重复显示 `command`（`SHELL_ECHOED_INPUT_KEYS`，`:111`）；
   同一 `file_path` 的多次 Edit 只算一个"编辑 N 个文件"（`activityGroupModel.ts:124-160`）；
   空结果用 `(<Tool> completed with no output)` 占位（`ToolCallBlock.tsx:121-125`）。
5. **状态色**：进行中信息蓝 / 待批琥珀 / 失败红 / 完成中性（`ToolCallBlock.tsx:206-218`）；
   `ToolRowStatus` 六态 `idle|running|waiting|done|error|stopped`（`:65`）。

### UniX 现状
`TurnProcess.tsx`（68 行）已有同类概念：`summariseCalls` 产出
`"6 个步骤 · 2 次写入"`（`:17-28`），运行中/失败强制展开（`:44`）。
`ToolCall.tsx`（146 行）已按工具名给中文标签（`LABEL`，`:30-39`）。

**差距**：UniX 的摘要是"步骤数 + 写入数 + 失败数"，是**计数**；
cc-haha 的摘要是"思考 N 次 · 读取 M 个文件 · 运行 K 条命令"，是**按工具族分类的计数**——
后者能让用户不看展开就知道"它到底在干嘛"。UniX 也没有时间轴、没有 pin 住机制、
没有按工具族分流的结果渲染（Grep 结果只是文本）。

### 依赖什么数据
UniX 的 `ToolCallState`（`ToolCall.tsx:19-28`）已有 `id/name/target/status/output/durationMs`，
**缺 `input` 完整参数**——要知道"读取了几个文件"必须能读到工具入参。
需要在 `src/core/toolDisplay.ts` 侧补齐参数透传。

### 移植难度：**低**
这是投入产出比最高的一项：约 300-400 行新代码 + 一个 `TOOL_FAMILY` 映射表，
不需要改后端架构。建议**第一个做**。

---

## G.4｜可拖拽侧栏 + Activity 轨道 + 工作区三态布局 ★★★☆☆

### cc-haha 怎么做的
- 侧栏宽度是 **JS 常量**：`uiStore.ts:30-32` `MIN=240 / MAX=480 / DEFAULT=280`；
  折叠态 `--sidebar-rail-width: 72px`（`globals.css:1276`）。
  拖拽在 `hooks/useSidebarResize.ts`，拖拽期间关掉过渡（`globals.css:1969-1972`）。
- **Activity 轨道**（`SessionActivityPanel.tsx:846-853`）：`right-5 w-[340px]
  max-h-[min(620px,calc(100%-80px))]`，会话列让出 **352px** padding（`SessionChatSurface.tsx:119`）。
  z 级用 `--z-scrim`(40) 而非 `--z-dialog`。
- **工作区三态** `hidden|split|full`（`lib/workspace/types.ts:28`），
  split 宽度 `max-w-[min(70%,calc(100%-401px))] min-w-[min(420px,54%,calc(100%-401px))]`
  （`ActiveSession.tsx:193`）——**至少给会话列留 401px**。
  `full` 时会话列**隐藏不卸载**（`chatColumnHidden`，`SessionChatSurface.tsx:104`）。
- **叠层保活**（`ContentRouter.tsx:111-169`）：切标签不卸载会话面板，
  用 `opacity-0 + pointer-events-none + inert` 隐藏。

### UniX 现状
`.shell` 是 CSS Grid 固定三列（`layout.css:24-36`），侧栏只能 `collapsed` 到 0，
**不能拖拽**，右侧 `panel-open` 固定 320px。

### 移植难度：**中**
Grid → Flex 的改动会波及其它布局（`layout.css` 4294 行里所有依赖列的规则）。
建议**分两步**：先加可拖拽（Grid 保留，只把列宽变成 CSS 变量 + 一个 drag handle），
再考虑叠层保活（那需要把 `App.tsx` 的"当前会话"改成"会话列表 + 激活 id"）。

---

## G.5｜权限/提问的卡片化交互（PermissionDialog + AskUserQuestion）★★★☆☆

### cc-haha 怎么做的
- **权限卡片**（`PermissionDialog.tsx`，437 行）：待批是卡片，**已响应折叠成一行 9px**
  （`:122-137`）。预览按工具分流——Edit/Write 出 DiffViewer（`:61-84`），
  Bash 出 `$ command`。动作区主按钮"允许"、"本会话始终允许"，右侧 ghost"拒绝"（`:214-241`）。
- **提问卡片**（`AskUserQuestion.tsx`，687 行）：多问题用 `h-7` 页签（`:487-513`）；
  选项卡选中态用 `inset box-shadow` 而非 border（`:549-553`，避免 1.5px 边框抖动）；
  自由文本 `min-h-[72px]`；提交后折叠成一行（`:615-639`）；
  **"聊聊这个问题"**走 denial 通道（`:405-441`）。

### UniX 现状与冲突 ⚠️
UniX 的**设计决策是"工具白名单就是权限，没有逐次弹窗"**（`PROJECT_STATUS.md:22`，
明确写着"因为那会训练用户无脑点允许"）。

所以这一项**不能直接照搬**。可移植的是**形态而非流程**：
- cc-haha 的"已响应折叠成一行"值得抄（任何一次性确认都该消失）；
- "聊聊这个问题"值得抄（拒绝不是终点，要能追问）；
- Diff 预览值得抄（但用在**写前预览**而非权限批准）。

### 移植难度：**低**（只拿形态）/ **不建议**（拿流程）
建议在报告里明确标注：**这一项与 UniX 的核心决策冲突，选择性吸收**。

---

## G.6｜虚拟化 + 滚动位置管理 ★★☆☆☆

### cc-haha 怎么做的
阈值（`MessageList.tsx:1631-1657`）：120 个渲染项 **或** 120,000 字符才虚拟化；
触屏阈值减半；overscan 1200px；行高夹在 24–24000；
spacer 按 **800px 分块**（`:2228-2255`）——整块会跳。
`disclosureKey`（`ToolCallBlock.tsx:80`）保证虚拟行重挂载后展开状态不丢。
回底按钮 `glass-panel absolute bottom-4 right-5 z-20 rounded-full`（`:4004-4018`）。

### UniX 现状
`docs/KNOWN_LIMITS.md:55-57` 明确写：**多窗口未实现、对话内搜索未实现、会话导出未实现**。
长对话渲染无虚拟化（`App.tsx` 直接 `messages.map`）。

### 移植难度：**中**
纯前端，但需要先把"消息列表"从 `App.tsx` 抽成独立组件。
UniX 当前单会话消息量不大（追加写 JSONL，`docs/ARCHITECTURE.md:34`），
**优先级低于前五项**，但一旦用户开始跑长会话就会变成阻塞问题。

---

## G.7｜设置页的五件套骨架 + 强制 token 测试 ★★★★☆（低成本高收益）

### cc-haha 怎么做的
`components/settings/SettingsSection.tsx` 提供 `SettingsPageHeader`（22px 标题 + 13px 说明）、
`SettingsSection`（13px semibold，`mt-7`）、`SettingsGroup`、`SettingsRow`/`SettingsSwitchRow`、
`SettingsBlock`、`SettingsStat`（12px 标签 + 22px 数字 KPI 磁贴）。
页面容器统一 `max-w-[1120px]` + 40px gutter + 36px top（`:21-24` 注释）由外层提供。

**设计系统靠测试强制**（`theme/designSystem.test.ts`，113 行）：
- `TYPE_SCALE` 只有 `{11,12,13,14,15,18,22,26}` 八级（`:63`）——文件头注释记录原始问题：
  **36 种字号（含 12.5/13.5/11.5）和 41 种圆角**；
- 禁止 `font-bold/extrabold/black`、禁止 `italic`（CJK 无斜体）、禁止 `tracking-wide`、
  禁止 `rounded-md/lg/xl`（必须 `rounded-[var(--radius-*)]`）、禁止 Material Symbols。

### UniX 现状
`SettingsUi.tsx`（251 行）已有原语。`themes.css` 有 `--ds-*` token，
但**没有测试强制**，所以 `layout.css` 4294 行里字号/圆角是否收敛不可知。

### 移植难度：**低**
把 `designSystem.test.ts` 的思路搬过来，写一个 UniX 版的正则断言测试，
跑一遍就能列出所有越界处。**这是最便宜的"看得见的提升"**。

---

## G.8｜Agent 与 provider 的绑定关系（回答队长问题 1）

### cc-haha 的实际做法
**Agent 只保存模型 ID，不绑定 provider。** 这句话在 i18n 里是明文：
`settings.agents.form.modelProviderHint = 'Agent 配置只保存模型 ID，不绑定 Provider；
运行时使用会话当前的 Provider。'`

机制拆解：
1. `AgentDefinition.model` 是**字符串**（`api/agents.ts:12-37`），值是 model id 或 `'inherit'`。
2. 写入 agent 文件时：`modelChoice === 'inherit' ? null : modelChoice`（`AgentManager.tsx:582-583`）。
3. `AgentModelSelector`（`AgentManager.tsx:1011` 附近定义）从
   `useSettingsStore(state => state.availableModels)` 取候选——即**当前已配置 provider 的模型并集**。
4. 内置 Agent 例外：可以"覆盖"模型和 effort，但覆盖写在 settings.json 而非源文件，
   `source` 仍是 `built-in`（`AgentManager.tsx:1035-1064`；`DEFAULT_CHOICE='__default__'` 表示"用构建自带的"）。
5. 同名 agent 的覆盖链 `AGENT_SOURCE_ORDER`（`:78-86`）：
   `userSettings → projectSettings → localSettings → policySettings → plugin → flagSettings → built-in`。

### 为什么这样设计
provider 是**会话级运行时选择**（`sessionRuntimeStore`，per-session `RuntimeSelection`），
agent 是**定义级默认值**。两者解耦的好处：同一份 agent 定义在 Claude 账号和 OpenAI 兼容端点下都能用，
不必为每个 provider 复制一份 agent。

**但 Agent Teams 的成员是例外**：`TeamMember` 同时有 `model` 和 `providerId`（`types/team.ts:31-46`）
——组队时要能"这个成员用便宜的 haiku、那个用 opus"，且可以跨 provider。

### 对 UniX 的建议
UniX 现在是"四个固定 agent，每个声明可用工具"（`PROJECT_STATUS.md:15-20`），**没有 provider 概念**。
两步走：
1. 先给 agent 加 `model` 字段（只存 model id，运行时取当前渠道），最小改动；
2. 等第 1 位（Provider 体系）落地后，agent 的 model 才真正有意义（不同 provider 提供不同模型）。

**预置 agent + 内置提示词**：cc-haha 有，六个内置（general-purpose / Explore / Plan /
verification / claude-code-guide / statusline-setup，各带工具池与模型，见 `docs/internals/agent.md:27-131`）。
UniX 的"四个功能性智能体 + 9 个技能"是同一思路的更收敛版本，**不需要改**。

---

## G.9 不建议移植 / 明确不做

| 项 | 理由 |
|---|---|
| **逐次权限弹窗** | 与 UniX "工具白名单即权限"的核心决策冲突（`PROJECT_STATUS.md:22`） |
| **6 套主题 → 坚持 `<html data-theme>`** | UniX 已有 13 套 `--ds-*`，且实测通过 WCAG AAA（`KNOWN_LIMITS.md:48`），更严格 |
| **i18n 五语言体系** | UniX 是纯中文产品，引入 i18n 只会增加 4448 行的维护面 |
| **IM 八平台适配** | 与"纯本地、无账号、无服务器"约束冲突（`PROJECT_STATUS.md:65`） |
| **Agent Teams 画布** | 1280px 最小宽 + 依赖泳道，UniX 四个固定 agent 用不上；若将来要多 agent 再评估 |
| **Computer Use** | 跨进程原生控制（`runtime/*.py`），与 UniX 的"工具白名单"安全模型难对齐 |

## G.10 建议的施工顺序

1. **工具调用族分类摘要**（低，1 周内见效）——直接提升每一次对话的可读性。
2. **设计系统强制测试**（低）——先止损，再谈改进。
3. **Provider + 模型映射**（中，本期最大投入）——解除"只能用 OpenAI 兼容"的根本限制。
4. **Composer 能力抽屉**（中）——控制行不再无限增长。
5. **可拖拽侧栏 + Activity 轨道**（中）——布局弹性。
6. **虚拟化**（中，等长会话出现再做）。
