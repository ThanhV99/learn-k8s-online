/* learn-k8s-online — tài khoản (tên + mật khẩu) để mang kết quả thi thử sang máy khác.

   Một ô duy nhất: nhập tên + mật khẩu rồi bấm "Vào".
     • tên đã có tài khoản, đúng mật khẩu → lấy kết quả các lần thi về máy này;
     • tên đã có, sai mật khẩu           → báo sai mật khẩu;
     • tên chưa có                       → hỏi "Tạo tài khoản mới?", đồng ý mới tạo.
   Tên phân biệt chữ hoa / thường, có dấu / không dấu ("Thanh", "thanh", "Thành" là ba tài khoản khác nhau);
   chỉ gộp khoảng trắng thừa và chuẩn hoá Unicode (NFC) để cùng một chữ gõ bằng bộ gõ khác nhau vẫn khớp.

   Không dùng Firebase Authentication, chỉ Realtime Database (cùng databaseURL với online.js):
     /names/<băm tên>  = true   tên đã có người dùng (ghi một lần), để phân biệt "sai mật khẩu" với "tên mới";
     /users/<khoá>     = { n: tên, best: { <mã đề>: {best, total} }, last: { <mã đề>: "<JSON bài nộp gần nhất>" }, t }
   khoá = PBKDF2-SHA256(mật khẩu, muối = tên, 100 000 vòng), 32 ký tự hex: biết đúng tên + mật khẩu mới ra được địa chỉ.
   Luật Firebase cho đọc / ghi từng mục nhưng không cho liệt kê /names, /users (xem README), nên không ai dò được danh
   sách. Giới hạn: máy chủ không chặn đoán mật khẩu liên tục (mật khẩu ngắn dễ bị dò), không đổi được mật khẩu.
   Mật khẩu không gửi đi đâu, không lưu; trên máy chỉ giữ { n, k } ở localStorage["htb-acc"] (k đủ để vào tài khoản,
   nên "Đăng xuất" xoá nó). last lưu dạng chuỗi JSON vì Firebase làm rơi mảng rỗng và đổi mảng thành object.

   app.js gọi: init({ local, apply, clear }), mount(el), sync(), save(key, best, last).
     local()  → { best, last } đang có trên máy;
     apply(m) ← { best, last } sau khi gộp với máy chủ (điểm: lấy tỉ lệ cao hơn; bài gần nhất: lấy bài nộp sau);
     clear()  ← khi đăng xuất: xoá kết quả khỏi máy này (đã nằm trong tài khoản), để người sau dùng máy không thấy. */
(() => {
  "use strict";
  const CFG = window.HTB_ONLINE_CONFIG || {};
  const DB = String(CFG.databaseURL || "").trim().replace(/\/+$/, "");
  const ON = !!(DB && window.crypto && crypto.subtle);
  const SESS = "htb-acc", NAME_MAX = 24, PW_MIN = 6, ROUNDS = 100000, SYNC_GAP = 30000;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const clean = s => String(s || "").normalize("NFC").replace(/[\u0000-\u001f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, NAME_MAX);
  const hex = buf => Array.from(new Uint8Array(buf).slice(0, 16), b => b.toString(16).padStart(2, "0")).join("");
  const enc = s => new TextEncoder().encode(s);
  // băm tên (đánh dấu tên đã dùng) và khoá tài khoản (tên + mật khẩu, PBKDF2 cho chậm việc đoán)
  const nameHash = async n => hex(await crypto.subtle.digest("SHA-256", enc(`learn-k8s-online|ten|${n}`)));
  async function userKey(n, pw) {
    const base = await crypto.subtle.importKey("raw", enc(pw), "PBKDF2", false, ["deriveBits"]);
    return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc(`learn-k8s-online|tk|${n}`), iterations: ROUNDS }, base, 128));
  }

  const load = () => { try { const s = JSON.parse(localStorage.getItem(SESS) || "null"); return s && /^[0-9a-f]{32}$/.test(s.k) && s.n ? s : null; } catch (e) { return null; } };
  const keep = s => { try { s ? localStorage.setItem(SESS, JSON.stringify(s)) : localStorage.removeItem(SESS); } catch (e) { /* riêng tư */ } };
  let sess = ON ? load() : null;
  let hooks = null;
  const views = new Set();
  let open = false, busy = false, err = "", note = "", draft = "";
  let ask = null;                          // { n, k, h }: tên chưa có, đang chờ người dùng xác nhận tạo mới
  let synced = 0, syncing = null, syncErr = "";

  const MSG = {
    WRONG: "Sai mật khẩu.",
    TAKEN: "Tên này vừa có người tạo. Chọn tên khác nhé.",
    NETWORK: "Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.",
    DENIED: "Máy chủ từ chối: luật Firebase chưa có nhánh /users, /names (xem README).",
  };
  const why = e => MSG[e && e.message] || `Lỗi: ${(e && e.message) || "không rõ"}`;
  // đọc / ghi một đường dẫn của database (REST, không SDK)
  async function db(path, method, body) {
    let r;
    try {
      r = await fetch(`${DB}/${path}.json`, { method, headers: { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body) });
    } catch (e) { throw new Error("NETWORK"); }
    if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? "DENIED" : String(r.status));
    return r.json();
  }
  const mine = (method, body) => db(`users/${sess.k}`, method, body);

  // ---------- gộp dữ liệu máy này với máy chủ ----------
  const ratio = b => (b && b.total ? b.best / b.total : -1);
  const okBest = b => b && typeof b === "object" && Number.isInteger(b.best) && Number.isInteger(b.total) && b.total > 0 && b.best >= 0 && b.best <= b.total;
  const okRun = r => r && typeof r === "object" && Array.isArray(r.qs) && Array.isArray(r.ans) && isFinite(r.at);
  const parse = s => { try { const r = typeof s === "string" ? JSON.parse(s) : null; return okRun(r) ? r : null; } catch (e) { return null; } };
  function merge(local, remote) {
    const best = {}, last = {};
    const rb = (remote && remote.best) || {}, rl = (remote && remote.last) || {};
    for (const k of new Set([...Object.keys(local.best || {}), ...Object.keys(rb)])) {
      const a = okBest(local.best[k]) ? local.best[k] : null, b = okBest(rb[k]) ? rb[k] : null;
      const w = !a ? b : !b ? a : ratio(b) > ratio(a) || (ratio(b) === ratio(a) && b.best > a.best) ? b : a;
      if (w) best[k] = { best: w.best, total: w.total };
    }
    for (const k of new Set([...Object.keys(local.last || {}), ...Object.keys(rl)])) {
      const a = okRun(local.last[k]) ? local.last[k] : null, b = parse(rl[k]);
      const w = !a ? b : !b ? a : b.at > a.at ? b : a;
      if (w) last[k] = w;
    }
    return { best, last };
  }
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  const wire = m => ({ best: m.best, last: Object.fromEntries(Object.entries(m.last).map(([k, v]) => [k, JSON.stringify(v)])) });

  // lấy dữ liệu trên máy chủ, gộp với máy này, ghi lại phần còn thiếu ở cả hai bên
  function sync(force) {
    if (!sess || !hooks) return Promise.resolve();
    if (syncing) return syncing;
    if (!force && Date.now() - synced < SYNC_GAP) return Promise.resolve();
    syncing = (async () => {
      render();
      try {
        const remote = (await mine("GET")) || {};
        const local = hooks.local(), m = merge(local, remote), w = wire(m);
        if (!same(w.best, remote.best || {}) || !same(w.last, remote.last || {}) || remote.n !== sess.n)
          await mine("PATCH", { n: sess.n, ...w, t: { ".sv": "timestamp" } });
        if (!same(m.best, local.best) || !same(m.last, local.last)) hooks.apply(m);
        synced = Date.now(); syncErr = "";
      } catch (e) { syncErr = why(e); }
      syncing = null;
      render();
    })();
    return syncing;
  }
  // vừa nộp bài: ghi điểm cao nhất và bài nộp của đề đó (lỗi mạng thì lần đồng bộ sau gộp lại)
  function save(key, best, last) {
    if (!sess || !/^[A-Za-z0-9_-]{1,60}$/.test(key)) return;
    const body = { t: { ".sv": "timestamp" } };
    if (okBest(best)) body[`best/${key}`] = best;
    if (okRun(last)) body[`last/${key}`] = JSON.stringify(last);
    mine("PATCH", body).then(() => { synced = Date.now(); syncErr = ""; render(); }, e => { syncErr = why(e); synced = 0; render(); });
  }

  // ---------- vào: đăng nhập, hoặc hỏi rồi tạo tài khoản mới ----------
  async function enter(name, pw) {
    const n = clean(name);
    draft = n; ask = null; note = "";
    if (!n) { err = "Nhập tên."; return render(); }
    if (String(pw).length < PW_MIN) { err = `Mật khẩu cần ít nhất ${PW_MIN} ký tự.`; return render(); }
    busy = true; err = ""; render();
    try {
      const [k, h] = await Promise.all([userKey(n, pw), nameHash(n)]);
      const acc = await db(`users/${k}`, "GET");
      if (acc && acc.n === n) await begin(n, k);
      else if (await db(`names/${h}`, "GET")) throw new Error("WRONG");
      else ask = { n, k, h };   // chờ xác nhận
    } catch (e) { err = why(e); }
    busy = false;
    render();
    const b = [...views].map(el => el.querySelector(ask ? "[data-acc=create]" : "input[name=p]")).find(Boolean);
    if (b && (ask || err)) b.focus();
  }
  async function create() {
    if (!ask) return;
    const { n, k, h } = ask;
    ask = null; busy = true; err = ""; render();
    try {
      // giữ tên trước (luật chỉ cho ghi /names/<h> khi chưa có), rồi mới tạo dữ liệu tài khoản
      try { await db(`names/${h}`, "PUT", true); }
      catch (e) { throw new Error(e.message === "DENIED" && await db(`names/${h}`, "GET").catch(() => null) ? "TAKEN" : e.message); }
      await db(`users/${k}`, "PUT", { n, t: { ".sv": "timestamp" } });
      await begin(n, k);
      note = `Đã tạo tài khoản “${n}”. Kết quả đang có trên máy này đã được lưu vào tài khoản.`;
    } catch (e) { err = why(e); open = true; }
    busy = false;
    render();
  }
  async function begin(n, k) {
    sess = { n, k };
    keep(sess);
    open = false; draft = ""; synced = 0;
    if (window.HTB_ONLINE && HTB_ONLINE.useName) HTB_ONLINE.useName(n);
    await sync(true);
  }
  // đăng xuất: đồng bộ lần cuối rồi xoá kết quả khỏi máy này; không đồng bộ được thì giữ lại để khỏi mất bài
  async function out() {
    busy = true; render();
    await sync(true);
    const kept = !!syncErr;
    sess = null; keep(null);
    busy = false; synced = 0; syncErr = ""; err = ""; ask = null;
    note = kept ? "Đã đăng xuất. Chưa đồng bộ được nên kết quả vẫn để trên máy này, đăng nhập lại khi có mạng để lưu." : "";
    if (!kept && hooks) hooks.clear();
    render();
  }
  addEventListener("storage", e => { if (e.key === SESS) { sess = ON ? load() : null; render(); } });

  // ---------- giao diện ----------
  const hhmm = t => { const d = new Date(t), z = v => String(v).padStart(2, "0"); return `${z(d.getHours())}:${z(d.getMinutes())}`; };
  function html() {
    if (!ON) return "";
    const noteHtml = note ? `<p class="muted acc-note">${esc(note)}</p>` : "";
    if (sess) {
      const st = busy ? "đang đăng xuất…" : syncing ? "đang đồng bộ…" : syncErr ? `⚠️ ${syncErr}` : synced ? `đã đồng bộ lúc ${hhmm(synced)}` : "";
      return `<p class="on-me acc-me">🔐 Tài khoản <b>${esc(sess.n)}</b><span class="muted">${esc(st)}</span>
          <button type="button" class="chip-btn" data-acc="sync"${syncing || busy ? " disabled" : ""}>↻ Đồng bộ</button>
          <button type="button" class="chip-btn" data-acc="out"${busy ? " disabled" : ""} title="Kết quả đã nằm trong tài khoản nên được xoá khỏi máy này">Đăng xuất</button></p>${noteHtml}`;
    }
    if (ask) return `<div class="acc-ask" role="alertdialog" aria-label="Xác nhận tạo tài khoản">
        <p>Chưa có tài khoản tên <b>${esc(ask.n)}</b>. Tạo tài khoản mới với tên và mật khẩu vừa nhập?</p>
        <p class="muted acc-note">Tên phân biệt chữ hoa / thường và có dấu / không dấu: nếu bạn đã tạo tài khoản với cách viết khác, bấm “Không” rồi gõ lại.</p>
        <div class="acc-ask-btns"><button type="button" class="btn go" data-acc="create">Tạo tài khoản</button>
        <button type="button" class="btn" data-acc="no">Không, nhập lại</button></div></div>`;
    if (!open) return `<p class="on-me acc-me">🔐 <span>Đăng nhập thì kết quả các lần thi được lưu lại, sang máy khác đăng nhập là xem tiếp.</span>
        <button type="button" class="chip-btn" data-acc="open">Đăng nhập</button></p>${noteHtml}`;
    return `<form class="on-form acc-form" data-acc="form">
        <label>Tên <input name="n" maxlength="${NAME_MAX}" autocomplete="username" placeholder="ví dụ: Thanh" required value="${esc(draft)}"${busy ? " disabled" : ""}></label>
        <label>Mật khẩu <input name="p" type="password" minlength="${PW_MIN}" autocomplete="current-password" required${busy ? " disabled" : ""}${err ? ' aria-invalid="true"' : ""}></label>
        <button class="btn go"${busy ? " disabled" : ""}>Vào</button>
        <button type="button" class="chip-btn" data-acc="close">Đóng</button></form>
      ${err ? `<p class="on-err" role="alert">⚠️ ${esc(err)}</p>` : `<p class="muted acc-note">${busy ? "Đang kiểm tra…" : `Tên chưa có thì sẽ được hỏi để tạo tài khoản mới. Tên phân biệt chữ hoa / thường, có dấu / không dấu. Mật khẩu ít nhất ${PW_MIN} ký tự, không đổi và không lấy lại được: đặt mật khẩu khó đoán và nhớ kỹ.`}</p>`}`;
  }
  function render() {
    for (const el of views) {
      if (!el.isConnected) { views.delete(el); continue; }
      el.hidden = !ON;
      // đang gõ trong ô mà không có gì mới cần báo thì không vẽ lại (mất chữ / con trỏ)
      const typing = el.contains(document.activeElement) && document.activeElement.tagName === "INPUT" && !busy && !err && !ask;
      if (!typing) el.innerHTML = html();
    }
  }
  function mount(el) {
    if (!el) return;
    views.add(el);
    el.hidden = !ON;
    el.innerHTML = html();
    el.addEventListener("submit", e => {
      if (!e.target.matches("[data-acc=form]")) return;
      e.preventDefault();
      const f = e.target.elements;
      enter(f.n.value, f.p.value);
    });
    el.addEventListener("click", e => {
      const b = e.target.closest("[data-acc]");
      if (!b || b.tagName === "FORM") return;
      const a = b.dataset.acc;
      if (a === "open") { open = true; err = ""; note = ""; render(); const i = el.querySelector("input[name=n]"); if (i) i.focus(); }
      else if (a === "close") { open = false; err = ""; render(); }
      else if (a === "create") create();
      else if (a === "no") { ask = null; open = true; render(); const i = el.querySelector("input[name=n]"); if (i) { i.focus(); i.select(); } }
      else if (a === "sync") sync(true);
      else if (a === "out") out();
    });
    sync();
  }
  function init(h) { hooks = h; }

  window.HTB_ACCOUNT = { init, mount, sync, save, on: () => ON, user: () => (sess ? sess.n : "") };
})();
