# 第三方资源清单

本清单对应赛题要求的《开源及第三方资源使用清单》。"自主实现"一列说明该资源在 UniX 中的作用边界。

## 运行时依赖

| 资源 | 版本 | 许可证 | 用途 | 自主实现边界 |
|---|---|---|---|---|
| electron | 44.9.1 | MIT | 桌面运行时 | 仅作为宿主，无修改 |
| react / react-dom | 19.3.1 | MIT | 界面渲染 | 界面组件全部自研 |
| @earendil-works/pi-agent-core | 1.3.0 | MIT | agent loop、工具调用协议、流式事件 | 工具层全部自研（见 `src/core/tools.ts`），仅复用循环与协议 |
| @earendil-works/pi-ai | 1.3.0 | MIT | 多厂商模型适配 | 仅作为传输层，模型槽位与回退逻辑自研 |
| react-markdown | 10.1.0 | MIT | Markdown 渲染 | 直接使用 |

## 开发依赖

| 资源 | 版本 | 许可证 |
|---|---|---|
| electron-vite | 6.0.0 | MIT |
| electron-builder | 26.15.3 | MIT |
| vite | 8.3.4 | MIT |
| typescript | 7.0.2 | Apache-2.0 |
| vitest | 5.0.5 | MIT |
| @vitejs/plugin-react | 最新 | MIT |

## 资产

| 资源 | 来源 | 许可证 |
|---|---|---|
| 应用图标 `build/icon.png` | 团队自绘 | 随本项目 MIT |

## 上游致谢

UniX 的 agent 内核基于 [pi](https://github.com/earendil-works/pi)（MIT）。界面信息架构参考 [pi-web](https://github.com/agegr/pi-web)（MIT）的组织方式，代码为独立实现。

论文与演示 skills 的工作流原则参考以下 MIT 项目；UniX 仅以自有中文规则重述，不包含其仓库代码：

- [cLin-c/paper-skill](https://github.com/cLin-c/paper-skill)
- [Marazii/research-co-pilot](https://github.com/Marazii/research-co-pilot)
- [BESSER-PEARL/research-agent-skills](https://github.com/BESSER-PEARL/research-agent-skills)
- [SlideSpeak/slide-design-skill](https://github.com/SlideSpeak/slide-design-skill)
- [vedraut/slidesage](https://github.com/vedraut/slidesage)
- [myunwang/ppt-report-skills](https://github.com/myunwang/ppt-report-skills)
- [hugohe3/ppt-master](https://github.com/hugohe3/ppt-master)

新增的原生 PPTX 导出使用 [PptxGenJS](https://github.com/gitbrent/PptxGenJS)（MIT）。

## 合规声明

- 所有第三方依赖均通过 `package-lock.json` 锁定精确版本。
- 未使用任何无许可证（all rights reserved）的代码。
- 未包含任何 API Key、账号凭据或他人数据。
- 模型调用产生的数据仅在你配置的端点与你的机器之间传输。
