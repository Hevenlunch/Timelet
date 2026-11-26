# 拾光 · 网页试用版

拾光是一款私人照片日记。用相机或相册收录照片，随后可以按名称、地点、时间或类别找回。

## Android 下载

前往 [GitHub Releases](https://github.com/Hevenlunch/Timelet/releases/latest) 下载最新版 APK，支持 Android 9 及以上。

## 开始试用

- Windows 双击根目录的「启动拾光网页版.cmd」。也可在项目目录运行 `node web/serve.mjs --open`，页面地址是 `http://127.0.0.1:4173/`。
- 手机和电脑连同一个 Wi-Fi 时，先退出电脑上正在使用同一端口的服务，然后运行 `node web/serve.mjs --lan`。用手机打开终端显示的局域网地址。普通 HTTP 下，拍照按钮可调用系统相机或照片选择器，浏览器内的实时取景、定位和离线安装需要受信任的 HTTPS。
- 「我的 → 外观」可在跟随系统、浅色和深色之间切换。新版导航、控件和手势见 `DESIGN.md`。
- 有 HTTPS 托管时，把 `web` 作为网站根目录。内置服务也支持 `SHIGUANG_TLS_CERT` 和 `SHIGUANG_TLS_KEY` 指向 PEM 文件。固定使用同一个地址和浏览器来查看本机数据。

## 主要功能

- **记录**：真实相机、相册导入、连拍精选、可编辑的记录详情、日期时间、地点、天气、关键字搜索。导入时读取原图拍摄时间和可用的 GPS。取当前位置和导入 GPS 均优先通过本地行政区划数据填写省市区。天气由用户触发联网查询，可手填。
- **动态日历**：「记录」首页右上角或记录时间线均可到达。年度统计包含有照片的天数、照片总数和最长连续天数。月柱可跳转，点击日期查看当天照片。连拍组内有独立拍摄时间的照片按各自拍摄日期统计。
- **图鉴与回忆**：分类浏览、物种条目、熟悉猫狗的个体档案、往年今日、月度回顾、收藏地点、三种分享卡样式。提醒在打开拾光时检查，当天有往年记录才会提示。
- **备份**：「我的 → 备份与恢复」导出一个 JSON 文件，包含原照片、时间、地点、分类、猫狗关联、备注、收藏地点和缩略图。新设备导入时分块读取，校验完成后合并写入，跳过已有同 ID 记录。可直接写文件的浏览器会分段导出，其他浏览器通过下载保存。照片都由当前浏览器保管，可在「权限管理」申请持久存储。
- **示例**：首次打开可以浏览从项目设计图裁切的示例照片。在「我的 → 隐私」可关闭示例。示例在个人统计和导出中排除。

## 实现取舍

| 环节 | 比较过的做法 | 本版选择 |
| --- | --- | --- |
| 网页试用 | Android 原生可接系统相册与通知。大型相册框架通常带账户或后端。 | 原生 HTML、CSS 和模块化 JavaScript 加 IndexedDB。Node 只负责本地提供静态文件，记录与备份无需服务端。 |
| 照片与交互 | Immich 的长时间线按可视区域控制渲染。Ente 区分缩略图与原图。 | 列表首批 32 项、可继续加载，滚动时推迟屏外布局。照片导入生成缩略图，原图留作详情和导出。相机在连拍过程中维持同一个视频节点。 |
| 识别 | Seek 提供独立 App 的端侧识别。Pl@ntNet 的在线接口返回多个候选。百度 API 需要开通和凭据。 | 本地 Web Worker 运行量化 MobileNet 及 Google Coral 植物、鸟类和昆虫模型。花卉模型在有支持证据时补充候选。模型有覆盖和误判限制，结果由用户确认。 |
| 备份 | 整份 JSON 一次送入解析器会随体积增加内存压力。 | 使用开源流式 JSON 解析器逐块读取，照片通过校验后再原子合并。导出使用一个包含照片的 JSON 文件。 |

## 参考与资源

- 导航、时间线与缩略图。[Apple 标签栏](https://developer.apple.com/design/human-interface-guidelines/tab-bars) · [Immich 时间线](https://github.com/immich-app/immich/discussions/17090) · [Ente Photos](https://github.com/ente-io/ente)
- 识别流程与候选参考。[Seek](https://help.inaturalist.org/en/support/solutions/articles/151000169914-what-is-the-difference-between-inaturalist-and-seek-by-inaturalist-) · [Pl@ntNet](https://docs.plantnet.org/en/reference/api-plantnet/) · [Baidu 植物识别](https://cloud.baidu.com/product/imagerecognition/plant)
- 本地模型、运行库、分段导入。[Google Coral](https://github.com/google-coral/test_data) · [Flower Classification](https://github.com/alirezazaeri/Flower-Classification) · [TensorFlow.js](https://github.com/tensorflow/tfjs) · [streamparser-json](https://github.com/juanjoDiaz/streamparser-json)
- 地名与天气。[AreaCity 三级边界](https://xiangyuecn.github.io/AreaCity-JsSpider-StatsGov/assets/download.html) · [Open-Meteo](https://open-meteo.com/en/docs) · [中国气象局预报模型](https://open-meteo.com/en/docs/cma-api)

## 验证

`node --test tests/data.test.mjs` 检查搜索、日期、往年今日与备份校验。浏览器测试位于 `tests/browser-smoke.mjs` 和 `tests/browser-load.mjs`，在服务运行后执行。设置 `SHIGUANG_PLAYWRIGHT` 指向 `playwright-core` 安装目录，可用 `SHIGUANG_BROWSER` 指定本机 Chromium 浏览器的路径。浏览器测试使用隔离的数据目录。

