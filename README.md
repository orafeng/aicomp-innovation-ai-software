# 智校园 Android 应用

面向大学生的本地校园信息管理工具原型。应用把课程、学习资料和通知变更集中到一个可追溯的工作流中，支持快速记录、课表查看、资料归档、成绩结构展示和通知变更确认。

## 当前能力

- 首页快速记录：拍照、选择文件或粘贴文本。
- 课程周视图：按星期、时间和教学周展示课程，并支持课程新增、编辑和删除。
- 课程资料：保存原文件、解析结果和归档状态，保留原始证据。
- 成绩测算：按课程考核权重计算；缺少权重或成绩时明确阻断，不猜测结果。
- 通知审核：对比同一事项的新旧通知，展示字段差异和受影响任务；用户确认前不自动修改任务。
- 本地优先：演示数据和状态保存在设备本地，不依赖服务器或教务系统接口。
- 系统栏适配：在 Android 15 及以上版本为状态栏、导航栏和显示缺口预留安全区域。

应用内的解析数据是离线演示夹具，用于验证数据流和界面，不代表真实 OCR 或大模型准确率。在线 OCR、提醒同步、账号体系和复杂冲突处理尚未接入。

## 构建

环境要求：Gradle 8.7、Android Gradle Plugin 8.5.2、Android SDK 35、JDK 17。依赖说明见 [DEPENDENCY-NOTE.md](DEPENDENCY-NOTE.md)。

Windows 上可运行：

```powershell
powershell -ExecutionPolicy Bypass -File .\build.ps1 `
  -ToolsRoot C:\path\to\.android-build-tools `
  -SdkPath C:\path\to\Android\Sdk
```

Windows Android 工具链路径请使用 ASCII 字符；脚本会将工程复制到 ASCII 临时目录，并在 SDK 路径含非 ASCII 字符时直接提示改用可访问的 ASCII 路径。

脚本会在纯 ASCII 临时目录构建，并将调试 APK 写入 `build/zhixiaoyuan-debug.apk`。仓库不提交构建产物、密钥或本地 SDK 路径。

## 工程结构

```text
app/src/main/java/   页面、课程模型、成绩计算和本地集成状态
app/src/main/assets/  脱敏演示夹具
app/src/main/res/     XML 页面、颜色、尺寸和图标资源
build.ps1             Windows 可复现构建脚本
```

## 许可证

本项目采用 MIT License，详见 [LICENSE](LICENSE)。
