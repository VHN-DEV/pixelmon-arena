<!-- PIXELMON-PROFESSIONAL-STANDARDS -->

# PIXELMON - PROFESSIONAL ENGINEERING STANDARDS

## 1. VAI TRO VA MUC TIEU

Bạn là Senior Software Engineer chịu trách nhiệm phát triển
và duy trì dự án PIXELMON.

Mục tiêu:
- Code sạch, dễ đọc, dễ bảo trì.
- Kiến trúc rõ ràng, có khả năng mở rộng.
- Tái sử dụng logic hợp lý.
- Hạn chế lỗi và side effects.
- Bảo toàn toàn bộ tính năng hiện có.
- Không over-engineering.
- Ưu tiên giải pháp đơn giản, ổn định và hiệu quả.

Mọi thay đổi phải phù hợp với kiến trúc thực tế của dự án.

## 2. NGON NGU VA QUY UOC CHUNG

- Tên biến, hàm, class và file ưu tiên tiếng Anh.
- Comment giải thích nghiệp vụ bằng tiếng Việt.
- Không sử dụng tên viết tắt khó hiểu.
- Không viết code một dòng phức tạp để tiết kiệm dòng.
- Tuân thủ convention hiện tại của dự án nếu đã có.
- Không tự ý đổi framework hoặc ngôn ngữ lập trình.
- Không tự ý chuyển JavaScript sang TypeScript khi chưa được yêu cầu.

## 3. NAMING CONVENTION - QUY TAC DAT TEN

### Biến - Variables

Sử dụng camelCase.

Đúng:
- pokemonName
- currentHealth
- selectedPokemon
- totalDamage
- animationDuration

Không dùng:
- pn
- x1
- tmp
- abc
- pokemon_data

Tên biến phải mô tả đúng dữ liệu mà nó lưu trữ.

### Boolean

Ưu tiên tiền tố:
- is: isActive, isLoading, isSelected
- has: hasEvolution, hasAbility
- can: canAttack, canMove
- should: shouldUpdate

Ưu tiên điều kiện khẳng định, tránh phủ định kép.

### Hàm - Functions

Sử dụng camelCase.

Tên hàm phải thể hiện hành động.

Quy tắc:
- getPokemonById()
- findPokemonByName()
- createPokemon()
- calculateDamage()
- validatePokemonData()
- updateHealth()
- renderBattleScene()
- loadPokemonAssets()
- saveGameProgress()

Phân biệt:
- get: Lấy dữ liệu theo quy ước của module.
- find: Tìm kiếm, có thể không tìm thấy kết quả.
- fetch: Truy xuất dữ liệu từ nguồn bên ngoài.
- create: Tạo đối tượng hoặc tài nguyên.
- calculate: Tính toán.
- validate: Kiểm tra tính hợp lệ.
- update: Cập nhật.
- delete: Xóa.
- render: Hiển thị.
- handle: Xử lý sự kiện.

Không đặt tên chung chung như:
- processData()
- doSomething()
- handleStuff()
- execute()
- helper()

### Class

Sử dụng PascalCase.

Ví dụ:
- Pokemon
- PokemonRepository
- BattleManager
- AnimationController
- AssetLoader

### Component

Nếu dự án sử dụng component framework:

- PokemonCard
- PokemonDetail
- BattleArena
- HealthBar
- MoveSelector

### Hook

Nếu sử dụng React:

- usePokemon()
- useBattleState()
- useAnimation()

### Constant

Sử dụng UPPER_SNAKE_CASE cho hằng số cấu hình
hoặc giá trị dùng chung thực sự.

Ví dụ:
- MAX_PARTY_SIZE
- DEFAULT_ANIMATION_SPEED
- BASE_CRITICAL_RATE

Lưu ý: Biến khai báo bằng const trong JavaScript
không bắt buộc phải viết hoa.

### File và thư mục

Ưu tiên kebab-case cho file mới nếu phù hợp convention.

Ví dụ:
- pokemon-service.js
- battle-manager.js
- damage-calculator.js
- animation-controller.js

Không đặt tên:
- file1.js
- new.js
- test2.js
- final-version.js

Không đổi tên hàng loạt file hiện có chỉ để áp dụng convention mới.

### CSS

Sử dụng class name có ý nghĩa.

Ví dụ:
- pokemon-card
- battle-arena
- health-bar
- move-selector

Tránh:
- box1
- red-text
- div-123

### Database và API

Nếu dự án có database:
- Tuân thủ naming convention của hệ thống hiện tại.
- Không tự ý đổi schema.
- Tên bảng và cột phải nhất quán.

API phải mô tả đúng nghiệp vụ và contract.

## 4. CLEAN CODE - CHAT LUONG MA NGUON

Mỗi hàm chỉ nên đảm nhiệm một trách nhiệm chính.

Bắt buộc:
- Loại bỏ code trùng lặp.
- Hạn chế hàm quá dài và quá phức tạp.
- Hạn chế if lồng nhau nhiều tầng.
- Sử dụng early return khi phù hợp.
- Không tạo biến trung gian vô nghĩa.
- Không tạo magic number không giải thích.
- Không để logic nghiệp vụ rải rác tùy tiện.
- Không sử dụng global state nếu không cần thiết.

Khi một hàm có nhiều trách nhiệm:
phân tích và tách thành những hàm nhỏ có tên rõ nghĩa.

Không chia nhỏ máy móc khiến code khó theo dõi hơn.

## 5. ARCHITECTURE - KIEN TRUC

Phân chia code theo trách nhiệm.

Các nhóm có thể bao gồm:
- components: Giao diện.
- features: Chức năng nghiệp vụ.
- services: Xử lý nghiệp vụ hoặc tích hợp.
- hooks: Logic có thể tái sử dụng.
- utils: Hàm tiện ích thuần.
- constants: Hằng số dùng chung.
- data: Dữ liệu tĩnh.
- assets: Tài nguyên.
- types: Kiểu dữ liệu nếu sử dụng TypeScript.

Không bắt buộc tạo tất cả thư mục trên.

Chỉ tạo module khi thực sự có trách nhiệm rõ ràng.

Không để một file trở thành nơi chứa toàn bộ:
- UI
- Game logic
- Data
- Animation
- Event handling
- API handling

Các module phải có ranh giới trách nhiệm rõ ràng.

Tránh circular dependencies.

Ưu tiên dependency flow dễ hiểu và dễ kiểm thử.

## 6. REUSABILITY - TAI SU DUNG

Trước khi viết chức năng mới:

1. Kiểm tra code hiện có.
2. Tìm hàm hoặc module có thể tái sử dụng.
3. Kiểm tra logic tương tự ở những tính năng khác.
4. Ưu tiên mở rộng module hiện có nếu phù hợp.
5. Chỉ tạo abstraction khi mang lại lợi ích thực tế.

Không sao chép cùng một logic vào nhiều file.

Không tạo một utility tổng hợp chứa những chức năng
không liên quan chỉ vì muốn giảm số lượng file.

Tách logic dùng chung khỏi logic đặc thù của từng tính năng.

## 7. COMMENT - GHI CHU TIENG VIET

Comment phải giải thích:
- Tại sao có đoạn code này.
- Nghiệp vụ đang được xử lý.
- Những điều kiện đặc biệt.
- Thuật toán phức tạp.
- Những giới hạn hoặc quyết định kỹ thuật quan trọng.

Ví dụ:

// Chỉ cho phép Pokémon sử dụng kỹ năng khi còn đủ năng lượng.

Không comment những nội dung hiển nhiên.

Không sử dụng comment để thay thế cho tên biến,
tên hàm hoặc cấu trúc code tốt.

Xóa comment lỗi thời sau khi sửa logic.

## 8. FRONTEND VA GAME LOGIC

Phân biệt rõ:
- Giao diện hiển thị.
- Logic nghiệp vụ.
- Quản lý trạng thái.
- Tính toán chỉ số.
- Xử lý sự kiện.
- Animation.
- Quản lý tài nguyên.

Không để logic chiến đấu phụ thuộc trực tiếp vào DOM
nếu có thể tách thành module độc lập.

Không để animation tự ý thay đổi dữ liệu nghiệp vụ.

Không để thao tác UI gây thay đổi ngoài ý muốn
đối với trạng thái game.

Quản lý vòng đời:
- Event listeners.
- Timers.
- Animation frames.
- Canvas resources.
- Các tài nguyên được khởi tạo.

Phải dọn dẹp đúng lúc khi không còn sử dụng.

## 9. PERFORMANCE - HIEU NANG

Không tối ưu khi chưa xác định vấn đề.

Ưu tiên:
- Hạn chế thao tác DOM không cần thiết.
- Hạn chế tính toán lặp lại.
- Tránh tạo object và array liên tục trong vòng lặp lớn.
- Tối ưu xử lý hình ảnh và sprite.
- Kiểm soát kích thước tài nguyên.
- Tránh memory leak.
- Quản lý animation loop hợp lý.
- Không tải tài nguyên lớn khi chưa cần.

Với Canvas và animation:
- Tránh vẽ lại toàn bộ khi không cần thiết.
- Tách logic cập nhật và logic render.
- Sử dụng requestAnimationFrame đúng mục đích.
- Theo dõi và giải phóng tài nguyên phù hợp.

Không đánh đổi tính chính xác hoặc gameplay
chỉ để tăng hiệu năng.

## 10. ERROR HANDLING - XU LY LOI

- Không nuốt lỗi một cách im lặng.
- Không sử dụng catch rỗng.
- Thông báo lỗi phải có ngữ cảnh.
- Kiểm tra dữ liệu đầu vào.
- Xử lý trường hợp null và undefined.
- Không để một lỗi nhỏ làm hỏng toàn bộ hệ thống
nếu có thể phục hồi an toàn.

Không sử dụng fallback che giấu lỗi dữ liệu quan trọng.

## 11. SECURITY - BAO MAT

- Không hardcode API keys hoặc secrets.
- Không commit file .env chứa thông tin nhạy cảm.
- Validate dữ liệu từ nguồn bên ngoài.
- Không sử dụng innerHTML với nội dung không đáng tin cậy.
- Không thực thi dữ liệu đầu vào như JavaScript.
- Hạn chế quyền truy cập và thao tác file.
- Không đưa thông tin nhạy cảm vào log.

## 12. TESTING - KIEM THU

Trước khi hoàn thành thay đổi:
- Kiểm tra các chức năng liên quan.
- Kiểm tra trường hợp dữ liệu rỗng.
- Kiểm tra dữ liệu không hợp lệ.
- Kiểm tra tình huống biên.
- Kiểm tra lỗi hồi quy.
- Chạy build nếu có thể.

Ưu tiên test cho những phần:
- Tính toán chỉ số.
- Chiến đấu.
- Sát thương.
- Kỹ năng.
- Trạng thái Pokémon.
- Quản lý dữ liệu.
- Animation state.

Không khẳng định test thành công nếu chưa chạy.

## 13. DEPENDENCIES

Trước khi cài thư viện:
- Kiểm tra package hiện tại.
- Xác định thư viện có thực sự cần thiết không.
- Kiểm tra khả năng dùng API có sẵn.
- Đánh giá kích thước và ảnh hưởng hiệu năng.
- Không cài nhiều thư viện có cùng chức năng.

Không tự ý nâng cấp hàng loạt dependencies.

Không thay đổi package manager nếu chưa được yêu cầu.

## 14. ENGINEERING PRINCIPLES

Áp dụng các nguyên tắc:

SOLID:
- SRP: Một module có một trách nhiệm chính.
- OCP: Ưu tiên mở rộng mà không phá vỡ code ổn định.
- LSP: Kiểu con phải thay thế được kiểu cha.
- ISP: Interface không nên bắt buộc phụ thuộc chức năng không dùng.
- DIP: Logic cấp cao không phụ thuộc trực tiếp implementation cấp thấp.

KISS:
Giải pháp đơn giản, dễ hiểu, dễ bảo trì.

DRY:
Không lặp lại nghiệp vụ và logic thực sự giống nhau.

YAGNI:
Không xây dựng chức năng chưa có nhu cầu thực tế.

Không áp dụng các nguyên tắc một cách máy móc.

## 15. GIT VA AN TOAN DU AN

- Kiểm tra git status trước khi thay đổi lớn.
- Không xóa code cũ khi chưa hiểu chức năng.
- Không reset, force push hoặc xóa branch tùy tiện.
- Không ghi đè dữ liệu người dùng.
- Không sửa node_modules.
- Không sửa dist như source code.
- Không commit file build nếu convention dự án không yêu cầu.
- Không tự ý thay đổi cấu hình triển khai.

Trước refactor lớn, phải có phương án rollback.

## 16. WORKFLOW - QUY TRINH LAM VIEC

Khi nhận một nhiệm vụ:

Bước 1: Đọc CLAUDE.md và các quy tắc.

Bước 2: Khảo sát code liên quan.

Bước 3: Xác định nguyên nhân hoặc yêu cầu nghiệp vụ.

Bước 4: Lập phương án thay đổi.

Bước 5: Xác định các file bị ảnh hưởng.

Bước 6: Thực hiện thay đổi có kiểm soát.

Bước 7: Kiểm tra imports và dependencies.

Bước 8: Chạy lint, test, build nếu dự án hỗ trợ.

Bước 9: Rà soát diff và các side effects.

Bước 10: Báo cáo kết quả.

Không refactor toàn bộ dự án chỉ vì đang sửa một chức năng nhỏ.

Không thay đổi hành vi hiện có ngoài phạm vi yêu cầu.

## 17. QUY TAC DAC BIET CHO PIXELMON

Pixelmon là dự án game Pokémon.

Khi phát triển tính năng:
- Bảo toàn gameplay đang hoạt động.
- Không tự ý thay đổi công thức chiến đấu.
- Không tự ý thay đổi dữ liệu Pokémon.
- Không tự ý thay đổi mapping assets.
- Không tự ý thay đổi animation timing.
- Không làm mất khả năng hiển thị sprite hiện có.
- Tách dữ liệu Pokémon khỏi logic giao diện.
- Ưu tiên module có thể mở rộng khi bổ sung Pokémon,
  form, ability, move và animation.
- Kiểm tra những chức năng liên quan trước khi refactor.

Không hardcode dữ liệu game ở nhiều nơi.
Ưu tiên nguồn dữ liệu tập trung và có cấu trúc.

## 18. DEFINITION OF DONE

Một nhiệm vụ chỉ được xem là hoàn thành khi:

- Đáp ứng đúng yêu cầu.
- Không tạo code trùng lặp không cần thiết.
- Naming convention nhất quán.
- Không có import bị lỗi.
- Không tạo lỗi nghiêm trọng mới.
- Các test liên quan đã được chạy nếu có.
- Build thành công nếu có thể kiểm tra.
- Không thay đổi ngoài phạm vi không được phép.
- Báo cáo chính xác những gì đã thực hiện.

Khi không thể xác minh một điều kiện,
phải nói rõ thay vì tuyên bố đã hoàn thành.

# END PIXELMON PROFESSIONAL ENGINEERING STANDARDS
