---
name: giao-dien-giay-kem
description: Hệ thống thiết kế "giấy kem + chữ mono" của website Hệ thống từng bước. Gồm token màu sáng/tối, font JetBrains Mono, viền mực và bóng đổ cứng, các component (thanh trên, tab, nút, chip, thẻ, ô số liệu, khung terminal, ghi chú 💡, danh sách bài, đáp án trắc nghiệm, thanh nút dưới), animation (gói tin chạy trên SVG, nảy, nudge, nháy, bấm lún) và quy tắc responsive / reduced-motion. Kèm file CSS đầy đủ và trang trưng bày component. Dùng skill này mỗi khi cần dựng hoặc sửa giao diện, màu, font, nút, thẻ, hiệu ứng, sơ đồ SVG theo style của site này, làm trang mới "cùng style", thêm component mới cho khớp, hoặc khi người dùng nói "style giấy kem", "chữ mono", "bóng cứng", "giống giao diện he-thong-tung-buoc", kể cả khi trang đó không phải trang học.
---

# Giao diện "giấy kem + chữ mono"

Cảm giác cần đạt: **một tờ sổ tay kỹ thuật in trên giấy kem**. Mực nâu đen, viền rõ nét. Bóng đổ cứng, lệch như được in chồng (không nhoè). Toàn bộ chữ là font mono. Điểm nhấn màu đào ("pop") cho thứ đang chọn, xanh lá nhạt ("go") cho hành động đi tiếp hoặc đã xong. Giao diện ấm, rõ, hơi "thủ công", không bóng bẩy.

## Bắt đầu nhanh

- **Dùng nguyên `assets/giay-kem.css`.** Đây là bản đầy đủ đang chạy trên site, gồm token, layout, component, SVG và responsive. Chép vào dự án rồi dựng HTML theo các mẫu trong `references/components.md`.
- **Xem trực quan bằng `assets/demo.html`**: trang trưng bày mọi component ở cả giao diện sáng và tối. Mở cạnh file CSS là chạy.
- **Chỉ cần vài component?** Chép phần token (`:root` cùng hai khối tối) và phần CSS của component đó. Mọi component chỉ dựa vào biến CSS, không phụ thuộc lẫn nhau.
- **Trước khi thêm component mới**, đọc phần "Ngôn ngữ thiết kế" bên dưới để nó khớp với phần còn lại.

## Ngôn ngữ thiết kế (và lý do)

1. **Bóng cứng thay cho bóng mờ.** `box-shadow: 1.5px 1.5px 0 <màu viền>` cho phần tử nhỏ, `2px 3px 0` cho thẻ lớn. Bóng không blur, lệch xuống phải. Đây là dấu hiệu nhận diện chính: trông như giấy cắt dán, thấy rõ phần tử nào nổi lên và bấm được.
2. **Bấm thì lún.** Khi `:active`, phần tử dịch đúng bằng độ lệch của bóng (`translate(1.5px,1.5px)`) và mất bóng, trong `.06s`. Cảm giác như ấn nút thật.
3. **Viền luôn có.** 1px `--line-strong` cho phần tử thường, `--ink-edge` (mực) cho thứ cần nổi như chip, logo, hộp sơ đồ. Bo góc 8–12px, viên thuốc (99px) cho pill/chip.
4. **Màu có vai trò cố định**, không dùng lung tung:
   - `--pop` (đào): đang chọn, vị trí hiện tại, kết thúc.
   - `--go` (xanh lá nhạt): đi tiếp, đã xong, đúng.
   - `--bad` / `--bad-soft`: sập, sai, lỗi.
   - `--accent` (gạch): link, focus, ghi chú 💡.
   - `--req` / `--res` / `--hs`: chỉ dùng cho gói tin request / response / bắt tay.
5. **Một font cho tất cả**: JetBrains Mono 400–800. Phân cấp bằng độ đậm và cỡ chữ, không đổi font. Tiêu đề lớn đậm 800 với letter-spacing âm. Nhãn nhỏ thì IN HOA, giãn chữ, màu `--muted`.
6. **Icon là emoji.** Không dùng bộ icon, không dùng ảnh. Emoji nằm trong ô vuông viền mực khi cần làm logo (`.brand-mark`).
7. **Sáng và tối bình đẳng.** Mọi màu đi qua biến. Bản tối giữ tinh thần đó: nền nâu đen ấm, mực gần đen cho viền/bóng, màu nhấn dịu hơn. Theme tối áp theo `prefers-color-scheme`, có thể ép bằng `html[data-theme="light|dark"]`.
8. **Không dùng**: gradient trang trí, bóng mờ, glassmorphism dày, bo tròn quá mức, ảnh nền. Ngoại lệ: thanh trên mờ nhẹ 8px để đọc được khi cuộn, và thanh nút dưới có gradient từ trong suốt sang `--bg` để che nội dung bên dưới.

## Token

| Nhóm | Sáng | Tối | Dùng cho |
|---|---|---|---|
| `--bg` / `--card` / `--sheet` | #f4ebe0 / #fbf7f1 / #f8f1e7 | #211e1a / #28241f / #25211c | nền trang / thẻ / khối phụ |
| `--text` / `--muted` | #1d1b18 / #6f6658 | #efe6d6 / #a3998b | chữ / chữ phụ |
| `--line` / `--line-strong` / `--ink-edge` | #ddd3c5 / #b9ab97 / #1d1b18 | #3a342c / #5a5045 / #050403 | viền nhạt / viền + bóng thường / viền mực |
| `--accent` / `--accent-soft` | #a8481c / #fbe1c8 | #e08a5c / #43301f | link, focus, ghi chú |
| `--pop` / `-ink` / `-edge` | #ffcd8f / #321c10 / #8c4c23 | #e9a865 / #241306 / #050403 | đang chọn |
| `--go` / `-ink` / `-edge` | #cfe3ad / #1f3b1c / #3b5a2a | #5c7a3e / #f1f7e6 / #050403 | đi tiếp, đúng, xong |
| `--req` `--res` `--hs` | #e07b39 #4f9a4a #5a6fb0 | #f09a5c #7fc278 #8fa3e6 | gói tin |
| `--bad` / `--bad-soft` | #b8322a / #f7dcd6 | #ec8a7e / #3e2420 | lỗi, sập, sai |
| `--chip-time` `-lvl` `-steps` | #f8e6c4 #e1edd2 #e6defa | #3a2e18 #2b3622 #2f2742 | nền chip pastel |
| `--node` / `--node-on` / `--grid` | #fffaf3 / #ffe2b8 / mực 7% | #2e2924 / #4a3622 / kem 6% | hộp SVG, lưới nền |

**Khung terminal** luôn tối ở cả hai theme. Các màu viết thẳng, không qua biến: nền `#1d1b18`, chữ `#efe6d6`, `$` `#e9a865`, kết quả in ra `#a3c98a`, chú thích `#8f877b`.

## Kích thước

- **Chữ**:
  - body 13.5px/1.6;
  - đoạn nội dung 14px;
  - h1 `clamp(22px, 3.2vw, 32px)` / 800 / -1px;
  - tiêu đề thẻ 16px/700;
  - nhãn nhỏ 9.5–12px / 700–800 / IN HOA / .5–.6px;
  - số liệu 15px/800 tabular-nums.
- **Bo góc**: 3 (mark), 5–6 (kbd, key), 7–9 (tab, nút, ô), 10–12 (thẻ, hộp SVG), 99px (pill, chip).
- **Khoảng cách**: bội số 2–4px. Phần tử con cách nhau 6–10px, padding thẻ 14×16, khoảng cách lưới 20px.
- **Bố cục**: thanh bên 280px + nội dung, rộng tối đa 1240px. Thanh trên `sticky`; thanh nút dưới `fixed`, nên nội dung chừa 100px phía dưới.

## Component

Các component có sẵn trong CSS. Mẫu HTML và các biến thể nằm ở `references/components.md`.

| Nhóm | Component |
|---|---|
| Khung trang | `.topbar`, `.brand` (+ `.brand-mark`, `mark`), `.tabs`/`.tab.on`, `.search` + `kbd`, `.progress-pill`, `.icon-btn`, `.layout`, `.sidebar` + `.scrim` (ngăn kéo trên điện thoại), `.stepbar` |
| Điều hướng | `.module` + `.module-title`, `.lesson-link` (`.on`, `.done`, `.no`, `.t`, `.s`, `.score`), `.crumbs`, `.outline` (danh sách bước, `.seen`, `.on`) |
| Nội dung | `h1`, `.chips` + `.chip.time/.lvl/.steps`, `.lesson-summary`, `.step-card` (+ `.step-top`), `.takeaway` (💡, biến thể `.ok`/`.bad`), `.cmd` (terminal: `.ps`, `.out`, `.cmt`) |
| Số liệu | `.stats` + `.stat` (`.k` nhãn, `.v` giá trị, `.flash`), `.big-score` |
| Hành động | `.btn`, `.btn.go`, `.btn.go.finish`, `.btn.go.nudge`, `:disabled` |
| Trắc nghiệm | `.quiz-options` + `.opt` (`.key`, `.t`, `.code`, `.picked`, `.right`, `.wrong`), `.quiz-review`, `.review` |
| Sơ đồ SVG | `#stage` (viewBox 800×460, lưới 28px), `.edge` (`.on`/`.off`), `.node` (`.shadow`, `.box`, `.icon`, `.label`, `.sub`, `.on`/`.dim`/`.down`/`.pick-right`/`.pick-wrong`, `.badge-wrap`), `.packet.req/.res/.hs/.fail` + `.plabel` |

## Animation

Chi tiết và code JS ở `references/animation.md`. Tóm tắt:

| Hiệu ứng | Thông số | Tắt khi reduced-motion? |
|---|---|---|
| Bấm lún (nút, tab, đáp án) | translate 1.5px + mất bóng, `.06s` | không (phản hồi thao tác) |
| Hover | đổi `border-color` sang `--text`; không phóng to, không đổi bóng | không |
| Gói tin chạy trên đường nối | 900ms, easeInOutQuad, nghỉ 120ms giữa các lượt; `fail` dừng ở 62%; gói không thuộc lượt cuối mờ dần 500ms | **không**, vì đây là nội dung |
| Icon hộp đang nói tới nảy (`bob`) | lên 3px, chu kỳ 1.6s | có |
| Nút “Tiếp” lắc mời bấm (`nudge`) | 1.8s, đứng yên 70% chu kỳ rồi lắc 4px | có |
| Ô số liệu vừa đổi nháy (`flash`) | nền `--pop` → trong suốt, .6s | có |
| Đường nối / hộp đổi trạng thái | `transition: stroke/fill .2s` | không |
| Ngăn kéo thanh bên | `transform .2s ease` | có |

Nguyên tắc: chuyển động **mang thông tin** thì giữ nguyên, chuyển động **trang trí** thì tôn trọng `prefers-reduced-motion`. Không dùng hiệu ứng vào/ra trang, parallax hay spinner.

## Responsive và truy cập

- **Dưới 900px**: thanh bên thành ngăn kéo trượt từ trái (`body.nav-open`) có lớp phủ tối phía sau; hiện nút ☰; ẩn pill tiến độ.
- **Dưới 600px**:
  - ẩn chữ thương hiệu, `kbd` và chữ trong tab (chỉ còn icon);
  - ô tìm kiếm co giãn theo chỗ trống;
  - ô số liệu rời khỏi sơ đồ thành hàng riêng;
  - sơ đồ giữ `min-width: 640px` và cuộn ngang, để chữ trên sơ đồ vẫn đọc được thay vì bị thu nhỏ;
  - nút Tiếp chiếm hết phần còn lại.
- **Truy cập**:
  - `:focus-visible` dùng outline 2px `--accent` lệch 2px;
  - vùng nội dung đổi theo bước có `aria-live="polite"`;
  - nút chỉ có icon phải có `aria-label`;
  - hộp SVG bấm được thì gắn `tabindex="0" role="button" aria-label`.
- Bọc mọi thao tác `localStorage` trong try/catch.

## Kiểm tra khi thêm hoặc sửa giao diện

- Xem cả hai theme: bấm ◐ hoặc đặt `data-theme`. Màu mới phải có bản tối.
- Xem ở 1280px, 900px và 390px.
- Bật giả lập `prefers-reduced-motion`: hiệu ứng trang trí phải dừng, gói tin vẫn chạy.
- Phần tử bấm được phải đủ ba trạng thái: hover viền đậm, active lún, focus-visible outline.
