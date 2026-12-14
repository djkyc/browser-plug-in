# Cookie-Editor 汉化版

简单强大的 Cookie 编辑器：不用离开当前标签页，就能快速新建、编辑、删除 Cookie。

本汉化版基于上游 [Moustachauve/cookie-editor](https://github.com/Moustachauve/cookie-editor) v1.13.0（作者 Christophe Gagnier），按 GPL-3.0 许可证发布，源码就在本文件夹。

## 和官方版的区别

- 界面全部汉化：弹窗、侧边栏、DevTools 面板、设置页、导入导出、提示语。Cookie 属性名（Host Only、Session、Secure、HttpOnly、SameSite）和导出格式名（JSON、Header String、Netscape）保留英文，方便对照教程。
- 去掉了广告模块和设置里的「显示广告」选项。
- 增加了在线更新检查：每 12 小时读本仓库 `plugins/cookie-editor/version.json`，有新版弹通知，点通知打开下载页；设置页底部也能手动检查。
- 新增「保存 TXT」按钮：直接把当前站点 Cookie 保存为文本文件，文件名优先使用邮箱 `@` 前部分或用户名，后面加本地时间；无法识别账号时使用站点域名。
- 插件名是「Cookie-Editor 汉化版」，可以和官方版同时装，互不影响。

## 安装

1. 在 [Releases](https://github.com/djkyc/browser-plug-in/releases?q=cookie-editor) 下载 `cookie-editor-v<版号>.zip`，解压到固定文件夹。
2. Chrome / Edge 打开扩展程序页，开启**开发者模式**。
3. 点**加载已解压的扩展程序**，选解压出来的 `cookie-editor` 文件夹。
4. 更新时覆盖文件夹里的文件，再在扩展页点刷新，不要删除重装。

## 用法

- 点工具栏图标，显示当前站点的全部 Cookie，点任意一条展开编辑名称、值和高级选项（域名、路径、过期时间、SameSite 等）。
- 底部按钮：添加、全部删除、导入、保存 TXT、导出。导出格式在设置里选：JSON、Header String、Netscape，或每次询问。
- 保存 TXT：点「保存 TXT」直接下载 Cookie 文本，文件名类似 `zhangsan_20261214-140306.txt`；邮箱账号只取 `@` 前部分。
- 导出 Header String：点导出按钮（格式设为 Header String 或每次询问时选它），内容自动复制到剪贴板，粘贴到 txt 即可。
- 第一次读某个站点的 Cookie 时会申请权限，选「本站」或「所有站点」。
- 设置页可以开 DevTools 面板、选主题、导出/删除全浏览器的 Cookie（小心，删全部不可撤销；导出的 Cookie 不要发给不完全信任的人）。

## 版号说明

版号跟随上游：上游 v1.13.0 对应汉化版 v1.13.0。汉化版自己的小修会加第四位，如 v1.13.0.1。
