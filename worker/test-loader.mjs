// Chỉ dùng trong test (social-hub.test.mjs): Node không có module 'cloudflare:workers', và test không có token Google thật.
// Hook này đổi hai module đó sang bản giả: DurableObject chỉ giữ ctx / env, token "test:<uid>" là đăng nhập của uid đó.
const STUBS = {
  'cloudflare:workers': 'export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }',
  './firebase-auth.js': `export async function verifyFirebaseToken(token) {
    if (typeof token === 'string' && token.startsWith('test:')) return token.slice(5);
    throw new Error('Token rejected');
  }
  export function findGoogleSigningKey() { return null; }`,
};

export async function resolve(specifier, context, nextResolve) {
  if (Object.hasOwn(STUBS, specifier) && (specifier !== './firebase-auth.js' || context.parentURL.endsWith('/social-hub.js'))) {
    return { url: `stub:${specifier}`, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
  if (url.startsWith('stub:')) return { format: 'module', source: STUBS[url.slice('stub:'.length)], shortCircuit: true };
  return nextLoad(url, context);
}
