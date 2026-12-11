/* learn-k8s-online — "Ai đang chơi / Ai đang thi": nhập tên rồi thấy người khác đang làm gì.
   Lộ ra window.HTB_ONLINE = { enter, leave, mount, _peers, mode }.

   Mỗi người là một mục { n, r, w, st, q, qn, f, p, t }:
     n  tên (người chơi tự nhập)            r  phòng: "game" (Thực hành) | "exam" (Thi thử)
     w  nhãn chỗ đang làm, do người gửi viết sẵn (ví dụ "🚨 Màn 2: …", "KCNA · Đề 3")
     game: st = tổng sao, qn = số sao tối đa
     exam: q = câu đang làm (1-based, 0 = đang xem đề / chọn đề), qn = số câu,
           f = 1 khi đã nộp, lúc đó st = số câu đúng và p = 1 nếu đạt.
           Không bao giờ gửi đáp án đã chọn hay câu nào đúng / sai.
     t  giờ máy chủ lúc ghi
   Mã trong tab gọi enter(phòng, trạng thái) mỗi khi trạng thái đổi, leave() khi rời tab.
   Thi thử bắt buộc có tên trước khi làm bài: app.js hỏi hasName(), chưa có thì askName(lời nhắc).

   Hai đường truyền, chọn theo window.HTB_ONLINE_CONFIG.databaseURL (online-config.js):
   - Firebase Realtime Database qua REST: nghe bằng EventSource (luồng "put"/"patch" của /online.json),
     ghi bằng fetch PUT /online/<id>.json. Không cần SDK nên không phải tải script ngoài, file:// vẫn chạy.
   - Để trống: BroadcastChannel, chỉ thấy nhau giữa các tab của cùng trình duyệt (để thử giao diện).

   REST không có onDisconnect, nên mỗi người gửi lại trạng thái mỗi BEAT ms (nhịp tim); ai im quá STALE ms
   coi như đã rời. Thời điểm t do máy chủ ghi ({".sv": "timestamp"}); lệch đồng hồ máy mình được ước
   lượng từ câu trả lời của chính lần ghi đó. Chỉ gửi trạng thái khi người dùng đã tự nhập tên.
   Tên và mã người lưu theo phiên (sessionStorage), như một tài khoản tạm: đóng tab là quên, mỗi tab là một người.
   Dữ liệu người khác gửi tới là không tin cậy: luôn esc và chỉ nhận đúng các trường đã biết. */
(function () {
  "use strict";
  const CFG = window.HTB_ONLINE_CONFIG || {};
  const DB = String(CFG.databaseURL || "").trim().replace(/\/+$/, "");
  const BEAT = 20000, STALE = 70000, LINGER = 600, NAME_MAX = 24, LABEL_MAX = 60;
  const KEY_ID = "htb-online-id", KEY_NAME = "htb-online-name";
  const ROOMS = {
    game: { who: "Ai đang chơi", verb: "chơi", place: "Thực hành", tell: "tên, màn bạn đang mở và tổng số sao" },
    exam: { who: "Ai đang thi", verb: "thi", place: "Thi thử", need: "Bắt buộc nhập tên mới vào phòng thi được.", tell: "tên, đề bạn đang làm, bạn đang ở câu nào, và sau khi nộp: số câu đúng, đạt hay chưa. Không ai thấy bạn chọn đáp án gì" },
  };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // id và tên lưu theo phiên (sessionStorage): như một tài khoản tạm, đóng tab là quên, mỗi tab là một người
  const store = {
    get(k) { try { return sessionStorage.getItem(k) || ""; } catch (e) { return ""; } },
    set(k, v) { try { v ? sessionStorage.setItem(k, v) : sessionStorage.removeItem(k); } catch (e) { /* chế độ riêng tư */ } },
  };
  const clean = (s, max) => String(s || "").replace(/[\u0000-\u001f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
  const int = (v, max) => Math.max(0, Math.min(max, +v | 0));
  // khoá so trùng tên: bỏ dấu, không phân biệt hoa thường, gộp khoảng trắng ("Bình" = "binh" = "BÌNH ")
  const nameKey = n => clean(n, NAME_MAX).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase();

  let myId = store.get(KEY_ID);
  if (!/^[a-z0-9]{8,24}$/.test(myId)) {
    myId = Array.from(crypto.getRandomValues(new Uint8Array(8)), b => (b % 36).toString(36)).join("") + Date.now().toString(36).slice(-4);
    store.set(KEY_ID, myId);
  }
  let myName = clean(store.get(KEY_NAME), NAME_MAX);
  let room = "", mine = state0();          // phòng và trạng thái của mình
  let peers = {};                          // id → mục thô nhận được
  let skew = 0;                            // giờ máy chủ − giờ máy mình (ms)
  let editing = false;                     // đang đổi tên: hiện lại ô nhập nhưng vẫn giữ tên cũ trong phòng
  let nameErr = "", draft = "";            // lỗi khi nhập tên (trùng, chưa kết nối) và chữ đang gõ, để vẽ lại không mất
  let active = false, ready = false, status = "off", beatTimer = 0, lingerTimer = 0, tickTimer = 0;
  let es = null, bc = null;
  const views = new Set();                 // các ô đang hiển thị danh sách
  const known = new Map();                 // id → mục đã thấy lần trước, để báo "vừa vào" / "vừa thêm sao" / "vừa nộp"

  function state0() { return { w: "", st: 0, q: 0, qn: 0, f: 0, p: 0 }; }
  function norm(s) {
    return { w: clean(s.w, LABEL_MAX), st: int(s.st, 999), q: int(s.q, 999), qn: int(s.qn, 999), f: s.f ? 1 : 0, p: s.f && s.p ? 1 : 0 };
  }

  // ---------- dữ liệu ----------
  const now = () => Date.now() + skew;
  function valid(p) {
    if (!p || typeof p !== "object") return null;
    const n = clean(p.n, NAME_MAX), t = +p.t;
    if (!n || !isFinite(t) || !ROOMS[p.r]) return null;
    return { n, r: p.r, t, ...norm(p) };
  }
  function alive(r) {
    const out = [], tNow = now();
    for (const id in peers) {
      if (id === myId) continue;
      const p = valid(peers[id]);
      if (p && tNow - p.t < STALE && (!r || p.r === r)) out.push({ id, ...p });
    }
    return out.sort((a, b) => a.n.localeCompare(b.n, "vi"));
  }
  // chữ trạng thái ngắn của một người: "7/24 ★", "✍️ Đang làm câu 7/60", "🏁 45/60 đúng · ✅ Đạt"
  const passText = p => (p.p ? "✅ Đạt" : "❌ Chưa đạt");
  function statusText(p) {
    if (p.r === "game") return `${p.st}${p.qn ? "/" + p.qn : ""} ★`;
    if (p.f) return `🏁 ${p.st}/${p.qn} đúng · ${passText(p)}`;
    if (p.q) return `✍️ Đang làm câu ${p.q}/${p.qn}`;
    return p.w ? "Đang xem đề" : "";
  }

  // ---------- báo khi có người vào / thêm sao / nộp bài ----------
  function diff() {
    const list = alive(), seen = new Set();
    for (const p of list) {
      seen.add(p.id);
      const old = known.get(p.id);
      known.set(p.id, p);
      if (!ready || p.r !== room) continue;
      if (!old || old.r !== p.r) toast(`👋 <b>${esc(p.n)}</b> vừa vào ${ROOMS[p.r].place}`);
      else if (p.r === "game" && p.st > old.st) toast(`⭐ <b>${esc(p.n)}</b> vừa đạt ${p.st} sao · ${esc(p.w)}`);
      else if (p.r === "exam" && p.f && (!old.f || old.w !== p.w)) toast(`🏁 <b>${esc(p.n)}</b> vừa nộp ${esc(p.w)}: <b>${p.st}/${p.qn}</b> câu đúng · ${passText(p)}`);
      else if (p.r === "exam" && p.q && !old.q) toast(`✍️ <b>${esc(p.n)}</b> bắt đầu làm ${esc(p.w)}`);
    }
    for (const id of [...known.keys()]) if (!seen.has(id)) known.delete(id);
  }
  function toast(html) {
    let box = document.querySelector(".on-toasts");
    if (!box) {
      box = document.createElement("div");
      box.className = "on-toasts";
      box.setAttribute("aria-live", "polite");
      document.body.appendChild(box);
    }
    const t = document.createElement("div");
    t.className = "on-toast";
    t.innerHTML = html;
    box.appendChild(t);
    while (box.children.length > 3) box.firstElementChild.remove();
    setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 400); }, 4200);
  }
  function changed() { diff(); fixClash(); render(); }

  // ---------- không cho trùng tên ----------
  // Trùng tên với người đang online (ở phòng nào cũng tính, vì tên dùng chung cho cả site)?
  const taken = (n, except) => { const k = nameKey(n); return alive().some(p => p.id !== except && nameKey(p.n) === k); };
  // Hai người bấm "Vào phòng" cùng lúc với cùng một tên: cả hai máy đều thấy trùng, người có mã lớn hơn tự đổi
  // thành "Tên (2)", "Tên (3)"… Luật này cho kết quả giống nhau ở cả hai máy nên không bao giờ cả hai cùng đổi.
  function fixClash() {
    if (!myName || !ready) return;
    const k = nameKey(myName);
    if (!alive().some(p => nameKey(p.n) === k && p.id < myId)) return;
    const base = myName.replace(/ \(\d+\)$/, "");
    for (let i = 2; i < 100; i++) {
      const tail = ` (${i})`, n = base.slice(0, NAME_MAX - tail.length) + tail;
      if (!taken(n)) {
        myName = n;
        store.set(KEY_NAME, myName);
        toast(`ℹ️ Đã có người dùng tên <b>${esc(base)}</b> cùng lúc, bạn được đổi thành <b>${esc(n)}</b>`);
        beat();
        return;
      }
    }
  }

  // ---------- đường truyền: Firebase REST ----------
  function fbApply(path, data, merge) {
    const parts = String(path || "/").split("/").filter(Boolean);
    if (!parts.length) {
      if (merge) { for (const k in data || {}) data[k] === null ? delete peers[k] : (peers[k] = data[k]); }
      else peers = data && typeof data === "object" ? data : {};
    } else {
      const [id, field] = parts;
      if (!field) {
        if (data === null) delete peers[id];
        else peers[id] = merge ? { ...(peers[id] || {}), ...data } : data;
      } else {
        peers[id] = { ...(peers[id] || {}) };
        if (data === null) delete peers[id][field]; else peers[id][field] = data;
      }
    }
  }
  const fb = {
    open() {
      status = "connecting";
      es = new EventSource(`${DB}/online.json`);
      const on = merge => e => {
        let m; try { m = JSON.parse(e.data); } catch (err) { return; }
        if (!m) return;
        fbApply(m.path, m.data, merge);
        status = "on";
        if (!ready) { diff(); ready = true; }  // ảnh chụp đầu tiên: người đã có mặt không bị báo "vừa vào"
        changed();
      };
      es.addEventListener("put", on(false));
      es.addEventListener("patch", on(true));
      es.addEventListener("cancel", () => { status = "denied"; render(); });
      es.onerror = () => { status = es && es.readyState === 2 ? "error" : "connecting"; render(); };
    },
    send(body) {
      return fetch(`${DB}/online/${myId}.json`, { method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, t: { ".sv": "timestamp" } }) })
        .then(r => (r.ok ? r.json() : Promise.reject(r.status)))
        .then(d => { if (d && isFinite(d.t)) skew = d.t - Date.now(); })
        .catch(() => { if (status === "on") { status = "error"; render(); } });
    },
    remove() {
      try { fetch(`${DB}/online/${myId}.json`, { method: "DELETE", keepalive: true }).catch(() => {}); } catch (e) { /* trang đang đóng */ }
    },
    close() { if (es) es.close(); es = null; },
  };

  // ---------- đường truyền: BroadcastChannel (cùng trình duyệt) ----------
  const local = {
    open() {
      if (!("BroadcastChannel" in window)) { status = "error"; return; }
      bc = new BroadcastChannel("htb-online");
      bc.onmessage = e => {
        const m = e.data || {};
        if (m.type === "hello" && myName) bc.postMessage({ type: "state", id: myId, data: { ...body(), t: Date.now() } });
        else if (m.type === "state" && m.id) { peers[m.id] = m.data; changed(); }
        else if (m.type === "bye" && m.id) { delete peers[m.id]; changed(); }
      };
      bc.postMessage({ type: "hello" });
      status = "local";
      setTimeout(() => { diff(); ready = true; render(); }, 300);
    },
    send(b) { if (bc) bc.postMessage({ type: "state", id: myId, data: { ...b, t: Date.now() } }); return Promise.resolve(); },
    remove() { if (bc) bc.postMessage({ type: "bye", id: myId }); },
    close() { if (bc) bc.close(); bc = null; },
  };
  const net = DB ? fb : local;

  // ---------- vòng đời ----------
  const body = () => ({ n: myName, r: room, ...mine });
  function beat() {
    clearTimeout(beatTimer);
    if (!active || !myName) return;
    net.send(body());
    beatTimer = setTimeout(beat, BEAT);
  }
  // r: "game" | "exam"; s: trạng thái (xem đầu file). Gọi lại mỗi khi có gì đổi; giống hệt lần trước thì không gửi.
  function enter(r, s) {
    if (!ROOMS[r]) return;
    clearTimeout(lingerTimer);
    const next = norm(s || {}), moved = !active || r !== room || JSON.stringify(next) !== JSON.stringify(mine);
    room = r; mine = next;
    if (!active) {
      active = true; ready = false; peers = {}; known.clear();
      net.open();
      tickTimer = setInterval(changed, 10000);  // người im lặng quá STALE thì tự biến khỏi danh sách
    }
    if (moved) { beat(); render(); }
  }
  // app.js gọi leave mỗi lần đổi trang, kể cả đổi trang trong cùng tab: chờ LINGER ms, nếu trang mới gọi
  // enter thì hủy, để người khác không thấy mình "rời rồi vào lại".
  function leave() {
    clearTimeout(lingerTimer);
    if (!active) return;
    lingerTimer = setTimeout(() => {
      if (myName) net.remove();
      net.close();
      active = false; ready = false; status = "off"; room = ""; peers = {}; known.clear(); views.clear();
      clearTimeout(beatTimer); clearInterval(tickTimer);
      document.querySelectorAll(".on-toasts").forEach(b => b.remove());
    }, LINGER);
  }
  addEventListener("pagehide", () => { if (active && myName) net.remove(); });
  addEventListener("pageshow", e => { if (e.persisted && active) beat(); });

  function setName(n) {
    const old = myName, next = clean(n, NAME_MAX);
    draft = next;
    if (next && nameKey(next) !== nameKey(old)) {
      // chưa nhận được danh sách thì chưa biết tên có trùng không: chờ kết nối xong
      if (!ready) { nameErr = "Đang kết nối, thử lại sau giây lát."; return render(); }
      if (taken(next)) { nameErr = `Tên “${next}” đang có người dùng. Chọn tên khác nhé.`; return render(); }
    }
    nameErr = ""; draft = "";
    editing = false;
    myName = next;
    store.set(KEY_NAME, myName);
    if (old && !myName) net.remove();
    beat();
    render();
  }

  // ---------- giao diện ----------
  const STATUS = {
    off: ["", "Chưa kết nối"],
    connecting: ["wait", "Đang kết nối…"],
    on: ["on", "Trực tuyến"],
    local: ["local", "Chế độ thử: chỉ thấy các tab trong trình duyệt này"],
    denied: ["bad", "Máy chủ từ chối (xem luật bảo mật Firebase)"],
    error: ["bad", "Mất kết nối, đang thử lại…"],
  };
  function render() {
    for (const v of views) {
      if (!v.el.isConnected) { views.delete(v); continue; }
      v.el.innerHTML = v.compact ? compactHtml(v) : panelHtml(v);
    }
  }
  function compactHtml(v) {
    const R = ROOMS[v.room], list = alive(v.room);
    const short = p => v.room === "game"
      ? (!p.w ? "đang xem danh sách màn" : p.w === mine.w && room === "game" ? "cùng màn" : p.w)
      : [statusText(p), p.w !== mine.w && p.w].filter(Boolean).join(" · ") || "đang chọn đề";
    const who = list.slice(0, 5).map(p => `<b>${esc(p.n)}</b> <span class="muted">(${esc(short(p))})</span>`).join(", ");
    const more = list.length > 5 ? ` và ${list.length - 5} người khác` : "";
    return `<span aria-hidden="true">👥</span> ${list.length ? `Đang cùng ${R.verb}: ${who}${more}` : `Chưa có ai khác đang ${R.verb}`}
      · ${myName ? `bạn là <b>${esc(myName)}</b>` : v.nameHref ? `<a href="${esc(v.nameHref)}">nhập tên</a> để mọi người thấy bạn` : "bạn chưa nhập tên nên người khác không thấy bạn"}`;
  }
  function panelHtml(v) {
    const R = ROOMS[v.room], list = alive(v.room), [cls, txt] = STATUS[status] || STATUS.off;
    const row = (p, me) => `<li class="${me ? "me" : ""}"><span class="on-name">${esc(p.n)}${me ? ' <span class="muted">(bạn)</span>' : ""}</span>
      <span class="on-where">${esc(p.w || (p.r === "game" ? "Đang xem danh sách màn" : "Đang chọn đề"))}</span><span class="on-stat">${esc(statusText(p))}</span></li>`;
    const nameForm = myName && !editing
      ? `<p class="on-me">Bạn đang hiện với tên <b>${esc(myName)}</b>.
          <button type="button" class="chip-btn" data-on="rename">✏️ Đổi tên</button>
          <button type="button" class="chip-btn" data-on="hide">🙈 Ẩn mình</button></p>`
      : `<form class="on-form" data-on="form"><label>Tên của bạn <input name="n" maxlength="${NAME_MAX}" autocomplete="nickname" placeholder="ví dụ: Thanh" required value="${esc(draft)}"${nameErr ? ' aria-invalid="true" aria-describedby="on-err"' : ""}></label>
          <button class="btn go">${myName ? "Lưu tên" : "Vào phòng"}</button></form>
        ${nameErr ? `<p class="on-err" id="on-err" role="alert">⚠️ ${esc(nameErr)}</p>` : !myName && R.need ? `<p class="muted on-need">${esc(R.need)}</p>` : ""}`;
    const live = status === "on" || status === "local";
    const meRow = myName && room === v.room ? row({ n: myName, r: room, ...mine }, true) : "";
    return `<div class="on-head"><b>👥 ${R.who}</b><span class="on-status ${cls}">${esc(txt)}${live ? ` · ${list.length + (meRow ? 1 : 0)} người` : ""}</span></div>
      ${nameForm}
      <ul class="on-list">${meRow}${list.map(p => row(p)).join("")}</ul>
      ${!list.length && live ? `<p class="muted on-empty">Chưa có ai khác. Mở trang này ở máy khác (hoặc tab khác) để thử.</p>` : ""}
      <p class="muted on-note">Khi đã vào phòng, người khác thấy ${R.tell}. Không gửi gì khác.</p>`;
  }
  // opts: { room, compact, nameHref (link "nhập tên" của dòng ngắn) }
  function mount(el, opts = {}) {
    if (!el || !ROOMS[opts.room]) return;
    const v = { el, room: opts.room, compact: !!opts.compact, nameHref: opts.nameHref };
    views.add(v);
    if (!v.compact) {
      el.addEventListener("submit", e => {
        if (!e.target.matches("[data-on=form]")) return;
        e.preventDefault();
        setName(e.target.elements.n.value);
      });
      el.addEventListener("click", e => {
        const b = e.target.closest("[data-on]");
        if (!b) return;
        if (b.dataset.on === "hide") setName("");
        else if (b.dataset.on === "rename") {
          editing = true; nameErr = ""; draft = "";
          render();
          const inp = el.querySelector("input[name=n]");
          if (inp) { inp.value = myName; inp.focus(); inp.select(); }
        }
      });
    }
    v.el.innerHTML = v.compact ? compactHtml(v) : panelHtml(v);
  }

  // Bắt buộc có tên (nút bắt đầu thi): hiện lỗi ở ô nhập tên, cuộn tới và đặt con trỏ vào đó
  function askName(msg) {
    nameErr = msg; editing = false;
    render();
    for (const v of views) {
      const inp = !v.compact && v.el.isConnected && v.el.querySelector("input[name=n]");
      if (inp) { v.el.scrollIntoView({ behavior: "smooth", block: "center" }); inp.focus({ preventScroll: true }); break; }
    }
  }

  window.HTB_ONLINE = { enter, leave, mount, askName, hasName: () => !!myName, _peers: alive, mode: DB ? "firebase" : "local" };
})();
