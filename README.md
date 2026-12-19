# browser-plug-in

djkyc 的浏览器插件合集。每个插件放在 `plugins/` 下的独立文件夹里，各自带 `version.json` 做在线更新检查，Release 用 `<插件名>-v<版号>` 的 tag 区分。

## 插件列表

| 插件 | 说明 | 下载 |
|---|---|---|
| [Multi Mail Notifier](plugins/multi-mail-notifier/) | Gmail / Outlook / Proton 多账号未读邮件集中提醒，验证码一键复制 | [Releases](https://github.com/djkyc/browser-plug-in/releases?q=multi-mail-notifier) |
| [Cookie-Editor 汉化版](plugins/cookie-editor/) | 查看、新建、编辑、删除、导入导出 Cookie，支持 JSON / Header String / Netscape | [Releases](https://github.com/djkyc/browser-plug-in/releases?q=cookie-editor) |
| [Cookie-Editor Tampermonkey 版](userscripts/cookie-editor/) | 油猴脚本版 Cookie 管理，支持保存 TXT 和在线更新 | [Releases](https://github.com/djkyc/browser-plug-in/releases?q=cookie-editor-tampermonkey) |
| [GitHub + Google 链接在新标签页打开](userscripts/github-google-newtab/) | 油猴/脚本猫脚本：GitHub 搜索结果与 Google 搜索结果在新标签页打开，保留原搜索页，Google 一次点击只开一个 | [Releases](https://github.com/djkyc/browser-plug-in/releases?q=github-google-newtab) |

## 安装（通用）

1. 在 Releases 下载对应插件的 zip，解压到一个固定文件夹。
2. Chrome / Edge 打开扩展程序页，开启**开发者模式**。
3. 点**加载已解压的扩展程序**，选解压出来的插件文件夹。
4. 更新时直接覆盖文件夹里的文件，再在扩展页点刷新。不要删除重装，删除重装会换扩展 ID，存的设置和账号会丢。

## 目录说明

- `plugins/<插件名>/`：浏览器插件本体，`manifest.json` 在这一层。
- `plugins/<插件名>/version.json`：该插件的最新版号和下载链接，插件每 12 小时读一次查更新。
- `userscripts/cookie-editor/`：Tampermonkey 用户脚本源码，`version.json` 记录最新版号和下载链接。
- `userscripts/github-google-newtab/`：GitHub + Google 搜索结果新标签页打开用户脚本，`version.json` 记录最新版号和下载直链，更新日志见该目录 `CHANGELOG.md`。
- `multi-mail-notifier/version.json`：旧路径兼容文件。2026-12-14 插件移入 `plugins/` 之前装的 Multi Mail Notifier 读的是这个路径，发版时同步更新，别删。
- `.github/workflows/release.yml`：通用发布工作流，打 `<插件名>-v<版号>` tag 自动打包 zip、建 Release、回写 version.json。
- `.github/workflows/publish-cookie-editor.yml`：Cookie-Editor 扩展版和 Tampermonkey 版自动发布，新 Release 成功后清理旧 Cookie-Editor Release。
- `.github/workflows/publish-github-google-newtab.yml`：GitHub + Google 新标签页脚本自动发布（提交信息带 `[release github-google-newtab]` 触发），只保留本项目最新 Release。
