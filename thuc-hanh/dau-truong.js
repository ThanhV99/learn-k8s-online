/* learn-k8s-online — tab Thực hành: "Đấu trường", hai nhân vật pixel art tự đánh nhau (thử nghiệm).
   Vẽ trực tiếp bằng pixelfx (github.com/patch-gg/pixelfx, MIT): fx/pixelfx.js là bản đóng gói (fx/dong-goi.mjs), tải khi mở
   đấu trường lần đầu, đặt window.PIXELFX. Mỗi chiêu là một "act" của pixelfx (lấy đà, ra đòn, khựng khi trúng, rung, hồi);
   file này lo phần trận đấu: lượt đánh, bước tới đúng tầm chiêu, phản ứng khi trúng đòn (loé màu, bật lùi, mất máu), K.O.
   Hai đấu sĩ đều là hình nhân mặc định của pixelfx, tô lại màu theo phe (chỉ tô điểm ảnh của thân, không tô hiệu ứng).
   game.js gọi HTB_ARENA.mount(phần tử) ở trang chủ tab Thực hành và HTB_ARENA.stop() khi rời trang. */
(() => {
  const W = 400, H = 270, FLOOR = 250;        // khung pixel; chân nhân vật đứng trên vạch sàn FLOOR
  const EDGE = 26, WALK_SPEED = 75, STEP = 1 / 60, PAUSE = 0.55, KO_WAIT = 3.2;
  const BUNDLE = "thuc-hanh/fx/pixelfx.js";

  // tư thế (pose) theo từ vựng của pixelfx: tay (fx, fy, bx, by) và chân (ffx, fbx) tính bằng px từ chân, y âm là lên trên
  const READY = { crouch: 3, fx: 11, fy: -21, bx: 9, by: -21, ffx: 7, fbx: -7 };
  const FIGHTERS = [
    { name: "Pháp sư Sấm", icon: "⚡", base: { ...READY, fx: 9, fy: -24, bx: 5, by: -19 },
      ramp: ["#141a3d", "#26357d", "#3f5cc0", "#6f93ea", "#b9d0ff"],
      moves: [
        { id: "lightning/thunderclap", name: "Sấm nổ", dmg: 22 },
        { id: "moves/lightning-call", name: "Gọi sét", dmg: 30 },
        { id: "arcane/arcane-missiles", name: "Tên phép", dmg: 20 },
      ] },
    { name: "Kiếm sĩ Lửa", icon: "🔥", base: { ...READY, weapon: "sword", fx: 12, fy: -21, sa: -0.85 },
      ramp: ["#33100f", "#6e1d18", "#ad3a26", "#e2703f", "#ffc08e"],
      moves: [
        { id: "melee/sword-slash", name: "Chém", dmg: 14, fire: true },
        { id: "melee/double-slash", name: "Chém đôi", dmg: 18, fire: true },
        { id: "moves/sword-combo", name: "Liên hoàn kiếm", dmg: 27, fire: true },
        { id: "moves/dash-strike", name: "Lướt chém", dmg: 22, fire: true },
        { id: "fire/fire-ring", name: "Vòng lửa", dmg: 24 },
      ] },
  ];

  let PX = null, loading = null;
  const loadBundle = () => loading ||= new Promise((resolve, reject) => {
    if (window.PIXELFX) return resolve(window.PIXELFX);
    const tag = document.createElement("script");
    tag.src = BUNDLE;
    tag.onload = () => resolve(window.PIXELFX);
    tag.onerror = () => { tag.remove(); loading = null; reject(new Error(BUNDLE)); };
    document.head.appendChild(tag);
  });

  // một "act" không có hiệu ứng, chỉ có tư thế: dùng cho đứng chờ, bước đi, trúng đòn, gục, ăn mừng
  const poseMod = (poses, duration) => ({ meta: { duration, size: [64, 64], origin: [32, 60] }, draw() {}, act: { poses, hits: [] } });
  const idleMod = base => poseMod([[0, base]], 1);
  function walkMod(base, dx, dur) {
    const keys = [], n = Math.max(2, Math.round(dur * 8));
    for (let i = 0; i <= n; i++) {
      const u = i / n, odd = i % 2;
      keys.push([u * dur, { ...base, x: dx * u, crouch: (base.crouch ?? 0) + (odd ? 1 : 0),
        ffx: i === n ? base.ffx : odd ? 8 : -3, fbx: i === n ? base.fbx : odd ? -8 : 4, ffy: odd ? -1 : -3 }]);
    }
    return poseMod(keys, dur);
  }
  const hurtMod = (base, back) => poseMod([
    [0, { ...base, lean: -6, crouch: 5, x: -back * 0.4, fy: base.fy - 4, by: base.by - 3 }, "snap"],
    [0.16, { ...base, lean: -4, crouch: 4, x: -back }],
    [0.42, { ...base, x: -back }],
  ], 0.42);
  const koMod = base => poseMod([
    [0, { ...base, lean: -8, crouch: 6, x: -6, fy: base.fy - 6 }, "snap"],
    [0.3, { ...base, lean: 6, crouch: 12, x: -10, fx: 8, fy: -10, bx: 4, by: -9, ffx: 8, fbx: -8 }],
    [0.7, { ...base, lean: 12, crouch: 15, x: -10, fx: 9, fy: -5, bx: 5, by: -5, ffx: 9, fbx: -9 }],
  ], 0.7);
  const winMod = base => poseMod([
    [0, base],
    [0.25, { ...base, crouch: 1, fx: -5, fy: -40, bx: 7, by: -40, sa: -1.5 }],
    [0.5, { ...base, crouch: 2, fx: -5, fy: -38, bx: 7, by: -38, sa: -1.5 }],
  ], 0.5);

  // ---------- trạng thái trận ----------
  let host = null, cv = null, ctx = null, img = null, F = null, T = null, E = null, BG = null;
  let raf = 0, last = 0, acc = 0, paused = false, slow = false, visible = true, io = null, token = 0;
  let M = null;   // { f: [2 đấu sĩ], turn, phase, wait, round, winner }

  function fighter(i) {
    const d = FIGHTERS[i], dir = i === 0 ? 1 : -1, x = i === 0 ? 120 : 280;
    return { ...d, i, dir, x, hp: 100, act: null, origin: x, mode: "idle", lastMove: null,
      flashT: 0, skin: null, skinT: 0, ramp32: d.ramp.map(PX.hex) };
  }
  // act đặt tại gốc o (tọa độ khung); thân nhân vật nằm ở o + pose.x * dir
  function play(f, mod, o, opts = {}) {
    f.origin = o;
    f.act = PX.createAct(mod, { x: o, y: FLOOR, flip: f.dir < 0, seed: 1 + Math.floor(Math.random() * 999), ...opts });
    return f.act;
  }
  const bodyX = f => f.origin + (f.act && f.act.pose ? (f.act.pose.x ?? 0) : 0) * f.dir;
  function idle(f) { f.x = Math.round(bodyX(f)); f.mode = "idle"; play(f, idleMod(f.base), f.x); }

  function newMatch() {
    M = { f: [fighter(0), fighter(1)], turn: Math.random() < 0.5 ? 0 : 1, phase: "wait", wait: 0.8, round: (M ? M.round : 0) + 1, winner: null, move: null };
    M.f.forEach(idle);
    renderHud("Vào trận!");
  }

  // khoảng cách thân-thân mà chiêu cần = vị trí mục tiêu trong chiêu - vị trí chân lúc bắt đầu chiêu
  function moveInfo(mv) {
    const mod = PX.FX[mv.id], a = mod.act, keys = a.poses;
    const tx = (a.targets ?? [a.target])[0].x ?? 66, x0 = keys[0][1].x ?? 0, x1 = keys[keys.length - 1][1].x ?? 0;
    const hits = a.hits.filter(h => h.target !== false && ((h.push ?? 1.2) > 0 || h.stop));
    return { mod, tx, x0, x1, need: tx - x0, nHits: Math.max(1, hits.length) };
  }
  function pickMove(att, def) {
    const options = att.moves.filter(mv => mv !== att.lastMove).map(mv => ({ mv, ...moveInfo(mv) }))
      .map(o => ({ ...o, at: def.x - o.need * att.dir }))
    const fit = options.filter(o => o.at >= EDGE && o.at <= W - EDGE);
    if (fit.length) return fit[Math.floor(Math.random() * fit.length)];
    // bị dồn sát mép, không chiêu nào đúng tầm: chọn chiêu cần lùi ít nhất và đánh từ sát mép
    const o = options.sort((p, q) => Math.abs(p.at - Math.min(W - EDGE, Math.max(EDGE, p.at))) - Math.abs(q.at - Math.min(W - EDGE, Math.max(EDGE, q.at))))[0];
    return o && { ...o, at: Math.min(W - EDGE, Math.max(EDGE, o.at)) };
  }

  function startTurn() {
    const att = M.f[M.turn], def = M.f[1 - M.turn];
    const mv = pickMove(att, def);
    M.move = mv; att.lastMove = mv.mv;
    const dx = (mv.at - att.x) * att.dir;
    if (Math.abs(dx) >= 2) {
      att.mode = "walk"; play(att, walkMod(att.base, dx, Math.abs(dx) / WALK_SPEED), att.x);
      M.phase = "walk";
    } else beginAttack();
  }
  function beginAttack() {
    const att = M.f[M.turn], def = M.f[1 - M.turn], mv = M.move;
    att.x = Math.round(bodyX(att));
    att.mode = "attack";
    const o = att.x - mv.x0 * att.dir;
    const act = play(att, mv.mod, o, mv.mv.fire ? { palette: PX.PAL.fire } : {});
    act.onHit = h => onHit(att, def, h);
    M.phase = "attack";
    renderHud(`${att.icon} ${att.name} dùng ${mv.mv.name}!`);
  }
  function onHit(att, def, h) {
    if (h.target === false) return;
    if (!((h.push ?? 1.2) > 0 || h.stop)) { if (h.skin === null) def.skin = null; return; }   // mốc "hết hiệu ứng" của chiêu
    def.flashT = 0.07;
    if (h.skin) { def.skin = PX.SKINS[h.skin]; def.skinT = 0.7; }
    if (def.mode === "ko") return;
    def.hp = Math.max(0, def.hp - Math.round(M.move.mv.dmg / M.move.nHits));
    const back = Math.min(8, 1 + (h.push ?? 1.2) * 1.6) / Math.sqrt(M.move.nHits), room = def.dir < 0 ? W - EDGE - def.x : def.x - EDGE;
    def.x = Math.round(bodyX(def));   // chiêu nhiều nhát thì mỗi nhát đẩy ít hơn, để các nhát sau vẫn trúng
    if (def.hp <= 0) { def.mode = "ko"; play(def, koMod(def.base), def.x); }
    else { def.mode = "hurt"; play(def, hurtMod(def.base, Math.max(0, Math.min(back, room))), def.x); }
    renderHud();
  }

  // ---------- cập nhật mỗi nhịp (STEP giây) ----------
  function step(dt) {
    const att = M.f[M.turn], def = M.f[1 - M.turn];
    const frozen = att.act && att.act.frozen;    // khựng khi trúng đòn: người trúng đòn cũng đứng hình
    for (const f of M.f) {
      if (f.flashT > 0) f.flashT -= dt;
      if (f.skinT > 0) f.skinT -= dt; else f.skin = null;
      if (frozen && f !== att) continue;
      f.act.update(dt);
      if (f.mode === "hurt" && f.act.done()) idle(f);
    }
    if (M.phase === "wait") { if ((M.wait -= dt) <= 0) startTurn(); }
    else if (M.phase === "walk") { if (att.act.done()) beginAttack(); }
    else if (M.phase === "attack" && att.act.done() && def.mode !== "hurt") {
      idle(att);
      if (def.hp <= 0) {
        M.phase = "ko"; M.wait = KO_WAIT; M.winner = att;
        att.mode = "win"; play(att, winMod(att.base), att.x);
        renderHud(`K.O.! ${att.icon} ${att.name} thắng.`);
      } else { M.turn = 1 - M.turn; M.phase = "wait"; M.wait = PAUSE; }
    } else if (M.phase === "ko") { if ((M.wait -= dt) <= 0) newMatch(); }
  }

  // ---------- vẽ ----------
  // điểm ảnh của thân = chỗ khác nhau giữa bản vẽ có thân và bản chỉ có hiệu ứng; tô lại theo phe, giữ nguyên chỗ có màu (vũ khí)
  function drawFighter(f) {
    PX.clearFrame(T); PX.clearFrame(E);
    f.act.draw(T, { target: false });
    f.act.draw(E, { body: false, target: false });
    const TC = T.color, EC = E.color, TL = T.light, C = F.color, L = F.light, ramp = f.ramp32;
    const flash = f.flashT > 0, skin = f.skin && f.skinT > 0 ? f.skin : null, sk = skin ? skin[1] * Math.min(1, f.skinT / 0.35) : 0;
    for (let i = 0; i < TC.length; i++) {
      let c = TC[i];
      if (c) {
        if (c !== EC[i]) {
          const r = c & 255, g = (c >>> 8) & 255, b = (c >>> 16) & 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b);
          if (mx - mn < 28) c = ramp[Math.min(4, Math.floor(((r + g + b) / 765) * 5.2))] | 0xff000000;
          if (flash) c = 0xffffffff;
          else if (skin) c = PX.mix(c, skin[0], sk) | 0xff000000;
        }
        const a = c >>> 24;
        if (a === 255 || !C[i]) C[i] = c;
        else { const k = a / 255, d = C[i]; C[i] = (Math.max(a, d >>> 24) << 24) | PX.mix(d, c, k) & 0xffffff; }
      }
      const l = TL[i];
      if (l & 0xffffff) {
        const d = L[i];
        L[i] = 0xff000000 | (Math.min(255, ((d >>> 16) & 255) + ((l >>> 16) & 255)) << 16) | (Math.min(255, ((d >>> 8) & 255) + ((l >>> 8) & 255)) << 8) | Math.min(255, (d & 255) + (l & 255));
      }
    }
  }
  function draw() {
    PX.clearFrame(F);
    const att = M.f[M.turn];
    drawFighter(M.f[1 - M.turn]);   // người ra đòn vẽ sau để hiệu ứng nằm trên
    drawFighter(att);
    PX.composite(F, img.data, BG);
    ctx.putImageData(img, 0, 0);
    const [sx, sy] = att.act ? att.act.shake : [0, 0], k = cv.clientWidth / W;
    cv.style.transform = sx || sy ? `translate(${sx * k}px, ${sy * k}px)` : "";
  }

  function loop(now) {
    if (!host) return;
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    if (paused || !visible) return;
    acc += dt * (slow ? 0.35 : 1);
    let n = 0;
    while (acc >= STEP && n++ < 6) { step(STEP); acc -= STEP; }
    draw();
  }

  // ---------- giao diện ----------
  function renderHud(msg) {
    if (!host || !M) return;
    M.f.forEach((f, i) => {
      const box = host.querySelector(`.g-arena-hp[data-i="${i}"]`);
      box.querySelector(".g-arena-bar i").style.width = f.hp + "%";
      box.querySelector(".g-arena-num").textContent = f.hp;
      box.classList.toggle("low", f.hp <= 30);
    });
    host.querySelector(".g-arena-round").textContent = `Trận ${M.round}`;
    host.querySelector(".g-arena-ko").hidden = M.phase !== "ko";
    if (msg !== undefined) host.querySelector(".g-arena-log").textContent = msg;
  }
  function onClick(e) {
    const b = e.target.closest("[data-arena]");
    if (!b || !host || !host.contains(b) || !M) return;
    const a = b.dataset.arena;
    if (a === "pause") { paused = !paused; b.textContent = paused ? "▶ Tiếp tục" : "⏸ Tạm dừng"; b.setAttribute("aria-pressed", String(paused)); }
    else if (a === "slow") { slow = !slow; b.setAttribute("aria-pressed", String(slow)); }
    else if (a === "new") newMatch();
  }

  window.HTB_ARENA = {
    async mount(el) {
      this.stop();
      if (!el) return;
      const tk = token;
      host = el;
      host.innerHTML = `<div class="card g-arena">
          <div class="g-arena-hud">
            ${FIGHTERS.map((f, i) => `<div class="g-arena-hp" data-i="${i}"><span class="g-arena-name">${f.icon} ${f.name}</span>
              <span class="g-arena-bar" aria-hidden="true"><i></i></span><span class="g-arena-num">100</span></div>`).join(`<span class="g-arena-round">Trận 1</span>`)}
          </div>
          <div class="g-arena-clip"><div class="g-arena-ko" hidden>K.O.!</div><canvas class="g-arena-stage" width="${W}" height="${H}" role="img" aria-label="Hai nhân vật pixel art tự đánh nhau: Pháp sư Sấm và Kiếm sĩ Lửa"></canvas></div>
          <p class="g-arena-log" aria-live="polite">Đang tải đấu trường…</p>
          <div class="g-arena-ctrl">
            <button class="btn" data-arena="pause" aria-pressed="false">⏸ Tạm dừng</button>
            <button class="btn" data-arena="slow" aria-pressed="false">🐢 Chậm lại</button>
            <button class="btn" data-arena="new">↻ Trận mới</button>
          </div>
        </div>`;
      host.addEventListener("click", onClick);
      try { PX = await loadBundle(); }
      catch (e) { if (tk === token && host) host.querySelector(".g-arena-log").textContent = "⚠️ Không tải được đấu trường."; return; }
      if (tk !== token || !host) return;
      cv = host.querySelector("canvas"); ctx = cv.getContext("2d");
      img = ctx.createImageData(W, H);
      F = PX.createFrame(W, H); T = PX.createFrame(W, H); E = PX.createFrame(W, H);
      BG = PX.backdrop("ground", W, H, FLOOR);
      paused = false; slow = false; last = 0; acc = 0; visible = true;
      // ra khỏi màn hình thì dừng vẽ cho đỡ tốn máy
      if ("IntersectionObserver" in window) { io = new IntersectionObserver(es => { visible = es[0].isIntersecting; }); io.observe(cv); }
      newMatch();
      raf = requestAnimationFrame(loop);
    },
    // để kiểm tra: trạng thái trận hiện tại
    _state() { return M && { turn: M.turn, phase: M.phase, f: M.f.map(f => ({ x: f.x, hp: f.hp, mode: f.mode, origin: f.origin, poseX: f.act && f.act.pose && f.act.pose.x })) }; },
    stop() {
      token++; cancelAnimationFrame(raf); raf = 0;
      if (io) { io.disconnect(); io = null; }
      if (host) host.removeEventListener("click", onClick);
      host = cv = ctx = img = null; M = null;
    },
  };
})();
