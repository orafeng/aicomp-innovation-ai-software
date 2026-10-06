# UI P0-A 依赖说明

本机 Gradle 8.7、Android Gradle Plugin 8.5.2、AndroidX Core 1.13.1 和 Android SDK 35 可用。Gradle 缓存没有 `com.google.android.material:material`、AppCompat 或 RecyclerView，因此本副本不新增无法离线解析的 UI 依赖。

UI P0-A 使用原生 Android XML 控件、集中颜色/尺寸/shape 资源和可访问状态文案复现 Material 3 学习工具的视觉层级。业务层不依赖这些视觉实现，后续具备依赖条件时可替换为 Material Components。

