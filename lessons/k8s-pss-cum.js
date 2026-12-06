/* Pod Security Standards cho cả cụm (k8s-pss-cum): sơ đồ, các bước và câu kiểm tra viết tay của bài.
   Tên, tóm tắt, nhóm bài nằm trong catalog.js. File này chỉ được tải khi mở bài.
   Dựa theo https://kubernetes.io/docs/tutorials/ (viết lại bằng tiếng Việt, kèm sơ đồ). */
htbLesson("k8s-pss-cum", {
  nodes: {
    dev:  { x: 110, y: 110, icon: "💻", label: "kubectl", sub: "máy bạn" },
    cfg:  { x: 110, y: 390, icon: "📜", label: "Admission cfg", sub: "cluster-level-pss" },
    api:  { x: 400, y: 250, icon: "🧠", label: "API server", sub: "Pod Security" },
    good: { x: 690, y: 110, icon: "✅", label: "Pod nginx", sub: "đạt baseline" },
    bad:  { x: 690, y: 390, icon: "⛔", label: "Pod đặc quyền", sub: "privileged: true" },
  },
  stats: [["enforce", "enforce"], ["warn", "warn"], ["audit", "audit"]],
  steps: [
    {
      title: "Ba mức, ba chế độ",
      text: "Ba mức từ lỏng tới chặt: privileged (không giới hạn), baseline (chặn kiểu leo thang đặc quyền đã biết), restricted (theo thực hành tốt nhất). Ba chế độ: enforce (từ chối), warn (cho qua nhưng cảnh báo người dùng), audit (ghi vào nhật ký kiểm toán).",
      focus: ["api"], dim: ["dev", "cfg", "good", "bad"],
      stats: { enforce: "—", warn: "—", audit: "—" },
    },
    {
      title: "Thử trước khi siết",
      text: "Trên một cụm kind chưa có chính sách, dùng --dry-run=server để hỏi “nếu áp mức này cho mọi namespace thì Pod nào vi phạm?”. privileged: không cảnh báo. baseline và restricted: nhiều Pod hệ thống trong kube-system vi phạm.",
      focus: ["dev", "api"], dim: ["cfg", "good", "bad"],
      cmd: ["kind create cluster --name psa-wo-cluster-pss", "kubectl label --dry-run=server --overwrite ns --all pod-security.kubernetes.io/enforce=restricted", "> Warning: existing pods in namespace \"kube-system\" violate the new PodSecurity enforce level \"restricted:latest\""],
      flows: [["dev", "api", "req", "dry-run restricted"], ["api", "dev", "res", "⚠ cảnh báo"]],
    },
    {
      title: "Viết cấu hình mặc định",
      text: "File AdmissionConfiguration cho plugin PodSecurity: enforce baseline, audit và warn restricted, phiên bản latest. Miễn trừ namespace kube-system vì Pod hệ thống cần quyền cao.",
      focus: ["cfg"], dim: ["dev", "good", "bad"],
      cmd: ["# /tmp/pss/cluster-level-pss.yaml", "# defaults:", "#   enforce: \"baseline\"", "#   audit: \"restricted\"", "#   warn: \"restricted\"", "# exemptions:", "#   namespaces: [kube-system]"],
      stats: { enforce: "baseline", warn: "restricted", audit: "restricted" },
    },
    {
      title: "Dựng cụm mới với cấu hình đó",
      text: "Cấu hình kind truyền file vào API server qua cờ admission-control-config-file. Cách này chỉ áp dụng khi dựng cụm mới.",
      focus: ["cfg", "api"], dim: ["dev", "good", "bad"],
      cmd: ["kind create cluster --name psa-with-cluster-pss --config /tmp/pss/cluster-config.yaml", "kubectl cluster-info --context kind-psa-with-cluster-pss"],
      flows: [["cfg", "api", "req", "admission-control-config-file"]],
    },
    {
      title: "Pod đạt baseline: được tạo, kèm cảnh báo",
      text: "Pod nginx bình thường đạt baseline nên được tạo. Nhưng nó chưa đạt restricted, nên chế độ warn in ra cảnh báo những gì còn thiếu.",
      focus: ["dev", "api", "good"], dim: ["cfg", "bad"],
      cmd: ["kubectl apply -f https://k8s.io/examples/security/example-baseline-pod.yaml", "> Warning: would violate PodSecurity \"restricted:latest\": allowPrivilegeEscalation != false, unrestricted capabilities, runAsNonRoot != true, seccompProfile", "> pod/nginx created"],
      flows: [["dev", "api", "req", "tạo nginx"], ["api", "good", "req", "cho tạo"], ["api", "dev", "res", "⚠ restricted"]],
    },
    {
      title: "Pod vi phạm baseline: bị từ chối",
      text: "Minh hoạ thêm: Pod xin privileged: true vi phạm baseline. Chế độ enforce chặn ngay, Pod không bao giờ được tạo.",
      focus: ["dev", "api", "bad"], dim: ["cfg", "good"],
      cmd: ["> Error from server (Forbidden): pods \"…\" is forbidden: violates PodSecurity \"baseline:latest\": privileged"],
      flows: [["dev", "api", "req", "Pod đặc quyền"], ["api", "bad", "fail", "từ chối"], ["api", "dev", "fail", "Forbidden"]],
    },
    {
      title: "Dọn dẹp",
      text: "Xoá cả hai cụm kind.",
      focus: ["dev"], dim: ["cfg", "api", "good", "bad"],
      cmd: ["kind delete cluster --name psa-with-cluster-pss", "kind delete cluster --name psa-wo-cluster-pss"],
      note: "Muốn áp cho cụm đang chạy mà không dựng lại? Gắn nhãn cho từng namespace, xem bài tiếp theo.",
    },
  ],
  quiz: [
    { q: "Ba mức Pod Security Standards từ lỏng tới chặt là gì?", step: 1,
      a: ["privileged → baseline → restricted", "restricted → baseline → privileged", "low → medium → high", "audit → warn → enforce"],
      explain: "audit, warn, enforce là ba chế độ chứ không phải mức." },
    { q: "Chế độ nào thực sự từ chối Pod vi phạm?", step: 1,
      a: ["enforce", "warn", "audit", "dry-run"],
      explain: "warn chỉ cảnh báo người dùng, audit chỉ ghi nhật ký." },
    { q: "Vì sao miễn trừ namespace kube-system?", step: 3,
      a: ["Pod hệ thống cần quyền cao (host network, hostPath…)", "Vì nó trống", "Để chạy nhanh hơn", "Vì kube-system không có Pod"],
      explain: "Áp baseline lên kube-system sẽ làm hỏng thành phần hệ thống." },
  ],
});
