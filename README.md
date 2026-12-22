# Pixelmon Arena

Game Pokémon thế giới mở 2D, nơi người chơi khám phá các vùng đất, tìm kiếm và thu phục Pokémon, huấn luyện đội hình, thách đấu Gym và tham gia các giải đấu Pokémon League.

Dự án sử dụng JavaScript, HTML5 Canvas và Vite. Kiến trúc được tổ chức theo từng hệ thống chức năng, hướng đến việc sử dụng chung mã nguồn cho Web và ứng dụng di động Android/iOS.

---

## 1. Giới thiệu dự án

Pixelmon Arena là game Pokémon thế giới mở với cơ chế chiến đấu thời gian thực.

Người chơi có thể tự do khám phá bản đồ, gặp Pokémon hoang dã, thu phục và huấn luyện Pokémon, tham gia các thử thách Gym và chinh phục Pokémon League.

Điểm khác biệt của game là hệ thống chiến đấu theo phong cách đấu trường. Hai Pokémon có thể tự do di chuyển trên sân đấu và sử dụng các kỹ năng cận chiến, lao tới, phóng đạn, tấn công diện rộng, né tránh và Ultimate.

### Các tính năng chính

- Khám phá hai vùng đất Kanto và Johto.
- Hệ thống 251 Pokémon thuộc thế hệ 1 và thế hệ 2.
- Chiến đấu thời gian thực trên đấu trường.
- Thu phục, huấn luyện, tăng cấp và tiến hóa Pokémon.
- Hệ thống 120 chiêu thức.
- Hiệu ứng riêng cho từng chiêu thức.
- Kỹ năng Ultimate theo hệ Pokémon.
- Pokémon hoang dã và hệ thống xuất hiện theo khu vực.
- Pokémon Center và Poké Mart.
- Tám Gym tại Kanto.
- Mười sáu Gym tại Johto.
- Giải đấu Pokémon League.
- Chu kỳ ngày và đêm.
- Nhiều môi trường đấu trường và hiệu ứng chiến đấu.
- Điều khiển bằng bàn phím và màn hình cảm ứng.
- Tự động lưu tiến trình chơi.

---

## 2. Công nghệ sử dụng

| Thành phần | Công nghệ |
|---|---|
| Ngôn ngữ lập trình | JavaScript |
| Công nghệ hiển thị game | HTML5 Canvas 2D |
| Giao diện | HTML5 và CSS3 |
| Quản lý module | ES Modules |
| Bộ công cụ phát triển | Vite 8 |
| Quản lý thư viện | npm |
| Quản lý tài nguyên | Static Assets |
| Lưu tiến trình | Browser localStorage |
| Quản lý mã nguồn | Git |
| Đóng gói ứng dụng di động (dự kiến) | Capacitor |

### Kiến trúc dự án

Mã nguồn được chia thành các nhóm chức năng riêng biệt nhằm giúp việc phát triển, bảo trì và mở rộng dễ dàng hơn.

Các nhóm chính:

- `app`: Khởi tạo và vận hành ứng dụng.
- `data`: Dữ liệu Pokémon, chiêu thức, vùng đất và Gym.
- `features`: Các hệ thống gameplay.
- `rendering`: Hiển thị đồ họa và hiệu ứng.
- `platform`: Điều khiển và âm thanh.
- `ui`: Giao diện người chơi.
- `styles`: Kiểu dáng giao diện.
- `public/assets`: Tài nguyên tĩnh của game.

Hiện tại, các hệ thống gameplay vẫn sử dụng namespace chung `PG` để duy trì khả năng tương thích với mã nguồn ban đầu. Việc chuyển đổi hoàn toàn sang các module độc lập là một phần trong kế hoạch phát triển tiếp theo.

---

## 3. Yêu cầu môi trường

| Phần mềm | Phiên bản khuyến nghị |
|---|---|
| Node.js | 22.12.0 trở lên |
| npm | 10.x trở lên |
| Git | Phiên bản ổn định mới nhất |
| Visual Studio Code | Khuyến nghị |

---

## 4. Cài đặt dự án

### Bước 1: Tải mã nguồn

```bash
git clone https://github.com/VHN-DEV/pixelmon.git
```

### Bước 2: Truy cập thư mục dự án

```bash
cd pixelmon
```

### Bước 3: Cài đặt thư viện

```bash
npm ci
```

Lệnh này cài đặt các thư viện theo đúng phiên bản được khai báo trong `package-lock.json`.

---

## 5. Chạy môi trường phát triển

Khởi động Vite:

```bash
npm run dev
```

Sau khi khởi động, mở trình duyệt tại:

```text
http://localhost:5173/
```

Vite cũng cung cấp địa chỉ mạng nội bộ để truy cập game từ điện thoại hoặc thiết bị khác cùng mạng Wi-Fi.

### Quy trình phát triển

1. Chỉnh sửa mã nguồn trong thư mục `src/`.
2. Vite tự động nhận biết những thay đổi.
3. Trình duyệt cập nhật khi có thể.
4. Kiểm tra lỗi bằng Developer Tools.
5. Kiểm thử gameplay trước khi lưu thay đổi lên Git.

Trong quá trình phát triển, bạn nên sử dụng `npm run dev` thay vì mở trực tiếp `index.html`.

---

## 6. Build phiên bản Production

### Build game

```bash
npm run build
```

Lệnh này tạo **bản web giới hạn số Pokémon** (xem mục dưới). Cloudflare tự chạy đúng lệnh này mỗi lần push lên `main`.

Các file sau khi build sẽ được tạo trong:

```text
dist/
```

### Bản web giới hạn số Pokémon (và cách lên bản đủ)

Gói Workers Free của Cloudflare chỉ nhận **20.000 file** mỗi lần deploy, còn ảnh đủ mọi loài là hơn 28.000 file. Vì vậy bản web chỉ mang khoảng một nửa số loài, còn bản APK (`npm run apk`) vẫn mang đủ mọi loài:

- `src/data/pokemon/web-roster.json` là danh sách loài có trên web, tạo bằng `node tools/pick-web-roster.mjs`. Công cụ luôn giữ trọn cả họ tiến hoá và mọi loài mà code game gọi đích danh (starter, gym, sticker...), rồi ưu tiên họ có hoạt ảnh đầy đủ, cho tới khoảng 15.000 file. Thêm loài hay ảnh mới thì chạy lại công cụ; `tools/web-roster.test.mjs` sẽ báo khi danh sách không còn khớp hoặc bản web vượt giới hạn.
- Lúc build web (`vite build --mode web`), `vite.config.mjs` xoá ảnh của các loài ngoài danh sách khỏi `dist/`, cả các tệp của engine trận mới (`dist/pb/`) mà chỉ những loài đó cần (danh sách ở `tools/pixelmon-battle/synced-files.json`).
- Lúc chạy trên web, `src/features/pokemon/web-roster.js` ẩn các loài đó: không gặp ngoài tự nhiên, không có trong Pokédex, giải đấu hay trứng. Pokémon các loài đó trong save, trao đổi hay quà từ người chơi APK vẫn được giữ nguyên, chỉ hiện hình Poké Ball thay ảnh.

**Bản đủ mọi loài trên web** build bằng lệnh dưới đây. Bỏ `--mode web` là không xoá ảnh và không ẩn loài nào:

```bash
npx vite build
```

Bản đủ đang chạy trên **GitHub Pages** (https://vhn-dev.github.io/pixelmon-arena/): mỗi lần push lên `main`, `.github/workflows/deploy.yml` build bằng lệnh trên rồi đăng lên. GitHub Pages miễn phí với repo công khai, không giới hạn số file, trang tối đa 1 GB. Phần online (PvP, xếp hạng, Bạn bè) vẫn dùng máy chủ trên Cloudflare (`src/features/pvp/pvp-session.js`). Cấu hình Firebase của bản build này nằm ở Settings > Secrets and variables > Actions > Variables (cùng tên như `.env.example`). Muốn đăng nhập Google chạy trên trang này thì Firebase console > Authentication > Settings > Authorized domains phải có `vhn-dev.github.io`.

Khi chuyển Cloudflare lên gói lớn hơn (ví dụ Workers Paid nhận 100.000 file), muốn bản Cloudflare cũng đủ mọi loài thì sửa script `"build"` trong `package.json` từ `vite build --mode web` thành `vite build` rồi push lên `main`.

### Chạy thử phiên bản Production

```bash
npm run preview
```

Địa chỉ mặc định:

```text
http://localhost:4173/
```

### Các bước tối ưu trong quá trình Build

Vite tự động thực hiện:

- Gộp các module JavaScript.
- Nén mã JavaScript.
- Nén mã CSS.
- Gộp CSS thành một file.
- Sao chép tài nguyên tĩnh.
- Tạo tên file kèm mã hash để hỗ trợ quản lý bộ nhớ đệm.
- Tạo phiên bản HTML dành cho Production.

Cấu hình hiện tại được thiết lập để tạo một file JavaScript chính và một file CSS chính khi build.

Không chỉnh sửa trực tiếp các file được sinh ra trong `dist/`.

### Build APK Android (chơi offline, không cần web)

Cần Node 22+, JDK 21 và Android SDK (cài cùng Android Studio).

```bash
npm run apk
```

File cài đặt: `android/app/build/outputs/apk/debug/app-debug.apk`. Mọi file game nằm sẵn trong APK nên web có sập thì app vẫn chơi được.

Icon app là quả Poké Ball pixel của logo trên nền xanh navy, tạo bằng `node tools/make-app-icon.mjs` (ghi đè các file `mipmap-*/ic_launcher*` trong `android/app/src/main/res`); đổi màu hay cỡ bóng thì sửa hằng số đầu file rồi chạy lại. Màn hình chờ lúc mở app là logo PIXELMON ARENA của màn hình tiêu đề trên nền navy (`drawable/splash.xml`); ảnh logo `drawable-*/splash_logo.png` chụp bằng `node tools/make-splash-logo.mjs`, dùng Chromium của playwright-core trong `D:\Projects\pokemon` (hoặc đường dẫn khác truyền vào), nên đổi logo trên màn hình tiêu đề thì chạy lại script này.

Đăng nhập Google trong app (để lưu cloud, gỡ app cài lại vẫn còn bản lưu) cần làm một lần:

1. Firebase console > Project settings > General > Add app > Android: package `com.vhnam.pixelmon`, kèm SHA-1 của khoá ký APK. Xem SHA-1 bằng `cd android && .\gradlew signingReport` (dòng SHA1 của variant debug).
2. Firebase console > Authentication > Sign-in method > Google > Web SDK configuration: chép Web client ID vào `.env.local` dưới tên `VITE_GOOGLE_WEB_CLIENT_ID`.
3. Chạy lại `npm run apk`.

APK được ký bằng khoá debug của máy build. Build trên máy khác thì phải thêm SHA-1 của máy đó vào Firebase, và phải gỡ bản cũ trước khi cài (bản lưu trên cloud vẫn còn).

---

## 7. Cấu trúc thư mục dự án

```text
pixelmon/
│
├── public/
│   └── assets/
│       └── sprites/
│           └── pokemon/
│               ├── 1.png
│               ├── 2.png
│               ├── 3.png
│               └── ... (250 ảnh PNG)
│
├── src/
│   │
│   ├── app/
│   │   ├── entry.js
│   │   └── bootstrap.js
│   │
│   ├── data/
│   │   ├── base/
│   │   │   └── game-data.js
│   │   ├── pokemon/
│   │   │   ├── species-extra.js
│   │   │   └── learnsets.js
│   │   ├── regions/
│   │   │   └── johto.js
│   │   └── gyms/
│   │       └── johto-gyms.js
│   │
│   ├── features/
│   │   ├── pokemon/
│   │   │   └── pokemon.js
│   │   ├── battle/
│   │   │   └── battle-engine.js
│   │   ├── world/
│   │   │   ├── world.js
│   │   │   ├── interior.js
│   │   │   ├── townsfolk.js
│   │   │   ├── townsfolk-schedule.js
│   │   │   ├── follower.js
│   │   │   ├── follow-trail.js
│   │   │   └── map-view.js
│   │   ├── gyms/
│   │   │   └── gym-system.js
│   │   └── league/
│   │       └── tournament-system.js
│   │
│   ├── rendering/
│   │   └── battle/
│   │       ├── battle-fx.js
│   │       ├── move-effects.js
│   │       ├── stadium-renderer.js
│   │       └── ultimate-effects.js
│   │
│   ├── platform/
│   │   ├── audio/
│   │   │   └── audio-manager.js
│   │   └── input/
│   │       └── input-manager.js
│   │
│   ├── ui/
│   │   └── ui.js
│   │
│   └── styles/
│       └── main.css
│
├── docs/
│
├── dist/                  # Thư mục được tạo khi build
├── node_modules/          # Các thư viện đã cài đặt
│
├── .gitignore
├── index.html
├── package.json
├── package-lock.json
├── vite.config.mjs
└── README.md
```

### Chức năng từng thư mục

| Thư mục | Chức năng |
|---|---|
| `src/app/` | Điểm khởi chạy và quản lý vòng đời game |
| `src/data/` | Quản lý dữ liệu game |
| `src/features/` | Chứa các hệ thống gameplay |
| `src/rendering/` | Hiển thị Canvas và hiệu ứng đồ họa |
| `src/platform/` | Xử lý âm thanh và điều khiển |
| `src/ui/` | Giao diện, HUD và menu |
| `src/styles/` | CSS |
| `public/assets/` | Ảnh và tài nguyên tĩnh |
| `docs/` | Tài liệu kỹ thuật |
| `dist/` | Bản build dành cho Production |

---

## 8. Quản lý tài nguyên Pokémon

Các hình ảnh Pokémon được lưu trực tiếp trong dự án tại:

```text
public/assets/sprites/pokemon/
```

Tên file sử dụng số thứ tự National Pokédex:

```text
1.png
2.png
3.png
...
251.png
```

Bộ tài nguyên hiện tại có 250 ảnh PNG. Pokémon #216 (Teddiursa) chưa có ảnh trong bộ gốc.

### Quy tắc tải tài nguyên

Game sử dụng đường dẫn nội bộ:

```text
/assets/sprites/pokemon/{dex}.png
```

Đường dẫn được xử lý thông qua cấu hình `BASE_URL` của Vite để tương thích với các môi trường triển khai khác nhau.

### Nguyên tắc hoạt động ngoại tuyến

Hệ thống sprite không sử dụng CDN hoặc dịch vụ bên ngoài để tải ảnh dự phòng.

Khi không tìm thấy ảnh:

1. Hệ thống phát hiện lỗi tải ảnh.
2. Đánh dấu ảnh không hợp lệ trong bộ nhớ đệm.
3. Sử dụng hình placeholder có sẵn trong hệ thống hiển thị game.

Mục tiêu là bảo đảm game không phụ thuộc máy chủ cung cấp sprite bên ngoài.

---

## 9. Các hệ thống gameplay

### 9.1. Hệ thống Pokémon

Quản lý toàn bộ thông tin và quá trình phát triển của Pokémon:

- Chỉ số cơ bản.
- HP, Attack, Defense và Speed.
- Kinh nghiệm và tăng cấp.
- Học chiêu thức.
- Tiến hóa và tiến hóa ngược.
- Hệ số chỉ số dành cho Pokémon huyền thoại.
- Chuyển đổi dữ liệu Pokémon thành JSON và khôi phục dữ liệu.

Mỗi Pokémon có cấp độ, kinh nghiệm, HP, bộ chiêu thức, biệt danh và trạng thái tiến hóa riêng.

### 9.2. Hệ thống thế giới

Game có hai vùng đất chính là Kanto và Johto.

Các chức năng bao gồm:

- Bản đồ thế giới.
- Thị trấn và tuyến đường.
- Pokémon hoang dã.
- Cỏ cao và các điểm xuất hiện Pokémon.
- Pokémon Center.
- Poké Mart.
- Khu vực bên trong công trình.
- Chu kỳ ngày và đêm.
- Chế độ bản đồ 2.5D tùy chọn.

Pokémon hoang dã mạnh hơn khi người chơi khám phá những khu vực xa điểm xuất phát.

Mỗi vùng được vẽ tay thành một bản thiết kế ASCII trong `src/features/world/region-blueprints.js` (mỗi ký tự là một khối 4x4 ô: biển, hồ và sông, bãi cát, đồng cỏ, rừng, rừng sâu, núi đá, đồng tuyết, sa mạc, đầm lầy, núi lửa, cùng vị trí các thị trấn). `region-builder.js` uốn mép các khối, điền cỏ cao, cây, vách núi, dung nham, dựng thị trấn có nhà dân, rồi vạch đường nối các thị trấn (qua nước thì thành cầu). Thị trấn là bãi cỏ có hoa, phố chính lát đá chạy ngang qua tâm, cửa nhà nào cũng có lối lát đá ra phố; Pokémon hoang dã không vào thị trấn. Tới thị trấn, vùng hay tầng hang mới thì ô tên nơi chốn ở góc trên bên trái nảy lên và sáng viền một lúc, như biển tên trong game gốc. Mỗi sinh cảnh có loài Pokémon riêng: loài theo môi trường sống, cộng loài thuộc hệ hợp nơi đó (hệ Băng ở đồng tuyết, hệ Lửa ở núi lửa, hệ Độc ở đầm lầy...), và trận đấu dùng sàn hợp nơi đó.

Mỗi sinh cảnh có thời tiết riêng (`src/features/world/weather-rules.js`): tuyết ở đồng tuyết, bão cát ở sa mạc, sương mù ở đầm lầy và rừng sâu, mưa, giông và nắng gắt ở nơi khác; ban đêm không có nắng gắt. Mỗi đợt thời tiết kéo dài 1/3 ngày chơi và được tính lại từ vùng và giờ chơi, nên không cần lưu. Thời tiết hiện trên HUD, vẽ hạt mưa, tuyết, cát trên bản đồ (`overworld-weather.js`), đi vào trận hoang dã và kéo dài cả trận (mưa, nắng, bão cát, mưa đá), và làm loài hợp với nó xuất hiện gấp đôi (hệ Nước khi mưa, hệ Băng khi tuyết, hệ Ma khi sương mù...).

Mỗi vùng có bốn hang động (`caves` trong bản thiết kế, miệng hang là ô `a b c e`). Mỗi tầng hang do `src/features/world/cave-builder.js` dựng từ seed: hang đá, hang băng hoặc hang dung nham, có thang lên xuống giữa các tầng, hồ ngầm hoặc vũng dung nham, tảng đá và pha lê nép vách. Trong hang luôn tối như đêm, tầng càng sâu càng tối và Pokémon càng mạnh (+4 cấp mỗi tầng); có Pokémon hệ Lửa hoặc Điện trong đội thì vùng sáng quanh người chơi rộng hơn. Mỗi bước trên nền hang đều có thể gặp Pokémon; bơi trong hồ ngầm gặp loài nước riêng. Lưu game trong hang thì lần sau mở lại sẽ đứng trước miệng hang.

Bản đồ ngoài trời vẽ bằng bộ gạch "Pokémon Tileset from Public Tiles" (32x32) của chaoticcherrycake (DeviantArt), tổng hợp từ các tác giả của dự án Public Tiles; bản gốc và các bộ gạch tham khảo khác nằm trong `docs/map`. Toạ độ từng ô gạch ở `src/features/world/overworld-tiles.js`.

Bên trong Pokémon Center, Poké Mart, sảnh Liên đoàn, nhà dân và các gym (`src/features/world/interior.js`, `src/features/gyms/gym-system.js`) vẽ bằng bộ "4th gen Indoor Tileset" của Akizakura16, lấy từ dự án Pokémon Burning Scales của Benitex (GitHub, giấy phép CC BY-NC-SA 4.0: chỉ dùng phi thương mại, ghi công và chia sẻ cùng giấy phép). `tools/pack-indoor-atlas.mjs` cắt những ô dùng tới từ ảnh gốc trong `docs/map/gen4-indoor` thành `public/assets/map/indoor-gen4.png`. Mỗi nhà một kiểu sàn, thảm và giường. Người dân thị trấn sống theo giờ (`src/features/world/townsfolk.js`; lịch sinh hoạt và tìm đường có test ở `townsfolk-schedule.js`): mỗi nhà ba người, sáng ra phố dạo, đứng trò chuyện, ghé Mart và Pokémon Center, chiều tối về nhà; có hôm ở nhà cả ngày, có hôm đi vắng khỏi thị trấn. Trong nhà và cửa hàng chỉ thấy những ai đang thật sự ở đó, họ đi lại trong phòng và ra vào bằng cửa. Khuya thì người nhà ngủ trên giường đôi và sofa, sáng ra mới dậy. Thị trấn Liên đoàn không có nhà dân nên có các huấn luyện viên đến dự giải, ở trọ và ngủ ở Pokémon Center. Y tá và người bán hàng nhìn quanh, quay sang khi người chơi lại gần. Đồng hồ trong game chạy theo giờ chơi đã lưu, nên mở lại game thì giờ trong ngày chạy tiếp. Đứng cạnh người dân thì nói chuyện được: hộp thoại có tên và ảnh người nói, câu chào theo giờ, thời tiết hay nơi đang ở, rồi tới một mẹo về thế giới; mỗi người ba mẹo, kể lần lượt, người đang ngủ thì nói mớ. NPC trong nhà và trong gym dùng sprite đi bộ của bộ OpenMon trong `docs/trainers` (`src/features/world/npc-sprites.js`), thêm y tá Joy, cô dâu, chú rể và người gác cửa.

Pokémon trong đội đi theo người chơi được (`src/features/world/follower.js`; lối đi theo có test ở `follow-trail.js`). Chạm một ô trong thanh đội hình: người chơi tung đúng quả bóng đã bắt Pokémon đó ra trước mặt, bóng mở ra, Pokémon bung ra rồi đi theo sau đúng lối người chơi vừa qua, theo cả vào nhà, cửa hàng và gym; mở lại game thì nó vẫn ở ngoài. Thanh đội hình có cả trong nhà và gym (điện thoại xoay ngang thì nằm ở mép phải), nên gọi ra, thu về ở đâu cũng được; người dân trong phòng và ngoài phố đứng chờ Pokémon tránh đường như chờ người chơi (ai lỡ tới quá gần thì Pokémon lùi sang bên) chứ không đi xuyên qua nhau, và Pokémon hệ Lửa hoặc Điện tự toả một vòng sáng nhỏ quanh mình ở gym tối, trong hang tối và ban đêm. Chạm lần nữa để thu về bằng tia đỏ như trong trận, chạm con khác thì đổi con. Giữ lâu một ô để xem chi tiết; con đã ngất thì chạm là xem chi tiết. Ô của con đang ở ngoài hiện quả bóng nhỏ của nó. Quả bóng vẽ bằng icon vật phẩm của chính loại bóng đó (`src/rendering/ball-sprite.js`), cả lúc tung ra và thu về trong trận đấu.

### 9.3. Hệ thống chiến đấu

Game sử dụng cơ chế chiến đấu thời gian thực trên đấu trường.

Các cơ chế chiến đấu:

- Đòn đánh cận chiến.
- Tấn công lao tới.
- Đạn và kỹ năng tầm xa.
- Đòn đánh diện rộng.
- Đòn đánh có cảnh báo trước.
- Né tránh.
- Tích lực cho kỹ năng.
- Chuỗi combo.
- Thời gian hồi chiêu và thể lực.
- Thanh năng lượng Ultimate.
- Kỹ năng Ultimate theo hệ Pokémon.

Pokémon của người chơi và Pokémon do AI điều khiển đều sử dụng các cơ chế chiến đấu này.

**Engine trận mới (đang thử).** Bật ở Tuỳ chọn > Engine trận mới: trận hoang dã và trận với trainer (trừ PvP) đánh bằng engine, màn trận và sân đấu của pixelmon-battle (`src/features/battle/pb/`). Trận có loài engine chưa có, hay nạp engine lỗi, thì đánh bằng engine cũ. Các tệp của engine nằm ở `public/pb/`, chép từ kho pixelmon-battle (bản đã commit) bằng `node tools/sync-pixelmon-battle.mjs`, kèm bản vá riêng của pixelmon trong `tools/pixelmon-battle-patches/`. Công cụ còn ghi `src/data/pokemon/pixelmon-battle-keys.js` (loài và chiêu của pixelmon sang mã của engine; chiêu engine chưa có hiệu ứng thì bị khoá). Đổi danh sách loài của bản web thì chạy lại công cụ này sau `tools/pick-web-roster.mjs`.

### 9.4. Hiệu ứng đồ họa

Hệ thống đồ họa chiến đấu bao gồm:

- Hiệu ứng Ultimate riêng theo từng hệ.
- Hiệu ứng khi từng chiêu thức trúng mục tiêu.
- Đạn và hiệu ứng va chạm.
- Môi trường sân đấu.
- Khán giả hoạt ảnh.
- Hiệu ứng sát thương.
- Chế độ đồ họa pixel-art.

### 9.5. Hệ thống Gym

Kanto có tám Gym với bố cục, huấn luyện viên, câu đố và thủ lĩnh riêng.

Johto có thêm mười sáu Gym với các thử thách khác nhau.

Tiến trình vượt Gym được lưu trong game.

### 9.6. Hệ thống Pokémon League

Người chơi có thể tham gia Kanto Pokémon League sau khi thu thập đủ tám huy hiệu Gym.

Giải đấu Kanto có 32 huấn luyện viên theo thể thức loại trực tiếp.

Sau đó, Johto mở ra Silver Conference với 64 huấn luyện viên và sáu vòng thi đấu.

### 9.7. Hệ thống âm thanh

Âm nhạc và hiệu ứng được tạo trực tiếp trong trình duyệt, không cần sử dụng các file âm thanh bên ngoài.

Bao gồm:

- Nhạc thế giới mở.
- Nhạc ngày và đêm.
- Nhạc thị trấn.
- Nhạc chiến đấu.
- Nhạc Gym.
- Nhạc League.
- Âm thanh chiêu thức.
- Âm thanh thu phục Pokémon.
- Âm thanh tăng cấp.
- Âm thanh giao diện.

Âm thanh bắt đầu phát sau thao tác đầu tiên của người chơi theo quy định của trình duyệt.

---

## 10. Hướng dẫn điều khiển

### Máy tính

| Thao tác | Phím |
|---|---|
| Di chuyển | WASD / Phím mũi tên |
| Sử dụng chiêu thức 1–4 | 1, 2, 3, 4 |
| Phím thay thế chiêu thức | J, K, L, ; |
| Né tránh trong chiến đấu | Tab |
| Sử dụng Ultimate | U |
| Ném Poké Ball | Q |
| Đổi loại Poké Ball | B |
| Đổi Pokémon | E |
| Bỏ chạy khỏi trận chiến | R |
| Mở menu | Esc |
| Bật/tắt xe đạp | C |
| Mở bản đồ | M / N |
| Chuyển chế độ đồ họa chiến đấu | P |
| Chuyển chế độ bản đồ 2D/2.5D | V |

### Điện thoại

| Thao tác | Điều khiển |
|---|---|
| Di chuyển | Kéo trên nửa bên trái màn hình |
| Sử dụng chiêu thức | Các nút kỹ năng |
| Né tránh | Nút Dodge |
| Ultimate | Nút Ultimate |
| Các thao tác khác | Nút chức năng trên màn hình |

Khuyến nghị chơi ở chế độ màn hình ngang.

---

## 11. Hệ thống lưu game

Game tự động lưu tiến trình bằng `localStorage` của trình duyệt.

Một số đặc điểm:

- Dữ liệu lưu riêng trên từng thiết bị.
- Xóa dữ liệu trình duyệt có thể làm mất tiến trình.
- Tiến trình chưa được đồng bộ tự động giữa nhiều thiết bị.
- Hệ thống lưu game trên máy chủ chưa được triển khai.

---

## 12. Cấu hình và cân bằng game

Dữ liệu và các thông số cân bằng được quản lý trong những module tương ứng.

Các nhóm dữ liệu quan trọng:

- Thông tin loài Pokémon.
- Hệ Pokémon.
- Chiêu thức.
- Hệ số chỉ số Pokémon huyền thoại.
- Thời gian hồi chiêu.
- Thể lực khi né tránh.
- Cấu hình giải đấu.
- Dữ liệu từng vùng đất.
- Bộ chiêu thức học theo cấp độ.

Khi cần thay đổi chỉ số hoặc cơ chế cân bằng, hãy chỉnh sửa trong module dữ liệu phù hợp thay vì viết rải rác trong phần hiển thị hoặc giao diện.

---

## 13. Quy tắc phát triển mã nguồn

Để duy trì khả năng mở rộng, cần tuân thủ các nguyên tắc sau:

1. Tách logic gameplay khỏi phần hiển thị giao diện.
2. Tách dữ liệu game khỏi logic xử lý.
3. Không đưa toàn bộ chức năng mới vào `bootstrap.js`.
4. Đưa các chức năng phụ thuộc nền tảng vào `platform/`.
5. Ưu tiên sử dụng tài nguyên nội bộ.
6. Giữ thứ tự khởi tạo module cho đến khi các quan hệ phụ thuộc được chuẩn hóa.
7. Kiểm thử gameplay sau mỗi lần thay đổi hệ thống quan trọng.
8. Không tự ý thêm phụ thuộc tài nguyên từ bên ngoài.

### Lộ trình chuyển đổi ES Modules

Điểm khởi chạy hiện tại:

```text
src/app/entry.js
```

File này chịu trách nhiệm nạp các module theo thứ tự cần thiết.

Các hệ thống gameplay hiện vẫn sử dụng namespace chung `PG`. Việc chuyển đổi dần sang `import/export` độc lập sẽ được thực hiện trong những giai đoạn tiếp theo.

---

## 14. Quy trình quản lý mã nguồn Git

Nhánh chính:

```text
main
```

Nhánh đang dùng để phát triển kiến trúc:

```text
refactor/project-architecture
```

Quy trình làm việc đề xuất:

```bash
git status

git switch refactor/project-architecture

git add .

git commit -m "Mô tả thay đổi"

git push
```

Không đưa các thư mục thư viện đã cài hoặc bản build tự động vào repository.

Các thư mục được loại trừ trong `.gitignore`:

```text
node_modules/
dist/
```

---

## 15. Lộ trình phát triển

### Đã hoàn thành

- [x] Phân loại và tổ chức lại mã nguồn ban đầu.
- [x] Xây dựng cấu trúc thư mục theo chức năng.
- [x] Di chuyển các file JavaScript.
- [x] Chuẩn hóa vị trí CSS.
- [x] Tạo điểm khởi chạy ứng dụng tập trung.
- [x] Cài đặt và cấu hình Vite.
- [x] Gộp và nén JavaScript.
- [x] Gộp và nén CSS.
- [x] Chuẩn hóa đường dẫn sprite Pokémon.
- [x] Chuyển tài nguyên sprite vào thư mục public.
- [x] Kiểm tra bản Production Build.
- [x] Kiểm tra Production Preview.

### Kế hoạch tiếp theo

- [ ] Hoàn thiện chuyển đổi ES Modules.
- [ ] Tiếp tục chuẩn hóa kiến trúc Game Engine.
- [ ] Mở rộng hệ thống quản lý tài nguyên.
- [ ] Bổ sung kiểm thử tự động.
- [ ] Nâng cấp hệ thống lưu và quản lý dữ liệu.
- [ ] Tích hợp Capacitor.
- [ ] Xây dựng ứng dụng Android.
- [ ] Chuẩn bị hỗ trợ iOS.
- [ ] Nghiên cứu hệ thống lưu game trên máy chủ và multiplayer.

---

## 16. Các lệnh thường dùng

| Lệnh | Chức năng |
|---|---|
| `npm ci` | Cài đặt thư viện theo package-lock.json |
| `npm run dev` | Khởi động môi trường phát triển |
| `npm run build` | Đóng gói phiên bản Production |
| `npm run preview` | Chạy thử phiên bản Production |

---

## Định hướng phát triển dự án

Xây dựng một game Pokémon thế giới mở có kiến trúc rõ ràng, dễ bảo trì và có khả năng mở rộng lâu dài.

Các hệ thống gameplay, đồ họa, dữ liệu và nền tảng cần được tổ chức độc lập nhưng vẫn hoạt động thống nhất trong cùng một dự án.

Mục tiêu cuối cùng là duy trì một bộ mã nguồn dùng chung cho Web và Mobile, hạn chế tối đa việc phải viết lại gameplay cho từng nền tảng.