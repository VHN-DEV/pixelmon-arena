// Xác minh ID token của Firebase Auth (người chơi đăng nhập Google trong game) ngay trên Worker, không cần khoá bí mật:
// token do Google ký bằng RS256, khoá công khai lấy từ địa chỉ công khai của Google.
// Theo hướng dẫn "Verify ID tokens using a third-party JWT library" của Firebase.

const GOOGLE_KEYS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const SIGNATURE_ALGORITHM = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
const MAX_TOKEN_LENGTH = 4096;          // ID token thật chỉ khoảng 1 KB
const CLOCK_SKEW_SECONDS = 60;          // đồng hồ máy chủ Google và Cloudflare có thể lệch nhau chút ít
const DEFAULT_KEYS_MAX_AGE_SECONDS = 3600;
const MAX_UID_LENGTH = 128;

let googleKeys = { byId: new Map(), expiresAt: 0 };

function decodeBase64Url(text) {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4)), (char) => char.charCodeAt(0));
}

function decodeJsonPart(part) {
  try {
    return JSON.parse(new TextDecoder().decode(decodeBase64Url(part)));
  } catch (error) {
    throw new Error(`Token part is not valid JSON: ${error.message}`);
  }
}

// Khoá công khai Google đang dùng để ký token, theo kid. Chỉ tải lại khi bộ đã lưu hết hạn (theo Cache-Control của Google),
// để token giả mang kid lạ không làm Worker tải lại liên tục.
export async function findGoogleSigningKey(keyId) {
  if (Date.now() >= googleKeys.expiresAt) {
    const response = await fetch(GOOGLE_KEYS_URL);
    if (!response.ok) throw new Error(`Google signing keys unavailable (HTTP ${response.status}).`);
    const { keys } = await response.json();
    const maxAge = Number((response.headers.get('Cache-Control') || '').match(/max-age=(\d+)/)?.[1] || DEFAULT_KEYS_MAX_AGE_SECONDS);
    const byId = new Map();
    for (const jwk of keys) byId.set(jwk.kid, await crypto.subtle.importKey('jwk', jwk, SIGNATURE_ALGORITHM, false, ['verify']));
    googleKeys = { byId, expiresAt: Date.now() + maxAge * 1000 };
  }
  return googleKeys.byId.get(keyId) || null;
}

// Trả về uid của người chơi nếu token hợp lệ, không thì ném lỗi.
// findKey(kid) -> CryptoKey | null: khoá công khai (test truyền khoá tự tạo vào đây).
export async function verifyFirebaseToken(token, { projectId, findKey, now = Date.now() }) {
  if (typeof token !== 'string' || token.length > MAX_TOKEN_LENGTH) throw new Error('Token missing or too long.');
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('Token is not a JWT.');
  const header = decodeJsonPart(parts[0]), payload = decodeJsonPart(parts[1]);
  if (header.alg !== 'RS256' || typeof header.kid !== 'string') throw new Error('Token is not signed with RS256.');
  const key = await findKey(header.kid);
  if (!key) throw new Error('Token signed with an unknown key.');
  const signed = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
  if (!(await crypto.subtle.verify(SIGNATURE_ALGORITHM, key, decodeBase64Url(parts[2]), signed))) throw new Error('Token signature is invalid.');
  const nowSeconds = Math.floor(now / 1000);
  if (payload.aud !== projectId || payload.iss !== `https://securetoken.google.com/${projectId}`) throw new Error('Token is for another project.');
  if (!(payload.exp > nowSeconds)) throw new Error('Token has expired.');
  if (!(payload.iat <= nowSeconds + CLOCK_SKEW_SECONDS) || !(payload.auth_time <= nowSeconds + CLOCK_SKEW_SECONDS)) throw new Error('Token is from the future.');
  if (typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > MAX_UID_LENGTH) throw new Error('Token has no valid user id.');
  return payload.sub;
}
