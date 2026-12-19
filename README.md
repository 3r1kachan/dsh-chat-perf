# dsh-chat-perf

[English](README.en.md) · [![ci](https://github.com/3r1kachan/dsh-chat-perf/actions/workflows/ci.yml/badge.svg)](https://github.com/3r1kachan/dsh-chat-perf/actions/workflows/ci.yml)

DeepSeek Harness 的聊天长会话性能插件：**一行 CSS，让离屏的聊天行不再参与布局与绘制。** 启用后生效，没有配置项，没有新按钮，不改 DSH 本体。

> 测试于 DSH `0.3.0-rc.4`（Windows Desktop）；`engines.dsh: ^0.3.0-rc.4`。

## 为什么

DSH 的聊天正文不做虚拟化：每个工作轮、每个步骤的 DOM 都留在页面里（折叠起来的步骤也只是 `hidden="until-found"`）。工作轮一多，流式输出每一帧都要让浏览器为整列重新算样式、布局、绘制——这是「越聊越卡」的主要来源之一。

插件给聊天流里每个直接子项（带 `data-chat-flow-key` 的一个工作轮或步骤组）加上：

```css
content-visibility: auto;
contain-intrinsic-size: auto 64px;
```

- **屏幕外的行**：浏览器跳过布局、绘制与命中测试，滚到附近再补上。
- **行仍在 DOM 里**：React、滚动、折叠 / 展开、页内查找和键盘焦点照常工作。
- **记住真实高度**：渲染过一次的行由 `contain-intrinsic-size: auto` 记住高度；`64px` 只是从未测量过的行的兜底估算。

命中范围仅限聊天流里带 `data-chat-flow-key` 的直接子项（一个工作轮或步骤组）：

```css
:root:not(.dsh-chat-perf-off) [data-chat-flow] > [data-chat-flow-key]:not([hidden]),
:root:not(.dsh-chat-perf-off) [data-slot="conversation.chat.flow"] > [data-chat-flow-key]:not([hidden])
```

已经 `hidden` 的折叠行不碰，也没有任何全局 `content-visibility` 规则。

## 安装

需要 DSH `0.3.0-rc.4` 或同一 minor 的更新版本（Windows Desktop 已验证）。

1. 取得本仓库：下载 ZIP 解压，或 `git clone https://github.com/3r1kachan/dsh-chat-perf.git`。
2. 在 DSH 的「插件（Plugins）」页面用安装 / 添加本地插件的入口，选择 `dsh-chat-perf` 目录。
3. 启用插件，并按页面提示重启 DSH（部分版本可能只需刷新窗口）。

启用并重启后插件生效。如果没有出现 `window.dshChatPerf`：先刷新窗口并重新打开会话；仍不生效时，确认 DSH 版本满足要求，再到 [Issues](https://github.com/3r1kachan/dsh-chat-perf/issues) 附上 DSH 版本和报错。

## 使用

启用并重启后自动生效，无需任何操作。想确认是否挂载，可以打开开发者工具（DevTools）并切到 Console（DSH Desktop 通常可按 `Ctrl+Shift+I`，或从应用菜单打开），然后执行：

```js
document.querySelector('style[data-dsh-chat-perf-style="1"]') // 非 null 即已挂载
window.dshChatPerf.enabled                                  // true
```

如果 `enabled` 为 `false`，说明之前保存过关闭偏好（或手动加过 `dsh-chat-perf-off` 类）；执行 `window.dshChatPerf.enable()` 即可恢复。不想开控制台时，也可以在 Plugins 页临时关闭整个插件。

### 开关（不用卸载）

先打开开发者工具并切到 Console（DSH Desktop 通常可按 `Ctrl+Shift+I`，或从应用菜单打开）。不想开控制台时，可以在 Plugins 页临时关闭整个插件。

```js
window.dshChatPerf.disable()  // 关闭规则；写入 localStorage，刷新后仍然生效（样式和 API 仍在）
window.dshChatPerf.enable()   // 恢复
window.dshChatPerf.toggle()   // 切换
window.dshChatPerf.enabled    // 当前是否启用

document.documentElement.classList.add('dsh-chat-perf-off')     // 仅本页临时停用，不持久化
document.documentElement.classList.remove('dsh-chat-perf-off')
```

`window.dshChatPerf.disable()` 只关闭规则，样式和 API 会保留，方便随时再次启用；从 Plugins 页停用或卸载插件时，才会移除二者。

关闭偏好保存在 `localStorage` 的 `dsh-chat-perf:enabled` 中，卸载插件不会清除它。重新安装后若仍是关闭状态，执行 `window.dshChatPerf.enable()`，或执行 `localStorage.removeItem('dsh-chat-perf:enabled')` 后刷新。

### 调整行高估算（可选）

对从未渲染过的超长历史行，浏览器先按 `64px` 估算高度。如果你的聊天行普遍更高，可以改：

```js
document.documentElement.style.setProperty('--dsh-chat-perf-row-estimate', '120px')
```

此设置只对当前页面有效（写在内联样式上），刷新或重启 DSH 后会恢复 `64px`，插件不会保存它。清除用：

```js
document.documentElement.style.removeProperty('--dsh-chat-perf-row-estimate')
```

渲染过一次后浏览器会记住该行真实高度，估算值不再影响它。

## 已知取舍

- 插件只省掉浏览器为**离屏行**做的布局 / 绘制 / 命中测试。React 逐行渲染、`:has()` 样式失效、同步布局读取等 JS 侧开销仍在——它是缓解，不是虚拟化改造。
- 从未渲染过、被跳过的超长历史行按估算值占位；极端情况下快速上翻旧历史，滚动位置可能有轻微跳动，渲染一次后恢复精确。
- 对一屏以内的短会话没有可见收益。
- 依赖 Chromium 的 `content-visibility`（DSH Desktop 的 WebView 支持；DSH Web 取决于你的浏览器）。

## 兼容性

- 仅在 DSH `0.3.0-rc.4`、Windows Desktop 验证过；DSH Web 取决于浏览器支持，其他浏览器未验证。可用 `CSS.supports('content-visibility', 'auto')` 检查：为 `false` 时插件仍会显示已启用，但不会有性能效果。
- `engines.dsh: ^0.3.0-rc.4`，`dsh.client.platform: web`，`dsh.manifestVersion: 1`。
- 不把任何宿主客户端包作为模块加载；只向 `shell.overlay` 槽位注册一个无界面样式组件。

## 开发与测试

无构建步骤、零运行时依赖；改完 `client.js` 刷新页面即可看到变化。

```bash
npm test
```

- `test/client.test.mjs`：用 Node 内置 test runner 在 VM 里加载 `client.js`，验证槽位注册、CSS 内容、`window.dshChatPerf` 开关、偏好持久化与卸载清理。
- `test/manifest.test.mjs`：检查 manifest、locale、icon、`cordis.patch.yml` 与导出文件的一致性。
- `npm run pack:check`：查看实际会被 npm 打包的文件列表。

目录：

```
client.js         客户端：<style> 与 window.dshChatPerf
index.js          Host 入口（空壳）
cordis.patch.yml  插入 chat-perf 一行
locale/           en / zh 的插件标题与说明
icon.svg          图标
test/             node:test 测试
```

## 许可

[MIT](LICENSE)
