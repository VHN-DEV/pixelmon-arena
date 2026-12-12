import test from 'node:test';
import assert from 'node:assert/strict';
import { findCardSceneLayout, MIN_SCENE_SCALE, TOP_MARGIN_SHARE } from './card-scene-rules.js';
import { findMapHeightRatio } from '../pokemon/size-rules.js';

// cảnh trên điện thoại 360px: ảnh Ash 80px phóng 2 lần, hình Ash chiếm ô 24–52 ngang và 13–76 dọc
const PHONE_SCENE = {
  sceneWidth: 298, sceneHeight: 199, trainerBottom: 14, trainerWidth: 160, trainerHeight: 160,
  trainerFigure: { left: 24 / 80, right: 53 / 80, top: 13 / 80, bottom: 77 / 80 },
};
// ảnh chân dung cắt sát hình: Pokémon dáng đứng cao hơn rộng, Pokémon dáng ngang (cánh xoè, thân dài) rộng hơn cao
const UPRIGHT_FIGURE = { left: 0.2, right: 0.8, top: 0.02, bottom: 0.97 };
const WIDE_FIGURE = { left: 0, right: 1, top: 0.3, bottom: 0.97 };

const trainerFigureHeight = (layout) => (PHONE_SCENE.trainerFigure.bottom - PHONE_SCENE.trainerFigure.top) * layout.trainerWidth;
const partnerFigureHeight = (layout, figure) => (figure.bottom - figure.top) * layout.partnerSize;
const trainerFeet = (layout) => PHONE_SCENE.trainerBottom + (1 - PHONE_SCENE.trainerFigure.bottom) * layout.trainerWidth;
const partnerFeet = (layout, figure) => layout.partnerBottom + (1 - figure.bottom) * layout.partnerSize;
const trainerFigureRight = (layout) => layout.trainerLeft + PHONE_SCENE.trainerFigure.right * layout.trainerWidth;
const partnerFigureLeft = (layout, figure) => layout.partnerLeft + figure.left * layout.partnerSize;
const close = (actual, expected, tolerance = 0.5) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not ${expected}`);

test('a small partner stands right beside the trainer, on the same floor, at its real height', () => {
  const layout = findCardSceneLayout({ ...PHONE_SCENE, partnerFigure: UPRIGHT_FIGURE, heightRatio: findMapHeightRatio(0.4) });
  assert.equal(layout.isPartnerBehind, false);
  assert.equal(layout.scale, 1);
  close(partnerFigureHeight(layout, UPRIGHT_FIGURE), trainerFigureHeight(layout) / 2);   // Pikachu: half the trainer
  close(partnerFeet(layout, UPRIGHT_FIGURE), trainerFeet(layout));
  const gap = partnerFigureLeft(layout, UPRIGHT_FIGURE) - trainerFigureRight(layout);
  assert.ok(gap <= 0 && gap > -10, `the two should just touch, gap ${gap}`);
  // the pair is centred in the scene
  const pairLeft = layout.trainerLeft + PHONE_SCENE.trainerFigure.left * layout.trainerWidth;
  const pairRight = layout.partnerLeft + UPRIGHT_FIGURE.right * layout.partnerSize;
  close(pairLeft, PHONE_SCENE.sceneWidth - pairRight, 1);
});

test('a partner taller than the trainer stands behind, further back, and is still taller', () => {
  const layout = findCardSceneLayout({ ...PHONE_SCENE, partnerFigure: WIDE_FIGURE, heightRatio: findMapHeightRatio(1.9) });   // Garchomp
  assert.equal(layout.isPartnerBehind, true);
  assert.ok(partnerFeet(layout, WIDE_FIGURE) > trainerFeet(layout), 'its feet are further back on the floor');
  assert.ok(partnerFigureHeight(layout, WIDE_FIGURE) > trainerFigureHeight(layout), 'it is taller than the trainer');
  assert.ok(partnerFigureLeft(layout, WIDE_FIGURE) < trainerFigureRight(layout) - 5, 'the trainer stands in front of part of it');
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

test('in a narrow scene a giant partner is made narrower so the trainer is not pushed off the edge', () => {
  // cảnh hẹp ở cột trái Thẻ HLV trên máy tính: ảnh Ash 240px trong cảnh 216 x 248
  const narrowScene = { ...PHONE_SCENE, sceneWidth: 216, sceneHeight: 248, trainerBottom: 2, trainerWidth: 240, trainerHeight: 240 };
  const layout = findCardSceneLayout({ ...narrowScene, partnerFigure: WIDE_FIGURE, heightRatio: findMapHeightRatio(14.5) });   // Wailord
  const trainerLeftEdge = layout.trainerLeft + narrowScene.trainerFigure.left * layout.trainerWidth;
  const partnerRightEdge = layout.partnerLeft + WIDE_FIGURE.right * layout.partnerSize;
  assert.ok(trainerLeftEdge >= 0, `the trainer starts at ${trainerLeftEdge}, off the scene`);
  assert.ok(partnerRightEdge <= narrowScene.sceneWidth + 0.01, `the partner ends at ${partnerRightEdge}, off the scene`);
});
