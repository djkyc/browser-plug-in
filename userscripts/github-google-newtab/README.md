# GitHub + Google 链接在新标签页打开

用户脚本（Tampermonkey / 脚本猫 ScriptCat 均可安装）。当前版本 **v1.2.3**。

GitHub 搜索页的结果链接、Google 搜索结果链接，点开时在新标签页打开，
原来的搜索页保留不动，不用再手动右键或 Ctrl+点击。

## 安装

任选一种：

1. **Release 下载**：到
   [Releases](https://github.com/djkyc/browser-plug-in/releases?q=github-google-newtab)
   下载 `github-google-newtab-v1.2.3.user.js`，用 Tampermonkey / 脚本猫打开安装。
2. **在线安装（推荐，之后自动更新）**：直接打开脚本直链，脚本管理器会弹出安装确认：
   https://raw.githubusercontent.com/djkyc/browser-plug-in/main/userscripts/github-google-newtab/github-google-newtab.user.js

脚本带 `@updateURL` / `@downloadURL`，装好后脚本管理器会按上面的直链自动检查更新。

## 功能

- **GitHub**：只处理搜索页（`/search`，不含 `/search/advanced`）里的搜索结果链接；
  筛选、类型切换、翻页、页眉链接一律不动。
- **Google**：只处理搜索结果区（`div#search`）里带标题（`h3`）的结果链接；
  覆盖 `google.com`、`google.com.hk`、`google.co.jp`、`google.co.uk`
  （含 `www.` 前缀）的 `/search` 页面。
- 两处都只给链接加 `target="_blank"` 和 `rel="noopener noreferrer"`，
  不改链接地址、不写 `onclick`；页面动态加载出的新链接也会自动跟上
  （MutationObserver），已处理过的链接不重复处理。
- 空链接、`#`、`javascript:`、`mailto:`、`tel:`、`data:`、`blob:`
  这类不跳转的链接不处理。
- **Google 防重复开页**：普通左键点结果时先用 `window.open` 开一个新标签页，
  开成功就拦掉默认跳转，一次点击只开一个；`window.open` 被浏览器拦截时
  不拦默认行为，回落到 `target="_blank"`，不会点不开。
  Ctrl / Cmd / Shift / Alt + 点击和中键、右键不拦截，保持浏览器原行为。

## 来源与许可

合并整理自两个 ScriptCat 脚本：

- GitHub 部分：ScriptCat 498，作者 xiaolaji
- Google 部分：ScriptCat 8233，作者 Black-Cyan

许可：MIT（见脚本头 `@license`）。

## 文件说明

- `github-google-newtab.user.js`：脚本本体，版本号以脚本头 `@version` 为准。
- `version.json`：最新版号和下载直链，发布时与脚本头同步。
- `CHANGELOG.md`：完整更新日志，Release 说明取其中最新一节。
- `PROJECT_STATE.md`：本项目状态基线（发布规则、勿动事项）。
- 发布流水线：`.github/workflows/publish-github-google-newtab.yml`（本项目隔离，
  只在本目录变更且提交信息带 `[release github-google-newtab]` 时发布；
  Release tag 为 `github-google-newtab-v<版号>`，只保留最新版）。
