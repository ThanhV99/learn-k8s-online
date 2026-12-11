/* learn-k8s-online — "Ai đang chơi / Ai đang thi": nhập tên rồi thấy người khác đang làm gì.
   Lộ ra window.HTB_ONLINE = { enter, leave, mount, _peers, mode }.

   Mỗi người là một mục { n, r, w, st, q, qn, f, p, t }:
     n  tên (người chơi tự nhập)            r  phòng: "game" (Thực hành) | "exam" (Thi thử)
     w  nhãn chỗ đang làm, do người gửi viết sẵn (ví dụ "🚨 Màn 2: …", "KCNA · Đề 3")
     game: st = tổng sao, qn = số sao tối đa
     exam: q = câu đang làm (1-based, 0 = đang xem đề / chọn đề), qn = số câu,
           f = 1 khi đã nộp, lúc đó st = số câu đúng, p = 1 nếu đạt, và gs = kết quả theo phần:
           "tên phần|số đúng|số câu|số thứ tự các câu sai cách nhau bởi dấu cách" nối bằng ";".
           Không bao giờ gửi đáp án đã chọn; trước khi nộp không gửi gì về đúng / sai.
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
  const BEAT = 20000, STALE = 70000, LINGER = 600, NAME_MAX = 24, LABEL_MAX = 60, GS_MAX = 2000;
  const KEY_ID = "htb-online-id", KEY_NAME = "htb-online-name";
  const ROOMS = {
    game: { who: "Ai đang chơi", verb: "chơi", place: "Thực hành", tell: "tên, màn bạn đang mở và tổng số sao" },
    exam: { who: "Ai đang thi", verb: "thi", place: "Thi thử", need: "Bắt buộc nhập tên mới vào phòng thi được.", tell: "tên, đề bạn đang làm, bạn đang ở câu nào, và sau khi nộp: số câu đúng, đạt hay chưa, số câu đúng từng phần và số thứ tự các câu sai. Không ai thấy bạn chọn đáp án gì" },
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
  let es = null, bc = null, gsDenied = false;
  const views = new Set();                 // các ô đang hiển thị danh sách
  const known = new Map();                 // id → mục đã thấy lần trước, để báo "vừa vào" / "vừa thêm sao" / "vừa nộp"

  function state0() { return { w: "", st: 0, q: 0, qn: 0, f: 0, p: 0, gs: "" }; }
  function norm(s) {
    return { w: clean(s.w, LABEL_MAX), st: int(s.st, 999), q: int(s.q, 999), qn: int(s.qn, 999), f: s.f ? 1 : 0, p: s.f && s.p ? 1 : 0,
      gs: s.f && typeof s.gs === "string" ? s.gs.replace(/[\u0000-\u001f<>]/g, "").slice(0, GS_MAX) : "" };
  }
  // gs → [{ title, right, total, wrong: [số câu] }]; dữ liệu của người khác nên đọc phòng thủ
  function parseGs(gs) {
    return String(gs || "").split(";").map(e => e.split("|")).filter(x => x.length === 4).slice(0, 40).map(([t, ri, to, wr]) => ({
      title: t.slice(0, 60), right: int(ri, 999), total: int(to, 999),
      wrong: wr.split(" ").map(Number).filter(n => Number.isInteger(n) && n > 0 && n < 1000).slice(0, 200),
    }));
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
      const put = b => fetch(`${DB}/online/${myId}.json`, { method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...b, t: { ".sv": "timestamp" } }) });
      const noGs = b => { const c = { ...b }; delete c.gs; return c; };
      // Luật Firebase cũ chưa có trường gs: bị từ chối thì gửi lại không kèm gs (vẫn có điểm, đạt / chưa đạt)
      // và từ đó không gửi gs nữa, cho tới khi tải lại trang.
      return put(gsDenied ? noGs(body) : body)
        .then(r => (!r.ok && body.gs && !gsDenied ? (gsDenied = true, put(noGs(body))) : r))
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
  // gs chỉ gửi khi có (sau khi nộp), để luật Firebase cũ (chưa có gs) vẫn nhận các lần ghi khác
  const body = () => { const b = { n: myName, r: room, ...mine }; if (!b.gs) delete b.gs; return b; };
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
      opened.clear();
      board();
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
  // mỗi người một màu cố định (theo mã người) và một chữ cái: chữ đầu của từ cuối trong tên ("Nguyễn Văn Bình" → B)
  function color(id) { let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) % 360; return `hsl(${h} 62% 42%)`; }
  const initial = n => { const w = n.trim().split(" ").pop() || "?"; return [...w][0].toUpperCase(); };
  const dot = p => `<i class="on-dot" style="background:${color(p.id)}" aria-hidden="true">${esc(initial(p.n))}</i>`;
  // Dãy ô số câu (.exam-grid) của đề đang làm: gắn chấm của từng người đang làm CÙNG đề vào ô câu họ đang ở.
  // Không vẽ lại cả dãy (app.js sở hữu nó), chỉ gỡ chấm cũ và gắn chấm mới.
  function paintGrid(v) {
    v.el.querySelectorAll(".on-pins").forEach(x => x.remove());
    v.el.querySelectorAll(".on-has").forEach(x => x.classList.remove("on-has"));
    const at = {};
    for (const p of alive("exam")) if (p.w === v.w && !p.f && p.q) (at[p.q] ||= []).push(p);
    for (const q in at) {
      const b = v.el.querySelector(`[data-q="${q - 1}"]`);
      if (!b) continue;
      const ps = at[q], names = ps.map(p => p.n).join(", ");
      const box = document.createElement("span");
      box.className = "on-pins";
      box.title = `${names} đang ở câu ${q}`;
      box.innerHTML = ps.slice(0, 2).map(dot).join("") + (ps.length > 2 ? `<i class="on-dot more">+${ps.length - 2}</i>` : "");
      b.classList.add("on-has");
      b.setAttribute("aria-label", `${b.getAttribute("aria-label") || "Câu " + q} (${names} đang ở câu này)`);
      b.appendChild(box);
    }
  }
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
      if (v.grid) paintGrid(v);
      else v.el.innerHTML = v.compact ? compactHtml(v) : panelHtml(v);
    }
    board();
  }

  // ---------- bảng theo dõi (cột bên phải của tab Thi thử) ----------
  // Một <aside class="on-board"> thêm vào .layout (cột thứ ba); .layout.on-with-board đổi lưới thành 3 cột.
  // Bấm tên một người đã nộp: mở ra kết quả theo phần và các câu sai (dữ liệu gs của họ).
  const opened = new Set();                // id những người đang mở chi tiết
  function rankList() {
    const me = myName && room === "exam" ? [{ id: myId, n: myName, r: room, me: true, ...mine }] : [];
    const pct = p => (p.qn ? p.st / p.qn : 0);
    const tier = p => (p.f ? 0 : p.q ? 1 : 2);
    return [...me, ...alive("exam")].sort((a, b) => tier(a) - tier(b) || (a.f ? pct(b) - pct(a) || b.st - a.st : b.q - a.q) || a.n.localeCompare(b.n, "vi"));
  }
  function boardRow(p, rank) {
    const open = opened.has(p.id), medal = p.f ? (["🥇", "🥈", "🥉"][rank] || `${rank + 1}.`) : "·";
    const groups = p.f ? parseGs(p.gs) : [];
    const detail = !open ? "" : p.f
      ? `<div class="on-b-detail">${groups.length ? groups.map(g => `<div class="on-b-g"><div class="on-b-gh"><span>${esc(g.title)}</span>
            <b class="${g.right < g.total ? "bad" : "ok"}">${g.right}/${g.total}</b></div>
            ${g.wrong.length ? `<div class="on-b-wr">Sai / bỏ trống (${g.wrong.length}): câu ${g.wrong.join(", ")}</div>` : `<div class="on-b-wr ok">Đúng hết ✓</div>`}</div>`).join("")
          : `<p class="muted">Không có chi tiết theo phần.</p>`}</div>`
      : `<div class="on-b-detail muted">${p.q ? `Chưa nộp bài, đang làm câu ${p.q}/${p.qn}.` : "Chưa bắt đầu làm bài."} Nộp xong mới xem được câu sai.</div>`;
    return `<li class="${p.me ? "me" : ""} ${p.f ? (p.p ? "pass" : "fail") : ""}">
      <button type="button" class="on-b-row" data-board="${esc(p.id)}" aria-expanded="${open}">
        <span class="on-b-rank">${medal}</span>
        <span class="on-b-who">${dot(p)}<b>${esc(p.n)}</b>${p.me ? ' <span class="muted">(bạn)</span>' : ""}<small>${esc(p.w || "Đang chọn đề")}</small></span>
        <span class="on-b-stat">${p.f ? `${p.st}/${p.qn}<small>${p.p ? "✅ Đạt" : "❌ Chưa đạt"}</small>` : p.q ? `✍️ ${p.q}/${p.qn}` : "—"}</span>
      </button>${detail}</li>`;
  }
  function board() {
    const layout = document.querySelector(".layout");
    let el = document.querySelector(".on-board");
    if (!active || room !== "exam" || !layout) {
      if (el) el.remove();
      if (layout) layout.classList.remove("on-with-board");
      return;
    }
    if (!el) {
      el = document.createElement("aside");
      el.className = "on-board";
      el.setAttribute("aria-label", "Bảng theo dõi người đang thi");
      el.addEventListener("click", e => {
        const b = e.target.closest("[data-board]");
        if (!b) return;
        const id = b.dataset.board;
        opened.has(id) ? opened.delete(id) : opened.add(id);
        board();
        const again = el.querySelector(`[data-board="${CSS.escape(id)}"]`);
        if (again) again.focus({ preventScroll: true });
      });
      layout.appendChild(el);
      layout.classList.add("on-with-board");
    }
    const list = rankList(), done = list.filter(p => p.f).length;
    for (const id of [...opened]) if (!list.some(p => p.id === id)) opened.delete(id);
    el.innerHTML = `<div class="on-b-head"><b>🏆 Bảng theo dõi</b><span class="muted">${list.length} người · ${done} đã nộp</span></div>
      ${list.length ? `<ol class="on-b-list">${list.map((p, i) => boardRow(p, i)).join("")}</ol>
        <p class="muted on-b-note">Bấm vào tên để xem kết quả theo phần và các câu sai (sau khi người đó nộp bài).</p>`
        : `<p class="muted on-b-note">Chưa có ai. Nhập tên ở ô “Ai đang thi” để vào bảng.</p>`}`;
  }
  function compactHtml(v) {
    const R = ROOMS[v.room], list = alive(v.room);
    const short = p => v.room === "game"
      ? (!p.w ? "đang xem danh sách màn" : p.w === mine.w && room === "game" ? "cùng màn" : p.w)
      : [statusText(p), p.w !== mine.w && p.w].filter(Boolean).join(" · ") || "đang chọn đề";
    const who = list.slice(0, 5).map(p => `${dot(p)}<b>${esc(p.n)}</b> <span class="muted">(${esc(short(p))})</span>`).join(", ");
    const more = list.length > 5 ? ` và ${list.length - 5} người khác` : "";
    return `<span aria-hidden="true">👥</span> ${list.length ? `Đang cùng ${R.verb}: ${who}${more}` : `Chưa có ai khác đang ${R.verb}`}
      · ${myName ? `bạn là <b>${esc(myName)}</b>` : v.nameHref ? `<a href="${esc(v.nameHref)}">nhập tên</a> để mọi người thấy bạn` : "bạn chưa nhập tên nên người khác không thấy bạn"}`;
  }
  function panelHtml(v) {
    const R = ROOMS[v.room], list = alive(v.room), [cls, txt] = STATUS[status] || STATUS.off;
    const row = (p, me) => `<li class="${me ? "me" : ""}"><span class="on-name">${dot(p)}${esc(p.n)}${me ? ' <span class="muted">(bạn)</span>' : ""}</span>
      <span class="on-where">${esc(p.w || (p.r === "game" ? "Đang xem danh sách màn" : "Đang chọn đề"))}</span><span class="on-stat">${esc(statusText(p))}</span></li>`;
    const nameForm = myName && !editing
      ? `<p class="on-me">Bạn đang hiện với tên <b>${esc(myName)}</b>.
          <button type="button" class="chip-btn" data-on="rename">✏️ Đổi tên</button>
          <button type="button" class="chip-btn" data-on="hide">🙈 Ẩn mình</button></p>`
      : `<form class="on-form" data-on="form"><label>Tên của bạn <input name="n" maxlength="${NAME_MAX}" autocomplete="nickname" placeholder="ví dụ: Thanh" required value="${esc(draft)}"${nameErr ? ' aria-invalid="true" aria-describedby="on-err"' : ""}></label>
          <button class="btn go">${myName ? "Lưu tên" : "Vào phòng"}</button></form>
        ${nameErr ? `<p class="on-err" id="on-err" role="alert">⚠️ ${esc(nameErr)}</p>` : !myName && R.need ? `<p class="muted on-need">${esc(R.need)}</p>` : ""}`;
    const live = status === "on" || status === "local";
    const meRow = myName && room === v.room ? row({ id: myId, n: myName, r: room, ...mine }, true) : "";
    return `<div class="on-head"><b>👥 ${R.who}</b><span class="on-status ${cls}">${esc(txt)}${live ? ` · ${list.length + (meRow ? 1 : 0)} người` : ""}</span></div>
      ${nameForm}
      <ul class="on-list">${meRow}${list.map(p => row(p)).join("")}</ul>
      ${!list.length && live ? `<p class="muted on-empty">Chưa có ai khác. Mở trang này ở máy khác (hoặc tab khác) để thử.</p>` : ""}
      <p class="muted on-note">Khi đã vào phòng, người khác thấy ${R.tell}. Không gửi gì khác.</p>`;
  }
  // opts: { room, compact, nameHref (link "nhập tên" của dòng ngắn) } hoặc { room, grid: true, w: nhãn đề } cho dãy ô số câu
  function mount(el, opts = {}) {
    if (!el || !ROOMS[opts.room]) return;
    if (opts.grid) { const g = { el, room: opts.room, grid: true, w: clean(opts.w, LABEL_MAX) }; views.add(g); return paintGrid(g); }
    const v = { el, room: opts.room, compact: !!opts.compact, nameHref: opts.nameHref };
    el.dataset.room = opts.room;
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
