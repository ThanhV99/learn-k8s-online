# Mẫu HTML cho từng component

Mọi class dưới đây đều có trong `assets/giay-kem.css`. Chữ hiển thị viết bằng tiếng Việt.

## Mục lục
1. Khung trang (topbar, layout, sidebar, stepbar)
2. Tiêu đề bài, chip, tóm tắt
3. Thẻ nội dung, ghi chú, terminal
4. Ô số liệu
5. Nút
6. Danh sách bài và danh sách bước
7. Trắc nghiệm
8. Sơ đồ SVG (hộp, đường nối, gói tin, nhãn nhỏ)

## 1. Khung trang

```html
<header class="topbar">
  <button class="icon-btn menu-btn" id="menu-btn" aria-label="Mở danh sách bài">☰</button>
  <a class="brand" href="#"><span class="brand-mark">🧩</span><span class="brand-name">Hệ thống <mark>từng bước</mark></span></a>
  <nav class="tabs" aria-label="Chế độ">
    <a class="tab on" href="#/">📖 <span>Học</span></a>
    <a class="tab" href="#/kiem-tra">✍️ <span>Kiểm tra</span></a>
  </nav>
  <label class="search"><span aria-hidden="true">⌕</span><input type="search" placeholder="Tìm bài học…"><kbd>Ctrl K</kbd></label>
  <span class="progress-pill">3/29 bài</span>
  <button class="icon-btn" aria-label="Đổi giao diện sáng / tối">◐</button>
</header>

<div class="layout">
  <aside class="sidebar"> … <p class="side-note">Tiến độ lưu ngay trên trình duyệt này.</p></aside>
  <div class="scrim"></div>            <!-- lớp phủ khi ngăn kéo mở trên điện thoại -->
  <main> … </main>
</div>

<footer class="stepbar">
  <button class="btn">← Lùi</button>
  <button class="btn go">Tiếp: Hỏi DNS →</button>
</footer>
```
- `.search` có `margin-left: auto`, nên các phần tử đứng sau nó dồn sang phải.
- Mở ngăn kéo bằng cách thêm class `nav-open` vào `body`. Bấm vào `.scrim` hoặc nhấn Esc thì gỡ class.

## 2. Tiêu đề bài

```html
<div class="crumbs">04. Kubernetes cơ bản &nbsp;/&nbsp; <b>Bài 2 / 7</b></div>
<div class="lesson-head">
  <h1>Triển khai app bằng Deployment</h1>
  <div class="chips">
    <span class="chip time">⏱ 8 phút</span><span class="chip lvl">▮ Cơ bản</span><span class="chip steps">☰ 7 bước</span>
  </div>
</div>
<p class="lesson-summary">Một câu tóm tắt vấn đề và ý chính.</p>
```

## 3. Thẻ nội dung

```html
<section class="step-card" aria-live="polite">
  <div class="step-top"><b>Hỏi DNS</b><span class="muted">Bước 2/8</span></div>
  <p>Đoạn giải thích 1–3 câu.</p>
  <pre class="cmd"><span class="ps">$</span> kubectl get pods
<span class="out">kubernetes-bootcamp-…   1/1   Running</span>
<span class="cmt"># chú thích</span></pre>
  <p class="takeaway">💡 Bài học rút ra hoặc cạm bẫy hay gặp.</p>
  <!-- biến thể phản hồi: <p class="takeaway ok">✓ Đúng rồi! …</p>  <p class="takeaway bad">✕ Chưa đúng. …</p> -->
</section>
```
- `.cmd` là `<pre>`: các dòng nối bằng `\n`, mỗi dòng bọc trong một `span` theo loại. Dấu `$` đặt `user-select: none`, nên người dùng copy lệnh không bị dính `$`.
- Thẻ lớn khác dùng `.stage-card` (thẻ sơ đồ, có `.stage-foot` với chú giải `.legend` + `.dot.req/.res/.hs`).

## 4. Ô số liệu

```html
<div class="stats">
  <div class="stat flash"><span class="k">Tổng</span><span class="v">140 ms</span></div>
  <div class="stat"><span class="k">Server sống</span><span class="v">2/3</span></div>
</div>
<span class="big-score">86%</span>   <!-- điểm lớn ở màn kết quả -->
```
- `.stats` nằm tuyệt đối ở góc trên trái của `.stage-card`, đè lên sơ đồ, nên nội dung sơ đồ cần chừa khoảng 100px phía trên. Dưới 600px nó thành một hàng riêng.
- Muốn ô nháy lại khi giá trị đổi: gỡ class `flash` rồi gắn lại (render lại HTML là đủ).

## 5. Nút

```html
<button class="btn">← Lùi</button>
<button class="btn go">Tiếp: Bắt tay TCP →</button>          <!-- hành động chính -->
<button class="btn go nudge">Tiếp →</button>                  <!-- lắc nhẹ mời bấm -->
<button class="btn go finish">✓ Xong bài · Làm bài kiểm tra →</button>  <!-- bước cuối: màu pop -->
<button class="btn go" disabled>Câu tiếp →</button>           <!-- mờ 45%, không lún -->
<button class="icon-btn" title="Chạy lại (R)">↻</button>
```
- Nút chính `.btn.go` rộng `min(520px, 60vw)` và căn trái chữ. Chữ trên nút nên ghi rõ đích đến ("Tiếp: <tên bước> →").

## 6. Danh sách bài và danh sách bước

```html
<div class="module">
  <div class="module-title"><span>Mở rộng hệ thống</span><span>1/2</span></div>
  <button class="lesson-link on done">
    <span class="no">✓</span>
    <span><span class="t">Cân bằng tải</span><span class="s">Tóm tắt một câu.</span></span>
    <span class="score">7/9</span>
  </button>
</div>

<section class="outline">
  <h2>Trong bài này</h2>
  <ol>
    <li class="seen"><button><span class="n">01</span>Bạn gõ địa chỉ</button></li>
    <li class="on"><button><span class="n">02</span>Hỏi DNS</button></li>
    <li><button><span class="n">03</span>Bắt tay TCP</button></li>
  </ol>
</section>
```
- `.on` là mục đang mở, nền pop. `.done` đổi ô số `.no` sang nền go. `.score` (tuỳ chọn) dồn sang phải.

## 7. Trắc nghiệm

```html
<div class="quiz-options">
  <button class="opt"><span class="key">A</span><span class="t">Đáp án</span></button>
  <button class="opt right" disabled><span class="key">B</span><span class="t">Đáp án đúng</span></button>
  <button class="opt wrong" disabled><span class="key">C</span><span class="t">Đáp án đã chọn sai</span></button>
  <button class="opt code"><span class="key">D</span><span class="t">kubectl rollout undo deployments/app</span></button>
  <button class="opt picked"><span class="key">2</span><span class="t">Bước đã chọn thứ 2 (câu sắp xếp)</span></button>
</div>
<p class="quiz-review"><a href="#/bai/3">↩ Xem lại bước 3 trong bài học</a></p>
<ul class="review"><li><span>Câu hỏi đã sai</span> <a href="#/bai/2">↩ bước 2</a></li></ul>
```

## 8. Sơ đồ SVG

Hộp rộng 172×62, đặt bằng `transform` tại góc trên trái (tâm trừ đi nửa kích thước):

```html
<svg id="stage" viewBox="0 0 800 460">
  <defs><pattern id="grid" width="28" height="28" patternUnits="userSpaceOnUse">
    <path d="M28 0H0V28" fill="none" stroke="var(--grid)"/></pattern></defs>
  <rect width="800" height="460" fill="url(#grid)"/>
  <g id="edges"><line class="edge on" x1="110" y1="250" x2="400" y2="250"/></g>
  <g id="nodes">
    <g class="node on" transform="translate(24 219)">           <!-- tâm (110,250) -->
      <rect class="shadow" x="3" y="4" width="172" height="62" rx="12"/>
      <rect class="box" width="172" height="62" rx="12"/>
      <text class="icon" x="14" y="40">💻</text>
      <text class="label" x="50" y="28">Trình duyệt</text>       <!-- ≤ ~14 ký tự -->
      <text class="sub" x="50" y="45">máy bạn</text>             <!-- ≤ ~17 ký tự -->
      <g class="badge-wrap" transform="translate(164 -8)">      <!-- nhãn nhỏ góc trên phải -->
        <rect class="badge-bg" x="-18" y="-11" width="36" height="22" rx="11"/>
        <text class="badge" text-anchor="middle" y="4">3</text></g>
    </g>
  </g>
  <g id="packets">
    <g class="packet req" transform="translate(250 250)">
      <circle r="8"/>
      <rect class="plabel-bg" x="-40" y="-32" width="80" height="20" rx="6"/>
      <text class="plabel" text-anchor="middle" y="-18">GET /</text></g>
  </g>
</svg>
```
- Trạng thái hộp: `.on` (đang nói tới, icon nảy), `.dim` (mờ 45%), `.down` (sập: nền đỏ nhạt, viền đỏ nét đứt, chữ đỏ), `.pick-right` / `.pick-wrong` (kết quả câu bấm sơ đồ).
- Hộp bấm được: thêm class `pickable` cho `#stage`; khi hover hoặc focus, hộp đổi nền sang `--accent-soft`.
- Đường nối: mặc định nét chấm. `.on` là nét liền màu `--text`, `.off` mờ 25% (khi bước có đường khác đang dùng).
- Độ rộng nền nhãn gói tin tính bằng `getComputedTextLength() + 14`. Gói `fail` thêm "✕ " trước nhãn.
