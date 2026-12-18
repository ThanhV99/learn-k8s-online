/* learn-k8s-online — "Ai đang chơi / Ai đang thi": đăng nhập rồi thấy người khác đang làm gì.
   Lộ ra window.HTB_ONLINE = { enter, leave, mount, setUser, askName, hasName, _peers, mode }.
   Tên trong phòng chính là tên tài khoản (tai-khoan.js): đăng nhập thì tai-khoan.js gọi setUser(tên, mã tài khoản),
   đăng xuất gọi setUser(""). Tài khoản bảo đảm tên không trùng nên ở đây không kiểm tra trùng tên nữa.

   Mỗi người là một mục { n, r, w, st, q, qn, f, p, t }:
     n  tên tài khoản                       r  phòng: "game" (Thực hành) | "exam" (Thi thử)
     w  nhãn chỗ đang làm, do người gửi viết sẵn (ví dụ "🚨 Màn 2: …", "KCNA · Đề 3")
     game: st = tổng sao, qn = số sao tối đa
     exam: q = câu đang làm (1-based, 0 = đang xem đề / chọn đề), qn = số câu,
           f = 1 khi đã nộp, lúc đó st = số câu đúng, p = 1 nếu đạt, và gs = kết quả theo phần:
           "tên phần|số đúng|số câu|số thứ tự các câu sai cách nhau bởi dấu cách" nối bằng ";".
           Không bao giờ gửi đáp án đã chọn; trước khi nộp không gửi gì về đúng / sai.
     t  giờ máy chủ lúc ghi
   Mã trong tab gọi enter(phòng, trạng thái) mỗi khi trạng thái đổi, leave() khi rời tab.
   Thi thử bắt buộc đăng nhập trước khi làm bài: app.js hỏi hasName(), chưa có thì askName(lời nhắc).

   Hai đường truyền, chọn theo window.HTB_ONLINE_CONFIG.databaseURL (online-config.js):
   - Firebase Realtime Database qua REST: nghe bằng EventSource (luồng "put"/"patch" của /online.json),
     ghi bằng fetch PUT /online/<id>.json. Không cần SDK nên không phải tải script ngoài, file:// vẫn chạy.
   - Để trống: BroadcastChannel, chỉ thấy nhau giữa các tab của cùng trình duyệt (để thử giao diện).

   REST không có onDisconnect, nên mỗi người gửi lại trạng thái mỗi BEAT ms (nhịp tim); ai im quá STALE ms
   coi như đã rời. Thời điểm t do máy chủ ghi ({".sv": "timestamp"}); lệch đồng hồ máy mình được ước
   lượng từ câu trả lời của chính lần ghi đó. Chỉ gửi trạng thái khi đã đăng nhập.
   Mã mục /online (myId) là mã ngẫu nhiên của trình duyệt (localStorage): mọi tab của một trình duyệt là một mục; cùng
   tài khoản mở ở hai máy là hai mục cùng tên. Nhiều tab cùng mở thì chỉ tab dùng gần nhất gửi trạng thái (kênh
   "htb-online-tab"), các tab khác im và không xoá mục khi đóng. Chế độ thử (không có databaseURL) lưu mã theo tab
   (sessionStorage) để mỗi tab giả làm một người.
   Dữ liệu người khác gửi tới là không tin cậy: luôn esc và chỉ nhận đúng các trường đã biết.

   Bài đã nộp còn được lưu riêng ở /results/<mã tài khoản>-<băm nhãn đề> = { n, w, st, qn, p, gs?, wa?, c?, v, t } để bảng
   theo dõi giữ kết quả mãi (không tự xoá) kể cả khi người đó đã thoát. Mỗi người, mỗi đề một mục: làm lại đề thì ghi đè
   bằng lần nộp mới nhất (nộp từ máy nào cũng vậy) và tăng c = số lần đã nộp đề đó.
   Bảng gom theo tên tài khoản (tên không trùng): mỗi người một dòng, dù kết quả lưu theo mã tài khoản còn mục online
   theo mã máy. */
(function () {
  "use strict";
  const CFG = window.HTB_ONLINE_CONFIG || {};
  const DB = String(CFG.databaseURL || "").trim().replace(/\/+$/, "");
  // Phiên bản dữ liệu: luật Firebase chỉ nhận mục /online, /results có đúng v này. Tab còn chạy code cũ (không gửi v,
  // hoặc v cũ) bị máy chủ từ chối nên không ghi lại được mục đã bị xoá. Đổi cách hoạt động mà muốn cắt tab cũ:
  // tăng VER ở đây và trong luật (README) cùng lúc.
  const VER = 2;
  const BEAT = 20000, STALE = 70000, LINGER = 600, NAME_MAX = 24, LABEL_MAX = 60, GS_MAX = 2000, WA_MAX = 12000;
  // giờ Việt Nam (UTC+7) để ghi "nộp 11:34" / "hôm qua" giống nhau ở mọi máy
  const DAY = 24 * 3600 * 1000, TZ = 7 * 3600 * 1000;
  const dayStart = () => Math.floor((now() + TZ) / DAY) * DAY - TZ;   // 0h hôm nay (giờ máy chủ)
  const KEY_COUNT = "htb-online-count";    // số lần đã nộp từng đề ở trình duyệt này (dự phòng khi mục /results bị xoá)
  const KEY_RES = "htb-online-res";        // chế độ thử: kết quả lưu ở localStorage, dùng chung các tab
  const KEY_ID = "htb-online-id";
  const ROOMS = {
    game: { who: "Ai đang chơi", verb: "chơi", place: "Thực hành", tell: "tên, màn bạn đang mở và tổng số sao" },
    exam: { who: "Ai đang thi", verb: "thi", place: "Thi thử", need: "Bắt buộc đăng nhập mới vào phòng thi được.", tell: "tên, đề bạn đang làm, bạn đang ở câu nào, và sau khi nộp: số câu đúng, đạt hay chưa, số câu đúng từng phần, các câu sai kèm đáp án bạn đã chọn và đáp án đúng (bài nộp mới nhất của mỗi đề và số lần nộp ở lại trên bảng theo dõi, kể cả khi bạn đã thoát). Câu làm đúng và mọi thứ trước khi nộp thì không ai thấy" },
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

  let myId = store.get(KEY_ID);
  if (!/^[a-z0-9]{8,24}$/.test(myId)) {
    myId = Array.from(crypto.getRandomValues(new Uint8Array(8)), b => (b % 36).toString(36)).join("") + Date.now().toString(36).slice(-4);
    store.set(KEY_ID, myId);
  }
  // tên cũ tự nhập (trước khi gộp với tài khoản): bỏ
  try { localStorage.removeItem("htb-online-name"); sessionStorage.removeItem("htb-online-name"); } catch (e) { /* riêng tư */ }
  let myName = "", myAcct = "";            // tên và mã tài khoản (16 hex), do tai-khoan.js đặt qua setUser
  let room = "", mine = state0();          // phòng và trạng thái của mình
  let peers = {};                          // id → mục thô nhận được
  let skew = 0;                            // giờ máy chủ − giờ máy mình (ms)
  let active = false, ready = false, status = "off", beatTimer = 0, lingerTimer = 0, tickTimer = 0;
  let es = null, esRes = null, bc = null, gsDenied = false;
  // nhiều tab cùng một người: chỉ tab "chủ" (dùng gần nhất) gửi; muted = tab này đang nhường
  const TAB = Math.random().toString(36).slice(2);
  let muted = false, tabs = null;
  let results = {};                        // khoá "<mã người>-<băm đề>" → bài đã nộp (thô)
  let lastRes = "", resDenied = false;     // bài nộp đã gửi gần nhất (để không gửi lại mỗi nhịp tim); luật chưa có /results
  let resLive = !DB;                       // đã nhận được /results: từ đó /results là nguồn duy nhất cho các dòng "đã nộp"
  let mySid = 0, countedSid = 0, myC = 1;  // mã lần nộp (app.js đặt lúc bấm nộp, không gửi đi), lần nộp đã đếm, số lần của lần đó
  const views = new Set();                 // các ô đang hiển thị danh sách
  const known = new Map();                 // id → mục đã thấy lần trước, để báo "vừa vào" / "vừa thêm sao" / "vừa nộp"

  function state0() { return { w: "", st: 0, q: 0, qn: 0, f: 0, p: 0, gs: "", wa: "" }; }
  function norm(s) {
    return { w: clean(s.w, LABEL_MAX), st: int(s.st, 999), q: int(s.q, 999), qn: int(s.qn, 999), f: s.f ? 1 : 0, p: s.f && s.p ? 1 : 0,
      gs: s.f && typeof s.gs === "string" ? s.gs.replace(/[\u0000-\u001f<>]/g, "").slice(0, GS_MAX) : "",
      wa: s.f && typeof s.wa === "string" && s.wa.length <= WA_MAX ? s.wa : "" };
  }
  // wa (các câu sai, JSON do người khác gửi) → [{ k, q, pick: [..], right: [..] }]; đọc phòng thủ, hiện ra luôn esc
  function parseWa(wa) {
    let a; try { a = JSON.parse(wa || "[]"); } catch (e) { return []; }
    const str = (x, m) => String(x == null ? "" : x).slice(0, m);
    const arr = (x, m) => (Array.isArray(x) ? x.slice(0, 8).map(y => str(y, m)) : []);
    return Array.isArray(a) ? a.slice(0, 200).filter(Array.isArray).map(x => ({ k: int(x[0], 999), q: str(x[1], 200), pick: arr(x[2], 120), right: arr(x[3], 120) })) : [];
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
    return { n, w, t, r: "exam", f: 1, q: 0, st: int(r.st, 999), qn: int(r.qn, 999), p: r.p ? 1 : 0,
      gs: typeof r.gs === "string" ? r.gs.replace(/[\u0000-\u001f<>]/g, "").slice(0, GS_MAX) : "",
      wa: typeof r.wa === "string" && r.wa.length <= WA_MAX ? r.wa : "", c: Math.max(1, int(r.c, 9999)) };
  }
  const hhmm = t => { const d = new Date(t), z = v => String(v).padStart(2, "0"); return `${z(d.getHours())}:${z(d.getMinutes())}`; };
  // giờ nộp: hôm nay "11:34", hôm qua, "3 ngày trước", lâu hơn thì ngày tháng
  const when = t => {
    const d = Math.floor((dayStart() - t) / DAY) + 1;
    if (t >= dayStart()) return hhmm(t);
    if (d <= 1) return `hôm qua ${hhmm(t)}`;
    if (d < 30) return `${d} ngày trước`;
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
      if (!old || old.r !== p.r || (old.gone && now() - old.gone > 300000)) toast(`👋 <b>${esc(p.n)}</b> vừa vào ${ROOMS[p.r].place}`);
      else if (p.r === "game" && p.st > old.st) toast(`⭐ <b>${esc(p.n)}</b> vừa đạt ${p.st} sao · ${esc(p.w)}`);
      else if (p.r === "exam" && p.f && (!old.f || old.w !== p.w)) toast(`🏁 <b>${esc(p.n)}</b> vừa nộp ${esc(p.w)}: <b>${p.st}/${p.qn}</b> câu đúng · ${passText(p)}`);
      else if (p.r === "exam" && p.q && !old.q) toast(`✍️ <b>${esc(p.n)}</b> bắt đầu làm ${esc(p.w)}`);
    }
    // người vừa offline: nhớ lại một lúc, để quay lại tab ngay thì không báo "vừa vào" lần nữa
    for (const [id, p] of known) if (!seen.has(id) && !p.gone) known.set(id, { ...p, gone: now() });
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
  function changed() { diff(); render(); }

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
        if (checkKicked()) return;
        changed();
      };
      es.addEventListener("put", on(false));
      es.addEventListener("patch", on(true));
      es.addEventListener("cancel", () => { status = "denied"; render(); });
      es.onerror = () => { status = es && es.readyState === 2 ? "error" : "connecting"; render(); };
      // bài đã nộp hôm nay; luật chưa có /results thì máy chủ trả 401 và luồng tự đóng, bảng chỉ còn người online
      esRes = new EventSource(`${DB}/results.json`);
      const onRes = merge => e => {
        let m; try { m = JSON.parse(e.data); } catch (err) { return; }
        if (!m) return;
        results = applyTo(results, m.path, m.data, merge);
        resLive = true;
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
      seenSelf = false;   // tự xoá: lần sau thấy mục biến mất không phải bị mời ra
      try { fetch(`${DB}/online/${myId}.json`, { method: "DELETE", keepalive: true }).catch(() => {}); } catch (e) { /* trang đang đóng */ }
    },
    // lưu bài đã nộp; bị từ chối kèm gs thì thử lại không gs. Trả về mã lỗi HTTP (0 = được, -1 = mất mạng)
    sendRes(k, b) {
      const put = x => fetch(`${DB}/results/${k}.json`, { method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...x, t: { ".sv": "timestamp" } }) });
      // luật cũ chưa có c / wa / gs: bị từ chối thì bỏ dần (c, rồi wa, rồi gs) và gửi lại
      const noC = x => { const c = { ...x }; delete c.c; return c; };
      const noWa = x => { const c = noC(x); delete c.wa; return c; };
      return put(b).then(r => (!r.ok && b.c ? put(noC(b)) : r))
        .then(r => (!r.ok && b.wa ? put(noWa(b)) : r)).then(r => (!r.ok && b.gs ? put(noGs(noWa(b))) : r))
        .then(r => (r.ok ? 0 : r.status), () => -1);
    },
    removeRes(k) { fetch(`${DB}/results/${k}.json`, { method: "DELETE" }).catch(() => {}); },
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
    close() { if (bc) bc.close(); bc = null; },
  };
  const net = DB ? fb : local;

  // ---------- vòng đời ----------
  // gs chỉ gửi khi có (sau khi nộp), để luật Firebase cũ (chưa có gs) vẫn nhận các lần ghi khác
  const body = () => { const b = { n: myName, r: room, ...mine, v: VER }; delete b.wa; if (!b.gs) delete b.gs; return b; };   // wa chỉ lưu ở /results
  // Chỉ có hai trạng thái, online / offline:
  //   • đang làm bài thi (đã bắt đầu, chưa nộp) → luôn online, kể cả khi chuyển sang tab khác;
  //   • ngoài ra: có thao tác trên trang (bấm, gõ, cuộn, rê chuột) trong IDLE ms gần nhất → online, quá thì offline.
  // Offline thì xoá mục /online và ngừng nhịp tim; thao tác lại thì gửi lại ngay. Bài đã nộp (/results) vẫn lưu.
  const IDLE = 5 * 60 * 1000;
  let lastAct = Date.now();
  let away = false;                        // đã xoá mục của mình vì không thao tác quá IDLE
  const testing = () => room === "exam" && mine.q > 0 && !mine.f;
  const idle = () => !testing() && Date.now() - lastAct > IDLE;
  function beat() {
    clearTimeout(beatTimer);
    if (!active || !myName || muted) return;
    saveResult();
    if (idle()) {
      if (!away) { away = true; net.remove(); }
      return;
    }
    away = false;
    net.send(body());
    beatTimer = setTimeout(beat, BEAT);
  }
  // có thao tác: ghi giờ; đang offline (hoặc tab khác của mình đang giữ quyền gửi) thì online lại ngay
  let actGate = 0;
  function act() {
    lastAct = Date.now();
    if (!active || !myName || lastAct - actGate < 2000) return;
    actGate = lastAct;
    if (away || muted) { if (muted) claim(); beat(); render(); }
  }
  for (const ev of ["pointerdown", "keydown", "wheel", "touchstart", "mousemove", "scroll"]) addEventListener(ev, act, { passive: true, capture: true });
  addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") act(); });
  // Vừa nộp bài (hoặc đổi tên khi đang ở trang kết quả): lưu vào /results một lần, không gửi lại mỗi nhịp tim
  function saveResult() {
    if (room !== "exam" || !mine.f || !mine.w || !myName || !myAcct || resDenied) return;
    const key = resKey(myAcct, mine.w);
    // lần nộp mới (mã khác lần đã đếm): số lần = lớn nhất của bản trên máy chủ và bản đếm ở máy này, cộng 1.
    // Đổi tên / vẽ lại trang kết quả của cùng lần nộp thì giữ nguyên.
    if (mySid && mySid !== countedSid) {
      countedSid = mySid;
      let cnt = {};
      try { cnt = JSON.parse(localStorage.getItem(KEY_COUNT) || "{}") || {}; } catch (e) { /* hỏng thì đếm lại */ }
      const ck = `${myAcct}|${mine.w}`, prev = results[key] ? Math.max(1, int(results[key].c, 9999)) : 0;
      myC = Math.min(9999, Math.max(prev, int(cnt[ck], 9999)) + 1);
      cnt[ck] = myC;
      try { localStorage.setItem(KEY_COUNT, JSON.stringify(cnt)); } catch (e) { /* chế độ riêng tư */ }
    }
    const b = { n: myName, w: mine.w, st: mine.st, qn: mine.qn, p: mine.p, c: myC, v: VER };
    if (mine.gs) b.gs = mine.gs;
    if (mine.wa) b.wa = mine.wa;
    const sig = JSON.stringify(b);
    if (sig === lastRes) return;
    lastRes = sig;
    net.sendRes(key, b).then(code => {
      if (code === 401 || code === 403) resDenied = true;   // luật Firebase chưa có /results
      else if (code) lastRes = "";                           // lỗi tạm: nhịp tim sau thử lại
    });
  }
  // ---------- bị mời ra khỏi phòng ----------
  // Chủ database xoá mục /online/<mã của mình> (Firebase console): tab đang gửi thấy mục của mình biến mất mà không
  // phải do chính nó xoá (offline vì không thao tác, rời trang, nhường tab khác đều đi qua net.remove / claim) thì
  // ngừng gửi và đăng xuất tài khoản (mọi tab của trình duyệt đó), phải đăng nhập lại mới vào phòng.
  let seenSelf = false;                    // đã thấy mục của mình trên máy chủ kể từ lần gửi gần nhất
  function checkKicked() {
    if (!DB || !active || !myName || muted || away) return false;
    if (peers[myId]) { seenSelf = true; return false; }
    if (!seenSelf) return false;
    seenSelf = false;
    clearTimeout(beatTimer);
    const msg = "Bạn đã bị mời ra khỏi phòng (mục của bạn trên máy chủ vừa bị xoá). Đăng nhập lại để vào phòng.";
    if (window.HTB_ACCOUNT && HTB_ACCOUNT.kick) HTB_ACCOUNT.kick(msg);   // gọi lại setUser("")
    else myName = "";
    setTimeout(() => net.remove(), 1500);  // nhịp tim đang gửi dở có thể vừa ghi lại mục: xoá thêm lần nữa
    toast("⚠️ Bạn đã bị mời ra khỏi phòng. Đăng nhập lại để vào phòng.");
    changed();
    return true;
  }
  // ---------- nhiều tab của cùng một người ----------
  function claim() {
    muted = false;
    seenSelf = false;     // vừa nhận quyền gửi từ tab khác: chưa tính mục hiện có là của tab này
    if (tabs) tabs.postMessage({ type: "claim", tab: TAB });
  }
  if (DB && "BroadcastChannel" in window) {
    tabs = new BroadcastChannel("htb-online-tab");
    tabs.onmessage = e => {
      const m = e.data || {};
      if (m.tab === TAB) return;
      if (m.type === "claim") { muted = true; clearTimeout(beatTimer); }
      // tab chủ vừa đóng (và vừa xoá mục): tab này nhận gửi tiếp, chờ chút để lệnh xoá tới trước
      else if (m.type === "bye" && active && muted && !idle()) { claim(); setTimeout(beat, 1000); }
    };
  }

  // r: "game" | "exam"; s: trạng thái (xem đầu file). Gọi lại mỗi khi có gì đổi; giống hệt lần trước thì không gửi.
  function enter(r, s) {
    if (!ROOMS[r]) return;
    clearTimeout(lingerTimer);
    const next = norm(s || {}), moved = !active || r !== room || JSON.stringify(next) !== JSON.stringify(mine);
    room = r; mine = next;
    if (next.f && s.sid) mySid = s.sid;     // mã lần nộp: chỉ để đếm số lần nộp, không gửi đi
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
      board();
    }, LINGER);
  }
  addEventListener("pagehide", () => {
    if (!active || !myName || muted) return;
    net.remove();
    if (tabs) tabs.postMessage({ type: "bye", tab: TAB });
  });
  addEventListener("pageshow", e => { if (e.persisted && active) beat(); });

  // Đăng nhập / đăng xuất (tai-khoan.js): đổi tên trong phòng. Đăng xuất thì xoá mục /online của mình.
  function setUser(n, acct) {
    const next = clean(n, NAME_MAX), a = /^[0-9a-f]{16}$/.test(acct || "") ? acct : "";
    if (next === myName && a === myAcct) return;
    if (myName && !next && active && !muted) net.remove();
    myName = a ? next : ""; myAcct = myName ? a : "";
    lastRes = "";
    if (myName && active) { if (muted) claim(); beat(); }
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
      else paintPanel(v);
    }
    board();
  }

  // ---------- bảng theo dõi (cột bên phải của tab Thi thử) ----------
  // Một <aside class="on-board"> thêm vào .layout (cột thứ ba); .layout.on-with-board đổi lưới thành 3 cột.
  // Bấm tên một người đã nộp: mở ra kết quả theo phần và các câu sai (dữ liệu gs của họ).
  const opened = new Set();                // khoá đang mở chi tiết: "u:<tên>" (một người) hoặc khoá bài nộp (một đề)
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
  // Các dòng của bảng: mỗi người một dòng, gom theo tên tài khoản (tên không trùng). Kết quả lưu theo mã tài khoản
  // (/results), mục online theo mã máy, nên chỉ tên là nối được hai nguồn. Mỗi người: ex = các đề đã nộp (mới nhất
  // trước, mỗi đề lần nộp mới nhất + số lần nộp c), now = đề đang làm (nếu có), on = đang online ở máy nào đó.
  function rankList() {
    const online = alive("exam"), by = new Map();
    if (myName && room === "exam") online.push({ id: myId, n: myName, r: room, me: true, ...mine, t: now() });
    const user = n => {
      if (!by.has(n)) by.set(n, { n, id: "n:" + n, key: "u:" + n, me: !!myName && n === myName, on: false, now: null, view: "", ex: [] });
      return by.get(n);
    };
    for (const k in results) {
      const r = validRes(results[k]);
      if (r) user(r.n).ex.push({ ...r, key: k, res: true });
    }
    for (const p of online) {
      const u = user(p.n);
      u.on = true;
      if (p.f) {
        // nộp rồi mà /results chưa có (luật cũ, mất mạng, đang ghi): lấy điểm từ mục online. Khi /results đọc được
        // mà vẫn không có (đã bị xoá) thì không lấy điểm cũ còn nằm trong nhịp tim.
        if (!u.ex.some(e => e.w === p.w) && !(resLive && !resDenied && !p.me))
          u.ex.push({ ...p, key: resKey(p.id, p.w), c: p.me ? myC : 1, res: false });
      } else if (p.q) { if (!u.now || p.q > u.now.q) u.now = p; }
      else if (p.w && !u.view) u.view = p.w;
    }
    const pct = e => (e && e.qn ? e.st / e.qn : 0);
    const list = [...by.values()];
    for (const u of list) {
      u.ex.sort((x, y) => y.t - x.t);
      u.last = u.ex[0] || null;
      u.tries = u.ex.reduce((s, e) => s + (e.c || 1), 0);
    }
    const tier = u => (u.last ? 0 : u.now ? 1 : 2);
    return list.sort((x, y) => tier(x) - tier(y)
      || (x.last ? pct(y.last) - pct(x.last) || y.last.st - x.last.st || y.tries - x.tries : (y.now ? y.now.q : 0) - (x.now ? x.now.q : 0))
      || x.n.localeCompare(y.n, "vi"));
  }
  // chi tiết một đề đã nộp: điểm từng phần và các câu sai (câu hỏi, đáp án đã chọn ✕, đáp án đúng ✓)
  function examDetail(e) {
    const groups = parseGs(e.gs), wrongs = parseWa(e.wa);
    const waHtml = !wrongs.length ? "" : `<div class="on-b-wa"><div class="on-b-gh"><span>Các câu sai / bỏ trống</span></div>${wrongs.map(w => `<div class="on-b-wq">
        <div class="on-b-wqq"><b>Câu ${w.k}.</b> ${esc(w.q)}</div>
        <div class="on-b-pick">✕ ${w.pick.length ? w.pick.map(esc).join(" · ") : "<i>không chọn</i>"}</div>
        <div class="on-b-right">✓ ${w.right.map(esc).join(" · ")}</div></div>`).join("")}</div>`;
    return (groups.length ? groups.map(g => `<div class="on-b-g"><div class="on-b-gh"><span>${esc(g.title)}</span>
        <b class="${g.right < g.total ? "bad" : "ok"}">${g.right}/${g.total}</b></div>
        ${g.wrong.length ? `<div class="on-b-wr">Sai / bỏ trống (${g.wrong.length}): câu ${g.wrong.join(", ")}</div>` : `<div class="on-b-wr ok">Đúng hết ✓</div>`}</div>`).join("")
      : `<p class="muted">Không có chi tiết theo phần.</p>`) + waHtml;
  }
  // một đề trong phần chi tiết của một người; bấm để mở điểm từng phần và các câu sai
  function examRow(e) {
    const open = opened.has(e.key);
    return `<div class="on-b-ex ${e.p ? "pass" : "fail"}">
      <button type="button" class="on-b-exh" data-board="${esc(e.key)}" aria-expanded="${open}">
        <span class="on-b-exw">${esc(e.w)}<small>${e.c || 1} lần nộp${e.res ? ` · lần cuối ${esc(when(e.t))}` : " · vừa nộp"}</small></span>
        <span class="on-b-exs">${e.st}/${e.qn}<small>${px(e.p ? "ok" : "no")} ${e.p ? "Đạt" : "Chưa đạt"}</small></span>
      </button>${open ? `<div class="on-b-exd">${examDetail(e)}</div>` : ""}</div>`;
  }
  function boardRow(u, rank) {
    const open = opened.has(u.key), e = u.last, nw = u.now;
    const medal = e ? (rank < 3 ? px("m" + (rank + 1), `Hạng ${rank + 1}`, 3) : `${rank + 1}`) : nw ? px("pen", "Đang làm", 3) : "·";
    // thanh kiểu thanh máu: có bài nộp = tỉ lệ đúng lần nộp mới nhất (xanh đạt / đỏ chưa đạt), chưa có = tiến độ câu
    const pct = e ? (e.qn ? Math.round(e.st / e.qn * 100) : 0) : nw && nw.qn ? Math.round(nw.q / nw.qn * 100) : 0;
    const bar = e || nw ? `<span class="on-b-bar ${e ? (e.p ? "ok" : "bad") : "go"}" aria-hidden="true"><i style="width:${pct}%"></i></span>` : "";
    // trạng thái: ô vuông xanh = đang online, xám = đã thoát
    const state = `<i class="on-b-st ${u.on ? "on" : "off"}" aria-hidden="true"></i>${u.on ? "online" : "offline"}`;
    const lines = [];
    if (nw) lines.push(`${px("pen")} Đang làm ${esc(nw.w)}: câu ${nw.q}/${nw.qn}`);
    else if (u.view) lines.push(`Đang xem ${esc(u.view)}`);
    if (e) lines.push(`Lần cuối: ${esc(e.w)}${e.res ? ` · ${esc(when(e.t))}` : ""}`, `${u.ex.length} đề · ${u.tries} lần nộp`);
    if (!e && !nw && !u.view) lines.push("Đang chọn đề");
    const detail = !open ? "" : `<div class="on-b-detail">
      ${nw ? `<p class="on-b-now">Đang làm ${esc(nw.w)}, câu ${nw.q}/${nw.qn}. Nộp xong mới xem được câu sai.</p>` : ""}
      ${u.ex.length ? u.ex.map(examRow).join("") : `<p class="muted">Chưa nộp đề nào.</p>`}</div>`;
    return `<li class="${u.me ? "me" : ""} ${e ? (e.p ? "pass" : "fail") : ""} ${u.on ? "" : "off"}">
      <button type="button" class="on-b-row" data-board="${esc(u.key)}" aria-expanded="${open}" aria-label="${esc(u.n)}, ${u.on ? "đang online" : "offline"}">
        <span class="on-b-rank">${medal}</span>
        <span class="on-b-who">${dot(u)}<b>${esc(u.n)}</b>${u.me ? ' <span class="muted">(bạn)</span>' : ""}<small class="on-b-state">${state}</small>${lines.map(l => `<small>${l}</small>`).join("")}${bar}</span>
        <span class="on-b-stat">${e ? `${e.st}/${e.qn}<small>${px(e.p ? "ok" : "no")} ${e.p ? "Đạt" : "Chưa đạt"}</small>` : nw ? `${nw.q}/${nw.qn}<small>đang làm</small>` : "—"}</span>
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
    const list = rankList(), keys = new Set();
    for (const u of list) { keys.add(u.key); for (const e of u.ex) keys.add(e.key); }
    for (const k of [...opened]) if (!keys.has(k)) opened.delete(k);
    const live = list.filter(u => u.on).length, done = list.filter(u => u.last).length;
    el.innerHTML = `<div class="on-b-head"><b class="on-b-title">${px("cup")} Bảng theo dõi</b><span class="muted">${done} người đã thi · ${live} đang online</span></div>
      ${list.length ? `<ol class="on-b-list">${list.map((p, i) => boardRow(p, i)).join("")}</ol>
        <p class="muted on-b-note">Mỗi người một dòng, xếp theo điểm lần nộp mới nhất. Bấm vào tên để xem các đề đã thi (điểm lần cuối, số lần nộp); bấm vào một đề để xem điểm từng phần và các câu sai.</p>`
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
      · ${myName ? `bạn là <b>${esc(myName)}</b>` : v.nameHref ? `<a href="${esc(v.nameHref)}">đăng nhập</a> để mọi người thấy bạn` : "bạn chưa đăng nhập nên người khác không thấy bạn"}`;
  }
  function panelHead(v) {
    const R = ROOMS[v.room], list = alive(v.room), [cls, txt] = STATUS[status] || STATUS.off;
    const live = status === "on" || status === "local", me = myName && room === v.room ? 1 : 0;
    return `<div class="on-head"><b>👥 ${R.who}</b><span class="on-status ${cls}">${esc(txt)}${live ? ` · ${list.length + me} người` : ""}</span></div>
      ${!myName && R.need ? `<p class="muted on-need">${esc(R.need)} Đăng nhập bằng tên của bạn ở ô dưới.</p>` : ""}`;
  }
  function panelBody(v) {
    const R = ROOMS[v.room], list = alive(v.room), live = status === "on" || status === "local";
    const row = (p, me) => `<li class="${me ? "me" : ""}"><span class="on-name">${dot(p)}${esc(p.n)}${me ? ' <span class="muted">(bạn)</span>' : ""}</span>
      <span class="on-where">${esc(p.w || (p.r === "game" ? "Đang xem danh sách màn" : "Đang chọn đề"))}</span><span class="on-stat">${esc(statusText(p))}</span></li>`;
    const meRow = myName && room === v.room ? row({ id: myId, n: myName, r: room, ...mine }, true) : "";
    return `<ul class="on-list">${meRow}${list.map(p => row(p)).join("")}</ul>
      ${!list.length && live ? `<p class="muted on-empty">Chưa có ai khác. Mở trang này ở máy khác (hoặc tab khác) để thử.</p>` : ""}
      <p class="muted on-note">Khi đã đăng nhập, người khác thấy ${R.tell}. Không gửi gì khác.</p>`;
  }
  function paintPanel(v) {
    if (v.compact) { v.el.innerHTML = compactHtml(v); return; }
    const top = v.el.querySelector(":scope > .on-top"), body = v.el.querySelector(":scope > .on-body");
    if (top) top.innerHTML = panelHead(v);
    if (body) body.innerHTML = panelBody(v);
  }
  // opts: { room, compact, nameHref (link "đăng nhập" của dòng ngắn) } hoặc { room, grid: true, w: nhãn đề } cho dãy ô số câu
  // Ô đầy đủ gồm ba phần: .on-top (vẽ lại), .on-acc (form đăng nhập của tai-khoan.js, không bị vẽ lại), .on-body (vẽ lại).
  function mount(el, opts = {}) {
    if (!el || !ROOMS[opts.room]) return;
    if (opts.grid) { const g = { el, room: opts.room, grid: true, w: clean(opts.w, LABEL_MAX) }; views.add(g); return paintGrid(g); }
    const v = { el, room: opts.room, compact: !!opts.compact, nameHref: opts.nameHref };
    el.dataset.room = opts.room;
    views.add(v);
    if (!v.compact) {
      el.innerHTML = `<div class="on-top"></div><div class="on-acc"></div><div class="on-body"></div>`;
      if (window.HTB_ACCOUNT) HTB_ACCOUNT.mount(el.querySelector(".on-acc"));
    }
    paintPanel(v);
  }

  // Bắt buộc đăng nhập (nút bắt đầu thi): hiện lời nhắc ở form đăng nhập, cuộn tới và đặt con trỏ vào đó
  function askName(msg) { if (window.HTB_ACCOUNT) HTB_ACCOUNT.ask(msg); }

  window.HTB_ONLINE = { enter, leave, mount, setUser, askName, hasName: () => !!myName, _peers: alive, mode: DB ? "firebase" : "local" };
})();
