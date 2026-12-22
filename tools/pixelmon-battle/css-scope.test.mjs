import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scopeForShadowRoot, scopeSelector } from './css-scope.mjs';

test('html, :root và body trong bộ chọn đổi sang khung thay thế', () => {
  assert.equal(scopeSelector('html[data-look=broadcast] body .move'), '.pb-html[data-look=broadcast] .pb-body .move');
  assert.equal(scopeSelector(':root'), '.pb-html');
  assert.equal(scopeSelector('body.myfight[data-screen=battle] #bench, .x>body'), '.pb-body.myfight[data-screen=battle] #bench, .x>.pb-body');
  // tên lớp hay id có chữ body/html thì giữ nguyên
  assert.equal(scopeSelector('.tbody #body .html-x tbody'), '.tbody #body .html-x tbody');
});

test('chỉ đổi bộ chọn, không đổi khai báo, chuỗi hay khung hình động', () => {
  const css = ':root{--a:1}\nbody .x{content:"body {"; grid-area: body}\n@media (max-width:700px){body.myfight .m{color:red}}\n@keyframes body{from{opacity:0}to{opacity:1}}';
  const { css: out, fontFaces } = scopeForShadowRoot(css);
  assert.equal(out, '.pb-html{--a:1}\n.pb-body .x{content:"body {"; grid-area: body}\n@media (max-width:700px){.pb-body.myfight .m{color:red}}\n@keyframes body{from{opacity:0}to{opacity:1}}');
  assert.equal(fontFaces, '');
});

test('chú thích đứng trước @media hay @font-face không làm sót bộ chọn bên trong', () => {
  const { css, fontFaces } = scopeForShadowRoot('/* phone */\n@media (max-width:700px){body .a{b:c}}\n/* font */\n@font-face{src:url(x)}');
  assert.equal(css, '/* phone */\n@media (max-width:700px){.pb-body .a{b:c}}');
  assert.equal(fontFaces, '\n/* font */\n@font-face{src:url(x)}');
});

test('@font-face được tách ra khỏi CSS của shadow root', () => {
  const { css, fontFaces } = scopeForShadowRoot("@font-face { font-family: 'Pixel'; src: url(pb/a.ttf); }\n.a{b:c}");
  assert.equal(css, '\n.a{b:c}');
  assert.equal(fontFaces, "@font-face { font-family: 'Pixel'; src: url(pb/a.ttf); }");
});
