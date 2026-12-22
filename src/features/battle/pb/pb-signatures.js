// Cơ chế đặc trưng (signature mechanics) của trang đấu bot pixelmon-battle (SIGS trong src/offline/js/main.js của kho đó): cách mỗi
// họ đổi dạng trong trận, chép nguyên luật. Mỗi cơ chế:
//   pick(b, f, state): dạng nó sẽ đổi sang lúc này (-1: không đổi); botPick: của bot khi khác pick;
//   cooldownTicks: nhịp chờ giữa hai lần; colors: ánh sáng tụ lại khi dùng; once: một lần mỗi trận, không trở lại;
//   auto: tự xảy ra (nút chỉ báo), when: lúc nào; engineRun: engine hay mô-đun khác chạy (ability của loài, hay keys: loài đó);
//   solo: không có họ dạng (dạng khác tìm thấy trong trận); copy: lấy dạng của con khác nhưng giữ máu và tên của mình;
//   onEntry: dạng tự lấy khi ra sân; finalIndex: dạng mà dùng xong là hết; act: việc làm thay cho đổi dạng ('sketch' của Smeargle,
//   'shiftWorld' của Giratina: kéo cả trận vào thế giới của nó);
//   quick: đổi ngay, không tụ sáng; lastsTicks: giữ chừng ấy nhịp rồi về dạng ra sân.
// state là trạng thái đổi dạng của một con trong trận (pb-forms.js): specs, labels, index, homeIndex, changedAt, isSpent...
const NO_CHANGE = -1;
// Arceus / Silvally / Rotom / Oricorio: điểm phạt nhỏ cho dạng đang mang để hoà thì giữ nguyên
const KEEP_CURRENT_BIAS = 0.5;
const TYPE_MATCH_WEIGHT = 100;
// Forme Change của Deoxys
const LOW_HP_SHARE = 0.3;
const FAST_FOE_SPEED = 150;
const FAR_FOE_DISTANCE = 260;
const HALF_HP = 0.5;
// đòn đang tung của đối thủ: bắt đầu chưa quá chừng này nhịp (2,5 giây)
const ATTACK_IN_FLIGHT_TICKS = 150;
// Giratina: dạng Origin là dạng thứ hai trong họ (Origin trong thế giới của nó, Altered ngoài đó)
export const GIRATINA_ORIGIN_INDEX = 1;
const TIE_BREAK_BONUS = 0.01;
const STAB = 1.5;
const SPEED_WEIGHT_POWER = 0.25;

/**
 * Bảng cơ chế đặc trưng cho một trận.
 * @param {{ weatherOf: (b: object) => string|null, driveType: (spec: object) => string|null, distortionWorld: { name: string },
 *   hungerTicks: number, typeColors: Record<string, string>, getWorld: () => object|null }} deps
 *   getWorld: thế giới của Giratina trong trận này (distortion-world.js), null khi chưa dựng
 */
export function createSignatures({ weatherOf, driveType, distortionWorld, hungerTicks, typeColors, getWorld }) {
  // ---------- dạng mỗi cơ chế chọn ----------
  // Đối thủ trước mặt f, và đòn của nó: đòn đang tung (mới nhất, bắt đầu chưa quá 2,5 giây, đang nhắm f), không thì đòn vừa dùng,
  // không thì đòn mạnh nhất lên f. lastUsed: nhịp mỗi chiêu bắt đầu (lớn hơn nhịp hiện tại: chiêu không được dùng lại)
  const foeOf = (b, f) => (f.foe && !f.foe.fainted && !f.foe.hidden ? f.foe : b.fighters.find((x) => x && x.side !== f.side && !x.fainted && !x.hidden));
  function foeHit(b, f) {
    const foe = foeOf(b, f), hits = foe?.moves?.filter((move) => move.power > 0 && move.cat !== 'status') || [];
    if (!hits.length) return foe ? { foe, hits } : null;
    const usedAt = (move) => (foe.lastUsed?.[move.name] <= b.tick ? foe.lastUsed[move.name] : -1);
    const latestOf = (moves) => moves.reduce((latest, move) => (usedAt(move) > usedAt(latest) ? move : latest));
    const latest = latestOf(foe.moves), lastHit = latestOf(hits);
    const isAimedAtMe = !foe.foe || foe.foe === f;
    const now = foe.action && isAimedAtMe && latest === lastHit && usedAt(lastHit) >= 0 && b.tick - usedAt(lastHit) < ATTACK_IN_FLIGHT_TICKS ? lastHit : null;
    const strongest = () => hits.reduce((best, move) => (move.power * b.typeEff(move.type, f.types) > best.power * b.typeEff(best.type, f.types) ? move : best));
    return { foe, hits, now, move: now || (usedAt(lastHit) >= 0 ? lastHit : strongest()) };
  }
  // Mỗi dạng đấu với đối thủ ra sao, như một huấn luyện viên trong phim nhìn: đòn mạnh nhất của nó trên đối thủ so với đòn mạnh nhất
  // của đối thủ trên nó (khắc hệ, cùng hệ, công trên thủ), và một chút tốc độ
  function formScores(b, state, foe) {
    const bestHit = (moves, attacker, defender) => Math.max(1, ...moves.filter((move) => move.power > 0 && (move.cat === 'phys' || move.cat === 'spec')).map((move) =>
      move.power * b.typeEff(move.type, defender.types) * (attacker.types.includes(move.type) ? STAB : 1)
        * (move.cat === 'phys' ? attacker.base.atk / defender.base.def : attacker.base.spa / defender.base.spd)));
    return state.specs.map((spec) => (bestHit(spec.moves, spec, foe.spec) / Math.sqrt(bestHit(foe.moves, foe.spec, spec))) * (spec.base.spe / 100) ** SPEED_WEIGHT_POWER);
  }
  // Multitype (cả Rotom Catalog, Nectar): hệ chịu đòn đó tốt nhất; hoà thì hệ chịu các đòn khác của đối thủ tốt nhất, rồi hệ đang mang
  function multitype(b, f, state) {
    const hit = foeHit(b, f);
    if (!hit?.move) return NO_CHANGE;
    const scores = state.specs.map((spec, index) => b.typeEff(hit.move.type, spec.types) * TYPE_MATCH_WEIGHT
      + hit.hits.reduce((sum, move) => sum + b.typeEff(move.type, spec.types), 0) - (index === state.index ? KEEP_CURRENT_BIAS : 0));
    return scores.indexOf(Math.min(...scores));
  }
  // Forme Change: Defense khi đòn đang lao tới hay còn ít máu, Speed khi đối thủ ở xa hay rất nhanh, còn lại Attack
  function formeChange(b, f, state) {
    const hit = foeHit(b, f);
    if (!hit) return NO_CHANGE;
    const isFar = Math.hypot(hit.foe.x - f.x, hit.foe.y - f.y) > FAR_FOE_DISTANCE;
    const wanted = hit.now || f.hp / f.maxHp < LOW_HP_SHARE ? 'Defense' : hit.foe.spec.base.spe > FAST_FOE_SPEED || isFar ? 'Speed' : 'Attack';
    return state.labels.findIndex((label) => label.startsWith(wanted));
  }
  // Của bot cho Giratina, Shaymin, Hoopa...: đòn đang tới (hay còn ít máu) thì dạng chịu nó tốt nhất (hệ, rồi độ trâu), không thì
  // dạng đấu tốt nhất với đối thủ
  function shift(b, f, state) {
    const hit = foeHit(b, f);
    if (!hit) return NO_CHANGE;
    const scores = hit.now || f.hp / f.maxHp < LOW_HP_SHARE
      ? state.specs.map((spec) => (hit.move ? b.typeEff(hit.move.type, spec.types) : 1) * 1e3 - spec.base.hp - spec.base.def - spec.base.spd)
      : formScores(b, state, hit.foe).map((score) => -score);
    return scores.indexOf(Math.min(...scores));
  }
  // Ultra Burst (một lần), DNA Splicers: sang dạng khác dạng đầu, đấu tốt nhất với đối thủ
  function powerUp(b, f, state) {
    const foe = foeOf(b, f), scores = foe ? formScores(b, state, foe) : state.specs.map(() => 1);
    scores[0] = scores[state.index] = NO_CHANGE;
    const best = Math.max(...scores);
    return state.isSpent || best < 0 ? NO_CHANGE : scores.indexOf(best);
  }
  // DNA Splicers: từ dạng ra sân sang Black / White Kyurem; đang ghép thì không (hết lastsTicks tự về)
  const dnaSplicers = (b, f, state) => (state.index === state.homeIndex ? powerUp(b, f, state) : NO_CHANGE);
  // Shaymin, Hoopa...: dạng kia (người chơi chọn lúc)
  const otherForm = (b, f, state) => 1 - state.index;
  // Distortion World: Giratina mang Origin trong thế giới của nó, Altered ngoài đó, nên bấm là kéo trận vào hay đưa ra
  const worldIndex = () => (getWorld()?.isOpen() ? GIRATINA_ORIGIN_INDEX : 0);
  const worldPick = () => (getWorld()?.canShift() ? 1 - worldIndex() : NO_CHANGE);
  // của bot: khi dạng kia đấu tốt hơn
  function worldBotPick(b, f, state) {
    const to = worldPick();
    return to >= 0 && shift(b, f, state) === to ? to : NO_CHANGE;
  }
  // Relic Song: hát xong (bản vá 07 của engine ghi nhịp hát, pbRelicSongAt) từ lần đổi trước thì sang dạng kia
  const relicSongForm = (b, f, state) => (f.pbRelicSongAt > state.changedAt ? 1 - state.index : NO_CHANGE);
  // Transform: con đối thủ trước mặt, đặt vào ô nó không đang mang (1 hay 2) để đối thủ mới luôn là một lần đổi; -1: đã là con đó
  function transformInto(b, f, state) {
    const foe = foeOf(b, f);
    if (!foe || foe.spec === state.specs[state.index] || foe.spec.dex === state.specs[0].dex) return NO_CHANGE;
    const slot = state.index === 1 ? 2 : 1;
    state.specs[slot] = foe.spec;
    state.labels[slot] = foe.name;
    return slot;
  }
  const megaPick = (b, f, state) => (state.isSpent ? NO_CHANGE : 1);
  // Tera Shift: Terastal khi ra sân; Terastallize: Stellar, một lần
  const teraShift = (b, f, state) => (state.index === 0 ? 1 : NO_CHANGE);
  const teraPick = (b, f, state) => (state.index === 0 ? 1 : state.index === 1 && !state.isSpent && state.specs[2] ? 2 : NO_CHANGE);
  // Sketch: chiêu đối thủ vừa tung mà Smeargle chưa có (tên nó hiện trên nút)
  function sketchPick(b, f, state) {
    const foe = foeOf(b, f), usedAt = (move) => (foe.lastUsed?.[move.name] <= b.tick ? foe.lastUsed[move.name] : -1);
    const move = foe?.moves?.filter((m) => m.run && usedAt(m) >= 0 && !f.moves.some((own) => own.name === m.name)).sort((x, y) => usedAt(y) - usedAt(x))[0];
    if (!move) return NO_CHANGE;
    state.sketchMove = move;
    state.labels[1] = move.name;
    return 1;
  }
  // của bot: chỉ chiêu mạnh hơn chiêu yếu nhất của nó
  function sketchBotPick(b, f, state) {
    const to = sketchPick(b, f, state);
    return to >= 0 && (f.moves.length < 4 || state.sketchMove.power > Math.min(...f.moves.map((move) => move.power || 0))) ? to : NO_CHANGE;
  }
  const flowerGift = (b) => (weatherOf(b) === 'sun' ? 1 : 0);
  // Drive: băng (hay không băng) có hệ đánh đối thủ đau nhất bằng chiêu Normal; -1: băng đang lắp
  function drivePick(b, f, state) {
    const foe = foeOf(b, f);
    if (!foe) return NO_CHANGE;
    const scores = state.specs.map((spec, index) => b.typeEff(driveType(spec) || 'normal', foe.types) + (index === state.index ? TIE_BREAK_BONUS : 0));
    const best = scores.indexOf(Math.max(...scores));
    return best === state.index ? NO_CHANGE : best;
  }
  const hungerSwitch = (b, f, state) => 1 - state.index;
  const shieldsDown = (b, f) => (f.hp / f.maxHp <= HALF_HP ? 1 : 0);
  const powerConstruct = (b, f, state) => (state.isSpent || f.hp / f.maxHp >= HALF_HP ? NO_CHANGE : state.labels.indexOf('Complete'));
  const resolute = (b, f, state) => (state.isSpent || f.hp / f.maxHp >= HALF_HP ? NO_CHANGE : state.labels.indexOf('Resolute'));
  const forecast = (b, f, state) => state.labels.indexOf({ sun: 'Sunny', rain: 'Rainy', hail: 'Snowy' }[weatherOf(b)] || 'Normal');
  const zenMode = (b, f, state) => state.labels.indexOf(f.hp / f.maxHp < HALF_HP ? 'Zen' : 'Standard');
  const zeroToHero = (b, f, state) => (state.wasAway ? state.labels.indexOf('Hero') : NO_CHANGE);
  // Ice Face: Noice khi khối băng đã đỡ một đòn (iceBroken, pb-forms.js); mưa đá thì đông lại
  function iceFace(b, f, state) {
    if (state.index === 0) return state.iceBroken ? 1 : NO_CHANGE;
    if (weatherOf(b) !== 'hail') return NO_CHANGE;
    state.iceBroken = false;
    return 0;
  }

  const allTypeColors = Object.values(typeColors);
  const reveal = (colors) => ({ name: 'Reveal Glass', cooldownTicks: 420, pick: otherForm, botPick: shift, colors });
  const illusion = { name: 'Illusion', engineRun: true, ability: 'Illusion' };
  const signatures = {
    arceus: { name: 'Multitype', cooldownTicks: 480, pick: multitype, colors: allTypeColors },
    silvally: { name: 'RKS System', cooldownTicks: 480, pick: multitype, colors: allTypeColors },
    zacian: { name: 'Rusted Sword', once: true, pick: powerUp, colors: ['#4ab8f0', '#ffd23a', '#e8f4ff'] },
    zamazenta: { name: 'Rusted Shield', once: true, pick: powerUp, colors: ['#e8433a', '#ffd23a', '#fff0e0'] },
    deoxys: { name: 'Forme Change', cooldownTicks: 300, pick: formeChange, colors: ['#ff8a3c', '#5ad8ff'] },
    dialga: { name: 'Adamant Crystal', cooldownTicks: 420, pick: otherForm, botPick: shift, colors: ['#d8ecff', '#3c6ee0', '#9adcf4'] },
    palkia: { name: 'Lustrous Globe', cooldownTicks: 420, pick: otherForm, botPick: shift, colors: ['#ffe0f4', '#d870b0', '#f6f2ff'] },
    giratina: { name: distortionWorld.name, cooldownTicks: 600, pick: worldPick, botPick: worldBotPick, act: 'shiftWorld', colors: ['#e8c050', '#d23030', '#40305e'] },
    shaymin: { name: 'Gracidea', cooldownTicks: 420, pick: otherForm, botPick: shift, colors: ['#ff8fc8', '#ffffff', '#7ad04a'] },
    hoopa: { name: 'Prison Bottle', cooldownTicks: 480, pick: otherForm, botPick: shift, colors: ['#ffd23a', '#b04ad8', '#ff7ad8'] },
    meloetta: { name: 'Relic Song', auto: true, quick: true, when: PG.t('after singing Relic Song'), pick: relicSongForm, colors: ['#5ad0a0', '#ffffff', '#ffd75a'] },
    zygarde: { name: 'Power Construct', auto: true, once: true, when: PG.t('HP below 50%'), pick: powerConstruct, colors: ['#3ce07a', '#1a2a20', '#a8ffcc'] },
    keldeo: { name: 'Resolute Form', auto: true, once: true, when: PG.t('HP below 50%'), pick: resolute, colors: ['#e8433a', '#4ab8f0', '#ffe07a'] },
    necrozma: { name: 'Ultra Burst', once: true, pick: powerUp, colors: ['#fff6c0', '#ffd84a', '#ffffff'] },
    kyurem: { name: 'DNA Splicers', cooldownTicks: 1200, lastsTicks: 900, pick: dnaSplicers, colors: ['#9ad8ff', '#3a3a58', '#ff9a5a'] },
    rotom: { name: 'Rotom Catalog', cooldownTicks: 360, pick: multitype, colors: ['#ffe14a', '#ff7a3c', '#4aa8ff', '#aef0ff', '#d8e8f8', '#6ad04a'] },
    castform: { name: 'Forecast', auto: true, cooldownTicks: 60, when: PG.t('with the weather'), pick: forecast, colors: ['#ffffff', '#ffb040', '#5aa8ff', '#c8f0ff'] },
    darmanitan: { name: 'Zen Mode', auto: true, cooldownTicks: 60, when: PG.t('HP below 50%'), pick: zenMode, colors: ['#ff5a2a', '#ffd04a', '#7ac8ff'] },
    oricorio: { name: 'Nectar', cooldownTicks: 360, pick: multitype, colors: ['#e8402a', '#ffe04a', '#ff8ac8', '#a070e0'] },
    landorus: reveal(['#e0a050', '#ff6a3a', '#8a5a3a']),
    tornadus: reveal(['#6ad04a', '#a070e0', '#ffffff']),
    thundurus: reveal(['#4a8cf0', '#ffd23a', '#ffffff']),
    enamorus: reveal(['#ff8ac8', '#ffd0e8', '#c04a8a']),
    palafin: { name: 'Zero to Hero', auto: true, once: true, when: PG.t('after switching out and back in'), pick: zeroToHero, colors: ['#5ac8ff', '#2a6ad8', '#ffffff'] },
    eiscue: { name: 'Ice Face', auto: true, when: PG.t('blocks the first physical hit'), pick: iceFace, colors: ['#c8f0ff', '#ffffff', '#5a9ae8'] },
    terapagos: { name: 'Terastallize', onEntry: teraShift, finalIndex: 2, pick: teraPick, colors: ['#ff7896', '#ffdc5a', '#6ed2ff', '#aa78ff', '#ffffff'] },
    smeargle: { name: 'Sketch', solo: true, act: 'sketch', cooldownTicks: 360, pick: sketchPick, botPick: sketchBotPick, colors: ['#ff5a5a', '#ffd23a', '#5ac85a', '#4a8cf0', '#c070f0'] },
    ditto: { name: 'Transform', solo: true, copy: true, onEntry: transformInto, cooldownTicks: 300, pick: transformInto, colors: ['#c8a0f0', '#f0e0ff', '#8a62c8'] },
    zoroark: illusion,
    zorua: illusion,
    mimikyu: { name: 'Disguise', engineRun: true, ability: 'Disguise' },
    tatsugiri: { name: 'Commander', engineRun: true, ability: 'Commander' },
    kecleon: { name: 'Color Change', engineRun: true, keys: ['kecleon'] },
    cramorant: { name: 'Gulp Missile', engineRun: true, keys: ['cramorant'] },
    cherrim: { name: 'Flower Gift', auto: true, cooldownTicks: 30, when: PG.t('in harsh sunlight'), pick: flowerGift, colors: ['#ff8ac8', '#ffd870', '#ffffff'] },
    genesect: { name: 'Drive', cooldownTicks: 300, pick: drivePick, colors: ['#4a8cf0', '#ffd23a', '#ff6a3a', '#9ae8ff'] },
    golisopod: { name: 'Emergency Exit', engineRun: true, ability: 'Emergency Exit' },
    wimpod: { name: 'Wimp Out', engineRun: true, keys: ['wimpod'] },
    morpeko: { name: 'Hunger Switch', auto: true, quick: true, cooldownTicks: hungerTicks, when: PG.t('every 3.6 seconds'), pick: hungerSwitch, colors: ['#ffd23a', '#7a4ad8'] },
    wishiwashi: { name: 'Schooling', engineRun: true, ability: 'Schooling' },
    minior: { name: 'Shields Down', solo: true, auto: true, cooldownTicks: 30, when: PG.t('HP at 50% or less'), pick: shieldsDown, colors: ['#c8a070', '#ff5a5a', '#ffd23a', '#5ac85a', '#4a8cf0', '#a070f0'] },
    dondozo: { name: 'Commander', engineRun: true, keys: ['dondozo'] },
    shedinja: { name: 'Wonder Guard', engineRun: true, ability: 'Wonder Guard' },
    aegislash: { name: 'Stance Change', engineRun: true, ability: 'Stance Change' },
  };
  // Mega của loài PMD (engine không biết dạng đó): nút riêng của con đó, một lần mỗi trận như Mega; Rayquaza: nhờ Dragon Ascent
  const megaSignature = { name: 'Mega Evolution', once: true, pick: megaPick, colors: ['#ff7ad9', '#7ab8ff', '#ffe07a'] };
  const signatureKey = new RegExp(`^(${Object.keys(signatures).join('|')})`);

  return {
    signatures,
    megaSignature,
    dragonAscentSignature: { ...megaSignature },
    worldIndex,
    formScores,
    foeOf,
    /**
     * Cơ chế đặc trưng của một loài, null nếu không có. Cơ chế engine chạy chỉ tính khi loài có đúng ability đó (hay là loài trong keys);
     * cơ chế khác cần họ dạng (familyOf), trừ cơ chế solo.
     */
    signatureOf(key, info, familyOf) {
      const signature = signatures[key.match(signatureKey)?.[1]];
      if (!signature) return null;
      if (signature.engineRun) return info[key]?.ability === signature.ability || signature.keys?.includes(key) ? signature : null;
      return signature.solo || familyOf[key] ? signature : null;
    },
  };
}
