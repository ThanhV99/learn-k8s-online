/* learn-k8s-online — bộ chạy bài học: danh sách bài, vẽ sơ đồ SVG, chạy gói tin theo từng bước, lưu tiến độ.
   Hai chế độ dùng chung sơ đồ: Học (#/<bài>/<bước>) và Kiểm tra (#/kiem-tra/<bài>).
   Thi thử (#/thi-thu/<chủ đề>): đề tính giờ trộn câu của mọi bài trong một chủ đề, vẽ vào #browse (không dùng sơ đồ).
   Danh mục bài (catalog.js) có sẵn khi mở trang; nội dung từng bài (lessons/<id>.js) chỉ tải khi mở bài đó. */
(() => {
  const $ = s => document.querySelector(s);
  const SVG = "http://www.w3.org/2000/svg";
  const NODE_W = 172, NODE_H = 62;
  // gói tin chạy trên sơ đồ là nội dung bài học (không phải trang trí) nên luôn chuyển động,
  // kể cả khi Windows tắt hiệu ứng (trình duyệt báo prefers-reduced-motion). Hiệu ứng trang trí trong CSS vẫn tắt theo.
  const reduceMotion = false;
  const reduceDecor = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const lessons = window.LESSONS, modules = window.MODULES, topics = window.TOPICS;
  const QUIZ_ROUTE = "kiem-tra", TOPIC_ROUTE = "chu-de", EXAM_ROUTE = "thi-thu", GAME_ROUTE = "thuc-hanh";
  // Tab Thực hành đang phát triển: tạm khoá (ẩn nút tab, mở #/thuc-hanh thì về trang chủ).
  // Mở lại trên máy mình để làm tiếp: localStorage.setItem("htb-dev", "1") trong console. Bỏ khoá hẳn: GAME_LOCKED = false.
  const GAME_LOCKED = true;
  const gameOpen = () => { try { return !GAME_LOCKED || localStorage.getItem("htb-dev") === "1"; } catch { return !GAME_LOCKED; } };

  // ---------- chủ đề ⊃ nhóm bài ⊃ bài ----------
  const moduleOf = l => modules.find(m => m.id === l.module);
  const topicOf = l => moduleOf(l).topic;
  const topicById = id => topics.find(t => t.id === id);
  const topicModules = t => modules.filter(m => m.topic === t);
  const topicLessons = t => lessons.filter(l => topicOf(l) === t);
  // bài liền sau / liền trước trong cùng chủ đề (Tiếp/Lùi không nhảy sang chủ đề khác)
  const siblingLesson = (l, d) => { const ls = topicLessons(topicOf(l)); return ls[ls.indexOf(l) + d]; };

  // ---------- tải nội dung bài khi cần ----------
  // Nạp lessons/<id>.js bằng thẻ <script> (chạy được cả khi mở thẳng file index.html, không cần server).
  // File gọi htbLesson() để cất dữ liệu vào LESSON_DATA; tải xong thì gộp vào object bài trong LESSONS.
  const loading = {};
  function loadLesson(l) {
    if (l.steps) return Promise.resolve(l);
    return loading[l.id] ||= new Promise((resolve, reject) => {
      const tag = document.createElement("script");
      const fail = () => { delete loading[l.id]; tag.remove(); reject(new Error(`Không tải được lessons/${l.id}.js`)); };
      tag.src = `lessons/${l.id}.js`;
      tag.onerror = fail;
      tag.onload = () => {
        const d = window.LESSON_DATA[l.id];
        if (!d) return fail();
        Object.assign(l, d);
        resolve(l);
      };
      document.head.appendChild(tag);
    });
  }
  let navToken = 0;
  // tải bài rồi trả về object bài; null nếu lỗi hoặc người dùng đã bấm sang bài khác trong lúc chờ
  async function ready(id) {
    const l = lessons.find(x => x.id === id) || lessons[0];
    const t = ++navToken;
    if (!lesson) { topic = topicOf(l); renderNav(); }  // mở thẳng link bài: thanh bên hiện ngay chủ đề của bài, không đợi tải
    if (!l.steps) document.body.classList.add("loading");
    try {
      await loadLesson(l);
    } catch {
      if (t === navToken) loadFailed(l);
      return null;
    } finally {
      if (t === navToken) document.body.classList.remove("loading");
    }
    if (t !== navToken) return null;
    const nl = siblingLesson(l, 1);  // tải trước bài kế tiếp để bấm “Tiếp” ở bước cuối là mở ngay
    if (nl) setTimeout(() => loadLesson(nl).catch(() => {}), 1000);
    return l;
  }
  function loadFailed(l) {
    $("#lesson-title").textContent = l.title;
    $("#lesson-summary").textContent = "⚠️ Không tải được nội dung bài này. Kiểm tra kết nối mạng rồi bấm lại vào bài trong danh sách.";
  }

  // ---------- lưu trữ trên trình duyệt (có thể bị chặn → bỏ qua) ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* chế độ ẩn danh */ } },
  };
  const done = new Set(store.get("htb-done", []));
  const markDone = id => { if (!done.has(id)) { done.add(id); store.set("htb-done", [...done]); renderNav(); } };
  const scores = store.get("htb-quiz", {});  // điểm kiểm tra cao nhất: {mã bài: {best, total}}
  const PASS = .8;                            // đúng từ 80% trở lên là đạt
  const passed = id => scores[id] && scores[id].best / scores[id].total >= PASS;

  // ---------- giao diện sáng / tối ----------
  const savedTheme = store.get("htb-theme", null);
  if (savedTheme) document.documentElement.dataset.theme = savedTheme;
  $("#theme-btn").onclick = () => {
    const cur = document.documentElement.dataset.theme
      || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    const next = cur === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    store.set("htb-theme", next);
  };

  // ---------- trạng thái ----------
  // lesson = bài đang mở (null khi đang ở trang chọn chủ đề / trang chủ đề); topic = chủ đề đang xem (null = trang chọn chủ đề)
  let lesson = null, topic = null, step = 0, runToken = 0, mode = "learn", quiz = null;
  // navTopics: ở tab Kiểm tra, bấm “← Tất cả chủ đề” thì thanh bên hiện danh sách chủ đề (không rời bài đang làm)
  // examNavKey: đề đang mở ở tab Thi thử (để tô sáng trên thanh bên)
  // gameNavKey: màn đang mở ở tab Thực hành
  let navTopics = false, examNavKey = null, gameNavKey = null;
  const el = (tag, attrs = {}, parent) => {
    const n = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (parent) parent.appendChild(n);
    return n;
  };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fold = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
  const shuffle = arr => {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };

  // ---------- danh sách bài (thanh bên + trang chủ đề) ----------
  const isOk = l => mode === "quiz" ? passed(l.id) : done.has(l.id);  // dấu ✓: Học = đã học xong, Kiểm tra = đã đạt
  // một dòng bài; tag "button" cho thanh bên (bấm mở theo chế độ đang dùng), "a" cho trang chủ đề (link tới bài)
  function lessonRow(l, tag) {
    const ok = isOk(l), sc = scores[l.id], no = topicLessons(topicOf(l)).indexOf(l) + 1;
    const attr = tag === "a" ? `href="#/${l.id}/1"` : `data-id="${l.id}"`;
    return `<${tag} class="lesson-link ${l === lesson ? "on" : ""} ${ok ? "done" : ""}" ${attr}>
      <span class="no">${ok ? "✓" : no}</span>
      <span><span class="t">${esc(l.title)}</span><span class="s">${esc(l.summary)}</span></span>
      ${mode === "quiz" && sc ? `<span class="score" title="Điểm cao nhất">${sc.best}/${sc.total}</span>` : ""}</${tag}>`;
  }
  // các nhóm bài (kèm số đã xong) cho danh sách ms; chỉ giữ bài khớp từ khoá q
  function moduleBlocks(ms, q, tag, numbered) {
    return ms.map((m, i) => {
      const items = lessons.filter(l => l.module === m.id);
      const rows = items.filter(l => !q || fold(l.title + " " + l.summary).includes(q)).map(l => lessonRow(l, tag)).join("");
      if (!rows) return "";
      const head = numbered ? `${String(i + 1).padStart(2, "0")}. ${esc(m.title)}` : `${topicById(m.topic).icon} ${esc(m.title)}`;
      return `<div class="module"><div class="module-title"><span>${head}</span><span>${items.filter(isOk).length}/${items.length}</span></div>${rows}</div>`;
    }).join("");
  }
  const topicCount = t => { const ls = topicLessons(t.id); return [ls.filter(isOk).length, ls.length]; };
  // bài kiểm tra nên làm tiếp trong chủ đề: bài đầu tiên chưa đạt (đạt hết thì bài đầu)
  const nextQuiz = t => { const ls = topicLessons(t); return ls.find(l => !passed(l.id)) || ls[0]; };
  // Thanh bên đi theo tab đang mở: Học → trang chủ đề / bài học; Kiểm tra → bài kiểm tra; Thi thử → danh sách đề.
  function renderNav() {
    const q = fold($("#search").value.trim()), quizMode = mode === "quiz", examMode = mode === "exam", gameMode = mode === "game";
    let html;
    if (q) {  // đang tìm: tìm trong mọi chủ đề
      html = moduleBlocks(modules, q, "button", false)
        || `<p class="empty-search">Không có bài nào khớp “${esc($("#search").value)}”.</p>`;
    } else if (examMode) {  // tab Thi thử: các đề
      html = examNavHtml();
    } else if (gameMode) {  // tab Thực hành: các màn chơi (game.js tải xong mới có)
      html = window.HTB_GAME ? HTB_GAME.navHtml(gameNavKey) : "";
    } else if (!topic || (quizMode && navTopics)) {  // danh sách chủ đề
      html = `<div class="module"><div class="module-title"><span>Chủ đề</span></div>` + topics.map(t => {
        const [ok, total] = topicCount(t);
        const href = quizMode ? `#/${QUIZ_ROUTE}/${nextQuiz(t.id).id}` : `#/${TOPIC_ROUTE}/${t.id}`;
        return `<a class="lesson-link topic-link ${quizMode && t.id === topic ? "on" : ""}" href="${href}"><span class="no">${t.icon}</span>
          <span><span class="t">${esc(t.title)}</span><span class="s">${total} bài · ${ok} ${quizMode ? "đã đạt" : "đã học"}</span></span></a>`;
      }).join("") + `</div>`;
    } else {  // trong một chủ đề: nút quay ra + các nhóm bài của chủ đề đó
      const t = topicById(topic), [ok, total] = topicCount(t), head = `<span>${t.icon} ${esc(t.title)}</span><span>${ok}/${total}</span>`;
      html = (quizMode
        ? `<button class="topic-back" data-topics>← Tất cả chủ đề</button><div class="topic-head">${head}</div>`
        : `<a class="topic-back" href="#/">← Tất cả chủ đề</a><a class="topic-head" href="#/${TOPIC_ROUTE}/${t.id}">${head}</a>`)
        + moduleBlocks(topicModules(topic), "", "button", true);
    }
    $("#lesson-nav").innerHTML = html;
    const pill = $("#progress-pill");
    if (gameMode) {
      const [s, m] = window.HTB_GAME ? HTB_GAME.progress() : [0, 0];
      pill.textContent = `${s}/${m} ★`;
      pill.title = "Số sao đã đạt ở tab Thực hành";
    } else if (examMode) {
      const keys = examKeys();
      pill.textContent = `${keys.filter(([k, p]) => scoreOk(k, p)).length}/${keys.length} đề đạt`;
      pill.title = "Số đề thi thử đã đạt";
    } else {
      pill.textContent = quizMode ? `${lessons.filter(l => passed(l.id)).length}/${lessons.length} đạt` : `${done.size}/${lessons.length} bài`;
      pill.title = quizMode ? "Số bài kiểm tra đạt từ 80% trở lên" : "Số bài đã học xong";
    }
    $(".side-note").textContent = gameMode ? "Số sao tốt nhất của từng màn lưu trên trình duyệt này." : examMode ? "Điểm cao nhất của từng đề lưu trên trình duyệt này."
      : quizMode ? "Đúng từ 80% là đạt. Điểm cao nhất lưu trên trình duyệt này."
      : "Tiến độ lưu ngay trên trình duyệt này.";
  }
  $("#lesson-nav").onclick = e => {
    if (e.target.closest("[data-topics]")) { navTopics = true; return renderNav(); }  // Kiểm tra: đổi danh sách, không rời bài
    // Kiểm tra: bấm lại chủ đề đang làm thì chỉ quay về danh sách bài của nó (địa chỉ không đổi nên không có hashchange)
    if (navTopics && e.target.closest(".topic-link.on")) { e.preventDefault(); navTopics = false; return renderNav(); }
    const b = e.target.closest("button.lesson-link, a");
    if (!b) return;
    document.body.classList.remove("nav-open");
    if (b.tagName === "A") return;  // link chủ đề: để hashchange xử lý
    $("#search").value = "";
    if (mode === "quiz") startQuiz(b.dataset.id); else go(b.dataset.id, 0);
  };
  $("#search").oninput = renderNav;
  $("#menu-btn").onclick = () => document.body.classList.toggle("nav-open");
  $("#scrim").onclick = () => document.body.classList.remove("nav-open");

  // ---------- vẽ sơ đồ của một bài ----------
  const pairKey = (a, b) => [a, b].sort().join("~");
  function flowsOf(s) {  // trả về các lượt, mỗi lượt là mảng gói tin
    return (s.flows || []).map(g => Array.isArray(g[0]) ? g : [g]);
  }
  function buildStage() {
    const svg = $("#stage");
    svg.innerHTML = "";
    const defs = el("defs", {}, svg);
    const pat = el("pattern", { id: "grid", width: 28, height: 28, patternUnits: "userSpaceOnUse" }, defs);
    el("path", { d: "M28 0H0V28", fill: "none", stroke: "var(--grid)", "stroke-width": 1 }, pat);
    el("rect", { width: 800, height: 460, fill: "url(#grid)" }, svg);

    const edges = el("g", { id: "edges" }, svg);
    const seen = new Set();
    for (const s of lesson.steps) for (const g of flowsOf(s)) for (const [a, b] of g) {
      const k = pairKey(a, b);
      if (seen.has(k)) continue;
      seen.add(k);
      const A = lesson.nodes[a], B = lesson.nodes[b];
      el("line", { class: "edge", "data-k": k, x1: A.x, y1: A.y, x2: B.x, y2: B.y }, edges);
    }

    const nodes = el("g", { id: "nodes" }, svg);
    for (const [id, n] of Object.entries(lesson.nodes)) {
      const g = el("g", { class: "node", "data-id": id, transform: `translate(${n.x - NODE_W / 2} ${n.y - NODE_H / 2})` }, nodes);
      el("rect", { class: "shadow", x: 3, y: 4, width: NODE_W, height: NODE_H, rx: 12 }, g);
      el("rect", { class: "box", width: NODE_W, height: NODE_H, rx: 12 }, g);
      el("text", { class: "icon", x: 14, y: 40 }, g).textContent = n.icon;
      el("text", { class: "label", x: 50, y: 28 }, g).textContent = n.label;
      el("text", { class: "sub", x: 50, y: 45 }, g).textContent = n.sub || "";
      const bg = el("g", { class: "badge-wrap", transform: `translate(${NODE_W - 8} -8)`, visibility: "hidden" }, g);
      el("rect", { class: "badge-bg", x: -18, y: -11, width: 36, height: 22, rx: 11 }, bg);
      el("text", { class: "badge", "text-anchor": "middle", y: 4 }, bg);
    }
    el("g", { id: "packets" }, svg);
  }

  // ---------- gói tin chạy trên đường nối ----------
  function edgePoint(A, B, fromA) {  // điểm trên mép hộp của A (fromA) hoặc của B, theo hướng A → B
    const dx = B.x - A.x, dy = B.y - A.y;
    const t = Math.min((NODE_W / 2 + 4) / Math.abs(dx || 1e-9), (NODE_H / 2 + 6) / Math.abs(dy || 1e-9));
    return fromA ? { x: A.x + dx * t, y: A.y + dy * t } : { x: B.x - dx * t, y: B.y - dy * t };
  }
  const ease = t => t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
  // keep = lượt cuối của bước: gói tin nằm lại ở đích tới khi sang bước khác (nhìn được kết quả của bước)
  // giảm chuyển động (Windows tắt hiệu ứng): không trượt mà hiện thẳng ở đích, giữ một lúc rồi tới lượt sau
  function movePacket([a, b, type, label], token, keep) {
    const A = lesson.nodes[a], B = lesson.nodes[b];
    const p0 = edgePoint(A, B, true), p1 = edgePoint(A, B, false);
    const stopAt = type === "fail" ? .62 : 1;
    const g = el("g", { class: `packet ${type}` }, $("#packets"));
    el("circle", { r: 8 }, g);
    let lw = 0;
    if (label) {
      const bg = el("rect", { class: "plabel-bg", rx: 6, height: 20, y: -32 }, g);
      const tx = el("text", { class: "plabel", "text-anchor": "middle", y: -18 }, g);
      tx.textContent = type === "fail" ? "✕ " + label : label;
      lw = tx.getComputedTextLength() + 14;
      bg.setAttribute("width", lw); bg.setAttribute("x", -lw / 2);
    }
    const place = t => g.setAttribute("transform", `translate(${p0.x + (p1.x - p0.x) * t} ${p0.y + (p1.y - p0.y) * t})`);
    if (reduceMotion) {
      place(stopAt);
      return new Promise(resolve => setTimeout(() => {
        if (!keep || token !== runToken) g.remove();
        resolve();
      }, keep ? 0 : 800));
    }
    return new Promise(resolve => {
      const t0 = performance.now();
      const frame = now => {
        if (token !== runToken) { g.remove(); return resolve(); }
        const k = Math.min(1, (now - t0) / 900);
        place(ease(k) * stopAt);
        if (k < 1) return requestAnimationFrame(frame);
        if (!keep) {
          const fade = () => g.remove();
          if (g.animate) g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, delay: type === "fail" ? 500 : 250, fill: "forwards" }).finished.then(fade, fade);
          else setTimeout(fade, 600);
        }
        resolve();
      };
      requestAnimationFrame(frame);
    });
  }
  async function runFlows() {
    if (!lesson) return;
    const token = ++runToken;
    $("#packets").innerHTML = "";
    const groups = flowsOf(lesson.steps[step]);
    for (const [i, group] of groups.entries()) {
      if (token !== runToken) return;
      const last = i === groups.length - 1;
      await Promise.all(group.map(f => movePacket(f, token, last)));
      if (!last) await new Promise(r => setTimeout(r, reduceMotion ? 0 : 120));
    }
  }

  // ---------- hiển thị một bước ----------
  function statsUntil(i) {
    const out = {};
    for (let j = 0; j <= i; j++) Object.assign(out, lesson.steps[j].stats || {});
    return out;
  }
  function badgesOf(i) {
    const out = {};
    for (let j = 0; j <= i; j++) Object.assign(out, lesson.steps[j].badges || {});
    return out;
  }
  // tô trạng thái các hộp: focus / down / dim là Set, badges là {nút: chữ}
  function paintNodes(focus, down, dim, badges) {
    document.querySelectorAll("#stage .node").forEach(g => {
      const id = g.dataset.id;
      g.classList.toggle("on", focus.has(id) && !down.has(id));
      g.classList.toggle("down", down.has(id));
      g.classList.toggle("dim", dim.has(id));
      g.classList.remove("pick-right", "pick-wrong");
      const bw = g.querySelector(".badge-wrap"), v = badges[id];
      bw.setAttribute("visibility", v != null && v !== "" ? "visible" : "hidden");
      if (v != null) {
        const t = bw.querySelector(".badge"); t.textContent = v;
        const w = Math.max(26, t.getComputedTextLength() + 14);
        const r = bw.querySelector(".badge-bg"); r.setAttribute("width", w); r.setAttribute("x", -w / 2);
      }
    });
  }
  function paintEdges(active) {
    document.querySelectorAll("#stage .edge").forEach(l => {
      l.classList.toggle("on", active.has(l.dataset.k));
      l.classList.toggle("off", !active.has(l.dataset.k) && active.size > 0);
    });
  }
  function renderStats(items) {  // items: [[nhãn, giá trị, nhấp nháy?]]
    $("#stats").innerHTML = items.map(([label, v, flash]) =>
      `<div class="stat ${flash ? "flash" : ""}"><span class="k">${esc(label)}</span><span class="v">${esc(v)}</span></div>`).join("");
  }
  const cmdHtml = lines => lines.map(line =>
    line.startsWith("> ") ? `<span class="out">${esc(line.slice(2))}</span>`
    : line.startsWith("# ") ? `<span class="cmt">${esc(line)}</span>`
    : `<span class="ps">$</span> ${esc(line)}`).join("\n");

  function showStep(i) {
    step = Math.max(0, Math.min(lesson.steps.length - 1, i));
    const s = lesson.steps[step], total = lesson.steps.length;

    // nút & đường nối
    paintNodes(new Set(s.focus || []), new Set(s.down || []), new Set(s.dim || []), badgesOf(step));
    paintEdges(new Set(flowsOf(s).flat().map(([a, b]) => pairKey(a, b))));

    // ô số liệu
    const vals = statsUntil(step), now = s.stats || {};
    renderStats(lesson.stats.map(([k, label]) => [label, vals[k] ?? "—", k in now]));

    // chữ giải thích
    $("#step-title").textContent = s.title;
    $("#step-count").textContent = `Bước ${step + 1}/${total}`;
    $("#step-text").textContent = s.text;
    // cmd: các dòng lệnh terminal; dòng bắt đầu bằng "> " là kết quả in ra, "# " là chú thích
    const cmd = [].concat(s.cmd || []);
    $("#step-cmd").innerHTML = cmdHtml(cmd);
    $("#step-cmd").classList.toggle("hidden", !cmd.length);
    // bước không có gói tin chạy (vd bước mở đầu): nhắc cách đi tiếp để không tưởng trang đứng yên
    const hint = !s.note && !flowsOf(s).length && step < total - 1
      ? "👉 Bấm “Tiếp” bên dưới (hoặc phím →) để xem gói tin chạy trên sơ đồ." : "";
    $("#step-note").textContent = s.note ? "💡 " + s.note : hint;
    $("#step-note").classList.toggle("hidden", !s.note && !hint);
    $("#step-list").innerHTML = lesson.steps.map((x, j) =>
      `<li class="${j === step ? "on" : ""} ${j < step ? "seen" : ""}"><button data-step="${j}"><span class="n">${String(j + 1).padStart(2, "0")}</span>${esc(x.title)}</button></li>`).join("");

    // nút lùi / tiếp (chỉ đi trong chủ đề hiện tại)
    $("#back-btn").disabled = step === 0 && !siblingLesson(lesson, -1);
    $("#back-btn").textContent = "← Lùi";
    const nb = $("#next-btn");
    nb.disabled = false;
    nb.classList.toggle("finish", step === total - 1);
    nb.classList.toggle("nudge", !!hint);
    nb.textContent = step < total - 1 ? `Tiếp: ${lesson.steps[step + 1].title} →`
      : `✓ Xong bài · Làm bài kiểm tra →`;

    history.replaceState(null, "", `#/${lesson.id}/${step + 1}`);
    animateStep();
  }
  $("#step-list").onclick = e => { const b = e.target.closest("[data-step]"); if (b) showStep(+b.dataset.step); };
  $("#replay-btn").onclick = () => animateStep();

  // ---------- giọng đọc: một phần của “Tự chạy” (Web Speech API, giọng tiếng Việt có sẵn trên máy) ----------
  // Khi tự chạy, mỗi bước được giảng bằng giọng nói: tên bước + say (lời giảng viết riêng). Nút 🔊 cạnh “Tự chạy”
  // chỉ để tắt/bật tiếng; bấm Tiếp/Lùi tay khi không tự chạy thì không đọc. Máy không có giọng tiếng Việt: tự chạy không tiếng.
  const synth = window.speechSynthesis;
  let viVoice = null, voiceOn = store.get("htb-voice", true), speakToken = 0, utterances = [];
  function pickVoice() {
    const vs = synth ? synth.getVoices().filter(v => /^vi/i.test(v.lang)) : [];
    // ưu tiên giọng tự nhiên (Edge: “… Online (Natural)”), rồi giọng Google, rồi giọng bất kỳ
    viVoice = vs.find(v => /natural|online/i.test(v.name)) || vs.find(v => /google/i.test(v.name)) || vs[0] || null;
    updateVoiceBtn();
  }
  function updateVoiceBtn() {
    const b = $("#voice-btn"), on = voiceOn && !!viVoice;
    b.classList.toggle("off", !viVoice);  // không khoá nút: bấm vào sẽ hiện hướng dẫn cài giọng
    b.setAttribute("aria-pressed", on);
    b.textContent = on ? "🔊" : "🔇";
    b.title = !viVoice ? "Máy này chưa có giọng đọc tiếng Việt nên tự chạy không có tiếng (bấm để xem cách sửa)"
      : on ? `Giọng giảng khi tự chạy: bật (V để tắt) · ${viVoice.name}` : "Giọng giảng khi tự chạy: tắt (V để bật)";
    b.setAttribute("aria-label", b.title);
  }
  // bỏ ký hiệu đọc lên khó nghe: mũi tên thành “rồi”, bỏ ngoặc kép và emoji
  const speakable = t => String(t || "").replace(/\s*[→⇒]\s*/g, ", rồi ").replace(/[←“”"«»]/g, " ")
    .replace(/\p{Extended_Pictographic}|\uFE0F/gu, "").replace(/\s+/g, " ").trim();
  // có say (lời giảng đã tóm ý cả phần giải thích lẫn ghi chú): đọc tên bước + say; chưa có thì đọc text + note
  const stepSpeech = s => (s.say ? [s.title + ".", s.say] : [s.title + ".", s.text, s.note ? "Ghi nhớ: " + s.note : ""])
    .map(speakable).filter(Boolean).join(" ");
  function stopSpeech() { speakToken++; utterances = []; if (synth) synth.cancel(); }
  // đọc text; trả về promise xong khi đọc hết (hoặc bị huỷ / lỗi, hoặc quá thời gian dự phòng nếu trình duyệt không báo)
  function speak(text) {
    stopSpeech();
    const my = speakToken;
    // chia theo câu: Chrome hay tự ngắt khi một lần đọc quá dài
    const parts = text.split(/(?<=[.!?…])\s+/).filter(Boolean);
    return new Promise(resolve => {
      if (!parts.length) return resolve();
      let started = false, guard = 0, noStart = 0;
      const finish = () => { clearTimeout(guard); clearTimeout(noStart); resolve(); };
      guard = setTimeout(finish, 8000 + 600 * text.split(" ").length);
      utterances = parts.map((p, i) => {  // giữ tham chiếu để trình duyệt không thu hồi giữa chừng (mất sự kiện onend)
        const u = new SpeechSynthesisUtterance(p);
        u.voice = viVoice; u.lang = viVoice.lang; u.rate = 1;
        u.onstart = () => { started = true; };
        u.onerror = e => {  // bị huỷ do chuyển bước là bình thường; lỗi khác thì báo cho người dùng biết
          if (my === speakToken && e.error !== "interrupted" && e.error !== "canceled") voiceProblem(e.error);
          finish();
        };
        if (i === parts.length - 1) u.onend = finish;
        return u;
      });
      // Chrome: gọi speak() ngay sau cancel() đôi khi bị bỏ qua không báo lỗi, nên đợi một nhịp;
      // resume() phòng khi bộ đọc của trình duyệt bị kẹt ở trạng thái tạm dừng
      setTimeout(() => {
        if (my !== speakToken) return finish();
        synth.resume();
        utterances.forEach(u => synth.speak(u));
      }, 80);
      // không bắt đầu đọc sau 4 giây (không lỗi, không tiếng): báo để người dùng biết mà xử lý
      noStart = setTimeout(() => { if (!started && my === speakToken) voiceProblem("không bắt đầu đọc"); }, 4000);
    });
  }
  function voiceProblem(code) {
    console.warn("Giọng đọc không phát được:", code, viVoice && viVoice.name);
    const n = $("#step-note");
    n.textContent = code === "not-allowed"
      ? "🔈 Trình duyệt chặn phát âm thanh vì bạn chưa bấm vào trang lần nào. Bấm Dừng rồi bấm Tự chạy lại để nghe."
      : `🔈 Trình duyệt không phát được giọng “${viVoice ? viVoice.name : "?"}” (lỗi: ${code}). Kiểm tra loa, âm lượng và tab có bị tắt tiếng không. Giọng “Online” cần có mạng. Nếu vẫn không được, thử mở bằng Microsoft Edge hoặc tải lại trang.`;
    n.classList.remove("hidden");
  }
  // có giọng tiếng Việt không; không có thì hiện hướng dẫn trong ô ghi chú
  function ensureVoice() {
    if (!viVoice) pickVoice();  // trình duyệt có thể nạp danh sách giọng chậm: tìm lại một lần
    if (viVoice) return true;
    const n = $("#step-note");
    n.textContent = synth
      ? "🔇 Tự chạy đang không có tiếng vì trình duyệt chưa tìm thấy giọng đọc tiếng Việt trên máy này. Cách sửa: mở trang bằng Microsoft Edge (có sẵn giọng Hoài My, Nam Minh), hoặc vào Windows Settings → Time & Language → Speech → Add voices → Tiếng Việt, cài xong thì tắt hẳn trình duyệt rồi mở lại."
      : "🔇 Trình duyệt này không hỗ trợ đọc to (Web Speech API) nên tự chạy không có tiếng. Hãy thử Microsoft Edge.";
    n.classList.remove("hidden");
    return false;
  }
  function toggleVoice() {
    if (!ensureVoice()) return;
    voiceOn = !voiceOn;
    store.set("htb-voice", voiceOn);
    updateVoiceBtn();
    // đang tự chạy: bật tiếng thì giảng lại bước hiện tại; tắt tiếng thì dừng đọc, tự chạy chuyển sang chờ theo độ dài chữ
    if (playing) { if (voiceOn) animateStep(); else stopSpeech(); }
  }
  $("#voice-btn").onclick = () => { if (lesson) toggleVoice(); };
  if (synth) { pickVoice(); synth.addEventListener("voiceschanged", pickVoice); } else updateVoiceBtn();
  addEventListener("pagehide", stopSpeech);

  // ---------- tự chạy: hết gói tin của bước thì chờ đủ thời gian đọc rồi sang bước sau ----------
  let playing = false, autoTimer = 0, autoBar = null;
  // thời gian đọc (ms) sau khi gói tin chạy xong: theo số chữ của phần giải thích, lệnh terminal và ghi chú
  function readTime(s) {
    const words = t => (t || "").split(/\s+/).filter(Boolean).length;
    const ms = 1500 + 230 * (words(s.text) + words(s.note)) + 700 * [].concat(s.cmd || []).length;
    return Math.min(16000, Math.max(3500, ms));
  }
  function stopAutoTimer() {
    clearTimeout(autoTimer);
    if (autoBar) { autoBar.cancel(); autoBar = null; }
  }
  function setPlaying(on) {
    playing = on;
    if (!on) { stopAutoTimer(); stopSpeech(); }
    const b = $("#play-btn");
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", on);
    b.textContent = on ? "⏸ Dừng" : "▶ Tự chạy";
    b.title = on ? "Dừng tự chạy (Space)" : "Tự chạy và giảng các bước còn lại (Space)";
  }
  // chạy gói tin của bước hiện tại; nếu đang tự chạy thì giảng bằng giọng nói cùng lúc, xong cả hai mới đếm giờ sang bước sau
  function animateStep() {
    stopAutoTimer();
    stopSpeech();
    const flows = runFlows(), t = runToken;
    const voiced = playing && voiceOn && viVoice && mode === "learn";
    const speech = voiced ? speak(stepSpeech(lesson.steps[step])) : null;
    Promise.all([flows, speech]).then(() => {
      if (!playing || t !== runToken || !lesson || mode !== "learn") return;  // đã chuyển bước / dừng trong lúc chạy
      if (step >= lesson.steps.length - 1) {  // hết bài: dừng, mời bấm “Xong bài”
        setPlaying(false);
        $("#next-btn").classList.add("nudge");
        return;
      }
      // đã giảng xong bằng giọng nói: chỉ nghỉ 1 giây; không có tiếng (hoặc vừa tắt tiếng giữa chừng): chờ theo độ dài chữ
      const ms = voiced && voiceOn ? 1000 : readTime(lesson.steps[step]);
      // thanh tiến độ dưới sơ đồ cho biết còn bao lâu tới bước sau
      autoBar = $("#auto-bar i").animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: ms, fill: "forwards" });
      autoTimer = setTimeout(() => showStep(step + 1), ms);
    });
  }
  function togglePlay() {
    if (playing) return setPlaying(false);
    if (voiceOn) ensureVoice();  // máy không có giọng tiếng Việt: vẫn tự chạy, chỉ báo là không có tiếng
    setPlaying(true);
    if (step >= lesson.steps.length - 1) showStep(0);  // đang ở bước cuối: chạy lại từ đầu bài
    else animateStep();
  }
  $("#play-btn").onclick = () => { if (lesson) togglePlay(); };

  function next() {
    if (step < lesson.steps.length - 1) return showStep(step + 1);
    // bấm “Xong bài” ở bước cuối mới tính là học xong. Chỉ mở tới bước cuối (link sâu, bấm mục lục,
    // hay Lùi từ bài sau về) thì chưa tính, để dấu ✓ không hiện ở bài chưa học.
    markDone(lesson.id);
    startQuiz(lesson.id);  // học xong bước cuối → kiểm tra ngay bài vừa học
  }
  function back() {
    if (step > 0) return showStep(step - 1);
    const pl = siblingLesson(lesson, -1);
    if (pl) go(pl.id, -1);  // -1 = bước cuối (bài trước có thể chưa tải nên chưa biết số bước)
  }

  // ---------- mở một bài (dùng chung cho hai chế độ) ----------
  function openLesson(l, m) {
    const changed = l !== lesson || m !== mode;
    stopExam();
    if (navTopics) { navTopics = false; if (l === lesson && m === mode) renderNav(); }
    lesson = l; mode = m; topic = topicOf(l);
    document.body.classList.remove("browsing");
    document.body.classList.toggle("mode-quiz", m === "quiz");
    setTabs(`#/${QUIZ_ROUTE}/${l.id}`);
    if (!changed) return;
    setPlaying(false);
    stopSpeech();
    const md = moduleOf(l), t = topicById(topic), mi = topicModules(topic).indexOf(md) + 1;
    const inMod = lessons.filter(x => x.module === l.module);
    $("#crumbs").innerHTML = `${m === "quiz" ? "✍️ Kiểm tra &nbsp;·&nbsp; " : ""}<a href="#/${TOPIC_ROUTE}/${t.id}">${t.icon} ${esc(t.title)}</a> &nbsp;/&nbsp; ${String(mi).padStart(2, "0")}. ${esc(md.title)} &nbsp;/&nbsp; <b>Bài ${inMod.indexOf(l) + 1} / ${inMod.length}</b>`;
    $("#lesson-title").textContent = l.title;
    $("#lesson-summary").textContent = l.summary;
    document.title = `${m === "quiz" ? "Kiểm tra: " : ""}${l.title} · learn-k8s-online`;
    buildStage();
    renderNav();
    window.scrollTo({ top: 0, behavior: reduceDecor ? "auto" : "smooth" });
  }
  // tab “Học” luôn về trang chọn chủ đề; tab “Kiểm tra” tới bài kiểm tra quizHref; tab “Thi thử” tới đề của chủ đề đang xem
  function setTabs(quizHref) {
    $("#tab-learn").classList.toggle("on", mode === "learn");
    $("#tab-quiz").classList.toggle("on", mode === "quiz");
    $("#tab-exam").classList.toggle("on", mode === "exam");
    $("#tab-game").classList.toggle("on", mode === "game");
    $("#tab-learn").href = "#/";
    $("#tab-quiz").href = quizHref;
    $("#tab-exam").href = topic ? `#/${EXAM_ROUTE}/${topic}` : `#/${EXAM_ROUTE}`;
  }
  // thoát bài đang mở (dừng gói tin, huỷ bài đang tải) để vẽ trang duyệt
  function leaveLesson() {
    stopExam();
    setPlaying(false);
    stopSpeech();
    runToken++; navToken++;
    document.body.classList.remove("loading", "mode-quiz");
    document.body.classList.add("browsing");
    lesson = null; mode = "learn"; quiz = null;
  }
  const minutesOf = ls => ls.reduce((n, l) => n + l.minutes, 0);
  // bài nên học tiếp trong chủ đề: bài đầu tiên chưa xong (xong hết thì bài đầu)
  const nextUp = t => { const ls = topicLessons(t); return ls.find(l => !done.has(l.id)) || ls[0]; };
  function showHome() {
    leaveLesson();
    topic = null;
    setTabs(`#/${QUIZ_ROUTE}/${lessons[0].id}`);
    document.title = "learn-k8s-online: chọn chủ đề";
    $("#browse").innerHTML = `<div class="crumbs">Chọn chủ đề</div>
      <h1>Hôm nay học gì?</h1>
      <p class="lesson-summary">Mỗi chủ đề là một chuỗi bài ngắn. Mỗi bài là một sơ đồ động: bấm “Tiếp” để xem gói tin chạy qua từng bước.</p>
      <div class="topic-grid">${topics.map(t => {
        const ls = topicLessons(t.id), ok = ls.filter(l => done.has(l.id)).length;
        return `<a class="topic-card" href="#/${TOPIC_ROUTE}/${t.id}">
          <span class="topic-icon" aria-hidden="true">${t.icon}</span>
          <span class="topic-title">${esc(t.title)}</span>
          <span class="topic-sum">${esc(t.summary)}</span>
          <span class="chips"><span class="chip steps">☰ ${ls.length} bài</span><span class="chip time">⏱ ${minutesOf(ls)} phút</span></span>
          <span class="meter" aria-hidden="true"><i style="width:${Math.round(ok / ls.length * 100)}%"></i></span>
          <span class="topic-progress">${ok}/${ls.length} bài đã học</span>
        </a>`;
      }).join("")}</div>`;
    renderNav();
    window.scrollTo({ top: 0 });
  }
  function showTopic(id) {
    const t = topicById(id);
    if (!t) return showHome();
    leaveLesson();
    topic = t.id;
    const ls = topicLessons(t.id), ok = ls.filter(l => done.has(l.id)).length, up = nextUp(t.id);
    setTabs(`#/${QUIZ_ROUTE}/${up.id}`);
    document.title = `${t.title} · learn-k8s-online`;
    const cta = ok === 0 ? "Bắt đầu" : ok === ls.length ? "Học lại từ đầu" : "Học tiếp";
    $("#browse").innerHTML = `<div class="crumbs"><a href="#/">Chủ đề</a> &nbsp;/&nbsp; <b>${esc(t.title)}</b></div>
      <div class="lesson-head"><h1>${t.icon} ${esc(t.title)}</h1>
        <div class="chips"><span class="chip steps">☰ ${ls.length} bài</span><span class="chip time">⏱ ${minutesOf(ls)} phút</span><span class="chip lvl">✓ ${ok}/${ls.length} đã học</span></div></div>
      <p class="lesson-summary">${esc(t.summary)}</p>
      <a class="btn go topic-cta" href="#/${up.id}/1">${cta}: ${esc(up.title)} →</a>
      <div class="topic-lessons">${moduleBlocks(topicModules(t.id), "", "a", true)}</div>`;
    renderNav();
    window.scrollTo({ top: 0 });
  }

  async function go(id, st = 0) {
    const l = await ready(id);
    if (!l) return;
    openLesson(l, "learn");
    $("#lesson-chips").innerHTML = `<span class="chip time">⏱ ${l.minutes} phút</span><span class="chip lvl">▮ ${esc(l.level)}</span><span class="chip steps">☰ ${l.steps.length} bước</span>`;
    showStep(st < 0 ? l.steps.length - 1 : st);
  }

  // ======================================================================
  // ---------- chế độ kiểm tra ----------
  // Mỗi bài có: câu viết tay (quiz trong lessons/<id>.js) + câu sinh tự động từ dữ liệu bài:
  //   node  — bấm hộp mà gói tin đi tới;  cmd — chọn lệnh đúng của một bước;  order — xếp các bước đúng thứ tự.
  // ======================================================================
  const firstCmd = s => [].concat(s.cmd || []).find(x => !x.startsWith("> ") && !x.startsWith("# ") && x.length > 6);
  const spread = (arr, n) => {  // lấy n phần tử trải đều trong mảng
    if (arr.length <= n) return arr;
    return Array.from({ length: n }, (_, k) => arr[Math.floor((k + .5) * arr.length / n)]);
  };
  function makeQuiz(l) {
    const mcq = (l.quiz || []).map(q => ({
      type: "mcq", prompt: q.q, explain: q.explain, step: q.step,
      options: shuffle(q.a.map((t, k) => ({ t, ok: k === 0 }))),
    }));

    // bỏ bước mà lượt đầu có nhiều gói cùng xuất phát từ một hộp (sẽ có nhiều đáp án đúng)
    const node = spread(l.steps.map((s, i) => ({ s, i, g: flowsOf(s)[0] || [], f: flowsOf(s)[0]?.[0] }))
      .filter(x => x.f && x.f[0] !== x.f[1] && Object.keys(l.nodes).length > 2
        && x.g.filter(p => p[0] === x.f[0]).length === 1), 3)
      .map(({ s, i, f }) => ({
        type: "node", step: i + 1, from: f[0], answer: f[1], flow: f, explain: s.text,
        prompt: `Ở bước “${s.title}”, gói tin${f[3] ? ` “${f[3]}”` : ""} xuất phát từ ${l.nodes[f[0]].label}. Nó đi tới hộp nào?`,
      }));

    // lệnh sai lấy thêm từ các bài đã tải (bài chưa mở thì chưa có dữ liệu)
    const allCmds = [...new Set(lessons.filter(x => x.steps).flatMap(x => x.steps.map(firstCmd)).filter(Boolean))];
    const ownCmds = [...new Set(l.steps.map(firstCmd).filter(Boolean))];
    const cmd = spread(l.steps.map((s, i) => ({ s, i, c: firstCmd(s) })).filter(x => x.c), 2).map(({ s, i, c }) => {
      let wrong = shuffle(ownCmds.filter(x => x !== c)).slice(0, 3);
      if (wrong.length < 3) wrong = wrong.concat(shuffle(allCmds.filter(x => x !== c && !wrong.includes(x))).slice(0, 3 - wrong.length));
      return {
        type: "cmd", step: i + 1, explain: s.text, code: true,
        prompt: `Lệnh nào được chạy ở bước “${s.title}”?`,
        options: shuffle([{ t: c, ok: true }, ...wrong.map(t => ({ t, ok: false }))]),
      };
    });

    const qs = [];
    for (let k = 0; k < Math.max(mcq.length, node.length, cmd.length); k++)
      for (const q of [mcq[k], node[k], cmd[k]]) if (q) qs.push(q);
    if (l.steps.length >= 4) {
      const start = Math.floor(Math.random() * (l.steps.length - 3));
      const pick = l.steps.slice(start, start + 4).map((s, k) => ({ t: s.title, pos: k }));
      qs.push({
        type: "order", step: start + 1, prompt: "Sắp xếp 4 bước sau theo đúng thứ tự diễn ra trong bài: bấm lần lượt từ bước xảy ra trước.",
        options: shuffle(pick), explain: "Thứ tự đúng: " + pick.map((p, k) => `${k + 1}. ${p.t}`).join(" → "),
      });
    }
    return qs;
  }

  const TYPE_LABEL = { mcq: "Trắc nghiệm", node: "Bấm vào sơ đồ", cmd: "Chọn lệnh", order: "Sắp xếp" };
  async function startQuiz(id) {
    const l = await ready(id);
    if (!l) return;
    openLesson(l, "quiz");
    quiz = { qs: makeQuiz(l), i: 0, right: 0, wrong: [] };
    const sc = scores[l.id];
    $("#lesson-chips").innerHTML = `<span class="chip steps">✍️ ${quiz.qs.length} câu</span>`
      + (sc ? `<span class="chip lvl">★ cao nhất ${sc.best}/${sc.total}</span>` : "");
    history.replaceState(null, "", `#/${QUIZ_ROUTE}/${l.id}`);
    showQuestion();
  }
  function quizStats(flash) {
    renderStats([
      ["Câu", quiz.i < quiz.qs.length ? `${quiz.i + 1}/${quiz.qs.length}` : "Xong", false],
      ["Đúng", String(quiz.right), flash === "right"],
      ["Sai", String(quiz.wrong.length), flash === "wrong"],
    ]);
  }
  function resetStage() {
    runToken++;
    $("#packets").innerHTML = "";
    paintNodes(new Set(), new Set(), new Set(), {});
    paintEdges(new Set());
    $("#stage").classList.remove("pickable");
    document.querySelectorAll("#stage .node").forEach(g => { g.removeAttribute("tabindex"); g.removeAttribute("role"); });
  }
  function showQuestion() {
    const q = quiz.qs[quiz.i];
    quiz.answered = false; quiz.order = [];
    resetStage();
    quizStats();
    $("#quiz-title").textContent = TYPE_LABEL[q.type];
    $("#quiz-count").textContent = `Câu ${quiz.i + 1}/${quiz.qs.length}`;
    $("#quiz-prompt").textContent = q.prompt;
    $("#quiz-feedback").classList.add("hidden");
    $("#quiz-review").innerHTML = "";

    if (q.type === "node") {
      $("#quiz-options").innerHTML = `<p class="quiz-hint">👆 Bấm vào một hộp trên sơ đồ phía trên (hoặc Tab tới hộp rồi Enter).</p>`;
      document.querySelector(`#stage .node[data-id="${q.from}"]`).classList.add("on");
      $("#stage").classList.add("pickable");
      document.querySelectorAll("#stage .node").forEach(g => {
        if (g.dataset.id === q.from) return;
        g.setAttribute("tabindex", "0"); g.setAttribute("role", "button");
        g.setAttribute("aria-label", lesson.nodes[g.dataset.id].label);
      });
      if (innerWidth < 900) $("#stage").scrollIntoView({ block: "center", behavior: reduceDecor ? "auto" : "smooth" });
    } else {
      $("#quiz-options").innerHTML = q.options.map((o, k) =>
        `<button class="opt ${q.code ? "code" : ""}" data-k="${k}"><span class="key">${q.type === "order" ? "·" : "ABCD"[k]}</span><span class="t">${esc(o.t)}</span></button>`).join("");
    }

    $("#back-btn").disabled = false;
    $("#back-btn").textContent = "← Về bài học";
    const nb = $("#next-btn");
    nb.disabled = true;
    nb.classList.remove("finish", "nudge");
    nb.textContent = quiz.i < quiz.qs.length - 1 ? "Câu tiếp →" : "Xem kết quả →";
  }
  function settle(ok) {
    const q = quiz.qs[quiz.i];
    quiz.answered = true;
    if (ok) quiz.right++; else quiz.wrong.push(q);
    quizStats(ok ? "right" : "wrong");
    const fb = $("#quiz-feedback");
    fb.innerHTML = `<b>${ok ? "✓ Đúng rồi!" : "✕ Chưa đúng."}</b> ${esc(q.explain || "")}`;
    fb.classList.toggle("ok", ok); fb.classList.toggle("bad", !ok);
    fb.classList.remove("hidden");
    if (!ok && q.step) $("#quiz-review").innerHTML = `<a href="#/${lesson.id}/${q.step}">↩ Xem lại bước ${q.step} trong bài học</a>`;
    document.querySelectorAll("#quiz-options .opt").forEach(b => { b.disabled = true; });
    $("#next-btn").disabled = false;
    $("#next-btn").classList.add("nudge");
    $("#next-btn").focus({ preventScroll: true });
  }
  function choose(k) {  // chọn đáp án trắc nghiệm / lệnh, hoặc thêm một bước vào thứ tự đang xếp
    const q = quiz.qs[quiz.i];
    if (quiz.answered || !q.options || !q.options[k]) return;
    const btns = document.querySelectorAll("#quiz-options .opt");
    if (q.type === "order") {
      if (quiz.order.includes(k)) {  // bấm lại bước vừa chọn = bỏ chọn (sửa khi bấm nhầm)
        if (quiz.order[quiz.order.length - 1] !== k) return;
        quiz.order.pop();
        btns[k].classList.remove("picked");
        btns[k].querySelector(".key").textContent = "·";
        return;
      }
      quiz.order.push(k);
      btns[k].classList.add("picked");
      btns[k].querySelector(".key").textContent = quiz.order.length;
      if (quiz.order.length < q.options.length) return;
      const ok = quiz.order.every((kk, pos) => q.options[kk].pos === pos);
      q.options.forEach((o, kk) => {
        btns[kk].classList.add(quiz.order[o.pos] === kk ? "right" : "wrong");
        btns[kk].querySelector(".key").textContent = o.pos + 1;
      });
      return settle(ok);
    }
    q.options.forEach((o, kk) => { if (o.ok) btns[kk].classList.add("right"); });
    if (!q.options[k].ok) btns[k].classList.add("wrong");
    settle(q.options[k].ok);
  }
  function pickNode(id) {
    const q = quiz.qs[quiz.i];
    if (quiz.answered || q.type !== "node" || id === q.from) return;
    const ok = id === q.answer;
    document.querySelector(`#stage .node[data-id="${q.answer}"]`).classList.add("pick-right");
    if (!ok) document.querySelector(`#stage .node[data-id="${id}"]`).classList.add("pick-wrong");
    $("#stage").classList.remove("pickable");
    $("#quiz-options").innerHTML = "";
    paintEdges(new Set([pairKey(q.from, q.answer)]));
    movePacket(q.flow, ++runToken, true);  // cho xem gói tin chạy đúng đường
    settle(ok);
  }
  $("#quiz-options").onclick = e => { const b = e.target.closest(".opt"); if (b) choose(+b.dataset.k); };
  $("#stage").onclick = e => {
    if (mode !== "quiz") return;
    const g = e.target.closest(".node");
    if (g) pickNode(g.dataset.id);
  };

  function showResults() {
    quiz.i = quiz.qs.length;
    resetStage();
    quizStats();
    const n = quiz.qs.length, r = quiz.right, pct = Math.round(r / n * 100);
    const prev = scores[lesson.id];
    if (!prev || r / n >= prev.best / prev.total) { scores[lesson.id] = { best: r, total: n }; store.set("htb-quiz", scores); }
    renderNav();
    $("#quiz-title").textContent = "Kết quả";
    $("#quiz-count").textContent = `${r}/${n} câu đúng`;
    $("#quiz-prompt").innerHTML = `<span class="big-score">${pct}%</span> ${pct === 100 ? "Tuyệt đối! Bạn nắm chắc bài này."
      : r / n >= PASS ? "Đạt. Xem lại vài chỗ sai bên dưới cho chắc."
      : "Chưa đạt (cần 80%). Ôn lại các bước bên dưới rồi làm lại nhé."}`;
    $("#quiz-options").innerHTML = quiz.wrong.length
      ? `<p class="muted">Các câu sai:</p><ul class="review">${quiz.wrong.map(q =>
        `<li><span>${esc(q.prompt)}</span>${q.step ? ` <a href="#/${lesson.id}/${q.step}">↩ bước ${q.step}</a>` : ""}</li>`).join("")}</ul>` : "";
    $("#quiz-feedback").classList.add("hidden");
    $("#quiz-review").innerHTML = "";
    const nl = siblingLesson(lesson, 1);
    $("#back-btn").textContent = "↻ Làm lại";
    const nb = $("#next-btn");
    nb.disabled = false;
    nb.classList.add("finish"); nb.classList.remove("nudge");
    nb.textContent = nl ? `Học bài tiếp: ${nl.title} →` : `✓ Xong chủ đề ${topicById(topic).title} · Chọn chủ đề khác →`;
  }
  function quizNext() {
    if (quiz.i >= quiz.qs.length) {
      const nl = siblingLesson(lesson, 1);
      if (nl) go(nl.id, 0); else location.hash = "#/";
      return;
    }
    if (!quiz.answered) return;
    quiz.i++;
    if (quiz.i < quiz.qs.length) showQuestion(); else showResults();
  }
  function quizBack() {
    if (quiz.i >= quiz.qs.length) startQuiz(lesson.id);
    else go(lesson.id, 0);
  }

  $("#next-btn").onclick = () => { if (lesson) mode === "quiz" ? quizNext() : next(); };
  $("#back-btn").onclick = () => { if (lesson) mode === "quiz" ? quizBack() : back(); };

  // ======================================================================
  // ---------- thi thử ----------
  // Hai loại đề, dùng chung một bộ chạy (runExam):
  //   • theo chủ đề của site (#/thi-thu/<chủ đề>): câu trắc nghiệm viết tay + câu “chọn lệnh” của mọi bài, chia đều theo bài;
  //   • KCNA (#/thi-thu/kcna/<số đề | ngau-nhien>): ngân hàng câu trong kcna/<domain>.js, chia theo tỉ trọng domain của đề thật.
  // Làm hết rồi mới nộp (không báo đúng/sai từng câu), nộp xong mới chấm và xem lại kèm giải thích, sơ đồ.
  // Vẽ vào #browse như trang duyệt (không dùng sơ đồ bài học). Điểm cao nhất lưu ở localStorage["htb-exam"].
  // ======================================================================
  const TOPIC_MAX = 20, TOPIC_SEC = 60;  // đề theo chủ đề: tối đa 20 câu, 60 giây mỗi câu
  const KCNA = (window.EXAMS || []).find(x => x.id === "kcna");
  const examScores = store.get("htb-exam", {});  // {mã đề: {best, total}}; mã đề = mã chủ đề hoặc "kcna-1", "kcna-ngau-nhien"…
  let exam = null;
  const scoreOk = (key, pass) => examScores[key] && examScores[key].best / examScores[key].total >= pass;
  const fmtTime = sec => `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
  // chữ trong ngân hàng câu: chỉ có `code` là định dạng
  const rich = s => esc(s || "").replace(/`([^`]+)`/g, "<code>$1</code>");
  const crumbsHtml = parts => `<div class="crumbs"><a href="#/${EXAM_ROUTE}">${tr("home")}</a>${parts.map(p => ` &nbsp;/&nbsp; ${p}`).join("")}</div>`;

  // ---------- song ngữ (chỉ đề KCNA) ----------
  // examLang: ngôn ngữ người dùng chọn cho đề KCNA (lưu ở localStorage["htb-exam-lang"]).
  // uiLang: ngôn ngữ đang hiện; đề theo chủ đề của site chỉ có tiếng Việt nên luôn "vi".
  let examLang = store.get("htb-exam-lang", "vi") === "en" ? "en" : "vi", uiLang = "vi", langRerender = null;
  const I18N = {
    vi: {
      home: "🎓 Thi thử", setName: n => n ? `Đề ${n}` : "Đề ngẫu nhiên", nQ: n => `${n} câu`, nMin: n => `${n} phút`,
      best: (b, t) => `★ cao nhất ${b}/${t}`, loading: "Đang chuẩn bị đề…",
      loadFail: "⚠️ Không tải được dữ liệu đề. Kiểm tra kết nối mạng rồi tải lại trang.",
      sumFixed: "Bộ câu cố định: làm lại đề này luôn ra cùng các câu (đáp án được xáo lại).",
      sumRandom: "Mỗi lần bốc một bộ câu mới từ ngân hàng, đúng tỉ trọng domain của đề thật.",
      rules: (n, min, split, pass) => [`${n} câu trắc nghiệm trong ${min} phút, giống đề thật. Hết giờ bài tự nộp.`,
        `Chia theo domain: ${split}.`, "Đa số câu có một đáp án đúng. Câu nhiều đáp án sẽ ghi rõ “Chọn 2” / “Chọn 3”.",
        "Chưa báo đúng sai khi chọn: được đổi đáp án, đánh dấu câu và quay lại tới lúc nộp. Nút VI / EN đổi ngôn ngữ cả đề bất cứ lúc nào, kể cả khi đang làm.",
        `Đúng từ ${pass}% là đạt. Nộp xong được xem điểm theo domain, giải thích từng đáp án và sơ đồ minh hoạ.`,
        "Bài đang làm được lưu trên trình duyệt: lỡ tải lại trang vẫn làm tiếp được (đồng hồ vẫn chạy)."],
      split: (t, n) => `${t} ${n} câu`,
      keys: "Phím tắt: <kbd>1</kbd>–<kbd>5</kbd> / <kbd>A</kbd>–<kbd>E</kbd> chọn đáp án, <kbd>←</kbd> <kbd>→</kbd> sang câu trước / sau, <kbd>F</kbd> đánh dấu câu để xem lại.",
      resume: t => `⏯ Làm tiếp (còn ${t}) →`, restart: "Bỏ bài cũ, làm lại từ đầu", start: "Bắt đầu thi →",
      last: (r, n, d) => `📋 Xem lại bài lần trước (${r}/${n} · ${d})`,
      pastNote: d => `📋 Đây là bài bạn nộp lúc ${d}, lưu trên trình duyệt này (người khác không thấy đáp án bạn chọn).`,
      timeLeft: "Thời gian còn lại", answered: "Đã làm", submit: "Nộp bài ✓", confirm: m => `Còn ${m} câu chưa làm · bấm lần nữa để nộp`,
      qNo: (i, n) => `Câu ${i}/${n}`, flag: "🚩 Đánh dấu", flagTitle: "Đánh dấu để xem lại (F)", prev: "← Câu trước", next: "Câu sau →",
      pick: n => `Chọn ${n} đáp án.`, grid: "Danh sách câu", gridQ: k => `Câu ${k}`, gridDone: " (đã làm)", gridFlag: " (đánh dấu)",
      resTitle: "Kết quả thi thử", resQ: (r, n) => `✓ ${r}/${n} câu`, timeout: "⏰ Hết giờ, bài đã tự nộp.",
      perfect: "Tuyệt đối! Không sai câu nào.", passMsg: "Đạt. Xem lại các câu sai bên dưới cho chắc.",
      failMsg: p => `Chưa đạt (cần ${p}%). Ôn lại phần có nhiều câu sai rồi thi lại nhé.`, colRight: "Đúng", review: "Ôn lại →",
      again: "↻ Thi lại", rvH: "Xem lại bài làm", rvNote: "Mọi câu đều có đáp án đúng, đáp án bạn chọn và giải thích từng phương án. Bấm số câu để nhảy tới, hoặc lọc theo loại.",
      rv_all: n => `Tất cả (${n})`, rv_wrong: n => `✕ Sai (${n})`, rv_skip: n => `○ Chưa làm (${n})`, rv_right: n => `✓ Đúng (${n})`, rv_flag: n => `🚩 Đánh dấu (${n})`, qLabel: k => `Câu ${k}`,
      mine: "← bạn chọn", noAns: "Bạn chưa chọn đáp án.", lesson: t => `Học bài “${t}”`, figAlt: "Sơ đồ minh hoạ",
      replay: "Cho gói tin chạy lại", otherSets: "Chọn đề khác", domain: "Domain", langLabel: "Ngôn ngữ của đề",
    },
    en: {
      home: "🎓 Mock exams", setName: n => n ? `Exam ${n}` : "Random exam", nQ: n => `${n} questions`, nMin: n => `${n} min`,
      best: (b, t) => `★ best ${b}/${t}`, loading: "Preparing the exam…",
      loadFail: "⚠️ Could not load the exam data. Check your connection and reload the page.",
      sumFixed: "Fixed question set: this exam always has the same questions (options are reshuffled).",
      sumRandom: "Draws a new set of questions from the bank every time, weighted by domain like the real exam.",
      rules: (n, min, split, pass) => [`${n} multiple-choice questions in ${min} minutes, like the real exam. It is submitted automatically when time runs out.`,
        `By domain: ${split}.`, "Most questions have one correct answer. Multi-answer questions say “Choose 2” / “Choose 3”.",
        "No feedback while you answer: you can change answers, flag questions and go back until you submit. The VI / EN switch changes the language of the whole exam at any time.",
        `Pass mark: ${pass}%. After submitting you get a score per domain, an explanation for every option and diagrams.`,
        "Your attempt is saved in this browser: if you reload the page you can resume it (the timer keeps running)."],
      split: (t, n) => `${t} ${n}`,
      keys: "Shortcuts: <kbd>1</kbd>–<kbd>5</kbd> / <kbd>A</kbd>–<kbd>E</kbd> pick an answer, <kbd>←</kbd> <kbd>→</kbd> previous / next question, <kbd>F</kbd> flag for review.",
      resume: t => `⏯ Resume (${t} left) →`, restart: "Discard and start over", start: "Start exam →",
      last: (r, n, d) => `📋 Review last attempt (${r}/${n} · ${d})`,
      pastNote: d => `📋 This is the attempt you submitted at ${d}, saved in this browser (nobody else sees your answers).`,
      timeLeft: "Time left", answered: "Answered", submit: "Submit ✓", confirm: m => `${m} unanswered · click again to submit`,
      qNo: (i, n) => `Question ${i}/${n}`, flag: "🚩 Flag", flagTitle: "Flag for review (F)", prev: "← Previous", next: "Next →",
      pick: n => `Choose ${n}.`, grid: "Questions", gridQ: k => `Question ${k}`, gridDone: " (answered)", gridFlag: " (flagged)",
      resTitle: "Mock exam result", resQ: (r, n) => `✓ ${r}/${n} correct`, timeout: "⏰ Time is up, the exam was submitted automatically.",
      perfect: "Perfect score!", passMsg: "Pass. Review the questions you missed below.",
      failMsg: p => `Not passed yet (${p}% needed). Review the weak domains and try again.`, colRight: "Correct", review: "Review →",
      again: "↻ Retake", rvH: "Review all answers", rvNote: "Every question shows the correct answer, your answer and an explanation for each option. Click a number to jump to it, or filter by type.",
      rv_all: n => `All (${n})`, rv_wrong: n => `✕ Wrong (${n})`, rv_skip: n => `○ Unanswered (${n})`, rv_right: n => `✓ Correct (${n})`, rv_flag: n => `🚩 Flagged (${n})`, qLabel: k => `Question ${k}`,
      mine: "← your answer", noAns: "You did not answer this question.", lesson: t => `Related lesson (Vietnamese): “${t}”`, figAlt: "Diagram",
      replay: "Replay", otherSets: "Choose another exam", domain: "Domain", langLabel: "Exam language",
    },
  };
  const tr = (k, ...a) => { const v = I18N[uiLang][k] ?? I18N.vi[k]; return typeof v === "function" ? v(...a) : v; };
  const langSwitch = () => `<span class="lang-switch" role="group" aria-label="${I18N[uiLang].langLabel}">${["vi", "en"].map(l =>
    `<button data-lang="${l}" class="${examLang === l ? "on" : ""}" aria-pressed="${examLang === l}" lang="${l}">${l.toUpperCase()}</button>`).join("")}</span>`;
  // bấm VI / EN: đổi ngôn ngữ, vẽ lại đúng màn hình đang xem (giới thiệu / đang làm / kết quả), giữ nguyên bài làm
  $("#browse").addEventListener("click", e => {
    const b = e.target.closest(".lang-switch [data-lang]");
    if (!b || b.dataset.lang === examLang) return;
    examLang = uiLang = b.dataset.lang;
    store.set("htb-exam-lang", examLang);
    $("#browse").lang = uiLang;
    if (langRerender) langRerender();
  });

  // dừng đề đang làm và màn chơi đang chạy (gọi mỗi khi đổi trang)
  function stopExam() {
    if (exam) clearInterval(exam.timer);
    exam = null;
    if (window.HTB_GAME) HTB_GAME.stop();
    if (window.HTB_ONLINE) HTB_ONLINE.leave();
  }
  // đang làm dở: hỏi trước khi đóng / tải lại trang (đề KCNA còn được lưu lại để làm tiếp)
  addEventListener("beforeunload", e => { if (exam && !exam.done) e.preventDefault(); });

  // ---------- thanh bên của tab Thi thử: danh sách đề ----------
  // [mã đề, điểm đạt] của mọi đề (để đếm số đề đạt)
  const examKeys = () => [...(KCNA ? [...Array.from({ length: KCNA.sets }, (_, k) => `kcna-${k + 1}`), "kcna-ngau-nhien"].map(k => [k, KCNA.pass]) : []),
    ...topics.map(t => [t.id, PASS])];
  function examNavHtml() {
    const row = (href, key, pass, icon, title, sub) => {
      const b = examScores[key], ok = scoreOk(key, pass);
      return `<a class="lesson-link ${examNavKey === key ? "on" : ""} ${ok ? "done" : ""}" href="${href}">
        <span class="no">${ok ? "✓" : icon}</span><span><span class="t">${esc(title)}</span><span class="s">${esc(sub)}</span></span>
        ${b ? `<span class="score" title="Điểm cao nhất">${b.best}/${b.total}</span>` : ""}</a>`;
    };
    return `<a class="topic-head ${examNavKey === null ? "on" : ""}" href="#/${EXAM_ROUTE}"><span>🎓 Tất cả đề thi thử</span></a>`
      + (KCNA ? `<div class="module"><div class="module-title"><span>${KCNA.icon} KCNA</span></div>${Array.from({ length: KCNA.sets }, (_, k) =>
        row(`#/${EXAM_ROUTE}/kcna/${k + 1}`, `kcna-${k + 1}`, KCNA.pass, k + 1, `Đề ${k + 1}`, `${KCNA.questions} câu · ${KCNA.minutes} phút`)).join("")}
        ${row(`#/${EXAM_ROUTE}/kcna/ngau-nhien`, "kcna-ngau-nhien", KCNA.pass, "🎲", "Đề ngẫu nhiên", "bốc câu mới mỗi lần")}</div>` : "")
      + `<div class="module"><div class="module-title"><span>📚 Theo chủ đề</span></div>${topics.map(t =>
        row(`#/${EXAM_ROUTE}/${t.id}`, t.id, PASS, t.icon, t.title, `${topicLessons(t.id).length} bài`)).join("")}</div>`;
  }

  // ---------- trang chọn đề ----------
  function examPage(t) {
    leaveLesson();
    topic = t; mode = "exam";
    uiLang = "vi"; langRerender = null; $("#browse").lang = "vi";
    setTabs(`#/${QUIZ_ROUTE}/${(t ? nextUp(t) : lessons[0]).id}`);
    renderNav();
    window.scrollTo({ top: 0 });
  }
  const bestChip = key => { const b = examScores[key]; return b ? `<span class="chip lvl">${tr("best", b.best, b.total)}</span>` : ""; };
  const topicExamSize = ls => Math.min(TOPIC_MAX, ls.reduce((n, l) => n + (l.steps
    ? (l.quiz || []).length + Math.min(2, l.steps.filter(firstCmd).length) : 3), 0));

  function kcnaCards() {
    if (!KCNA) return "";
    const card = (slug, icon, title, sum) => {
      const key = `kcna-${slug}`, saved = savedRun(key);
      return `<a class="topic-card exam-card" href="#/${EXAM_ROUTE}/kcna/${slug}">
        <span class="topic-icon" aria-hidden="true">${scoreOk(key, KCNA.pass) ? "🏅" : icon}</span>
        <span class="topic-title">${title}</span><span class="topic-sum">${sum}</span>
        <span class="chips">${saved ? `<span class="chip time">⏸ đang làm dở</span>` : ""}${bestChip(key)}</span></a>`;
    };
    return `<h2 class="exam-h2">${KCNA.icon} ${esc(KCNA.title)}</h2>
      <p class="lesson-summary">${esc(KCNA.summary)}</p>
      <div class="topic-grid exam-sets">${Array.from({ length: KCNA.sets }, (_, k) =>
        card(k + 1, "📝", `Đề ${k + 1}`, `${KCNA.questions} câu · ${KCNA.minutes} phút`)).join("")}
        ${card("ngau-nhien", "🎲", "Đề ngẫu nhiên", `${KCNA.questions} câu bốc mới mỗi lần, đúng tỉ trọng domain`)}</div>`;
  }

  // #/thi-thu: đề KCNA + đề theo từng chủ đề của site
  function showExamHome() {
    examNavKey = null;
    examPage(null);
    document.title = "Thi thử · learn-k8s-online";
    $("#browse").innerHTML = `<div class="crumbs">🎓 Thi thử</div>
      <h1>Thi thử</h1>
      <p class="lesson-summary">Đề tính giờ, làm hết rồi nộp. Nộp xong mới chấm điểm và xem lại từng câu kèm giải thích chi tiết.</p>
      <section class="step-card on-panel"></section>
      ${kcnaCards()}
      <h2 class="exam-h2">📚 Theo chủ đề trên site</h2>
      <p class="lesson-summary">Trộn câu hỏi của mọi bài trong chủ đề, đúng từ 80% là đạt.</p>
      <div class="topic-grid">${topics.map(t => {
        const ls = topicLessons(t.id), n = topicExamSize(ls);
        return `<a class="topic-card" href="#/${EXAM_ROUTE}/${t.id}">
          <span class="topic-icon" aria-hidden="true">${scoreOk(t.id, PASS) ? "🏅" : t.icon}</span>
          <span class="topic-title">${esc(t.title)}</span>
          <span class="topic-sum">${ls.length} bài, khoảng ${n} câu, ${Math.round(n * TOPIC_SEC / 60)} phút.</span>
          <span class="chips"><span class="chip steps">✍️ ~${n} câu</span>${savedRun(t.id) ? `<span class="chip time">⏸ đang làm dở</span>` : ""}${bestChip(t.id)}</span>
        </a>`;
      }).join("")}</div>`;
    examOnline({ w: "" }, [examPanel]);
  }

  // khung giới thiệu đề + nút bắt đầu (chưa tính giờ); cfg: {crumbs, title, chips, summary, rules[], extra, start, resume}
  function examIntroHtml(c) {
    return `${c.crumbs}
      <div class="lesson-head"><h1>${c.title}</h1><div class="chips">${c.chips}${c.bilingual ? langSwitch() : ""}</div></div>
      <p class="lesson-summary">${c.summary}</p>
      <section class="step-card on-panel"></section>
      <section class="step-card exam-rules">
        <ul>${c.rules.map(r => `<li>${r}</li>`).join("")}
          <li>${tr("keys")}</li>
        </ul>
        ${c.extra || ""}
        <div class="exam-nav">
          ${c.resume ? `<button class="btn go" id="exam-resume">${tr("resume", fmtTime(c.resume))}</button>` : ""}
          <button class="btn ${c.resume ? "" : "go"}" id="exam-start">${c.resume ? tr("restart") : tr("start")}</button>
          ${c.last ? `<button class="btn" id="exam-last">${tr("last", c.last.r, c.last.n, fmtWhen(c.last.at))}</button>` : ""}
        </div>
      </section>`;
  }

  // ---------- đề theo chủ đề của site ----------
  function topicExamQuestions(l, cmdPool) {
    const tag = l.title, link = q => q.step ? { href: `#/${l.id}/${q.step}`, label: `Xem lại bước ${q.step}` } : null;
    const mcq = (l.quiz || []).map(q => ({
      prompt: q.q, explain: q.explain, group: l.title, tag, link: link(q),
      options: shuffle(q.a.map((t, k) => ({ t, ok: k === 0 }))),
    }));
    const cmd = spread(l.steps.map((s, i) => ({ s, i, c: firstCmd(s) })).filter(x => x.c), 2).map(({ s, i, c }) => ({
      explain: s.text, code: true, group: l.title, tag, link: link({ step: i + 1 }),
      prompt: `Lệnh nào được chạy ở bước “${s.title}”?`,
      options: shuffle([{ t: c, ok: true }, ...shuffle(cmdPool.filter(x => x !== c)).slice(0, 3).map(t => ({ t, ok: false }))]),
    })).filter(q => q.options.length === 4);
    return shuffle([...mcq, ...cmd]);
  }
  // chia đều: lần lượt lấy một câu của từng bài (thứ tự bài xáo trộn) cho tới khi đủ số câu
  function makeTopicExam(ls) {
    const cmdPool = [...new Set(ls.flatMap(l => l.steps.map(firstCmd)).filter(Boolean))];
    const pools = shuffle(ls.map(l => topicExamQuestions(l, cmdPool)).filter(p => p.length));
    const total = Math.min(TOPIC_MAX, pools.reduce((n, p) => n + p.length, 0)), out = [];
    while (out.length < total) for (const p of pools) if (p.length && out.length < total) out.push(p.shift());
    return shuffle(out);
  }

  async function showExamIntro(id) {
    const t = topicById(id);
    if (!t) return showExamHome();
    examNavKey = t.id;
    examPage(t.id);
    document.title = `Thi thử: ${t.title} · learn-k8s-online`;
    const ls = topicLessons(t.id), crumbs = crumbsHtml([`<b>${esc(t.title)}</b>`]);
    if (!await loadAll(ls.map(l => loadLesson(l)), crumbs)) return;
    const n = topicExamSize(ls), min = Math.round(n * TOPIC_SEC / 60), notDone = ls.filter(l => !done.has(l.id)).length;
    $("#browse").innerHTML = examIntroHtml({
      crumbs, title: `${t.icon} Thi thử: ${esc(t.title)}`,
      chips: `<span class="chip steps">✍️ ${n} câu</span><span class="chip time">⏱ ${min} phút</span>${bestChip(t.id)}`,
      summary: `Câu hỏi lấy từ ${ls.length} bài của chủ đề, mỗi lần thi một đề khác.`,
      rules: [`${n} câu trắc nghiệm, mỗi câu một đáp án đúng. Có ${min} phút, hết giờ bài tự nộp.`,
        "Chưa báo đúng sai khi chọn: được đổi đáp án và quay lại câu trước tới lúc nộp.",
        "Đúng từ 80% là đạt. Nộp xong được xem lại từng câu kèm giải thích và link về đúng bước trong bài."],
      extra: notDone ? `<p class="muted">Bạn còn ${notDone}/${ls.length} bài chưa học xong trong chủ đề này. Vẫn thi được, nhưng nên học hết trước.</p>` : "",
      last: lastRun(t.id),
      resume: savedRun(t.id) ? Math.ceil((savedRun(t.id).endAt - Date.now()) / 1000) : 0,
    });
    const label = `Thi thử ${t.title}`;
    examOnline({ w: label }, [examPanel]);
    const cfg = qs => ({
      key: t.id, label, crumbs, qs, sec: n * TOPIC_SEC, pass: PASS, groupLabel: "Bài", persist: true,
      groups: ls.map(l => ({ id: l.title, title: l.title, href: `#/${l.id}/1` })),
      back: { href: `#/${TOPIC_ROUTE}/${t.id}`, label: `Về chủ đề ${t.title}` }, again: start,
    });
    const start = () => runExam(cfg(makeTopicExam(ls)));
    $("#exam-start").onclick = withName(start);
    const saved = savedRun(t.id);
    if (saved) {
      $("#exam-resume").onclick = withName(() => Array.isArray(saved.qs) && saved.qs.every(q => q && Array.isArray(q.options))
        ? runExam(cfg(saved.qs), saved) : (clearRun(t.id), start()));
    }
    const last = lastRun(t.id);
    if (last) $("#exam-last").onclick = () => reviewRun(cfg(last.qs), last);
    $(saved ? "#exam-resume" : "#exam-start").focus({ preventScroll: true });
  }
  // chờ tải xong; lỗi hoặc người dùng đã đi trang khác thì trả về false
  async function loadAll(promises, crumbs) {
    const tk = navToken;
    $("#browse").innerHTML = `${crumbs}<p class="lesson-summary">${tr("loading")}</p>`;
    document.body.classList.add("loading");
    let ok = true;
    await Promise.all(promises.map(p => p.catch(() => { ok = false; })));
    if (tk !== navToken || mode !== "exam") return false;
    document.body.classList.remove("loading");
    if (!ok) $("#browse .lesson-summary").textContent = tr("loadFail");
    return ok;
  }

  // ---------- đề KCNA ----------
  // Ngân hàng câu: kcna/<domain>.js gọi htbKcna(domain, [câu]). Mỗi câu:
  //   {id, domain, topic, q, opts[], answer[], explain, why[], fig?, lesson?, keepOrder?,
  //    en: {topic, q, opts[], explain, why[], fig?: {nodes: {id: [nhãn, phụ?]}, arrows: [nhãn | null], caption?}} }
  const kcnaLoading = {};
  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const tag = document.createElement("script");
      tag.src = src;
      tag.onload = resolve;
      tag.onerror = () => { tag.remove(); reject(new Error(src)); };
      document.head.appendChild(tag);
    });
  }
  function loadStyle(href) {
    return new Promise((resolve, reject) => {
      const tag = document.createElement("link");
      tag.rel = "stylesheet"; tag.href = href;
      tag.onload = resolve;
      tag.onerror = () => { tag.remove(); reject(new Error(href)); };
      document.head.appendChild(tag);
    });
  }
  // "Ai đang chơi / Ai đang thi" (online.js, online-config.js, online.css): tải khi mở tab Thực hành hoặc Thi thử.
  // Tải lỗi thì bỏ qua: các tab vẫn chạy, chỉ không có danh sách người đang online.
  let onlineLoading = null;
  const loadOnline = () => onlineLoading ||= Promise.all([loadStyle("online.css"),
    loadScript("online-config.js").then(() => loadScript("online.js"))]).catch(() => { onlineLoading = null; });
  // phòng thi: gửi trạng thái của mình (xem đầu online.js) và gắn các ô danh sách [selector, opts] trong #browse;
  // bỏ qua nếu người dùng đã sang trang khác trong lúc tải
  function examOnline(state, mounts) {
    const tk = navToken;
    loadOnline().then(() => {
      if (tk !== navToken || mode !== "exam" || !window.HTB_ONLINE) return;
      HTB_ONLINE.enter("exam", state);
      for (const [sel, opts] of mounts) { const el = $(sel); if (el) HTB_ONLINE.mount(el, { room: "exam", ...opts }); }
    });
  }
  const examPanel = [".on-panel", {}], examMini = [".on-mini", { compact: true }];
  // Vào phòng thi bắt buộc có tên: chưa nhập thì nhắc ở ô "Ai đang thi" thay vì bắt đầu.
  // online.js tải lỗi thì không có ô nhập tên để hỏi, nên vẫn cho làm bài.
  const withName = fn => async () => {
    await loadOnline();
    if (window.HTB_ONLINE && !HTB_ONLINE.hasName()) return HTB_ONLINE.askName("Nhập tên rồi bấm Vào phòng để bắt đầu thi.");
    fn();
  };
  const loadKcna = () => KCNA.domains.map(d => kcnaLoading[d.id] ||= loadScript(`kcna/${d.id}.js`)
    .then(() => { if (!window.KCNA_DATA[d.id]) throw new Error(d.id); })
    .catch(e => { delete kcnaLoading[d.id]; throw e; }));
  // số câu mỗi domain trong một đề: theo tỉ trọng, làm tròn kiểu “phần dư lớn nhất” để tổng đúng bằng số câu của đề
  function kcnaQuota() {
    const n = KCNA.questions, raw = KCNA.domains.map(d => d.weight * n / 100), q = raw.map(Math.floor);
    raw.map((r, i) => [r - q[i], i]).sort((a, b) => b[0] - a[0]).slice(0, n - q.reduce((a, b) => a + b, 0)).forEach(([, i]) => q[i]++);
    return q;
  }
  // xáo trộn có hạt giống: đề số k lần nào mở cũng ra cùng bộ câu, cùng thứ tự
  const seeded = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const shuffleWith = (arr, rnd) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  // id các câu của đề: đề số k lấy lát thứ k trong từng domain (domain ít câu thì quay vòng); ngẫu nhiên thì bốc mới
  function kcnaPick(setNo) {
    const quota = kcnaQuota(), rnd = setNo ? seeded(2024) : Math.random;
    const ids = KCNA.domains.flatMap((d, di) => {
      const pool = shuffleWith(window.KCNA_DATA[d.id].map(q => q.id), rnd), need = Math.min(quota[di], pool.length);
      const start = setNo ? (setNo - 1) * quota[di] : 0;
      return Array.from({ length: need }, (_, k) => pool[(start + k) % pool.length]);
    });
    return shuffleWith(ids, setNo ? seeded(setNo * 7919) : Math.random);
  }
  const kcnaById = id => { for (const d of KCNA.domains) { const q = window.KCNA_DATA[d.id].find(x => x.id === id); if (q) return q; } return null; };
  const domainOf = id => KCNA.domains.find(d => d.id === id);
  // một câu trong ngân hàng → câu trong đề; order = thứ tự hiện các đáp án (chỉ số trong opts gốc)
  function kcnaQuestion(b, order) {
    order ||= b.keepOrder ? b.opts.map((_, i) => i) : shuffle(b.opts.map((_, i) => i));
    return {
      id: b.id, bank: b, order, rich: true, group: b.domain,
      multi: b.answer.length > 1 ? b.answer.length : 0,
      options: order.map(i => ({ ok: b.answer.includes(i) })),
    };
  }
  // sơ đồ theo ngôn ngữ: giữ bố cục / icon / mũi tên của bản gốc, chỉ thay chữ
  const figIn = (f, e) => !e ? f : {
    ...f, caption: e.caption || f.caption,
    nodes: Object.fromEntries(Object.entries(f.nodes).map(([id, v]) => [id, e.nodes && e.nodes[id] ? [v[0], ...e.nodes[id]] : v])),
    arrows: (f.arrows || []).map((a, k) => { const l = e.arrows && e.arrows[k]; return l == null ? a : [a[0], a[1], l, ...a.slice(3)]; }),
  };
  // nội dung câu để hiện ra, theo ngôn ngữ đang chọn (đề theo chủ đề: lấy thẳng từ câu)
  function view(q) {
    if (!q.bank) return { prompt: q.prompt, opts: q.options.map(o => o.t), why: q.options.map(o => o.why), explain: q.explain, fig: q.fig, tag: q.tag, link: q.link };
    const b = q.bank, e = uiLang === "en" && b.en && !Array.isArray(b.en) ? b.en : null, src = e || b;
    const d = domainOf(b.domain), l = b.lesson && lessons.find(x => x.id === b.lesson);
    return {
      prompt: src.q, opts: q.order.map(i => src.opts[i]), why: q.order.map(i => (src.why || b.why)[i]), explain: src.explain,
      fig: b.fig && figIn(b.fig, e && e.fig), tag: `${d.short} · ${src.topic || b.topic}`,
      link: l ? { href: `#/${l.id}/1`, label: tr("lesson", l.title) } : null,
    };
  }
  // Đề đang làm dở (KCNA và đề theo chủ đề) được lưu lại: tải lại trang, đóng tab hay tắt Chrome vẫn làm tiếp được
  // tới khi hết giờ. { [key]: { key, qs, ans, flags, i, started, endAt } }; bản cũ chỉ lưu một đề { key, … }.
  const RUN_KEY = "htb-exam-run";
  function runs() {
    const r = store.get(RUN_KEY, null) || {}, all = r.key ? { [r.key]: r } : r, now = Date.now();
    for (const k in all) if (!all[k] || !(all[k].endAt > now)) delete all[k];   // hết giờ: bỏ
    return all;
  }
  const savedRun = key => runs()[key] || null;
  const clearRun = key => { const all = runs(); delete all[key]; store.set(RUN_KEY, all); };
  // Bài nộp gần nhất của mỗi đề (chỉ trên trình duyệt này, có cả đáp án đã chọn nên không bao giờ gửi đi):
  // { [key]: { qs, ans, flags, used, timeout, at, r, n } }. Đề KCNA lưu [id, thứ tự đáp án] để đổi VI / EN vẫn được;
  // đề theo chủ đề sinh ngẫu nhiên nên lưu nguyên câu.
  const LAST_KEY = "htb-exam-last";
  const lastRun = key => { const r = (store.get(LAST_KEY, {}) || {})[key]; return r && Array.isArray(r.qs) && Array.isArray(r.ans) ? r : null; };
  const forgetRun = key => { const all = store.get(LAST_KEY, {}) || {}; delete all[key]; store.set(LAST_KEY, all); };
  function saveLast() {
    const all = store.get(LAST_KEY, {}) || {};
    all[exam.key] = { qs: exam.qs.map(q => q.bank ? [q.id, q.order] : q), ans: exam.ans, flags: exam.flags, used: exam.used,
      timeout: exam.timeout, at: Date.now(), r: exam.result.r, n: exam.qs.length };
    store.set(LAST_KEY, all);
  }
  const fmtWhen = t => { const d = new Date(t), z = v => String(v).padStart(2, "0"); return `${z(d.getHours())}:${z(d.getMinutes())} ${z(d.getDate())}/${z(d.getMonth() + 1)}`; };
  // mở lại trang kết quả của bài đã lưu (không tính điểm lại, không báo "vừa nộp" cho người khác)
  function reviewRun(cfg, last) {
    stopExam();
    exam = { ...cfg, ans: last.ans, flags: last.flags || [], i: 0, done: true, used: last.used || 0, timeout: !!last.timeout, past: last.at };
    exam.result = { ok: exam.qs.map((q, k) => isRight(q, exam.ans[k] || [])), r: 0 };
    exam.result.r = exam.result.ok.filter(Boolean).length;
    langRerender = () => exam && renderResults();
    renderResults();
    window.scrollTo({ top: 0 });
  }

  async function showKcnaIntro(slug) {
    if (!KCNA) return showExamHome();
    const setNo = slug === "ngau-nhien" ? 0 : parseInt(slug, 10);
    if (setNo !== 0 && !(setNo >= 1 && setNo <= KCNA.sets)) return showExamHome();
    examNavKey = `kcna-${setNo || "ngau-nhien"}`;
    examPage(null);
    uiLang = examLang; $("#browse").lang = uiLang;
    langRerender = () => showKcnaIntro(slug);
    const key = `kcna-${setNo || "ngau-nhien"}`, name = tr("setName", setNo);
    document.title = `${uiLang === "en" ? "Mock exam" : "Thi thử"} ${KCNA.title}: ${name} · learn-k8s-online`;
    const crumbs = crumbsHtml([`${esc(KCNA.title)}`, `<b>${name}</b>`]);
    if (!await loadAll(loadKcna(), crumbs)) return;
    const quota = kcnaQuota(), saved = savedRun(key);
    $("#browse").innerHTML = examIntroHtml({
      crumbs, title: `${KCNA.icon} ${esc(KCNA.title)}: ${name}`, bilingual: true,
      chips: `<span class="chip steps">✍️ ${tr("nQ", KCNA.questions)}</span><span class="chip time">⏱ ${tr("nMin", KCNA.minutes)}</span>${bestChip(key)}`,
      summary: setNo ? tr("sumFixed") : tr("sumRandom"),
      rules: tr("rules", KCNA.questions, KCNA.minutes, KCNA.domains.map((d, i) => tr("split", esc(d.title), quota[i])).join(", "), Math.round(KCNA.pass * 100)),
      resume: saved ? Math.ceil((saved.endAt - Date.now()) / 1000) : 0,
      last: lastRun(key),
    });
    // chữ phụ thuộc ngôn ngữ (crumbs, nhãn nút quay lại) tính lại mỗi lần vẽ nên đổi VI / EN giữa chừng vẫn đúng
    const label = setNo ? `KCNA · Đề ${setNo}` : "KCNA · Đề ngẫu nhiên";
    examOnline({ w: label }, [examPanel]);
    const cfg = qs => ({
      key, label, qs, sec: KCNA.minutes * 60, pass: KCNA.pass, persist: true, bilingual: true,
      crumbs: () => crumbsHtml([`${esc(KCNA.title)}`, `<b>${tr("setName", setNo)}</b>`]), groupLabel: () => tr("domain"),
      groups: KCNA.domains.map(d => ({ id: d.id, title: `${d.title} (${d.weight}%)` })),
      back: { href: `#/${EXAM_ROUTE}`, label: () => tr("otherSets") }, again: start,
    });
    const start = () => runExam(cfg(kcnaPick(setNo).map(id => kcnaQuestion(kcnaById(id)))));
    $("#exam-start").onclick = withName(start);
    if (saved) $("#exam-resume").onclick = withName(() => {
      const qs = saved.qs.map(([id, order]) => kcnaById(id) && kcnaQuestion(kcnaById(id), order));
      if (qs.some(q => !q)) { clearRun(key); return start(); }  // ngân hàng câu đã đổi: không khôi phục được
      runExam(cfg(qs), saved);
    });
    const last = lastRun(key);
    if (last) $("#exam-last").onclick = () => {
      const qs = last.qs.map(([id, order]) => kcnaById(id) && kcnaQuestion(kcnaById(id), order));
      if (qs.some(q => !q)) { forgetRun(key); return showKcnaIntro(slug); }  // ngân hàng câu đã đổi
      reviewRun(cfg(qs), last);
    };
    $(saved ? "#exam-resume" : "#exam-start").focus({ preventScroll: true });
  }

  // ---------- bộ chạy đề ----------
  // cfg: {key, crumbs, qs, sec, pass, groups[{id,title,href?}], groupLabel, back{href,label}, again(), persist?}
  // câu: {prompt, options[{t, ok, why?, en?}], multi, explain, fig?, link?, tag, group, en?, code?, rich?}
  function runExam(cfg, resume) {
    stopExam();
    const n = cfg.qs.length;
    exam = { ...cfg, ans: cfg.qs.map(() => []), flags: cfg.qs.map(() => false), i: 0, started: Date.now(),
      endAt: Date.now() + cfg.sec * 1000, done: false, confirm: false };
    if (resume) Object.assign(exam, { ans: resume.ans, flags: resume.flags, i: resume.i || 0, started: resume.started, endAt: resume.endAt });
    exam.timer = setInterval(tickExam, 1000);
    langRerender = () => exam && (exam.done ? renderResults() : renderExam());
    if (n) renderExam();
  }
  function saveRun() {
    if (!exam.persist || exam.done) return;
    // KCNA: [id, thứ tự đáp án] (đổi VI / EN vẫn được); đề theo chủ đề sinh ngẫu nhiên nên lưu nguyên câu
    const all = runs();
    all[exam.key] = { key: exam.key, qs: exam.qs.map(q => q.bank ? [q.id, q.order] : q), ans: exam.ans, flags: exam.flags,
      i: exam.i, started: exam.started, endAt: exam.endAt };
    store.set(RUN_KEY, all);
  }
  const examLeft = () => Math.max(0, Math.ceil((exam.endAt - Date.now()) / 1000));
  function tickExam() {
    if (!exam || exam.done) return;
    const left = examLeft(), c = $("#exam-clock");
    if (c) { c.textContent = fmtTime(left); c.parentElement.classList.toggle("low", left <= 60 || left * 10 <= exam.sec); }
    if (left <= 0) submitExam(true);
  }
  const txt = (q, s) => q.rich ? rich(s) : esc(s);
  const val = v => typeof v === "function" ? v() : v;  // chữ trong cfg có thể là hàm (đổi theo ngôn ngữ)
  // câu nhiều đáp án: nhắc số đáp án cần chọn (trừ khi đề bài đã ghi “Chọn 2 …” / “Choose 2”)
  const multiNote = (q, v) => q.multi && !/(chọn|choose)\s*\d/i.test(v.prompt) ? `<p class="muted exam-multi">${tr("pick", q.multi)}</p>` : "";
  const isRight = (q, a) => a.length === q.options.filter(o => o.ok).length && a.every(k => q.options[k].ok);

  function renderExam() {
    const q = exam.qs[exam.i], v = view(q), n = exam.qs.length, a = exam.ans[exam.i];
    const answered = exam.ans.filter(x => x.length).length, flagged = exam.flags.filter(Boolean).length, left = examLeft();
    $("#browse").innerHTML = `${val(exam.crumbs)}
      <div class="exam-bar">
        <span class="exam-clock ${left <= 60 || left * 10 <= exam.sec ? "low" : ""}" title="${tr("timeLeft")}">⏱ <b id="exam-clock">${fmtTime(left)}</b></span>
        <span class="muted">${tr("answered")} <b>${answered}/${n}</b>${flagged ? ` · 🚩 ${flagged}` : ""}</span>
        ${exam.bilingual ? langSwitch() : ""}
        <button class="btn exam-submit ${exam.confirm ? "warn" : ""}" id="exam-submit">${exam.confirm ? tr("confirm", n - answered) : tr("submit")}</button>
      </div>
      <p class="on-mini"></p>
      <section class="step-card exam-q">
        <div class="step-top"><b>${tr("qNo", exam.i + 1, n)}</b>
          <span class="exam-tools"><button class="chip-btn ${exam.flags[exam.i] ? "on" : ""}" id="exam-flag" title="${tr("flagTitle")}" aria-pressed="${exam.flags[exam.i]}">${tr("flag")}</button></span></div>
        <p class="exam-prompt">${txt(q, v.prompt)}</p>
        ${multiNote(q, v)}
        <div class="quiz-options">${q.options.map((o, k) =>
          `<button class="opt ${q.code ? "code" : ""} ${q.multi ? "multi" : ""} ${a.includes(k) ? "picked" : ""}" data-k="${k}" aria-pressed="${a.includes(k)}"><span class="key">${"ABCDE"[k]}</span><span class="t">${txt(q, v.opts[k])}</span></button>`).join("")}</div>
        <div class="exam-nav">
          <button class="btn" id="exam-prev" ${exam.i === 0 ? "disabled" : ""}>${tr("prev")}</button>
          <button class="btn go" id="exam-next">${exam.i < n - 1 ? tr("next") : tr("submit")}</button>
        </div>
      </section>
      <nav class="exam-grid" aria-label="${tr("grid")}">${exam.qs.map((_, k) =>
        `<button class="${k === exam.i ? "on" : ""} ${exam.ans[k].length ? "done" : ""} ${exam.flags[k] ? "flag" : ""}" data-q="${k}" aria-label="${tr("gridQ", k + 1)}${exam.ans[k].length ? tr("gridDone") : ""}${exam.flags[k] ? tr("gridFlag") : ""}">${k + 1}</button>`).join("")}</nav>`;
    $("#browse .quiz-options").onclick = e => { const b = e.target.closest(".opt"); if (b) examPick(+b.dataset.k); };
    $("#browse .exam-grid").onclick = e => { const b = e.target.closest("[data-q]"); if (b) examGoto(+b.dataset.q); };
    $("#exam-prev").onclick = () => examGoto(exam.i - 1);
    $("#exam-next").onclick = () => exam.i < n - 1 ? examGoto(exam.i + 1) : submitExam(false);
    $("#exam-submit").onclick = () => submitExam(false);
    $("#exam-flag").onclick = examFlag;
    saveRun();
    examOnline({ w: exam.label, q: exam.i + 1, qn: n }, [examMini, ["#browse .exam-grid", { grid: true, w: exam.label }]]);  // chỉ gửi đang ở câu nào, không gửi đáp án
  }
  // câu một đáp án: chọn là thay; câu nhiều đáp án: bấm để bật / tắt (tối đa đúng số cần chọn)
  function examPick(k) {
    const q = exam.qs[exam.i], a = exam.ans[exam.i];
    if (!q.options[k]) return;
    if (!q.multi) exam.ans[exam.i] = [k];
    else if (a.includes(k)) a.splice(a.indexOf(k), 1);
    else { if (a.length >= q.multi) a.shift(); a.push(k); }
    exam.confirm = false;
    renderExam();
  }
  function examFlag() { exam.flags[exam.i] = !exam.flags[exam.i]; renderExam(); }
  function examGoto(i) {
    if (i < 0 || i >= exam.qs.length) return;
    exam.i = i;
    exam.confirm = false;
    renderExam();
    $(".exam-q").scrollIntoView({ block: "nearest" });
  }
  // nộp: còn câu chưa làm thì bấm hai lần mới nộp; hết giờ (force) thì nộp luôn
  function submitExam(force) {
    const missing = exam.ans.filter(a => !a.length).length;
    if (!force && missing && !exam.confirm) { exam.confirm = true; return renderExam(); }
    clearInterval(exam.timer);
    exam.done = true;
    if (exam.persist) clearRun(exam.key);
    exam.used = Math.min(exam.sec, Math.round((Date.now() - exam.started) / 1000));
    exam.timeout = force;
    scoreExam();
    exam.sid = Date.now();   // mã lần nộp: bảng theo dõi đếm số lần nộp mỗi đề theo mã này (không gửi đi)
    saveLast();
    renderResults();
    window.scrollTo({ top: 0 });
  }

  // ---------- sơ đồ minh hoạ trong phần giải thích ----------
  // fig: {cols: [[id…]…], nodes: {id: [icon, nhãn, phụ?]}, arrows: [[từ, tới, nhãn?, loại?]], caption?}
  const FIG = { colW: 230, rowH: 84, w: 150, h: 52 };
  function figSvg(f) {
    const pos = {}, rows = Math.max(...f.cols.map(c => c.length));
    const W = f.cols.length * FIG.colW, H = rows * FIG.rowH + 16;
    f.cols.forEach((c, ci) => c.forEach((id, ri) => {
      pos[id] = { x: ci * FIG.colW + FIG.colW / 2, y: 8 + (ri + (rows - c.length) / 2) * FIG.rowH + FIG.rowH / 2 };
    }));
    const ids = Object.keys(pos);
    const arrows = figArrows(f, pos, ids);
    // khung hình: các hộp + chỗ các đường cong vòng ra ngoài
    const xs = [0, W, ...arrows.flatMap(a => a.pts.map(p => p.x))], ys = [0, H, ...arrows.flatMap(a => a.pts.map(p => p.y))];
    const vx = Math.floor(Math.min(...xs) - 12), vy = Math.floor(Math.min(...ys) - 12);
    const vw = Math.ceil(Math.max(...xs) + 12) - vx, vh = Math.ceil(Math.max(...ys) + 12) - vy;
    // nhãn vừa khoảng trống giữa hai hộp thì ghi thẳng trên mũi tên; dài hơn thì ghi số ①② và chú thích dưới hình
    const legend = [];
    arrows.forEach(a => {
      const { x: mx, y: my } = a.pts[Math.floor(a.pts.length / 2)];
      const lw = a.label ? [...a.label].length * 6.4 + 12 : 0;
      a.line = `<path class="fig-edge ${a.type}" d="M${a.pts.map(p => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join("L")}" fill="none" marker-end="url(#fig-arr-${a.type})"/>`;
      a.tag = "";
      if (a.label && lw <= a.len - 14 && !a.bent) a.tag = `<g class="fig-label"><rect x="${mx - lw / 2}" y="${my - 10}" width="${lw}" height="18" rx="5"/><text x="${mx}" y="${my + 3}" text-anchor="middle">${esc(a.label)}</text></g>`;
      else if (a.label) { legend.push(a.label); a.tag = `<g class="fig-num"><circle cx="${mx}" cy="${my}" r="9"/><text x="${mx}" y="${my + 3.5}" text-anchor="middle">${legend.length}</text></g>`; }
    });
    const boxes = Object.entries(f.nodes).map(([id, [icon, label, sub]]) => {
      const p = pos[id]; if (!p) return "";
      const x = p.x - FIG.w / 2, y = p.y - FIG.h / 2;
      return `<g class="fig-node"><rect class="shadow" x="${x + 2}" y="${y + 3}" width="${FIG.w}" height="${FIG.h}" rx="10"/>
        <rect class="box" x="${x}" y="${y}" width="${FIG.w}" height="${FIG.h}" rx="10"/>
        <text class="icon" x="${x + 10}" y="${y + 33}">${esc(icon)}</text>
        <text class="label" x="${x + 40}" y="${y + (sub ? 22 : 30)}">${esc(label)}</text>
        ${sub ? `<text class="sub" x="${x + 40}" y="${y + 38}">${esc(sub)}</text>` : ""}</g>`;
    }).join("");
    const markers = ["req", "res", "hs", "fail"].map(t =>
      `<marker id="fig-arr-${t}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" class="fig-head ${t}"/></marker>`).join("");
    return `<figure class="exam-fig"><div class="fig-scroll"><svg viewBox="${vx} ${vy} ${vw} ${vh}" style="max-width:${vw}px;min-width:${Math.round(vw * .8)}px" role="img" aria-label="${esc(f.caption || tr("figAlt"))}"
        data-arrows='${esc(JSON.stringify(arrows.map(a => [a.pts.filter((_, i) => i % 3 === 0 || i === a.pts.length - 1).map(p => [Math.round(p.x), Math.round(p.y)]), a.type])))}'>
      <defs>${markers}</defs>${arrows.map(a => a.line).join("")}${boxes}${arrows.map(a => a.tag).join("")}<g class="fig-packets"></g></svg></div>
      ${legend.length ? `<ol class="fig-legend">${legend.map(l => `<li>${esc(l)}</li>`).join("")}</ol>` : ""}
      <figcaption>${f.caption ? rich(f.caption) + " " : ""}<button class="fig-replay" title="${tr("replay")}">↻</button></figcaption></figure>`;
  }
  // đường đi của từng mũi tên: thẳng nếu không cắt hộp nào khác; bị chắn thì uốn cong (đường bậc hai),
  // lệch dần sang hai bên tới khi thoáng. pts = các điểm dọc đường (để vẽ, đặt nhãn và cho gói tin chạy theo)
  function figArrows(f, pos, ids) {
    const inBox = (x, y, P, pad) => Math.abs(x - P.x) < FIG.w / 2 + pad && Math.abs(y - P.y) < FIG.h / 2 + pad;
    const edge = (A, T) => {  // điểm trên mép hộp A theo hướng tới điểm T
      const dx = T.x - A.x, dy = T.y - A.y;
      const t = Math.min((FIG.w / 2 + 3) / Math.abs(dx || 1e-9), (FIG.h / 2 + 3) / Math.abs(dy || 1e-9));
      return { x: A.x + dx * t, y: A.y + dy * t };
    };
    const curve = (A, B, off) => {
      const nx = -(B.y - A.y), ny = B.x - A.x, nl = Math.hypot(nx, ny) || 1;
      const C = { x: (A.x + B.x) / 2 + nx / nl * off * 2, y: (A.y + B.y) / 2 + ny / nl * off * 2 };  // điểm điều khiển
      const p0 = edge(A, off ? C : B), p1 = edge(B, off ? C : A), pts = [];
      for (let i = 0; i <= 24; i++) {
        const t = i / 24, u = 1 - t;
        pts.push(off ? { x: u * u * p0.x + 2 * u * t * C.x + t * t * p1.x, y: u * u * p0.y + 2 * u * t * C.y + t * t * p1.y }
          : { x: p0.x + (p1.x - p0.x) * t, y: p0.y + (p1.y - p0.y) * t });
      }
      return pts;
    };
    return (f.arrows || []).filter(([a, b]) => pos[a] && pos[b] && a !== b).map(([a, b, label, type = "req"], k) => {
      const others = ids.filter(id => id !== a && id !== b).map(id => pos[id]);
      const clear = pts => !pts.some(p => others.some(P => inBox(p.x, p.y, P, 4)));
      let pts = curve(pos[a], pos[b], 0), bent = false;
      if (!clear(pts)) for (const off of [40, -40, 70, -70, 100, -100, 140, -140]) {
        const c = curve(pos[a], pos[b], off);
        if (clear(c)) { pts = c; bent = true; break; }
      }
      const len = pts.reduce((n, p, i) => i ? n + Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) : 0, 0);
      return { k, type, label, pts, len, bent };
    });
  }
  // cho gói tin chạy lần lượt trên các mũi tên của sơ đồ (lúc sơ đồ hiện ra, hoặc bấm ↻)
  function playFig(svg) {
    const g = svg.querySelector(".fig-packets"), arrows = JSON.parse(svg.dataset.arrows || "[]");
    g.innerHTML = "";
    arrows.forEach(([pts, type], k) => {
      const c = document.createElementNS(SVG, "circle");
      c.setAttribute("r", 6); c.setAttribute("class", `fig-packet ${type}`);
      c.setAttribute("cx", 0); c.setAttribute("cy", 0); c.style.opacity = 0;
      g.appendChild(c);
      // gói “fail” dừng ở 62% quãng đường như trên sơ đồ bài học
      const path = type === "fail" ? pts.slice(0, Math.max(2, Math.round(pts.length * .62))) : pts;
      if (!c.animate) return;
      c.animate(path.map(([x, y]) => ({ transform: `translate(${x}px,${y}px)`, opacity: 1 })),
        { duration: 800, delay: k * 750, easing: "ease-in-out", fill: "both" });
    });
  }
  // sơ đồ chỉ chạy khi cuộn tới (trang kết quả có thể có hàng chục sơ đồ)
  const figObserver = "IntersectionObserver" in window ? new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { figObserver.unobserve(e.target); playFig(e.target); }
  }), { threshold: .5 }) : null;
  $("#browse").addEventListener("click", e => {
    const b = e.target.closest(".fig-replay");
    if (b) playFig(b.closest(".exam-fig").querySelector("svg"));
  });

  // ---------- kết quả ----------
  // Bài làm gửi lên /sheets sau khi nộp. KCNA: "k|id,thứ tự đáp án,đáp án chọn;…" (chữ lấy lại từ ngân hàng câu,
  // nên xem được cả VI / EN và giải thích). Đề theo chủ đề sinh ngẫu nhiên nên gửi nguyên chữ:
  // "t|" + JSON [[câu, [đáp án…], các chỉ số đúng, các chỉ số đã chọn, code?, tên bài], …]. Chỉ số là chữ số (≤ 8 đáp án).
  const SHEET_MAX = 20000, clip = (s, n) => String(s == null ? "" : s).slice(0, n);
  function packSheet() {
    const pick = k => (exam.ans[k] || []).join("");
    if (exam.qs.every(q => q.bank)) return "k|" + exam.qs.map((q, k) => `${q.id},${q.order.join("")},${pick(k)}`).join(";");
    let lim = 400;
    for (;;) {   // quá dài thì cắt bớt chữ cho vừa giới hạn của database
      const s = "t|" + JSON.stringify(exam.qs.map((q, k) => [clip(q.prompt, lim), q.options.map(o => clip(o.t, lim / 2)),
        q.options.map((o, i) => (o.ok ? i : "")).join(""), pick(k), q.code ? 1 : 0, clip(q.group, 60)]));
      if (s.length <= SHEET_MAX || lim < 40) return s.length <= SHEET_MAX ? s : "";
      lim = Math.floor(lim * .7);
    }
  }
  // Giải bài làm của người khác (dữ liệu không tin cậy) thành [{prompt, opts, ok, pick, why?, explain?, tag, rich, code}]
  const digits = (s, n) => [...new Set(String(s || "").replace(/[^0-7]/g, "").split("").map(Number))].filter(i => i < n);
  window.HTB_DECODE_SHEET = async a => {
    a = String(a || "");
    try {
      if (a.startsWith("k|")) {
        if (!KCNA) return null;
        await Promise.all(loadKcna());
        return a.slice(2).split(";").slice(0, 200).map(part => {
          const [id, ord, pk] = part.split(","), b = kcnaById(id);
          if (!b) return { prompt: uiLang === "en" ? "(This question was removed from the bank.)" : "(Câu này đã bị xoá khỏi ngân hàng câu.)", opts: [], ok: [], pick: [] };
          let order = digits(ord, b.opts.length);
          if (order.length !== b.opts.length) order = b.opts.map((_, i) => i);
          const q = kcnaQuestion(b, order), v = view(q);
          return { prompt: v.prompt, opts: v.opts, why: v.why, explain: v.explain, tag: v.tag, rich: true,
            ok: q.options.map((o, i) => (o.ok ? i : -1)).filter(i => i >= 0), pick: digits(pk, order.length) };
        });
      }
      if (a.startsWith("t|")) {
        const arr = JSON.parse(a.slice(2));
        if (!Array.isArray(arr)) return null;
        return arr.slice(0, 200).filter(Array.isArray).map(([p, os, ok, pk, code, g]) => {
          const opts = (Array.isArray(os) ? os : []).slice(0, 8).map(o => clip(o, 400));
          return { prompt: clip(p, 600), opts, ok: digits(ok, opts.length), pick: digits(pk, opts.length), code: !!code, tag: clip(g, 60), rich: false };
        });
      }
    } catch (e) { /* hỏng: coi như không đọc được */ }
    return null;
  };
  function scoreExam() {
    const n = exam.qs.length, ok = exam.qs.map((q, k) => isRight(q, exam.ans[k])), r = ok.filter(Boolean).length;
    exam.result = { ok, r };
    const prev = examScores[exam.key];
    if (!prev || r / n >= prev.best / prev.total) { examScores[exam.key] = { best: r, total: n }; store.set("htb-exam", examScores); }
    renderNav();
  }
  function renderResults() {
    const n = exam.qs.length, { ok, r } = exam.result, pct = Math.round(r / n * 100), pass = r / n >= exam.pass, timeout = exam.timeout;
    // kết quả theo nhóm (bài / domain): nhóm nào sai nhiều xếp lên đầu để ôn trước
    const byGroup = exam.groups.map(g => {
      const ks = exam.qs.map((q, k) => q.group === g.id ? k : -1).filter(k => k >= 0);
      return { g, total: ks.length, right: ks.filter(k => ok[k]).length };
    }).filter(x => x.total);
    if (!exam.bilingual) byGroup.sort((a, b) => a.right / a.total - b.right / b.total);
    // phân loại từng câu để lọc khi xem lại: đúng / sai / bỏ trống
    const rvKind = k => ok[k] ? "ok" : exam.ans[k].length ? "bad" : "bad skip";
    const review = k => {
      const q = exam.qs[k], v = view(q), a = exam.ans[k];
      return `<li id="rv-${k}" class="${rvKind(k)}${exam.flags && exam.flags[k] ? " flag" : ""}"><div class="step-top"><b>${ok[k] ? "✓" : a.length ? "✕" : "○"} ${tr("qLabel", k + 1)}${exam.flags && exam.flags[k] ? " 🚩" : ""}</b><span class="muted">${esc(v.tag)}</span></div>
        <p class="exam-prompt">${txt(q, v.prompt)}</p>
        ${multiNote(q, v)}
        <div class="quiz-options">${q.options.map((o, kk) =>
          `<div class="opt ${q.code ? "code" : ""} ${o.ok ? "right" : a.includes(kk) ? "wrong" : ""}"><span class="key">${"ABCDE"[kk]}</span>
            <span class="t">${txt(q, v.opts[kk])}${a.includes(kk) ? ` <i class="mine">${tr("mine")}</i>` : ""}${v.why[kk] ? `<span class="why">${rich(v.why[kk])}</span>` : ""}</span></div>`).join("")}</div>
        ${!a.length ? `<p class="muted">${tr("noAns")}</p>` : ""}
        <p class="takeaway ${ok[k] ? "ok" : "bad"}">💡 ${txt(q, v.explain)}${v.link ? ` <a href="${v.link.href}">↩ ${esc(v.link.label)}</a>` : ""}</p>
        ${v.fig ? figSvg(v.fig) : ""}</li>`;
    };
    // xem lại toàn bộ bài theo đúng thứ tự câu, lọc nhanh theo loại; bộ lọc giữ nguyên khi đổi ngôn ngữ
    const idx = exam.qs.map((_, k) => k), flags = exam.flags || [];
    const counts = { all: idx.length, wrong: idx.filter(k => !ok[k] && exam.ans[k].length).length,
      skip: idx.filter(k => !exam.ans[k].length).length, right: r, flag: idx.filter(k => flags[k]).length };
    const filters = ["all", "wrong", "skip", "right", "flag"].filter(f => f === "all" || counts[f]);
    if (!filters.includes(exam.rvFilter)) exam.rvFilter = "all";
    $("#browse").innerHTML = `${val(exam.crumbs)}
      <div class="lesson-head"><h1>${tr("resTitle")}</h1>
        <div class="chips"><span class="chip steps">${tr("resQ", r, n)}</span><span class="chip time">⏱ ${fmtTime(exam.used)}</span>${bestChip(exam.key)}${exam.bilingual ? langSwitch() : ""}</div></div>
      <section class="step-card">
        ${exam.past ? `<p class="takeaway">${tr("pastNote", fmtWhen(exam.past))}</p>` : ""}
        ${timeout ? `<p class="takeaway bad">${tr("timeout")}</p>` : ""}
        <p><span class="big-score">${pct}%</span> ${pct === 100 ? tr("perfect") : pass ? tr("passMsg") : tr("failMsg", Math.round(exam.pass * 100))}</p>
        <table class="exam-table"><thead><tr><th>${val(exam.groupLabel)}</th><th>${tr("colRight")}</th><th></th></tr></thead><tbody>${byGroup.map(x => {
          const p = Math.round(x.right / x.total * 100);
          return `<tr><td>${esc(x.g.title)}</td><td class="${x.right / x.total < exam.pass ? "bad" : "ok"}">${x.right}/${x.total}</td>
            <td>${x.g.href ? (x.right < x.total ? `<a href="${x.g.href}">${tr("review")}</a>` : "✓") : `<span class="meter" aria-label="${p}%"><i style="width:${p}%"></i></span>`}</td></tr>`;
        }).join("")}</tbody></table>
        <div class="exam-nav">
          <button class="btn" id="exam-again">${tr("again")}</button>
          <a class="btn go" href="${exam.back.href}">${esc(val(exam.back.label))} →</a>
        </div>
      </section>
      <section class="step-card on-panel"></section>
      <h2 class="exam-h2" id="rv-top">${tr("rvH")}</h2>
      <p class="muted exam-rv-note">${tr("rvNote")}</p>
      <div class="exam-filter" role="group" aria-label="${tr("rvH")}">${filters.map(f =>
        `<button class="chip-btn ${exam.rvFilter === f ? "on" : ""}" data-f="${f}" aria-pressed="${exam.rvFilter === f}">${tr("rv_" + f, counts[f])}</button>`).join("")}</div>
      <nav class="exam-grid rv" aria-label="${tr("grid")}">${idx.map(k =>
        `<button data-q="${k}" class="${rvKind(k)}${flags[k] ? " flag" : ""}" title="${tr("gridQ", k + 1)}">${k + 1}</button>`).join("")}</nav>
      <ol class="exam-review">${idx.map(review).join("")}</ol>`;
    $("#exam-again").onclick = withName(exam.again);
    // kết quả theo phần cho bảng theo dõi: "tên phần|đúng|tổng|các câu sai"
    const gs = exam.groups.map(g => {
      const ks = exam.qs.map((q, k) => q.group === g.id ? k : -1).filter(k => k >= 0);
      const title = String(val(g.title)).replace(/[|;]/g, "/").slice(0, 40);
      return ks.length ? `${title}|${ks.filter(k => ok[k]).length}|${ks.length}|${ks.filter(k => !ok[k]).map(k => k + 1).join(" ")}` : "";
    }).filter(Boolean).join(";");
    // xem lại bài cũ: chỉ báo "đang xem đề", không gửi lại kết quả như bài vừa nộp.
    // an = bài làm (câu + đáp án đã chọn), chỉ gửi sau khi nộp để người khác bấm "Xem bài làm" trên bảng theo dõi
    examOnline(exam.past ? { w: exam.label } : { w: exam.label, f: 1, st: r, qn: n, p: pass ? 1 : 0, gs, sid: exam.sid, an: packSheet() }, [examPanel]);
    if (figObserver) document.querySelectorAll("#browse .exam-fig svg").forEach(s => figObserver.observe(s));
    else document.querySelectorAll("#browse .exam-fig svg").forEach(playFig);
    const match = (f, li) => f === "all" || (f === "wrong" ? li.matches(".bad:not(.skip)") : f === "skip" ? li.matches(".skip")
      : f === "right" ? li.matches(".ok") : li.matches(".flag"));
    const applyFilter = () => document.querySelectorAll("#browse .exam-review > li").forEach(li => { li.hidden = !match(exam.rvFilter, li); });
    applyFilter();
    $("#browse .exam-filter").onclick = e => {
      const b = e.target.closest("[data-f]");
      if (!b) return;
      exam.rvFilter = b.dataset.f;
      document.querySelectorAll("#browse .exam-filter [data-f]").forEach(x => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); });
      applyFilter();
    };
    // bấm số câu: nhảy tới câu đó (bỏ lọc nếu câu đang bị ẩn)
    $("#browse .exam-grid.rv").onclick = e => {
      const b = e.target.closest("[data-q]"), li = b && $("#rv-" + b.dataset.q);
      if (!li) return;
      if (li.hidden) $("#browse .exam-filter [data-f=all]").click();
      li.scrollIntoView({ behavior: "smooth", block: "start" });
    };
  }

  // phím tắt khi đang thi
  function examKey(e) {
    if (!exam || exam.done || e.ctrlKey || e.metaKey || e.altKey || e.target.closest("button, a") && e.key === "Enter") return;
    const k = "12345".indexOf(e.key) >= 0 ? "12345".indexOf(e.key) : "abcde".indexOf(e.key.toLowerCase());
    if (k >= 0 && e.key.length === 1) return examPick(k);
    if (e.key.toLowerCase() === "f") examFlag();
    else if (e.key === "ArrowRight") examGoto(exam.i + 1);
    else if (e.key === "ArrowLeft") examGoto(exam.i - 1);
  }

  // ---------- phím tắt ----------
  addEventListener("keydown", e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); $("#search").focus(); return; }
    if (e.key === "Escape") { document.body.classList.remove("nav-open"); if (document.activeElement === $("#search")) $("#search").blur(); return; }
    if (e.target.closest("input, textarea")) return;
    if (mode === "exam") return examKey(e);
    if (!lesson) return;
    if (mode === "quiz") {
      const node = e.target.closest && e.target.closest("#stage .node");
      if (node && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); return pickNode(node.dataset.id); }
      const k = "1234".indexOf(e.key) >= 0 ? "1234".indexOf(e.key) : "abcd".indexOf(e.key.toLowerCase());
      if (k >= 0 && e.key.length === 1) return choose(k);
      if (e.key === "ArrowRight" || (e.key === "Enter" && !e.target.closest("button, a"))) quizNext();
      return;
    }
    if (e.key === "ArrowRight") next();
    else if (e.key === "ArrowLeft") back();
    else if (e.key.toLowerCase() === "r") animateStep();
    else if (e.key.toLowerCase() === "v") toggleVoice();
    else if (e.key === " " && !e.target.closest("button, a")) { e.preventDefault(); togglePlay(); }
  });

  // ---------- tab Thực hành: mini game (thư mục thuc-hanh/, tải khi mở tab lần đầu) ----------
  // game.css, levels.js, nhân vật (fx/sheets.js + nhan-vat.js), đấu trường (dau-truong.js; gói fx/pixelfx.js tự tải khi cần) và "Ai đang chơi" (loadOnline) tải song song; game.js đọc dữ liệu từ levels.js nên tải sau cùng.
  let gameLoading = null;
  const loadGame = () => Promise.all([loadStyle("thuc-hanh/game.css"), loadScript("thuc-hanh/levels.js"),
    loadScript("thuc-hanh/fx/sheets.js"), loadScript("thuc-hanh/nhan-vat.js"), loadScript("thuc-hanh/dau-truong.js"),
    loadOnline()])
    .then(() => loadScript("thuc-hanh/game.js"));
  async function showGame(id) {
    leaveLesson();
    topic = null; mode = "game"; gameNavKey = id || null;
    setTabs(`#/${QUIZ_ROUTE}/${lessons[0].id}`);
    const tk = navToken;
    if (!window.HTB_GAME) {
      $("#browse").innerHTML = `<div class="crumbs">🎮 Thực hành</div><p class="lesson-summary">Đang tải màn chơi…</p>`;
      renderNav();
      try { await (gameLoading ||= loadGame()); }
      catch (e) {
        gameLoading = null;
        if (tk === navToken) $("#browse .lesson-summary").textContent = "⚠️ Không tải được màn chơi. Kiểm tra mạng rồi tải lại trang.";
        return;
      }
      if (tk !== navToken || mode !== "game") return;
    }
    HTB_GAME.render($("#browse"), id, { onScore: renderNav });
    renderNav();
    window.scrollTo({ top: 0 });
  }

  // ---------- khởi động: đọc #/bai/buoc hoặc #/kiem-tra/bai trên địa chỉ ----------
  const fromHash = () => {
    const [, a, b, c] = location.hash.split("/");
    if (!a) showHome();
    else if (a === TOPIC_ROUTE) showTopic(b);
    else if (a === EXAM_ROUTE) b === "kcna" ? (c ? showKcnaIntro(c) : showExamHome()) : b ? showExamIntro(b) : showExamHome();
    else if (a === GAME_ROUTE) gameOpen() ? showGame(b) : location.replace("#/");
    else if (a === QUIZ_ROUTE) startQuiz(b || (lesson && lesson.id));
    else go(a, (parseInt(b, 10) || 1) - 1);
  };
  addEventListener("hashchange", fromHash);
  if (!gameOpen()) $("#tab-game").style.display = "none";
  fromHash();
})();
