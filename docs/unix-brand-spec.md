# UniX 品牌视觉规格（参赛版 → 桌面版）

> 作者：unix-brand-x（t-brand 调研）
> 源码依据：`D:\github\_ref\unix-aic\UniX-v0.1.0-source`（React 19 + Capacitor 8，v0.1.0）
> 目标工程：`D:\github\unix`（Electron 44 + electron-vite 6 + React 19，已用 `--ds-*` token）
> 状态：**可直接照做的落地规格**。凡标注「结论」的都是源码实测结论，不是推测。

---

## 0. 先读这一节：三条会改变方案的实测结论

在动手前必须先知道这三件事，否则后面所有「照着参赛版做」的指令都会做错。

### 结论 A：参赛版实际**没有**使用 MiSans 和 SmileySans

`public/font-licenses.txt` 原文（第 3–5 行）：

> The current display typography follows the supplied ScrambleText component's system monospace stack.
> **The MiSans and Smiley Sans files below are retained for compatibility with earlier exports and are not preloaded by the current UI.**

交叉验证：

- `src/styles.css` 全文 **0 个 `@font-face` 块**（grep 实测）。
- 两个字体文件（MiSans-Semibold.woff2 5.0MB、SmileySans-Oblique.woff2 1.1MB）在 `public/fonts/` 下**无任何引用**：`index.html` 没有 preload，CSS 里没有引入。
- 真实生效的字体只有两个 `@fontsource` 变量字体包：
  - `@fontsource-variable/noto-sans-sc` → `"Noto Sans SC Variable"`
  - `@fontsource-variable/roboto-flex` → `"Roboto Flex Variable"`
- `MiSans` 只作为 `--font-body` 回退栈里的**第 3 顺位名字**存在，指向系统已装字体，不加载 woff2。

**所以「参赛版的视觉语言 = 字体」这句话要修正**：参赛版的文字质感来自**三套角色栈 + 字号/字重/字距的精确编排**，不来自那两个字体文件。

### 结论 B：参赛版有 5 个字体角色，桌面版只有 2 个

| 参赛版 token | 实际解析到 | 用途 |
| --- | --- | --- |
| `--font-body` | Noto Sans SC Variable → MiSans → … | 正文、说明、标签 |
| `--font-mono` | ui-monospace → Cascadia Mono → … → **Noto Sans SC** → monospace | 一切「工具感」文字 |
| `--font-display` | `var(--font-mono)` | 页面标题、卡片标题、数值 |
| `--font-brand` | `var(--font-mono)` | 品牌名 `UniX`、Splash 大标题 |
| `--font-meta` | `var(--font-mono)` | eyebrow、计数、时间戳 |
| `--font-editorial` | `var(--font-mono)` | 一级页面标题 `h1` |

桌面版只有 `--font-sans` 和 `--font-mono` 两个，`--font-display` 只是 `mono` 的别名（`themes.css:14`）。
**缺的是 `--font-brand` 和 `--font-meta` 这两个语义槽位**，而不是缺字体文件。

### 结论 C：中文标题不能真的用等宽字体渲染

参赛版 `--font-display` 指向 mono 栈，但 mono 栈（Cascadia / Consolas / Menlo）**没有中文字形**，中文标题会逐字回退到 `Noto Sans SC`（mono 栈倒数第二位刻意放了它）。参赛版 `--font-brand` 生效的场合（`UniX` 品牌字、Splash）**全是拉丁字符**，所以看起来确实像等宽。

桌面版 `src/core/themes.ts:543-546` 的注释已经踩到了同一个坑并给出了正确解法（"Chinese labels … mono has no CJK glyphs — those characters fall back to Noto Sans SC"）。

**落地规则**：`--font-brand` / `--font-display` / `--font-meta` 三槽位**只允许用于拉丁字符与数字**（品牌字、eyebrow、计数、时间、模型名、路径）。任何含中文的标题一律走 `--font-sans`。

---

## 1. 字体：用途、加载方式与桌面接入方案

### 1.1 参赛版两份字体的真实定位

| 文件 | 大小 | 实测用途 | 是否被加载 |
| --- | --- | --- | --- |
| `public/fonts/MiSans-Semibold.woff2` | 5,034,212 B | 早期导出的展示字体；现在只作为 `--font-body` 第 3 顺位**名字**存在 | 否 |
| `public/fonts/SmileySans-Oblique.woff2` | 1,150,924 B | v2.0.1 得意黑；早期 `--font-brand` 用过 | 否 |
| `public/fonts/MiSans-License.pdf` | 79,535 B | MiSans 授权原文 | 否 |

**架构上值得学的不是「用这两个字体」，而是「字体包不进 JS bundle、只按需声明」**这一做法：

- 参赛版把 6.1MB 的字体文件放在 `public/`（Vite 的静态目录），WebView 直接按 URL 取，不进 bundle、不阻塞首屏。
- 当前 UI 真正用到的 Noto Sans SC / Roboto Flex 走 `@fontsource` 包，由 Vite 处理成自带 `@font-face` 的 CSS。

**结论**：如果要把「参赛版的字体质感」带进桌面版，正确的载体是 **Noto Sans SC Variable + Roboto Flex Variable**，不是 MiSans/SmileySans。MiSans 可以作为「系统已装则优先」的回退名字保留（桌面版 `themes.css:9` 已经有了）。

### 1.2 要补的是「字体角色」，不是字体文件

建议在 `src/core/themes.ts` 的 `FONT_STACK` 里补两个槽位（保持与 `themes.css` 生成脚本一致）：

```ts
export const FONT_STACK = {
  sans: [...],          // 不动
  mono: [...],          // 不动

  /** 品牌字：只放拉丁字符与数字。 */
  brand: [
    "MiSans",             // 参赛版回退名，系统装了就用
    "Noto Sans SC",
    "Avenir Next",
    "-apple-system",
    "PingFang SC",
    "Microsoft YaHei UI",
    "Segoe UI",
    "system-ui",
    "sans-serif",
  ].join(", "),

  /** 微标签：永远拉丁/数字（"AGENTS"、"v0.1.0"、"3 条"、日期），mono 在这里是对的。 */
  meta: [
    "ui-monospace",
    "Cascadia Mono",
    "SFMono-Regular",
    "Consolas",
    "Noto Sans SC",
    "monospace",
  ].join(", "),
} as const;

/** 别名保持向后兼容：display 仍是 mono，但已明确「仅拉丁」。 */
export const FONT_DISPLAY = FONT_STACK.mono;
```

对应 `themes.css` 的 `--font-brand` / `--font-meta` 在 `:root` 里各加一行（由 `scripts/gen-themes.mjs` 生成，改 `themes.ts` 后重新生成）：

```css
--font-brand: "MiSans", "Noto Sans SC", "Avenir Next", -apple-system,
  "PingFang SC", "Microsoft YaHei UI", "Segoe UI", system-ui, sans-serif;
--font-meta: ui-monospace, "Cascadia Mono", "SFMono-Regular", Consolas,
  "Noto Sans SC", monospace;
```

### 1.3 如果确实要打包 MiSans（可选，默认不做）

这里给出可执行方案，并标明代价。

**代价**：5.0MB woff2 会让安装包增大（NSIS 压缩后约 +2.8MB），首屏多一次磁盘读取。

**放置位置**（不要放 `src/renderer/public/`，原因见 1.4）：

```
src/renderer/src/assets/fonts/MiSans-Semibold.woff2
```

**CSS**（新建 `src/renderer/src/fonts.css`，在 `main.tsx` 里 `import "./fonts.css"` 放在 CSS 三件套之前）：

```css
/*
 * MiSans Semibold：只声明 Semibold 一个字重（600），
 * 用 font-weight 区间把 500–700 都钉到这一份，避免浏览器合成假粗体。
 * font-display: swap 让首屏先用 Noto Sans SC 渲染，字体到位后替换；
 * block 会让品牌字空白 3 秒，在桌面端不可接受。
 */
@font-face {
  font-family: "MiSans";
  src: url("./assets/fonts/MiSans-Semibold.woff2") format("woff2");
  font-weight: 500 700;
  font-style: normal;
  font-display: swap;
  unicode-range:
    U+0000-00FF, U+2000-206F, U+3000-303F, U+4E00-9FFF,
    U+FF00-FFEF;
}
```

`unicode-range` 是必须的：不写的话这份 5MB 字体对全站每个字符都是候选，`Noto Sans SC` 永远轮不到，中文会全部落到 MiSans 上——而 MiSans 只有一个字重，正文会失去全部层级。

### 1.4 桌面工程接入的两个真实坑

**坑 1：`src/renderer/public/` 的路径在 Electron 里会 404。**
`electron-builder.yml` 的 `files` 只收 `out/**/*`；Vite 会把 `public/` 的内容原样复制到 `out/renderer/`，并在产物里用**根绝对路径** `/fonts/xxx.woff2` 引用。Electron 里 `file://` 协议下根绝对路径解析到磁盘根目录，**404**。
→ 所以字体必须走 `src/assets/` 由 Vite 打包，让它产出带 hash 的相对 URL。`electron-builder.yml` 无需改动。

**坑 2：CSP 目前没写 `file:`。**
`src/renderer/index.html:8` 里是 `font-src 'self' data:`。
- `file://` 下 `'self'` 是否覆盖同目录资源取决于 Chromium 版本。**建议显式把 `file:` 列出**：
  `font-src 'self' data: file:;`
- 如果将来引入任何 CDN 字体，CSP 会直接拦掉且不报普通控制台错误，只报 CSP violation——排查时先看这一行。

### 1.5 回退栈：按「字符类型」分栈，而不是按「组件」分

这是本文档最核心的一条规则。参赛版之所以看起来稳，是因为每个文本位置都选了**含该字符的栈**：

| 文本类型 | 必须用的 token | 理由 |
| --- | --- | --- |
| 中文正文 / 中文标题 / 中文按钮 | `--font-sans` | 只有它第一个就是 CJK 字体 |
| 品牌字 `UniX`、版本号、计数、时间、路径、模型名、代码 | `--font-mono` / `--font-meta` | 纯拉丁/数字，等宽带来「工具感」与对齐 |
| 中英混排的小标题（如「会话 3 条」） | `--font-sans`，数字部分加 `font-variant-numeric: tabular-nums` | mono 的中文会回退，混排会跳字宽 |

**反例（现在目标工程里就有一处）**：`layout.css:91` 的 `.sidebar-label` 用 `--font-mono`，英文区标签（`SESSIONS`、`AGENTS`）正确；但日期分组标签是中文（`今天`、`更早`），会整行回退到 Noto Sans SC，字距 0.08em 作用在回退字体上，看起来和旁边的英文标签不是一套。`layout.css:188-202` 的注释里已经承认了这一点。**改法**：日期分组标签改成 `session-group-label` 那套（`--font-sans` + `letter-spacing: 0.04em`），不要复用 `.sidebar-label`。

### 1.6 桌面端字重编排（参赛版最值钱的部分）

参赛版用了一串**非整数的 `font-weight`**，这是变量字体的典型用法，也是它「看起来比别的高级」的真正原因：

| 场景 | 参赛版实测值 | 说明 |
| --- | --- | --- |
| 品牌字 / Splash | `720` + `letter-spacing: 0.075em` | 比 700 更实，宽字距做 logo 感 |
| 页面 h1 | `600–640` | `640` 出现在 `.workbench-head h1` |
| 卡片标题 | `620` | `.overview-card strong`、`.workbench-card strong` |
| 段落引文 | `540` | `.workbench-intro` |
| eyebrow | `620` + `font-variation-settings: "wght" 620, "wdth" 92` | 同时压宽度轴 |
| section-note | `520` + `"wdth" 94` | |
| 标题下方的手绘下划线 | `opacity: 0.24` → hover `0.72`，`scaleX(0.12)` → `1` | `::after` 1px 线，220ms |

桌面版目前只有 `--font-weight-normal/medium/medium-plus(520)/strong(560)/semibold(600)` 五档，**没有 620 / 640 / 720**。

**建议新增**（`themes.css` 的 `:root`，与 `themes.ts` 同步）：

```css
--font-weight-title: 620;    /* 卡片/区块标题 */
--font-weight-heading: 640;  /* 页面 h1 */
--font-weight-brand: 720;    /* 品牌字、Splash */
```

前提：`Noto Sans SC Variable` 有完整的 wght 轴（100–900），620/640 是真实插值，不是合成。**但当前桌面版没有加载任何变量字体文件**——`--font-sans` 首位的 `"Noto Sans SC"` 是系统字体名，Windows 默认没装，会一路回退到 `Microsoft YaHei UI`（只有 400/700 两档，620 会被舍入到 700 或合成）。

→ **这是当前字体体系最大的漏洞**：非整数字重全部失效。修复见 1.7。

### 1.7 必须补的一步：加载 Noto Sans SC Variable

不补这一步，1.6 里所有的 620/640/720 都是空写。

```bash
npm i @fontsource-variable/noto-sans-sc
```

```ts
// src/renderer/src/main.tsx 顶部，必须在 styles.css 之前
import "@fontsource-variable/noto-sans-sc/wght.css";
import "./fonts.css";   // 或并入 styles.css
```

然后 `--font-sans` 首位改成变量字体族名（`@fontsource` 注册的名字是 `"Noto Sans SC Variable"`，带空格和 Variable 后缀）：

```css
--font-sans: "Noto Sans SC Variable", "Noto Sans SC", "MiSans", "Avenir Next",
  -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei UI",
  "Microsoft YaHei", "SF Pro Text", "Segoe UI", system-ui, sans-serif;
```

体积：`@fontsource-variable/noto-sans-sc` 的 `wght.css` 是分片 `unicode-range` 的，中文按需下载，实际首屏只取几百 KB。**这比塞 5MB MiSans 划算得多，也是参赛版真正的做法。**

**注意 Vite 打包后的字体路径**：`@fontsource` 的 CSS 里 `url()` 是包内相对路径，Vite 会自动 emit 到 `out/renderer/assets/` 并重写。`electron-builder.yml` 收 `out/**/*`，所以**无需任何配置改动**（已核实 `files: ["out/**/*"]`）。

---

## 2. Token 体系全表与映射

### 2.1 参赛版 `src/styles.css` 的 `:root` 全貌

参赛版只有 **11 个设计 token**（`styles.css:24-40`），其余 200+ 个 `--xxx` 引用全部是这 11 个的语义别名。这是它 CSS 只有 4313 行却撑起 6 个以上页面的原因。

```css
--ink:          #1c1c1e   /* 唯一前景色 */
--muted:        #616166   /* 次级文字 */
--quiet:        #96969d   /* 三级文字/占位 */
--surface:      #fff
--surface-soft: #f8f8f9
--selected:     #f2f2f4
--pressed:      #ededf0
--line:         #e6e6ea
--shadow:       0 10px 28px rgba(0,0,0,0.08)
--radius:       18px
```

**要点：整套只有 1 个「主色」= `--ink`（近黑）。没有品牌蓝、没有功能色。** 成功/错误/危险全部靠**形状 + 文字**表达：

- `.status-label.pending` → 灰底灰字 + 文字「待确认」
- `.import-error` → 唯一破例的彩色 `#a33a3a`（低饱和砖红）
- `.task-node-readonly.completed .task-node-status` → 实心墨块勾选框

这个「近乎单色」的纪律是参赛版最强的视觉特征，也是它和常见 AI 产品最容易区分的地方。**桌面版目前是彩色 accent 体系（13 套主题各有一个 accent），这是产品方向差异，不建议推翻**，但可以把参赛版的「近黑实心按钮」作为一个可选强调做法吸收进来（见 3.2）。

### 2.2 CSS 变量映射表（参赛版 → 桌面版 `--ds-*`）

「—」表示该语义桌面版无对应，需新增。

#### A. 颜色

| 参赛版 | 桌面版 `--ds-*` | 映射动作 |
| --- | --- | --- |
| `--ink` | `--ds-text-primary` | 直接对应 |
| `--muted` | `--ds-text-secondary` 或 `--ds-text-muted` | 参赛版只有一个 muted，桌面版有两级；说明性文字用 `muted`，标签用 `secondary` |
| `--quiet` | `--ds-text-faint` | 直接对应 |
| `--surface` | `--ds-bg-primary` | 对应 |
| `--surface-soft` | `--ds-bg-secondary` | 对应 |
| `--selected` | `--ds-bg-active` | 参赛版 selected 更浅；桌面版 active 偏深，可接受 |
| `--pressed` | `--ds-bg-hover` | **注意方向**：参赛版 pressed 比 selected 深，桌面版 hover 比 active 浅，语义相反 |

> **经决策，不调整桌面版 hover/active 语义，保留三档粒度；参赛版的 pressed 仅在移植具体组件时按组件局部还原，不动全局 token。**
>
> 依据：参赛版是单色体系，只有 `selected` / `pressed` 两档；桌面版有 `hover` / `active` / `selected` 三档，**这是更细的粒度，不是错误**。为两档体系去改三档体系的全局 token，会波及 13 套主题且收益不成比例。需要还原参赛版观感的组件（如 `.mdl-card`、`.config-button`），在组件自己的选择器里就地写 `background: var(--ds-bg-active)` 即可，不经过全局映射。
| `--line` | `--ds-border-default` | 对应 |
| `--shadow` | `--ds-raised-shadow`（近）/ `--ds-shadow-dialog`（远） | 参赛版 `0 10px 28px rgba(0,0,0,.08)` 介于两者之间，见 2.4 |
| （无） | `--ds-accent` | 桌面版独有，保留 |
| `#a33a3a`（硬编码） | `--ds-error` | 建议桌面版统一走 `--ds-error`，不要硬编码 |
| `#9a4e58` / `#fff1f2`（危险菜单） | `--ds-error` + `color-mix(... 12%, transparent)` | 桌面版 `.mdl-danger:hover` 已经是这个做法，统一即可 |

#### B. 字号

参赛版**没有字号 token**，全部硬编码：`10/11/12/13/14/15/16/17/18/20/22/24/29/clamp()`。
桌面版有完整的 `--text-3xs` → `--text-2xl` 阶梯，且带 `--font-scale` 缩放。**这是桌面版全面胜出的地方，不要退回去**。

映射（按实际出现频率）：

| 参赛版实际 px | 桌面版 token | 出现位置举例 |
| --- | --- | --- |
| 9–10 | `--text-3xs` (10.5) | `.eyebrow`、`.agent-chat-kicker`、`.time-column span` |
| 11 | `--text-2xs` (11) | `.nav-item`、`.status-label`、`.notification-item p` |
| 12 | `--text-sm` (12) | `.filter-chip`、`.import-status`、绝大多数 `small` |
| 13 | `--text-md` (13) | `.quiet-button`、`.notification-item strong` |
| 14 | `--text-base` (14) | `.notice-title`、`.import-row strong` |
| 15 | `--text-base-plus` (15) | `.workbench-card strong`、`.archive-confirm-content strong` |
| 16 | `--text-lg` (16) | `.compact-heading h2` |
| 17–18 | `--text-lg-plus` (18) | `.section-heading h2`、`.overview-card strong` |
| 19–20 | `--text-xl` (20) | `.preview-card h3` |
| 22–24 | `--text-2xl` (28) | `.modal-head h2`(24)、`.permission-sheet h2`(22) |
| 29 / clamp(30–45) | 新增 `--text-3xl` | Splash 品牌字、页面 h1 |
| clamp(48–76) | 新增 `--text-4xl` | welcome h1 |

**新增建议**（仅两档，补齐参赛版的展示级）：

```css
--text-3xl: calc(32px * var(--font-scale));  /* 页面 h1：参赛版 clamp(30,5vw,45) 的中位 */
--text-4xl: calc(56px * var(--font-scale));  /* 仅 Splash / welcome */
```

#### C. 间距

参赛版**没有间距 token**，全部硬编码，但节奏很清楚：**4 / 7 / 8 / 9 / 10 / 11 / 12 / 13 / 14 / 15 / 16 / 17 / 18 / 20 / 22 / 24 / 26 / 28 / 32 / 34 / 42**。

值得注意的两个细节：

1. **`7px` 高频出现**（`.eyebrow` 的 `margin: 7px 0 8px`、`.account-field` 的 `gap: 7px`）。这是 4 基网格之外的「光学修正值」，用来补偿行高。
2. **间距不是 8 的倍数，是 4 的倍数 + 2px 光学修**。桌面版用 `--ds-toolbar-height: 46px`、`--ds-control-size: 28px` 这类**具名几何 token** 更合理。

**结论：不要为间距新增 token 层。** 桌面版现有做法（直接用 px，几何类才抽 token）更适合后期维护。参赛版的间距节奏可以作为取值参考：

| 用途 | 参赛版实测 | 桌面版建议 |
| --- | --- | --- |
| 卡片内边距 | `14px 16px`（workbench）/ `15px`（material）/ `17px`（overview） | 12–14px（桌面信息密度更高） |
| 行内 gap | `7–12px` | `8px` |
| 区块间距 | `26–34px` | `24px` |
| 页面内边距 | `28–36px`（clamp） | `16–24px` |

#### D. 圆角

| 参赛版实际 | 用途 | 桌面版 token | 结论 |
| --- | --- | --- | --- |
| `5px` | `kbd` | `--radius-3xs` (4) | 对应 |
| `8–9px` | 小按钮、菜单项 | `--radius-xs` (8) | 对应 |
| `10–12px` | 输入框、次级卡片 | `--radius-sm` / `--radius-md` | 对应 |
| `14–15px` | 列表卡片、预览块 | `--radius-md-plus` (14) | 对应 |
| `16–18px` | 主卡片、`--radius` 全局值 | `--radius-lg` / `--radius-lg-plus` | 对应 |
| `22px` | `.modal-sheet`、`.profile-page-card` | `--radius-xl` (20) | **参赛版更圆** |
| `28px` | 登录卡片 | `--radius-2xl` (24) | 参赛版更圆 |
| `999px` | 胶囊：`.quiet-button`、`.filter-chip`、`.bottom-nav`、`.segmented-control` | `--radius-full` | 对应 |

**参赛版最独特的两种圆角用法（值得移植）**：

1. **整条底部导航是胶囊**（`.bottom-nav`：`border-radius: 999px`，右/左/下各 16px 浮起，`backdrop-filter: blur(10px)`）。桌面版是侧边栏，用不上——但**胶囊形的工具栏/标签条**可以用在设置对话框的 tab 条上。
2. **按钮不是方形也不是全圆角，是 44px 高的胶囊**（`.quiet-button`：`min-height: 44px; border-radius: 999px; padding: 0 16px`）。桌面版 `.settings-button` 是 `radius-xs` 的矩形，`.config-button` 是 28px 高矩形。**这是桌面端可以立刻借用的一个质感点**（见 3.2）。

#### E. 阴影

| 参赛版 | 值 | 用途 |
| --- | --- | --- |
| `--shadow` | `0 10px 28px rgba(0,0,0,0.08)` | 卡片 hover、下拉、toast、模态 |
| `.workbench-card` | `0 5px 18px rgba(0,0,0,0.035)` | 静态卡片（极轻） |
| `.folder-card` | `0 7px 18px rgba(0,0,0,0.035)` | |
| `.quiet-button.primary` | `0 8px 20px rgba(28,28,30,0.12)` | 主按钮带自身色投影 |
| `.modal-sheet` | `0 24px 70px rgba(0,0,0,0.18)` | |
| `.account-gate-layer .account-sheet` | `0 24px 70px rgba(0,0,0,0.12)` | |
| `.agent-chat-surface` | `0 8px 24px rgba(0,0,0,0.04)` | 输入框（几乎不可见） |

桌面版 `--ds-raised-shadow` = `0 1px 2px rgba(0,0,0,.1), 0 0 0 0.5px rgba(0,0,0,.04)`（极克制），`--ds-shadow-dialog` = `0 16px 48px rgba(0,0,0,.12)`。

**参赛版的核心手法：静态卡片几乎无阴影（0.035 透明度），只有 hover 才升到 0.08。** 桌面版是全程 `border`，无阴影。两种都成立，但参赛版更「软」。

**建议新增一档**：

```css
--ds-shadow-card-hover: 0 10px 28px rgba(0, 0, 0, 0.08);
```

用途：`.mdl-card:hover`（当前只改 border 颜色）、列表卡片 hover。**深色主题下不要直接沿用**：黑底上的黑影不可见，深色主题只加 `--ds-border-default` 描边即可。

#### F. 动效

| 参赛版 | 值 | 用途 |
| --- | --- | --- |
| 通用过渡 | `0.18s`（无缓动函数，默认 `ease`） | hover/background/transform |
| `.text-draw-label::after` | `0.24s ease-out` | 下划线绘制 |
| `strong::after` | `0.22s ease` | 标题下划线 |
| `.folder-*` | `0.4s cubic-bezier(0.2,0.8,0.2,1)` | 文件夹展开 |
| `.modal-sheet` | `sheet-in 0.24s ease-out`（`translateY(18px)` → 0） | 弹层入场 |
| `.simple-dropdown-menu` | `dropdown-in 0.16s ease-out`（`-4px` → 0） | 下拉 |
| `.blur-text-char` | `0.34s cubic-bezier(0.2,0.8,0.2,1)` + `blur(7px)` → 0 + `translateY(10px)` → 0 | 文字模糊入场 |
| `.switch span` | `0.2s` | 开关滑块 |
| `.ai-mascot.awake` | `0.3s`（`rotate(6deg) scale(1.05)` + 变形 border-radius） | 吉祥物 |
| `@keyframes spin` | `1s linear infinite`（0/90/180/270 四步 + scale 1/1.15） | 加载器 |
| `@keyframes spinner-morph` | `1.6s ease-in-out`，四球延迟 0/0.12/0.24/0.36s | morphing spinner |
| `prefers-reduced-motion` | 全局 `animation-duration: 0.01ms !important` + `transition-duration: 0.01ms !important` | 参赛版有 **3 处**独立声明 |

桌面版 token：

```css
--motion-duration-fast: 150ms;
--motion-duration-normal: 200ms;
--motion-duration-slow: 300ms;
--motion-ease-out: cubic-bezier(0.22, 1, 0.36, 1);
```

**映射结论**：参赛版 `0.18s` ≈ 桌面版 `--motion-duration-fast`（150ms），参赛版 `0.22–0.24s` ≈ `--motion-duration-normal`（200ms）。**可直接替换，不需要新 token。** 唯一需要新增的是缓动：

```css
--motion-ease-back: cubic-bezier(0.2, 0.8, 0.2, 1);   /* 文件夹/文字入场 */
```

---

## 3. 组件质感：卡片 / 按钮 / 输入框 / 列表项

参赛版这几个组件的做法高度统一，可以提炼成 4 条「质感公式」。

### 3.1 卡片

**公式**：`1px solid --line` + `radius 16px` + `背景 rgba(255,255,255,0.88~0.92)` + `静态阴影 0.035` + `hover: 背景→--pressed, translateY(-1~-2px), 阴影→--shadow`

逐一对照（`.workbench-card` / `.overview-card` / `.material-card`）：

| 属性 | `.workbench-card` | `.overview-card` | `.material-card` |
| --- | --- | --- | --- |
| padding | `14px 16px` | `17px` | `15px` |
| border-radius | `16px` | `16px` | `16px` |
| background | `rgba(255,255,255,0.88)` | `rgba(255,255,255,0.92)` | `#fff` |
| 静态阴影 | `0 5px 18px rgba(0,0,0,0.035)` | 无 | 无 |
| hover | `bg→--pressed; translateY(-1px); shadow→--shadow` | 同，`-2px` | `bg→--pressed; shadow→--shadow` |
| min-height | `72px` | `155px` | — |

**三个可直接抄的细节**：

1. **`rgba(255,255,255,0.88)` 而非纯白**——让卡片悬浮在 32px 网格背景上时，网格线还能透出来一点点，产生「半透明纸片」的层次。桌面版没有网格背景，**这条不适用**，纯 `--ds-bg-secondary` 即可。
2. **hover 时上浮 1–2px**，不是 4px。1px 是「被指尖轻触」，4px 是「跳起来」。
3. **`.featured` 卡片反色**（`background: var(--ink); color: #fff`）——这是参赛版「选中即实心墨块」的延伸。

**桌面版现状**：`.mdl-card` 已经是 `1px solid --ds-border-subtle` + `--radius-sm` + `--ds-bg-secondary`，hover 只改 border 颜色。**差距**：缺上浮、缺阴影。**建议**：加 `transform: translateY(-1px)` + `--ds-shadow-card-hover`，`transition` 已有。

### 3.2 按钮

参赛版有 3 个层级 + 1 个图标按钮：

| 类 | 高度 | 圆角 | 背景 | 边框 | 字重 | hover |
| --- | --- | --- | --- | --- | --- | --- |
| `.quiet-button`（默认） | `44px` | `999px` | `#fff` | `1px --line` | `600` | `bg→--pressed` |
| `.quiet-button.primary` | 同上 | 同上 | `--ink` | `1px --ink` | `600` | `bg→#333338`，阴影 `0 8px 20px rgba(28,28,30,.12)` |
| `.quiet-button.ghost` | 同上 | 同上 | `transparent` | `transparent` | `600` | 色 `--muted` |
| `.quiet-button.danger` | 同上 | 同上 | `#fff` | `1px #c8c8ce` | `600` | **无变化**（危险按钮不响应 hover，防误触） |
| `.icon-button` | `44×44` | `50%` | `transparent` | `transparent` | — | `bg→--pressed` |

**所有按钮都有 `:active { transform: scale(0.98) }`**——这是参赛版按压反馈的核心，桌面版完全没有。

**桌面版现状**：`.settings-button` 是 `radius-xs` 矩形；`.config-button` 是 `28px` 高、`radius-3xs`；`.ghost-btn` 是 `radius-sm` 文字按钮。**都是方的，都没有按压反馈。**

**建议移植（这是投入产出比最高的一条）**：

```css
/* 追加到 layout.css 末尾的「参赛版质感」区块 */
.config-button,
.settings-button,
.mdl-action {
  transition:
    background var(--motion-duration-fast) var(--motion-ease-out),
    border-color var(--motion-duration-fast) var(--motion-ease-out),
    color var(--motion-duration-fast) var(--motion-ease-out),
    transform var(--motion-duration-fast) var(--motion-ease-out);
}

.config-button:active:not(:disabled),
.settings-button:active:not(:disabled),
.mdl-action:active:not(:disabled) {
  transform: scale(0.98);
}

@media (prefers-reduced-motion: reduce) {
  .config-button:active:not(:disabled),
  .settings-button:active:not(:disabled),
  .mdl-action:active:not(:disabled) { transform: none; }
}
```

胶囊形是否要跟进？**只在一处跟进**：设置对话框的 section tab 保持现在的短下划线（`.settings-section-tab::after` 24px 光条，这个设计比参赛版的胶囊 tab 更好），**其余保持矩形**——桌面端的矩形按钮密度更高、更专业。参赛版的胶囊是移动端 + 少按钮场景的产物。

### 3.3 输入框

参赛版有 4 套输入框，各有明确场景：

| 类 | 高度 | 圆角 | 背景 | 边框 | focus |
| --- | --- | --- | --- | --- | --- |
| `.search-bar`（列表搜索，带图标） | `48px` | `14px` | `#fff` | `1px --line` | **无变化**（外层容器） |
| `.account-field input`（表单） | `46px` | `12px` | `#fff` | `1px --line` | `border→--ink` + `box-shadow: 0 0 0 3px rgba(28,28,30,0.08)` |
| `.form-grid input`（弹层内表单） | `44px` | `11px` | `#fff` | `1px --line` | 无声明 |
| `.agent-chat-surface`（AI 对话框） | `66px` 整体 | `22px` | `#fff` | `1px --line` | `border→#c9c9ce` + `shadow: 0 12px 30px rgba(0,0,0,.07)` |

**统一手法：focus 是「边框变深 + 3px 同色低透明光晕」，不是蓝框。** `box-shadow: 0 0 0 3px rgba(ink, 0.08)`。

**桌面版现状**：`.settings-input:focus { border-color: var(--ds-accent); background: var(--ds-bg-primary); }`——只有边框，没有光晕。

**建议**：

```css
.settings-input:focus,
.sidebar-search-input:focus {
  border-color: var(--ds-accent);
  box-shadow: 0 0 0 3px color-mix(in oklab, var(--ds-accent) 14%, transparent);
}
```

注意：`.composer-field` 现在用的是 `border-color: color-mix(--ds-border-strong 80%)`，**不要改它的焦点色为 accent**——它是大输入区，accent 环会太响。只给紧凑的 `.settings-input` / `.sidebar-search-input` 加光晕。

### 3.4 列表项

参赛版有两种完全不同的列表项，代表两种信息架构：

**A. 卡片列表项**（`.material-card`，资料列表）：
flex + `gap: 12px` + 左侧 `42×42 / radius 13px / bg --selected` 的图标块 + 中间 `grid gap 4px` 的 strong/small/2 行截断 span + 右侧旋转 `-90°` 的 chevron。

**B. 纯文字行**（`.session-row` / `.notification-item`）：无卡片、无边框，hover 只换背景，分隔靠 `border-top: 1px --line` 或纯面板底色。

参赛版对这两种的分野有一句非常好的说明（`styles.css` 文件头注释）：

> separation comes from the panel background alone.

**桌面版现状**：`.session-row` / `.tree-row` 已经是 B 型，且做得比参赛版更好（`--radius-sm` hover 填充 + `active` 用 `--ds-bg-active`）。**这块不用改。**

`.mdl-card` 是 A 型的桌面版，缺的只有 3.1 提到的 hover 上浮。

**值得补的一个细节**：参赛版 `.material-icon` 用 `--selected` 底 + `radius 13px` 做一个 42px 的**软图标块**。桌面版 `.settings-section-icon` 是裸图标（`opacity: 0.85`）。如果要在设置页左栏加图标，用这个软块做法。

---

## 4. 特殊组件评估

### 4.1 `comic-text.tsx` — 【不移植】

**它解决什么**：把一段文字渲染成美式漫画标题。实现手法（76 行）：

- 字体 `'Bangers', 'Comic Sans MS', 'Impact', 'Noto Sans SC Variable'`，`font-weight: 900`
- `WebkitTextStroke: 0.1em #1c1c1e` 描边
- 双层 `drop-shadow(3px 3px 0 #1c1c1e) drop-shadow(2px 2px 0 #EF4444)` 错位投影
- `transform: skewX(-3deg)` 斜切
- 背景用 `radial-gradient(circle at 1px 1px, #EF4444 1px, transparent 0)` + `backgroundSize: 8px 8px` + `backgroundClip: text`，制造**波点填充字**
- `motion` 弹簧入场（`scale 0.94 → 1`，`rotate -1 → 0`）

**判定：不移植。** 理由：

1. 波点填充字 + 描边 + 错位投影是「漫画/潮牌」语言，与桌面版「安静的技术工具」气质直接冲突。
2. 调色板硬编码 `#EF4444 / #FACC15`，完全不理会主题系统，放进 13 套主题里会有 12 套不协调。
3. 需要额外引入 Bangers 字体；不引入则全回退到 Comic Sans / Impact，Windows 上 Impact 没有中文。
4. 整个组件**0 处业务价值**：参赛版里它没有出现在任何真实页面（只在组件库里）。

### 4.2 `text-scramble.tsx` — 【选择性移植：只取「保留字宽」这一个技巧】

**它解决什么**：文字以随机字符乱跳，逐字「解锁」成真文本。时长、速度、字符集、悬停触发都可配。

**实现里最有价值的两点**：

1. **等宽占位技巧**（`styles.css:1786-1800`）：

```css
.text-scramble-character { display: inline-grid; vertical-align: baseline; white-space: pre; }
.text-scramble-character::before {
  content: attr(data-letter);       /* 用真字做隐形占位 */
  grid-area: 1 / 1;
  visibility: hidden;
}
.text-scramble-character > .glyph { grid-area: 1 / 1; }  /* 乱码叠在同一格 */
```

**两层 grid 叠放同一格：隐形真字撑住宽度，乱码字浮在上面。** 这样乱码替换不会让中文标题重排。

2. **无障碍双轨**：`.text-scramble-accessible` 是真文本（给读屏），`aria-hidden` 里才是乱码。默认 `duration=0.8s`、`speed=0.04s`、`characterSet="ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"`。

**判定：只移植「等宽占位」这个 CSS 技巧，不移植组件。** 理由：

- 逐字乱码在桌面端是**流式输出的廉价替代品**。桌面版真正要解决的是真流式文本（`markdownBlocks.ts` / `Message.tsx` 已有），用乱码装饰会和真流式打架。
- 但「隐形真字占位」是硬需求：桌面版 `.caret`（光标块）和流式追加时，如果字体是比例字体，行宽会跳动。**这个技巧可以直接抄给流式光标用**：

```css
/* 流式输出尾部光标：用隐形占位字撑住宽度，光标不推动行尾 */
.stream-caret {
  position: relative;
  display: inline-grid;
  vertical-align: baseline;
}
.stream-caret::before { content: "\200B"; grid-area: 1 / 1; }
.stream-caret > .caret { grid-area: 1 / 1; position: static; margin: 0; }
```

**代价**：`<15` 行 CSS，`0` 新依赖。

### 4.3 `Variable_Font_Hover.tsx` — 【部分移植：只取 CJK 斜切降级与宽度钉死】

**它解决什么**：悬停时每个字符的 `font-variation-settings` 从 `'wght' 400, 'slnt' 0` 动画到 `'wght' 900, 'slnt' -10`，按 `stagger` 依次触发（默认 `staggerDuration: 0.03`，且动态压到 `0.24 / 字数` 以内，防长文案卡顿）。

**它解决的三个真实问题（143 行里 60% 的工作量都在这里）**：

1. **CJK 没有 `slnt` 轴** → 用 `skewX` 补：

```tsx
const cjk = CJK_CHARACTER.test(letter);   // /[\p{Script=Han}...]/u
// Noto Sans SC has a real weight axis, but no slant axis.
animations.push(animate(cjkLetters, { skewX: slant(settings) }, options));
```

2. **排版不跳动**：每个字符的容器 `style={{ fontVariationSettings: toFontVariationSettings }}` **固定成最重的那个设置**（源码注释：*Reserve the heavier glyph's width so the line does not jump on hover*），内层 `.letter` 才动画回 `from`。

3. **字素簇切分**：`Intl.Segmenter(undefined, { granularity: "grapheme" })`，emoji 和组合字符不会被切碎。

**判定：不移植组件，但把「CJK 无 slnt 轴 → 用 skewX 降级」+「容器钉死最重宽度」这两条写进规范。**

理由：

- 悬停变粗在桌面端是常见但**容易被误认为卡顿**的效果（尤其 `staggerDuration` 没压好时，长标题要等 3 秒）。
- 且依赖 `motion`（参赛版 `motion: 14.3.0`），桌面版 `package.json` **没有 motion**。为一个 hover 效果引入一个大依赖不划算。
- 纯 CSS 可以做到 80%：`font-variation-settings` 是可过渡的鼠标状态，但**不能 stagger**，所以只适合短品牌字。

**可直接落地的替代方案（0 依赖）**：

```css
/* 品牌字悬停：只对拉丁字符有效；中文落在 sans 栈，权重轴真实生效 */
.brand-word {
  font-family: var(--font-brand);
  font-weight: var(--font-weight-brand);      /* 720 */
  letter-spacing: 0.075em;
  font-variation-settings: "wght" 720;
  transition: font-variation-settings var(--motion-duration-normal) var(--motion-ease-out);
}
.brand-word:hover {
  font-variation-settings: "wght" 860;
}

/*
 * 前提：--font-brand 首位必须是变量字体族名（"Noto Sans SC Variable"）。
 * 若回退到 Microsoft YaHei UI（静态字重），这条声明静默失效，
 * 视觉上与现在一致，不是 bug。
 */
```

**已知限制**：`font-variation-settings` 过渡在 Chromium 里是离散抖动的，不能像 `motion` 那样逐字 stagger。要 stagger 必须上 JS，届时**不要引入 motion**，用 `requestAnimationFrame` 手写 30 行即可（参赛版 `wavesAnimationLoop.ts` 就是手写 rAF 的例子，见第 6 章）。

### 4.4 `notification-list.tsx` — 【移植：结构值得抄，视觉要重做】

**它解决什么**：一个可开关的「校园动态」信息流卡片。113 行，结构清晰：

- 头部：`Bell` 图标 + 标题「校园动态」+ 未读计数 `.notification-count`（黑底白字胶囊）+ 说明句 + 右上 `.switch` 开关（`aria-pressed`）
- 列表：每项 `article`，左侧 8px 彩色圆点（`.notification-dot.{task|course}`）、中间 `strong` + `p`、可折叠 `detail: string[]` 渲染成 `ul`、右侧「查看详情」+ 展开 chevron + 清除 ✕
- 已读项 `opacity: 0.55`
- 三种空态：关闭 / 无数据 / 有数据但全读

**判定：值得移植，但只移植结构与状态机，视觉重做。**

它解决的正是桌面版**缺的那块**：`Toast.tsx` 只能瞬时提示，没有「持久化 + 可回看 + 可清除 + 可折叠详情」的消息中心。而 cc-haha 侧有通知类信息，UniX 目前没有承载处。

**移植时必须改的 4 点**：

| 参赛版做法 | 问题 | 桌面版改法 |
| --- | --- | --- |
| `notification-dot.{task}` = `#8d6a42`、`{course}` = `#315b72`（硬编码棕/蓝） | 不进主题系统，13 套主题全错 | 用 `--ds-warning` / `--ds-info` / `--ds-accent` |
| `.notification-item.read { opacity: 0.55 }` | 整项降透明，文字对比度掉到 3:1 左右 | 只降 `color` 到 `--ds-text-muted`，不动 opacity |
| 详情的展开/收起、清除是两个 34px 图标按钮 | 桌面端空间够，但 34px 与现有控件不一致 | 用 `--ds-control-size`（28px），与 `.icon-btn` 一致 |
| `.switch` 48×28 移动端尺寸 | 桌面端偏大 | 直接用桌面版现成的 `.config-switch`（34×20） |

**实现建议**：桌面版已有 `Toast.tsx` 和 `Skeleton.tsx` 的写法风格，照 `NotificationList` 的 props 形状（`items / enabled / onToggle / onClear`）直接写一个 `Notifications.tsx` 即可。

**工作量：2–3 小时**（含 4 套 CSS 状态）。这是本文档里**唯一建议真正实现的特殊组件**。

---

## 5. 移动端专属 vs 桌面端适用

### 5.1 明确不要搬的（移动端专属）

| 参赛版 | 原因 |
| --- | --- |
| `.bottom-nav` 底部胶囊导航（5 项，`position: fixed; bottom: 16px`，`border-radius: 999px`） | 桌面版是侧边栏 + 三栏 shell，底部导航与布局模型冲突 |
| `.page-shell { padding: 36px 20px 120px }` 的 `120px` 底部留白 | 为避开固定底栏；桌面端无底栏 |
| `@supports (padding: env(safe-area-inset-top))` 整块 | iOS 刘海/Home Indicator，Electron 无 |
| `@media (max-width: 420px)` / `(max-width: 760px)` 里的 `.overview-grid { grid-template-columns: 1fr }` | 单列兜底，桌面端最小宽 860px（`layout.css:39`） |
| `min-height: 44px / 48px / 58px` 触摸目标 | 桌面版 `--ds-control-size: 28px`，鼠标 28px 完全够；44px 会让设置面板膨胀 60% |
| `.schedule-scroll-shell { touch-action: pan-x pan-y; -webkit-overflow-scrolling: touch }` | 触摸手势 |
| `.agent-mic-button { display: none }` 语音入口 | 桌面端无意义 |
| `100dvh` | Electron 用 `100vh` 即可，dvh 是为移动浏览器地址栏 |

### 5.2 值得搬但需要改尺寸的

| 参赛版 | 移动端值 | 桌面端改法 |
| --- | --- | --- |
| 卡片 `min-height: 72px` | 72 | `~48–56px`（桌面信息密度） |
| `.filter-chip { min-height: 34px; padding: 0 12px }` | 34 | 直接可用，桌面版 `.mdl-preset` 是 `5px 10px`，已接近 |
| `.segmented-control button { min-height: 40px }` | 40 | 桌面版 `.config-segment-option` 是 `3px 9px`，已经更紧凑，**保持现状** |
| `.quiet-button { min-height: 44px; radius 999px }` | 44 / 胶囊 | 若要搬胶囊：`height: 28px; padding: 0 12px; border-radius: 999px`——但**建议保持矩形**（见 3.2） |
| 弹层 `.modal-sheet { max-height: min(88dvh, 760px); animation: sheet-in 0.24s }` | 88dvh / 760 | 桌面版 `.settings-dialog-surface` 是 `height: 84vh; max-height: calc(100dvh - 16px)`，**尺寸已对**；只缺入场动画，可直接搬 `sheet-in` 的 `translateY(18px) → 0` + `opacity 0 → 1` |

### 5.3 禁止倒退项（桌面端已有且明显优于参赛版）

> 本节独立成清单，供优化计划文档「禁止倒退项」一节直接引用。
> **总纲**：桌面版的设计系统底子比参赛版强一个数量级。移植方向只能是「**参赛版的手法 → 桌面版的 token**」，绝不能反过来把桌面版的 token 体系降级成参赛版的硬编码模式。
>
> 数字已实测核对：主题 **13 套**、字号 **14 档**、行高 **12 档**、圆角 **12 档**、字重 **5 档**、动效 **6 个 token**、几何 **6 个具名 token**；每套主题约 **56 个 `--ds-*` 变量**（全文件 726 条定义），`layout.css` 中有 **589 处 `--ds-*` 引用**。

---

#### D-01　主题系统（13 套 × 全变量派生）

- **桌面版现状**：`themes.css` 13 个 `html[data-theme=...]` 块（light / dark / mist / rose / sand / lilac / pine / slate / dusk / ember / zenburn / contrast-light / contrast-dark），每块约 56 个 `--ds-*`；颜色大量用 `color-mix(in oklab, ...)` 从 3–4 个基色派生（如 `--ds-border-subtle`、`--ds-bg-chip`、`--ds-text-faint`）。
- **为什么更好**：参赛版是**单色单主题**——11 个 token 一套写死，没有任何主题切换能力。桌面版把「浅色 / 深色 / 双高对比 / 6 套彩色」都做成了同一套变量名的不同取值，组件代码一行不用改就自动适配。这是产品级能力，参赛版根本没有。
- **施工时注意什么**：
  - **禁止在组件 CSS 里写任何十六进制色值**。参赛版到处是 `#a33a3a`、`#8d6a42`、`#315b72`、`#EF4444`、`#c9c9ce`、`#d7d7dc`，移植任何组件时**必须**把这些替换成 `--ds-*` 或 `color-mix(var(--ds-*), 透明度)`。
  - `themes.css` 由 `scripts/gen-themes.mjs` 从 `src/core/themes.ts` 生成，**禁止手改**，改 `themes.ts` 后重新生成。
  - 新增任何语义色**必须同时补 13 个主题块**，只补 light/dark 会让其余 11 套静默出错。
  - `contrast-light` / `contrast-dark` 是对比度兜底主题，任何新颜色都要在这两套下单独目视。

#### D-02　字号阶梯 + `--font-scale` 缩放

- **桌面版现状**：14 档 `--text-3xs`(10.5) → `--text-2xl`(28)，**每一档都写成 `calc(Npx * var(--font-scale))`**。
- **为什么更好**：参赛版全部字号硬编码（`10/11/12/…/24/29/clamp()`），没有缩放能力。桌面版的 `--font-scale` 让「全局调字号」成为一个改一个变量的操作，且所有字号、行高（`--leading-row`）、控件高度（`--ds-field-height`）会**同步等比放大**，不会出现"字变大了但行高没变导致文字贴边"。
- **施工时注意什么**：
  - 新增字号**必须**写成 `calc(Npx * var(--font-scale))`，直接写 `16px` 会在大字号设置下成为唯一不缩放的怪值。
  - 移植参赛版任何组件时，其硬编码字号按 §2.2-B 的字号映射表落到最近的 token，**不要新建裸 px 字号**。
  - 本规格建议新增的 `--text-3xl` / `--text-4xl` 也必须带 `calc(... * var(--font-scale))`。

#### D-03　行高阶梯（12 档）

- **桌面版现状**：`--leading-none(1)` / `heading(1.15)` / `tighter(1.2)` / `tight(1.25)` / `compact(1.3)` / `compact-plus(1.35)` / `normal(1.4)` / `body(1.45)` / `relaxed(1.5)` / `chat(1.55)` / `prose(1.6)` / `row(calc(18px * var(--font-scale)))`，全局 `html` 默认用 `--leading-body`。
- **为什么更好**：参赛版没有任何行高 token，`1.4–1.8` 散落在各处（`.welcome-copy` 1.8、`preview-card p` 1.7、`modal-description` 1.7、`.agent-message p` 1.55…），同一页面上不同段落行高不一致，放大后更容易失控。桌面版是**语义化命名**——`prose` 用于长文、`chat` 用于对话、`compact` 用于标题，选哪个由内容类型决定而不是手感。
- **施工时注意什么**：
  - 移植时把参赛版的裸 `line-height: 1.7` 之类映射到最近 token（1.7 → `--leading-prose` 1.6），**不要**为了"看起来一样"引入 `line-height: 1.7`。
  - `--leading-row` 是唯一参与 `calc` 的行高，它同时驱动 `--ds-field-height`，改它会影响所有输入框高度——**单独改动前先搜一遍引用**。

#### D-04　圆角阶梯（12 档）

- **桌面版现状**：`--radius-3xs(4)` → `--radius-2xl(24)` 共 12 档 + `--radius-full(9999)` + `--radius-round(50%)`。
- **为什么更好**：参赛版只有 **1 个** `--radius: 18px`，其余全是硬编码 `5/8/9/10/11/12/13/14/15/16/22/28/999px`——同一个"卡片"在参赛版里出现了 4 种圆角（14/15/16/18）。桌面版是 12 档连续阶梯，视觉节奏统一。
- **施工时注意什么**：
  - 参赛版的 13px（`.material-icon`）、11px（`.form-grid input`）、9px（`.simple-dropdown-menu button`）这类"非阶梯值"要向最近档收敛（→12/12/8 或 10），**不要**为单个组件新增圆角 token。
  - 如果需要"更圆"的观感（参赛版弹层是 22px，桌面版 `--radius-xl` 是 20px），**统一上调 token 值**，不要给某个组件单独写 22px。

#### D-05　选中/复制契约

- **桌面版现状**：`html/body/#root` 设 `-webkit-user-select: none; user-select: none`（app shell 不可选中）；`input / textarea / select / [contenteditable] / .selectable / .msg-text / .prose / .tool-row-content / pre / code` 显式 opt-in 回 `text`；`button / [role=button] / .msg-actions` 又强制回 `none`（styles.css:66-86）。
- **为什么更好**：参赛版**完全没有这套契约**——桌面 App 里拖选窗口会选中界面文字，看起来像网页而不是应用。桌面版的三层规则（默认不可选 / 文档区可选 / 控件区不可选）是 Electron 应用的标准做法，参赛版作为 Capacitor 移动端不需要所以没有，**但桌面端没有就会立刻显得业余**。
- **施工时注意什么**：
  - 新增任何"像文档"的区域（消息体、代码块、工具输出、预览面板）**必须**把类名加进 opt-in 选择器列表，否则用户选不中文字。
  - 新增任何"像控件"的区域（按钮、操作条、徽章）**不要**让它继承 `text`——拖动时会选中控件文字。
  - 这条契约是**全局生效**的，只在 `styles.css` 维护，不要在组件里局部覆盖。

#### D-06　滚动条（6px 无轨，hover 才显形）

- **桌面版现状**：`::-webkit-scrollbar { width: 6px; height: 6px }`；track 透明；thumb 默认**完全透明**，只有 `:hover` / `:focus-within` / `[data-scrolling]` 三种状态下才以 `color-mix(var(--ds-text-primary) 16%)` 显形，hover thumb 本身再加深到 28%（styles.css:127-145）。
- **为什么更好**：参赛版用系统默认滚动条。桌面 App 里常驻的滚动条是一条**永久的视觉接缝**（尤其深色主题下白条非常刺眼），桌面版把它做成"静止时不存在、需要时淡入"，是桌面软件的通行做法。
- **施工时注意什么**：
  - **禁止**给任何滚动容器单独写 `::-webkit-scrollbar` 样式去覆盖它；要"不显示"就让它自然静止，不要 `display: none`（会丢掉可滚动性提示）。
  - 新增的横向滚动容器（表格、代码块）会自动继承 6px 规则，无需额外处理。
  - `[data-scrolling]` 这个属性是显形触发的第三通道，如果重构滚动逻辑**不要删掉它**。

#### D-07　滚动边缘渐隐（纯 CSS，零 JS）

- **桌面版现状**：`@property --scroll-fade-start/--scroll-fade-end` + `@keyframes` + `animation-timeline: scroll(self block)`，在 `@supports (animation-timeline: scroll())` 内对 `.sidebar-scroll / .session-list / .chat` 施加 `mask-image: linear-gradient(...)`；代码块走 `scroll(self inline)` 横向渐隐（styles.css:166-226）。
- **为什么更好**：参赛版没有这个能力——内容被裁切时是硬边。桌面版用**滚动驱动动画**让渐隐宽度随滚动位置插值：停在顶部时顶部无渐隐、离开后渐显。关键优势是**没有任何 JS 滚动监听、不触发重渲染**，渐变由合成器插值。
- **施工时注意什么**：
  - 新增长列表滚动容器时，**优先加进现有的 `.sidebar-scroll, .session-list, .chat` 选择器组**，而不是复制一份 keyframes。重复定义 `@keyframes scroll-fade-*` 会让后定义的覆盖先定义的。
  - 这个特性有 `@supports` 守卫，不支持的浏览器只是没有渐隐（退回到旧行为），**不要**为它加 polyfill 或 JS 兜底。
  - `mask-image` 会创建层叠上下文，往这些容器里加 `position: fixed` 子元素会失效——新增浮层请挂到 `body` 或容器外。

#### D-08　焦点环（`:focus-visible` 全局 accent 环）

- **桌面版现状**：`:focus-visible { outline: 1.5px solid color-mix(in oklab, var(--ds-accent) 80%, transparent); outline-offset: 2px }`（styles.css:102-105）。
- **为什么更好**：参赛版是 `outline: 2px solid #1c1c1e`（近黑），在它自己的浅色单主题里能成立；但桌面版有 7 套深色主题，黑环在黑底上**完全不可见**。用 `--ds-accent` 派生并把 80% 混合，保证 13 套主题下都有可辨的环，且不需要为深色主题单独写规则。
- **施工时注意什么**：
  - **禁止**写 `:focus { outline: none }` 去"消灭难看的框"——那是键盘可访问性的唯一可见信号。要去掉鼠标点击时的环，用 `:focus-visible` 而不是 `:focus`。
  - 本规格 §3.3 建议给 `.settings-input:focus` / `.sidebar-search-input:focus` 加的 3px 光晕是**额外**的 box-shadow，与全局 outline **并存**，不是替换。
  - 自定义控件如果隐藏了原生 input（`appearance: none` / `opacity: 0` / `clip`），**必须**在可见容器上补回 `:focus-visible` 样式，否则键盘用户完全丢失焦点位置。桌面版目前的正例是 `.settings-range-row input[type="range"]`（layout.css:3088-3092）——它把 `appearance` 归零后，滑块的焦点环由浏览器绘制在 input 本身，因此仍然可见；反例是参赛版的 `.task-node input[type=checkbox]`（`opacity: 0` + `pointer-events: none`），它靠 `.task-node.focused { box-shadow: inset 0 0 0 2px var(--ink) }` 单独补环，桌面版若移植必须照做。

---

#### 汇总对照表（可直接粘进计划文档）

| 编号 | 区域 | 桌面版现状（一句话） | 核心优势 | 施工红线 |
| --- | --- | --- | --- | --- |
| D-01 | 主题系统 | 13 套主题 × 每套 ~56 个 `--ds-*`，`color-mix()` 派生 | 参赛版单主题写死 11 token | 不写十六进制色值；新语义色必须补全 13 块 |
| D-02 | 字号阶梯 | 14 档，每档 `calc(Npx * var(--font-scale))` | 参赛版硬编码，无缩放 | 新字号必须带 `--font-scale` |
| D-03 | 行高阶梯 | 12 档语义命名，全局默认 `--leading-body` | 参赛版无 token，1.4–1.8 散落 | 裸 1.7 之类向最近 token 收敛 |
| D-04 | 圆角阶梯 | 12 档连续阶梯 + full + round | 参赛版 1 个 `--radius` + 13 处硬编码 | 非阶梯值（13/11/9px）向最近档收敛 |
| D-05 | 选中/复制契约 | 全局 none + 文档区 opt-in + 控件区强制 none | 参赛版无，桌面端缺它会显得业余 | 新增文档区必须加进 opt-in 列表 |
| D-06 | 滚动条 | 6px 无轨，静止透明，hover/聚焦/滚动才显形 | 参赛版用系统默认，永久视觉接缝 | 禁止组件内覆盖 `::-webkit-scrollbar` |
| D-07 | 滚动边缘渐隐 | 滚动驱动动画 + `mask-image`，零 JS | 参赛版裁切是硬边 | 加进现有选择器组，不复制 keyframes |
| D-08 | 焦点环 | `:focus-visible` accent 派生环，13 套主题通用 | 参赛版近黑环在深色主题不可见 | 禁止 `:focus { outline: none }` |

---

**这一节的结论：桌面版的 token 基础比参赛版强一个数量级。移植方向只能是「参赛版的手法 → 桌面版的 token」，不能反过来。**

---

## 6. 附录：WavesBackground（只记录，不移植）

> 用户已明确不要这个效果。本节仅作技术记录，**不含任何接入步骤**。

### 是什么

`WavesBackground.tsx`（170 行）+ `waves.frag.glsl`（7,600 B，GLSL 片元着色器）+ `wavesAnimationLoop.ts`（76 行）+ `wavesConfig.ts`（40 行）+ `waves-background.css`（18,906 B）。一个**全屏 WebGL 流体波浪背景**。

技术构成：

- WebGL1 上下文（`alpha: false, antialias: false, depth: false, powerPreference: "low-power"`）
- 单个全屏三角形（`[-1,-1, 3,-1, -1,3]`），无索引缓冲
- 片元着色器用 **7 组 vec4 uniform** 驱动：`u_scene`（宽高/时间×-0.67/4）、`u_shape`（1.32/0.49/0.84/0.01）、`u_surface`（1.73/1.08/0.07/2）、`u_finish`（2.27/0/0.04/0.35）、`u_transform`（4984/3.37/0.4/1）、`u_space`（-0.13/0.05/pointerX/pointerY）、`u_cursor`（0/3/0.54/0.56）
- 4 色调色板 `wavesPalette`：`rgb(0.102,0.078,0.137)`（深紫黑）、`rgb(0.718,0.365,0.412)`（玫瑰）、`rgb(0.918,0.804,0.761)`（浅米）、`rgb(1,0.961,0.922)`（奶白）
- 性能钳制：`capDevicePixelRatio(dpr, coarse) = min(dpr, coarse ? 1.25 : 2)`；粗指针设备限 30fps（`1000/30`）
- 生命周期：`createVisibilityAwareLoop`（页面隐藏暂停）+ `createScrollPauseController`（滚动时暂停）
- `shouldAnimateWaves(reducedMotion) = !reducedMotion`——**尊重 `prefers-reduced-motion`**
- 有 5 个专属测试文件（`wavesAnimationLoop` / `wavesConfig` / `wavesContrast` / `wavesShader` / `wavesTheme`）

### 为什么不要

1. **性能预算**。桌面端是本地 agent 工作台，`Message.tsx` 的 markdown 流式渲染、`ToolCall.tsx` 的实时输出已经占用主线程。一个每帧跑片元着色器的全屏 canvas 会抢 GPU/合成线程，直接体现为**流式输出掉帧**。
2. **对比度不可控**。波浪背景是动态 4 色渐变，`wavesContrast.test.mjs` 的存在本身就说明这是个持续维护负担——文字颜色要随背景变化重算。桌面版有 13 套主题 × 2 个 scheme，叠加动态背景后对比度组合爆炸。
3. **与产品气质相反**。桌面版的既有气质是「安静、无装饰」（`styles.css` 文件头：*The renderer is an app shell, not a document*；`layout.css:15-18`：*The sidebar is a flat list of text rows with no cards or borders*）。全屏流体背景会把所有内容推到「营销页」语境。
4. **与 `--ds-*` 体系不兼容**。波浪色板是硬编码 4 色，无法进入 `color-mix()` 派生链。参赛版自己的 `wavesTheme.test.mjs` 就是给它做主题适配的补丁，说明这个不兼容是真实存在的。
5. **无降级路径**。WebGL 上下文创建失败时（远程桌面、虚拟机、软件渲染）整个背景消失，只剩文字浮在空页面上。

### 保留价值

如果将来需要一个「启动屏氛围」，`capDevicePixelRatio` + `shouldAnimateWaves` + `createVisibilityAwareLoop` 这三个工具函数的思路（**DPR 钳制、respect reduced-motion、可见性暂停**）是任何 canvas 动效都应该遵守的，可以脱离波浪独立复用。

---

## 7. 组件库选型

### 7.1 调研过程与限制（必须记录）

按任务要求使用 aipromptreel MCP 搜索：

- `mcp__aipromptreel__search_components`：**可用**，共执行 16 次查询（chat input / message bubble / settings panel / tabs / badge / list / popover / toast / switch / dropdown / command palette / file tree / avatar / accordion / progress / empty state / file attachment upload）。目录总量约 291 个 badge 类、440 个 list 类、218 个 progress 类，覆盖面足够。
- `mcp__aipromptreel__get_component_code`：**不可用**。每次调用返回：

  `{"code":-32001,"message":"ip_not_allowed","httpStatus":401}`

  已排除配额原因——`get_quota` 显示 `account: 300/300 remaining, key: 300/300, admin: 300/300`，额度充足。这是**当前出口 IP 未被该服务授权**，属于网络/账号配置层。另外连续查询会触发限流 `code:-32029, retryAfter:60`。

**因此本节结论基于「标题 + teaser 描述 + 作者信誉 + 对 shadcn 系组件实现方式的既有认知」推断，未做源码逐行核验。** 每条都标注了置信度，并把「必须先拿到代码再决定」的部分单独列出（7.5）。

### 7.2 全局判断：没有一个组件应该直接装

先用排除法缩小范围：

1. **目标工程没有任何 UI 依赖库**。`package.json` 的 dependencies 只有 `pi-agent-core / pi-ai / mentions-react / react / react-dom / react-markdown`。没有 tailwind、没有 radix、没有 class-variance-authority。
2. **21st.dev 目录里 80% 的组件是 shadcn + Tailwind 的产物**。teaser 里大量出现 *"The codebase should support: shadcn project structure / Tailwind CSS / TypeScript"*——这是给 AI 集成用的提示语，说明它们**硬依赖 Tailwind 类名**。
3. **目标工程的样式体系是手写 CSS + CSS 变量**（`layout.css` 4,912 行、`themes.css` 854 行、`styles.css` 227 行），且严格执行「组件 CSS 只消费 token、不定义颜色」的纪律（`styles.css:5-7`：*this file only consumes them, so nothing here can drift from the palette*）。

**结论：任何引入 Tailwind 的方案都会和这条纪律直接冲突。** 引入 tailwind 意味着 13 套主题的 token 要重新映射到 Tailwind 配置，且 `color-mix()` 派生链无法在 Tailwind 类名里表达。

**唯一可行的路径：读组件源码 → 提取交互逻辑与 DOM 结构 → 用 `--ds-*` token 手写 CSS 重写。**

### 7.3 候选清单与工作量评估

工作量口径：**S** = <1h（纯 CSS 补丁）、**M** = 1–4h（需新组件文件 + CSS）、**L** = 4h+（需依赖或复杂状态机）。

#### A. 对话输入（Composer）— 桌面版已有，无需组件

| 候选 | 作者 | 判断 |
| --- | --- | --- |
| `21st-6580` Claude-style Chat Input | — | teaser：*"auto-resizing text input, file attachment previews, quick action chips, smooth animations, dark mode support"*。**UniX `.composer-field` 已经具备前两项**（contenteditable 自适应 + `max-height: 40vh` 滚动 + `.composer-drop` 拖放层）。差距只有「附件预览」和「quick action chips」。**不建议装，建议只借附件预览的 DOM 结构（M，1.5h）** |
| `21st-5537` Advanced Ai Chat Input | ravikatiyar162 | 描述明确含 *"file attachments, custom action icons, animated send button, auto resizes"*。**置信度中**。但 animated send button 与 UniX `.composer-send` 的「实心 accent / 禁用变平」相反，后者更克制。**不装** |
| `21st-986` AI Input With File | — | 目录里**唯一**带文件上传的输入（同类搜索只有 2 条结果）。若要做附件功能，这是唯一可参考对象。**需先拿代码** |

**结论**：Composer 不换。若 cc-haha 侧有附件需求，只借 `21st-986` 的交互顺序（选择 → 预览条 → 移除），**M / 2h**。

#### B. 消息气泡（Message Bubble）— 桌面版刻意不要气泡

| 候选 | 作者 | 判断 |
| --- | --- | --- |
| `21st-19514` Message Bubble | framecn | 无 teaser，**信息不足** |
| `21st-9755` AI Message | preetsuthar17 | *"renders AI responses as markdown with syntax-highlighted code blocks, streaming text, copy, and regenerate/edit actions"*。**功能完全被 UniX 覆盖且更全**：`MarkdownBody.tsx` + `markdownBlocks.ts` + `.md-code`（带语言标签和复制按钮）+ `.msg-actions`。**不装** |
| `21st-939` Chat Bubble | user_jakobhoeg | 需要 `ChatMessageList` 包裹，典型 IM 气泡。**不装**：`layout.css:404-413` 的注释已经明确拒绝气泡化——user turn 只是 `--ds-bg-tertiary` 的柔和填充块，assistant 是纯文本。这是对齐 PI-Desktop 的核心决策，**不要退回到气泡** |
| `21st-7959` User Message | 21st.dev | *"Right-aligned user chat bubble"* — 右对齐气泡同样与现状冲突 |

**结论**：**消息气泡整类不采用。** 这是设计选择而非能力缺失。

#### C. 设置面板（Settings）— 桌面版更复杂，无可借

| 候选 | 作者 | 判断 |
| --- | --- | --- |
| `21st-5229` NestedTabs | ruixen.ui | 多级 tabs。**桌面版不需要**：`.settings-section-tabs` 是**扁平 4 项**，`layout.css:1923-1929` 的注释已论证「Four sections is few enough that a strip costs one row」。加层级会让 tab 条需要两行，与 50px 行高冲突 |
| `21st-4537` Icon Accordion | nextjsshop | 折叠分组。桌面版用 `.settings-group` + `.settings-row`，已经是「标题 + 行」结构，可折叠会隐藏本该扫视的控制项 |
| `21st-232` Transition Panel | user_motion_primitives | *"switch between different pieces of content with enter and exit animations"*。**有一个真实用途**：设置面板各 section 切换可以加 `sheet-in` 式的淡入。**但纯 CSS 12 行即可，不需要组件。S** |

**结论**：设置面板**不选组件**。唯一可做的是给 section 切换加 160ms 淡入（`.view-fade` 已经有这个 keyframe，直接复用 `layout.css:1418-1422`）。**S，<30min**。

#### D. 列表（List / File Tree）— 桌面版已达标

| 候选 | 作者 | 判断 |
| --- | --- | --- |
| `21st-742` List | user_haydenbleasel | *"list of tasks grouped by status and ranked by priority"*。桌面版 `.tree` / `.session-row` / `.mdl-card` 三种列表已覆盖。**不装** |
| `21st-16054` Switch List Card | sean0205 | 带开关的列表卡。参赛版 `.notice-row` 就是这形态，桌面版 `.settings-chat-option` + `.config-switch` 也是。**已覆盖** |
| `21st-177` File Tree | user_magicui | magicui 的树。桌面版 `.tree` + `.tree-row` + `.tree-glyph` 已实现（26px 行高 + 12px 缩进 + `--radius-3xs`）。**不装**。若要加展开动画，**M，1.5h** |
| `21st-4828` FileTree | ruixen.ui | *"lightweight and intuitive file explorer"*，同样被覆盖 |
| `21st-12780` Animated File Tree | arunachalam | 纯动效增强，无新能力 |

**结论**：**不装**。若要提升 `.agent-group-body` 的展开体验，只加 `grid-template-rows: 0fr → 1fr` 过渡（`.agent-chevron.is-open` 已有 90° 旋转，补内容区动画即可）。**S，40min**。

#### E. 弹窗（Dialog / Modal）— 缺入场动画 + 缺 drawer 兜底

| 候选 | 作者 | 判断 |
| --- | --- | --- |
| `21st-2283` Dialog Modal | larsen66 | *"deactivating two-step modal dialog"*，业务模板 |
| `21st-4145` Modal Dialog | larsen66 | 同上 |
| `21st-7491` Dialog Modal Drawer | rbzdev | *"can be used as Modal, Dialog or Drawer, support Variants"*。**桌面版有 drawer 需求吗？** 有——`.workpanel` 在 `max-width: 1180px` 时 `display: none` 直接消失（`layout.css:34-38`），没有 drawer 兜底。**这是真实的产品缺口，值得补（M，3h）** |

**结论**：弹窗类**不装组件**，但补两件事：

1. 入场动画（抄 `sheet-in`）：**S，20min**
2. `.workpanel` 窄屏 drawer 兜底：**M，3h**（需新状态 + 触发 + 与 `.shell.panel-open` 网格联动）

#### F. 标签页（Tabs）— 桌面版有 3 套，不要再加

| 候选 | 作者 | 判断 |
| --- | --- | --- |
| `21st-1177` Tabs | originui | *"Enhanced shadcn/ui tabs"*，originui 系质量高。但桌面版已有 `.settings-section-tab`（短下划线）+ `.workpanel-tab`（右分隔线）+ `.sidebar-cell`（顶部 2px accent + 右分隔线）**三套 tab 语汇**，再加第四套会让 tab 语义彻底混乱 |
| `21st-8654` Tabs | extend | 同上 |

**结论**：**不装**。桌面版的 `.sidebar-cell` 顶部 accent 条 + `.workpanel-tab` 的「active 用 `--ds-bg-primary` 反色」已经比大多数组件库更讲究（`layout.css:1697-1706`、`2255-2259` 的注释都在解释为什么）。

#### G. Badge — 桌面版有 5 种，缺的是「语义变体」

| 候选 | 作者 | 判断 |
| --- | --- | --- |
| `21st-7635` Badge | coss.com | *"8 semantic variants (default, secondary, outline, destructive, error, info, success, warning), 3 sizes, icon support, render prop"*。**这是本文档里最有价值的一个候选**：桌面版目前有 `.settings-badge(.is-on)` / `.mdl-badge(.is-warn)` / `.chan-item-warn` / `.ctx-badge` / `.notification-count` **5 套各写各的**，没有统一 variant 体系。而 `--ds-success / warning / error / info / purple` 五个语义色**已经存在**，只差一层类名映射 |
| `21st-7928` Badge | reapollo | *"solid and dot variants, Tailwind color palette, 3 sizes"*。dot 变体桌面版也有（`.mdl-dot` / `.dot` / `.status-dot` / `.composer-chip-dot`，同样 4 套） |
| `21st-3077` Badge | sean0205 | 通用描述 |
| `21st-1956` / `21st-872` (supabase) / `21st-1458` | — | 纯 Tailwind 类名包装，价值低 |

**结论：这是唯一建议「照着做一个」的组件。** 因为没有代码，我按 coss.com 的 8-variant 描述 + 桌面版已有 token 写出可直接落地的实现：

```css
/* ============================================================ badge ======
 * 统一 5 处散落的徽章。只消费 --ds-* token，自动跟随 13 套主题。
 * 尺寸：默认 18px 高（行内），.badge-lg 22px，.badge-sm 16px。
 * ========================================================================== */

.badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: none;
  height: 18px;
  padding: 0 7px;
  border: 1px solid transparent;
  border-radius: var(--radius-full);
  font-size: var(--text-3xs);
  line-height: var(--leading-none);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.badge-sm { height: 16px; padding: 0 5px; font-size: var(--text-3xs); }
.badge-lg { height: 22px; padding: 0 9px; font-size: var(--text-2xs); }

/* 中性：计数、类型。用 tertiary，与背景有明显但克制的区分。 */
.badge-default { background: var(--ds-bg-tertiary); color: var(--ds-text-muted); }

/* 描边：不该抢注意力的状态词。 */
.badge-outline { border-color: var(--ds-border-default); color: var(--ds-text-muted); }

/* 语义色：全部走 color-mix 派生，保证在任意主题下对比度成立。 */
.badge-success { background: color-mix(in oklab, var(--ds-success) 16%, transparent); color: var(--ds-success); }
.badge-warning { background: color-mix(in oklab, var(--ds-warning) 16%, transparent); color: var(--ds-warning); }
.badge-error   { background: color-mix(in oklab, var(--ds-error)   16%, transparent); color: var(--ds-error); }
.badge-info    { background: color-mix(in oklab, var(--ds-info)    16%, transparent); color: var(--ds-info); }

/* 强调：默认 channel / 当前选中项。只有一处允许 accent 实心。 */
.badge-accent  { background: var(--ds-accent); color: var(--ds-bg-primary); }

/* dot 变体：状态指示，不带文字。 */
.badge-dot {
  width: 6px; height: 6px; padding: 0;
  border-radius: var(--radius-full);
  background: currentColor;
}
```

迁移映射（把现有 5 套换成新类名，CSS 行数净减少约 40 行）：

| 现类名 | 换成 |
| --- | --- |
| `.settings-badge` | `.badge .badge-default` |
| `.settings-badge.is-on` | `.badge .badge-success` |
| `.mdl-badge` | `.badge .badge-default .badge-sm` |
| `.mdl-badge.is-warn` | `.badge .badge-warning .badge-sm` |
| `.chan-item-warn` | `.badge .badge-warning .badge-sm` |
| `.ctx-badge` | `.badge .badge-outline .badge-sm` |
| `.notification-count`（参赛版） | `.badge .badge-accent .badge-sm` |

**工作量：M，2h（含 7 处 JSX 类名替换 + 视觉回归）。** 置信度：**高**（纯 token 派生，无外部依赖）。

#### H. 其余候选一览

| 功能 | 最佳候选 | 判断 | 工作量 |
| --- | --- | --- | --- |
| Toast | `21st-3190` (shugar) | 桌面版 `Toast.tsx` + `.toasts` / `.toast` 已有完整实现（4 种 variant、入场/离场动画、`pointer-events` 穿透控制）。**不装** | — |
| Switch | `21st-159` (shadcn) | 桌面版 `.config-switch` 34×20 已达标且有 reduced-motion | — |
| Progress | `21st-150` (shadcn) | 桌面版 `.ctx-meter` + `.ctx-cat-track` 已覆盖；工具行的 indeterminate 用 `.tool-pulse::after` 扫描条，比进度条更合适 | — |
| Accordion | `21st-1189` (originui) | 桌面版靠 `.turn-process` / `.tool` 的 head+body 手写，无需组件 | — |
| Popover | `21st-1174` (originui) | 桌面版 `.chan-menu` / `.ctx-panel` 已实现定位+上翻逻辑，但**缺碰撞检测**（窗口边缘溢出）。可借 radix 的 `avoidCollisions` 思路手写 | M / 3h |
| Command Palette | `21st-3990` Omni Command Palette | 桌面版 `.cmd` + `.cmd-item` + `.cmd-hl` 已完整（含高亮、分组、footer 快捷键提示） | — |
| Empty State | `21st-256` | 桌面版 `.empty` + `.empty-mark` + `.empty-title` + `.starter` 已是精心设计版 | — |
| Avatar | `21st-1176` (originui) | 桌面版无头像需求（纯本地 agent） | — |
| Dropdown | `21st-1173` (originui) | `.chan-menu` / `.mdl-presets` 已覆盖 | — |

### 7.4 优先级实施清单（P0–P3）

每一项给出 **做什么 / 改哪些文件 / 工时 / 验收标准** 四要素，可直接作为下游任务输入。

**总工时**：P0 ≈ 1h、P1 ≈ 3.5h、P2 ≈ 6.3h、P3 ≈ 7.5h，合计 **≈ 18.3h**。

#### P0-1　加载 Noto Sans SC Variable（前置阻塞项）

- **做什么**：引入变量字体文件，使 `--font-sans` 首位能命中真实可变字重的字体族。**不做的后果**：所有非整数字重（620/640/720）静默失效，P0-3 全部空写。
- **改哪些文件**：
  - `package.json` — 新增依赖 `@fontsource-variable/noto-sans-sc`
  - `src/renderer/src/main.tsx` — 顶部新增 `import "@fontsource-variable/noto-sans-sc/wght.css"`，**必须在 `styles.css` 之前**
  - `src/core/themes.ts` — `FONT_STACK.sans` 首位由 `"Noto Sans SC"` 改为 `"Noto Sans SC Variable"`
  - `src/renderer/src/themes.css` — `--font-sans` 首位同步（该文件由 `scripts/gen-themes.mjs` 生成，改 `themes.ts` 后重新生成，勿手改）
- **工时**：S / 20min
- **验收标准**：
  1. `npm test` 全绿（现有 787 项）
  2. DevTools 里 `document.fonts.check('620 14px "Noto Sans SC Variable"')` 返回 `true`
  3. 任意中文文本的计算样式 `fontFamily` 首位为 `"Noto Sans SC Variable"`，DOM 字体面板显示实际命中的是该族而非 `Microsoft YaHei UI`
  4. `npm run build` 后 `out/renderer/assets/` 下存在 `.woff2` 分片文件

#### P0-2　补 `--font-brand` / `--font-meta` 两个角色槽

- **做什么**：参赛版有 6 个字体角色，桌面版只有 2 个。补两个语义槽，让「品牌字」与「微标签」有专门的字体出口，而不是复用 `--font-mono`。
- **改哪些文件**：
  - `src/core/themes.ts` — `FONT_STACK` 新增 `brand` 与 `meta` 两个数组（内容见 §1.2）
  - `src/renderer/src/themes.css` — `:root` 新增 `--font-brand` / `--font-meta` 两行（重新生成）
- **工时**：S / 30min
- **验收标准**：
  1. `npm test` 全绿
  2. 两变量在 `:root` 可解析：`getComputedStyle(document.documentElement).getPropertyValue('--font-brand')` 非空
  3. 全仓 grep `--font-brand` / `--font-meta` 无未定义引用

#### P0-3　补三档非整数字重 token

- **做什么**：参赛版的文字质感来自 620/640/720 三档非整数字重。桌面版五档（400/500/520/560/600）缺这三档。
- **改哪些文件**：
  - `src/core/themes.ts` — 字重常量区新增 `title: 620` / `heading: 640` / `brand: 720`
  - `src/renderer/src/themes.css` — `:root` 新增 `--font-weight-title` / `--font-weight-heading` / `--font-weight-brand`
- **工时**：S / 10min
- **验收标准**：
  1. `npm test` 全绿
  2. **前置依赖 P0-1 已完成**——否则这三档会被浏览器舍入，token 存在但无效
  3. 在 DevTools 里对任一元素应用 `font-weight: var(--font-weight-title)`，Computed 面板显示 `620`（不是 `700`）

#### P1-1　`.badge` 统一体系（替换 5 处散落徽章）

- **做什么**：把 `.settings-badge` / `.mdl-badge` / `.chan-item-warn` / `.ctx-badge` / `.notification-count` 五套各写各的徽章收敛成 7 variant × 3 size + dot 的统一体系。CSS 净减少约 40 行。
- **改哪些文件**：
  - `src/renderer/src/layout.css` — 末尾新增 `.badge` 区块（完整 CSS 见 §7.3-G），删除上列 5 组旧规则
  - JSX 类名替换 7 处：`SettingsUi.tsx`、`ModelsConfig.tsx`、`ChannelPicker.tsx`、`ContextMeter.tsx`（映射表见 §7.3-G）
- **工时**：M / 2h
- **验收标准**：
  1. `npm test` 全绿（特别是 `models-page-wiring.test.ts`、`settings-convergence.test.ts`）
  2. grep 上述 5 个旧类名，`layout.css` 与 `*.tsx` 中均为 0 命中
  3. **13 套主题逐套目视**：`.badge-success` / `-warning` / `-error` 在 light / dark / contrast-light / contrast-dark 四套下文字与背景仍有可辨差异（`color-mix` 派生自动成立，重点验 `contrast-*` 两套）
  4. 三个尺寸高度实测为 16 / 18 / 22px

#### P1-2　按钮按压反馈

- **做什么**：参赛版所有按钮都有 `:active { transform: scale(0.98) }`，桌面版完全没有按压反馈。补上并在 reduced-motion 下关闭。
- **改哪些文件**：`src/renderer/src/layout.css` — 末尾新区块（CSS 见 §3.2），改 `.config-button` / `.settings-button` / `.mdl-action` 三组
- **工时**：S / 30min
- **验收标准**：
  1. `npm test` 全绿
  2. 鼠标按住任一按钮，元素缩放到 0.98（DevTools Computed `transform` 可读）
  3. 系统开启「减少动态效果」后，按住无缩放
  4. 按钮尺寸/布局在按下前后不变（`transform` 不参与布局，不应引起重排）

#### P1-3　输入框 focus 光晕

- **做什么**：参赛版的 focus 是「边框变深 + 3px 同色低透明光晕」，桌面版只有边框变色。
- **改哪些文件**：`src/renderer/src/layout.css` — 改 `.settings-input:focus` 与 `.sidebar-search-input:focus` 两处；**不动 `.composer-field:focus-within`**（大输入区，accent 环会太响）
- **工时**：S / 20min
- **验收标准**：
  1. `npm test` 全绿
  2. Tab 键聚焦设置面板的输入框，出现 3px accent 光晕
  3. `.composer-field` 聚焦时**外观与改动前一致**（回归项）
  4. `:focus-visible` 的全局 outline 规则未被覆盖冲突

#### P1-4　卡片 hover 上浮 + 阴影 token

- **做什么**：参赛版卡片 hover 上浮 1–2px 并加深阴影；桌面版 `.mdl-card` hover 只改 border 颜色。
- **改哪些文件**：
  - `src/renderer/src/themes.css` — `:root` 新增 `--ds-shadow-card-hover: 0 10px 28px rgba(0,0,0,0.08)`
  - `src/renderer/src/themes.css` — **深色系 4 套（dark / pine / slate / dusk / ember / zenburn / contrast-dark）里该变量置为 `none`**（黑底黑影不可见，只靠 border 区分）
  - `src/renderer/src/layout.css` — `.mdl-card:hover` 增加 `transform: translateY(-1px)` 与 `box-shadow: var(--ds-shadow-card-hover)`
- **工时**：S / 40min
- **验收标准**：
  1. `npm test` 全绿
  2. light 主题下 hover `.mdl-card` 有可见上浮 + 柔和阴影
  3. dark 主题下 hover 只有 border 变化、无阴影（验 token 在深色系被覆盖为 `none`）
  4. 上浮不引起相邻卡片抖动（`transform` 不占布局，需目视确认）

#### P2-1　`NotificationList` 移植（唯一建议实现的特殊组件）

- **做什么**：桌面版缺「持久化 + 可回看 + 可清除 + 可折叠详情」的消息中心（`Toast` 只能瞬时）。照参赛版 `notification-list.tsx` 的 props 形状（`items / enabled / onToggle / onClear`）新建组件，**视觉全部重写**。
- **改哪些文件**：
  - `src/renderer/src/Notifications.tsx` — 新建
  - `src/renderer/src/layout.css` — 新增 `.notification-*` 区块
  - 挂载点：待定（取决于 cc-haha 移植后的信息架构，由 t3 计划确定）
- **工时**：M / 3h
- **验收标准**：
  1. `npm test` 全绿 + 新增该组件的单测（三种空态：关闭 / 无数据 / 有数据全读）
  2. **四处必改点全部落实**（见 §4.4 表格）：dot 颜色走 `--ds-warning` / `--ds-info` 而非硬编码；已读态只降 `color` 不降 `opacity`；操作按钮 28px（`--ds-control-size`）；开关用现有 `.config-switch`（34×20）
  3. 展开/收起的 detail 列表可用键盘操作，`aria-expanded` 正确
  4. 13 套主题下 dot 与文字均可辨

#### P2-2　弹层入场动画

- **做什么**：参赛版 `.modal-sheet` 有 `sheet-in` 入场（`translateY(18px) → 0` + opacity）。桌面版设置对话框无动画。
- **改哪些文件**：`src/renderer/src/layout.css` — 新增 `@keyframes sheet-in`，挂到 `.settings-dialog-surface` 与 `.mdl-dialog`
- **工时**：S / 20min
- **验收标准**：
  1. `npm test` 全绿
  2. 打开设置对话框有 240ms 上移淡入
  3. reduced-motion 下无动画、直接出现
  4. 动画期间不出现滚动条闪动（`overflow: hidden` 保持）

#### P2-3　`.workpanel` 窄屏 drawer 兜底

- **做什么**：`layout.css:34-38` 里 `.workpanel` 在 `max-width: 1180px` 时 `display: none` 直接消失，功能不可达。补 drawer 形态。
- **改哪些文件**：
  - `src/renderer/src/layout.css` — 新增窄屏 drawer 样式（`position: fixed` + 滑入）
  - `src/renderer/src/App.tsx` — 新增 drawer 开关状态，与 `.shell.panel-open` 网格联动
  - 触发按钮位置由 UI 决定（建议放 topbar 右侧）
- **工时**：M / 3h
- **验收标准**：
  1. `npm test` 全绿 + 新增 drawer 开合状态测试
  2. 窗口宽度 < 1180px 时 workpanel 通过抽屉可达，内容完整
  3. 宽度 > 1180px 时恢复三栏内联，行为与改动前一致（回归项）
  4. Esc 可关闭抽屉，焦点不逃逸到背后的 transcript

#### P3-1　`.agent-group-body` 展开过渡

- **做什么**：`.agent-chevron.is-open` 已有 90° 旋转，但内容区无展开动画。
- **改哪些文件**：`src/renderer/src/layout.css` — `.agent-group-body` 加 `grid-template-rows: 0fr → 1fr` 过渡（`display: grid` + 内层 `overflow: hidden`）
- **工时**：S / 40min
- **验收标准**：
  1. `npm test` 全绿
  2. 展开/收起有 150ms 高度过渡，无跳变
  3. reduced-motion 下瞬时切换
  4. 收起态内容完全不可聚焦（`overflow: hidden` 不阻止 Tab）

#### P3-2　Popover 碰撞检测

- **做什么**：`.chan-menu` / `.ctx-panel` 已实现上翻定位，但无碰撞检测，窗口边缘会溢出。手写两段式：先试下方，溢出翻转上方；侧边用 `clamp()` 收口。**不引入 `@floating-ui/dom`**（与无 UI 依赖库纪律一致）。
- **改哪些文件**：`src/renderer/src/ChannelPicker.tsx`、`src/renderer/src/ContextMeter.tsx` — 新增测量与翻转逻辑（`useLayoutEffect` + `getBoundingClientRect`）；`layout.css` 补翻转态类名
- **工时**：M / 3h
- **验收标准**：
  1. `npm test` 全绿 + 新增翻转判定单测（给定 rect，断言输出方向）
  2. 把 trigger 拖到窗口最底部，菜单向上开且不溢出
  3. 拖到窗口最左侧，菜单被 `clamp()` 收进视口
  4. 窗口 resize 时重新计算

#### P3-3　附件上传输入

- **做什么**：若 cc-haha 侧有附件需求，在 composer 补文件选择 → 预览条 → 移除的链路。**不参照外部组件**（§7.5 已放弃 `21st-986`），按本工程既有 DOM 习惯设计。
- **改哪些文件**：`src/renderer/src/Composer.tsx` — 新增附件状态与预览条；`layout.css` 补 `.composer-attachments` 样式
- **工时**：M / 3h（原估 2h，无参考组件补偿 +1h）
- **验收标准**：
  1. `npm test` 全绿 + 新增附件增删状态测试
  2. 选择文件后出现预览条，可单个移除，全部移除后预览条消失
  3. 发送后附件随消息提交并清空预览条
  4. 预览条不撑破 `.composer-field` 的 `max-width`，长文件名截断

#### 不做 / 不移植（明确排除）

| 项目 | 结论 | 依据 |
| --- | --- | --- |
| 消息气泡组件（`21st-19514` / `21st-9755` / `21st-939` / `21st-7959`） | 整类不采用 | 桌面版刻意拒绝气泡化，`layout.css:404-413` 已论证（user turn 柔和填充块 / assistant 纯文本） |
| Tabs 组件（`21st-1177` / `21st-8654`） | 不装 | 已有 3 套 tab 语汇（`.settings-section-tab` / `.workpanel-tab` / `.sidebar-cell`），第 4 套会让语义混乱 |
| 设置面板组件（`21st-5229` / `21st-4537`） | 不装 | 桌面版是扁平 4 项 tab + 「标题 + 行」，更复杂也更合适 |
| File Tree 组件（`21st-177` / `21st-4828` / `21st-12780`） | 不装 | `.tree` + `.tree-row` + `.tree-glyph` 已达标 |
| Toast / Switch / Progress / Empty State / Command Palette / Avatar / Dropdown | 不装 | 桌面版现有实现更完整（见 §7.3-H） |
| `comic-text` | 不移植 | 硬编码色板 + 漫画语言与产品气质冲突，零业务价值（§4.1） |
| `text-scramble` 组件 | 只取「隐形真字占位」CSS 技巧 | 组件与真流式冲突；技巧给流式光标用（§4.2） |
| `Variable_Font_Hover` 组件 | 只取两条规则 | 依赖 motion 14.3.0，桌面版无；取「CJK skewX 降级」+「容器钉死最重宽度」（§4.3） |
| `WavesBackground` | 不移植 | 用户明确不要；性能/对比度/气质/兼容性/无降级五条理由（§6） |

### 7.5 遗留项（已关闭）

原列三项待定项，因 `get_component_code` 的 `ip_not_allowed` 始终无法取得源码。**经决策：因 IP 未授权 + 技术栈不兼容，已放弃，不再等待。**

| 编号 | 组件 | 原始待定问题 | 关闭结论 |
| --- | --- | --- | --- |
| `21st-986` | AI Input With File | 附件预览的 DOM 与删除交互，决定 P3 是 2h 还是 5h | **放弃参考**。P3 附件功能改为按本工程既有 DOM 习惯自行设计（参照 `.composer-field` 的 `flex-direction: column` + `.composer-controls` 结构），不参照外部组件。工时按 M / 3h 估（原 2h 上浮 1h 作为无参考的补偿）。 |
| `21st-7635` | coss.com Badge | variant 命名与尺寸档需与真源码对照 | **放弃对照**。§7.3-G 给出的 `.badge` 实现是自洽完整方案（7 variant × 3 size + dot），直接采用，无需下游返工对照。风险：命名与 21st 生态不同名，但本项目不引入其生态，无影响。 |
| `21st-1174` | originui Popover | 碰撞检测算法（flip/shift/size 组合顺序） | **放弃参考**。P3 Popover 碰撞检测改为手写两段式：先试下方定位，溢出则翻转到上方；两侧边界用 `clamp()` 收口。不引入 `@floating-ui/dom`（与「无 UI 依赖库」纪律一致）。 |

**为什么整体放弃而非绕过**：21st.dev 目录中 80% 组件硬依赖 shadcn + Tailwind（teaser 原文即 *"The codebase should support: shadcn project structure / Tailwind CSS"*），与本工程「手写 CSS 只消费 `--ds-*` token」的纪律根本冲突（见 7.2）。即便拿到源码，也只能从中提取交互顺序、再全部重写——而交互顺序可以从 teaser 描述与既有经验推出。**因此源码不可得实际不构成阻塞。**

---

## 8. 一页速查：给下游的实现清单

```
① 字体
   npm i @fontsource-variable/noto-sans-sc
   main.tsx: import "@fontsource-variable/noto-sans-sc/wght.css"  (置于 styles.css 之前)
   themes.ts: FONT_STACK 增加 brand / meta 两槽；--font-sans 首位改 "Noto Sans SC Variable"
   themes.css:  --font-brand / --font-meta / --font-weight-title(620) / heading(640) / brand(720)
   index.html:  CSP font-src 'self' data: file:
   规则：--font-mono / --font-brand / --font-meta 只用于拉丁与数字

② Token 增补（themes.css :root）
   --text-3xl: calc(32px * var(--font-scale));
   --text-4xl: calc(56px * var(--font-scale));
   --ds-shadow-card-hover: 0 10px 28px rgba(0,0,0,0.08);   /* 深色主题不加 */
   --motion-ease-back: cubic-bezier(0.2, 0.8, 0.2, 1);

③ 补丁（layout.css 末尾新区块）
   按钮 :active scale(0.98) + transition 补 transform，包 @media reduced-motion
   .settings-input:focus / .sidebar-search-input:focus → 3px accent 光晕
   .mdl-card:hover → translateY(-1px) + --ds-shadow-card-hover
   .settings-dialog-surface → animation: sheet-in 240ms var(--motion-ease-out)
   .view-fade 复用到设置 section 切换

④ 组件
   新增 .badge 体系（7 variant × 3 size + dot），迁移 .settings-badge / .mdl-badge /
   .chan-item-warn / .ctx-badge / .notification-count 五处
   新增 Notifications.tsx（照参赛版 NotificationList 的 props 形状，视觉全部重写）

⑤ 不碰
   消息气泡、Tabs、File Tree、Command Palette、Toast、Switch、Progress、Empty State
   comic-text、text-scramble、Variable_Font_Hover、WavesBackground
```

---

*本文档所有行号、token 名、文件路径、CSS 数值均来自 2026-10-22 对两份源码的实测读取。组件库选型一节的方法论限制见 7.1。*
