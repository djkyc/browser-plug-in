// ==UserScript==
// @name         Cookie-Editor 汉化版 TXT 助手
// @namespace    https://github.com/djkyc/browser-plug-in
// @version      1.13.0.8
// @description  在当前站点查看、新增、编辑、删除、导入导出 Cookie，并按“账号 + 时间”保存为 TXT。
// @author       djkyc
// @match        *://*/*
// @updateURL    https://raw.githubusercontent.com/djkyc/browser-plug-in/main/userscripts/cookie-editor/cookie-editor.user.js
// @downloadURL  https://raw.githubusercontent.com/djkyc/browser-plug-in/main/userscripts/cookie-editor/cookie-editor.user.js
// @noframes
// @run-at       document-end
// @grant        GM_cookie
// @grant        GM_setClipboard
// @grant        GM_registerMenuCommand
// ==/UserScript==

(function () {
  'use strict';

  const HOST_ID = 'ce-tampermonkey-root';
  const COMMON_SUBDOMAINS = new Set([
    'www', 'app', 'apps', 'mail', 'web', 'account', 'accounts', 'auth', 'login', 'm',
  ]);

  let currentCookies = [];
  let statusTimer;
  let ui;
  let accountPrefixEdited = false;

  function gmCookie(method, details) {
    return new Promise((resolve, reject) => {
      if (typeof GM_cookie === 'undefined') {
        reject(new Error('当前 Tampermonkey 不支持 GM_cookie，请升级 Tampermonkey。'));
        return;
      }
      const callback = (...args) => {
        if (method === 'list') {
          const [cookies, error] = args;
          if (error) {
            reject(new Error(error));
          } else {
            resolve(cookies || []);
          }
        } else {
          const [error] = args;
          if (error) {
            reject(new Error(error));
          } else {
            resolve();
          }
        }
      };
      try {
        GM_cookie[method](details, callback);
      } catch (error) {
        reject(error);
      }
    });
  }

  function normalizeKey(value) {
    return String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  function scoreAccountKey(key) {
    const normalized = normalizeKey(key);
    if (!normalized) return 0;
    if (normalized.includes('email')) return 100;
    if (normalized === 'preferredusername' || normalized === 'preferredlogin') return 98;
    if (normalized.includes('username') || normalized.includes('loginname')) return 95;
    if (normalized.includes('userinfo') || normalized.includes('userprofile')) return 94;
    if (normalized.includes('nickname')) return 90;
    if (normalized.includes('accountname')) return 88;
    if (normalized.endsWith('user')) return 86;
    if (normalized === 'account' || normalized === 'user') return 85;
    if (normalized === 'login') return 75;
    if (normalized === 'name' || normalized === 'nick') return 60;
    if (normalized === 'userid' || normalized === 'uid') return 50;
    return 0;
  }

  function decodeValue(value) {
    let decoded = String(value || '').trim();
    if (
      (decoded.startsWith('"') && decoded.endsWith('"')) ||
      (decoded.startsWith("'") && decoded.endsWith("'"))
    ) {
      decoded = decoded.slice(1, -1);
    }
    try {
      decoded = decodeURIComponent(decoded);
    } catch {
      // Keep the original value when it is not URI-encoded.
    }
    return decoded.trim();
  }

  function sanitizeFilePart(value, fallback = 'cookies', maxLength = 64) {
    const sanitized = String(value || '')
      .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
      .replace(/\s+/g, '_')
      .replace(/^[._\s]+|[._\s]+$/g, '')
      .slice(0, maxLength)
      .replace(/[._\s]+$/g, '');
    return sanitized || fallback;
  }

  function scalarAccount(value) {
    const decoded = decodeValue(value);
    const emailMatch = decoded.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    if (emailMatch) return emailMatch[0].split('@')[0];
    if (
      decoded.length >= 2 &&
      decoded.length <= 64 &&
      /^[A-Za-z0-9._@+\-\u4e00-\u9fa5]+$/.test(decoded)
    ) {
      return decoded;
    }
    return '';
  }

  function objectAccount(value, depth = 0) {
    if (!value || typeof value !== 'object' || depth > 3) return '';
    const candidates = [];
    for (const [key, nestedValue] of Object.entries(value)) {
      const score = scoreAccountKey(key);
      if (score > 0) candidates.push({ score, value: nestedValue });
    }
    candidates.sort((a, b) => b.score - a.score);
    for (const candidate of candidates) {
      if (typeof candidate.value === 'string' || typeof candidate.value === 'number') {
        const account = scalarAccount(candidate.value);
        if (account) return account;
      }
    }
    for (const nestedValue of Object.values(value)) {
      if (nestedValue && typeof nestedValue === 'object') {
        const account = objectAccount(nestedValue, depth + 1);
        if (account) return account;
      }
    }
    return '';
  }

  function base64Json(value) {
    try {
      const payload = value.replace(/-/g, '+').replace(/_/g, '/');
      const padded = payload.padEnd(Math.ceil(payload.length / 4) * 4, '=');
      return JSON.parse(atob(padded));
    } catch {
      return null;
    }
  }

  function accountFromValue(value) {
    const decoded = decodeValue(value);
    if (!decoded.startsWith('{') && !decoded.startsWith('[')) {
      const directAccount = scalarAccount(decoded);
      if (directAccount) return directAccount;
    }

    if (decoded.startsWith('{') || decoded.startsWith('[')) {
      try {
        const account = objectAccount(JSON.parse(decoded));
        if (account) return account;
      } catch {
        // Fall through to the email search.
      }
    }

    const emailMatch = decoded.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    if (emailMatch) return emailMatch[0].split('@')[0];

    const parts = decoded.split('.');
    if (parts.length === 3) {
      const account = objectAccount(base64Json(parts[1]));
      if (account) return account;
    } else if (decoded.length >= 8 && /^[A-Za-z0-9+/_-]+={0,2}$/.test(decoded)) {
      const account = objectAccount(base64Json(decoded));
      if (account) return account;
    }
    return '';
  }

  function domainPrefix(url) {
    try {
      const hostname = new URL(url).hostname;
      if (!hostname || /^\d+(?:\.\d+){3}$/.test(hostname)) return 'cookies';
      const labels = hostname.split('.').filter(Boolean);
      if (labels.length <= 1) return sanitizeFilePart(labels[0] || 'cookies');
      const first = labels[0].toLowerCase();
      const selected = COMMON_SUBDOMAINS.has(first) && labels.length > 1
        ? labels[1]
        : labels[0];
      return sanitizeFilePart(selected, 'cookies');
    } catch {
      return 'cookies';
    }
  }

  function getAccountIdentity(cookies, url) {
    let hostname = '';
    try {
      hostname = new URL(url).hostname.toLowerCase();
    } catch {
      // Ignore invalid URLs.
    }

    // The current page is more authoritative than an old or unrelated cookie.
    if (hostname === 'github.com' && typeof document !== 'undefined') {
      const pageUser = document.querySelector('meta[name="user-login"]')?.getAttribute('content');
      const account = scalarAccount(pageUser);
      if (account) return { account, source: '当前 GitHub 页面' };
    }

    const candidates = cookies
      .map(cookie => ({ cookie, score: scoreAccountKey(cookie.name) }))
      .filter(candidate => candidate.score > 0)
      .sort((a, b) => b.score - a.score);
    for (const candidate of candidates) {
      const account = accountFromValue(candidate.cookie.value);
      if (account) return { account, source: `Cookie ${candidate.cookie.name}` };
    }

    if (hostname === 'github.com') {
      const githubUser = cookies.find(cookie => cookie.name === 'dotcom_user');
      const account = githubUser ? scalarAccount(githubUser.value) : '';
      if (account) return { account, source: 'GitHub 登录 Cookie' };
      return { account: domainPrefix(url), source: '域名回退' };
    }

    // Some sites store user details under opaque cookie names (for example userinfo_data).
    for (const cookie of cookies) {
      const decoded = decodeValue(cookie.value);
      let account = '';
      if (decoded.startsWith('{') || decoded.startsWith('[')) {
        try {
          account = objectAccount(JSON.parse(decoded));
        } catch {
          // Ignore values that are not JSON.
        }
      } else if (decoded.split('.').length === 3) {
        account = objectAccount(base64Json(decoded.split('.')[1]));
      }
      if (account) return { account, source: `Cookie ${cookie.name} 中的用户信息` };
    }
    return { account: domainPrefix(url), source: '域名回退' };
  }

  function getAccountPrefix(cookies, url) {
    return getAccountIdentity(cookies, url).account;
  }

  function pad(value) {
    return String(value).padStart(2, '0');
  }

  function buildTxtFilename(cookies, url, date = new Date(), accountOverride = '') {
    const account = sanitizeFilePart(accountOverride || getAccountPrefix(cookies, url));
    const timestamp = [
      date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate()),
    ].join('') + '-' + [
      pad(date.getHours()), pad(date.getMinutes()), pad(date.getSeconds()),
    ].join('');
    return `${account}_${timestamp}.txt`;
  }

  function createCookiesTxt(cookies) {
    return cookies.map(cookie => `${cookie.name}=${cookie.value}`).join(';\n');
  }

  function toDateTimeLocal(seconds) {
    if (!seconds) return '';
    const date = new Date(seconds * 1000);
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 16);
  }

  function cookieUrl(cookie) {
    const domain = String(cookie.domain || location.hostname).replace(/^\./, '');
    const path = cookie.path || '/';
    return `${cookie.secure ? 'https' : 'http'}://${domain}${path}`;
  }

  function cookieIdentity(cookie) {
    return [cookie.name, cookie.domain, cookie.path].join('|');
  }

  function cleanCookieForExport(cookie) {
    const result = {};
    for (const key of [
      'name', 'value', 'domain', 'path', 'secure', 'httpOnly', 'sameSite',
      'expirationDate', 'hostOnly', 'session',
    ]) {
      if (cookie[key] !== undefined) result[key] = cookie[key];
    }
    return result;
  }

  function parseImport(text) {
    const source = text.trim();
    if (!source) throw new Error('请输入要导入的内容。');

    try {
      const parsed = JSON.parse(source);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // Try Header String and Netscape formats below.
    }

    if (source.startsWith('# Netscape HTTP Cookie File') || /^[^\t]+\t(?:TRUE|FALSE)\t/.test(source)) {
      const cookies = [];
      for (const line of source.split(/\r?\n/)) {
        if (!line || line.startsWith('#')) continue;
        const columns = line.split('\t');
        if (columns.length < 7) continue;
        const [domain, , path, secure, expires, name, value] = columns;
        cookies.push({
          name,
          value,
          domain,
          path,
          secure: secure.toUpperCase() === 'TRUE',
          expirationDate: Number(expires) || undefined,
          sameSite: 'unspecified',
        });
      }
      if (cookies.length) return cookies;
    }

    const cookies = [];
    for (const part of source.split(';')) {
      const raw = part.trim();
      if (!raw) continue;
      const eq = raw.indexOf('=');
      if (eq <= 0) continue;
      cookies.push({ name: raw.slice(0, eq), value: raw.slice(eq + 1) });
    }
    if (!cookies.length) throw new Error('无法识别导入格式。');
    return cookies;
  }

  function setStatus(message, isError = false) {
    const status = ui.getElementById('ce-status');
    if (!status) return;
    status.textContent = message;
    status.classList.toggle('error', isError);
    status.classList.add('visible');
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => status.classList.remove('visible'), 3500);
  }

  async function refreshCookies() {
    setStatus('正在读取 Cookie...');
    try {
      currentCookies = await gmCookie('list', { url: location.href });
      if (!accountPrefixEdited) {
        const identity = getAccountIdentity(currentCookies, location.href);
        const input = ui.getElementById('ce-account-prefix');
        input.value = identity.account;
        input.title = `识别来源：${identity.source}`;
      }
      renderCookies();
      const source = ui.getElementById('ce-account-prefix').title;
      setStatus(`已读取 ${currentCookies.length} 条 Cookie${source ? `；${source}` : ''}`);
    } catch (error) {
      setStatus(error.message || String(error), true);
    }
  }

  function renderCookies() {
    const list = ui.getElementById('ce-list');
    const empty = ui.getElementById('ce-empty');
    const search = ui.getElementById('ce-search').value.trim().toLowerCase();
    list.replaceChildren();
    const filtered = currentCookies.filter(cookie => {
      if (!search) return true;
      return [cookie.name, cookie.value, cookie.domain, cookie.path]
        .some(value => String(value || '').toLowerCase().includes(search));
    });
    empty.hidden = filtered.length > 0;
    for (const cookie of filtered) {
      list.appendChild(createCookieRow(cookie));
    }
  }

  function createCookieRow(cookie) {
    const row = document.createElement('div');
    row.className = 'cookie-row';
    row._cookie = cookie;
    row.innerHTML = `
      <div class="row-head">
        <input class="name" type="text" aria-label="Cookie 名称" />
        <div class="row-actions">
          <button type="button" data-action="save">保存</button>
          <button type="button" class="danger" data-action="delete">删除</button>
        </div>
      </div>
      <textarea class="value" aria-label="Cookie 值" spellcheck="false"></textarea>
      <div class="fields">
        <label>域名<input class="domain" type="text" /></label>
        <label>路径<input class="path" type="text" /></label>
        <label>过期时间<input class="expires" type="datetime-local" /></label>
        <label>SameSite
          <select class="samesite">
            <option value="unspecified">默认</option>
            <option value="lax">Lax</option>
            <option value="strict">Strict</option>
            <option value="none">None</option>
          </select>
        </label>
        <label class="check"><input class="secure" type="checkbox" />Secure</label>
        <label class="check"><input class="httponly" type="checkbox" />HttpOnly</label>
      </div>
    `;
    row.querySelector('.name').value = cookie.name || '';
    row.querySelector('.value').value = cookie.value || '';
    row.querySelector('.domain').value = cookie.domain || location.hostname;
    row.querySelector('.path').value = cookie.path || '/';
    row.querySelector('.expires').value = toDateTimeLocal(cookie.expirationDate);
    row.querySelector('.samesite').value = cookie.sameSite || 'unspecified';
    row.querySelector('.secure').checked = Boolean(cookie.secure);
    row.querySelector('.httponly').checked = Boolean(cookie.httpOnly);
    return row;
  }

  function readCookieRow(row) {
    const original = row._cookie;
    const name = row.querySelector('.name').value.trim();
    if (!name) throw new Error('Cookie 名称不能为空。');
    const expires = row.querySelector('.expires').value;
    const cookie = {
      name,
      value: row.querySelector('.value').value,
      domain: row.querySelector('.domain').value.trim() || location.hostname,
      path: row.querySelector('.path').value.trim() || '/',
      secure: row.querySelector('.secure').checked,
      httpOnly: row.querySelector('.httponly').checked,
      sameSite: row.querySelector('.samesite').value,
    };
    if (expires) {
      const seconds = Math.floor(new Date(expires).getTime() / 1000);
      if (!Number.isFinite(seconds)) throw new Error('过期时间格式不正确。');
      cookie.expirationDate = seconds;
    }
    if (original && original.hostOnly && cookie.domain === original.domain) {
      cookie.domain = cookie.domain.replace(/^\./, '');
    }
    return cookie;
  }

  async function saveCookieRow(row) {
    try {
      const updated = readCookieRow(row);
      await gmCookie('set', updated);
      if (row._cookie && cookieIdentity(row._cookie) !== cookieIdentity(updated)) {
        await gmCookie('delete', { name: row._cookie.name, url: cookieUrl(row._cookie) });
      }
      row._cookie = updated;
      setStatus(`已保存 Cookie：${updated.name}`);
      await refreshCookies();
    } catch (error) {
      setStatus(error.message || String(error), true);
    }
  }

  async function deleteCookieRow(row) {
    const cookie = row._cookie;
    if (!cookie) {
      row.remove();
      return;
    }
    if (!confirm(`确定删除 Cookie「${cookie.name}」吗？`)) return;
    try {
      await gmCookie('delete', { name: cookie.name, url: cookieUrl(cookie) });
      setStatus(`已删除 Cookie：${cookie.name}`);
      await refreshCookies();
    } catch (error) {
      setStatus(error.message || String(error), true);
    }
  }

  function addCookieRow() {
    const cookie = {
      name: '',
      value: '',
      domain: location.hostname,
      path: '/',
      secure: location.protocol === 'https:',
      httpOnly: false,
      sameSite: 'lax',
    };
    const row = createCookieRow(cookie);
    row._cookie = null;
    ui.getElementById('ce-list').prepend(row);
    ui.getElementById('ce-empty').hidden = true;
    row.querySelector('.name').focus();
    row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function downloadTextFile(filename, content) {
    const blob = new Blob(['\ufeff', content], { type: 'text/plain;charset=utf-8' });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }

  function saveCookiesToTxt() {
    if (!currentCookies.length) {
      setStatus('当前站点没有可保存的 Cookie。', true);
      return;
    }
    const account = ui.getElementById('ce-account-prefix').value.trim();
    const filename = buildTxtFilename(currentCookies, location.href, new Date(), account);
    downloadTextFile(filename, createCookiesTxt(currentCookies));
    setStatus(`Cookie 已保存为 ${filename}`);
  }

  async function copyText(text, message) {
    try {
      if (typeof GM_setClipboard !== 'function') {
        throw new Error('当前脚本管理器不支持剪贴板 API。');
      }
      await GM_setClipboard(text);
      setStatus(message);
    } catch (error) {
      setStatus(error.message || String(error), true);
    }
  }

  async function importCookies() {
    const textarea = ui.getElementById('ce-import-text');
    try {
      const cookies = parseImport(textarea.value);
      for (const item of cookies) {
        const cookie = {
          name: String(item.name || '').trim(),
          value: String(item.value || ''),
          domain: item.domain || location.hostname,
          path: item.path || '/',
          secure: Boolean(item.secure),
          httpOnly: Boolean(item.httpOnly),
          sameSite: item.sameSite || 'unspecified',
        };
        if (!cookie.name) continue;
        if (item.expirationDate) {
          cookie.expirationDate = Number(item.expirationDate);
        }
        await gmCookie('set', cookie);
      }
      textarea.value = '';
      ui.getElementById('ce-import-area').hidden = true;
      setStatus(`已导入 ${cookies.length} 条 Cookie`);
      await refreshCookies();
    } catch (error) {
      setStatus(error.message || String(error), true);
    }
  }

  function openPanel() {
    const panel = ui.getElementById('ce-panel');
    panel.hidden = false;
    ui.getElementById('ce-launcher').hidden = true;
    refreshCookies();
  }

  function closePanel() {
    ui.getElementById('ce-panel').hidden = true;
    ui.getElementById('ce-launcher').hidden = false;
  }

  function buildUi() {
    if (document.getElementById(HOST_ID)) return;
    const host = document.createElement('div');
    host.id = HOST_ID;
    const shadow = host.attachShadow({ mode: 'open' });
    ui = shadow;
    shadow.innerHTML = `
      <style>
        :host { all: initial; }
        * { box-sizing: border-box; }
        .launcher, .panel {
          position: fixed; z-index: 2147483647; font-family: "Segoe UI", "Microsoft YaHei", sans-serif;
          color: #1f2937; font-size: 13px;
        }
        .launcher {
          right: 18px; bottom: 18px; border: 0; border-radius: 999px; padding: 0 18px; height: 44px;
          background: #2563eb; color: #fff; font-weight: 700; cursor: pointer;
          box-shadow: 0 8px 24px rgba(37, 99, 235, .35);
        }
        .launcher:hover { background: #1d4ed8; }
        .panel {
          right: 18px; bottom: 72px; width: min(780px, calc(100vw - 36px)); max-height: min(760px, calc(100vh - 96px));
          display: flex; flex-direction: column; overflow: hidden; border: 1px solid #d1d5db; border-radius: 14px;
          background: #fff; box-shadow: 0 18px 60px rgba(0, 0, 0, .24);
        }
        .panel[hidden], .launcher[hidden], [hidden] { display: none !important; }
        .head { display: flex; align-items: center; gap: 12px; padding: 14px 16px; border-bottom: 1px solid #e5e7eb; }
        .head h1 { margin: 0; font-size: 16px; }
        .head .domain { color: #6b7280; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; }
        .icon-button { border: 0; background: transparent; font-size: 22px; line-height: 1; cursor: pointer; color: #6b7280; }
        .toolbar { display: flex; flex-wrap: wrap; gap: 8px; padding: 12px 16px; border-bottom: 1px solid #e5e7eb; }
        button {
          border: 1px solid #d1d5db; border-radius: 7px; background: #f9fafb; color: #1f2937;
          padding: 7px 11px; font: inherit; cursor: pointer;
        }
        button:hover { background: #f3f4f6; }
        button.primary { background: #2563eb; border-color: #2563eb; color: #fff; }
        button.primary:hover { background: #1d4ed8; }
        button.danger { color: #dc2626; }
        .search { flex: 1; min-width: 160px; border: 1px solid #d1d5db; border-radius: 7px; padding: 7px 10px; font: inherit; }
        .account-field { display: flex; align-items: center; gap: 7px; color: #6b7280; white-space: nowrap; }
        .account-field input { width: 180px; border: 1px solid #d1d5db; border-radius: 7px; padding: 7px 10px; }
        .import-area { padding: 12px 16px; border-bottom: 1px solid #e5e7eb; background: #f9fafb; }
        .import-area textarea { width: 100%; min-height: 110px; resize: vertical; border: 1px solid #d1d5db; border-radius: 7px; padding: 8px; font: 12px/1.5 Consolas, monospace; }
        .import-actions { display: flex; gap: 8px; margin-top: 8px; }
        .list { flex: 1; overflow: auto; padding: 12px 16px; background: #f9fafb; }
        .cookie-row { background: #fff; border: 1px solid #e5e7eb; border-radius: 10px; padding: 12px; margin-bottom: 10px; }
        .row-head { display: flex; gap: 8px; align-items: center; margin-bottom: 8px; }
        .name { flex: 1; min-width: 120px; font-weight: 700; }
        .row-actions { display: flex; gap: 6px; }
        input, textarea, select { font: inherit; color: #1f2937; background: #fff; }
        .cookie-row input:not([type="checkbox"]), .cookie-row textarea, .cookie-row select {
          width: 100%; border: 1px solid #d1d5db; border-radius: 6px; padding: 6px 8px;
        }
        .value { min-height: 54px; resize: vertical; font: 12px/1.5 Consolas, monospace; }
        .fields { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-top: 8px; }
        .fields label { display: flex; flex-direction: column; gap: 4px; color: #6b7280; font-size: 12px; }
        .fields .check { flex-direction: row; align-items: center; align-self: end; min-height: 31px; color: #374151; }
        .empty { padding: 40px 16px; text-align: center; color: #6b7280; }
        .status {
          position: absolute; left: 50%; bottom: 16px; transform: translateX(-50%) translateY(12px);
          max-width: calc(100% - 32px); padding: 9px 14px; border-radius: 8px; background: #111827; color: #fff;
          opacity: 0; pointer-events: none; transition: .18s ease; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        }
        .status.visible { opacity: 1; transform: translateX(-50%) translateY(0); }
        .status.error { background: #b91c1c; }
        @media (max-width: 640px) {
          .fields { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .panel { right: 10px; bottom: 64px; width: calc(100vw - 20px); max-height: calc(100vh - 80px); }
          .launcher { right: 10px; bottom: 10px; }
        }
      </style>
      <button class="launcher" id="ce-launcher" type="button">Cookie</button>
      <section class="panel" id="ce-panel" hidden>
        <div class="head">
          <h1>Cookie-Editor</h1>
          <span class="version" id="ce-version"></span>
          <span class="domain"></span>
          <button class="icon-button" id="ce-close" type="button" aria-label="关闭">×</button>
        </div>
        <div class="toolbar">
          <button id="ce-refresh" type="button">刷新</button>
          <button id="ce-add" type="button">新增</button>
          <label class="account-field">账号前缀
            <input id="ce-account-prefix" type="text" maxlength="64" placeholder="自动识别，可手动修改" />
          </label>
          <button class="primary" id="ce-save-txt" type="button">保存 TXT</button>
          <button id="ce-copy" type="button">复制</button>
          <button id="ce-export-json" type="button">导出 JSON</button>
          <button id="ce-import" type="button">导入</button>
          <button id="ce-check-update" type="button">检查更新</button>
          <input class="search" id="ce-search" type="search" placeholder="搜索名称、值或域名" />
        </div>
        <div class="import-area" id="ce-import-area" hidden>
          <textarea id="ce-import-text" placeholder="支持 JSON、Header String、Netscape 格式" spellcheck="false"></textarea>
          <div class="import-actions">
            <button class="primary" id="ce-do-import" type="button">开始导入</button>
            <button id="ce-cancel-import" type="button">取消</button>
          </div>
        </div>
        <div class="list" id="ce-list"></div>
        <div class="empty" id="ce-empty" hidden>当前站点没有 Cookie。</div>
        <div class="status" id="ce-status" role="status"></div>
      </section>
    `;
    shadow.querySelector('.domain').textContent = location.hostname;
    const scriptVersion =
      (typeof GM_info !== 'undefined' && GM_info.script && GM_info.script.version) ||
      '1.13.0.8';
    shadow.querySelector('#ce-version').textContent = 'v' + scriptVersion;
    shadow.querySelector('#ce-launcher').addEventListener('click', openPanel);
    shadow.querySelector('#ce-close').addEventListener('click', closePanel);
    shadow.querySelector('#ce-refresh').addEventListener('click', refreshCookies);
    shadow.querySelector('#ce-add').addEventListener('click', addCookieRow);
    shadow.querySelector('#ce-account-prefix').addEventListener('input', event => {
      accountPrefixEdited = true;
      event.target.value = event.target.value.replace(/[<>:"/\\|?*]/g, '_');
    });
    shadow.querySelector('#ce-save-txt').addEventListener('click', saveCookiesToTxt);
    shadow.querySelector('#ce-copy').addEventListener('click', () => {
      copyText(createCookiesTxt(currentCookies), 'Cookie 已复制到剪贴板');
    });
    shadow.querySelector('#ce-export-json').addEventListener('click', () => {
      const json = JSON.stringify(currentCookies.map(cleanCookieForExport), null, 2);
      copyText(json, 'JSON 已复制到剪贴板');
    });
    shadow.querySelector('#ce-import').addEventListener('click', () => {
      const area = shadow.querySelector('#ce-import-area');
      area.hidden = !area.hidden;
      if (!area.hidden) shadow.querySelector('#ce-import-text').focus();
    });
    shadow.querySelector('#ce-cancel-import').addEventListener('click', () => {
      shadow.querySelector('#ce-import-area').hidden = true;
    });
    shadow.querySelector('#ce-do-import').addEventListener('click', importCookies);

    shadow.querySelector('#ce-check-update').addEventListener('click', async event => {
      const button = event.currentTarget;
      button.textContent = '检查中…';
      try {
        const url =
          'https://raw.githubusercontent.com/djkyc/browser-plug-in/main/userscripts/cookie-editor/cookie-editor.user.js?t=' +
          Date.now();
        const text = await (await fetch(url, { cache: 'no-store' })).text();
        const latest = (text.match(/@version\s+([0-9.]+)/) || [])[1] || '';
        const compare = (a, b) => {
          const pa = a.split('.').map(Number);
          const pb = b.split('.').map(Number);
          for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
            if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
          }
          return 0;
        };
        if (latest && compare(latest, scriptVersion) > 0) {
          button.textContent = `有新版 v${latest}，点此更新`;
          button.onclick = () => window.open(url.split('?')[0]);
          setStatus(`有新版 v${latest}，点检查更新按钮安装`);
        } else {
          button.textContent = '已是最新版';
          setStatus(`已是最新版 v${scriptVersion}`);
        }
      } catch (error) {
        button.textContent = '检查更新';
        setStatus('检查更新失败，请稍后再试', true);
      }
    });
    shadow.querySelector('#ce-search').addEventListener('input', renderCookies);
    shadow.querySelector('#ce-list').addEventListener('click', event => {
      const button = event.target.closest('button[data-action]');
      if (!button) return;
      const row = button.closest('.cookie-row');
      if (button.dataset.action === 'save') saveCookieRow(row);
      if (button.dataset.action === 'delete') deleteCookieRow(row);
    });
    document.documentElement.appendChild(host);
  }

  buildUi();
  if (typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('打开 Cookie-Editor', openPanel);
  }
})();
