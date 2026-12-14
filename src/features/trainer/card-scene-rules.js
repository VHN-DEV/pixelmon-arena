// Cảnh ở mặt trước Thẻ HLV: HLV và Pokémon bạn đồng hành đứng cạnh nhau giữa phòng lab.
// Pokémon to nhỏ so với người theo chiều cao thật, cùng quy tắc với bản đồ (size-rules.js findMapHeightRatio:
// Pikachu cao chừng 1/3 người, Garchomp hơn người một chút). Pokémon thấp hơn người đứng sát bên phải, phía trước, chân cùng mặt sàn;
// Pokémon cao hơn người đứng lùi sau lưng HLV như đang che chở: chân cao hơn trên sàn (xa hơn), HLV bước lên trước thân nó
// nhưng không che đầu nó.
// Cảnh không đủ cao hay đủ rộng thì thu nhỏ cả cặp theo cùng tỉ lệ (không cắt đầu Pokémon); cả cặp luôn nằm giữa cảnh.

// Pokémon đứng sau lưng: chân cao hơn chân HLV chừng này phần chiều cao cảnh
export const BEHIND_LIFT_SHARE = 0.06;
// Pokémon thấp hơn người đứng cạnh: phần bề ngang hình hẹp hơn trong hai hình bị hình kia che
export const BESIDE_OVERLAP_SHARE = 0.08;
// phần trên cùng của hình Pokémon (theo chiều cao hình) coi là đầu: HLV đứng trước không được che phần này
export const HEAD_SHARE = 0.4;
// khoảng trống phía trên đầu và hai bên cảnh, tính theo chiều cao / bề ngang cảnh
export const TOP_MARGIN_SHARE = 0.04;
export const SIDE_MARGIN_SHARE = 0.03;
// cảnh không thu nhỏ quá mức này để HLV vẫn rõ; Pokémon khổng lồ (Wailord) khi đó bị giới hạn theo chỗ còn lại
export const MIN_SCENE_SCALE = 0.6;

// Hình trong một ảnh width x height; isOpaque(x, y) cho biết điểm ảnh có màu không. Ảnh trống thì null. Trả về:
//   left, right, top, bottom   khung bao phần có màu, theo tỉ lệ ảnh (0 tới 1)
//   headBottoms                mỗi cột ảnh một số: đáy phần đầu ở cột đó (điểm có màu thấp nhất trong HEAD_SHARE phía trên của hình),
//                              theo tỉ lệ chiều cao ảnh; cột không có phần đầu thì -1
export function findFigureShape(isOpaque, width, height) {
  let left = width, right = -1, top = height, bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!isOpaque(x, y)) continue;
      left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
  }
  if (right < 0) return null;
  const headEnd = Math.ceil(top + (bottom + 1 - top) * HEAD_SHARE);
  const headBottoms = Array.from({ length: width }, (_, x) => {
    for (let y = headEnd - 1; y >= top; y--) if (isOpaque(x, y)) return (y + 1) / height;
    return -1;
  });
  return { left: left / width, right: (right + 1) / width, top: top / height, bottom: (bottom + 1) / height, headBottoms };
}

// Bố cục cảnh, mọi số đo tính bằng px trong khung cảnh (gốc ở góc dưới-trái):
//   sceneWidth, sceneHeight          cỡ khung cảnh
//   trainerBottom                    khoảng từ đáy cảnh tới đáy ô ảnh HLV (CSS bottom)
//   trainerWidth, trainerHeight      cỡ ô ảnh HLV khi chưa thu nhỏ
//   trainerFigure, partnerFigure     hình trong ô ảnh, như findFigureShape trả về; ảnh Pokémon là ô vuông
//   heightRatio                      chiều cao Pokémon chia chiều cao HLV
//   isPartnerOnLeft                  Pokémon đứng bên trái HLV; ảnh Pokémon khi đó được lật ngang cho quay mặt vào HLV
// Trả về { scale, trainerLeft, trainerWidth, partnerLeft, partnerBottom, partnerSize, isPartnerBehind }.
export function findCardSceneLayout(scene) {
  // Pokémon bên trái: xếp như bên phải trong cảnh soi gương rồi lật vị trí lại. Trong gương ảnh Pokémon (đã lật) trở về hình gốc,
  // còn ảnh HLV (không lật) thành hình lật
  if (scene.isPartnerOnLeft) {
    const mirrored = findCardSceneLayout({ ...scene, isPartnerOnLeft: false, trainerFigure: mirrorFigure(scene.trainerFigure) });
    return {
      ...mirrored,
      trainerLeft: scene.sceneWidth - mirrored.trainerLeft - mirrored.trainerWidth,
      partnerLeft: scene.sceneWidth - mirrored.partnerLeft - mirrored.partnerSize,
    };
  }
  // Pokémon cao hơn người: ưu tiên HLV đứng hẳn trước thân Pokémon; cặp khi đó chỉ rộng bằng Pokémon nên cảnh hẹp vẫn vẽ Pokémon to
  return (scene.heightRatio > 1 && placePair(scene, true)) || placePair(scene, false);
}

// isTrainerInFront: cả hình HLV phải nằm trong bề ngang hình Pokémon (đứng trước thân nó); không đặt được mà không che đầu thì null
function placePair({ sceneWidth, sceneHeight, trainerBottom, trainerWidth, trainerHeight, trainerFigure, partnerFigure, heightRatio }, isTrainerInFront) {
  const trainerFigureWidth = (trainerFigure.right - trainerFigure.left) * trainerWidth;
  const trainerFigureHeight = (trainerFigure.bottom - trainerFigure.top) * trainerHeight;
  const trainerFeetGap = (1 - trainerFigure.bottom) * trainerHeight;
  const partnerHeightShare = partnerFigure.bottom - partnerFigure.top;
  const partnerWidthShare = partnerFigure.right - partnerFigure.left;
  const isPartnerBehind = heightRatio > 1;
  const lift = isPartnerBehind ? BEHIND_LIFT_SHARE * sceneHeight : 0;
  // Pokémon đứng sau có thể chỉ chạm mép HLV, không chồng chút nào (đầu nó nằm sát HLV): tính cỡ theo trường hợp rộng nhất này
  const minOverlapShare = isPartnerBehind ? 0 : BESIDE_OVERLAP_SHARE;
  const topLimit = sceneHeight * (1 - TOP_MARGIN_SHARE);
  const usableWidth = sceneWidth * (1 - 2 * SIDE_MARGIN_SHARE);

  // cỡ đầy đủ (chưa thu nhỏ) của hình Pokémon theo chiều cao thật
  const fullPartnerFigureHeight = trainerFigureHeight * heightRatio;
  const fullPartnerFigureWidth = (fullPartnerFigureHeight / partnerHeightShare) * partnerWidthShare;
  const fullOverlap = minOverlapShare * Math.min(trainerFigureWidth, fullPartnerFigureWidth);

  // thu nhỏ cả cặp vừa đủ: đầu HLV và đầu Pokémon dưới mép trên, cả cặp lọt bề ngang cảnh
  const scaleForTrainer = (topLimit - trainerBottom) / (trainerFeetGap + trainerFigureHeight);
  const scaleForPartner = (topLimit - trainerBottom - lift) / (trainerFeetGap + fullPartnerFigureHeight);
  const fullPairWidth = isTrainerInFront ? Math.max(trainerFigureWidth, fullPartnerFigureWidth) : trainerFigureWidth + fullPartnerFigureWidth - fullOverlap;
  const scaleForWidth = usableWidth / fullPairWidth;
  const scale = Math.max(MIN_SCENE_SCALE, Math.min(1, scaleForTrainer, scaleForPartner, scaleForWidth));

  const feet = trainerBottom + trainerFeetGap * scale;
  const shownTrainerFigureWidth = trainerFigureWidth * scale;
  // Pokémon khổng lồ: khi cảnh đã thu nhỏ hết mức thì chỉ cao tới mép trên và rộng tới hết chỗ bên phải HLV.
  // Phần chồng tính theo hình hẹp hơn: Pokémon rộng hơn HLV thì chồng theo bề ngang HLV, hẹp hơn thì theo bề ngang chính nó
  const maxFigureHeight = topLimit - feet - lift;
  const maxFigureWidth = isTrainerInFront ? usableWidth : usableWidth >= shownTrainerFigureWidth * (2 - minOverlapShare)
    ? usableWidth - shownTrainerFigureWidth * (1 - minOverlapShare)
    : (usableWidth - shownTrainerFigureWidth) / (1 - minOverlapShare);
  const partnerFigureHeight = Math.min(fullPartnerFigureHeight * scale, maxFigureHeight, (maxFigureWidth / partnerWidthShare) * partnerHeightShare);
  const partnerSize = partnerFigureHeight / partnerHeightShare;
  const partnerFigureWidth = partnerSize * partnerWidthShare;
  const partnerBottom = feet + lift - (1 - partnerFigure.bottom) * partnerSize;
  const overlap = isPartnerBehind
    ? findBehindOverlap({ trainerFigureWidth: shownTrainerFigureWidth, trainerTop: feet + trainerFigureHeight * scale, partnerFigure, partnerSize, partnerBottom })
    : BESIDE_OVERLAP_SHARE * Math.min(shownTrainerFigureWidth, partnerFigureWidth);
  if (isTrainerInFront && overlap < shownTrainerFigureWidth) return null;

  // cả cặp nằm giữa cảnh. Vị trí tính từ mép trái hình HLV; HLV bước vào giữa thân Pokémon rộng thì hình Pokémon bắt đầu bên trái HLV
  const partnerFigureOffset = shownTrainerFigureWidth - overlap;
  const pairStart = Math.min(0, partnerFigureOffset);
  const pairEnd = Math.max(shownTrainerFigureWidth, partnerFigureOffset + partnerFigureWidth);
  const trainerFigureLeft = (sceneWidth - (pairEnd - pairStart)) / 2 - pairStart;
  const partnerFigureLeft = trainerFigureLeft + partnerFigureOffset;
  return {
    scale,
    trainerLeft: trainerFigureLeft - trainerFigure.left * trainerWidth * scale,
    trainerWidth: trainerWidth * scale,
    partnerLeft: partnerFigureLeft - partnerFigure.left * partnerSize,
    partnerBottom,
    partnerSize,
    isPartnerBehind,
  };
}

// hình của ảnh lật ngang
function mirrorFigure(figure) {
  return { ...figure, left: 1 - figure.right, right: 1 - figure.left, headBottoms: figure.headBottoms && [...figure.headBottoms].reverse() };
}

// Pokémon đứng sau lưng: HLV bước lên trước thân Pokémon, xa nhất tới giữa hình Pokémon, miễn hình HLV không phủ lên phần đầu nó.
// Trả về phần bề ngang hai hình chồng lên nhau (px); đầu nằm sát HLV tới mức không bước vào được thì hai hình chỉ chạm nhau (0).
function findBehindOverlap({ trainerFigureWidth, trainerTop, partnerFigure, partnerSize, partnerBottom }) {
  const { headBottoms } = partnerFigure;
  // hàng ảnh Pokémon ngang đỉnh đầu HLV, theo tỉ lệ chiều cao ảnh tính từ mép trên
  const trainerTopRow = (partnerBottom + partnerSize - trainerTop) / partnerSize;
  const partnerFigureLeft = partnerFigure.left * partnerSize;
  const coversHead = (overlap) => {
    const firstColumn = Math.max(0, Math.floor(((partnerFigureLeft + overlap - trainerFigureWidth) / partnerSize) * headBottoms.length));
    const lastColumn = Math.min(headBottoms.length - 1, Math.ceil(((partnerFigureLeft + overlap) / partnerSize) * headBottoms.length) - 1);
    for (let column = firstColumn; column <= lastColumn; column++) if (headBottoms[column] > trainerTopRow) return true;
    return false;
  };
  const centredOverlap = (trainerFigureWidth + (partnerFigure.right - partnerFigure.left) * partnerSize) / 2;
  for (let overlap = centredOverlap; overlap > 0; overlap -= 1) if (!coversHead(overlap)) return overlap;
  return 0;
}
