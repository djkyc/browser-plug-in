// 汉化版在线更新检查：读仓库里本插件文件夹的 version.json 比对版号。
// 仓库是 djkyc/browser-plug-in，插件统一放在 plugins/ 下，每个插件读自己那份。
const DIRECT_UPDATE_JSON_URL =
  'https://raw.githubusercontent.com/djkyc/browser-plug-in/main/plugins/cookie-editor/version.json';
const ACCELERATED_UPDATE_JSON_URL =
  'https://ghfast.top/https://raw.githubusercontent.com/djkyc/browser-plug-in/main/plugins/cookie-editor/version.json';

export const UPDATE_JSON_URL = ACCELERATED_UPDATE_JSON_URL;

function compareVersion(a, b) {
  const pa = String(a).split('.').map(n => parseInt(n, 10) || 0);
  const pb = String(b).split('.').map(n => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) {
      return diff;
    }
  }
  return 0;
}

/**
 * 检查汉化版有没有新版。
 * @return {Promise<{current: string, latest: string, url: string,
 *   download: string, hasUpdate: boolean}>}
 */
export async function checkForUpdate() {
  const current = chrome.runtime.getManifest().version;
  let best = null;
  let lastError;

  // 加速和直连都查，取版号最高的，避免加速缓存旧版号误报已是最新
  for (const baseUrl of [ACCELERATED_UPDATE_JSON_URL, DIRECT_UPDATE_JSON_URL]) {
    try {
      const res = await fetch(baseUrl + '?t=' + Date.now(), {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });
      if (!res.ok) {
        throw new Error('version.json 返回 ' + res.status);
      }
      const data = await res.json();
      if (!best || compareVersion(data.version, best.version) > 0) {
        best = data;
      }
    } catch (error) {
      lastError = error;
    }
  }

  if (!best) {
    throw lastError;
  }
  return {
    current,
    latest: best.version,
    url: best.url,
    download: best.download
      ? 'https://ghfast.top/' + best.download
      : best.download,
    downloadDirect: best.download,
    hasUpdate: compareVersion(best.version, current) > 0,
  };
}
