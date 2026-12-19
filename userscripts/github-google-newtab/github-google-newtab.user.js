// ==UserScript==
// @name         GitHub + Google 链接在新标签页打开
// @namespace    https://github.com/djkyc/scriptcat-merged-newtab
// @version      1.2.3
// @description  GitHub 搜索页结果与 Google 搜索结果在新标签页打开，保留原页面；Google 点击拦截一次只开一个新标签页。
// @author       xiaolaji (GitHub 原脚本) + Black-Cyan (Google 原脚本)，合并整理
// @match        https://github.com/search*
// @match        https://www.google.com/search*
// @match        https://google.com/search*
// @match        https://www.google.com.hk/search*
// @match        https://google.com.hk/search*
// @match        https://www.google.co.jp/search*
// @match        https://google.co.jp/search*
// @match        https://www.google.co.uk/search*
// @match        https://google.co.uk/search*
// @updateURL    https://raw.githubusercontent.com/djkyc/browser-plug-in/main/userscripts/github-google-newtab/github-google-newtab.user.js
// @downloadURL  https://raw.githubusercontent.com/djkyc/browser-plug-in/main/userscripts/github-google-newtab/github-google-newtab.user.js
// @grant        none
// @run-at       document-end
// @license      MIT
// ==/UserScript==
//
// 合并来源：ScriptCat 498（xiaolaji，GitHub）+ 8233（Black-Cyan，Google）。
// 行为：GitHub 只改搜索页（/search，排除 /search/advanced）里的结果链接，
//   不改筛选/类型切换/翻页/页眉；Google 只改 div#search 里带 h3 的结果链接。
//   两处都只设 target="_blank" + rel="noopener noreferrer"，不改 href、
//   不写 onclick；立即跑一次 + MutationObserver 跟动态加载的链接，
//   data-newtab-done 做幂等标记。
// Google 另加点击拦截：只对普通左键点结果链接时同步 window.open，
//   成功就 preventDefault + stopPropagation，防 Google 自身 JS 绕过 target。
//   注意：window.open 千万别传 'noopener'——Chrome 里带 'noopener' 会返回
//   null（新页照样打开），if (win) 永远不成立，preventDefault 从不执行，
//   默认跳转会再开一个相同标签页（v1.2.2 的真根因，真 Chromium 复现过）。
//   所以用 window.open(url, '_blank')，成功后 win.opener = null 再拦默认；
//   返回 null（弹窗被拦）时不拦默认，回落到 target="_blank"。
// 点击监听防重复注册：标记存在 documentElement 上，跨重复注入共享。
// 完整历史见同目录 CHANGELOG.md。

(function () {
    'use strict';

    var DONE = 'data-newtab-done';
    var CLICKED = 'data-newtab-google-click';

    function markNewTab(link) {
        link.setAttribute('target', '_blank');
        link.setAttribute('rel', 'noopener noreferrer');
        link.setAttribute(DONE, '1');
    }

    // 空、#、javascript:/mailto:/tel:/data:/blob: 这类不导航的链接不动
    function isSkippable(href) {
        if (!href) return true;
        var h = href.trim().toLowerCase();
        return h === '' || /^(#|javascript:|mailto:|tel:|data:|blob:)/.test(h);
    }

    function markLinks(links) {
        for (var i = 0; i < links.length; i++) {
            var link = links[i];
            if (link.getAttribute(DONE) === '1') continue;
            if (isSkippable(link.getAttribute('href'))) continue;
            markNewTab(link);
        }
    }

    // GitHub：仅搜索页，且仅搜索结果链接
    function isGitHubSearchPage() {
        var p = location.pathname;
        return (p === '/search' || p.indexOf('/search/') === 0) && p !== '/search/advanced';
    }

    var GITHUB_RESERVED = {
        search: 1, settings: 1, dashboard: 1, notifications: 1,
        issues: 1, pulls: 1, marketplace: 1, explore: 1,
        trending: 1, collections: 1, sponsors: 1, orgs: 1,
        login: 1, signup: 1, topics: 1, features: 1, pricing: 1
    };

    // 容器名对不上时的退化路径：按链接形状判断（/owner/repo、/username…）
    function isGitHubResultLike(link) {
        var path = link.pathname || '';
        if (!path || path === '/' || path.indexOf('/search') === 0) return false;
        var parts = path.split('/').filter(function (s) { return s !== ''; });
        return parts.length > 0 && !GITHUB_RESERVED[parts[0].toLowerCase()];
    }

    function selectGitHubResultLinks() {
        var selectors = [
            '[data-testid="results-list"] a',
            '[data-testid="search-results"] a',
            '#search-results a',
            '.repo-list a',
            'ul.repo-list a'
        ];
        for (var i = 0; i < selectors.length; i++) {
            var found = document.querySelectorAll(selectors[i]);
            if (found.length > 0) return found;
        }
        return Array.prototype.filter.call(document.querySelectorAll('a'), isGitHubResultLike);
    }

    function processGitHubSearch() {
        if (isGitHubSearchPage()) markLinks(selectGitHubResultLinks());
    }

    // Google：只处理 div#search 里带 h3 的结果链接
    function processGoogle() {
        var all = document.querySelectorAll('div#search a');
        var links = Array.prototype.filter.call(all, function (a) { return !!a.querySelector('h3'); });
        markLinks(links);
    }

    function isGoogleHost() {
        return /^(www\.)?google\.(com|com\.hk|co\.jp|co\.uk)$/.test(location.hostname);
    }

    function isGoogleResultLink(link) {
        return !!link && !!link.closest && !!link.closest('div#search') && !!link.querySelector('h3');
    }

    // Google 第二层：捕获阶段拦截普通左键点击，防 Google 自身 JS 绕过 target
    function handleGoogleClick(event) {
        if (event.button !== 0) return;
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        var link = event.target && event.target.closest ? event.target.closest('a') : null;
        if (!isGoogleResultLink(link) || isSkippable(link.getAttribute('href'))) return;
        var url = link.href;
        if (!url) return;
        var win = null;
        try { win = window.open(url, '_blank'); } catch (e) { win = null; }
        if (win) {
            try { win.opener = null; } catch (e) {}
            event.preventDefault();
            event.stopPropagation();
        }
        // window.open 被拦截返回 null 时不阻止默认行为，回落到 target="_blank"
    }

    function processAll() {
        if (location.hostname === 'github.com') processGitHubSearch();
        else if (isGoogleHost()) processGoogle();
    }

    // 把一连串 DOM 变动合并成一次处理
    var scheduled = false;
    function scheduleProcess() {
        if (scheduled) return;
        scheduled = true;
        setTimeout(function () { scheduled = false; processAll(); }, 0);
    }

    function start() {
        processAll();
        if (isGoogleHost()) {
            var el = document.documentElement;
            if (el && el.getAttribute(CLICKED) !== '1') {
                el.setAttribute(CLICKED, '1');
                document.addEventListener('click', handleGoogleClick, true);
            }
        }
        if (typeof MutationObserver === 'undefined') return;
        var target = document.body || document.documentElement;
        if (target) new MutationObserver(scheduleProcess).observe(target, { childList: true, subtree: true });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', start);
    } else {
        start();
    }
})();
