/* learn-k8s-online — bộ chạy bài học: danh sách bài, vẽ sơ đồ SVG, chạy gói tin theo từng bước, lưu tiến độ.
   Hai chế độ dùng chung sơ đồ: Học (#/<bài>/<bước>) và Kiểm tra (#/kiem-tra/<bài>).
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
  const QUIZ_ROUTE = "kiem-tra", TOPIC_ROUTE = "chu-de";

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
  function renderNav() {
    const q = fold($("#search").value.trim()), quizMode = mode === "quiz";
    let html;
    if (q) {  // đang tìm: tìm trong mọi chủ đề
      html = moduleBlocks(modules, q, "button", false)
        || `<p class="empty-search">Không có bài nào khớp “${esc($("#search").value)}”.</p>`;
    } else if (!topic) {  // trang chọn chủ đề: thanh bên liệt kê các chủ đề
      html = `<div class="module"><div class="module-title"><span>Chủ đề</span></div>` + topics.map(t => {
        const [ok, total] = topicCount(t);
        return `<a class="lesson-link topic-link" href="#/${TOPIC_ROUTE}/${t.id}"><span class="no">${t.icon}</span>
          <span><span class="t">${esc(t.title)}</span><span class="s">${total} bài · ${ok} ${quizMode ? "đã đạt" : "đã học"}</span></span></a>`;
      }).join("") + `</div>`;
    } else {  // trong một chủ đề: nút quay ra + các nhóm bài của chủ đề đó
      const t = topicById(topic), [ok, total] = topicCount(t);
      html = `<a class="topic-back" href="#/">← Tất cả chủ đề</a>
        <a class="topic-head" href="#/${TOPIC_ROUTE}/${t.id}"><span>${t.icon} ${esc(t.title)}</span><span>${ok}/${total}</span></a>`
        + moduleBlocks(topicModules(topic), "", "button", true);
    }
    $("#lesson-nav").innerHTML = html;
    $("#progress-pill").textContent = quizMode
      ? `${lessons.filter(l => passed(l.id)).length}/${lessons.length} đạt`
      : `${done.size}/${lessons.length} bài`;
    $("#progress-pill").title = quizMode ? "Số bài kiểm tra đạt từ 80% trở lên" : "Số bài đã học xong";
    $(".side-note").textContent = quizMode
      ? "Đúng từ 80% là đạt. Điểm cao nhất lưu trên trình duyệt này."
      : "Tiến độ lưu ngay trên trình duyệt này.";
  }
  $("#lesson-nav").onclick = e => {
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
    lesson = l; mode = m; topic = topicOf(l);
    document.body.classList.remove("browsing");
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
  // tab “Học” luôn về trang chọn chủ đề; tab “Kiểm tra” tới bài kiểm tra quizHref
  function setTabs(quizHref) {
    $("#tab-learn").classList.toggle("on", mode === "learn");
    $("#tab-quiz").classList.toggle("on", mode === "quiz");
    $("#tab-learn").href = "#/";
    $("#tab-quiz").href = quizHref;
  }
  // thoát bài đang mở (dừng gói tin, huỷ bài đang tải) để vẽ trang duyệt
  function leaveLesson() {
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

  // ---------- phím tắt ----------
  addEventListener("keydown", e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); $("#search").focus(); return; }
    if (e.key === "Escape") { document.body.classList.remove("nav-open"); if (document.activeElement === $("#search")) $("#search").blur(); return; }
    if (e.target.closest("input, textarea") || !lesson) return;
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

  // ---------- khởi động: đọc #/bai/buoc hoặc #/kiem-tra/bai trên địa chỉ ----------
  const fromHash = () => {
    const [, a, b] = location.hash.split("/");
    if (!a) showHome();
    else if (a === TOPIC_ROUTE) showTopic(b);
    else if (a === QUIZ_ROUTE) startQuiz(b || (lesson && lesson.id));
    else go(a, (parseInt(b, 10) || 1) - 1);
  };
  addEventListener("hashchange", fromHash);
  fromHash();
})();
