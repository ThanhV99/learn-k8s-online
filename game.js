/* learn-k8s-online — tab Thực hành (#/thuc-hanh): mini game dựng trên sơ đồ.
   Hai kiểu màn:
   - "build" (Kiến trúc sư cụm): kéo linh kiện (COMP) từ khay vào bản đồ, kéo dây từ chấm ● của hộp này sang hộp khác
     theo luật nối (COMP[x].to), bấm 🔍 Kiểm tra đường đi hoặc ▶ Chạy thử. Mô phỏng theo luật đơn giản, không chạy
     Kubernetes thật: Service chọn Pod theo nhãn, mỗi Pod gánh POD_RPS req/s, scheduler đặt Pod vào node sống đang ít
     Pod nhất, node chết thì mất Pod trên đó, Pod thiếu ConfigMap thì CrashLoop, rolling update theo maxSurge /
     maxUnavailable / readiness. Màn có autoWire: dây Service → Deployment tự đặt selector theo nhãn; màn không có
     autoWire: dây chỉ là ý định, selector phải tự chọn (lệch là hỏng, như thật).
   - "incident" (Trực ca đêm): hệ thống đang hỏng; chạy lệnh để chẩn đoán rồi chọn cách sửa.
   app.js lo route, tab và thanh bên; file này vẽ vào phần tử được giao (window.HTB_GAME.render). */
(() => {
  const SVG = "http://www.w3.org/2000/svg";
  // bản đồ màn "build": vùng lắp linh kiện bên trái (x < EDIT_W), các node (máy chạy Pod) xếp dọc bên phải
  const VW = 1000, VH = 500, EDIT_W = 640, ZONE_X = 656, ZONE_W = 334;
  const IW = 900, IH = 460;                 // sơ đồ màn "incident"
  const BW = 150, BH = 54, PW = 98, PH = 42;
  const POD_RPS = 10, NODE_COST = 4, POD_COST = 1, WARM = 2;  // WARM: số nhịp một Pod v2 cần để khởi động xong
  const STORE = "htb-game";
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const clone = o => JSON.parse(JSON.stringify(o));
  let best = {};
  try { best = JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { best = {}; }
  const saveBest = (id, s) => {
    if (s <= (best[id] || 0)) return;
    best[id] = s;
    try { localStorage.setItem(STORE, JSON.stringify(best)); } catch (e) { /* chế độ riêng tư: bỏ qua */ }
  };

  // ======================================================================
  // BỘ LINH KIỆN: icon, luật nối dây (to: loại được nối tới), giải thích
  // ======================================================================
  const COMP = {
    user: { icon: "🌍", name: "Khách", to: ["ingress"], max: { ingress: 1 } },
    ingress: { icon: "🚪", name: "Ingress", to: ["service"], max: { service: 1 },
      tip: "Cửa vào từ Internet: nhận request HTTP theo host (shop.vn) rồi chuyển vào một Service." },
    service: { icon: "🔀", name: "Service", to: ["deployment", "statefulset"], max: { deployment: 1, statefulset: 1, any: 1 },
      tip: "Địa chỉ ổn định (IP + tên DNS) đứng trước một nhóm Pod. Nó chọn Pod theo nhãn (selector) và chia đều request. Request đi thẳng từ Service tới Pod; Deployment chỉ quản lý Pod, không nằm trên đường đi." },
    deployment: { icon: "🗂️", name: "Deployment", to: ["service", "configmap"], max: { service: 1 }, workload: true,
      tip: "Giữ đủ số Pod giống hệt nhau đang chạy. Pod không có danh tính riêng: chết thì Deployment tạo Pod mới thay." },
    statefulset: { icon: "🧱", name: "StatefulSet", to: ["configmap"], workload: true,
      tip: "Như Deployment nhưng mỗi Pod có tên cố định (db-0, db-1…) và ổ đĩa riêng: hợp để chạy database." },
    configmap: { icon: "📄", name: "ConfigMap", to: [],
      tip: "Cấu hình dạng key/value hoặc file. Nối dây từ Deployment sang ConfigMap = mount cấu hình vào Pod." },
    node: { icon: "🖥️", name: "Node", zone: true,
      tip: "Máy chạy Pod. Scheduler tự xếp Pod lên node; mỗi node chứa được số Pod có hạn." },
  };
  const short = { user: "Khách", ingress: "Ingress", service: "svc", deployment: "deploy", statefulset: "sts", configmap: "cm" };
  // vì sao không nối được A → B (hiện khi thả dây sai chỗ)
  function whyNot(A, B) {
    const a = A.type, b = B.type;
    if (b === "user") return "Khách là điểm bắt đầu của request: không nối dây ngược về Khách.";
    if (a === "configmap") return "ConfigMap chỉ là dữ liệu cấu hình, nó không gửi request đi đâu. Hãy kéo dây từ Deployment sang ConfigMap.";
    if (a === "user" && b === "service") return "Service kiểu ClusterIP chỉ có IP bên trong cụm. Khách từ Internet phải vào qua Ingress.";
    if (a === "user") return `Khách không gọi thẳng ${COMP[b].name} được: phải đi Khách → Ingress → Service.`;
    if (a === "ingress" && COMP[b].workload) return `Ingress chỉ chuyển request tới Service, không chuyển thẳng vào ${COMP[b].name}.`;
    if (a === "ingress") return "Ingress chỉ chuyển request tới Service.";
    if (a === "service" && b === "service") return "Service không trỏ sang Service khác: nó chọn Pod (của Deployment / StatefulSet) theo nhãn.";
    if (a === "service" && b === "configmap") return "Service chỉ chuyển request tới Pod. ConfigMap được mount vào Pod: kéo dây từ Deployment sang nó.";
    if (a === "service" && b === "ingress") return "Chiều đi của request là Ingress → Service, không phải ngược lại.";
    if (COMP[a].workload && COMP[b].workload) return "App gọi app khác phải đi qua Service (tên DNS ổn định như db), không gọi thẳng Deployment / StatefulSet.";
    if (COMP[a].workload && b === "ingress") return "Ingress là cửa vào từ Internet; các app trong cụm gọi nhau qua Service.";
    if (a === "statefulset" && b === "service") return "Trong màn này database không cần gọi ra app nào khác.";
    return `Không nối ${COMP[a].name} → ${COMP[b].name} được.`;
  }

  // ======================================================================
  // DỮ LIỆU MÀN CHƠI
  // ======================================================================
  const CHAPTERS = [
    { id: "build", icon: "🏗️", title: "Kiến trúc sư cụm",
      summary: "Kéo linh kiện Kubernetes vào bản đồ, kéo dây nối chúng lại, rồi kiểm tra đường đi và chạy thử: gói tin chạy thật theo dây bạn nối." },
    { id: "incident", icon: "🚨", title: "Trực ca đêm",
      summary: "Hệ thống đang lỗi lúc 2 giờ sáng. Chạy lệnh kubectl để tìm nguyên nhân, rồi chọn cách sửa đúng." },
  ];
  const USER = { id: "user", type: "user", x: 90, y: 110, locked: true };
  const LEVELS = [
    // ---------- Kiến trúc sư cụm ----------
    {
      id: "mo-quan", chapter: "build", title: "Mở quán online", lesson: "k8s-service", autoWire: true,
      brief: "Quán bánh mì muốn nhận đơn qua <b>shop.vn</b>. Trong cụm đã có Deployment <code>api</code> của đội khác. Việc của bạn: đưa trang web ra Internet.",
      goals: ["Khách gõ shop.vn phải tới được Pod của web (image <code>web:v1</code>)", "Không để request của khách lọt sang Pod api"],
      nodes: [{ name: "node-1", cap: 3 }, { name: "node-2", cap: 3 }],
      items: [USER, { id: "api", type: "deployment", x: 470, y: 430, name: "api", label: "app=api", replicas: 1, image: "api:v3", locked: true, fixed: true }],
      wires: [],
      tray: { ingress: 1, service: 1, deployment: 1 },
      names: { deployment: ["web"] },
      specs: { web: { image: "web:v1", replicas: 1 } },
      fields: ["replicas"],
      flow: ["web"],
      solution: {
        items: [{ ref: "ing", type: "ingress", x: 270, y: 110 }, { ref: "svc", type: "service", x: 470, y: 110 }, { ref: "web", type: "deployment", x: 470, y: 280, replicas: 2 }],
        wires: [["user", "ing"], ["ing", "svc"], ["svc", "web"]],
        steps: ["Kéo 🚪 Ingress, 🔀 Service và 🗂️ Deployment vào bản đồ (Deployment mới tên là web).", "Nối Khách → Ingress → Service.",
          "Nối Service → <b>deploy web</b>, không phải deploy api. Selector của Service tự thành <code>app=web</code>.", "Bấm vào deploy web, tăng replicas lên 2."],
        explain: "Ingress nhận request theo host shop.vn rồi chuyển vào Service. Service chọn Pod theo nhãn <code>app=web</code>; Pod của api mang nhãn <code>app=api</code> nên không bị chọn. Chạy 2 replica để một Pod chết (hoặc đang được thay) vẫn còn Pod khác phục vụ.",
      },
      tests: [{ name: "10 khách vào shop.vn", rps: 10 }],
      stars: [
        ["Qua hết bài test", () => true],
        ["web chạy từ 2 replica trở lên (một Pod chết vẫn còn Pod khác)", c => c.wl("web").replicas >= 2],
        ["Chạy hỏng không quá 1 lần", c => c.S.fails <= 1],
      ],
    },
    {
      id: "goi-db", chapter: "build", title: "Web lưu đơn vào database", lesson: "k8s-wordpress-mysql", autoWire: true,
      brief: "Shop thêm chức năng đặt hàng: Pod web phải lưu đơn vào database. Bản <code>web:v2</code> đọc cấu hình (địa chỉ db) từ ConfigMap <code>web-config</code>; database chạy bằng StatefulSet <code>db</code> (postgres).",
      goals: ["Khách → Ingress → Service → Pod web", "Pod web gọi db qua một Service (không gọi thẳng StatefulSet)", "web cần ConfigMap web-config, thiếu là khởi động lỗi"],
      nodes: [{ name: "node-1", cap: 3 }, { name: "node-2", cap: 3 }],
      items: [USER],
      wires: [],
      tray: { ingress: 1, service: 2, deployment: 1, statefulset: 1, configmap: 1 },
      names: { deployment: ["web"], statefulset: ["db"], configmap: ["web-config"] },
      specs: { web: { image: "web:v2", replicas: 1, needs: "configmap" }, db: { image: "postgres:17", replicas: 1, lockReplicas: true } },
      fields: ["replicas"],
      flow: ["web", "db"],
      solution: {
        items: [{ ref: "ing", type: "ingress", x: 270, y: 110 }, { ref: "svcweb", type: "service", x: 460, y: 110 }, { ref: "web", type: "deployment", x: 460, y: 270, replicas: 2 },
          { ref: "cm", type: "configmap", x: 460, y: 430 }, { ref: "svcdb", type: "service", x: 260, y: 270 }, { ref: "db", type: "statefulset", x: 260, y: 430 }],
        wires: [["user", "ing"], ["ing", "svcweb"], ["svcweb", "web"], ["web", "cm"], ["web", "svcdb"], ["svcdb", "db"]],
        steps: ["Khách → Ingress → Service → deploy web (đường của khách).", "deploy web → 📄 ConfigMap web-config (mount cấu hình, thiếu là CrashLoop).",
          "deploy web → một Service thứ hai → 🧱 sts db (web gọi db qua tên Service).", "Tăng replicas của web lên 2. db giữ 1 bản."],
        explain: "web không gọi thẳng Pod db mà gọi tên Service <code>db</code> (DNS <code>db.default.svc.cluster.local</code>), nên Pod db có bị tạo lại và đổi IP thì web vẫn tới được. ConfigMap được mount vào Pod web; thiếu nó app thoát ngay (CrashLoopBackOff). Database chạy bằng StatefulSet để có tên cố định <code>db-0</code> và ổ đĩa riêng.",
      },
      tests: [{ name: "10 khách đặt hàng (web ghi đơn vào db)", rps: 10 }],
      stars: [
        ["Qua hết bài test", () => true],
        ["web chạy từ 2 replica trở lên", c => c.wl("web").replicas >= 2],
        ["Chạy hỏng không quá 1 lần", c => c.S.fails <= 1],
      ],
    },
    {
      id: "dem-sale", chapter: "build", title: "Đêm flash sale", lesson: "k8s-scale", autoWire: true,
      brief: "Đêm nay shop.vn chạy flash sale. Đường đi đã nối sẵn. Bạn chỉ được chỉnh <b>số replica</b> (bấm vào deploy web) và <b>kéo thêm Node</b> từ khay. Mỗi Pod gánh <b>10 req/s</b>, mỗi node chứa tối đa <b>2 Pod</b>.",
      goals: ["Gánh được 20 req/s giờ vàng", "Kể cả khi node-1 chết giữa giờ vàng", "Càng rẻ càng tốt: node $4/giờ, Pod $1/giờ"],
      nodes: [{ name: "node-1", cap: 2, locked: true }, { name: "node-2", cap: 2, locked: true }],
      items: [{ ...USER, y: 150 }, { id: "ing", type: "ingress", x: 270, y: 150, locked: true },
        { id: "svc", type: "service", x: 470, y: 150, locked: true },
        { id: "web", type: "deployment", x: 470, y: 340, name: "web", label: "app=web", replicas: 1, image: "web:v1", locked: true }],
      wires: [["user", "ing"], ["ing", "svc"], ["svc", "web"]],
      tray: { node: 1 },
      newNode: { cap: 2 },
      names: {}, specs: {},
      fields: ["replicas"],
      flow: ["web"],
      solution: {
        set: { web: { replicas: 4 } },
        steps: ["Không cần thêm node.", "Bấm vào deploy web, tăng replicas lên 4."],
        explain: "Mỗi node chứa 2 Pod, scheduler rải đều 2 / 2. node-1 chết vẫn còn 2 Pod ở node-2 = 20 req/s. Chi phí 2 × $4 + 4 × $1 = $12/giờ. Thêm node-3 với 3 Pod (1 / 1 / 1) cũng qua nhưng tốn $15/giờ; 3 Pod trên 2 node thì node-1 giữ 2 Pod, chết là chỉ còn 10 req/s.",
      },
      tests: [
        { name: "Ngày thường: 10 req/s", rps: 10 },
        { name: "Giờ vàng: 20 req/s", rps: 20 },
        { name: "💥 node-1 chết giữa giờ vàng", rps: 20, kill: "node-1" },
      ],
      stars: [
        ["Qua hết bài test", () => true],
        ["Chi phí không quá $12/giờ", c => c.cost <= 12],
        ["Chạy hỏng không quá 2 lần", c => c.S.fails <= 2],
      ],
    },
    {
      id: "len-v2", chapter: "build", title: "Lên v2 không rớt request", lesson: "k8s-rolling-update", autoWire: true,
      brief: "Đang giờ cao điểm <b>30 req/s</b>, 4 Pod <code>web:v1</code> đang chạy (mỗi Pod gánh 10 req/s). Cần lên <code>web:v2</code> ngay. Pod v2 mất <b>2 nhịp</b> để khởi động (nạp cache) mới phục vụ được. Bấm vào <b>deploy web</b> để chỉnh chiến lược cập nhật.",
      goals: ["Cập nhật xong cả 4 Pod lên v2", "Không request nào bị lỗi trong lúc cập nhật", "Thử chỉnh maxSurge, maxUnavailable và readiness probe"],
      nodes: [{ name: "node-1", cap: 3, locked: true }, { name: "node-2", cap: 3, locked: true }],
      items: [{ ...USER, y: 150 }, { id: "ing", type: "ingress", x: 270, y: 150, locked: true },
        { id: "svc", type: "service", x: 470, y: 150, locked: true },
        { id: "web", type: "deployment", x: 470, y: 340, name: "web", label: "app=web", replicas: 4, image: "web:v1", locked: true, surge: 1, unavail: 1, ready: false }],
      wires: [["user", "ing"], ["ing", "svc"], ["svc", "web"]],
      tray: {},
      names: {}, specs: {},
      fields: ["strategy"],
      autoSel: "web",
      flow: ["web"],
      solution: {
        set: { web: { ready: true, surge: 2, unavail: 1 } },
        steps: ["Bấm vào deploy web.", "Bật readinessProbe.", "maxSurge = 2, maxUnavailable = 1 (hoặc 1 / 1, hay 2 / 0: cũng không rớt request, xong trong 5 nhịp)."],
        explain: "readinessProbe giữ Pod v2 ngoài danh sách endpoint của Service cho tới khi nó khởi động xong, nên không request nào rơi vào Pod chưa sẵn sàng. maxUnavailable = 1 đảm bảo luôn còn ít nhất 3 Pod sẵn sàng = 30 req/s; để 2 thì có lúc chỉ còn 2 Pod, thiếu tải. maxSurge = 2 cho tạo trước 2 Pod v2 nên xong nhanh hơn (4 nhịp).",
      },
      tests: [{ name: "Cập nhật web:v1 → v2 khi đang có 30 req/s", rps: 30, rollout: true }],
      stars: [
        ["Qua bài test", () => true],
        ["Cập nhật xong trong tối đa 5 nhịp", c => c.ticks <= 5],
        ["Chạy hỏng không quá 1 lần", c => c.S.fails <= 1],
      ],
    },
    {
      id: "nhan-tay", chapter: "build", title: "Dây nối chưa đủ: nhãn phải khớp", lesson: "k8s-service", autoWire: false,
      brief: "Màn khó: từ đây <b>dây nối chỉ là ý định</b> của bạn. Giống Kubernetes thật, Service chọn Pod bằng <b>selector nhãn</b>, không nhìn dây. Bạn phải tự đặt nhãn cho Pod web và selector cho Service. Lưu ý: Deployment <code>api</code> của đội khác đang dùng nhãn <code>app=shop</code>.",
      goals: ["Khách → Ingress → Service → Pod web", "Selector của Service chỉ chọn Pod web, không dính Pod api", "Dây Service → deploy web phải khớp với selector"],
      nodes: [{ name: "node-1", cap: 3 }, { name: "node-2", cap: 3 }],
      items: [USER, { id: "ing", type: "ingress", x: 270, y: 110, locked: true },
        { id: "api", type: "deployment", x: 470, y: 430, name: "api", label: "app=shop", replicas: 1, image: "api:v3", locked: true, fixed: true }],
      wires: [["user", "ing"]],
      tray: { service: 1, deployment: 1 },
      names: { deployment: ["web"], service: ["web"] },
      specs: { web: { image: "web:v1", replicas: 1, label: "app=shop" } },
      labels: ["app=shop", "app=web", "app=api"],
      fields: ["replicas", "label"],
      flow: ["web"],
      solution: {
        items: [{ ref: "svc", type: "service", x: 470, y: 110, selector: "app=web" }, { ref: "web", type: "deployment", x: 470, y: 280, replicas: 2, label: "app=web" }],
        wires: [["ing", "svc"], ["svc", "web"]],
        steps: ["Kéo Service và Deployment (web) vào, nối Ingress → Service → deploy web.", "Bấm deploy web, đổi nhãn Pod thành <code>app=web</code> (không dùng app=shop vì api đang dùng).",
          "Bấm Service, chọn selector <code>app=web</code>.", "Tăng replicas của web lên 2."],
        explain: "Kubernetes không có khái niệm “dây nối”: Service chọn Pod hoàn toàn bằng selector nhãn. Nếu web dùng nhãn <code>app=shop</code> giống api thì Service chọn cả Pod api và một phần khách nhận 404. Mỗi app cần một nhãn riêng, và selector phải trùng đúng nhãn đó.",
      },
      tests: [{ name: "10 khách vào shop.vn", rps: 10 }],
      stars: [
        ["Qua hết bài test", () => true],
        ["web chạy từ 2 replica trở lên", c => c.wl("web").replicas >= 2],
        ["Chạy hỏng không quá 1 lần", c => c.S.fails <= 1],
      ],
    },

    // ---------- Trực ca đêm ----------
    {
      id: "loi-503", chapter: "incident", title: "Shop trả 503 lúc 2 giờ sáng", lesson: "k8s-service",
      alert: "🔔 Cảnh báo: shop.vn trả lỗi 503 cho 100% request trong 5 phút qua.",
      brief: "Ca trước vừa <code>kubectl apply</code> lại manifest của Service <code>web</code> rồi đi ngủ. Ngay sau đó khách vào shop.vn đều nhận <b>503 Service Unavailable</b>. Đội dev khẳng định không deploy gì mới.",
      par: 3, key: [3, 4],
      diagram: {
        nodes: {
          user: { icon: "🌍", label: "Khách", sub: "shop.vn", x: 95, y: 220 },
          ing: { icon: "🚪", label: "Ingress", sub: "ingress-nginx", x: 290, y: 220 },
          svc: { icon: "🔀", label: "svc web", sub: "app=web-app", x: 490, y: 220 },
          p1: { icon: "📦", label: "web-…2xkqp", sub: "Running", x: 750, y: 130 },
          p2: { icon: "📦", label: "web-…9tlmw", sub: "Running", x: 750, y: 310 },
        },
        symptom: [["user", "ing", "req", "GET /"], ["ing", "svc", "fail", "503"]],
        fixed: [["user", "ing", "req", "GET /"], ["ing", "svc", "req"], [["svc", "p1", "req"], ["svc", "p2", "req"]], [["p1", "svc", "res"], ["p2", "svc", "res"]], ["svc", "ing", "res"], ["ing", "user", "res", "200 OK"]],
        after: { svc: { sub: "app=web ✓" } },
        extraEdges: [["svc", "p1"], ["svc", "p2"]],
      },
      cmds: [
        { c: "kubectl get pods", out: [
          "NAME                  READY   STATUS    RESTARTS   AGE",
          "web-7d9f8c6b5-2xkqp   1/1     Running   0          3d",
          "web-7d9f8c6b5-9tlmw   1/1     Running   0          3d"] },
        { c: "kubectl get ingress", out: [
          "NAME   CLASS   HOSTS     ADDRESS        PORTS   AGE",
          "shop   nginx   shop.vn   203.0.113.10   80      30d"] },
        { c: "kubectl logs deploy/web --tail=3", out: [
          "10.244.1.1 - GET /healthz 200 0.4ms",
          "10.244.1.1 - GET /healthz 200 0.3ms",
          "10.244.1.1 - GET /healthz 200 0.4ms",
          "# chỉ có probe của kubelet, không có request nào của khách"] },
        { c: "kubectl describe svc web", out: [
          "Name:              web",
          "Namespace:         default",
          "Selector:          app=web-app",
          "Type:              ClusterIP",
          "IP:                10.96.41.7",
          "Port:              http  80/TCP",
          "TargetPort:        8080/TCP",
          "Endpoints:         <none>"] },
        { c: "kubectl get pods --show-labels", out: [
          "NAME                  READY   STATUS    AGE   LABELS",
          "web-7d9f8c6b5-2xkqp   1/1     Running   3d    app=web,pod-template-hash=7d9f8c6b5",
          "web-7d9f8c6b5-9tlmw   1/1     Running   3d    app=web,pod-template-hash=7d9f8c6b5"] },
      ],
      fixes: [
        { t: "kubectl rollout restart deployment/web", why: "Pod mới vẫn mang nhãn app=web, selector app=web-app vẫn không khớp: Endpoints vẫn rỗng." },
        { t: "Sửa selector của Service web thành app=web", ok: true },
        { t: "Scale web lên 5 replica", why: "Thêm Pod thì cũng mang nhãn app=web, Service vẫn không chọn được Pod nào." },
        { t: "Xoá rồi tạo lại Ingress shop", why: "Ingress không hỏng: nó chuyển đúng tới Service web. Chỗ hỏng là Service không có endpoint nào." },
      ],
      explain: "Service không chọn Pod theo tên mà theo <b>selector nhãn</b>. Selector <code>app=web-app</code> không khớp Pod nào (Pod mang <code>app=web</code>) nên <code>Endpoints: &lt;none&gt;</code>, ingress-nginx không có chỗ chuyển tiếp và trả 503. Mẹo nhận nhanh: Pod vẫn Running mà Service trả 503 → xem ngay <code>describe svc</code> và so selector với <code>--show-labels</code>.",
    },
    {
      id: "crashloop", chapter: "incident", title: "Bản v2 khởi động lại liên tục", lesson: "k8s-configmap-redis",
      alert: "🔔 Cảnh báo: rollout web bị kẹt, 1 Pod CrashLoopBackOff.",
      brief: "Đội dev vừa đẩy <code>web:v2</code>: bản này đọc cấu hình từ file thay vì biến môi trường. Rolling update dừng giữa chừng: Pod v2 cứ khởi động lại, 2 Pod v1 cũ vẫn đang gánh khách.",
      par: 3, key: [2, 3],
      diagram: {
        nodes: {
          user: { icon: "🌍", label: "Khách", sub: "shop.vn", x: 95, y: 230 },
          ing: { icon: "🚪", label: "Ingress", sub: "ingress-nginx", x: 285, y: 230 },
          svc: { icon: "🔀", label: "svc web", sub: "app=web", x: 480, y: 230 },
          p1: { icon: "📦", label: "web-…2xkqp", sub: "v1 · Running", x: 750, y: 90 },
          p2: { icon: "📦", label: "web-…9tlmw", sub: "v1 · Running", x: 750, y: 230 },
          p3: { icon: "📦", label: "web-…h2lqz", sub: "v2 · CrashLoop", x: 750, y: 370, down: true, badge: "↻5" },
        },
        symptom: [["user", "ing", "req", "GET /"], ["ing", "svc", "req"], [["svc", "p1", "req"], ["svc", "p2", "req"]]],
        fixed: [["user", "ing", "req", "GET /"], ["ing", "svc", "req"], [["svc", "p1", "req"], ["svc", "p2", "req"], ["svc", "p3", "req"]]],
        after: { p3: { sub: "v2 · Running", down: false, badge: "" } },
        extraEdges: [["svc", "p3"]],
      },
      cmds: [
        { c: "kubectl get pods", out: [
          "NAME                  READY   STATUS             RESTARTS      AGE",
          "web-6c8d7b9f4-h2lqz   0/1     CrashLoopBackOff   5 (32s ago)   4m",
          "web-7d9f8c6b5-2xkqp   1/1     Running            0             3d",
          "web-7d9f8c6b5-9tlmw   1/1     Running            0             3d"] },
        { c: "kubectl top pod", out: [
          "NAME                  CPU(cores)   MEMORY(bytes)",
          "web-7d9f8c6b5-2xkqp   42m          118Mi",
          "web-7d9f8c6b5-9tlmw   39m          121Mi"] },
        { c: "kubectl logs web-6c8d7b9f4-h2lqz --previous", out: [
          "2026/12/08 02:14:03 loading config from /etc/app/config.yaml",
          "2026/12/08 02:14:03 fatal: open /etc/app/config.yaml: no such file or directory"] },
        { c: "kubectl describe pod web-6c8d7b9f4-h2lqz", out: [
          "Containers:",
          "  web:",
          "    Image:          shop/web:v2",
          "    State:          Waiting",
          "      Reason:       CrashLoopBackOff",
          "    Last State:     Terminated",
          "      Reason:       Error",
          "      Exit Code:    1",
          "    Mounts:",
          "      /etc/config from app-config (ro)",
          "Volumes:",
          "  app-config:",
          "    Type:  ConfigMap (a volume populated by a ConfigMap)",
          "    Name:  web-config",
          "Events:",
          "  Warning  BackOff  30s (x9 over 4m)  kubelet  Back-off restarting failed container web"] },
        { c: "kubectl get configmap web-config -o yaml", out: [
          "apiVersion: v1",
          "kind: ConfigMap",
          "metadata:",
          "  name: web-config",
          "data:",
          "  config.yaml: |",
          "    port: 8080",
          "    db_host: postgres"] },
      ],
      fixes: [
        { t: "Tăng memory limit của web lên 1Gi", why: "Container thoát với Reason: Error, Exit Code 1. Nếu thiếu bộ nhớ thì sẽ là OOMKilled, Exit Code 137." },
        { t: "Xoá Pod lỗi để ReplicaSet tạo lại", why: "Pod mới dùng đúng spec cũ, vẫn không thấy file cấu hình và lại crash." },
        { t: "Tạo lại ConfigMap web-config", why: "ConfigMap vẫn đủ config.yaml. Nó chỉ bị mount sai chỗ." },
        { t: "Sửa mountPath của volume app-config thành /etc/app", ok: true },
      ],
      explain: "<b>CrashLoopBackOff</b> nghĩa là container chạy rồi thoát, lặp đi lặp lại; kubelet chờ lâu dần trước mỗi lần khởi động lại. Luôn đọc <code>logs --previous</code> (log của lần vừa chết) và <code>Last State / Exit Code</code>. Ở đây app tìm <code>/etc/app/config.yaml</code> nhưng ConfigMap được mount ở <code>/etc/config</code>. Nhờ rolling update, 2 Pod v1 vẫn phục vụ khách trong lúc v2 lỗi.",
    },
    {
      id: "pending", chapter: "incident", title: "Pod mới nằm Pending mãi", lesson: "k8s-pod-node",
      alert: "🔔 Cảnh báo: web có 1 Pod Pending hơn 9 phút, rollout không tiến.",
      brief: "Tối qua có người sửa tài nguyên của Deployment <code>web</code>. Pod mới của bản sửa nằm <b>Pending</b> mãi, không được xếp lên node nào. Cụm có 3 node, mỗi node 2 CPU.",
      par: 3, key: [1, 3],
      diagram: {
        nodes: {
          pod: { icon: "⏳", label: "web-…k8xvt", sub: "Pending", x: 120, y: 120 },
          sch: { icon: "🧮", label: "kube-scheduler", sub: "xếp Pod lên node", x: 120, y: 330 },
          n1: { icon: "🖥️", label: "node-1", sub: "còn trống 1080m", x: 600, y: 90 },
          n2: { icon: "🖥️", label: "node-2", sub: "còn trống 1130m", x: 600, y: 230 },
          n3: { icon: "🖥️", label: "node-3", sub: "còn trống 980m", x: 600, y: 370 },
        },
        symptom: [["pod", "sch", "req", "cần 2 CPU"], [["sch", "n1", "fail", "thiếu CPU"], ["sch", "n2", "fail", "thiếu CPU"], ["sch", "n3", "fail", "thiếu CPU"]]],
        fixed: [["pod", "sch", "req", "cần 200m"], ["sch", "n2", "res", "bind"]],
        after: { pod: { icon: "📦", sub: "Running · 200m" }, n2: { sub: "còn trống 930m" } },
        extraEdges: [],
      },
      cmds: [
        { c: "kubectl get pods", out: [
          "NAME                  READY   STATUS    RESTARTS   AGE",
          "web-5f6b8d4c7-k8xvt   0/1     Pending   0          9m",
          "web-7d9f8c6b5-2xkqp   1/1     Running   0          3d",
          "web-7d9f8c6b5-9tlmw   1/1     Running   0          3d"] },
        { c: "kubectl describe pod web-5f6b8d4c7-k8xvt", out: [
          "    Requests:",
          "      cpu:     2",
          "      memory:  256Mi",
          "Events:",
          "  Warning  FailedScheduling  9m  default-scheduler  0/3 nodes are available:",
          "    3 Insufficient cpu. preemption: 0/3 nodes are available:",
          "    3 No preemption victims found for incoming pod."] },
        { c: "kubectl describe node node-2", out: [
          "Capacity:",
          "  cpu:     2",
          "Allocatable:",
          "  cpu:     1930m",
          "Allocated resources:",
          "  Resource  Requests    Limits",
          "  cpu       800m (41%)  1200m (62%)"] },
        { c: "git log -1 --oneline -- k8s/web.yaml", out: [
          "a1b2c3d web: tăng CPU request lên 200m cho đợt sale"] },
      ],
      fixes: [
        { t: "Thêm một node 2 CPU giống các node cũ", why: "Node 2 CPU chỉ có khoảng 1930m allocatable (phần còn lại dành cho hệ thống), vẫn nhỏ hơn 2000m mà Pod đòi." },
        { t: "Đặt thêm limits.cpu: 4 cho container", why: "Scheduler xếp Pod theo requests, không nhìn limits. Thêm limits không làm Pod vừa node hơn." },
        { t: "Sửa requests.cpu thành 200m như ý định ban đầu", ok: true },
        { t: "Xoá Pod Pending", why: "ReplicaSet tạo lại một Pod y hệt, vẫn đòi 2 CPU và vẫn Pending." },
      ],
      explain: "Scheduler chỉ đặt Pod lên node còn đủ <b>allocatable</b> cho <b>requests</b>. <code>cpu: 2</code> là 2 CPU = 2000m, lớn hơn cả allocatable của node 2 CPU, nên không node nào nhận (<code>Insufficient cpu</code>). Ý định trong commit là <code>200m</code> (mili-CPU): thiếu chữ <code>m</code> là lệch 10 lần.",
    },
  ];
  const levelById = id => LEVELS.find(l => l.id === id);
  const levelsOf = ch => LEVELS.filter(l => l.chapter === ch);
  const starText = n => "★".repeat(n) + "☆".repeat(3 - n);

  // ======================================================================
  // SVG: hộp, đường nối, gói tin
  // ======================================================================
  const el = (tag, attrs = {}, parent) => {
    const n = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (parent) parent.appendChild(n);
    return n;
  };
  function newStage(svg, w, h) {
    svg.innerHTML = "";
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    const defs = el("defs", {}, svg);
    const pat = el("pattern", { id: "g-grid", width: 28, height: 28, patternUnits: "userSpaceOnUse" }, defs);
    el("path", { d: "M28 0H0V28", fill: "none", stroke: "var(--grid)", "stroke-width": 1 }, pat);
    for (const k of ["", "ok", "bad"]) {
      const m = el("marker", { id: `g-arrow${k}`, viewBox: "0 0 10 10", refX: 8, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto-start-reverse" }, defs);
      el("path", { d: "M0 0L10 5L0 10z", class: `g-arrowhead ${k}` }, m);
    }
    el("rect", { width: w, height: h, fill: "url(#g-grid)" }, svg);
    return { zones: el("g", {}, svg), edges: el("g", {}, svg), boxes: el("g", {}, svg), temp: el("g", {}, svg), packets: el("g", { class: "g-packets" }, svg) };
  }
  // b: {x, y, w, h, icon, label, sub, cls, item, badge, handle}; (x, y) là tâm hộp
  function drawBox(parent, b) {
    const g = el("g", { class: `node ${b.cls || ""}`, transform: `translate(${b.x - b.w / 2} ${b.y - b.h / 2})` }, parent);
    if (b.item) { g.dataset.item = b.item; g.setAttribute("tabindex", "0"); g.setAttribute("role", "button"); g.setAttribute("aria-label", `${b.label} ${b.sub || ""}`); }
    el("rect", { class: "shadow", x: 3, y: 4, width: b.w, height: b.h, rx: 11 }, g);
    el("rect", { class: "box", width: b.w, height: b.h, rx: 11 }, g);
    const small = b.h < 50;
    el("text", { class: "icon", x: small ? 8 : 11, y: b.h / 2 + (small ? 6 : 8) }, g).textContent = b.icon;
    const tx = small ? 30 : 42;
    el("text", { class: "label", x: tx, y: b.h / 2 - (b.sub ? 3 : -4) }, g).textContent = b.label;
    if (b.sub) el("text", { class: "sub", x: tx, y: b.h / 2 + 13 }, g).textContent = b.sub;
    if (b.badge) {
      const bg = el("g", { transform: `translate(${b.w - 8} -8)` }, g);
      el("rect", { class: "badge-bg", x: -18, y: -11, width: 36, height: 22, rx: 11 }, bg);
      el("text", { class: "badge", "text-anchor": "middle", y: 4 }, bg).textContent = b.badge;
    }
    if (b.handle) {
      const hg = el("g", { class: "g-handle", "data-handle": b.item, transform: `translate(${b.w} ${b.h / 2})` }, g);
      el("circle", { class: "g-handle-hit", r: 14 }, hg);
      el("circle", { class: "g-handle-dot", r: 6.5 }, hg);
      el("title", {}, hg).textContent = "Kéo từ đây sang hộp khác để nối dây";
    }
    return g;
  }
  const line = (parent, A, B, cls = "edge on") => el("line", { class: cls, x1: A.x, y1: A.y, x2: B.x, y2: B.y }, parent);
  function edgePt(A, B, fromA) {
    const dx = B.x - A.x, dy = B.y - A.y, C = fromA ? A : B;
    const t = Math.min((C.w / 2 + 4) / Math.abs(dx || 1e-9), (C.h / 2 + 6) / Math.abs(dy || 1e-9));
    return fromA ? { x: A.x + dx * t, y: A.y + dy * t } : { x: B.x - dx * t, y: B.y - dy * t };
  }
  const ease = t => t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
  // một gói tin chạy từ hộp A sang hộp B; fail = dừng ở 62% đường
  function packet(layer, A, B, type, label, tk, dur = 650) {
    const p0 = edgePt(A, B, true), p1 = edgePt(A, B, false), stop = type === "fail" ? .62 : 1;
    const g = el("g", { class: `packet ${type}` }, layer);
    el("circle", { r: 7 }, g);
    if (label) {
      const bg = el("rect", { class: "plabel-bg", rx: 6, height: 20, y: -31 }, g);
      const tx = el("text", { class: "plabel", "text-anchor": "middle", y: -17 }, g);
      tx.textContent = type === "fail" ? "✕ " + label : label;
      const w = tx.getComputedTextLength() + 14;
      bg.setAttribute("width", w); bg.setAttribute("x", -w / 2);
    }
    const place = t => g.setAttribute("transform", `translate(${p0.x + (p1.x - p0.x) * t} ${p0.y + (p1.y - p0.y) * t})`);
    place(0);
    return new Promise(resolve => {
      const t0 = performance.now();
      const frame = now => {
        if (tk !== token) { g.remove(); return resolve(); }
        const k = Math.min(1, (now - t0) / dur);
        place(ease(k) * stop);
        if (k < 1) return requestAnimationFrame(frame);
        const fade = () => g.remove();
        if (g.animate) g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, delay: type === "fail" ? 700 : 120, fill: "forwards" }).finished.then(fade, fade);
        else setTimeout(fade, 600);
        resolve();
      };
      requestAnimationFrame(frame);
    });
  }
  // một request đi qua nhiều hộp; failAt = chỉ số chặng hỏng (-1: tới nơi)
  // shown: các nhãn lỗi đã hiện trong loạt này (mỗi loại chỉ ghi một lần cho khỏi chồng chữ)
  async function journey(layer, boxes, failAt, label, tk, shown, okLabel, dur = 480) {
    if (shown && label) { if (shown.has(label)) label = ""; else shown.add(label); }
    for (let i = 0; i < boxes.length - 1; i++) {
      if (tk !== token) return;
      const bad = i === failAt, last = i === boxes.length - 2;
      await packet(layer, boxes[i], boxes[i + 1], bad ? "fail" : "req", bad ? label : last && okLabel ? okLabel : "", tk, dur);
      if (bad) return;
    }
  }

  // ======================================================================
  // TRẠNG THÁI CHUNG
  // ======================================================================
  let token = 0;        // tăng khi rời màn / vẽ lại → huỷ animation cũ
  let root = null, api = {}, L = null, S = null, I = null, running = false;
  function setStats(items) {
    root.querySelector(".g-stats").innerHTML = items.map(([k, v, cls]) => `<div class="stat ${cls || ""}"><span class="k">${k}</span><span class="v">${v}</span></div>`).join("");
  }
  function note(text, kind = "bad") {
    const n = root.querySelector(".g-note");
    if (!n) return;
    n.textContent = text;
    n.className = `g-note ${kind}`;
    n.hidden = !text;
  }

  // ======================================================================
  // KIẾN TRÚC SƯ CỤM: mô hình
  // ======================================================================
  const byId = id => S.items.find(i => i.id === id);
  const outs = it => S.wires.filter(w => w.from === it.id);
  const workloads = () => S.items.filter(i => COMP[i.type].workload);
  const wlByName = name => workloads().find(i => i.name === name);
  // workload mà Service trỏ tới theo dây (chỉ một)
  const svcTarget = svc => { const w = outs(svc)[0]; return w ? byId(w.to) : null; };
  // selector thật của Service: màn autoWire lấy nhãn của workload được nối; màn thường lấy theo ô selector
  const effSel = svc => L.autoWire ? (svcTarget(svc) ? svcTarget(svc).label : "") : svc.selector || "";
  const svcName = svc => L.autoWire ? (svcTarget(svc) ? svcTarget(svc).name : "?") : svc.name;
  const needsMissing = wl => wl.needs && !outs(wl).some(w => byId(w.to).type === wl.needs);
  const costOf = () => S.nodes.length * NODE_COST + workloads().reduce((n, d) => n + d.replicas, 0) * POD_COST;
  const left = kind => kind === "node" ? (L.tray.node || 0) - S.nodes.filter(n => n.added).length
    : (L.tray[kind] || 0) - S.items.filter(i => i.type === kind && i.added).length;

  // xếp Pod: lần lượt từng Pod vào node sống đang ít Pod nhất (còn chỗ); hết chỗ thì Pending
  function schedule(nodes, wls) {
    const count = Object.fromEntries(nodes.map(n => [n.name, 0])), pods = [];
    for (const d of wls) for (let k = 0; k < d.replicas; k++) {
      const n = nodes.filter(x => !x.dead && count[x.name] < x.cap).sort((a, b) => count[a.name] - count[b.name])[0];
      if (n) count[n.name]++;
      const no = d.type === "statefulset" ? k : k + 1;
      pods.push({ id: `${d.name}-${no}`, wl: d.id, name: d.name, label: d.label, node: n ? n.name : null, crash: needsMissing(d), v: 1, warm: 0 });
    }
    return pods;
  }
  // thế giới để vẽ / chạy: node (có thể đánh dấu chết) + Pod đã xếp
  function makeWorld(kill) {
    const nodes = S.nodes.map(n => ({ ...n, dead: false }));
    const pods = schedule(nodes, workloads());
    if (kill) { const n = nodes.find(x => x.name === kill); if (n) n.dead = true; }  // Pod trên node chết: mất, chưa kịp tạo lại
    return { nodes, pods };
  }
  const alive = (w, p) => p.node && !w.nodes.find(n => n.name === p.node).dead;
  // Pod mà Service chọn được (endpoint) + lý do nếu không có
  function endpoints(w, svc) {
    const sel = effSel(svc);
    if (!sel) return { eps: [], why: "no-selector", sel };
    const matched = w.pods.filter(p => p.label === sel);
    const eps = matched.filter(p => alive(w, p) && !p.crash);
    const why = eps.length ? null : !matched.length ? "no-match" : matched.some(p => p.crash) ? "crash" : matched.some(p => !p.node) ? "pending" : "dead";
    return { eps, why, sel, matched };
  }
  // dò đường của request theo dây: Khách → Ingress → Service → Pod (→ Service → Pod db)
  function route(w) {
    const R = { err: null };
    const user = byId("user"), w1 = outs(user)[0];
    if (!w1) return { ...R, err: { code: "no-entry", at: user } };
    const ing = byId(w1.to), w2 = outs(ing)[0];
    Object.assign(R, { ing, w1 });
    if (!w2) return { ...R, err: { code: "no-backend", at: ing } };
    const svc = byId(w2.to), E = endpoints(w, svc);
    Object.assign(R, { svc, w2, E, eps: E.eps });
    if (!E.eps.length) return { ...R, err: { code: "no-endpoints", at: svc, E } };
    R.good = E.eps.filter(p => p.name === L.flow[0]);
    R.bad = E.eps.filter(p => p.name !== L.flow[0]);
    if (!R.good.length) return { ...R, err: { code: "wrong-app", at: svc, E } };
    if (L.flow[1]) {
      const wl = byId(R.good[0].wl), w3 = outs(wl).find(x => byId(x.to).type === "service");
      if (!w3) return { ...R, err: { code: "no-call", at: wl } };
      const svc2 = byId(w3.to), E2 = endpoints(w, svc2);
      Object.assign(R, { svc2, w3, E2 });
      if (!E2.eps.length) return { ...R, err: { code: "no-endpoints2", at: svc2, E: E2 } };
      R.eps2 = E2.eps.filter(p => p.name === L.flow[1]);
      if (!R.eps2.length) return { ...R, err: { code: "wrong-app2", at: svc2, E: E2 } };
    }
    return R;
  }
  // câu giải thích cho một chỗ đứt
  function explainErr(err, t) {
    const sv = err.at && err.at.type === "service" ? `svc ${svcName(err.at)}` : "";
    const target = L.flow[0], db = L.flow[1];
    switch (err.code) {
      case "no-entry": return { msg: "Khách gõ shop.vn nhưng cụm chưa có đường vào.", hint: "Kéo 🚪 Ingress vào bản đồ, rồi kéo dây từ chấm ● của Khách sang Ingress." };
      case "no-backend": return { msg: "Ingress chưa chuyển tới Service nào nên trả 404.", hint: "Kéo dây từ chấm ● của Ingress sang một 🔀 Service." };
      case "no-endpoints": case "no-endpoints2": {
        const E = err.E, who = err.code === "no-endpoints" ? target : db;
        if (E.why === "no-selector") return L.autoWire
          ? { msg: `${sv} chưa nối tới Deployment / StatefulSet nào nên không chọn được Pod nào → 503.`, hint: `Kéo dây từ ${sv} sang ${who === db ? "sts" : "deploy"} ${who}: selector sẽ tự lấy theo nhãn của nó.` }
          : { msg: `${sv} chưa có selector nên không chọn được Pod nào → 503.`, hint: "Bấm vào Service, chọn selector trùng với nhãn Pod web." };
        if (E.why === "no-match") return { msg: `Selector ${E.sel} của ${sv} không khớp nhãn Pod nào → 503.`, hint: L.autoWire ? `Kiểm tra lại dây: ${sv} phải nối tới ${who}.` : "Selector phải trùng với nhãn Pod (bấm vào Deployment để xem / đặt nhãn)." };
        if (E.why === "crash") {
          const wl = byId(E.matched.find(p => p.crash).wl);
          return { msg: `Pod ${wl.name} khởi động lại liên tục (CrashLoopBackOff): app không tìm thấy cấu hình nên thoát ngay. Không Pod nào sẵn sàng → 503.`, hint: `${wl.name} cần ConfigMap: kéo 📄 ConfigMap vào rồi kéo dây từ deploy ${wl.name} sang nó (= mount cấu hình).` };
        }
        if (E.why === "pending") return { msg: "Các Pod khớp selector đều đang Pending vì các node đã hết chỗ → 503.", hint: "Bớt replica của app khác hoặc thêm node." };
        return { msg: `Mọi Pod khớp selector ${E.sel} đều nằm trên node vừa chết → 503.`, hint: "Rải Pod ra nhiều node: thêm replica (và node nếu cần) để node nào chết cũng còn Pod ở node khác." };
      }
      case "wrong-app": return { msg: `${sv} chọn nhầm Pod của ${[...new Set(err.E.eps.map(p => p.name))].join(", ")} (nhãn ${err.E.sel}) → 404.`, hint: L.autoWire ? `Gỡ dây đó, kéo dây từ ${sv} sang deploy ${target}.` : "Service chọn Pod theo nhãn, không theo tên hay dây nối: đặt nhãn riêng cho web và chọn đúng nhãn đó." };
      case "no-call": return { msg: `Pod ${target} nhận request nhưng không biết gọi database ở đâu → 500.`, hint: `Kéo dây từ deploy ${target} sang một 🔀 Service, rồi từ Service đó sang sts ${db}. App gọi db qua tên Service (ví dụ db:5432).` };
      case "wrong-app2": return { msg: `${target} gọi ${sv} nhưng Service đó trỏ vào ${[...new Set(err.E.eps.map(p => p.name))].join(", ")}, không phải ${db} → 500.`, hint: `Service mà ${target} gọi phải nối tới sts ${db}.` };
    }
    return { msg: "Đường đi bị đứt.", hint: "" };
  }

  // ======================================================================
  // KIẾN TRÚC SƯ CỤM: vẽ bản đồ
  // ======================================================================
  function zoneRects(n) {
    const top = 12, gap = 10, zh = (VH - 24 - gap * (n - 1)) / n;
    return Array.from({ length: n }, (_, i) => ({ x: ZONE_X, y: top + i * (zh + gap), w: ZONE_W, h: zh }));
  }
  const podPos = (z, j) => ({ x: z.x + 12 + PW / 2 + j * (PW + 8), y: z.y + z.h / 2 + 10, w: PW, h: PH });
  const boxOf = it => ({ x: it.x, y: it.y, w: BW, h: BH });
  function itemView(it) {
    const t = it.type;
    if (t === "user") return { icon: "🌍", label: "Khách", sub: "shop.vn" };
    if (t === "ingress") { const w = outs(it)[0]; return { icon: "🚪", label: "Ingress", sub: w ? `→ svc ${svcName(byId(w.to))}` : "chưa trỏ đi đâu" }; }
    if (t === "service") { const sel = effSel(it); return { icon: "🔀", label: `svc ${svcName(it)}`, sub: sel ? `chọn ${sel}` : "chưa có selector" }; }
    if (t === "configmap") { const users = S.wires.filter(w => w.to === it.id).map(w => byId(w.from).name); return { icon: "📄", label: `cm ${it.name}`, sub: users.length ? `mount vào ${users.join(", ")}` : "chưa mount" }; }
    return { icon: COMP[t].icon, label: `${short[t]} ${it.name}`, sub: `${it.label} ×${it.replicas}` };
  }
  // nhãn trên dây
  function wireLabel(w) {
    const A = byId(w.from), B = byId(w.to);
    if (A.type === "service" && L.autoWire) return { t: B.label };
    if (A.type === "service") { const sel = A.selector || "?"; return sel === B.label ? { t: `selector ${sel}` } : { t: `${sel} ≠ ${B.label}`, bad: true }; }
    if (B.type === "configmap") return { t: "mount" };
    if (COMP[A.type].workload && B.type === "service") return { t: `gọi ${svcName(B)}` };
    return null;
  }
  // opts: {pods (thay cho Pod xếp từ trạng thái), podSub, podCls, kill}
  function drawWorld(w, opts = {}) {
    const svg = root.querySelector(".g-stage");
    const lay = newStage(svg, VW, VH);
    const pos = {};
    el("line", { class: "g-divider", x1: EDIT_W + 6, y1: 8, x2: EDIT_W + 6, y2: VH - 8 }, lay.zones);
    // node (vùng chứa Pod)
    const zr = zoneRects(w.nodes.length);
    w.nodes.forEach((n, i) => {
      const z = zr[i], g = el("g", { class: `g-zone ${n.dead ? "dead" : ""} ${S.sel === "node:" + n.name ? "on" : ""}`, "data-zone": n.name, tabindex: 0, role: "button" }, lay.zones);
      el("rect", { x: z.x, y: z.y, width: z.w, height: z.h, rx: 12 }, g);
      const used = w.pods.filter(p => p.node === n.name).length;
      el("text", { x: z.x + 12, y: z.y + 18, class: "g-zone-label" }, g).textContent = `${n.dead ? "💥" : "🖥️"} ${n.name} · ${used}/${n.cap} Pod${n.dead ? " · CHẾT" : ""}`;
    });
    if (!w.nodes.length) el("text", { x: ZONE_X + 12, y: 30, class: "g-zone-label" }, lay.zones).textContent = "Chưa có node nào: Pod không có chỗ chạy";
    const slot = {};
    for (const p of w.pods) {
      if (!p.node) continue;
      const i = w.nodes.findIndex(n => n.name === p.node), j = slot[p.node] = (slot[p.node] ?? -1) + 1;
      pos["pod:" + p.id] = podPos(zr[i], j);
    }
    for (const it of S.items) pos[it.id] = boxOf(it);
    // dây Deployment → Pod (sở hữu, mờ)
    for (const p of w.pods) if (p.node && pos[p.wl]) line(lay.edges, pos[p.wl], pos["pod:" + p.id], "edge g-own");
    // dây người chơi nối
    const mark = S.mark || {};
    S.wires.forEach(wr => {
      const A = pos[wr.from], B = pos[wr.to], p0 = edgePt(A, B, true), p1 = edgePt(A, B, false);
      const lab = wireLabel(wr), state = mark.bad === wr.id || (lab && lab.bad) ? "bad" : mark.ok && mark.ok.includes(wr.id) ? "ok" : "";
      const g = el("g", { class: `g-wire-g ${S.sel === "wire:" + wr.id ? "on" : ""}`, "data-wire": wr.id }, lay.edges);
      el("line", { class: "g-wire-hit", x1: p0.x, y1: p0.y, x2: p1.x, y2: p1.y }, g);
      el("line", { class: `g-wire ${state}`, x1: p0.x, y1: p0.y, x2: p1.x, y2: p1.y, "marker-end": `url(#g-arrow${state})` }, g);
      if (lab) {
        const bg = el("rect", { class: `g-wire-label-bg ${state}`, rx: 5, height: 17 }, g);
        const tx = el("text", { class: "g-wire-label", "text-anchor": "middle" }, g);
        tx.textContent = lab.t;
        const tw = tx.getComputedTextLength() + 10, len = Math.hypot(p1.x - p0.x, p1.y - p0.y);
        let mx = (p0.x + p1.x) / 2, my = (p0.y + p1.y) / 2;
        // dây ngắn: đặt nhãn sang cạnh dây (dây dọc → bên phải, dây ngang → phía trên) cho khỏi đè lên hộp
        if (len < tw + 26) { if (Math.abs(p1.y - p0.y) > Math.abs(p1.x - p0.x)) mx += tw / 2 + 8; else my -= 16; }
        bg.setAttribute("width", tw); bg.setAttribute("x", mx - tw / 2); bg.setAttribute("y", my - 9);
        tx.setAttribute("x", mx); tx.setAttribute("y", my + 4);
      }
    });
    // linh kiện
    const dragging = drag && drag.mode === "wire" ? drag : null;
    for (const it of S.items) {
      const v = itemView(it), pend = COMP[it.type].workload ? w.pods.filter(p => p.wl === it.id && !p.node).length : 0;
      let cls = S.sel === "item:" + it.id ? "on" : "";
      if (dragging && it.id !== dragging.src) cls += canConnect(byId(dragging.src), it).ok ? " g-can" : " g-cannot";
      if (mark.badItem === it.id) cls += " g-badbox";
      drawBox(lay.boxes, { ...pos[it.id], ...v, item: it.id, cls, badge: pend ? `⏳${pend}` : "", handle: COMP[it.type].to && COMP[it.type].to.length && !running });
    }
    // Pod
    for (const p of w.pods) {
      if (!p.node) continue;
      const dead = !alive(w, p), b = pos["pod:" + p.id];
      const sub = dead ? "✕ mất" : p.crash ? "CrashLoop" : opts.podSub ? opts.podSub(p) : p.label;
      drawBox(lay.boxes, { ...b, icon: "📦", label: p.id, sub, cls: `g-pod ${dead || p.crash ? "down" : ""} ${opts.podCls ? opts.podCls(p) : ""}` });
    }
    return { lay, pos };
  }

  // ---------- thao tác: thêm, nối, gỡ, hoàn tác ----------
  function snapshot() {
    S.hist.push(clone({ items: S.items, wires: S.wires, nodes: S.nodes, seq: S.seq }));
    if (S.hist.length > 60) S.hist.shift();
  }
  function changed() { S.mark = null; renderBuild(); }
  function undo() {
    if (running || !S.hist.length) return;
    Object.assign(S, S.hist.pop());
    S.sel = null;
    note("");
    changed();
  }
  function pickName(kind) {
    const used = S.items.filter(i => i.type === kind).map(i => i.name);
    return ((L.names || {})[kind] || []).find(n => !used.includes(n)) || `${kind.slice(0, 3)}-${S.seq}`;
  }
  // chỗ trống gần (x, y) trong vùng lắp, không đè hộp khác
  const clampX = x => Math.max(BW / 2 + 8, Math.min(EDIT_W - BW / 2 - 4, x));
  const clampY = y => Math.max(BH / 2 + 8, Math.min(VH - BH / 2 - 10, y));
  const hits = (x, y, skip) => S.items.some(o => o.id !== skip && Math.abs(o.x - x) < BW + 14 && Math.abs(o.y - y) < BH + 16);
  function freeSpot(x, y, skip) {
    x = clampX(Math.round(x / 10) * 10); y = clampY(Math.round(y / 10) * 10);
    if (!hits(x, y, skip)) return { x, y };
    for (let r = 20; r < 700; r += 20) for (let a = 0; a < 16; a++) {
      const nx = clampX(Math.round((x + r * Math.cos(a * Math.PI / 8)) / 10) * 10), ny = clampY(Math.round((y + r * Math.sin(a * Math.PI / 8)) / 10) * 10);
      if (!hits(nx, ny, skip)) return { x: nx, y: ny };
    }
    return null;
  }
  function addItem(kind, x, y) {
    if (running || left(kind) <= 0) return;
    if (kind === "node") {
      snapshot();
      const name = `node-${S.nodes.length + 1}`;
      S.nodes.push({ name, cap: L.newNode.cap, added: true });
      S.sel = "node:" + name;
      note(`🖥️ Đã thêm ${name}: scheduler sẽ tự xếp Pod lên đó.`, "ok");
      return changed();
    }
    const spot = freeSpot(x ?? 320, y ?? 250);
    if (!spot) return note("Bản đồ đã kín chỗ: gỡ bớt hoặc dời hộp khác ra.");
    snapshot();
    const it = makeItem(kind, spot);
    S.sel = "item:" + it.id;
    note("");
    changed();
  }
  // tạo một linh kiện mới (tên, nhãn, replicas theo specs của màn) và đặt vào bản đồ
  function makeItem(kind, spot) {
    S.seq++;
    const it = { id: `${kind}-${S.seq}`, type: kind, ...spot, added: true };
    if (COMP[kind].workload || kind === "configmap") it.name = pickName(kind);
    if (COMP[kind].workload) {
      const sp = (L.specs || {})[it.name] || {};
      Object.assign(it, { label: sp.label || `app=${it.name}`, replicas: sp.replicas ?? 1, image: sp.image || `${it.name}:v1`, needs: sp.needs || null, lockReplicas: !!sp.lockReplicas });
    }
    if (kind === "service") { it.selector = ""; it.name = pickName("service"); }
    S.items.push(it);
    return it;
  }
  // 🧩 lắp sẵn đáp án: về trạng thái đầu màn rồi dựng lời giải (để xem gói tin chạy)
  function applySolution() {
    const sol = L.solution;
    if (running || !sol) return;
    snapshot();
    const hist = S.hist;
    Object.assign(S, { items: clone(L.items), wires: L.wires.map(([from, to], k) => ({ id: `w0-${k}`, from, to, locked: true })), nodes: clone(L.nodes), seq: 0, wseq: 0 });
    S.hist = hist;
    const ref = {};
    for (const sp of sol.items || []) {
      const { ref: r, type, x, y, ...props } = sp;
      ref[r] = makeItem(type, { x, y });
      Object.assign(ref[r], props);
    }
    for (const [id, props] of Object.entries(sol.set || {})) Object.assign(byId(id), props);
    for (const [a, b] of sol.wires || []) {
      S.wseq++;
      S.wires.push({ id: `w${S.wseq}`, from: ref[a] ? ref[a].id : a, to: ref[b] ? ref[b].id : b });
    }
    S.sel = L.autoSel ? "item:" + L.autoSel : null;
    note("🧩 Đã lắp đáp án. Bấm 🔍 Kiểm tra đường đi hoặc ▶ Chạy thử để xem gói tin chạy.", "ok");
    changed();
  }
  // 👀 xem đáp án: màn đó chỉ còn tối đa 1 sao
  function showSolution() {
    const box = root.querySelector(".g-sol");
    if (!(S || I).peeked && !box.dataset.warned) {
      box.dataset.warned = "1";
      box.hidden = false;
      box.innerHTML = `<p>👀 Xem đáp án thì lần chơi này chỉ được <b>tối đa 1 sao</b>. Thử 🔍 Kiểm tra đường đi trước: nó chỉ ra chỗ đứt kèm gợi ý.</p>
        <div class="exam-nav"><button class="btn" data-act="peek">Vẫn xem đáp án</button><button class="btn" data-act="peek-cancel">Để tôi tự làm</button></div>`;
      return box.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
    if (S) S.peeked = true;
    if (I) I.peeked = true;
    box.hidden = false;
    if (S) {
      const sol = L.solution;
      box.innerHTML = `<h3>👀 Đáp án</h3><ol class="g-sol-steps">${sol.steps.map(t => `<li>${t}</li>`).join("")}</ol>
        <p class="takeaway ok">💡 ${sol.explain}</p>
        <div class="exam-nav"><button class="btn go" data-act="apply-sol">🧩 Lắp sẵn đáp án lên bản đồ</button></div>`;
    } else {
      const fix = L.fixes.findIndex(f => f.ok);
      box.innerHTML = `<h3>👀 Đáp án</h3>
        <p>Lệnh chẩn đoán then chốt: ${L.key.map(k => `<code>${esc(L.cmds[k].c)}</code>`).join(", ")} (đã chạy sẵn ở khung terminal).</p>
        <p>Cách sửa đúng: <b>${"ABCD"[fix]}. ${esc(L.fixes[fix].t)}</b>. Bấm vào nó để hoàn tất màn.</p>`;
      for (const k of L.key) if (!I.ran.includes(k)) I.ran.push(k);
      renderIncident();
    }
    box.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  function removeItem(it) {
    if (!it || it.locked || running) return;
    snapshot();
    S.items = S.items.filter(i => i !== it);
    S.wires = S.wires.filter(w => w.from !== it.id && w.to !== it.id);
    S.sel = null;
    changed();
  }
  function removeWire(id) {
    const w = S.wires.find(x => x.id === id);
    if (!w || w.locked || running) return;
    snapshot();
    S.wires = S.wires.filter(x => x !== w);
    S.sel = null;
    changed();
  }
  function canConnect(A, B) {
    if (!A || !B || A === B) return { ok: false, why: "" };
    if (!(COMP[A.type].to || []).includes(B.type)) return { ok: false, why: whyNot(A, B) };
    if (S.wires.some(w => w.from === A.id && w.to === B.id)) return { ok: false, why: "Hai hộp này đã nối với nhau rồi." };
    return { ok: true };
  }
  function connect(A, B) {
    const c = canConnect(A, B);
    if (!c.ok) { if (c.why) note("✕ " + c.why); return renderBuild(); }
    snapshot();
    // giới hạn số dây ra theo loại đích (vd Ingress chỉ 1 Service, Service chỉ 1 workload): thay dây cũ
    const max = COMP[A.type].max || {}, kindKey = max[B.type] != null ? B.type : max.any != null ? "any" : null;
    let replaced = null;
    if (kindKey) {
      const same = outs(A).filter(w => kindKey === "any" || byId(w.to).type === B.type);
      if (same.length >= max[kindKey]) { replaced = same[0]; S.wires = S.wires.filter(w => w !== replaced); }
    }
    S.wseq = (S.wseq || 0) + 1;
    S.wires.push({ id: `w${S.wseq}`, from: A.id, to: B.id });
    let msg = `✓ Đã nối ${itemView(A).label} → ${itemView(B).label}.`;
    if (A.type === "service" && L.autoWire) msg += ` Selector của Service = ${B.label} (lấy theo dây).`;
    if (A.type === "service" && !L.autoWire) msg += ` Lưu ý: dây chỉ là ý định, selector vẫn là “${A.selector || "chưa chọn"}”.`;
    if (B.type === "configmap") msg += " ConfigMap sẽ được mount vào Pod.";
    if (replaced) msg += ` (Đã thay dây cũ tới ${itemView(byId(replaced.to)).label}.)`;
    note(msg, "ok");
    changed();
  }

  // ---------- kéo thả (Pointer Events: chuột lẫn cảm ứng) ----------
  let drag = null;
  const svgEl = () => root.querySelector(".g-stage");
  function svgPt(e) {
    const svg = svgEl(), p = svg.createSVGPoint();
    p.x = e.clientX; p.y = e.clientY;
    return p.matrixTransform(svg.getScreenCTM().inverse());
  }
  const overTray = e => { const t = document.elementFromPoint(e.clientX, e.clientY); return t && t.closest(".g-tray"); };
  const overSvg = e => { const r = svgEl().getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; };
  function onPointerDown(e) {
    if (!S || running || e.button > 0) return;
    const t = e.target;
    const chip = t.closest(".g-tray [data-kind]");
    if (chip) {
      if (chip.disabled) return;
      e.preventDefault();
      const ghost = document.createElement("div");
      ghost.className = "g-drag-ghost";
      ghost.textContent = chip.dataset.label;
      document.body.appendChild(ghost);
      drag = { mode: "tray", kind: chip.dataset.kind, ghost, x0: e.clientX, y0: e.clientY };
      moveGhost(e);
      return listen();
    }
    const h = t.closest("[data-handle]");
    if (h) {
      e.preventDefault();
      const src = byId(h.dataset.handle), A = boxOf(src);
      drag = { mode: "wire", src: src.id, from: { x: A.x + A.w / 2, y: A.y } };
      S.sel = null;
      renderBuild();
      drag.line = el("line", { class: "g-wire g-temp", x1: drag.from.x, y1: drag.from.y, x2: drag.from.x, y2: drag.from.y, "marker-end": "url(#g-arrow)" }, svgEl().querySelector(".g-packets").previousSibling);
      return listen();
    }
    const box = t.closest("[data-item]");
    if (box) {
      e.preventDefault();
      const it = byId(box.dataset.item), p = svgPt(e);
      drag = { mode: "move", id: it.id, dx: p.x - it.x, dy: p.y - it.y, x0: e.clientX, y0: e.clientY, moved: false };
      return listen();
    }
  }
  function moveGhost(e) { drag.ghost.style.transform = `translate(${e.clientX + 10}px, ${e.clientY + 10}px)`; drag.ghost.classList.toggle("off", !overSvg(e)); }
  let raf = 0;
  function onPointerMove(e) {
    if (!drag) return;
    if (drag.mode === "tray") return moveGhost(e);
    if (drag.mode === "wire") {
      const p = svgPt(e);
      drag.line.setAttribute("x2", p.x); drag.line.setAttribute("y2", p.y);
      const t = document.elementFromPoint(e.clientX, e.clientY), b = t && t.closest("[data-item]");
      svgEl().querySelectorAll(".g-hover").forEach(x => x.classList.remove("g-hover"));
      if (b && b.dataset.item !== drag.src) b.classList.add("g-hover");
      return;
    }
    if (drag.mode === "move") {
      if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 5) return;
      if (!drag.moved) { drag.moved = true; snapshot(); root.classList.add("g-moving"); }
      const it = byId(drag.id), p = svgPt(e);
      it.x = clampX(p.x - drag.dx); it.y = clampY(p.y - drag.dy);
      root.querySelector(".g-tray").classList.toggle("g-drop-del", !!overTray(e) && !it.locked);
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (S) { S.mark = null; renderBuild(); } });
    }
  }
  function onPointerUp(e) {
    const d = drag;
    drag = null;
    unlisten();
    if (!d || !S) return;
    root.classList.remove("g-moving");
    root.querySelector(".g-tray").classList.remove("g-drop-del");
    if (d.mode === "tray") {
      d.ghost.remove();
      if (overSvg(e)) { const p = svgPt(e); addItem(d.kind, Math.min(p.x, EDIT_W - BW / 2), p.y); }
      else if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 5) addItem(d.kind);  // bấm (không kéo): thả vào chỗ trống
      return;
    }
    if (d.mode === "wire") {
      const t = document.elementFromPoint(e.clientX, e.clientY), b = t && t.closest("[data-item]");
      if (b && b.dataset.item !== d.src) return connect(byId(d.src), byId(b.dataset.item));
      if (!b) note("Thả đầu dây lên một hộp khác để nối. Hộp sáng viền xanh là nối được.", "info");
      return renderBuild();
    }
    if (d.mode === "move") {
      const it = byId(d.id);
      if (!d.moved) { S.sel = S.sel === "item:" + it.id ? null : "item:" + it.id; return renderBuild(); }
      if (overTray(e) && !it.locked) { S.hist.pop(); return removeItem(it); }
      const spot = freeSpot(it.x, it.y, it.id);
      if (spot) Object.assign(it, spot);
      changed();
    }
  }
  const listen = () => { addEventListener("pointermove", onPointerMove); addEventListener("pointerup", onPointerUp); addEventListener("pointercancel", onPointerUp); };
  const unlisten = () => { removeEventListener("pointermove", onPointerMove); removeEventListener("pointerup", onPointerUp); removeEventListener("pointercancel", onPointerUp); };

  // ---------- bảng chỉnh linh kiện / dây đang chọn ----------
  function inspectorHtml() {
    if (!S.sel) return `<p class="muted g-insp-empty">👆 Bấm vào một hộp hoặc một dây trên bản đồ để xem và chỉnh.</p>`;
    const [kind, id] = [S.sel.slice(0, S.sel.indexOf(":")), S.sel.slice(S.sel.indexOf(":") + 1)];
    const dis = running ? "disabled" : "";
    const opt = (v, cur, t = v) => `<option value="${esc(v)}" ${String(v) === String(cur) ? "selected" : ""}>${esc(t)}</option>`;
    if (kind === "wire") {
      const w = S.wires.find(x => x.id === id);
      if (!w) return "";
      const A = byId(w.from), B = byId(w.to), lab = wireLabel(w);
      return `<h3>🔗 Dây ${esc(itemView(A).label)} → ${esc(itemView(B).label)}</h3>
        ${lab ? `<p class="g-tip ${lab.bad ? "g-bad-t" : ""}">${esc(lab.t)}${lab.bad ? ": selector của Service không khớp nhãn Pod, request sẽ KHÔNG đi theo dây này." : ""}</p>` : ""}
        ${w.locked ? `<p class="g-tip">Dây có sẵn của màn, không gỡ được.</p>` : `<button class="chip-btn g-del" data-act="del-wire" data-id="${w.id}" ${dis}>✂️ Gỡ dây (Delete)</button>`}`;
    }
    if (kind === "node") {
      const n = S.nodes.find(x => x.name === id);
      if (!n) return "";
      return `<h3>🖥️ ${esc(n.name)}</h3><p class="g-tip">${COMP.node.tip}</p>
        <label class="g-field"><span>Sức chứa</span><b>${n.cap} Pod</b></label>
        <label class="g-field"><span>Chi phí</span><b>$${NODE_COST}/giờ</b></label>
        ${n.added ? `<button class="chip-btn g-del" data-act="del-node" data-id="${esc(n.name)}" ${dis}>🗑 Gỡ node</button>` : ""}`;
    }
    const it = byId(id);
    if (!it) return "";
    const C = COMP[it.type], v = itemView(it), ro = running || it.fixed;
    let h = `<h3>${v.icon} ${esc(v.label)}${it.image ? ` <span class="muted">· image ${esc(it.image)}</span>` : ""}</h3>${C.tip ? `<p class="g-tip">${C.tip}</p>` : ""}`;
    if (it.type === "service") {
      h += L.autoWire
        ? `<label class="g-field"><span>Selector</span><b>${esc(effSel(it) || "(chưa nối)")}</b> <span class="muted">· lấy theo dây nối</span></label>`
        : `<label class="g-field"><span>Selector</span><select data-f="selector" ${dis}>${opt("", it.selector, "(chưa chọn)")}${L.labels.map(l => opt(l, it.selector)).join("")}</select></label>`;
    }
    if (C.workload) {
      const f = L.fields;
      h += f.includes("label") && !ro
        ? `<label class="g-field"><span>Nhãn của Pod</span><select data-f="label" ${dis}>${L.labels.map(l => opt(l, it.label)).join("")}</select></label>`
        : `<label class="g-field"><span>Nhãn của Pod</span><b>${esc(it.label)}</b></label>`;
      h += f.includes("replicas") && !it.lockReplicas && !ro
        ? `<div class="g-field"><span>Replicas</span><span class="g-step">
            <button class="chip-btn" data-act="dec" ${dis || it.replicas <= 0 ? "disabled" : ""} aria-label="Bớt một replica">−</button><b>${it.replicas}</b>
            <button class="chip-btn" data-act="inc" ${dis || it.replicas >= 8 ? "disabled" : ""} aria-label="Thêm một replica">+</button></span></div>`
        : `<label class="g-field"><span>Replicas</span><b>${it.replicas}</b>${it.lockReplicas ? ` <span class="muted">· database chạy 1 bản</span>` : ""}</label>`;
      if (it.needs) h += `<label class="g-field"><span>Cần</span><b>📄 ConfigMap</b> <span class="muted">${needsMissing(it) ? "· chưa nối, Pod sẽ CrashLoop" : "· đã mount ✓"}</span></label>`;
      if (f.includes("strategy")) h += `
        <label class="g-field"><span>maxSurge</span><select data-f="surge" ${dis}>${[0, 1, 2].map(x => opt(x, it.surge, `${x} Pod`)).join("")}</select></label>
        <label class="g-field"><span>maxUnavailable</span><select data-f="unavail" ${dis}>${[0, 1, 2].map(x => opt(x, it.unavail, `${x} Pod`)).join("")}</select></label>
        <label class="g-field g-check"><input type="checkbox" data-f="ready" ${it.ready ? "checked" : ""} ${dis}><span>readinessProbe: chỉ nhận request khi <code>/ready</code> trả 200</span></label>
        <p class="g-tip"><b>maxSurge</b>: được tạo dư bao nhiêu Pod so với ${it.replicas}. <b>maxUnavailable</b>: được thiếu bao nhiêu Pod sẵn sàng. Mặc định của Kubernetes là 25% / 25% (ở đây = 1 / 1) và không có readiness probe.</p>`;
      if (it.fixed) h += `<p class="g-tip">Deployment của đội khác: chỉ xem, không sửa được.</p>`;
    }
    // nối bằng bàn phím: chọn đích rồi bấm Nối
    const targets = S.items.filter(o => canConnect(it, o).ok);
    if (targets.length && !running) h += `<div class="g-field"><span>Nối dây tới</span><span class="g-connect"><select data-f="connect-to">${targets.map(o => opt(o.id, "", itemView(o).label)).join("")}</select><button class="chip-btn" data-act="connect">🔗 Nối</button></span></div>`;
    const ow = outs(it);
    if (ow.length) h += `<div class="g-field"><span>Dây đi ra</span><span class="g-wires">${ow.map(w => `<span class="chip-btn">→ ${esc(itemView(byId(w.to)).label)}${w.locked ? "" : ` <button class="g-x" data-act="del-wire" data-id="${w.id}" aria-label="Gỡ dây" ${dis}>✕</button>`}</span>`).join("")}</span></div>`;
    if (!it.locked) h += `<button class="chip-btn g-del" data-act="del-item" ${dis}>🗑 Gỡ khỏi bản đồ (hoặc kéo về khay)</button>`;
    return h;
  }

  function renderBuild() {
    if (!S) return;
    const w = makeWorld();
    drawWorld(w);
    root.querySelector(".g-insp").innerHTML = inspectorHtml();
    const kinds = Object.keys(L.tray).filter(k => L.tray[k] > 0);
    root.querySelector(".g-tray").innerHTML = (kinds.length ? `<span class="g-tray-h">Khay linh kiện · kéo vào bản đồ</span>` + kinds.map(k =>
      `<button class="g-chip" data-kind="${k}" data-label="${COMP[k].icon} ${COMP[k].name}" ${running || left(k) <= 0 ? "disabled" : ""} title="${esc(COMP[k].tip)}">
        <span class="g-chip-i">${COMP[k].icon}</span><span>${COMP[k].name}</span><small>×${left(k)}</small></button>`).join("")
      : `<span class="g-tray-h">Màn này không có linh kiện để thêm: chỉnh các hộp có sẵn.</span>`) + `<span class="g-tray-del">🗑 Thả vào đây để gỡ</span>`;
    const pods = w.pods.filter(p => p.node).length, pend = w.pods.length - pods, crash = w.pods.filter(p => p.crash).length;
    setStats([["Chi phí", `$${costOf()}/giờ`], ["Pod chạy", `${pods - crash}${pend ? ` (+${pend} Pending)` : ""}${crash ? ` (${crash} lỗi)` : ""}`, crash ? "g-bad" : ""], ["Node", S.nodes.length], ["Dây", S.wires.length]]);
    root.querySelector("[data-act=undo]").disabled = running || !S.hist.length;
  }

  // ---------- 🔍 kiểm tra đường đi ----------
  // các hộp một request đi qua (cho gói tin), chỉ số chặng hỏng và nhãn lỗi; i chọn Pod (chia đều)
  function pathOf(R, pos, i, failOver) {
    const ph = b => ({ x: b.x + b.w / 2 + 70, y: b.y, w: 0, h: 0 });
    const P = id => pos[id], u = P("user");
    if (!R.ing) return { boxes: [u, ph(u)], failAt: 0, label: "chưa có lối vào" };
    if (!R.svc) return { boxes: [u, P(R.ing.id), ph(P(R.ing.id))], failAt: 1, label: "404" };
    const head = [u, P(R.ing.id), P(R.svc.id)];
    if (!R.eps || !R.eps.length) return { boxes: [...head, ph(P(R.svc.id))], failAt: 2, label: "503" };
    const pod = R.eps[i % R.eps.length], pb = pos["pod:" + pod.id];
    if (pod.name !== L.flow[0]) return { boxes: [...head, pb], failAt: 2, label: `404 nhầm ${pod.name}` };
    if (failOver) return { boxes: [...head, pb], failAt: 2, label: "quá tải" };
    if (!L.flow[1]) return { boxes: [...head, pb], failAt: -1, pod };
    if (!R.svc2) return { boxes: [...head, pb, ph(pb)], failAt: 3, label: "500 không gọi được db" };
    if (!R.E2.eps.length) return { boxes: [...head, pb, P(R.svc2.id), ph(P(R.svc2.id))], failAt: 4, label: "503" };
    const p2 = R.E2.eps[i % R.E2.eps.length];
    return { boxes: [...head, pb, P(R.svc2.id), pos["pod:" + p2.id]], failAt: p2.name === L.flow[1] ? -1 : 4, label: `nhầm ${p2.name}`, pod };
  }
  // dây trên đường đi thông của R (tô xanh)
  function routeWires(R) {
    const ids = [R.w1, R.w2, R.w3].filter(Boolean).map(w => w.id);
    const toWl = (svc, name) => svc && S.wires.find(w => w.from === svc.id && byId(w.to).name === name);
    for (const w of [toWl(R.svc, L.flow[0]), toWl(R.svc2, L.flow[1])]) if (w) ids.push(w.id);
    const wl = R.good && R.good[0] && byId(R.good[0].wl), cm = wl && outs(wl).find(w => byId(w.to).type === "configmap");
    if (cm) ids.push(cm.id);
    return ids;
  }
  async function checkPath() {
    if (running) return;
    const tk = ++token;
    running = true; S.sel = null; S.mark = null;
    root.classList.add("g-running");
    renderBuild();
    const w = makeWorld(), R = route(w), { lay, pos } = drawWorld(w);
    const p = pathOf(R, pos, Math.max(0, (R.eps || []).findIndex(x => x.name === L.flow[0])));
    await journey(lay.packets, p.boxes, p.failAt, p.label, tk, null, "✓ tới nơi");
    if (tk !== token) return;
    await sleep(300);
    running = false;
    root.classList.remove("g-running");
    const res = { name: "🔍 Kiểm tra đường đi" };
    const names = ["Khách", "Ingress", R.svc && `svc ${svcName(R.svc)}`, `Pod ${L.flow[0]}`, R.svc2 && `svc ${svcName(R.svc2)}`, L.flow[1] && `Pod ${L.flow[1]}`].filter(Boolean);
    if (R.err) {
      Object.assign(res, explainErr(R.err), { ok: false });
      S.mark = { ok: routeWires(R), badItem: R.err.at && R.err.at.id };
    } else {
      Object.assign(res, { ok: true, msg: `Đường thông: ${names.join(" → ")}.${R.bad.length ? ` ⚠️ Nhưng Service cũng chọn cả Pod ${[...new Set(R.bad.map(x => x.name))].join(", ")}: một phần request sẽ đi nhầm.` : ""}`,
        hint: R.bad.length ? "Selector đang khớp nhãn của nhiều app." : "Bấm ▶ Chạy thử để chạy các bài test." });
      if (R.bad.length) res.ok = false;
      S.mark = { ok: routeWires(R) };
    }
    S.log = [res];
    renderBuild(); renderLog();
  }

  // ---------- ▶ chạy thử ----------
  async function playTraffic(t, tk) {
    const w = makeWorld(t.kill);
    const { lay, pos } = drawWorld(w);
    if (t.kill) {
      const lost = schedule(S.nodes.map(n => ({ ...n })), workloads()).filter(p => p.node === t.kill).length;
      note(`💥 ${t.kill} chết: ${lost} Pod trên đó mất. Trong vài phút đầu, trước khi Kubernetes tạo lại Pod ở node khác, chỉ còn Pod ở các node còn sống gánh tải.`);
      await sleep(900);
    }
    const R = route(w), N = 6, jobs = [], shown = new Set();
    // năng lực: request chia đều cho mọi endpoint; Pod nhầm app trả 404; Pod đúng gánh tối đa POD_RPS
    let okRps = 0, overRps = 0;
    if (R.eps && R.eps.length && (!R.err || R.err.code === "wrong-app")) {
      const share = t.rps / R.eps.length;
      for (const p of R.good || []) { okRps += Math.min(share, POD_RPS); overRps += Math.max(0, share - POD_RPS); }
    }
    if (R.err) okRps = 0;
    const goodIdx = [...Array(N).keys()].filter(i => R.eps && R.eps.length && R.eps[i % R.eps.length].name === L.flow[0]);
    const overN = Math.round(N * overRps / t.rps), overSet = new Set(goodIdx.slice(goodIdx.length - overN));
    for (let i = 0; i < N; i++) {
      const p = pathOf(R, pos, i, overSet.has(i));
      jobs.push(sleep(i * 230).then(() => journey(lay.packets, p.boxes, p.failAt, p.label, tk, shown)));
    }
    okRps = Math.round(okRps);
    setStats([["Bài test", t.name], ["Cần", `${t.rps} req/s`], ["Phục vụ được", `${okRps} req/s`, okRps >= t.rps ? "g-ok" : "g-bad"], ["Chi phí", `$${costOf()}/giờ`]]);
    await Promise.all(jobs);
    await sleep(350);
    const res = { name: t.name, ok: !R.err && okRps >= t.rps };
    if (R.err) Object.assign(res, explainErr(R.err, t));
    else if (R.bad.length) Object.assign(res, { msg: `${Math.round(t.rps * R.bad.length / R.eps.length)} req/s lọt vào Pod ${[...new Set(R.bad.map(x => x.name))].join(", ")} (cũng mang nhãn ${R.E.sel}) và nhận 404.`, hint: "Selector khớp nhãn của nhiều app: mỗi app cần một nhãn riêng." });
    else if (okRps < t.rps) Object.assign(res, { msg: `Cần ${t.rps} req/s nhưng ${R.good.length} Pod chỉ gánh được ${R.good.length * POD_RPS} req/s → ${t.rps - okRps} req/s bị lỗi.`,
      hint: t.kill ? `Sau khi ${t.kill} chết phải còn đủ ${Math.ceil(t.rps / POD_RPS)} Pod ở các node khác. Scheduler rải Pod đều cho node đang ít Pod nhất.` : `Mỗi Pod gánh ${POD_RPS} req/s: cần ít nhất ${Math.ceil(t.rps / POD_RPS)} Pod đang chạy (Pod Pending không tính).` });
    else res.msg = `Phục vụ đủ ${t.rps} req/s bằng ${R.good.length} Pod${t.kill ? ` dù ${t.kill} đã chết` : ""}.`;
    if (!res.ok) S.mark = { ok: routeWires(R), badItem: R.err && R.err.at && R.err.at.id };
    return res;
  }

  // rolling update theo maxSurge / maxUnavailable / readiness; trả về các nhịp {pods, okRps, failRps}
  function simulateRollout(d, rps, nodes) {
    const count = Object.fromEntries(nodes.map(n => [n.name, 0]));
    const place = () => { const n = nodes.filter(x => count[x.name] < x.cap).sort((a, b) => count[a.name] - count[b.name])[0]; if (n) count[n.name]++; return n ? n.name : null; };
    let seq = 0;
    let pods = Array.from({ length: d.replicas }, () => ({ id: `web-${++seq}`, v: 1, warm: 0, node: place() }));
    const isReady = p => p.v === 1 || !d.ready || p.warm === 0;
    const ticks = [];
    for (let guard = 0; guard < 30; guard++) {
      if (!pods.some(p => p.v === 1) && pods.every(p => p.warm === 0)) break;
      // bớt Pod cũ: luôn giữ ít nhất replicas - maxUnavailable Pod sẵn sàng
      let readyN = pods.filter(isReady).length;
      for (const p of pods.filter(x => x.v === 1)) {
        if (readyN - 1 >= d.replicas - d.unavail) { pods = pods.filter(x => x !== p); count[p.node]--; readyN--; }
      }
      // thêm Pod mới: tổng không vượt replicas + maxSurge
      while (pods.length < d.replicas + d.surge && pods.filter(p => p.v === 2).length < d.replicas) {
        pods.push({ id: `web-${++seq}`, v: 2, warm: WARM, node: place() });
      }
      // lưu lượng: Service chia đều cho các Pod Ready; Pod chưa khởi động xong thì trả lỗi
      const eps = pods.filter(isReady), share = rps / Math.max(1, eps.length);
      const okRps = eps.reduce((n, p) => n + (p.warm === 0 ? Math.min(share, POD_RPS) : 0), 0);
      ticks.push({ pods: clone(pods), eps: eps.map(p => p.id), okRps: Math.round(okRps), failRps: Math.round(rps - okRps), readyN: eps.length });
      for (const p of pods) if (p.warm > 0) p.warm--;
    }
    return ticks;
  }
  async function playRollout(t, tk) {
    const d = wlByName("web");
    if (!d.surge && !d.unavail) return { name: t.name, ok: false, msg: "Kubernetes từ chối manifest: maxSurge và maxUnavailable không được cùng bằng 0 (rollout sẽ không bao giờ tiến được).", hint: "Cho ít nhất một trong hai lớn hơn 0." };
    const ticks = simulateRollout(d, t.rps, S.nodes);
    let worst = 0, sawBoot = false, sawShort = false;
    for (let k = 0; k < ticks.length; k++) {
      if (tk !== token) return null;
      const tick = ticks[k], pods = tick.pods.map(p => ({ ...p, wl: d.id, name: "web", label: d.label, crash: false }));
      const w = { nodes: S.nodes.map(n => ({ ...n, dead: false })), pods };
      const { lay, pos } = drawWorld(w, {
        podSub: p => p.v === 1 ? "v1" : p.warm > 0 ? "v2 ⏳ chờ" : "v2 ✓",
        podCls: p => `${p.v === 2 ? "g-v2" : ""} ${p.warm > 0 ? "g-warm" : ""}`,
      });
      const v1 = pods.filter(p => p.v === 1).length;
      setStats([["Nhịp", `${k + 1}`], ["v1 / v2", `${v1} / ${pods.length - v1}`], ["Phục vụ được", `${tick.okRps}/${t.rps} req/s`, tick.failRps > 0 ? "g-bad" : "g-ok"]]);
      worst = Math.max(worst, tick.failRps);
      const eps = pods.filter(p => tick.eps.includes(p.id)), share = t.rps / Math.max(1, eps.length);
      if (eps.some(p => p.warm > 0)) sawBoot = true;
      if (eps.filter(p => p.warm === 0).length * POD_RPS < t.rps) sawShort = true;
      const N = 4, jobs = [], shown = new Set();
      const overN = Math.round(N * Math.max(0, tick.failRps - eps.filter(x => x.warm > 0).length * share) / t.rps);
      for (let i = 0; i < N && eps.length; i++) {
        const p = eps[(i + k) % eps.length], boot = p.warm > 0, over = !boot && i >= N - overN;
        jobs.push(sleep(i * 150).then(() => journey(lay.packets, [pos.user, pos.ing, pos.svc, pos["pod:" + p.id]], boot || over ? 2 : -1, boot ? "502 chưa sẵn sàng" : "quá tải", tk, shown, "", 300)));
      }
      await Promise.all(jobs);
      await sleep(450);
    }
    const res = { name: t.name, ok: worst === 0, ticks: ticks.length };
    if (res.ok) res.msg = `Lên v2 xong sau ${ticks.length} nhịp, không request nào lỗi.`;
    else if (sawBoot) Object.assign(res, { msg: `Service gửi request vào Pod v2 khi nó còn đang khởi động → lỗi 502 (tệ nhất ${worst} req/s).`, hint: "Không có readiness probe thì Pod được coi là sẵn sàng ngay khi container chạy. Bật readinessProbe để Service chỉ gửi request khi Pod trả lời /ready." });
    else if (sawShort) Object.assign(res, { msg: `Có lúc chỉ còn ${Math.min(...ticks.map(x => x.readyN))} Pod sẵn sàng, không đủ cho ${t.rps} req/s (thiếu ${worst} req/s).`, hint: `Cần luôn có ít nhất ${Math.ceil(t.rps / POD_RPS)} Pod sẵn sàng: maxUnavailable tối đa ${d.replicas - Math.ceil(t.rps / POD_RPS)}.` });
    else res.msg = `Có ${worst} req/s bị lỗi.`;
    return res;
  }

  async function runBuild() {
    if (running) return;
    const tk = ++token;
    running = true; S.sel = null; S.log = []; S.mark = null;
    root.classList.add("g-running");
    renderBuild(); renderLog(); note("");
    let all = true, ticks = 0;
    for (const t of L.tests) {
      const res = t.rollout ? await playRollout(t, tk) : await playTraffic(t, tk);
      if (tk !== token || !res) return;
      if (res.ticks) ticks = res.ticks;
      S.log.push(res); renderLog();
      if (!res.ok) { all = false; break; }
    }
    running = false;
    root.classList.remove("g-running");
    note("");
    S.sel = L.autoSel ? "item:" + L.autoSel : null;
    if (!all) { S.fails++; renderBuild(); renderLog(); return; }
    S.mark = null;
    renderBuild();
    const ctx = { S, cost: costOf(), ticks, wl: wlByName };
    const got = L.stars.map(([t, f]) => [t, !!f(ctx)]);
    const n = S.peeked ? 1 : got.filter(x => x[1]).length;
    saveBest(L.id, n);
    api.onScore && api.onScore();
    winCard(n, got, L.solution && L.solution.explain, S.peeked);
  }
  function renderLog() {
    const box = root.querySelector(".g-log");
    if (!box) return;
    const last = S.log[S.log.length - 1], isRun = last && !last.name.startsWith("🔍");
    box.innerHTML = !S.log.length ? "" : `<h3>${isRun ? "Kết quả chạy thử" : "Kiểm tra đường đi"}${S.fails ? ` <span class="muted">· đã chạy hỏng ${S.fails} lần</span>` : ""}</h3><ol>${S.log.map(r =>
      `<li class="${r.ok ? "ok" : "bad"}"><b>${r.ok ? "✓" : "✕"} ${esc(r.name)}</b><br>${esc(r.msg)}${r.hint ? `<br><span class="g-hint">💡 ${esc(r.hint)}</span>` : ""}</li>`).join("")}
      ${isRun && S.log.length < L.tests.length && !last.ok ? L.tests.slice(S.log.length).map(t => `<li class="skip">… ${esc(t.name)} <span class="muted">(chưa chạy)</span></li>`).join("") : ""}</ol>`;
  }

  // ======================================================================
  // TRỰC CA ĐÊM
  // ======================================================================
  function drawDiagram(solved, tk) {
    const D = L.diagram, svg = root.querySelector(".g-stage"), lay = newStage(svg, IW, IH);
    const nodes = Object.fromEntries(Object.entries(D.nodes).map(([id, n]) => [id, { ...n, ...(solved && D.after[id] ? D.after[id] : {}), w: 158, h: 56 }]));
    const seen = new Set(), turnsOf = f => f.map(x => Array.isArray(x[0]) ? x : [x]);
    for (const [a, b] of [...turnsOf(D.symptom).flat(), ...turnsOf(D.fixed).flat(), ...D.extraEdges]) {
      const k = [a, b].sort().join("~");
      if (seen.has(k)) continue;
      seen.add(k);
      const live = turnsOf(solved ? D.fixed : D.symptom).flat().some(([x, y, type]) => [x, y].sort().join("~") === k && type !== "fail");
      line(lay.edges, nodes[a], nodes[b], live ? "edge on" : "edge");
    }
    for (const [id, n] of Object.entries(nodes)) drawBox(lay.boxes, { ...n, cls: n.down ? "down" : "", key: undefined, badge: n.badge });
    return { lay, nodes };
  }
  async function playDiagram(solved) {
    const tk = ++token, { lay, nodes } = drawDiagram(solved, tk), flows = solved ? L.diagram.fixed : L.diagram.symptom;
    await sleep(350);
    for (const turn of flows) {
      if (tk !== token) return;
      const ps = Array.isArray(turn[0]) ? turn : [turn];
      await Promise.all(ps.map(([a, b, type, label]) => packet(lay.packets, nodes[a], nodes[b], type, label, tk)));
    }
  }
  const clockOf = () => { const m = I.ran.length * 2 + I.wrong * 5, t = 120 + m; return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`; };
  function renderIncident() {
    const term = I.ran.map(k => {
      const c = L.cmds[k];
      return `<span class="ps">$ </span>${esc(c.c)}\n${c.out.map(o => o.startsWith("# ") ? `<span class="cmt">${esc(o)}</span>` : `<span class="out">${esc(o)}</span>`).join("\n")}`;
    }).join("\n\n");
    root.querySelector(".g-cmds").innerHTML = L.cmds.map((c, k) =>
      `<button class="chip-btn g-cmd ${I.ran.includes(k) ? "on" : ""}" data-cmd="${k}" ${I.ran.includes(k) || I.solved ? "disabled" : ""}><span class="ps">$</span> ${esc(c.c)}</button>`).join("");
    const pre = root.querySelector(".g-term");
    pre.innerHTML = term || `<span class="cmt"># Chưa chạy lệnh nào. Bấm một lệnh ở trên để xem kết quả.</span>`;
    pre.scrollTop = pre.scrollHeight;
    root.querySelector(".g-fixes").innerHTML = L.fixes.map((f, k) => {
      const tried = I.tried.includes(k), cls = tried ? (f.ok ? "right" : "wrong") : I.peeked && f.ok ? "g-hint-opt" : "";
      return `<button class="opt ${cls}" data-fix="${k}" ${tried || I.solved ? "disabled" : ""}><span class="key">${"ABCD"[k]}</span><span class="t">${esc(f.t)}${tried && !f.ok ? `<span class="why">${esc(f.why)}</span>` : ""}</span></button>`;
    }).join("");
    setStats([["Giờ", clockOf()], ["Lệnh đã chạy", I.ran.length], ["Sửa nhầm", I.wrong, I.wrong ? "g-bad" : ""]]);
  }
  function runCmd(k) {
    if (I.solved || I.ran.includes(k)) return;
    I.ran.push(k);
    renderIncident();
  }
  function tryFix(k) {
    if (I.solved || I.tried.includes(k)) return;
    I.tried.push(k);
    const f = L.fixes[k];
    if (!f.ok) { I.wrong++; renderIncident(); return; }
    I.solved = true;
    renderIncident();
    playDiagram(true);
    const got = [["Khắc phục được sự cố", true], ["Không sửa nhầm lần nào", I.wrong === 0], [`Chẩn đoán gọn: không quá ${L.par} lệnh`, I.ran.length <= L.par]];
    const n = I.peeked ? 1 : got.filter(x => x[1]).length;
    saveBest(L.id, n);
    api.onScore && api.onScore();
    winCard(n, got, L.explain, I.peeked);
  }


  // ======================================================================
  // TRANG
  // ======================================================================
  function winCard(n, got, explain, peeked) {
    const i = LEVELS.indexOf(L), nx = LEVELS[i + 1];
    const card = root.querySelector(".g-win");
    card.hidden = false;
    card.innerHTML = `<div class="step-top"><b>🎉 Qua màn!</b><span class="g-stars" aria-label="${n} trên 3 sao">${starText(n)}</span></div>
      ${peeked ? `<p class="muted">👀 Bạn đã xem đáp án nên màn này chỉ tính 1 sao. Bấm “Chơi lại màn này” để thử tự làm.</p>` : `<ul class="g-crit">${got.map(([t, ok]) => `<li class="${ok ? "ok" : ""}">${ok ? "★" : "☆"} ${esc(t)}</li>`).join("")}</ul>`}
      ${explain ? `<p class="takeaway ok">💡 <b>Vì sao:</b> ${explain}</p>` : ""}
      <div class="exam-nav">
        <button class="btn" data-act="replay">↺ Chơi lại màn này</button>
        ${L.lesson ? `<a class="btn" href="#/${L.lesson}/1">📖 Ôn bài liên quan</a>` : ""}
        ${nx ? `<a class="btn go" href="#/thuc-hanh/${nx.id}">Màn tiếp: ${esc(nx.title)} →</a>` : `<a class="btn go" href="#/thuc-hanh">Về danh sách màn →</a>`}
      </div>`;
    card.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  const chapterOf = l => CHAPTERS.find(c => c.id === l.chapter);

  function renderHome() {
    document.title = "Thực hành · learn-k8s-online";
    root.innerHTML = `<div class="crumbs">🎮 Thực hành</div>
      <h1>Thực hành</h1>
      <p class="lesson-summary">Mini game trên chính các sơ đồ của site: kéo thả linh kiện để tự lắp hệ thống cho đúng đề bài, hoặc trực ca sửa sự cố. Mỗi màn tối đa 3 sao. <b>Bản chơi thử</b>, góp ý để chỉnh tiếp nhé!</p>
      ${CHAPTERS.map(c => `<h2 class="exam-h2">${c.icon} ${esc(c.title)}</h2><p class="lesson-summary">${esc(c.summary)}</p>
        <div class="topic-grid">${levelsOf(c.id).map((l, i) => `<a class="topic-card" href="#/thuc-hanh/${l.id}">
          <span class="topic-icon" aria-hidden="true">${best[l.id] ? "🏅" : c.icon}</span>
          <span class="topic-title">Màn ${i + 1}: ${esc(l.title)}</span>
          <span class="topic-sum">${l.brief.replace(/<[^>]+>/g, "")}</span>
          <span class="chips"><span class="chip lvl g-stars-chip">${starText(best[l.id] || 0)}</span></span></a>`).join("")}</div>`).join("")}`;
  }

  function renderLevel(id) {
    L = levelById(id);
    if (!L) return renderHome();
    const c = chapterOf(L), no = levelsOf(L.chapter).indexOf(L) + 1;
    document.title = `${L.title} · Thực hành · learn-k8s-online`;
    const head = `<div class="crumbs"><a href="#/thuc-hanh">🎮 Thực hành</a> &nbsp;/&nbsp; ${c.icon} ${esc(c.title)} &nbsp;/&nbsp; <b>Màn ${no}</b></div>
      <div class="lesson-head"><h1>${esc(L.title)}</h1>
        <div class="chips"><span class="chip steps">${c.icon} ${esc(c.title)}</span>${L.chapter === "build" ? `<span class="chip time">${L.autoWire ? "🔗 Dây tự đặt selector" : "🏷️ Tự đặt nhãn / selector"}</span>` : ""}${best[L.id] ? `<span class="chip lvl">Tốt nhất ${starText(best[L.id])}</span>` : ""}</div></div>`;
    if (L.chapter === "build") {
      I = null;
      S = { items: clone(L.items), wires: L.wires.map(([from, to], k) => ({ id: `w0-${k}`, from, to, locked: true })),
        nodes: clone(L.nodes), seq: 0, wseq: 0, hist: [], sel: L.autoSel ? "item:" + L.autoSel : null, fails: 0, log: [], mark: null };
      root.innerHTML = `${head}
        <section class="step-card g-brief"><p>${L.brief}</p>
          <div class="g-cols"><div><b>🎯 Yêu cầu</b><ul>${L.goals.map(g => `<li>${g}</li>`).join("")}</ul></div>
          <div><b>🧪 Bài test</b><ol>${L.tests.map(t => `<li>${esc(t.name)}</li>`).join("")}</ol></div>
          <div><b>⭐ Sao</b><ul class="g-crit">${L.stars.map(([t]) => `<li>☆ ${esc(t)}</li>`).join("")}</ul></div></div></section>
        <section class="stage-card g-card">
          <div class="g-tray" role="toolbar" aria-label="Khay linh kiện"></div>
          <div class="g-statbar g-stats"></div>
          <div class="stage-scroll"><svg class="g-stage g-build" role="img" aria-label="Bản đồ lắp hệ thống"></svg></div>
          <p class="g-help">🖱️ Kéo linh kiện từ khay vào bản đồ · kéo chấm <b>●</b> ở mép hộp sang hộp khác để nối dây · kéo hộp về khay để gỡ · bấm vào hộp / dây để xem và chỉnh · <kbd>Delete</kbd> gỡ, <kbd>Ctrl Z</kbd> hoàn tác</p>
          <p class="g-note" hidden></p>
        </section>
        <div class="exam-nav g-actions">
          <button class="btn" data-act="check">🔍 Kiểm tra đường đi</button>
          <button class="btn go" data-act="run">▶ Chạy thử</button>
          <button class="btn" data-act="undo" title="Ctrl Z">↶ Hoàn tác</button>
          <button class="btn" data-act="reset">↺ Làm lại</button>
          <button class="btn" data-act="peek">👀 Đáp án</button>
        </div>
        <section class="step-card g-sol" hidden></section>
        <section class="step-card g-insp" aria-live="polite"></section>
        <section class="step-card g-log" aria-live="polite"></section>
        <section class="step-card g-win" hidden></section>`;
      renderBuild();
      renderLog();
    } else {
      S = null;
      I = { ran: [], tried: [], wrong: 0, solved: false };
      root.innerHTML = `${head}
        <section class="step-card g-brief"><p class="takeaway bad">${esc(L.alert)}</p><p>${L.brief}</p>
          <p class="muted">Mỗi lệnh tốn 2 phút, mỗi lần sửa nhầm tốn 5 phút. ⭐ sửa được · ⭐ không sửa nhầm · ⭐ chẩn đoán trong tối đa ${L.par} lệnh.</p></section>
        <section class="stage-card g-card"><div class="g-statbar g-stats"></div>
          <div class="stage-scroll"><svg class="g-stage" role="img" aria-label="Sơ đồ hệ thống đang lỗi"></svg></div></section>
        <div class="exam-nav g-replay"><button class="chip-btn" data-act="symptom">▶ Xem lại triệu chứng</button><button class="chip-btn" data-act="peek">👀 Đáp án</button></div>
        <section class="step-card"><b>🖥️ Chẩn đoán</b><div class="g-cmds"></div><pre class="cmd g-term" aria-live="polite"></pre></section>
        <section class="step-card"><b>🔧 Chọn cách sửa</b><div class="quiz-options g-fixes"></div></section>
        <section class="step-card g-sol" hidden></section>
        <section class="step-card g-win" hidden></section>`;
      renderIncident();
      playDiagram(false);
    }
  }

  function onClick(e) {
    const t = e.target.closest("[data-act], [data-cmd], [data-fix], [data-wire], [data-zone], [data-kind]");
    if (!t || !root.contains(t) || t.disabled) return;
    if (t.dataset.kind) { if (e.detail === 0) addItem(t.dataset.kind); return; }
    if (t.dataset.cmd) return runCmd(+t.dataset.cmd);
    if (t.dataset.fix) return tryFix(+t.dataset.fix);
    if (S && !running && t.dataset.wire) { S.sel = S.sel === "wire:" + t.dataset.wire ? null : "wire:" + t.dataset.wire; return renderBuild(); }
    if (S && !running && t.dataset.zone) { S.sel = S.sel === "node:" + t.dataset.zone ? null : "node:" + t.dataset.zone; return renderBuild(); }
    const act = t.dataset.act, sel = S && S.sel, it = sel && sel.startsWith("item:") ? byId(sel.slice(5)) : null;
    if (act === "run") runBuild();
    else if (act === "check") checkPath();
    else if (act === "undo") undo();
    else if (act === "reset" || act === "replay") { token++; running = false; renderLevel(L.id); window.scrollTo({ top: 0, behavior: "smooth" }); }
    else if (act === "del-item") removeItem(it);
    else if (act === "del-wire") removeWire(t.dataset.id);
    else if (act === "del-node") { if (running) return; snapshot(); S.nodes = S.nodes.filter(n => n.name !== t.dataset.id); S.sel = null; changed(); }
    else if (act === "inc" && it) { snapshot(); it.replicas++; note(""); changed(); }
    else if (act === "dec" && it) { snapshot(); it.replicas--; note(""); changed(); }
    else if (act === "connect" && it) connect(it, byId(root.querySelector("[data-f=connect-to]").value));
    else if (act === "symptom") playDiagram(I && I.solved);
    else if (act === "peek") showSolution();
    else if (act === "peek-cancel") { const b = root.querySelector(".g-sol"); b.hidden = true; }
    else if (act === "apply-sol") applySolution();
  }
  function onChange(e) {
    const f = e.target.dataset.f, it = S && S.sel && S.sel.startsWith("item:") && byId(S.sel.slice(5));
    if (!f || f === "connect-to" || !it || running) return;
    snapshot();
    if (f === "ready") it.ready = e.target.checked;
    else if (f === "surge" || f === "unavail") it[f] = +e.target.value;
    else it[f] = e.target.value;
    note("");
    changed();
  }
  function onKey(e) {
    if (!S || running || !root || !root.isConnected) return;
    const inField = e.target.closest && e.target.closest("input, select, textarea");
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !inField) { e.preventDefault(); return undo(); }
    if ((e.key === "Delete" || e.key === "Backspace") && !inField && S.sel) {
      e.preventDefault();
      if (S.sel.startsWith("item:")) removeItem(byId(S.sel.slice(5)));
      else if (S.sel.startsWith("wire:")) removeWire(S.sel.slice(5));
      return;
    }
    // Enter / Space trên hộp đang focus: chọn hộp đó
    const box = e.target.closest && e.target.closest("[data-item]");
    if (box && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); S.sel = "item:" + box.dataset.item; renderBuild(); }
  }
  addEventListener("keydown", e => { if (root && S) onKey(e); });

  window.HTB_GAME = {
    render(el, id, opts = {}) {
      token++; running = false; api = opts; drag = null; unlisten();
      root = el;
      root.onclick = onClick; root.onchange = onChange; root.onpointerdown = onPointerDown;
      S = null; I = null;
      if (id) renderLevel(id); else renderHome();
    },
    stop() {
      token++; running = false; drag = null; unlisten();
      document.querySelectorAll(".g-drag-ghost").forEach(g => g.remove());
      if (root) { root.onclick = root.onchange = root.onpointerdown = null; root.classList.remove("g-running", "g-moving"); }
      S = null; I = null;
    },
    progress() { return [LEVELS.reduce((n, l) => n + (best[l.id] || 0), 0), LEVELS.length * 3]; },
    navHtml(cur) {
      const [s, m] = this.progress();
      return `<a class="topic-head ${!cur ? "on" : ""}" href="#/thuc-hanh"><span>🎮 Tất cả màn chơi</span><span>${s}/${m} ★</span></a>`
        + CHAPTERS.map(c => `<div class="module"><div class="module-title"><span>${c.icon} ${esc(c.title)}</span></div>${levelsOf(c.id).map((l, i) =>
          `<a class="lesson-link ${l.id === cur ? "on" : ""} ${best[l.id] ? "done" : ""}" href="#/thuc-hanh/${l.id}">
            <span class="no">${best[l.id] ? "✓" : i + 1}</span><span><span class="t">${esc(l.title)}</span><span class="s">${starText(best[l.id] || 0)}</span></span></a>`).join("")}</div>`).join("");
    },
    // để kiểm tra bằng Node: mô phỏng rolling update
    _sim: simulateRollout,
  };
})();
