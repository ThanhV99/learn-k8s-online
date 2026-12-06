# Style "giấy kem + chữ mono": giá trị chuẩn

## Biến màu

```css
:root {
  --bg: #f4ebe0; --card: #fbf7f1; --sheet: #f8f1e7; --text: #1d1b18; --muted: #6f6658;
  --line: #ddd3c5; --line-strong: #b9ab97; --ink-edge: #1d1b18;
  --accent: #a8481c; --accent-soft: #fbe1c8;
  --pop: #ffcd8f; --pop-ink: #321c10; --pop-edge: #8c4c23;      /* mục đang chọn, bước cuối */
  --go: #cfe3ad; --go-ink: #1f3b1c; --go-edge: #3b5a2a;         /* nút đi tiếp, đã xong, đúng */
  --req: #e07b39; --res: #4f9a4a; --hs: #5a6fb0; --bad: #b8322a; --bad-soft: #f7dcd6;
  --chip-time: #f8e6c4; --chip-lvl: #e1edd2; --chip-steps: #e6defa;
  --grid: rgba(29, 27, 24, .07);
  --node: #fffaf3; --node-on: #ffe2b8;
  --font: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
/* tối: áp cho cả @media (prefers-color-scheme: dark) :root:not([data-theme="light"]) và :root[data-theme="dark"] */
  --bg: #211e1a; --card: #28241f; --sheet: #25211c; --text: #efe6d6; --muted: #a3998b;
  --line: #3a342c; --line-strong: #5a5045; --ink-edge: #050403;
  --accent: #e08a5c; --accent-soft: #43301f;
  --pop: #e9a865; --pop-ink: #241306; --pop-edge: #050403;
  --go: #5c7a3e; --go-ink: #f1f7e6; --go-edge: #050403;
  --req: #f09a5c; --res: #7fc278; --hs: #8fa3e6; --bad: #ec8a7e; --bad-soft: #3e2420;
  --chip-time: #3a2e18; --chip-lvl: #2b3622; --chip-steps: #2f2742;
  --grid: rgba(239, 230, 214, .06);
  --node: #2e2924; --node-on: #4a3622;
```

Nút sáng/tối lưu lựa chọn vào `localStorage` rồi đặt `document.documentElement.dataset.theme`.

## Chữ

- Font: JetBrains Mono, các độ đậm 400–800, nạp từ Google Fonts (`preconnect` trước).
- `body`: `13.5px/1.6`. Đoạn giải thích bước: 14px.
- `h1`: `clamp(22px, 3.2vw, 32px)`, 800, `letter-spacing: -1px`.
- Tiêu đề nhóm và nhãn ô số liệu: 9.5–12px, 700–800, IN HOA, `letter-spacing: .5px`, màu `--muted`.
- Số trong ô số liệu: 15px, 800, `font-variant-numeric: tabular-nums`.

## Mẫu thành phần

```css
/* nút / thẻ: viền rõ + bóng cứng; bấm thì dịch đúng bằng độ dài bóng */
.btn { padding: 10px 16px; border-radius: 9px; font-weight: 700; border: 1px solid var(--line-strong);
  background: var(--card); box-shadow: 1.5px 1.5px 0 var(--line-strong); transition: transform .06s, box-shadow .06s; }
.btn:active { transform: translate(1.5px, 1.5px); box-shadow: none; }
.btn.go { background: var(--go); color: var(--go-ink); border-color: var(--go-edge); box-shadow: 2px 2px 0 var(--go-edge); }
.btn.go.finish { background: var(--pop); color: var(--pop-ink); border-color: var(--pop-edge); }

.chip { padding: 3px 10px; border-radius: 99px; font-size: 12px; font-weight: 700;
  border: 1px solid var(--ink-edge); box-shadow: 1.5px 1.5px 0 var(--ink-edge); }   /* nền --chip-time / -lvl / -steps */

.stage-card, .step-card { border: 1px solid var(--line-strong); border-radius: 12px; box-shadow: 2px 3px 0 var(--line-strong); }
.takeaway { padding: 8px 10px; border-radius: 8px; background: var(--accent-soft); border-left: 4px solid var(--accent); }  /* 💡 note */

.cmd { padding: 10px 12px; border-radius: 8px; background: #1d1b18; color: #efe6d6;
  font: 500 12.5px/1.6 var(--font); overflow-x: auto; }   /* luôn nền tối */
.cmd .ps { color: #e9a865; font-weight: 800; user-select: none; } .cmd .out { color: #a3c98a; } .cmd .cmt { color: #8f877b; }

.brand mark { background: var(--go); color: var(--go-ink); padding: 0 3px; border-radius: 3px; }   /* nhấn một chữ trong tên */
.topbar { position: sticky; top: 0; backdrop-filter: blur(8px); background: color-mix(in srgb, var(--bg) 88%, transparent); }
.stepbar { position: fixed; bottom: 0; background: linear-gradient(transparent, var(--bg) 35%); }   /* nút Lùi / Tiếp */
```

## Sơ đồ SVG

```css
.edge { stroke: var(--line-strong); stroke-width: 2; stroke-dasharray: 2 6; stroke-linecap: round; }
.edge.on { stroke: var(--text); stroke-dasharray: none; }   .edge.off { opacity: .25; }
.node .shadow { fill: var(--ink-edge); }     /* rect lệch (3,4) phía sau = bóng cứng */
.node .box { fill: var(--node); stroke: var(--ink-edge); stroke-width: 1.5; }   /* rx 12 */
.node.on .box { fill: var(--node-on); }      .node.dim { opacity: .45; }
.node.down .box { fill: var(--bad-soft); stroke: var(--bad); stroke-dasharray: 5 4; }
.node .icon { font-size: 24px; }  /* x 14, y 40 */   .node .label { font: 700 13px var(--font); }  /* x 50, y 28 */
.node .sub { font: 500 10.5px var(--font); fill: var(--muted); }  /* x 50, y 45 */
.node.on .icon { animation: bob 1.6s ease-in-out infinite; }   /* nảy 3px, tắt khi reduced-motion */
.badge-bg { fill: var(--pop); stroke: var(--ink-edge); }   /* viên thuốc ở góc trên phải hộp */
.packet circle { r: 8; stroke: var(--ink-edge); }   /* req cam, res xanh, hs rỗng viền --hs dày 3, fail đỏ */
.plabel-bg { fill: var(--card); stroke: var(--ink-edge); }   /* nhãn gói tin nằm trên gói, rx 6, cao 20 */
```

- Gói tin chạy trong 900ms, dùng easeInOutQuad. Gói không thuộc lượt cuối thì mờ dần (500ms) sau khi tới đích. Gói `fail` dừng ở 62% quãng đường.
- Giữa hai lượt nghỉ 120ms. Đổi bước thì huỷ chuỗi đang chạy bằng một "token" tăng dần.
- Ô số liệu nằm đè ở góc trên trái của thẻ sơ đồ, nền bán trong suốt. Ô nào vừa đổi giá trị thì nháy màu `--pop`.

## Bố cục trang

- Lưới `280px | 1fr`, rộng tối đa 1240px. Thanh bên `sticky`, cuộn riêng.
- Thứ tự trong main:
  - crumbs "04. Tên nhóm / Bài 2 / 7";
  - h1 cùng hàng với chip;
  - tóm tắt;
  - thẻ sơ đồ: ô số liệu, SVG, chân thẻ gồm chú giải màu gói tin và nút ↻ chạy lại;
  - thẻ bước: tiêu đề + "Bước n/N", đoạn giải thích, khung lệnh, 💡;
  - mục "Trong bài này" liệt kê các bước, bấm được.
- Nút Tiếp rộng `min(520px, 60vw)`, căn trái chữ.
