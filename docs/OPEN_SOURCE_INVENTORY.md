# 开源资源使用清单

对应赛题要求的《开源及第三方资源使用清单》。"自主实现边界"一列说明该资源在 UniX 中的作用范围与未覆盖部分。

## 一、运行时依赖

| 资源 | 版本 | 许可证 | 用途 | 自主实现边界 |
|---|---|---|---|---|
| [electron](https://github.com/electron/electron) | 44.9.1 | MIT | 桌面运行时与窗口管理 | 仅作宿主，未修改其源码 |
| [react](https://github.com/facebook/react) / react-dom | 19.3.1 | MIT | 界面渲染 | 全部界面组件自研（见 `src/renderer`） |
| [@earendil-works/pi-agent-core](https://github.com/earendil-works/pi) | 1.3.0 | MIT | agent 循环、工具调用协议、流式事件 | **仅复用循环与协议**；工具层、权限模型、路径边界全部自研 |
| [@earendil-works/pi-ai](https://github.com/earendil-works/pi) | 1.3.0 | MIT | 多厂商模型传输适配 | 仅作传输层；模型槽位、回退链、健康探测自研 |
| [react-markdown](https://github.com/remarkjs/react-markdown) | 10.1.0 | MIT | Markdown 渲染 | 直接使用，样式自定 |

## 二、开发依赖

| 资源 | 版本 | 许可证 |
|---|---|---|
| electron-vite | 6.0.0 | MIT |
| electron-builder | 26.15.3 | MIT |
| vite | 8.3.4 | MIT |
| typescript | 7.0.2 | Apache-2.0 |
| vitest | 5.0.5 | MIT |
| @vitejs/plugin-react | 6.1.2 | MIT |
| @types/node / @types/react / @types/react-dom | — | MIT |

完整锁定版本见 `package-lock.json`。

## 三、设计与参考（未复制代码）

| 来源 | 借鉴内容 | 边界 |
|---|---|---|
| [pi-web](https://github.com/agegr/pi-web) | 主题色板（13 套语义 CSS 变量）、信息架构、面板组织 | 仅提取设计语言与配色数值；全部组件与样式为独立实现，未复制其代码 |
| 21st.dev 命令面板组件 | Raycast 式交互规格（模糊搜索、方向键、Enter/Esc） | 仅参考交互模式；模糊匹配打分器自研（`core/commandSearch.ts`） |

## 四、资产

| 资源 | 来源 | 许可证 |
|---|---|---|
| 应用图标 `build/icon.png` / `build/icon.ico` | 团队自绘 | 随本项目 MIT |

## 五、自主实现的核心模块

以下模块不含上游代码，是本项目的主要工作量，也是开源赛道的可复用成果：

| 模块 | 行数量级 | 说明 |
|---|---|---|
| `core/paths.ts` | ~120 | 双层路径边界：字符串规范化 + `realpath` 深度解析，拦截目录符号链接与 junction 逃逸 |
| `core/capability.ts` + `core/agentTools.ts` | ~230 | 声明式工具白名单：未声明的工具不进模型上下文；`deny` 与注册集合强制一致 |
| `core/tools.ts` | ~330 | 8 个工具实现，每个首行做边界校验；grep 有 ReDoS 防护（单行上限 + 时间预算） |
| `core/ics.ts` | ~200 | RFC 5545 生成器：CRLF、75 字节折行、多字节字符不切断、日期/时间校验、跳过项回报 |
| `core/models.ts` + `core/health.ts` | ~200 | 模型槽位抽象与回退链；provider 健康探测（Ollama 未运行不虚报可用） |
| `core/prompt.ts` + `core/skillLoader.ts` | ~130 | 系统提示词组装；工具名与注册表一致性约束 |
| `core/session.ts` | ~230 | JSONL 会话存储：容错读取、并发追加、截断、header 节流 |
| `core/commandSearch.ts` | ~110 | 分级模糊匹配打分器，排序稳定 |
| `core/sessionGroups.ts` + `core/sessionFilter.ts` | ~90 | 会话分组与三字段搜索 |
| `core/themes.ts` | ~180 | 13 套主题的语义令牌目录 |

## 六、合规声明

- 所有第三方依赖通过 `package-lock.json` 锁定精确版本。
- 未使用任何无许可证（all rights reserved）的代码。
- 仓库内不含任何 API Key、账号凭据、SSH 密钥或他人数据。
- 上游 MIT 许可证全文保留在 `NOTICE.md` 与本文件中。
- 模型调用产生的数据仅在用户配置的端点与用户机器之间传输；应用无账号、无云端同步。
