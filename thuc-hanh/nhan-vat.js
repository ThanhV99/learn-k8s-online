/* learn-k8s-online — tab Thực hành: nhân vật "Pháp sư sấm sét" (thử nghiệm hiệu ứng pixel art).
   Ảnh lấy từ pixelfx (github.com/patch-gg/pixelfx, MIT, xem thuc-hanh/fx/NOTICE.md): mỗi chiêu là một sprite sheet đã
   có sẵn nhân vật, bù nhìn, lấy đà, khựng khi trúng và rung; file này chỉ phát lần lượt từng khung lên canvas.
   Thông số khung nằm trong fx/sheets.js (window.HTB_FX_SHEETS). Ảnh chỉ tải khi bấm chiêu lần đầu.
   game.js gọi HTB_HERO.mount(phần tử) ở trang chủ tab Thực hành và HTB_HERO.stop() khi rời trang. */
(() => {
  // sân khấu cố định để đổi chiêu không làm nhảy bố cục; chân nhân vật luôn đứng trên vạch sàn FLOOR
  const SW = 320, SH = 280, FLOOR = 250;
  const SKILLS = [
    { id: "goi-set", icon: "⚡", name: "Gọi sét",
      desc: "Giơ tay, ấn chú hiện dưới chân mục tiêu, vung tay xuống là một tia sét lớn giáng thẳng xuống. Mục tiêu còn giật thêm vài nhịp dư chấn." },
    { id: "set-lan", icon: "🔗", name: "Sét lan",
      desc: "Một tia sét bắn ra từ tay rồi nhảy lần lượt qua ba mục tiêu. Mỗi mục tiêu loé sáng, toé lửa và tiếp đất, đến cuối thì chuỗi sét đứt." },
    { id: "sam-no", icon: "💥", name: "Sấm nổ",
      desc: "Gồng người rồi bung ra một tiếng sấm quanh mình: chớp trắng, sét đâm xuống sàn, vòng xung kích quét ngang làm mục tiêu bật lùi." },
  ];
  const imgs = {};           // id → Promise<Image>
  let host = null, cv = null, ctx = null, cur = null, raf = 0, token = 0;

  const loadImg = id => imgs[id] ||= new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => { delete imgs[id]; reject(new Error(id)); };
    im.src = window.HTB_FX_SHEETS[id].img;
  });

  // nền tối (glow trong ảnh là màu có alpha, chỉ đẹp trên nền tối) + sàn gạch
  function backdrop() {
    ctx.fillStyle = "#15131c"; ctx.fillRect(0, 0, SW, SH);
    ctx.fillStyle = "#221f2e"; ctx.fillRect(0, FLOOR, SW, SH - FLOOR);
    ctx.fillStyle = "#3a3550"; ctx.fillRect(0, FLOOR, SW, 1);
    ctx.fillStyle = "#1b1926";
    for (let y = FLOOR + 8, r = 0; y < SH; y += 8, r++) {
      ctx.fillRect(0, y, SW, 1);
      for (let x = r % 2 ? 8 : 0; x < SW; x += 16) ctx.fillRect(x, y - 7, 1, 7);
    }
  }
  function drawFrame(sheet, im, k) {
    backdrop();
    const sx = (k % sheet.cols) * sheet.w, sy = Math.floor(k / sheet.cols) * sheet.h;
    const ox = Math.round((SW - sheet.w) / 2), oy = FLOOR - sheet.pivot[1];
    ctx.drawImage(im, sx, sy, sheet.w, sheet.h, ox, oy, sheet.w, sheet.h);
  }

  function setStatus(text) { const s = host && host.querySelector(".g-hero-status"); if (s) s.textContent = text; }
  function markButtons() {
    host.querySelectorAll("[data-skill]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.skill === cur)));
    const sk = SKILLS.find(s => s.id === cur);
    host.querySelector(".g-hero-desc").innerHTML = sk ? `<b>${sk.icon} ${sk.name}.</b> ${sk.desc}` : "Chọn một chiêu bên dưới để xem pháp sư ra đòn.";
  }

  async function play(id) {
    const tk = ++token, sheet = window.HTB_FX_SHEETS[id];
    cancelAnimationFrame(raf);
    cur = id; markButtons();
    setStatus("Đang tải chiêu…");
    let im;
    try { im = await loadImg(id); }
    catch (e) { if (tk === token) setStatus("⚠️ Không tải được ảnh chiêu này."); return; }
    if (tk !== token || !host) return;
    setStatus("");
    const t0 = performance.now(), last = sheet.frames - 1;
    const tick = now => {
      if (tk !== token) return;
      const k = Math.min(last, Math.floor((now - t0) * sheet.fps / 1000));
      drawFrame(sheet, im, k);
      if (k < last) raf = requestAnimationFrame(tick);
      else setStatus("Xong chiêu. Bấm lại để xem lần nữa.");
    };
    raf = requestAnimationFrame(tick);
  }

  function onClick(e) {
    const b = e.target.closest("[data-skill]");
    if (b && host.contains(b)) play(b.dataset.skill);
  }

  window.HTB_HERO = {
    mount(el) {
      this.stop();
      if (!el || !window.HTB_FX_SHEETS) return;
      host = el;
      host.innerHTML = `<div class="card g-hero-card">
          <canvas class="g-hero-stage" width="${SW}" height="${SH}" role="img" aria-label="Pháp sư sấm sét ra chiêu vào bù nhìn tập đánh"></canvas>
          <div class="g-hero-side">
            <p class="g-hero-desc"></p>
            <div class="g-hero-skills" role="group" aria-label="Chiêu của pháp sư">${SKILLS.map(s =>
              `<button class="btn" data-skill="${s.id}" aria-pressed="false">${s.icon} ${s.name}</button>`).join("")}</div>
            <p class="g-hero-status" aria-live="polite"></p>
            <p class="g-hero-credit">Hiệu ứng: <a href="https://github.com/patch-gg/pixelfx" target="_blank" rel="noopener">pixelfx</a> (MIT)</p>
          </div>
        </div>`;
      cv = host.querySelector("canvas"); ctx = cv.getContext("2d");
      host.addEventListener("click", onClick);
      backdrop(); markButtons();
      // khung đầu của chiêu nhẹ nhất: nhân vật đứng chờ trước bù nhìn
      const tk = token;
      loadImg("set-lan").then(im => { if (tk === token && !cur) drawFrame(window.HTB_FX_SHEETS["set-lan"], im, 0); }, () => {});
    },
    stop() {
      token++; cancelAnimationFrame(raf);
      if (host) host.removeEventListener("click", onClick);
      host = cv = ctx = cur = null;
    },
  };
})();
