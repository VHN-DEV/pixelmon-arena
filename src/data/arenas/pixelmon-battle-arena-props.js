// Sinh tự động bởi tools/bake-pixelmon-battle-arenas.mjs: đừng sửa tay, chạy lại công cụ.
// Vật thể trong vùng đấu của các sàn pixelmon-battle, theo toạ độ sân 900x560 của game: đá và thùng gỗ (game tự vẽ bằng
// sprite, chặn đòn, vỡ được) và vũng nước đã có trong ảnh nền (painted: game chỉ phủ lớp băng / điện lên).
// sprite / rubble: ảnh cắt sát, vẽ tại (x - ox, y - oy) với kích thước w x h.
PG.PIXELMON_BATTLE_ARENA_PROPS = {
  "silverconf": [
    {
      "kind": "rock",
      "r": 38.8,
      "sprite": {
        "src": "assets/arenas/props/silverconf-rock-0.png",
        "ox": 38.8,
        "oy": 65.3,
        "w": 84.7,
        "h": 84.7
      },
      "rubble": {
        "src": "assets/arenas/props/silverconf-rock-0-rubble.png",
        "ox": 44.1,
        "oy": 21.2,
        "w": 93.5,
        "h": 40.6
      },
      "x": 213.5,
      "y": 182.9
    },
    {
      "kind": "rock",
      "r": 42.4,
      "sprite": {
        "src": "assets/arenas/props/silverconf-rock-1.png",
        "ox": 44.1,
        "oy": 74.1,
        "w": 93.5,
        "h": 95.3
      },
      "rubble": {
        "src": "assets/arenas/props/silverconf-rock-1-rubble.png",
        "ox": 47.6,
        "oy": 22.9,
        "w": 100.6,
        "h": 44.1
      },
      "x": 314.1,
      "y": 373.5
    },
    {
      "kind": "rock",
      "r": 35.3,
      "sprite": {
        "src": "assets/arenas/props/silverconf-rock-2.png",
        "ox": 37.1,
        "oy": 60,
        "w": 77.6,
        "h": 77.6
      },
      "rubble": {
        "src": "assets/arenas/props/silverconf-rock-2-rubble.png",
        "ox": 40.6,
        "oy": 19.4,
        "w": 84.7,
        "h": 37.1
      },
      "x": 467.6,
      "y": 172.4
    },
    {
      "kind": "rock",
      "r": 40.6,
      "sprite": {
        "src": "assets/arenas/props/silverconf-rock-3.png",
        "ox": 45.9,
        "oy": 67.1,
        "w": 93.5,
        "h": 86.5
      },
      "rubble": {
        "src": "assets/arenas/props/silverconf-rock-3-rubble.png",
        "ox": 47.6,
        "oy": 24.7,
        "w": 98.8,
        "h": 44.1
      },
      "x": 585.9,
      "y": 348.8
    },
    {
      "kind": "rock",
      "r": 37.1,
      "sprite": {
        "src": "assets/arenas/props/silverconf-rock-4.png",
        "ox": 38.8,
        "oy": 56.5,
        "w": 82.9,
        "h": 74.1
      },
      "rubble": {
        "src": "assets/arenas/props/silverconf-rock-4-rubble.png",
        "ox": 40.6,
        "oy": 21.2,
        "w": 88.2,
        "h": 38.8
      },
      "x": 686.5,
      "y": 221.8
    }
  ],
  "stadium": [
    {
      "kind": "crate",
      "r": 15.3,
      "sprite": {
        "src": "assets/arenas/props/stadium-crate-0.png",
        "ox": 15.3,
        "oy": 28.8,
        "w": 33.9,
        "h": 35.6
      },
      "x": 220.7,
      "y": 153.8
    },
    {
      "kind": "crate",
      "r": 14.5,
      "sprite": {
        "src": "assets/arenas/props/stadium-crate-1.png",
        "ox": 15.3,
        "oy": 28.8,
        "w": 32.2,
        "h": 33.9
      },
      "x": 350.1,
      "y": 441.7
    }
  ],
  "stevencave": [
    {
      "kind": "pool",
      "painted": true,
      "r": 20,
      "ry": 9,
      "x": 466.8,
      "y": 143.3
    },
    {
      "kind": "pool",
      "painted": true,
      "r": 23.6,
      "ry": 10.6,
      "x": 327.6,
      "y": 410.3
    },
    {
      "kind": "pool",
      "painted": true,
      "r": 19,
      "ry": 8.5,
      "x": 597.8,
      "y": 202.5
    }
  ]
};
