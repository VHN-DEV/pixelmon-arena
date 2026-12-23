// Lên cấp và tiến hoá giữa trận trong trận đánh bằng engine pixelmon-battle, như trận cũ (3794f0fb, battle-engine.js evolveOnField):
// con của người chơi trên sân lên cấp nhờ XP lúc đối thủ gục thì chỉ số của nó trong engine tăng theo cấp mới, và đủ điều kiện thì
// tiến hoá ngay trên sân (UI.evolveInBattle đổi Pokémon của pixelmon; engine đổi hình, hệ, chỉ số bằng megaEvolve như khi đổi dạng).
// Đổi khi con đó rảnh (không đang ra chiêu), giữ nhịp hồi chiêu và tỉ lệ máu. Con đang ở dạng Mega, Gigantamax hay dạng trong trận
// (pb-forms.js) chờ hết trận: màn tổng kết cho nó tiến hoá như trước.
import { engineMoveIds } from './pb-teams.js';

const FLASH_COLOR = [255, 255, 255];
const FLASH_STRENGTH = 0.45;
const FLASH_TICKS = 10;
const EVOLUTION_TEXT_COLOR = '#7fdc7f';
// hàng chữ trên đầu: 0 là "+XP", 1 là "Lên cấp!"
const EVOLUTION_TEXT_ROW = 2;

// Khoá loài của engine cho một Pokémon (con đã hoá Mega ngoài trận đánh bằng loài gốc, như pb-teams.js)
const engineKeyOf = (mon) => PG.PIXELMON_BATTLE_KEYS.species[mon.baseSpecies || mon.species];

export class PbGrowth {
  /** @param {object} battle PbBattle: b, E, forms, screen, opts.evolveInBattle, floatText */
  constructor(battle) {
    this.battle = battle;
    this.waiting = new Map();   // con của engine -> Pokémon của pixelmon vừa lên cấp, chờ con đó rảnh
    this.ready = false;         // ảnh các loài tiến hoá đã tải xong (hay tải hỏng: khi đó giữ hình cũ)
  }

  /** Tải ảnh các loài mà Pokémon của người chơi có thể tiến hoá thành, cùng lúc với tải trận nhưng không bắt trận chờ. */
  preload(E, mons) {
    const keys = PG.PIXELMON_BATTLE_KEYS.species;
    const engineKeys = mons.flatMap((mon) => (mon.data.evolutions || []).map((rule) => keys[rule.into]).filter(Boolean)
      .flatMap((key) => (mon.shiny ? [key, key + E.SHINY_MARK] : [key])));
    const done = () => { this.ready = true; };
    E.loadRankedAssets([...new Set(engineKeys)]).then(done, done);
  }

  /** Con của người chơi trên sân vừa lên cấp. */
  grew(fighter, mon) {
    this.waiting.set(fighter, mon);
  }

  tick() {
    const b = this.battle.b;
    for (const [fighter, mon] of this.waiting) {
      if (fighter.fainted) { this.waiting.delete(fighter); continue; }
      if (!this.ready || !b.fighters.includes(fighter) || fighter.hidden || fighter.action || fighter.megaing || b.cinematic) continue;
      this.waiting.delete(fighter);
      this.grow(fighter, mon);
    }
  }

  grow(fighter, mon) {
    if (fighter.mega || fighter.gmax17 || this.battle.forms.states.has(fighter)) return;
    const keyBefore = engineKeyOf(mon);
    const evolved = this.battle.opts.evolveInBattle(mon);
    // loài mới không có trong engine hay chưa tải được ảnh: giữ hình cũ, chỉ số theo cấp mới
    const evolvedSpec = evolved ? this.specOf(engineKeyOf(mon), mon) : null;
    const spec = evolvedSpec || this.specOf(keyBefore, mon);
    if (!spec) return;
    const { lastUsed, mega, abilityOn, types, moves } = fighter;
    fighter.megaEvolve(spec);
    // (megaEvolve coi như dạng Mega mới: xoá hồi chiêu, tắt ability lúc nguy; còn là loài cũ thì giữ cả hệ và chiêu đang có)
    Object.assign(fighter, { lastUsed, mega, abilityOn }, evolvedSpec ? {} : { types, moves });
    if (mon.shiny) fighter.rkShinyDex?.add(spec.dex);
    if (evolvedSpec) this.celebrate(fighter);
  }

  // Dạng của engine cho loài key ở cấp hiện tại của Pokémon, với chiêu của nó; null nếu engine chưa có ảnh loài đó
  specOf(key, mon) {
    const { b, E, forms } = this.battle;
    if (!key) return null;
    const spec = b.speciesTable[E.rankedKey(key, engineMoveIds(mon.moves, PG.PIXELMON_BATTLE_KEYS.moves), [`lv:${mon.level}`])];
    if (!spec?.dex || !b.assets.species[spec.dex]) return null;
    forms.grantAbilities(spec, key);
    return spec;
  }

  celebrate(fighter) {
    this.battle.screen.buildBench();   // (ô đổi Pokémon: tên và chân dung loài mới)
    this.battle.b.flash?.(FLASH_COLOR, FLASH_STRENGTH, FLASH_TICKS);
    this.battle.floatText(fighter, PG.t('EVOLUTION!'), EVOLUTION_TEXT_COLOR, EVOLUTION_TEXT_ROW);
    PG.Audio.sfx('levelUp');
  }
}
