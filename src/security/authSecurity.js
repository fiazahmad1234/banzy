// CSRF token + SHA-256 password hashing utilities
export function issueCsrfToken() {
  const existing = sessionStorage.getItem('benzy_csrf');
  if (existing) return existing;
  const arr = new Uint8Array(32);
  crypto.getRandomValues(arr);
  const token = Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
  sessionStorage.setItem('benzy_csrf', token);
  return token;
}

export function validateCsrfToken(token) {
  const expected = sessionStorage.getItem('benzy_csrf');
  return Boolean(token && expected && token === expected);
}

export async function sha256Hex(plainText) {
  const data = new TextEncoder().encode(plainText);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}