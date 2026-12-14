/**
 * Helpers for exporting cookies to a locally downloaded text file.
 */

const COMMON_SUBDOMAINS = new Set([
  'www',
  'app',
  'apps',
  'mail',
  'web',
  'account',
  'accounts',
  'auth',
  'login',
  'm',
]);

function normalizeKey(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function scoreAccountKey(key) {
  const normalized = normalizeKey(key);
  if (!normalized) {
    return 0;
  }
  if (normalized.includes('email')) {
    return 100;
  }
  if (normalized.includes('username') || normalized.includes('loginname')) {
    return 95;
  }
  if (normalized.includes('nickname')) {
    return 90;
  }
  if (normalized.endsWith('user')) {
    return 86;
  }
  if (normalized.includes('accountname')) {
    return 88;
  }
  if (normalized === 'account' || normalized === 'user') {
    return 85;
  }
  if (normalized === 'login') {
    return 75;
  }
  if (normalized === 'name' || normalized === 'nick') {
    return 60;
  }
  if (normalized === 'userid' || normalized === 'uid') {
    return 50;
  }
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
  if (emailMatch) {
    return emailMatch[0].split('@')[0];
  }
  if (
    decoded.length >= 2 &&
    decoded.length <= 64 &&
    /^[A-Za-z0-9._@+\-\u4e00-\u9fa5]+$/.test(decoded)
  ) {
    return decoded;
  }
  return '';
}

function objectAccount(value) {
  if (!value || typeof value !== 'object') {
    return '';
  }

  const candidates = [];
  for (const [key, nestedValue] of Object.entries(value)) {
    const score = scoreAccountKey(key);
    if (score > 0) {
      candidates.push({ score, value: nestedValue });
    }
  }
  candidates.sort((a, b) => b.score - a.score);

  for (const candidate of candidates) {
    if (typeof candidate.value === 'string' || typeof candidate.value === 'number') {
      const account = scalarAccount(candidate.value);
      if (account) {
        return account;
      }
    }
  }
  return '';
}

function accountFromValue(value) {
  const decoded = decodeValue(value);
  const directAccount = scalarAccount(decoded);
  if (directAccount && !decoded.startsWith('{') && !decoded.startsWith('[')) {
    return directAccount;
  }

  if (decoded.startsWith('{') || decoded.startsWith('[')) {
    try {
      const parsed = JSON.parse(decoded);
      const account = objectAccount(parsed);
      if (account) {
        return account;
      }
    } catch {
      // Fall through to the email search for malformed JSON-like values.
    }
  }

  const emailMatch = decoded.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  if (emailMatch) {
    return emailMatch[0].split('@')[0];
  }

  const parts = decoded.split('.');
  if (parts.length === 3) {
    try {
      const payload = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = payload.padEnd(Math.ceil(payload.length / 4) * 4, '=');
      const parsed = JSON.parse(atob(padded));
      return objectAccount(parsed);
    } catch {
      // Not a JWT or not JSON after decoding.
    }
  }

  return '';
}

function domainPrefix(url) {
  try {
    const hostname = new URL(url).hostname.replace(/^\[|\]$/g, '');
    if (!hostname || /^\d+(?:\.\d+){3}$/.test(hostname)) {
      return 'cookies';
    }
    const labels = hostname.split('.').filter(Boolean);
    if (labels.length <= 1) {
      return sanitizeFilePart(labels[0] || 'cookies');
    }
    const first = labels[0].toLowerCase();
    const selected = COMMON_SUBDOMAINS.has(first) && labels.length > 1
      ? labels[1]
      : labels[0];
    return sanitizeFilePart(selected, 'cookies');
  } catch {
    return 'cookies';
  }
}

/**
 * Finds a readable account prefix from cookies, falling back to the site name.
 * @param {object[]} cookies Raw cookie objects.
 * @param {string} url Current tab URL.
 * @return {string} Filename-safe account prefix.
 */
export function getAccountPrefix(cookies, url) {
  const candidates = cookies
    .map(cookie => ({ cookie, score: scoreAccountKey(cookie.name) }))
    .filter(candidate => candidate.score > 0)
    .sort((a, b) => b.score - a.score);

  for (const candidate of candidates) {
    const account = accountFromValue(candidate.cookie.value);
    if (account) {
      return sanitizeFilePart(account);
    }
  }
  return domainPrefix(url);
}

function pad(value) {
  return String(value).padStart(2, '0');
}

/**
 * Builds a filename such as account_20261214-140306.txt.
 * @param {object[]} cookies Raw cookie objects.
 * @param {string} url Current tab URL.
 * @param {Date} date Timestamp source.
 * @return {string} Download filename.
 */
export function buildTxtFilename(cookies, url, date = new Date()) {
  const account = getAccountPrefix(cookies, url);
  const timestamp = [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
  ].join('') + '-' + [
    pad(date.getHours()),
    pad(date.getMinutes()),
    pad(date.getSeconds()),
  ].join('');
  return `${account}_${timestamp}.txt`;
}

/**
 * Creates a reusable Header String representation of cookies.
 * @param {object[]} cookies Raw cookie objects.
 * @return {string} Cookie text.
 */
export function createCookiesTxt(cookies) {
  return cookies.map(cookie => `${cookie.name}=${cookie.value}`).join(';\n');
}

/**
 * Downloads text as a UTF-8 file.
 * @param {string} filename Download filename.
 * @param {string} content Text content.
 * @return {string} The filename used for the download.
 */
export function downloadTextFile(filename, content) {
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
  return filename;
}
