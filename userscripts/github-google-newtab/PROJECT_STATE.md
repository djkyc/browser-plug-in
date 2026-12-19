# GitHub + Google 链接在新标签页打开 —— 项目状态基线

本文件是本项目唯一状态基线。最后更新：2026-12-19（v1.2.3 首次入仓发布）。

## 基本信息

- 形态：用户脚本单文件 `github-google-newtab.user.js`，
Tampermonkey / 脚本猫 ScriptCat 安装，`@grant none`，
`@run-at document-end`，MIT。
- 来源：ScriptCat 498（xiaolaji，GitHub）+ 8233（Black-Cyan，Google）
合并整理；脚本头 `@author` / `@namespace` 保留原署名，不改。
- 仓库：djkyc/browser-plug-in 的 `userscripts/github-google-newtab/` 目录，
与 plugins/ 下插件、userscripts/cookie-editor 隔离，互不触发。
- 发布：隔离流水线 `.github/workflows/publish-github-google-newtab.yml`，
只在本目录或流水线本身变更、且提交信息带 `[release github-google-newtab]`
时发布（也可 Actions 手动 Run workflow）；不构建其他项目。
- Release：tag `github-google-newtab-v<版号>`，资产
`github-google-newtab-v<版号>.user.js`，只保留本项目最新版，
发布成功后自动删除本项目旧 Release 和 tag；说明取 CHANGELOG.md 最新一节。
- 版本号：脚本头 `@version` 为准，`version.json` 必须与之一致，
流水线校验不一致直接失败。
- 在线更新：脚本头 `@updateURL` / `@downloadURL` 指向本仓库 main 分支
raw 直链（2026-12-19 入仓时新增，逻辑未改）；`version.json` 的
url / download 同为该直链，与 userscripts/cookie-editor 同规矩。

## 已确认行为（勿回滚）

- GitHub 只改搜索页（`/search`，排除 `/search/advanced`）结果链接，
不改筛选 / 类型切换 / 翻页 / 页眉；容器选择器失效时按链接形状退化。
- Google 只改 `div#search` 里带 `h3` 的结果链接，域名限
google.com /.com.hk /.co.jp /.co.uk（含 www.）。
- 只设 `target="_blank"` + `rel="noopener noreferrer"`，不改 href、
不写 onclick；MutationObserver 跟动态加载，`data-newtab-done` 幂等。
- Google 点击拦截里 `window.open` 千万别传 `'noopener'`：
Chrome 返回 null 导致防重复失效、一次开两页（v1.2.2 真根因）。
必须 `window.open(url, '_blank')` 成功后 `win.opener = null`
再 preventDefault；返回 null 时不拦默认，回落 target。
- 只拦普通左键；修饰键点击、中键、右键保持浏览器原行为。
- 点击监听标记在 `documentElement` 上防重复注册，跨重复注入共享。

## 发布流程（每版照此）

1. 改脚本，升脚本头 `@version`，同步 `version.json`。
2. CHANGELOG.md 顶部加新一节（日期 + 改动写清楚），
README.md / 本文件版本号同步。
3. 一次提交推送 main，提交信息带 `[release github-google-newtab]`。
4. 流水线校验版号一致、语法检查、建 Release 传资产、清理旧版；
发布后读回 Release 核对 tag / 资产 / 说明。

## 待用户实测

- v1.2.3 在用户浏览器（Tampermonkey / 脚本猫）安装后：
GitHub 搜索结果新标签页打开且原页保留；
Google 搜索结果一次点击只开一个新标签页。
