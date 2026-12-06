/* Giới hạn container bằng AppArmor (k8s-apparmor): sơ đồ, các bước và câu kiểm tra viết tay của bài.
   Tên, tóm tắt, nhóm bài nằm trong catalog.js. File này chỉ được tải khi mở bài.
   Dựa theo https://kubernetes.io/docs/tutorials/ (viết lại bằng tiếng Việt, kèm sơ đồ). */
htbLesson("k8s-apparmor", {
  nodes: {
    dev:     { x: 110, y: 110, icon: "💻", label: "kubectl", sub: "máy bạn" },
    api:     { x: 400, y: 110, icon: "🧠", label: "API server", sub: "Kubernetes API" },
    kubelet: { x: 690, y: 110, icon: "🖥️", label: "Node", sub: "kubelet" },
    fs:      { x: 110, y: 390, icon: "📁", label: "Hệ thống file", sub: "/tmp" },
    pod:     { x: 400, y: 390, icon: "📦", label: "hello-apparmor", sub: "busybox:1.28" },
    prof:    { x: 690, y: 390, icon: "🛡️", label: "Profile", sub: "deny-write" },
  },
  stats: [["profile", "Profile"], ["state", "Pod"], ["write", "Ghi file"]],
  steps: [
    {
      title: "AppArmor là gì",
      text: "AppArmor là module bảo mật của kernel Linux: mỗi chương trình chạy theo một profile liệt kê được phép đọc, ghi, mở mạng tới đâu. Kubernetes cho bạn chọn profile cho từng container. Trước hết kiểm tra node có bật AppArmor.",
      focus: ["kubelet", "prof"], dim: ["dev", "api", "fs", "pod"],
      cmd: ["cat /sys/module/apparmor/parameters/enabled", "> Y"],
      stats: { profile: "—", state: "—", write: "—" },
    },
    {
      title: "Nạp profile lên mọi node",
      text: "Profile k8s-apparmor-example-deny-write chặn mọi thao tác ghi file. Profile phải có sẵn trên node trước khi Pod chạy; scheduler không biết node nào có profile nào, nên nạp lên tất cả node (hoặc gắn nhãn node và dùng nodeSelector).",
      focus: ["kubelet", "prof"], dim: ["dev", "api", "fs", "pod"],
      cmd: ["# trên từng node (qua SSH):", "sudo apparmor_parser -q <<EOF", "profile k8s-apparmor-example-deny-write flags=(attach_disconnected) {", "  file,", "  deny /** w,", "}", "EOF"],
      flows: [["prof", "kubelet", "req", "nạp vào kernel"]],
      stats: { profile: "deny-write (đã nạp)" },
    },
    {
      title: "Gắn profile vào Pod",
      text: "Pod hello-apparmor khai báo securityContext.appArmorProfile kiểu Localhost, tên profile deny-write. Đặt ở cấp container thì ghi đè cấp Pod.",
      focus: ["dev", "api", "kubelet", "pod", "prof"], dim: ["fs"],
      cmd: ["# securityContext:", "#   appArmorProfile:", "#     type: Localhost", "#     localhostProfile: k8s-apparmor-example-deny-write", "kubectl create -f hello-apparmor.yaml"],
      flows: [["dev", "api", "req", "create"], ["api", "kubelet", "req", "chạy Pod"], ["kubelet", "pod", "req", "start"], ["prof", "pod", "hs", "áp profile"]],
      stats: { state: "Running" },
    },
    {
      title: "Kiểm tra profile đang áp",
      text: "Đọc /proc/1/attr/current trong container để thấy tiến trình đang chạy dưới profile nào, ở chế độ enforce.",
      focus: ["dev", "pod"], dim: ["fs", "api"],
      cmd: ["kubectl exec hello-apparmor -- cat /proc/1/attr/current", "> k8s-apparmor-example-deny-write (enforce)"],
    },
    {
      title: "Thử ghi file: bị chặn",
      text: "touch /tmp/test bị kernel từ chối. Dù kẻ xấu chiếm được container, nó cũng không ghi được file nào.",
      focus: ["pod", "fs", "prof"], dim: ["dev", "api", "kubelet"],
      cmd: ["kubectl exec hello-apparmor -- touch /tmp/test", "> touch: /tmp/test: Permission denied"],
      flows: [["pod", "fs", "fail", "ghi /tmp/test"]],
      stats: { write: "bị chặn ✓" },
    },
    {
      title: "Profile chưa nạp thì sao",
      text: "Tạo Pod hello-apparmor-2 dùng profile allow-write, chưa hề nạp lên node. Pod không chạy được và kẹt ở Pending; describe cho thấy sự kiện “profile not found”.",
      focus: ["kubelet", "prof", "pod"], dim: ["dev", "api", "fs"],
      cmd: ["kubectl describe pod hello-apparmor-2", "> Status: Pending", "> Warning  Failed  …  apparmor profile not found k8s-apparmor-example-allow-write"],
      flows: [["kubelet", "prof", "fail", "allow-write?"]],
      stats: { profile: "allow-write (chưa nạp)", state: "Pending", write: "—" },
      badges: { pod: "-2" },
    },
    {
      title: "Ba kiểu profile",
      text: "RuntimeDefault: profile mặc định của container runtime. Localhost: profile do bạn nạp trên node (phải kèm localhostProfile). Unconfined: không áp AppArmor. Từ 1.30 dùng trường securityContext.appArmorProfile; annotation cũ đã bỏ.",
      focus: ["prof"], dim: ["dev", "api", "fs", "kubelet", "pod"],
      badges: { pod: "" },
    },
  ],
  quiz: [
    { q: "Profile AppArmor phải có ở đâu trước khi Pod chạy?", step: 2,
      a: ["Được nạp vào kernel trên node sẽ chạy Pod", "Trong image container", "Trong ConfigMap", "Trên máy chạy kubectl"],
      explain: "Scheduler không biết node nào có profile, nên nạp lên mọi node." },
    { q: "Container dùng profile deny-write chạy touch /tmp/test thì sao?", step: 5,
      a: ["Permission denied", "Tạo file thành công", "Container bị xoá", "Pod khởi động lại"],
      explain: "Kernel chặn mọi thao tác ghi file theo profile." },
    { q: "Pod dùng profile chưa được nạp lên node thì sao?", step: 6,
      a: ["Không chạy được, kẹt Pending với sự kiện profile not found", "Chạy bình thường không giới hạn", "Tự dùng RuntimeDefault", "Tự nạp profile"],
      explain: "Kubernetes không tự nạp profile cho bạn." },
  ],
});
