import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.PG = { lang: 'vi', TYPES: { electric: { name: 'Điện' }, fire: { name: 'Lửa' } } };
const { translateEngineText, vietnameseFontOf, attachEngineText } = await import('./pb-text.js');

test('fixed lines, type labels and stat chips are translated', () => {
  assert.equal(translateEngineText('FIGHT!'), 'CHIẾN!');
  assert.equal(translateEngineText('SUPER EFFECTIVE!'), 'RẤT HIỆU QUẢ!');
  assert.equal(translateEngineText('ELECTRIC'), 'ĐIỆN');
  assert.equal(translateEngineText('SPE-1'), 'TỐC-1');
  assert.equal(translateEngineText('ATK+2'), 'CÔNG+2');
  assert.equal(translateEngineText('Gotcha!'), 'Bắt được rồi!');
});

test('lines with names keep the names in English', () => {
  assert.equal(translateEngineText('PIKACHU FAINTED!'), 'PIKACHU ĐÃ GỤC!');
  assert.equal(translateEngineText('Go, Charizard!'), 'Charizard, lên nào!');
  assert.equal(translateEngineText('TESTER\'S LAST POKÉMON!'), 'POKÉMON CUỐI CỦA TESTER!');
  assert.equal(translateEngineText('SNORLAX IS TRAPPED IN THE FIRE!'), 'SNORLAX BỊ KẸT TRONG LỬA!');
  assert.equal(translateEngineText('KNOCKED OFF SNORLAX\'S LEFTOVERS!'), 'ĐÃ HẤT RƠI LEFTOVERS CỦA SNORLAX!');
  assert.equal(translateEngineText('Mew was caught!'), 'Đã bắt được Mew!');
});

test('stat changes put the stats first, with or without an owner', () => {
  assert.equal(translateEngineText('SNORLAX\'S SPEED HARSHLY FELL!'), 'TỐC ĐỘ CỦA SNORLAX GIẢM MẠNH!');
  assert.equal(translateEngineText('ATK, SP. ATK & SPEED ROSE SHARPLY!'), 'TẤN CÔNG, TẤN CÔNG ĐB VÀ TỐC ĐỘ TĂNG MẠNH!');
  assert.equal(translateEngineText('MR. MIME\'S DEF. & SP. DEF. FELL!'), 'PHÒNG THỦ VÀ PHÒNG THỦ ĐB CỦA MR. MIME GIẢM!');
  assert.equal(translateEngineText('ATTACK FELL'), 'TẤN CÔNG GIẢM');
  assert.equal(translateEngineText('PIKACHU\'S STATS ALL ROSE!'), 'MỌI CHỈ SỐ CỦA PIKACHU ĐỀU TĂNG!');
});

test('names, moves, numbers and the clock are left alone', () => {
  for (const text of ['PIKACHU', 'THUNDERBOLT!', 'Flare Blitz!', '0:05', '98%', '1171', 'VS', 'LV. 20']) {
    assert.equal(translateEngineText(text), null, text);
  }
});

test('big text switches to Nunito and pixel text to Jersey 10, keeping style, weight and size', () => {
  assert.equal(vietnameseFontOf('italic 800 26px "Barlow Condensed", Rubik, sans-serif'), 'italic 800 26px Nunito, sans-serif');
  assert.equal(vietnameseFontOf('italic 900 48px Rubik'), 'italic 900 48px Nunito, sans-serif');
  assert.equal(vietnameseFontOf('12px Pixel'), '12px "Jersey 10", sans-serif');
});

test('the canvas draws and measures the Vietnamese line in the new font, then puts the font back', () => {
  const calls = [];
  const ctx = {
    font: 'italic 900 40px Rubik',
    fillText(text) { calls.push(['fill', text, this.font]); },
    strokeText(text) { calls.push(['stroke', text, this.font]); },
    measureText(text) { calls.push(['measure', text, this.font]); return { width: text.length }; },
  };
  attachEngineText(ctx);
  assert.equal(ctx.measureText('FIGHT!').width, 'CHIẾN!'.length);
  ctx.fillText('FIGHT!', 0, 0);
  ctx.fillText('PIKACHU', 0, 0);
  ctx.strokeText('Bạn', 0, 0);   // tên người chơi có dấu: giữ chữ, đổi font
  assert.deepEqual(calls, [
    ['measure', 'CHIẾN!', 'italic 900 40px Nunito, sans-serif'],
    ['fill', 'CHIẾN!', 'italic 900 40px Nunito, sans-serif'],
    ['fill', 'PIKACHU', 'italic 900 40px Rubik'],
    ['stroke', 'Bạn', 'italic 900 40px Nunito, sans-serif'],
  ]);
  assert.equal(ctx.font, 'italic 900 40px Rubik');
});
