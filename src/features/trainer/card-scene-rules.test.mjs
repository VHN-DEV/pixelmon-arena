import test from 'node:test';
import assert from 'node:assert/strict';
import { findCardSceneLayout, findFigureShape, HEAD_SHARE, MIN_SCENE_SCALE, TOP_MARGIN_SHARE } from './card-scene-rules.js';
import { findMapHeightRatio } from '../pokemon/size-rules.js';

// ảnh 100 x 100 vẽ bằng các hình chữ nhật có màu [left, top, right, bottom] (px, không gồm right và bottom)
const IMAGE_SIZE = 100;
const drawFigure = (rects) => findFigureShape((x, y) => rects.some(([left, top, right, bottom]) => x >= left && x < right && y >= top && y < bottom), IMAGE_SIZE, IMAGE_SIZE);

// cảnh trên điện thoại 360px: ảnh Ash 80px phóng 2 lần, hình Ash chiếm ô 24–52 ngang và 13–76 dọc
const PHONE_SCENE = {
  sceneWidth: 298, sceneHeight: 199, trainerBottom: 14, trainerWidth: 160, trainerHeight: 160,
  trainerFigure: { left: 24 / 80, right: 53 / 80, top: 13 / 80, bottom: 77 / 80 },
};
// Pokémon dáng đứng (Pikachu), dáng ngang kín cả bề ngang (Garchomp xoè tay), và rắn đá khổng lồ đầu ở trên bên trái (Onix)
const UPRIGHT_FIGURE = drawFigure([[20, 2, 80, 97]]);
const WIDE_FIGURE = drawFigure([[0, 30, 100, 97]]);
const ONIX_FIGURE = drawFigure([[5, 5, 45, 35], [40, 30, 95, 97]]);

const trainerFigureHeight = (layout) => (PHONE_SCENE.trainerFigure.bottom - PHONE_SCENE.trainerFigure.top) * layout.trainerWidth;
const partnerFigureHeight = (layout, figure) => (figure.bottom - figure.top) * layout.partnerSize;
const trainerFeet = (layout, scene = PHONE_SCENE) => scene.trainerBottom + (1 - PHONE_SCENE.trainerFigure.bottom) * layout.trainerWidth;
const partnerFeet = (layout, figure) => layout.partnerBottom + (1 - figure.bottom) * layout.partnerSize;
const trainerFigureLeft = (layout) => layout.trainerLeft + PHONE_SCENE.trainerFigure.left * layout.trainerWidth;
const trainerFigureRight = (layout) => layout.trainerLeft + PHONE_SCENE.trainerFigure.right * layout.trainerWidth;
const partnerFigureLeft = (layout, figure) => layout.partnerLeft + figure.left * layout.partnerSize;
const partnerFigureRight = (layout, figure) => layout.partnerLeft + figure.right * layout.partnerSize;
const close = (actual, expected, tolerance = 0.5) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not ${expected}`);

// điểm có màu thuộc phần đầu Pokémon nằm sau hình HLV (cảnh tính từ đáy lên)
function headPixelsBehindTrainer(layout, rects, scene = PHONE_SCENE) {
  const figure = drawFigure(rects);
  const headEnd = (figure.top + (figure.bottom - figure.top) * HEAD_SHARE) * IMAGE_SIZE;
  const trainerTop = trainerFeet(layout, scene) + trainerFigureHeight(layout);
  let count = 0;
  for (const [left, top, right, bottom] of rects) {
    for (let y = top; y < Math.min(bottom, headEnd); y++) {
      for (let x = left; x < right; x++) {
        const sceneX = layout.partnerLeft + ((x + 0.5) / IMAGE_SIZE) * layout.partnerSize;
        const sceneY = layout.partnerBottom + layout.partnerSize - ((y + 0.5) / IMAGE_SIZE) * layout.partnerSize;
        if (sceneX > trainerFigureLeft(layout) && sceneX < trainerFigureRight(layout) && sceneY < trainerTop) count++;
      }
    }
  }
  return count;
}

test('a figure is measured from its coloured pixels, with the bottom of its head in each column', () => {
  assert.equal(drawFigure([]), null);
  assert.deepEqual({ ...ONIX_FIGURE, headBottoms: undefined }, { left: 0.05, right: 0.95, top: 0.05, bottom: 0.97, headBottoms: undefined });
  // phần đầu là 40% phía trên của hình: hàng 5 tới hàng 42
  assert.equal(ONIX_FIGURE.headBottoms[10], 0.35);   // cột chỉ có đầu: đáy đầu
  assert.equal(ONIX_FIGURE.headBottoms[70], 0.42);   // cột thân: thân lọt vào phần đầu tới hết phần đầu
  assert.equal(ONIX_FIGURE.headBottoms[2], -1);      // cột trống
});

test('a small partner stands right beside the trainer, on the same floor, at its real height', () => {
  const layout = findCardSceneLayout({ ...PHONE_SCENE, partnerFigure: UPRIGHT_FIGURE, heightRatio: findMapHeightRatio(0.4) });
  assert.equal(layout.isPartnerBehind, false);
  assert.equal(layout.scale, 1);
  close(partnerFigureHeight(layout, UPRIGHT_FIGURE), trainerFigureHeight(layout) * findMapHeightRatio(0.4));   // Pikachu: about a third of the trainer
  close(partnerFeet(layout, UPRIGHT_FIGURE), trainerFeet(layout));
  const gap = partnerFigureLeft(layout, UPRIGHT_FIGURE) - trainerFigureRight(layout);
  assert.ok(gap <= 0 && gap > -10, `the two should just touch, gap ${gap}`);
  // the pair is centred in the scene
  close(trainerFigureLeft(layout), PHONE_SCENE.sceneWidth - partnerFigureRight(layout, UPRIGHT_FIGURE), 1);
});

test('a partner a little taller than the trainer stands behind, further back, and the trainer does not cover its head', () => {
  const layout = findCardSceneLayout({ ...PHONE_SCENE, partnerFigure: WIDE_FIGURE, heightRatio: findMapHeightRatio(1.9) });   // Garchomp
  assert.equal(layout.isPartnerBehind, true);
  assert.ok(partnerFeet(layout, WIDE_FIGURE) > trainerFeet(layout), 'its feet are further back on the floor');
  assert.ok(partnerFigureHeight(layout, WIDE_FIGURE) > trainerFigureHeight(layout), 'it is taller than the trainer');
  close(partnerFigureLeft(layout, WIDE_FIGURE), trainerFigureRight(layout), 1);   // its head runs all the way across, so the two only touch
  assert.equal(headPixelsBehindTrainer(layout, [[0, 30, 100, 97]]), 0);
});

test('the trainer steps in front of a big partner\'s body, below its head, as if it were watching over them', () => {
  const rects = [[5, 5, 45, 35], [40, 30, 95, 97]];
  const layout = findCardSceneLayout({ ...PHONE_SCENE, partnerFigure: ONIX_FIGURE, heightRatio: findMapHeightRatio(8.8) });
  assert.equal(layout.isPartnerBehind, true);
  assert.equal(headPixelsBehindTrainer(layout, rects), 0);
  const trainerCentre = (trainerFigureLeft(layout) + trainerFigureRight(layout)) / 2;
  const partnerCentre = (partnerFigureLeft(layout, ONIX_FIGURE) + partnerFigureRight(layout, ONIX_FIGURE)) / 2;
  assert.ok(trainerFigureLeft(layout) > partnerFigureLeft(layout, ONIX_FIGURE), 'the trainer stands inside the partner\'s width');
  close(trainerCentre, partnerCentre, 1);   // the head is up high, so the trainer can go all the way to the middle
  // the whole pair is centred
  close(partnerFigureLeft(layout, ONIX_FIGURE), PHONE_SCENE.sceneWidth - partnerFigureRight(layout, ONIX_FIGURE), 1);
});

test('a giant partner shrinks the whole scene so nothing is cut off, down to a floor', () => {
  for (const heightM of [8.8, 14.5]) {   // Onix, Wailord
    const layout = findCardSceneLayout({ ...PHONE_SCENE, partnerFigure: WIDE_FIGURE, heightRatio: findMapHeightRatio(heightM) });
    assert.ok(layout.scale < 1 && layout.scale >= MIN_SCENE_SCALE);
    const top = partnerFeet(layout, WIDE_FIGURE) + partnerFigureHeight(layout, WIDE_FIGURE);
    assert.ok(top <= PHONE_SCENE.sceneHeight * (1 - TOP_MARGIN_SHARE) + 0.01, `head at ${top} is cut off`);
    assert.ok(layout.partnerLeft >= -0.01 && layout.partnerLeft + layout.partnerSize <= PHONE_SCENE.sceneWidth + 0.01, 'it fits across the scene');
    assert.ok(partnerFigureHeight(layout, WIDE_FIGURE) > trainerFigureHeight(layout), 'it is still bigger than the trainer');
  }
});

// cảnh hẹp ở cột trái Thẻ HLV trên máy tính: ảnh Ash 240px trong cảnh 216 x 248
const NARROW_SCENE = { ...PHONE_SCENE, sceneWidth: 216, sceneHeight: 248, trainerBottom: 2, trainerWidth: 240, trainerHeight: 240 };

test('in a narrow scene the trainer still steps in front of a big partner whose head is up high', () => {
  const layout = findCardSceneLayout({ ...NARROW_SCENE, partnerFigure: ONIX_FIGURE, heightRatio: findMapHeightRatio(8.8) });
  assert.equal(headPixelsBehindTrainer(layout, [[5, 5, 45, 35], [40, 30, 95, 97]], NARROW_SCENE), 0);
  assert.ok(trainerFigureLeft(layout) >= partnerFigureLeft(layout, ONIX_FIGURE) - 0.01, 'the trainer stands inside the partner\'s width');
  assert.ok(partnerFigureLeft(layout, ONIX_FIGURE) >= 0 && partnerFigureRight(layout, ONIX_FIGURE) <= NARROW_SCENE.sceneWidth + 0.01, 'it fits across the scene');
});

test('in a narrow scene a giant partner is made narrower so the trainer is not pushed off the edge', () => {
  const narrowScene = NARROW_SCENE;
  const layout = findCardSceneLayout({ ...narrowScene, partnerFigure: WIDE_FIGURE, heightRatio: findMapHeightRatio(14.5) });   // Wailord
  assert.ok(trainerFigureLeft(layout) >= 0, `the trainer starts at ${trainerFigureLeft(layout)}, off the scene`);
  assert.ok(partnerFigureRight(layout, WIDE_FIGURE) <= narrowScene.sceneWidth + 0.01, `the partner ends at ${partnerFigureRight(layout, WIDE_FIGURE)}, off the scene`);
});

test('a partner on the left is the mirror image of a partner on the right', () => {
  // Ash nhìn gần như thẳng: lật ảnh thì hình gần như giữ chỗ; để kiểm tra phép lật dùng hình HLV lệch hẳn sang trái ô
  const scene = { ...PHONE_SCENE, trainerFigure: { left: 0.1, right: 0.4, top: 0.1, bottom: 0.95 } };
  const mirroredScene = { ...scene, trainerFigure: { left: 0.6, right: 0.9, top: 0.1, bottom: 0.95 } };
  for (const [figure, heightM] of [[UPRIGHT_FIGURE, 0.4], [ONIX_FIGURE, 8.8]]) {
    const onLeft = findCardSceneLayout({ ...scene, partnerFigure: figure, heightRatio: findMapHeightRatio(heightM), isPartnerOnLeft: true });
    const onRight = findCardSceneLayout({ ...mirroredScene, partnerFigure: figure, heightRatio: findMapHeightRatio(heightM) });
    close(onLeft.trainerLeft, scene.sceneWidth - onRight.trainerLeft - onRight.trainerWidth, 0.01);
    close(onLeft.partnerLeft, scene.sceneWidth - onRight.partnerLeft - onRight.partnerSize, 0.01);
    assert.deepEqual([onLeft.partnerBottom, onLeft.partnerSize, onLeft.scale], [onRight.partnerBottom, onRight.partnerSize, onRight.scale]);
    assert.ok(onLeft.partnerLeft < onLeft.trainerLeft, 'the partner is on the left');
  }
});
