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
   Tên và mã người lưu trên máy (localStorage), như một tài khoản: tắt Chrome mở lại vẫn là người cũ, mọi tab của
   một trình duyệt là cùng một người. Nhiều tab cùng mở thì chỉ tab dùng gần nhất gửi trạng thái (kênh "htb-online-tab"),
   các tab khác im và không xoá mục khi đóng. Chế độ thử (không có databaseURL) vẫn lưu theo tab (sessionStorage) để
   mỗi tab giả làm một người.
   Dữ liệu người khác gửi tới là không tin cậy: luôn esc và chỉ nhận đúng các trường đã biết.

   Bài đã nộp còn được lưu riêng ở /results/<mã người>-<băm nhãn đề> = { n, w, st, qn, p, gs?, c?, t } để bảng
   theo dõi giữ kết quả mãi (không tự xoá), kể cả khi người đó đã thoát. Mỗi người, mỗi đề một mục: làm lại đề thì
   ghi đè bằng kết quả mới nhất và tăng c (số lần đã nộp đề đó). "Ẩn mình" xoá các mục của mình.
   Bài làm của lần nộp mới nhất (câu hỏi + đáp án đã chọn, chỉ gửi SAU khi nộp) nằm ở /sheets/<cùng khoá> = { a, t },
   tách khỏi /results để luồng của bảng nhẹ: chỉ tải một bài khi có người bấm "Xem bài làm". Chuỗi a do app.js
   tạo và giải (window.HTB_DECODE_SHEET), online.js chỉ chuyển đi và hiện ra. */
(function () {
  "use strict";
  const CFG = window.HTB_ONLINE_CONFIG || {};
  const DB = String(CFG.databaseURL || "").trim().replace(/\/+$/, "");
  const BEAT = 20000, STALE = 70000, LINGER = 600, NAME_MAX = 24, LABEL_MAX = 60, GS_MAX = 2000;
  const SHEET_MAX = 20000, KEY_SHEETS = "htb-online-sheets";   // bài làm: độ dài tối đa; chế độ thử lưu ở localStorage
  const KEY_COUNT = "htb-online-count";    // số lần đã nộp từng đề trên trình duyệt này (dự phòng khi /results bị xoá)
  const KEY_RES = "htb-online-res";        // chế độ thử: kết quả lưu ở localStorage, dùng chung các tab
  const KEY_ID = "htb-online-id", KEY_NAME = "htb-online-name";
  const ROOMS = {
    game: { who: "Ai đang chơi", verb: "chơi", place: "Thực hành", tell: "tên, màn bạn đang mở và tổng số sao" },
    exam: { who: "Ai đang thi", verb: "thi", place: "Thi thử", need: "Bắt buộc nhập tên mới vào phòng thi được.", tell: "tên, đề bạn đang làm, bạn đang ở câu nào, và sau khi nộp: số câu đúng, đạt hay chưa, số câu đúng từng phần và số thứ tự các câu sai (bài đã nộp và số lần nộp mỗi đề ở lại trên bảng theo dõi, kể cả khi bạn đã thoát; “Ẩn mình” xoá luôn). Trước khi nộp không ai thấy bạn chọn đáp án gì; nộp xong thì người khác xem được bài làm của lần nộp mới nhất (câu hỏi và đáp án bạn chọn)" },
  };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // id và tên: localStorage khi có Firebase (giữ qua lần tắt Chrome), sessionStorage ở chế độ thử (mỗi tab một người)
  const box = (() => { try { return DB ? localStorage : sessionStorage; } catch (e) { return null; } })();
  const store = {
    get(k) {
      try {
        let v = box.getItem(k) || "";
        // bản trước lưu theo phiên: chuyển sang localStorage một lần
        if (!v && DB) { v = sessionStorage.getItem(k) || ""; if (v) box.setItem(k, v); }
        return v;
      } catch (e) { return ""; }
    },
    set(k, v) { try { v ? box.setItem(k, v) : box.removeItem(k); } catch (e) { /* chế độ riêng tư */ } },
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
  let es = null, esRes = null, bc = null, gsDenied = false;
  // nhiều tab cùng một người: chỉ tab "chủ" (dùng gần nhất) gửi; muted = tab này đang nhường
  const TAB = Math.random().toString(36).slice(2);
  let muted = false, tabs = null;
  let results = {};                        // khoá "<mã người>-<băm đề>" → bài đã nộp (thô)
  let lastRes = "", resDenied = false;     // bài nộp đã gửi gần nhất (để không gửi lại mỗi nhịp tim); luật chưa có /results
  let mySid = 0, countedSid = 0, myC = 1;
  let mySheet = "", sheetSid = 0, sheetDenied = false;   // bài làm của lần nộp này, lần nộp đã gửi bài làm, luật chưa có /sheets  // mã lần nộp (app.js đặt lúc bấm nộp), lần nộp đã đếm, số lần của lần đó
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

  // khoá của một bài nộp: mã người + băm nhãn đề (nhãn có dấu cách, chấm… không làm khoá Firebase được)
  function hash(s) { let h = 5381; for (const c of String(s)) h = (h * 33 + c.codePointAt(0)) >>> 0; return h.toString(36); }
  const resKey = (id, w) => `${id}-${hash(w)}`;
  function validRes(r) {
    if (!r || typeof r !== "object") return null;
    const n = clean(r.n, NAME_MAX), w = clean(r.w, LABEL_MAX), t = +r.t;
    if (!n || !w || !isFinite(t)) return null;
    return { n, w, t, r: "exam", f: 1, q: 0, st: int(r.st, 999), qn: int(r.qn, 999), p: r.p ? 1 : 0, c: Math.max(1, int(r.c, 9999)),
      gs: typeof r.gs === "string" ? r.gs.replace(/[\u0000-\u001f<>]/g, "").slice(0, GS_MAX) : "" };
  }
  const ago = t => {
    const m = Math.max(0, Math.round((now() - t) / 60000)), d = Math.floor(m / 1440);
    if (m < 1) return "vừa xong";
    if (m < 60) return `${m} phút trước`;
    if (m < 1440) return `${Math.floor(m / 60)} giờ trước`;
    if (d < 30) return d === 1 ? "hôm qua" : `${d} ngày trước`;
    return new Date(t).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
  };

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
  // áp một sự kiện "put"/"patch" của luồng REST vào bản sao obj; trả về bản sao mới
  function applyTo(obj, path, data, merge) {
    const parts = String(path || "/").split("/").filter(Boolean);
    if (!parts.length) {
      if (!merge) return data && typeof data === "object" ? data : {};
      for (const k in data || {}) data[k] === null ? delete obj[k] : (obj[k] = data[k]);
      return obj;
    }
    const [id, field] = parts;
    if (!field) {
      if (data === null) delete obj[id];
      else obj[id] = merge ? { ...(obj[id] || {}), ...data } : data;
    } else {
      obj[id] = { ...(obj[id] || {}) };
      if (data === null) delete obj[id][field]; else obj[id][field] = data;
    }
    return obj;
  }
  const noGs = b => { const c = { ...b }; delete c.gs; return c; };
  const fb = {
    open() {
      status = "connecting";
      es = new EventSource(`${DB}/online.json`);
      const on = merge => e => {
        let m; try { m = JSON.parse(e.data); } catch (err) { return; }
        if (!m) return;
        peers = applyTo(peers, m.path, m.data, merge);
        status = "on";
        if (!ready) { diff(); ready = true; }  // ảnh chụp đầu tiên: người đã có mặt không bị báo "vừa vào"
        changed();
      };
      es.addEventListener("put", on(false));
      es.addEventListener("patch", on(true));
      es.addEventListener("cancel", () => { status = "denied"; render(); });
      es.onerror = () => { status = es && es.readyState === 2 ? "error" : "connecting"; render(); };
      // các bài đã nộp; luật chưa có /results thì máy chủ trả 401 và luồng tự đóng, bảng chỉ còn người online
      esRes = new EventSource(`${DB}/results.json`);
      const onRes = merge => e => {
        let m; try { m = JSON.parse(e.data); } catch (err) { return; }
        if (!m) return;
        results = applyTo(results, m.path, m.data, merge);
        board();
      };
      esRes.addEventListener("put", onRes(false));
      esRes.addEventListener("patch", onRes(true));
      esRes.addEventListener("cancel", () => { if (esRes) esRes.close(); });
    },
    send(body) {
      const put = b => fetch(`${DB}/online/${myId}.json`, { method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...b, t: { ".sv": "timestamp" } }) });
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
    // lưu bài đã nộp; luật cũ từ chối trường mới thì thử lại bỏ c, rồi bỏ cả gs.
    // Trả về mã lỗi HTTP (0 = được, -1 = mất mạng)
    sendRes(k, b) {
      const put = x => fetch(`${DB}/results/${k}.json`, { method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...x, t: { ".sv": "timestamp" } }) });
      const noC = x => { const y = { ...x }; delete y.c; return y; };
      return put(b)
        .then(r => (!r.ok && b.c ? put(noC(b)) : r))
        .then(r => (!r.ok && b.gs ? put(noGs(noC(b))) : r))
        .then(r => (r.ok ? 0 : r.status), () => -1);
    },
    removeRes(k) { fetch(`${DB}/results/${k}.json`, { method: "DELETE" }).catch(() => {}); },
    sendSheet(k, a) {
      return fetch(`${DB}/sheets/${k}.json`, { method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ a, t: { ".sv": "timestamp" } }) }).then(r => (r.ok ? 0 : r.status), () => -1);
    },
    // trả về { a, t } | null (chưa có); lỗi thì reject với mã HTTP
    getSheet(k) { return fetch(`${DB}/sheets/${k}.json`).then(r => (r.ok ? r.json() : Promise.reject(r.status))); },
    removeSheet(k) { fetch(`${DB}/sheets/${k}.json`, { method: "DELETE" }).catch(() => {}); },
    close() { if (es) es.close(); if (esRes) esRes.close(); es = esRes = null; },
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
        else if (m.type === "res") { local.readRes(); board(); }
      };
      local.readRes();
      bc.postMessage({ type: "hello" });
      status = "local";
      setTimeout(() => { diff(); ready = true; render(); }, 300);
    },
    send(b) { if (bc) bc.postMessage({ type: "state", id: myId, data: { ...b, t: Date.now() } }); return Promise.resolve(); },
    remove() { if (bc) bc.postMessage({ type: "bye", id: myId }); },
    readRes() { try { results = JSON.parse(localStorage.getItem(KEY_RES) || "{}") || {}; } catch (e) { results = {}; } },
    writeRes(fn) {
      local.readRes(); fn(results);
      try { localStorage.setItem(KEY_RES, JSON.stringify(results)); } catch (e) { /* đầy / riêng tư */ }
      if (bc) bc.postMessage({ type: "res" });
      board();
    },
    sendRes(k, b) { local.writeRes(o => { o[k] = { ...b, t: Date.now() }; }); return Promise.resolve(0); },
    removeRes(k) { local.writeRes(o => { delete o[k]; }); },
    sheets() { try { return JSON.parse(localStorage.getItem(KEY_SHEETS) || "{}") || {}; } catch (e) { return {}; } },
    putSheets(o) { try { localStorage.setItem(KEY_SHEETS, JSON.stringify(o)); return 0; } catch (e) { return -1; } },
    sendSheet(k, a) { const o = local.sheets(); o[k] = { a, t: Date.now() }; return Promise.resolve(local.putSheets(o)); },
    getSheet(k) { return Promise.resolve(local.sheets()[k] || null); },
    removeSheet(k) { const o = local.sheets(); delete o[k]; local.putSheets(o); },
    close() { if (bc) bc.close(); bc = null; },
  };
  const net = DB ? fb : local;

  // ---------- vòng đời ----------
  // gs chỉ gửi khi có (sau khi nộp), để luật Firebase cũ (chưa có gs) vẫn nhận các lần ghi khác
  const body = () => { const b = { n: myName, r: room, ...mine }; if (!b.gs) delete b.gs; return b; };
  function beat() {
    clearTimeout(beatTimer);
    if (!active || !myName || muted) return;
    net.send(body());
    saveResult();
    beatTimer = setTimeout(beat, BEAT);
  }
  // Vừa nộp bài (hoặc đổi tên khi đang ở trang kết quả): lưu vào /results một lần, không gửi lại mỗi nhịp tim
  function saveResult() {
    if (room !== "exam" || !mine.f || !mine.w || !myName || resDenied) return;
    const key = resKey(myId, mine.w);
    // lần nộp mới (mã khác lần đã đếm): số lần = lớn nhất của bản trên máy chủ và bản đếm ở máy này, cộng 1.
    // Đổi tên / vẽ lại trang kết quả của cùng lần nộp thì giữ nguyên số lần.
    if (mySid && mySid !== countedSid) {
      countedSid = mySid;
      let local = {};
      try { local = JSON.parse(localStorage.getItem(KEY_COUNT) || "{}") || {}; } catch (e) { /* hỏng thì đếm lại */ }
      const prev = results[key] ? Math.max(1, int(results[key].c, 9999)) : 0;
      myC = Math.min(9999, Math.max(prev, int(local[mine.w], 9999)) + 1);
      local[mine.w] = myC;
      try { localStorage.setItem(KEY_COUNT, JSON.stringify(local)); } catch (e) { /* chế độ riêng tư */ }
    }
    // bài làm: gửi một lần cho mỗi lần nộp (không gửi lại khi đổi tên); lỗi tạm thì nhịp tim sau thử lại
    if (mySheet && mySid && sheetSid !== mySid && !sheetDenied) {
      const sid = sheetSid = mySid;
      net.sendSheet(key, mySheet).then(code => {
        if (code === 401 || code === 403) sheetDenied = true;   // luật Firebase chưa có /sheets
        else if (code && sheetSid === sid) sheetSid = 0;
      });
    }
    const b = { n: myName, w: mine.w, st: mine.st, qn: mine.qn, p: mine.p, c: myC };
    if (mine.gs) b.gs = mine.gs;
    const sig = JSON.stringify(b);
    if (sig === lastRes) return;
    lastRes = sig;
    net.sendRes(key, b).then(code => {
      if (code === 401 || code === 403) resDenied = true;   // luật Firebase chưa có /results
      else if (code) lastRes = "";                           // lỗi tạm: nhịp tim sau thử lại
    });
  }
  // "Ẩn mình": xoá luôn các bài đã nộp của mình
  function dropResults() {
    for (const k of Object.keys(results)) if (k.startsWith(myId + "-")) { net.removeRes(k); net.removeSheet(k); }
    lastRes = ""; sheetSid = 0;
  }
  // ---------- nhiều tab của cùng một người ----------
  function claim() {
    muted = false;
    if (tabs) tabs.postMessage({ type: "claim", tab: TAB });
  }
  if (DB && "BroadcastChannel" in window) {
    tabs = new BroadcastChannel("htb-online-tab");
    tabs.onmessage = e => {
      const m = e.data || {};
      if (m.tab === TAB) return;
      if (m.type === "claim") { muted = true; clearTimeout(beatTimer); }
      // tab chủ vừa đóng (và vừa xoá mục): tab này nhận gửi tiếp, chờ chút để lệnh xoá tới trước
      else if (m.type === "bye" && active && muted) { claim(); setTimeout(beat, 1000); }
    };
    addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && active && muted) { claim(); beat(); render(); } });
  }
  // đổi tên / ẩn mình ở tab khác
  addEventListener("storage", e => {
    if (!DB || e.key !== KEY_NAME) return;
    myName = clean(e.newValue, NAME_MAX);
    editing = false; nameErr = ""; draft = "";
    render();
  });

  // r: "game" | "exam"; s: trạng thái (xem đầu file). Gọi lại mỗi khi có gì đổi; giống hệt lần trước thì không gửi.
  function enter(r, s) {
    if (!ROOMS[r]) return;
    clearTimeout(lingerTimer);
    const next = norm(s || {}), moved = !active || r !== room || JSON.stringify(next) !== JSON.stringify(mine);
    room = r; mine = next;
    if (next.f && s.sid) {                  // mã lần nộp: chỉ dùng ở máy này, không gửi đi
      mySid = s.sid;
      mySheet = typeof s.an === "string" && s.an.length <= SHEET_MAX ? s.an : "";
    }
    if (!active) {
      claim();
      active = true; ready = false; peers = {}; results = {}; known.clear();
      net.open();
      tickTimer = setInterval(changed, 10000);  // người im lặng quá STALE thì tự biến khỏi danh sách
    }
    if (moved) { if (muted) claim(); beat(); render(); }   // tab người dùng đang thao tác giành quyền gửi
  }
  // app.js gọi leave mỗi lần đổi trang, kể cả đổi trang trong cùng tab: chờ LINGER ms, nếu trang mới gọi
  // enter thì hủy, để người khác không thấy mình "rời rồi vào lại".
  function leave() {
    clearTimeout(lingerTimer);
    if (!active) return;
    lingerTimer = setTimeout(() => {
      if (myName && !muted) { net.remove(); if (tabs) tabs.postMessage({ type: "bye", tab: TAB }); }
      net.close();
      active = false; ready = false; status = "off"; room = ""; peers = {}; results = {}; known.clear(); views.clear();
      clearTimeout(beatTimer); clearInterval(tickTimer);
      document.querySelectorAll(".on-toasts").forEach(b => b.remove());
      opened.clear();
      closeSheet();
      board();
    }, LINGER);
  }
  addEventListener("pagehide", () => {
    if (!active || !myName || muted) return;
    net.remove();
    if (tabs) tabs.postMessage({ type: "bye", tab: TAB });
  });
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
    if (muted) claim();
    myName = next;
    store.set(KEY_NAME, myName);
    if (old && !myName) { net.remove(); dropResults(); }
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
  const opened = new Set();                // khoá đang mở chi tiết: "u:<mã người>" (một người) hoặc khoá bài nộp (một đề)
  // Hình pixel nhỏ (cúp, huy chương, bút, đúng / sai) theo phong cách Đấu trường: mỗi chữ cái là một màu, "." trong suốt.
  // Vẽ một lần ra canvas rồi dùng data URL, phóng to bằng CSS image-rendering: pixelated.
  const PX_ART = {
    cup: ["..wYYYYY..", "YYwYYYYYYY", "Y.wYYYYO.Y", "Y.wYYYYO.Y", ".YwYYYYOY.", "..YYYYOO..", "...YYOO...", "....YO....", "...YYOO...", "..dddddd.."],
    m1: [".RR..BB.", ".RR..BB.", "..R..B..", "..GGGG..", ".GwGGGg.", ".GwGGGg.", ".GGGGgg.", "..Gggg.."],
    m2: [".RR..BB.", ".RR..BB.", "..R..B..", "..SSSS..", ".SwSSSs.", ".SwSSSs.", ".SSSSss.", "..Ssss.."],
    m3: [".RR..BB.", ".RR..BB.", "..R..B..", "..CCCC..", ".CwCCCc.", ".CwCCCc.", ".CCCCcc.", "..Cccc.."],
    pen: [".....kk", "....kPk", "...kPk.", "..kPk..", ".kPk...", "kTk....", "kk....."],
    ok: [".......V", "......VV", "V....VV.", "VV..VV..", ".VVVV...", "..VV...."],
    no: ["X....X", "XX..XX", ".XXXX.", ".XXXX.", "XX..XX", "X....X"],
  };
  const PX_COL = { Y: "#ffcd4a", O: "#c8862a", w: "#fff3c4", d: "#8c4c23", R: "#d9473b", B: "#4f6fd0", G: "#ffcd4a", g: "#b97a1f",
    S: "#d7dce4", s: "#8e97a6", C: "#e09a5a", c: "#94552a", k: "#2a2433", P: "#ffcd8f", T: "#f2c46b", V: "#7fd46c", X: "#ff7a6b" };
  const pxCache = {};
  function px(name, title, k = 2) {
    if (!pxCache[name]) {
      const rows = PX_ART[name], c = document.createElement("canvas");
      c.width = rows[0].length; c.height = rows.length;
      const g = c.getContext("2d");
      rows.forEach((r, y) => [...r].forEach((ch, x) => { if (PX_COL[ch]) { g.fillStyle = PX_COL[ch]; g.fillRect(x, y, 1, 1); } }));
      pxCache[name] = c.toDataURL();
    }
    const r = PX_ART[name];
    return `<img class="on-px" src="${pxCache[name]}" width="${r[0].length * k}" height="${r.length * k}" alt="${esc(title || "")}"${title ? "" : ' aria-hidden="true"'}>`;
  }
  // Các dòng của bảng: mỗi người một dòng, gom mọi đề người đó đã nộp (từ /results, mỗi đề giữ lần nộp mới nhất
  // và số lần nộp c) + người đang online. Người online đã nộp mà /results chưa có (luật cũ, mất mạng) vẫn có đề
  // đó từ mục online của họ.
  function rankList() {
    const online = alive("exam"), by = new Map();
    if (myName && room === "exam") online.push({ id: myId, n: myName, r: room, me: true, ...mine, t: now(), c: myC });
    const user = id => {
      if (!by.has(id)) by.set(id, { id, n: "", key: "u:" + id, me: id === myId, on: false, now: null, ex: [] });
      return by.get(id);
    };
    for (const k in results) {
      const r = validRes(results[k]);
      if (r) user(k.split("-")[0]).ex.push({ ...r, key: k });
    }
    for (const p of online) {
      const u = user(p.id);
      u.on = true; u.n = p.n;
      if (p.f) {
        const key = resKey(p.id, p.w);
        if (!u.ex.some(e => e.key === key)) u.ex.push({ ...p, key, c: p.me ? myC : 1 });
      } else if (p.q) u.now = p;
    }
    const pct = e => (e && e.qn ? e.st / e.qn : 0);
    const list = [...by.values()].filter(u => u.ex.length || u.on);
    for (const u of list) {
      u.ex.sort((x, y) => y.t - x.t);
      u.last = u.ex[0] || null;
      if (!u.n) u.n = u.last.n;              // đã thoát: lấy tên ở bài nộp mới nhất
      u.tries = u.ex.reduce((s, e) => s + (e.c || 1), 0);
    }
    const tier = u => (u.last ? 0 : u.now ? 1 : 2);
    return list.sort((x, y) => tier(x) - tier(y)
      || (x.last ? pct(y.last) - pct(x.last) || y.last.st - x.last.st || y.tries - x.tries : (y.now ? y.now.q : 0) - (x.now ? x.now.q : 0))
      || x.n.localeCompare(y.n, "vi"));
  }
  const groupsHtml = e => {
    const groups = parseGs(e.gs);
    return groups.length ? groups.map(g => `<div class="on-b-g"><div class="on-b-gh"><span>${esc(g.title)}</span>
        <b class="${g.right < g.total ? "bad" : "ok"}">${g.right}/${g.total}</b></div>
        ${g.wrong.length ? `<div class="on-b-wr">Sai / bỏ trống (${g.wrong.length}): câu ${g.wrong.join(", ")}</div>` : `<div class="on-b-wr ok">Đúng hết ✓</div>`}</div>`).join("")
      : `<p class="muted">Không có chi tiết theo phần.</p>`;
  };
  // một đề trong phần chi tiết của một người: điểm lần nộp mới nhất, số lần nộp; bấm để xem theo phần
  function examRow(u, e) {
    const open = opened.has(e.key);
    return `<div class="on-b-ex ${e.p ? "pass" : "fail"}">
      <button type="button" class="on-b-exh" data-board="${esc(e.key)}" aria-expanded="${open}">
        <span class="on-b-exw">${esc(e.w)}<small>${e.c > 1 ? `${e.c} lần nộp` : "1 lần nộp"} · lần cuối ${esc(ago(e.t))}</small></span>
        <span class="on-b-exs">${e.st}/${e.qn}<small>${px(e.p ? "ok" : "no")} ${e.p ? "Đạt" : "Chưa đạt"}</small></span>
      </button>${open ? `<div class="on-b-exd"><button type="button" class="on-b-sheet" data-sheet="${esc(e.key)}">${px("pen")} Xem bài làm</button>${groupsHtml(e)}</div>` : ""}</div>`;
  }
  function boardRow(u, rank) {
    const open = opened.has(u.key), e = u.last, nw = u.now;
    const medal = e ? (rank < 3 ? px("m" + (rank + 1), `Hạng ${rank + 1}`, 3) : `${rank + 1}`) : nw ? px("pen", "Đang làm", 3) : "·";
    // thanh kiểu thanh máu: có bài nộp = tỉ lệ đúng lần nộp mới nhất (xanh đạt / đỏ chưa đạt), chưa có = tiến độ câu
    const pct = e ? (e.qn ? Math.round(e.st / e.qn * 100) : 0) : nw && nw.qn ? Math.round(nw.q / nw.qn * 100) : 0;
    const bar = e || nw ? `<span class="on-b-bar ${e ? (e.p ? "ok" : "bad") : "go"}" aria-hidden="true"><i style="width:${pct}%"></i></span>` : "";
    const lines = [];
    if (e) lines.push(`Lần cuối: ${esc(e.w)} · ${u.on ? "đang online" : esc(ago(e.t))}`, `${u.ex.length} đề · ${u.tries} lần nộp`);
    if (nw) lines.push(`${px("pen")} Đang làm ${esc(nw.w)}: câu ${nw.q}/${nw.qn}`);
    if (!e && !nw) lines.push("Đang chọn đề");
    const detail = !open ? "" : `<div class="on-b-detail">
      ${nw ? `<p class="on-b-now">Đang làm ${esc(nw.w)}, câu ${nw.q}/${nw.qn}. Nộp xong mới xem được câu sai.</p>` : ""}
      ${u.ex.length ? u.ex.map(x => examRow(u, x)).join("") : `<p class="muted">Chưa nộp đề nào.</p>`}</div>`;
    return `<li class="${u.me ? "me" : ""} ${e ? (e.p ? "pass" : "fail") : ""}">
      <button type="button" class="on-b-row" data-board="${esc(u.key)}" aria-expanded="${open}">
        <span class="on-b-rank">${medal}</span>
        <span class="on-b-who">${dot(u)}<b>${esc(u.n)}</b>${u.me ? ' <span class="muted">(bạn)</span>' : ""}${lines.map(l => `<small>${l}</small>`).join("")}${bar}</span>
        <span class="on-b-stat">${e ? `${e.st}/${e.qn}<small>${px(e.p ? "ok" : "no")} ${e.p ? "Đạt" : "Chưa đạt"}</small>` : nw ? `${nw.q}/${nw.qn}<small>đang làm</small>` : "—"}</span>
      </button>${detail}</li>`;
  }
  // ---------- xem bài làm của một lần nộp ----------
  // Mở hộp thoại, tải /sheets/<khoá>, nhờ app.js giải chuỗi thành câu hỏi (window.HTB_DECODE_SHEET), rồi vẽ.
  // Mọi chữ là dữ liệu người khác gửi hoặc ngân hàng câu: luôn esc; `code` chỉ thêm sau khi đã esc.
  let sheetView = null;                    // { key, who, w, st, qn, p, items, only, back } của hộp đang mở
  const sheetTxt = (s, rich) => { const t = esc(String(s == null ? "" : s)); return rich ? t.replace(/`([^`]+)`/g, "<code>$1</code>") : t; };
  function closeSheet() {
    const bg = document.querySelector(".on-sheet-bg");
    if (bg) bg.remove();
    const back = sheetView && sheetView.back;
    sheetView = null;
    removeEventListener("keydown", sheetKey, true);
    if (back && back.isConnected) back.focus({ preventScroll: true });
  }
  function sheetKey(e) { if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); closeSheet(); } }
  function paintSheet(msg) {
    const v = sheetView, bg = document.querySelector(".on-sheet-bg");
    if (!v || !bg) return;
    const same = (a, b) => a.length === b.length && a.every(x => b.includes(x));
    const items = (v.items || []).map((q, k) => ({ q, k, ok: same(q.pick, q.ok) }));
    const wrong = items.filter(x => !x.ok).length, shown = v.only ? items.filter(x => !x.ok) : items;
    const head = `<div class="on-sheet-head"><div><b>📝 Bài làm của ${esc(v.who)}</b>
        <div class="muted">${esc(v.w)} · ${v.st}/${v.qn} đúng · ${v.p ? "✅ Đạt" : "❌ Chưa đạt"}</div></div>
        <button type="button" class="btn on-sheet-x" aria-label="Đóng">✕</button></div>`;
    const body = msg ? `<p class="muted on-sheet-msg">${msg}</p>` : `
      <div class="exam-filter" role="group" aria-label="Lọc câu">
        <button type="button" class="chip-btn ${v.only ? "" : "on"}" data-only="0" aria-pressed="${!v.only}">Tất cả (${items.length})</button>
        <button type="button" class="chip-btn ${v.only ? "on" : ""}" data-only="1" aria-pressed="${!!v.only}">Sai / bỏ trống (${wrong})</button></div>
      <ol class="exam-review">${shown.map(({ q, k, ok }) => `<li class="${ok ? "ok" : q.pick.length ? "bad" : "bad skip"}">
        <div class="step-top"><b>${ok ? "✓" : q.pick.length ? "✕" : "○"} Câu ${k + 1}</b>${q.tag ? `<span class="muted">${esc(q.tag)}</span>` : ""}</div>
        <p class="exam-prompt">${sheetTxt(q.prompt, q.rich)}</p>
        <div class="quiz-options">${q.opts.map((o, i) => `<div class="opt ${q.code ? "code" : ""} ${q.ok.includes(i) ? "right" : q.pick.includes(i) ? "wrong" : ""}">
          <span class="key">${"ABCDEFGH"[i] || i + 1}</span><span class="t">${sheetTxt(o, q.rich)}${q.pick.includes(i) ? ` <i class="mine">← ${esc(v.who)} chọn</i>` : ""}${q.why && q.why[i] ? `<span class="why">${sheetTxt(q.why[i], q.rich)}</span>` : ""}</span></div>`).join("")}</div>
        ${q.pick.length ? "" : `<p class="muted">Bỏ trống câu này.</p>`}
        ${q.explain ? `<p class="takeaway ${ok ? "ok" : "bad"}">💡 ${sheetTxt(q.explain, q.rich)}</p>` : ""}</li>`).join("")}</ol>
      ${v.only && !wrong ? `<p class="muted on-sheet-msg">Không có câu sai nào 🎉</p>` : ""}`;
    bg.querySelector(".on-sheet").innerHTML = head + body;
  }
  function openSheet(key, back) {
    const u = rankList().find(x => x.ex.some(e => e.key === key)), e = u && u.ex.find(x => x.key === key);
    if (!e) return;
    closeSheet();
    sheetView = { key, who: u.n, w: e.w, st: e.st, qn: e.qn, p: e.p, items: null, only: false, back };
    const bg = document.createElement("div");
    bg.className = "on-sheet-bg";
    bg.innerHTML = `<div class="on-sheet" role="dialog" aria-modal="true" aria-label="Bài làm của ${esc(u.n)}"></div>`;
    bg.addEventListener("click", ev => {
      if (ev.target === bg || ev.target.closest(".on-sheet-x")) return closeSheet();
      const f = ev.target.closest("[data-only]");
      if (f && sheetView) { sheetView.only = f.dataset.only === "1"; paintSheet(); }
    });
    document.body.appendChild(bg);
    addEventListener("keydown", sheetKey, true);
    paintSheet("Đang tải bài làm…");
    bg.querySelector(".on-sheet-x").focus();
    const mine = sheetView;
    net.getSheet(key).then(async d => {
      if (sheetView !== mine) return;
      const a = d && typeof d.a === "string" ? d.a.slice(0, SHEET_MAX) : "";
      if (!a) return paintSheet("Chưa có bài làm cho lần nộp này: bài nộp trước khi có tính năng xem bài làm, hoặc từ trình duyệt chưa cập nhật trang.");
      if (typeof window.HTB_DECODE_SHEET !== "function") return paintSheet("Không đọc được bài làm.");
      const items = await window.HTB_DECODE_SHEET(a);
      if (sheetView !== mine) return;
      if (!items || !items.length) return paintSheet("Không đọc được bài làm (có thể ngân hàng câu đã thay đổi).");
      mine.items = items;
      paintSheet();
      const x = document.querySelector(".on-sheet-x");
      if (x) x.focus({ preventScroll: true });
    }).catch(code => {
      if (sheetView !== mine) return;
      paintSheet(code === 401 || code === 403
        ? "Database chưa bật nhánh /sheets (xem luật Firebase trong README), nên chưa xem được bài làm."
        : "Không tải được bài làm. Kiểm tra mạng rồi thử lại.");
    });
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
        const sh = e.target.closest("[data-sheet]");
        if (sh) return openSheet(sh.dataset.sheet, sh);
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
    const list = rankList(), keys = new Set();
    for (const u of list) { keys.add(u.key); for (const e of u.ex) keys.add(e.key); }
    for (const k of [...opened]) if (!keys.has(k)) opened.delete(k);
    const live = list.filter(u => u.on).length, done = list.filter(u => u.last).length;
    el.innerHTML = `<div class="on-b-head"><b class="on-b-title">${px("cup")} Bảng theo dõi</b><span class="muted">${done} người đã thi · ${live} đang online</span></div>
      ${list.length ? `<ol class="on-b-list">${list.map((p, i) => boardRow(p, i)).join("")}</ol>
        <p class="muted on-b-note">Xếp theo điểm lần nộp mới nhất. Bấm vào tên để xem từng đề người đó đã thi: điểm lần cuối, số lần nộp; bấm tiếp vào đề để xem kết quả theo phần và các câu sai.</p>`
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
