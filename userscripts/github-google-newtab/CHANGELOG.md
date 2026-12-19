# 更新日志 —— GitHub + Google 链接在新标签页打开

## v1.2.3（2026-12-19）

首次发布到 djkyc/browser-plug-in 仓库。

- 合并两个 ScriptCat 脚本：498（xiaolaji，GitHub 搜索结果新标签页打开）
  + 8233（Black-Cyan，Google 搜索结果新标签页打开），一个脚本管两处。
- GitHub：只改搜索页（`/search`，排除 `/search/advanced`）的结果链接，
  不改筛选 / 类型切换 / 翻页 / 页眉；结果容器选择器对不上时按链接形状
  退化判断（`/owner/repo`、`/username` 等，保留字路径排除）。
- Google：只改 `div#search` 里带 `h3` 的结果链接，覆盖 google.com /
  google.com.hk / google.co.jp / google.co.uk（含 www. 前缀）。
- 两处统一：只设 `target="_blank"` + `rel="noopener noreferrer"`，
  不改 href、不写 onclick；立即处理一次 + MutationObserver 跟动态加载，
  `data-newtab-done` 幂等标记防重复；空 / `#` / `javascript:` /
  `mailto:` / `tel:` / `data:` / `blob:` 链接不处理。
- Google 点击拦截（防 Google 自身 JS 绕过 target）：捕获阶段只拦普通左键，
  同步 `window.open(url, '_blank')` 成功后设 `win.opener = null` 再
  `preventDefault` + `stopPropagation`，一次点击只开一个新标签页；
  `window.open` 返回 null（弹窗被拦）时不拦默认，回落 `target="_blank"`。
  Ctrl / Cmd / Shift / Alt + 点击、中键、右键不拦截。
- 点击监听防重复注册：标记存在 `documentElement` 上，跨重复注入共享。
- 入仓时仅在脚本头新增 `@updateURL` / `@downloadURL` 两行（指向本仓库
  raw 直链），供 Tampermonkey / 脚本猫在线自动更新；脚本逻辑与用户
  提供的 v1.2.3 原文一致，未改动。

## v1.2.2（问题记录，已在 v1.2.3 修复）

- Google 点一次结果开两个相同标签页。根因：`window.open` 传了
  `'noopener'`，Chrome 里带 `'noopener'` 时新页照样打开但返回 null，
  `if (win)` 永远不成立，`preventDefault` 从不执行，默认跳转又开一个。
  真 Chromium 复现确认。v1.2.3 改为 `window.open(url, '_blank')`，
  成功后手动 `win.opener = null`。
