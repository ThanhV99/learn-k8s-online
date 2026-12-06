/* Pod Security Standards theo namespace (k8s-pss-namespace): sơ đồ, các bước và câu kiểm tra viết tay của bài.
   Tên, tóm tắt, nhóm bài nằm trong catalog.js. File này chỉ được tải khi mở bài.
   Dựa theo https://kubernetes.io/docs/tutorials/ (viết lại bằng tiếng Việt, kèm sơ đồ). */
htbLesson("k8s-pss-namespace", {
  nodes: {
    dev: { x: 110, y: 250, icon: "💻", label: "kubectl", sub: "máy bạn" },
    api: { x: 400, y: 250, icon: "🧠", label: "API server", sub: "Pod Security" },
    nsx: { x: 690, y: 110, icon: "🏷️", label: "ns example", sub: "có nhãn" },
    nsd: { x: 690, y: 390, icon: "📁", label: "ns default", sub: "không nhãn" },
  },
  stats: [["ex", "example"], ["df", "default"]],
  steps: [
    {
      title: "Nhãn trên namespace quyết định",
      text: "Pod Security Admission (ổn định từ 1.25) đọc nhãn pod-security.kubernetes.io/<chế độ>=<mức> trên namespace. Namespace không có nhãn thì không bị giới hạn gì thêm.",
      focus: ["api", "nsx", "nsd"], dim: ["dev"],
      stats: { ex: "—", df: "không giới hạn" },
    },
    {
      title: "Tạo cụm và namespace",
      text: "Dựng cụm kind rồi tạo namespace example.",
      focus: ["dev", "api", "nsx"], dim: ["nsd"],
      cmd: ["kind create cluster --name psa-ns-level", "kubectl cluster-info --context kind-psa-ns-level", "kubectl create ns example"],
      flows: [["dev", "api", "req", "create ns"], ["api", "nsx", "req", "tạo"]],
    },
    {
      title: "Bắt đầu bằng cảnh báo",
      text: "Gắn warn=baseline trước: chưa chặn ai, chỉ cảnh báo, để xem Pod hiện có có vi phạm gì không.",
      focus: ["dev", "api", "nsx"], dim: ["nsd"],
      cmd: ["kubectl label --overwrite ns example \\", "  pod-security.kubernetes.io/warn=baseline \\", "  pod-security.kubernetes.io/warn-version=latest"],
      flows: [["dev", "api", "req", "label warn"], ["api", "nsx", "req", "+ nhãn"]],
      stats: { ex: "warn baseline" },
    },
    {
      title: "Siết lại",
      text: "Chặn thật ở mức baseline, đồng thời cảnh báo và ghi audit theo mức restricted để biết còn bao xa mới đạt mức chặt nhất.",
      focus: ["dev", "api", "nsx"], dim: ["nsd"],
      cmd: ["kubectl label --overwrite ns example \\", "  pod-security.kubernetes.io/enforce=baseline \\", "  pod-security.kubernetes.io/enforce-version=latest \\", "  pod-security.kubernetes.io/warn=restricted \\", "  pod-security.kubernetes.io/warn-version=latest \\", "  pod-security.kubernetes.io/audit=restricted \\", "  pod-security.kubernetes.io/audit-version=latest"],
      flows: [["dev", "api", "req", "label enforce"], ["api", "nsx", "req", "+ nhãn"]],
      stats: { ex: "enforce baseline" },
      badges: { nsx: "baseline" },
    },
    {
      title: "Tạo Pod trong example",
      text: "Pod nginx đạt baseline nên được tạo, nhưng in cảnh báo vì chưa đạt restricted.",
      focus: ["dev", "api", "nsx"], dim: ["nsd"],
      cmd: ["kubectl apply -n example -f https://k8s.io/examples/security/example-baseline-pod.yaml", "> Warning: would violate PodSecurity \"restricted:latest\": …", "> pod/nginx created"],
      flows: [["dev", "api", "req", "tạo nginx"], ["api", "nsx", "req", "cho tạo"], ["api", "dev", "res", "⚠ restricted"]],
    },
    {
      title: "Cùng Pod đó trong default",
      text: "Namespace default không có nhãn: Pod được tạo, không một dòng cảnh báo. Chính sách chỉ nằm ở namespace được gắn nhãn.",
      focus: ["dev", "api", "nsd"], dim: ["nsx"],
      cmd: ["kubectl apply -n default -f https://k8s.io/examples/security/example-baseline-pod.yaml", "> pod/nginx created"],
      flows: [["dev", "api", "req", "tạo nginx"], ["api", "nsd", "req", "cho tạo"], ["api", "dev", "res", "OK"]],
    },
    {
      title: "Dọn dẹp",
      text: "Xoá cụm kind.",
      focus: ["dev"], dim: ["api", "nsx", "nsd"],
      cmd: ["kind delete cluster --name psa-ns-level"],
    },
  ],
  quiz: [
    { q: "Pod Security theo namespace được bật bằng gì?", step: 1,
      a: ["Nhãn pod-security.kubernetes.io/<chế độ>=<mức> trên namespace", "Annotation trên từng Pod", "Cờ của kubelet", "Một CRD riêng"],
      explain: "Pod Security Admission đọc nhãn của namespace." },
    { q: "Cùng Pod nginx tạo trong namespace default (không nhãn) thì sao?", step: 6,
      a: ["Được tạo, không cảnh báo", "Bị từ chối", "Được tạo kèm cảnh báo restricted", "Kẹt Pending"],
      explain: "Chính sách chỉ áp cho namespace được gắn nhãn." },
    { q: "Vì sao nên gắn warn trước enforce?", step: 3,
      a: ["Để thấy Pod nào sẽ vi phạm mà chưa chặn ai", "Vì enforce cần warn mới chạy", "Để tăng tốc API server", "Vì warn mạnh hơn enforce"],
      explain: "Thử nghiệm an toàn trước khi siết." },
  ],
});
