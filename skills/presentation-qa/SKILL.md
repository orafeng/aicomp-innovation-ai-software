# 演示质量检查

这是 UniX 自有的 PPTX 交付门控，参考 MIT 项目 `hugohe3/ppt-master`、`vedraut/slidesage` 和 `myunwang/ppt-report-skills` 的公开原则。

- 导出前验证 JSON、布局、页数、每页 action title、正文文本预算和来源字段。
- 导出后检查 PPTX 文件确实存在且可作为 ZIP 打开；核对 slide 数量与 storyboard 一致。
- 逐页检查标题层级、文本是否可能溢出、颜色对比、数据单位、来源和空页面。
- 发现未核验数据、缺失素材或布局阻塞时标记 `UNVERIFIED` 或 `AUTHOR_INPUT_NEEDED`，不要声称已完成。
- 保留 storyboard JSON，便于用户定位页面问题和再次生成。
