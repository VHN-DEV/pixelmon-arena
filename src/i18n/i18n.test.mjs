import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { translate } from './translate.js';
import VI from './vi.js';

const SOURCE_ROOT = fileURLToPath(new URL('..', import.meta.url));

test('translate falls back to English and fills {params}', () => {
  const dictionary = { 'Talk to {name}': 'Nói chuyện với {name}' };
  assert.equal(translate(dictionary, 'Talk to {name}', { name: 'Brock' }), 'Nói chuyện với Brock');
  assert.equal(translate(dictionary, 'Party'), 'Party');
  assert.equal(translate(undefined, '{count} left', { count: 2 }), '2 left');
  assert.equal(translate(dictionary, 'Talk to {name}', {}), 'Nói chuyện với {name}');
});

function listSourceFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return listSourceFiles(path);
    return entry.name.endsWith('.js') ? [path] : [];
  });
}

// Mọi PG.t('...') trong code: khóa phải là chuỗi cố định để tra được từ điển
function findTranslationCalls() {
  const calls = [];
  const callPattern = /PG\.t\(\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|`((?:[^`\\]|\\.)*)`)/g;
  // bỏ qua chính thư mục i18n: chú thích ở đó có ví dụ PG.t(...)
  const files = listSourceFiles(SOURCE_ROOT).filter((file) => !relative(SOURCE_ROOT, file).startsWith('i18n'));
  for (const file of files) {
    const source = readFileSync(file, 'utf8');
    for (const match of source.matchAll(callPattern)) {
      const rawKey = match[1] ?? match[2] ?? match[3];
      const line = source.slice(0, match.index).split('\n').length;
      calls.push({
        key: rawKey.replace(/\\(.)/g, '$1'),
        isTemplate: match[3] !== undefined && rawKey.includes('${'),
        where: `${relative(SOURCE_ROOT, file)}:${line}`,
      });
    }
  }
  return calls;
}

const placeholdersOf = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();

test('every PG.t text has a Vietnamese translation with the same {params}', () => {
  const calls = findTranslationCalls();
  assert.ok(calls.length > 0, 'no PG.t calls found');
  const templates = calls.filter((call) => call.isTemplate).map((call) => call.where);
  assert.deepEqual(templates, [], 'PG.t needs a fixed text with {params}, not a ${} template');
  const missing = [...new Set(calls.filter((call) => !(call.key in VI)).map((call) => `${call.where}  ${call.key}`))];
  assert.deepEqual(missing, [], 'missing Vietnamese translations');
  for (const [english, vietnamese] of Object.entries(VI)) {
    assert.deepEqual(placeholdersOf(vietnamese), placeholdersOf(english), `params differ for: ${english}`);
  }
});
