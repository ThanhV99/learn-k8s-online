# Animation

## Keyframes CSS (đã có trong giay-kem.css)

```css
@keyframes bob   { 50% { transform: translateY(-3px); } }                       /* icon hộp .node.on */
.node.on .icon { animation: bob 1.6s ease-in-out infinite; transform-box: fill-box; transform-origin: 50% 100%; }

@keyframes nudge { 0%, 70%, 100% { transform: none; } 80% { transform: translateX(4px); } 90% { transform: translateX(-2px); } }
.btn.go.nudge { animation: nudge 1.8s ease-in-out infinite; }                  /* mời bấm Tiếp */

@keyframes flash { from { background: var(--pop); } }                          /* ô số vừa đổi */
.stat.flash { animation: flash .6s ease-out; }

/* bấm lún */
.btn, .icon-btn, .opt { transition: transform .06s, box-shadow .06s; }
.btn:active:not(:disabled) { transform: translate(1.5px, 1.5px); box-shadow: none; }

@media (prefers-reduced-motion: reduce) {
  .node.on .icon, .btn.go.nudge { animation: none; }
  .sidebar, .stat.flash { transition: none; animation: none; }
}
```

## Gói tin chạy trên sơ đồ (JS)

Gói tin **là nội dung** nên luôn chạy, kể cả khi người dùng bật giảm chuyển động. Đừng tắt nó theo `prefers-reduced-motion`. Hệ điều hành Windows bật cờ này khá phổ biến, và nếu tắt thì người học sẽ không thấy gì chạy cả.

```js
const NODE_W = 172, NODE_H = 62;
const ease = t => t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;   // easeInOutQuad

// điểm trên mép hộp A (fromA) hoặc hộp B, theo hướng A → B, để gói tin xuất phát/dừng ở viền hộp chứ không ở tâm
function edgePoint(A, B, fromA) {
  const dx = B.x - A.x, dy = B.y - A.y;
  const t = Math.min((NODE_W / 2 + 4) / Math.abs(dx || 1e-9), (NODE_H / 2 + 6) / Math.abs(dy || 1e-9));
  return fromA ? { x: A.x + dx * t, y: A.y + dy * t } : { x: B.x - dx * t, y: B.y - dy * t };
}

let runToken = 0;   // tăng mỗi lần đổi bước → mọi gói đang chạy của bước cũ tự huỷ

// keep = gói thuộc lượt cuối của bước: nằm lại ở đích để người học nhìn kết quả
function movePacket(nodes, [a, b, type, label], token, keep) {
  const A = nodes[a], B = nodes[b], p0 = edgePoint(A, B, true), p1 = edgePoint(A, B, false);
  const stopAt = type === "fail" ? .62 : 1;                 // gói thất bại dừng giữa đường
  const g = svgEl("g", { class: `packet ${type}` }, packetsLayer);
  svgEl("circle", { r: 8 }, g);
  if (label) {
    const bg = svgEl("rect", { class: "plabel-bg", rx: 6, height: 20, y: -32 }, g);
    const tx = svgEl("text", { class: "plabel", "text-anchor": "middle", y: -18 }, g);
    tx.textContent = type === "fail" ? "✕ " + label : label;
    const w = tx.getComputedTextLength() + 14; bg.setAttribute("width", w); bg.setAttribute("x", -w / 2);
  }
  const place = t => g.setAttribute("transform", `translate(${p0.x + (p1.x - p0.x) * t} ${p0.y + (p1.y - p0.y) * t})`);
  return new Promise(resolve => {
    const t0 = performance.now();
    const frame = now => {
      if (token !== runToken) { g.remove(); return resolve(); }
      const k = Math.min(1, (now - t0) / 900);              // 900ms mỗi chặng
      place(ease(k) * stopAt);
      if (k < 1) return requestAnimationFrame(frame);
      if (!keep) {                                          // mờ dần rồi xoá
        const fade = () => g.remove();
        g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, delay: type === "fail" ? 500 : 250, fill: "forwards" })
          .finished.then(fade, fade);
      }
      resolve();
    };
    requestAnimationFrame(frame);
  });
}

// các lượt chạy nối tiếp; các gói trong cùng một lượt chạy song song
async function runFlows(nodes, groups) {
  const token = ++runToken;
  packetsLayer.innerHTML = "";
  for (const [i, group] of groups.entries()) {
    if (token !== runToken) return;
    const last = i === groups.length - 1;
    await Promise.all(group.map(f => movePacket(nodes, f, token, last)));
    if (!last) await new Promise(r => setTimeout(r, 120));
  }
}
```

## Nhịp điệu

- Một chặng 900ms là đủ chậm để mắt theo kịp, đủ nhanh để không phải chờ. Một bước tối đa khoảng 6 lượt, tức khoảng 6 giây.
- Gói `fail` mờ chậm hơn (bắt đầu sau 500ms thay vì 250ms) để người xem kịp thấy dấu ✕.
- Khi đổi bước, tô lại trạng thái hộp và đường nối ngay lập tức. Chỉ gói tin là chuyển động.
- Phản hồi thao tác (bấm lún .06s, đổi màu đáp án) phải tức thì. Không dùng hiệu ứng chờ hay spinner.
