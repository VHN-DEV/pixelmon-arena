import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chooseSyncAction } from './sync-decision.js';

test('chưa có bản nào hoặc chỉ một phía có bản lưu', () => {
  assert.equal(chooseSyncAction(null, null, null), 'none');
  assert.equal(chooseSyncAction(100, null, null), 'upload');
  assert.equal(chooseSyncAction(null, 100, null), 'download');
});

test('hai phía giống nhau thì không làm gì', () => {
  assert.equal(chooseSyncAction(100, 100, null), 'none');
  assert.equal(chooseSyncAction(100, 100, 50), 'none');
});

test('chỉ một phía đổi kể từ lần đồng bộ trước', () => {
  assert.equal(chooseSyncAction(200, 100, 100), 'upload');
  assert.equal(chooseSyncAction(100, 200, 100), 'download');
});

test('cả hai phía cùng đổi, hoặc máy chưa từng đồng bộ, thì hỏi người chơi', () => {
  assert.equal(chooseSyncAction(200, 300, 100), 'ask');
  assert.equal(chooseSyncAction(200, 300, null), 'ask');
  // bản lưu cũ chưa có savedAt được tính là 0
  assert.equal(chooseSyncAction(0, 300, null), 'ask');
});
