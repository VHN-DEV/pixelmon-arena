import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyFirebaseToken } from './firebase-auth.js';

const PROJECT_ID = 'pixelmon-arena';
const NOW = Date.UTC(2026, 11, 11, 12, 0, 0);
const nowSeconds = Math.floor(NOW / 1000);
const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
const keys = await crypto.subtle.generateKey({ ...algorithm, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['sign', 'verify']);
const otherKeys = await crypto.subtle.generateKey({ ...algorithm, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['sign', 'verify']);

const encode = (value) => Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url');

async function signToken(claims, { privateKey = keys.privateKey, kid = 'key-1' } = {}) {
  const body = `${encode({ alg: 'RS256', kid, typ: 'JWT' })}.${encode({
    aud: PROJECT_ID, iss: `https://securetoken.google.com/${PROJECT_ID}`, sub: 'user-123',
    iat: nowSeconds - 10, auth_time: nowSeconds - 10, exp: nowSeconds + 3600, ...claims,
  })}`;
  const signature = await crypto.subtle.sign(algorithm, privateKey, new TextEncoder().encode(body));
  return `${body}.${Buffer.from(signature).toString('base64url')}`;
}

const verify = (token) => verifyFirebaseToken(token, { projectId: PROJECT_ID, now: NOW, findKey: async (kid) => (kid === 'key-1' ? keys.publicKey : null) });

test('accepts a token Google signed for this project and returns the user id', async () => {
  assert.equal(await verify(await signToken({})), 'user-123');
});

test('rejects tokens for another project, expired ones and ones without a user', async () => {
  await assert.rejects(verify(await signToken({ aud: 'someone-else' })), /another project/);
  await assert.rejects(verify(await signToken({ exp: nowSeconds - 1 })), /expired/);
  await assert.rejects(verify(await signToken({ iat: nowSeconds + 3600 })), /future/);
  await assert.rejects(verify(await signToken({ sub: '' })), /user id/);
});

test('rejects forged signatures, unknown keys and garbage', async () => {
  await assert.rejects(verify(await signToken({}, { privateKey: otherKeys.privateKey })), /signature/);
  await assert.rejects(verify(await signToken({}, { kid: 'key-9' })), /unknown key/);
  const [header, , signature] = (await signToken({})).split('.');
  await assert.rejects(verify(`${header}.${encode({ sub: 'admin', aud: PROJECT_ID })}.${signature}`), /signature/);
  await assert.rejects(verify('not-a-token'), /not a JWT/);
  await assert.rejects(verify(null), /missing/);
});
