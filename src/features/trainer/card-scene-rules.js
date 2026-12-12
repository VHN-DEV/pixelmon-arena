// Cảnh ở mặt trước Thẻ HLV: HLV và Pokémon bạn đồng hành đứng cạnh nhau giữa phòng lab.
// Pokémon to nhỏ so với người theo chiều cao thật, cùng quy tắc với bản đồ (size-rules.js findMapHeightRatio:
// Pikachu cao nửa người, Garchomp hơn người một chút). Pokémon thấp hơn người đứng sát bên phải, phía trước, chân cùng mặt sàn;
// Pokémon cao hơn người đứng lùi sau lưng HLV: chân cao hơn trên sàn (xa hơn) và bị HLV che một phần thân.
// Cảnh không đủ cao hay đủ rộng thì thu nhỏ cả cặp theo cùng tỉ lệ (không cắt đầu Pokémon); cả cặp luôn nằm giữa cảnh.

// Pokémon đứng sau lưng: chân cao hơn chân HLV chừng này phần chiều cao cảnh
export const BEHIND_LIFT_SHARE = 0.06;
// phần bề ngang hình hẹp hơn trong hai hình bị hình kia che: đứng cạnh thì chạm nhẹ, đứng sau lưng thì khuất nhiều hơn
export const BESIDE_OVERLAP_SHARE = 0.08;
export const BEHIND_OVERLAP_SHARE = 0.35;
// khoảng trống phía trên đầu và hai bên cảnh, tính theo chiều cao / bề ngang cảnh
export const TOP_MARGIN_SHARE = 0.04;
export const SIDE_MARGIN_SHARE = 0.03;
// cảnh không thu nhỏ quá mức này để HLV vẫn rõ; Pokémon khổng lồ (Wailord) khi đó bị giới hạn theo chỗ còn lại
export const MIN_SCENE_SCALE = 0.6;

// Bố cục cảnh, mọi số đo tính bằng px trong khung cảnh (gốc ở góc dưới-trái):
//   sceneWidth, sceneHeight          cỡ khung cảnh
//   trainerBottom                    khoảng từ đáy cảnh tới đáy ô ảnh HLV (CSS bottom)
//   trainerWidth, trainerHeight      cỡ ô ảnh HLV khi chưa thu nhỏ
//   trainerFigure, partnerFigure     phần có hình trong ô ảnh { left, right, top, bottom }, tính theo tỉ lệ ô (0 tới 1);
//                                    ảnh Pokémon là ô vuông
//   heightRatio                      chiều cao Pokémon chia chiều cao HLV
// Trả về { scale, trainerLeft, trainerWidth, partnerLeft, partnerBottom, partnerSize, isPartnerBehind }.
export function findCardSceneLayout({ sceneWidth, sceneHeight, trainerBottom, trainerWidth, trainerHeight, trainerFigure, partnerFigure, heightRatio }) {
  const trainerFigureWidth = (trainerFigure.right - trainerFigure.left) * trainerWidth;
  const trainerFigureHeight = (trainerFigure.bottom - trainerFigure.top) * trainerHeight;
  const trainerFeetGap = (1 - trainerFigure.bottom) * trainerHeight;
  const partnerHeightShare = partnerFigure.bottom - partnerFigure.top;
  const partnerWidthShare = partnerFigure.right - partnerFigure.left;
  const isPartnerBehind = heightRatio > 1;
  const lift = isPartnerBehind ? BEHIND_LIFT_SHARE * sceneHeight : 0;
  const overlapShare = isPartnerBehind ? BEHIND_OVERLAP_SHARE : BESIDE_OVERLAP_SHARE;
  const topLimit = sceneHeight * (1 - TOP_MARGIN_SHARE);
  const usableWidth = sceneWidth * (1 - 2 * SIDE_MARGIN_SHARE);

  // cỡ đầy đủ (chưa thu nhỏ) của hình Pokémon theo chiều cao thật
  const fullPartnerFigureHeight = trainerFigureHeight * heightRatio;
  const fullPartnerFigureWidth = (fullPartnerFigureHeight / partnerHeightShare) * partnerWidthShare;
  const fullOverlap = overlapShare * Math.min(trainerFigureWidth, fullPartnerFigureWidth);

  // thu nhỏ cả cặp vừa đủ: đầu HLV và đầu Pokémon dưới mép trên, cả cặp lọt bề ngang cảnh
  const scaleForTrainer = (topLimit - trainerBottom) / (trainerFeetGap + trainerFigureHeight);
  const scaleForPartner = (topLimit - trainerBottom - lift) / (trainerFeetGap + fullPartnerFigureHeight);
  const scaleForWidth = usableWidth / (trainerFigureWidth + fullPartnerFigureWidth - fullOverlap);
  const scale = Math.max(MIN_SCENE_SCALE, Math.min(1, scaleForTrainer, scaleForPartner, scaleForWidth));

  const feet = trainerBottom + trainerFeetGap * scale;
  const shownTrainerFigureWidth = trainerFigureWidth * scale;
  // Pokémon khổng lồ: khi cảnh đã thu nhỏ hết mức thì chỉ cao tới mép trên và rộng tới hết chỗ bên phải HLV
  const maxFigureHeight = topLimit - feet - lift;
  // phần chồng tính theo hình hẹp hơn: Pokémon rộng hơn HLV thì chồng theo bề ngang HLV, hẹp hơn thì theo bề ngang chính nó
  const maxFigureWidth = usableWidth >= shownTrainerFigureWidth * (2 - overlapShare)
    ? usableWidth - shownTrainerFigureWidth * (1 - overlapShare)
    : (usableWidth - shownTrainerFigureWidth) / (1 - overlapShare);
  const partnerFigureHeight = Math.min(fullPartnerFigureHeight * scale, maxFigureHeight, (maxFigureWidth / partnerWidthShare) * partnerHeightShare);
  const partnerSize = partnerFigureHeight / partnerHeightShare;
  const partnerFigureWidth = partnerSize * partnerWidthShare;
  const overlap = overlapShare * Math.min(shownTrainerFigureWidth, partnerFigureWidth);

  // cả cặp nằm giữa cảnh: hình HLV bên trái, hình Pokémon nối tiếp bên phải
  const pairLeft = (sceneWidth - (shownTrainerFigureWidth + partnerFigureWidth - overlap)) / 2;
  const partnerFigureLeft = pairLeft + shownTrainerFigureWidth - overlap;
  return {
    scale,
    trainerLeft: pairLeft - trainerFigure.left * trainerWidth * scale,
    trainerWidth: trainerWidth * scale,
    partnerLeft: partnerFigureLeft - partnerFigure.left * partnerSize,
    partnerBottom: feet + lift - (1 - partnerFigure.bottom) * partnerSize,
    partnerSize,
    isPartnerBehind,
  };
}
