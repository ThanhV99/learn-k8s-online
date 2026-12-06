/* Chạy kubelet một mình (k8s-kubelet-doc-lap): sơ đồ, các bước và câu kiểm tra viết tay của bài.
   Tên, tóm tắt, nhóm bài nằm trong catalog.js. File này chỉ được tải khi mở bài.
   Dựa theo https://kubernetes.io/docs/tutorials/ (viết lại bằng tiếng Việt, kèm sơ đồ). */
htbLesson("k8s-kubelet-doc-lap", {
  nodes: {
    sysd:     { x: 110, y: 110, icon: "⚙️", label: "systemd", sub: "kubelet.service" },
    kubelet:  { x: 400, y: 110, icon: "🤖", label: "kubelet", sub: "standalone" },
    crio:     { x: 690, y: 110, icon: "🐳", label: "CRI-O", sub: "crio.sock" },
    manifest: { x: 110, y: 390, icon: "📄", label: "static-web", sub: "/etc/kubernetes/…" },
    you:      { x: 400, y: 390, icon: "👤", label: "Bạn", sub: "curl" },
    pod:      { x: 690, y: 390, icon: "📦", label: "Pod static-web", sub: "nginx · 10.85.0.4" },
  },
  stats: [["kubelet", "kubelet"], ["runtime", "Runtime"], ["pods", "Pod"]],
  steps: [
    {
      title: "kubelet không cần control plane",
      text: "Bình thường kubelet nhận việc từ API server. Chạy không có --kubeconfig, kubelet làm việc một mình: đọc file manifest trong thư mục staticPodPath và chạy các Pod đó (Pod tĩnh). Hợp để học hoặc chạy vài Pod trên một máy.",
      focus: ["kubelet", "manifest", "pod"], dim: ["sysd", "crio", "you"],
      stats: { kubelet: "—", runtime: "—", pods: "—" },
      note: "Cấu hình trong bài tắt xác thực để đơn giản: không an toàn, chỉ dùng để học.",
    },
    {
      title: "Chuẩn bị máy",
      text: "kubelet mặc định không chạy khi có swap nên tắt swap (hoặc đặt failSwapOn: false). Bật chuyển tiếp gói IPv4 để mạng Pod hoạt động.",
      focus: ["sysd"], dim: ["kubelet", "crio", "manifest", "you", "pod"],
      cmd: ["sudo swapoff -a", "cat <<EOF | sudo tee /etc/sysctl.d/k8s.conf", "net.ipv4.ip_forward = 1", "EOF", "sudo sysctl --system"],
    },
    {
      title: "Cài container runtime CRI-O",
      text: "CRI-O chạy container theo chuẩn CRI mà kubelet hiểu. Bộ cài kèm plugin mạng bridge: Pod nhận IP trong dải 10.85.0.0/16 qua cầu cni0.",
      focus: ["crio"], dim: ["sysd", "kubelet", "manifest", "you", "pod"],
      cmd: ["sudo bash crio-install", "sudo systemctl daemon-reload", "sudo systemctl enable --now crio.service"],
      stats: { runtime: "CRI-O" },
    },
    {
      title: "Cấu hình kubelet",
      text: "Tải binary kubelet và viết /etc/kubernetes/kubelet.yaml: thư mục Pod tĩnh, socket của CRI-O, cổng chỉ đọc 10255 để xem trạng thái.",
      focus: ["kubelet"], dim: ["sysd", "crio", "manifest", "you", "pod"],
      cmd: ["# kind: KubeletConfiguration", "# staticPodPath: /etc/kubernetes/manifests", "# containerRuntimeEndpoint: unix:///var/run/crio/crio.sock", "# readOnlyPort: 10255", "# authentication: { webhook: { enabled: false } }", "# authorization: { mode: AlwaysAllow }"],
    },
    {
      title: "Để systemd giữ kubelet chạy",
      text: "Unit kubelet.service chạy /usr/bin/kubelet --config=… và Restart=always: kubelet chết thì systemd bật lại.",
      focus: ["sysd", "kubelet"], dim: ["crio", "manifest", "you", "pod"],
      cmd: ["sudo systemctl daemon-reload", "sudo systemctl enable --now kubelet.service", "curl http://localhost:10255/healthz?verbose", "> [+]ping ok", "> [+]syncloop ok", "> healthz check passed"],
      flows: [["sysd", "kubelet", "req", "start"], ["kubelet", "crio", "hs", "nối CRI"]],
      stats: { kubelet: "Running", pods: "0" },
    },
    {
      title: "Thả file manifest vào thư mục",
      text: "Copy static-web.yaml (nginx, cổng 80) vào /etc/kubernetes/manifests. kubelet phát hiện file mới, nhờ CRI-O kéo image và chạy Pod.",
      focus: ["manifest", "kubelet", "crio", "pod"], dim: ["sysd", "you"],
      cmd: ["sudo cp static-web.yaml /etc/kubernetes/manifests/"],
      flows: [["manifest", "kubelet", "req", "file mới"], ["kubelet", "crio", "req", "chạy nginx"], ["crio", "pod", "req", "start"]],
      stats: { pods: "1" },
    },
    {
      title: "Tìm IP Pod và gọi thử",
      text: "Hỏi cổng chỉ đọc 10255 để lấy IP Pod, rồi curl thẳng vào đó.",
      focus: ["you", "kubelet", "pod"], dim: ["sysd", "manifest"],
      cmd: ["curl http://localhost:10255/pods | jq '.items[].status.podIP'", "> \"10.85.0.4\"", "curl http://10.85.0.4", "> <title>Welcome to nginx!</title>"],
      flows: [["you", "kubelet", "req", ":10255/pods"], ["kubelet", "you", "res", "10.85.0.4"], ["you", "pod", "req", "GET /"], ["pod", "you", "res", "nginx"]],
    },
    {
      title: "Giới hạn và dọn dẹp",
      text: "Pod tĩnh không dùng được ConfigMap hay Secret, và kubelet một mình không nhận việc từ control plane. Dọn: tắt kubelet và CRI-O, xoá binary, thư mục cấu hình, log và CNI.",
      focus: ["sysd"], down: ["kubelet", "crio", "pod"], dim: ["manifest", "you"],
      cmd: ["sudo systemctl disable --now kubelet.service", "sudo rm -rf /etc/kubernetes /var/lib/kubelet /var/log/containers /var/log/pods /usr/bin/kubelet", "sudo systemctl disable --now crio.service", "sudo rm -rf /opt/cni /etc/cni /var/lib/cni"],
      flows: [["sysd", "kubelet", "fail", "stop"]],
      stats: { kubelet: "—", runtime: "—", pods: "—" },
    },
  ],
  quiz: [
    { q: "kubelet chạy một mình lấy danh sách Pod từ đâu?", step: 1,
      a: ["File manifest trong thư mục staticPodPath", "API server", "etcd", "kubectl apply"],
      explain: "Không có --kubeconfig nên không nói chuyện với control plane." },
    { q: "Ai đảm bảo kubelet được bật lại nếu nó chết?", step: 5,
      a: ["systemd với Restart=always", "CRI-O", "kubectl", "Pod static-web"],
      explain: "kubelet là một dịch vụ hệ thống do systemd quản lý." },
    { q: "Pod tĩnh bị giới hạn gì?", step: 8,
      a: ["Không dùng được ConfigMap hay Secret", "Không chạy được nginx", "Không có IP", "Chỉ chạy được 1 phút"],
      explain: "Vì không có API server để lấy các đối tượng đó." },
  ],
});
