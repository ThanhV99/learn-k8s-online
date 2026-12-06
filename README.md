# learn-k8s-online

Học Kubernetes và thiết kế hệ thống bằng sơ đồ động, từng bước một, bằng tiếng Việt.
HTML / CSS / JS thuần — không cần cài gì, không cần build.

## Chạy

Mở thẳng `index.html` bằng trình duyệt, hoặc chạy một server tĩnh bất kỳ:

```
npx serve .
```

Phím tắt: `→` / `←` qua lại các bước · `R` chạy lại bước · `Space` bật/tắt tự chạy (kèm giọng giảng) · `V` tắt/bật tiếng · `Ctrl K` tìm bài · `Esc` đóng menu.
Địa chỉ: `#/` chọn chủ đề, `#/chu-de/<mã-chủ-đề>` danh sách bài của chủ đề, `#/<mã-bài>/<bước>` một bước trong bài (gửi link thẳng được).
Bài được tính là đã học (dấu ✓) khi bấm “✓ Xong bài” ở bước cuối.

## Cấu trúc

| File | Việc |
|---|---|
| `index.html` | khung trang |
| `styles.css` | style "giấy kem + chữ mono", sáng / tối |
| `catalog.js` | **danh mục bài**: nhóm bài (`MODULES`) và thông tin chung của từng bài (`LESSONS`: tên, tóm tắt, thời lượng, mức độ). Nạp ngay khi mở trang |
| `lessons/<mã-bài>.js` | **nội dung một bài**: sơ đồ, các bước và câu trắc nghiệm viết tay. Chỉ tải khi mở bài đó (bài Kubernetes dựa theo https://kubernetes.io/docs/tutorials/) |
| `fonts/` | font JetBrains Mono tự host (giấy phép OFL trong `fonts/OFL.txt`) |
| `app.js` | bộ chạy: danh sách bài, vẽ sơ đồ SVG, chạy gói tin, lưu tiến độ, chế độ kiểm tra |

## Kiểm tra

Tab **✍️ Kiểm tra** (địa chỉ `#/kiem-tra/<mã-bài>`) dùng chung sơ đồ của bài. Mỗi lượt gồm:

- câu trắc nghiệm viết tay trong `quiz` của file bài: `{ q, a: [đáp án đúng, sai, sai, sai], explain, step }` (đáp án đúng đặt đầu, khi hiện sẽ được xáo trộn; `step` là bước để xem lại);
- câu sinh tự động từ dữ liệu bài: **bấm vào sơ đồ** (gói tin đi tới hộp nào), **chọn lệnh** (từ `cmd`) và **sắp xếp** 4 bước.

Đúng từ 80% là đạt. Điểm cao nhất lưu trong `localStorage` (khoá `htb-quiz`). Phím tắt: `1`–`4` / `A`–`D` chọn đáp án, `→` hoặc `Enter` sang câu tiếp.

## Thêm một bài

Bài được xếp theo ba cấp trong `catalog.js`: **chủ đề** (`TOPICS`, hiện ở trang đầu `#/`) ⊃ **nhóm bài** (`MODULES`, mỗi nhóm có `topic`) ⊃ **bài** (`LESSONS`). Muốn thêm chủ đề mới: thêm vào `TOPICS` rồi tạo các nhóm bài trỏ `topic` tới nó.

1. Thêm một dòng vào `window.LESSONS` trong `catalog.js`, đặt trong đúng nhóm: `{ id, module, minutes, level, title, summary }`.
2. Tạo file `lessons/<id>.js` (tên file trùng `id`) gọi `htbLesson("<id>", { nodes, stats, steps, quiz })`:

- `nodes`: các hộp trên sơ đồ, toạ độ tâm trong khung 800 × 460.
- `stats`: các ô số liệu phía trên sơ đồ.
- `steps`: mỗi bước có `title`, `text`, `say` (lời giảng cho giọng đọc: viết để nghe, tóm ý `text` và `note`, khoảng 40–85 từ), `note`, `focus` / `dim` / `down` (tô sáng / làm mờ / đang sập),
  `stats` (giá trị ô số liệu), `badges` (nhãn nhỏ trên hộp), `cmd` (các dòng lệnh terminal; dòng bắt đầu `> ` là kết quả in ra, `# ` là chú thích) và `flows`.
- `flows`: danh sách lượt; mỗi lượt là một gói tin `[từ, tới, loại, nhãn]` hoặc mảng các gói chạy cùng lúc.
  Loại: `req`, `res`, `hs` (bắt tay / kiểm tra), `fail`.

Đường nối giữa các hộp được vẽ tự động từ các `flows`.
