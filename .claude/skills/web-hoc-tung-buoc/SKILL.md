---
name: web-hoc-tung-buoc
description: Dựng hoặc mở rộng website học kiểu "Hệ thống từng bước", nội dung bằng tiếng Việt. Mỗi bài là một sơ đồ SVG gồm các hộp, gói tin chạy giữa các hộp theo từng bước, có thẻ giải thích, khung lệnh terminal và tab Kiểm tra (trắc nghiệm, bấm vào sơ đồ, sắp xếp). Giao diện "giấy kem + chữ mono" viền mực bóng cứng, HTML/CSS/JS thuần không build. Dùng skill này mỗi khi người dùng muốn làm trang/website/khóa học/bài giảng tương tác dạy một chủ đề kỹ thuật (thiết kế hệ thống, mạng, Kubernetes, Docker, database, bảo mật, giao thức…) bằng sơ đồ động hoặc "từng bước", muốn thêm bài/nhóm bài/câu kiểm tra theo style của site này, hoặc nói "làm giống trang học này", "style như he-thong-tung-buoc", "interactive step-by-step diagram explainer", kể cả khi họ không nhắc tên skill.
---

# Website học từng bước bằng sơ đồ động

Thể loại: **một trang web học tương tác**. Người học đi qua từng bước; ở mỗi bước, các gói tin chạy trên sơ đồ để cho thấy chuyện gì xảy ra, kèm một đoạn giải thích ngắn. Học xong thì làm bài kiểm tra ngay trên cùng sơ đồ. Mục tiêu là *nhìn thấy* hệ thống vận hành, không phải đọc một bức tường chữ.

Bản tham chiếu: nếu thư mục làm việc có `index.html`, `app.js`, `styles.css`, `lessons*.js`, `quiz-data.js` của dự án he-thong-tung-buoc, đó là bản mẫu chuẩn. Đọc chúng trước khi thêm bài hay đổi giao diện, và giữ đúng quy ước. Khi dựng site mới ở chỗ khác, làm theo mô tả dưới đây. Code tự viết, nhưng giữ nguyên cấu trúc, cách diễn đạt và cảm giác giao diện.

## Nguyên tắc cốt lõi (và lý do)

1. **Sơ đồ là nội dung chính, không phải hình minh hoạ.** Mỗi bước phải làm sơ đồ thay đổi: gói tin chạy, hộp sáng lên, hộp sập, số liệu đổi. Bước nào chỉ có chữ thì người học tưởng trang đứng yên. Nếu một bước không có gói tin nào, hiện nhắc "👉 Bấm Tiếp…".
2. **Mỗi bước một ý.** Tiêu đề bước ngắn, giải thích 1–3 câu. Ý phụ hay mẹo để vào `note` (💡), đừng nhồi vào `text`.
3. **Dữ liệu tách khỏi bộ chạy.** Bài học là object dữ liệu (`window.LESSONS`). Bộ chạy (`app.js`) đọc dữ liệu rồi tự vẽ sơ đồ, tự nối đường, tự sinh câu kiểm tra. Thêm bài chỉ cần sửa dữ liệu, không sửa code.
4. **Không build, không thư viện.** Mở thẳng `index.html` là chạy. Script cổ điển (không dùng module) giao tiếp qua biến `window.*`. Chỉ tải font từ ngoài. Nhờ vậy site đưa lên GitHub Pages hay mở offline đều được, không cần server hay database. Tiến độ lưu trong `localStorage`.
5. **Tiếng Việt tự nhiên.** Viết cho người mới, câu ngắn, giải thích thuật ngữ ngay lần đầu xuất hiện: "Pod, đơn vị nhỏ nhất…". Giữ nguyên từ khoá kỹ thuật tiếng Anh (Pod, Service, cache miss). Code và comment trong code cũng viết tiếng Việt.
6. **Số liệu là minh hoạ.** Thời gian hay tải trong bài dùng để so sánh tương đối. Ghi rõ điều đó trong comment của dữ liệu.

## Cấu trúc file

```
index.html     khung trang: thanh trên (thương hiệu, tab Học/Kiểm tra, tìm kiếm, tiến độ, nút sáng/tối),
               thanh bên (danh sách bài theo nhóm), main (crumbs, tiêu đề + chip, tóm tắt, thẻ sơ đồ,
               thẻ giải thích bước, thẻ kiểm tra, mục lục bước), thanh nút dưới cùng (Lùi / Tiếp)
styles.css     toàn bộ style, biến màu sáng/tối, responsive
lessons.js     window.MODULES (nhóm bài) + window.LESSONS (bài)
lessons-<chủ đề>.js   (tuỳ chọn) nhóm bài lớn tách file, dùng MODULES.push / LESSONS.push
quiz-data.js   window.QUIZ[mã bài] = câu trắc nghiệm viết tay
app.js         bộ chạy (một IIFE): vẽ sơ đồ, chạy gói tin, điều hướng, chế độ kiểm tra, lưu tiến độ
```

Thứ tự nạp: `lessons*.js` → `quiz-data.js` → `app.js`, tất cả đặt cuối `<body>`.

## Dữ liệu bài học

```js
{
  id: "can-bang-tai", module: "mo-rong",            // id dùng trên URL: chữ thường, không dấu, gạch nối
  title: "Cân bằng tải", summary: "Một câu nói bài này giải quyết vấn đề gì.",
  minutes: 7, level: "Cơ bản",                       // Cơ bản | Trung bình | Nâng cao
  nodes: { lb: { x: 400, y: 250, icon: "⚖️", label: "Load balancer", sub: "round robin" }, … },
  stats: [["song", "Server sống"], ["moi", "Mỗi server"]],   // ô số liệu trên sơ đồ
  steps: [{
    title: "Server 2 sập",
    text: "Giải thích 1–3 câu.",
    note: "Mẹo / lưu ý (tuỳ chọn)",
    focus: ["lb"], down: ["s2"], dim: ["users"],    // tô sáng / đang sập / làm mờ (chỉ cho bước này)
    flows: [ ["lb","s1","hs","/health"],             // một gói = một lượt
             [["lb","s2","fail","/health"], ["lb","s3","hs","/health"]] ],  // mảng gói = chạy cùng lúc
    stats: { song: "2/3" },                          // CỘNG DỒN: giữ nguyên tới khi bước sau ghi đè
    badges: { queue: "1.200" },                      // CỘNG DỒN; đặt "" để ẩn
    cmd: ["kubectl get pods", "> 1/1 Running", "# chú thích"],  // khung terminal: "> " = kết quả in ra, "# " = chú thích
  }],
}
```

Các loại gói tin:
- `req`: màu cam, request.
- `res`: màu xanh lá, response.
- `hs`: vòng tròn rỗng viền xanh dương, dùng cho bắt tay hoặc kiểm tra.
- `fail`: màu đỏ, dừng ở 62% quãng đường, nhãn có thêm "✕".

Đường nối giữa các hộp **tự sinh** từ mọi cặp hộp xuất hiện trong `flows` của cả bài. Bước nào dùng đường nào thì đường đó đậm lên, các đường khác mờ đi. Gói tin của lượt cuối nằm lại ở đích cho tới khi sang bước khác.

## Bố cục sơ đồ

Khung vẽ là `viewBox 0 0 800 460`. Mỗi hộp rộng 172×62, toạ độ `x`, `y` trong dữ liệu là **tâm** hộp. Các vị trí dùng tốt:
- **3 cột**: x = 110 / 400 / 690.
- **Hàng**: y = 110 / 250 / 390, hoặc 100 / 250 / 400.
- **4 hộp một hàng**: x = 100 / 300 / 500 / 700.
- Không đặt hộp cao hơn y ≈ 100, vì hàng ô số liệu nằm đè lên góc trên của sơ đồ.
- **Đường chéo không được cắt qua hộp thứ ba.** Tính trước, hoặc đổi chỗ hộp (xem `references/thiet-ke-bai.md`).
- **Chữ trong hộp**: icon emoji nằm bên trái. `label` tối đa khoảng 14 ký tự (13px, đậm). `sub` tối đa khoảng 17 ký tự (10.5px, màu nhạt). Dài hơn sẽ tràn khỏi hộp.
- **Số hộp**: 4–7 hộp mỗi bài là vừa. Nhiều đối tượng giống nhau thì gộp lại, ví dụ một hộp "Pod 3 … 5" thay cho 3 hộp.

## Giao diện "giấy kem + chữ mono"

Đọc `references/style.md` để lấy đúng giá trị màu và các mẫu CSS. Tóm tắt:
- **Nền và chữ**: nền kem `#f4ebe0`, thẻ `#fbf7f1`, mực nâu đen `#1d1b18`, nhấn màu gạch `#a8481c`.
- **Màu trạng thái**: "pop" cam đào cho mục đang chọn, "go" xanh lá nhạt cho nút đi tiếp hoặc đã xong. Có bản tối tương ứng qua `prefers-color-scheme` và `[data-theme]`.
- **Font**: JetBrains Mono cho mọi chữ. Tiêu đề rất đậm (800), letter-spacing âm.
- **Viền và bóng**: viền 1px rõ nét, bo 8–12px. Bóng đổ cứng, không nhoè, ví dụ `box-shadow: 1.5px 1.5px 0 var(--ink-edge)`. Khi bấm, nút dịch xuống đúng bằng độ dài bóng và mất bóng.
- **Nền sơ đồ**: lưới ô 28px rất mờ. Đường nối là nét chấm; đường đang dùng thì liền và đậm.
- **Khung terminal**: luôn nền tối ở cả hai giao diện. `$` màu cam, kết quả in ra màu xanh nhạt, chú thích màu xám.
- **Chip**: "⏱ N phút", "▮ Cấp độ", "☰ N bước", mỗi chip một màu pastel, viền mực.
- **Không dùng**: gradient loè loẹt, bóng mờ, ảnh minh hoạ. Icon chỉ dùng emoji.

## Hành vi và điều hướng

- **URL**: `#/<mã-bài>/<bước>` (bước đếm từ 1) và `#/kiem-tra/<mã-bài>`. Dùng `history.replaceState` khi đổi bước để gửi link thẳng tới một bước được.
- **Phím tắt**:
  - Chế độ Học: `→`/`←` đổi bước, `R` chạy lại bước, `Ctrl K` tìm bài, `Esc` đóng menu.
  - Chế độ Kiểm tra: `1–4` hoặc `A–D` chọn đáp án, `→`/`Enter` sang câu tiếp.
- **Nút Tiếp** ghi rõ đích đến: "Tiếp: <tên bước sau> →". Ở bước cuối nút đổi thành "✓ Xong bài · Làm bài kiểm tra →". Bước đầu không có gói tin thì nút nhúc nhích nhẹ (nudge) để gợi ý bấm.
- **Thanh bên**: nhóm bài kèm đếm xong/tổng. Bài đã xong hiện ✓ nền xanh. Tìm kiếm không phân biệt dấu (chuẩn hoá NFD, bỏ dấu, đ→d).
- **Chuyển động**: gói tin *luôn* chạy, kể cả khi hệ điều hành bật giảm chuyển động, vì đó là nội dung bài. Chỉ hiệu ứng trang trí (icon nảy, nút nudge, ô số nháy) mới tắt theo `prefers-reduced-motion`.
- **Lưu trữ**: các khoá `localStorage` có tiền tố riêng (vd `htb-done`, `htb-theme`, `htb-quiz`). Bọc mọi thao tác trong try/catch vì chế độ ẩn danh có thể chặn `localStorage`.
- **Responsive**:
  - Dưới 900px: thanh bên thành ngăn kéo trượt ra, có lớp phủ tối phía sau.
  - Dưới 600px: sơ đồ giữ `min-width: 640px` và cuộn ngang thay vì thu nhỏ quá mức; tab chỉ còn icon.

## Chế độ Kiểm tra

Đặt trong cùng trang, chuyển qua tab Học/Kiểm tra trên thanh trên cùng, dùng chung sơ đồ. Mỗi bài có khoảng 7–9 câu, gồm 4 dạng:
1. **Trắc nghiệm viết tay** (`quiz-data.js`): `{ q, a: [đúng, sai, sai, sai], explain, step }`. Đáp án đúng luôn đặt đầu và được xáo khi hiện. Mỗi bài 3 câu hỏi về *hiểu biết* (vì sao, chuyện gì xảy ra nếu…), không hỏi thuộc lòng. Đáp án sai phải hợp lý, là những hiểu lầm hay gặp.
2. **Bấm vào sơ đồ** (tự sinh): "Ở bước X, gói tin xuất phát từ A. Nó đi tới hộp nào?". Hộp chọn sai tô đỏ, hộp đúng tô xanh, rồi gói tin chạy cho xem. Bỏ qua những bước mà lượt đầu có nhiều gói cùng xuất phát từ một hộp, vì như vậy sẽ có nhiều đáp án đúng.
3. **Chọn lệnh** (tự sinh từ `cmd`): đáp án sai lấy từ lệnh của các bước khác.
4. **Sắp xếp** 4 bước liên tiếp (tự sinh). Bấm lại bước vừa chọn để bỏ chọn.

Trong lúc làm, ô số liệu đổi thành Câu / Đúng / Sai. Sau mỗi câu hiện ✓/✕ kèm giải thích, và link "↩ Xem lại bước N" về đúng bước trong bài học. Màn kết quả hiện phần trăm (≥ 80% là đạt), danh sách câu sai, nút "↻ Làm lại" và "Học bài tiếp →". Thanh bên hiện điểm cao nhất của từng bài.

## Viết một bài

Đọc `references/thiet-ke-bai.md` để có quy trình chi tiết và một ví dụ hoàn chỉnh. Tóm tắt quy trình:
1. Chọn **câu chuyện**: một request hay một sự cố đi xuyên qua hệ thống. Gói tin chính là nhân vật.
2. Liệt kê 4–7 hộp và xếp lên lưới. Hộp gửi request đặt bên trái, nơi lưu dữ liệu đặt bên phải hoặc phía dưới.
3. Viết 6–9 bước theo mạch: bối cảnh → luồng bình thường → sự cố hoặc giới hạn → cách xử lý → tổng kết. Nên có ít nhất một bước "hỏng" (`down`, `fail`), vì đó là lúc người học hiểu sâu nhất.
4. Chọn 2–4 ô số liệu thay đổi theo bước, ví dụ độ trễ, số bản, hit/miss.
5. Viết 3 câu trắc nghiệm cho bài.

## Kiểm tra trước khi giao

- `node --check` mọi file `.js`.
- **Nạp dữ liệu bằng Node với `window` giả** (`global.window = {}` rồi `require` các file dữ liệu) để kiểm tra:
  - id hộp trong `focus`/`dim`/`down`/`flows`/`badges` có tồn tại;
  - khoá trong `stats` của bước có khai báo trong `stats` của bài;
  - `module` có trong `MODULES`, và bài xếp đúng thứ tự nhóm;
  - không trùng id;
  - `step` trong câu kiểm tra nằm trong phạm vi số bước.
- **Kiểm tra hình học**:
  - hộp không chồng nhau (cách nhau ít nhất 192 theo x hoặc 82 theo y);
  - không đoạn nối nào cắt qua hộp thứ ba (lấy mẫu các điểm trên đoạn, cộng lề 10px);
  - độ dài `label`/`sub` nằm trong giới hạn.
- **Mở bằng server tĩnh** (vd `npx serve .`) rồi xem thật trong trình duyệt nếu có công cụ:
  - một bài ở bước có gói tin;
  - một câu "bấm vào sơ đồ";
  - màn kết quả;
  - khổ 390px.
