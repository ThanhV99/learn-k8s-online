/* Sidecar container gắn sẵn (k8s-sidecar): sơ đồ, các bước và câu kiểm tra viết tay của bài.
   Tên, tóm tắt, nhóm bài nằm trong catalog.js. File này chỉ được tải khi mở bài.
   Dựa theo https://kubernetes.io/docs/tutorials/ (viết lại bằng tiếng Việt, kèm sơ đồ). */
htbLesson("k8s-sidecar", {
  nodes: {
    cp:      { x: 110, y: 110, icon: "🧠", label: "API server", sub: "nhận Pod spec" },
    kubelet: { x: 110, y: 390, icon: "🤖", label: "kubelet", sub: "chạy Pod" },
    side:    { x: 400, y: 110, icon: "🛰️", label: "Sidecar", sub: "gom log" },
    app:     { x: 400, y: 390, icon: "🟦", label: "Container app", sub: "việc chính" },
    logs:    { x: 690, y: 110, icon: "🗄️", label: "Kho log", sub: "ngoài cụm" },
    webhook: { x: 690, y: 390, icon: "🪝", label: "Webhook", sub: "service mesh" },
  },
  stats: [["pha", "Pha"], ["side", "Sidecar"], ["app", "App"]],
  steps: [
    {
      title: "Sidecar làm gì",
      text: "Sidecar là container phụ nằm chung Pod với app, lo việc ngoài lề: gom log, đo đạc, mã hoá kết nối… App ghi log ra, sidecar gửi log đi.",
      focus: ["side", "app", "logs"], dim: ["cp", "kubelet", "webhook"],
      flows: [["app", "side", "req", "log"], ["side", "logs", "req", "đẩy log"]],
      stats: { pha: "—", side: "—", app: "—" },
    },
    {
      title: "Khai báo sidecar gắn sẵn",
      text: "Sidecar gắn sẵn (built-in) được khai báo trong initContainers nhưng có restartPolicy: Always. Nhờ đó nó không chạy một lần rồi thoát như init container thường mà chạy suốt đời Pod.",
      focus: ["side"], dim: ["cp", "kubelet", "webhook", "logs"],
      cmd: ["# spec:", "#   initContainers:", "#   - name: log-shipper", "#     restartPolicy: Always", "#   containers:", "#   - name: app"],
    },
    {
      title: "Khởi động trước app",
      text: "kubelet chạy sidecar trước, chờ nó khởi động xong rồi mới chạy container app. Nhờ vậy dòng log đầu tiên của app cũng không bị mất.",
      focus: ["kubelet", "side", "app"], dim: ["cp", "webhook", "logs"],
      flows: [["kubelet", "side", "req", "① start"], ["side", "kubelet", "res", "đã chạy"], ["kubelet", "app", "req", "② start"]],
      stats: { pha: "Khởi động", side: "Running", app: "Running" },
    },
    {
      title: "Dừng sau app",
      text: "Khi Pod kết thúc, app nhận SIGTERM trước. App dừng xong, sidecar mới nhận SIGTERM; quá hạn thì bị SIGKILL. Sidecar kịp đẩy nốt log cuối của app.",
      focus: ["kubelet", "side", "app"], dim: ["cp", "webhook"],
      flows: [["kubelet", "app", "fail", "① SIGTERM"], ["side", "logs", "req", "log cuối"], ["kubelet", "side", "fail", "② SIGTERM"]],
      stats: { pha: "Kết thúc", side: "Terminated", app: "Terminated" },
    },
    {
      title: "Không giữ Job lại",
      text: "Với Job (restartPolicy OnFailure hoặc Never), app xong việc là Job hoàn thành, dù sidecar vẫn đang chạy. Trước đây sidecar viết như container thường khiến Job treo mãi.",
      focus: ["app", "side"], dim: ["cp", "kubelet", "webhook", "logs"],
    },
    {
      title: "Kiểm tra cụm có hỗ trợ",
      text: "Cần Kubernetes đủ mới (bản hướng dẫn nêu từ 1.29; ổn định từ 1.33). Kiểm tra feature gate SidecarContainers trên API server và trên từng node.",
      focus: ["cp", "kubelet"], dim: ["side", "app", "logs", "webhook"],
      cmd: ["kubectl get --raw /metrics | grep kubernetes_feature_enabled | grep SidecarContainers", "> kubernetes_feature_enabled{name=\"SidecarContainers\",stage=\"BETA\"} 1", "kubectl get --raw /api/v1/nodes/<node>/proxy/metrics | grep SidecarContainers"],
      flows: [["kubelet", "cp", "hs", "feature gate"]],
    },
    {
      title: "Lỗi hay gặp: mất restartPolicy",
      text: "Một số công cụ cũ ghi đè Pod spec và làm rơi restartPolicy: Always. Sidecar biến thành init container thường, chạy mãi không thoát, Pod kẹt ở pha khởi tạo.",
      focus: ["kubelet"], down: ["side"], dim: ["cp", "logs", "webhook", "app"],
      cmd: ["kubectl describe pod <tên-pod>", "# kiểm tra init container còn restartPolicy: Always không"],
      stats: { pha: "Init (kẹt)", side: "không thoát", app: "chưa chạy" },
      note: "Sửa công cụ để cập nhật bằng patch, không ghi đè cả spec.",
    },
    {
      title: "Sidecar được tiêm tự động",
      text: "Service mesh thường dùng mutating webhook để tự chèn sidecar vào mọi Pod. Nếu có node chưa hỗ trợ sidecar gắn sẵn, gắn nhãn node và dùng node affinity để Pod có sidecar chỉ lên node hỗ trợ.",
      focus: ["webhook", "cp", "kubelet"], dim: ["app", "logs"],
      flows: [["webhook", "cp", "req", "chèn sidecar"], ["cp", "kubelet", "req", "Pod spec"], ["kubelet", "side", "req", "start"]],
      stats: { pha: "Khởi động", side: "Running", app: "—" },
    },
  ],
  quiz: [
    { q: "Sidecar gắn sẵn được khai báo thế nào?", step: 2,
      a: ["Trong initContainers với restartPolicy: Always", "Trong containers với tên bắt đầu bằng sidecar-", "Bằng annotation sidecar=true", "Trong một Pod riêng"],
      explain: "restartPolicy: Always biến init container thành sidecar chạy suốt đời Pod." },
    { q: "Thứ tự dừng khi Pod kết thúc là gì?", step: 4,
      a: ["App dừng trước, sidecar nhận SIGTERM sau", "Sidecar dừng trước, rồi tới app", "Tất cả dừng cùng lúc", "Sidecar không bao giờ dừng"],
      explain: "Nhờ vậy sidecar kịp xử lý nốt log cuối của app." },
    { q: "Một công cụ làm rơi restartPolicy: Always khỏi sidecar. Hậu quả?", step: 7,
      a: ["Nó thành init container thường, chạy mãi không thoát nên Pod kẹt khởi tạo", "Không có gì thay đổi", "Sidecar chạy song song như cũ", "App chạy trước sidecar"],
      explain: "Init container thường phải thoát thì container sau mới được chạy." },
  ],
});
