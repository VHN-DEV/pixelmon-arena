// Món cầm của pixelmon mà engine không tự có chỗ cho (src/features/battle/pb/pb-held-items.js làm phần còn lại từ ngoài).
// Engine đọc món qua con của nó: pb-held-items gắn f.pixelmonItem (món đang cầm, null nếu không có) và globalThis.pixelmonWeatherTicks;
// trận không có hai thứ đó (trang của pixelmon-battle) thì engine chạy như cũ.
export default [
  // Ring Target: hệ của Pokémon cầm nó không còn miễn nhiễm (đòn hệ Thường vẫn trúng hệ Ma...)
  {
    find: 'let d=f?1:Io(t.type,s.types.filter(I=>!(s.roosting&&I==="flying")));',
    replace: 'let d=f?1:Io(t.type,s.types.filter(I=>!(s.roosting&&I==="flying")&&!(s.pixelmonItem?.ringTarget&&Io(t.type,[I])===0)));',
  },
  // Utility Umbrella: mưa / nắng không đổi sức đòn của Pokémon cầm nó, cũng không đổi sức đòn đánh vào nó
  {
    find: 'r=a.rk.weather?.until>a.tick?a.rk.weather.kind:null;',
    replace: 'r=a.rk.weather?.until>a.tick?a.rk.weather.kind:null;(e.pixelmonItem?.ignoresWeather||s.pixelmonItem?.ignoresWeather)&&(r=null);',
  },
  // Covert Cloak: như Shield Dust, không dính hiệu ứng phụ của đòn (hạ chỉ số, làm khựng)
  {
    find: 'let r=Ko(s)==="Shield Dust"&&!LJ(e,s);',
    replace: 'let r=Ko(s)==="Shield Dust"&&!LJ(e,s)||!!s.pixelmonItem?.blocksSecondary;',
  },
  // Heavy-Duty Boots: không dính Spikes, Stealth Rock, Toxic Spikes (hai chỗ)
  {
    find: 'function ed5(a,e,s){let t=Q45(a,e.side);if(t&&U0s(s)){',
    replace: 'function ed5(a,e,s){let t=Q45(a,e.side);if(t&&U0s(s)&&!s.pixelmonItem?.hazardImmune){',
  },
  {
    find: 'function UDs(a,e,s){',
    replace: 'function UDs(a,e,s){if(s.pixelmonItem?.hazardImmune)return;',
  },
  {
    find: 'a.toxicSpikes?.[e.side]&&!e.flies&&!e.spec.levitate&&',
    replace: 'a.toxicSpikes?.[e.side]&&!e.flies&&!e.spec.levitate&&!e.pixelmonItem?.hazardImmune&&',
  },
  {
    find: 's.flies&&!s.types.includes("steel")&&!s.status&&(a.applyStatus(a,s,"psn")',
    replace: 's.flies&&!s.types.includes("steel")&&!s.status&&!s.pixelmonItem?.hazardImmune&&(a.applyStatus(a,s,"psn")',
  },
  // Đá thời tiết (Damp Rock, Heat Rock...): thời tiết do Pokémon cầm nó gọi kéo dài hơn (số tick do pixelmon tính)
  {
    find: 'function Wi5(a,e,s){let t=KDa(a,e,HGa,s);',
    replace: 'function Wi5(a,e,s){let t=KDa(a,e,HGa,s);t=globalThis.pixelmonWeatherTicks?.(e,s,t)??t;',
  },
  // Mở ra cho pb-held-items: đòn có tiếp xúc không (Rocky Helmet, Sticky Barb), gây lú lẫn (quả ghét vị),
  // đẩy lùi / kéo sớm thời gian hồi một chiêu (Lagging Tail, Full Incense / Quick Claw, Custap Berry), giữ sổ sách hồi chiêu của engine
  {
    find: 'function MGa(a,e,s){',
    replace: 'globalThis.pixelmonEngine={isContact:(...x)=>jw1(...x),confuse:(...x)=>lt(...x),delayMove:(...x)=>MGa(...x),hasteMove:(...x)=>nUa$n206(...x)};function MGa(a,e,s){',
  },
];
