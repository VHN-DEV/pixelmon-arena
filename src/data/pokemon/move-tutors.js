// Người dạy chiêu ở Trung tâm Pokémon mỗi thị trấn, như người dạy chiêu ở Adventure của pixelmon-battle (quyết định GĐ 5, 2026-12-31).
// Mỗi vùng một danh sách theo thứ tự thị trấn: quê nhà, các thị trấn có Gym (theo thứ tự Gym), thị trấn Liên đoàn. Chiêu theo hệ
// của Gym ở thị trấn đó (quê nhà: chiêu cơ bản; Liên đoàn: chiêu mạnh nhất), chỉ lấy chiêu người dạy chiêu ở game gốc từng dạy
// (Showdown có nguồn "T") và engine trận mới có hiệu ứng. Giá một lần dạy tăng dần theo thị trấn: base + step × thứ tự.
// Con nào học được thì theo Showdown (src/data/pokemon/tutor-learners.js, tools/import-tutor-learners.mjs).
(function () {
  PG.MOVE_TUTORS = {
    1: {
      price: { base: 500, step: 500 },
      towns: [
        ['headbutt', 'swift', 'mud_slap', 'defense_curl'],   // Home Town
        ['rock_slide', 'ancient_power', 'rollout', 'meteor_beam'],   // Pewter: Đá
        ['water_pulse', 'aqua_tail', 'dive', 'liquidation'],   // Cerulean: Nước
        ['thunder_punch', 'shock_wave', 'electroweb', 'thunder_wave'],   // Vermilion: Điện
        ['giga_drain', 'seed_bomb', 'synthesis', 'grassy_glide'],   // Celadon: Cỏ
        ['gunk_shot', 'knock_off', 'sucker_punch', 'throat_chop'],   // Fuchsia: Độc, ninja
        ['zen_headbutt', 'expanding_force', 'dream_eater'],   // Saffron: Siêu linh
        ['fire_punch', 'heat_wave', 'burning_jealousy', 'scorching_sands'],   // Cinnabar: Lửa
        ['earth_power', 'drill_run', 'stomping_tantrum', 'low_kick'],   // Viridian: Đất
        ['blast_burn', 'frenzy_plant', 'hydro_cannon', 'outrage'],   // Indigo Plateau: chiêu tối thượng của ba hệ khởi đầu
      ],
    },
    2: {
      price: { base: 2500, step: 400 },
      towns: [
        ['body_slam', 'double_edge', 'endeavor', 'seismic_toss'],   // New Bark
        ['flip_turn', 'water_pledge', 'water_pulse', 'aqua_tail'],   // Cherrygrove: Nước
        ['air_cutter', 'dual_wingbeat', 'bounce', 'sky_attack'],   // Violet: Bay
        ['fury_cutter', 'bug_bite', 'signal_beam', 'string_shot'],   // Azalea: Bọ
        ['seed_bomb', 'giga_drain', 'grassy_glide', 'synthesis'],   // Ilex: Cỏ
        ['mega_kick', 'hyper_voice', 'swords_dance', 'super_fang'],   // Goldenrod: Thường
        ['ominous_wind', 'poltergeist', 'foul_play', 'dark_pulse'],   // Ecruteak: Ma
        ['fire_punch', 'heat_wave', 'burning_jealousy'],   // Cinder: Lửa
        ['drain_punch', 'dynamic_punch', 'focus_punch', 'counter'],   // Cianwood: Giác đấu
        ['iron_tail', 'iron_head', 'steel_beam', 'iron_defense'],   // Olivine: Thép
        ['rock_slide', 'ancient_power', 'meteor_beam'],   // Rockvale: Đá
        ['icy_wind', 'ice_punch', 'triple_axel'],   // Mahogany: Băng
        ['thunder_punch', 'rising_voltage', 'electroweb', 'shock_wave'],   // Ragewater: Điện
        ['ancient_power', 'expanding_force', 'zen_headbutt', 'dream_eater'],   // Alph Ruins: Siêu linh
        ['gunk_shot', 'sucker_punch', 'knock_off'],   // Venom Hollow: Độc
        ['dark_pulse', 'foul_play', 'throat_chop', 'knock_off'],   // Shadowmere: Bóng tối
        ['dragon_pulse', 'twister', 'scale_shot', 'outrage'],   // Blackthorn: Rồng
        ['draco_meteor', 'superpower', 'volt_tackle'],   // Silver Town
      ],
    },
  };
})();
