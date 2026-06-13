# scau-jw-assistant

华南农业大学教务系统辅助插件（Chrome / Edge 扩展），支持**教师评价一键查询**和**购物车自动抢课**。

## 功能

### 教师评价查询
- 教师姓名旁自动显示「查看评价」按钮
- 点击跳转 [华农宝](http://bke.huanongbao.com) 搜索该教师的课程评价
- 覆盖选课页面、课表、成绩查询等所有出现教师的页面

### 一键抢课
- 打开购物车后右下角自动弹出抢课面板
- 一键提交购物车中全部课程
- 可自定义请求间隔（最低 100ms）
- 实测间隔低于100ms时会被拦截请求，在100ms间隔时运行到20秒时概率触发拦截。
- 抢课成功/失败实时反馈

## 安装

1. 下载对应版本：
   - [Chrome]([https://github.com/xxx/scau-jw-assistant/releases](https://github.com/Weather174/SCAU-Course-Assistant/releases/download/v1.0.0/chrome.zip)) / [Edge]([https://github.com/xxx/scau-jw-assistant/releases](https://github.com/Weather174/SCAU-Course-Assistant/releases/download/v1.0.0/chrome.zip))
   - 或下载源码自行打包
2. 解压 zip
3. 打开 `chrome://extensions`（Edge：`edge://extensions`），开启**开发者模式**
4. 点击「加载已解压的扩展程序」，选择解压后的文件夹

## 使用说明

### 教师评价
进入教务系统任意显示教师姓名的页面，教师名旁会自动出现蓝色「查看评价」按钮。

### 抢课
1. 在选课页面将课程加入购物车
2. 打开购物车 → 右下角出现绿色抢课面板
3. 设置间隔（默认 1000ms），点击「一键抢课」
4. 面板显示每门课的抢课状态，成功自动跳过，全部成功后停止

## 技术分析

本项目基于 Charles 抓包的 HAR 数据逆向分析教务系统 API：

| 接口 | 方法 | 用途 |
|---|---|---|
| `zzxkyzbjk_cxJxbWithKchZzxkYzb` | POST | 获取教学班教师信息（`jsxx` 字段） |
| `zzxkyzb_cxWdgwcZzxkYzb.html?doType=query` | POST | 查询购物车课程 |
| `zzxkyzbjk_xkBcZyZzxkYzbFromCart.html` | POST | 提交购物车选课（抢课核心接口） |

教务系统使用 iframe 标签页架构 + Bootbox 弹窗，插件通过注入页面脚本拦截 `XMLHttpRequest` 和 `fetch`，捕获 API 响应数据。

## 免责声明

本插件仅用于学习交流，使用抢课功能产生的一切后果由使用者自行承担。

## License

MIT
