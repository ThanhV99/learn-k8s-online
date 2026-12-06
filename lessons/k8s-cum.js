/* Cụm Kubernetes gồm những gì (k8s-cum): sơ đồ, các bước và câu kiểm tra viết tay của bài.
   Tên, tóm tắt, nhóm bài nằm trong catalog.js. File này chỉ được tải khi mở bài.
   Dựa theo https://kubernetes.io/docs/tutorials/ (viết lại bằng tiếng Việt, kèm sơ đồ). */
htbLesson("k8s-cum", {
  nodes: {
    dev:   { x: 110, y: 240, icon: "💻", label: "Bạn", sub: "minikube, CLI" },
    cp:    { x: 400, y: 240, icon: "🧠", label: "Control plane", sub: "API · lập lịch" },
    node1: { x: 690, y: 130, icon: "🖥️", label: "Node 1", sub: "kubelet + runtime" },
    node2: { x: 690, y: 360, icon: "🖥️", label: "Node 2", sub: "kubelet + runtime" },
  },
  stats: [["node", "Node"], ["cp", "Control plane"], ["tt", "Trạng thái"]],
  steps: [
    {
      title: "Nhiều máy làm việc như một",
      text: "Kubernetes gom nhiều máy thành một cụm (cluster). Bạn chỉ nói “chạy app này”, không cần chọn máy nào. Kubernetes tự xếp container lên các máy và giữ cho chúng chạy.",
      focus: ["cp", "node1", "node2"], dim: ["dev"],
      stats: { node: "2", cp: "1", tt: "—" },
    },
    {
      title: "Control plane: bộ não của cụm",
      text: "Control plane điều phối mọi thứ: lập lịch app lên node, giữ cụm đúng trạng thái mong muốn, mở rộng và cập nhật phiên bản. Mọi yêu cầu đi vào qua Kubernetes API của nó.",
      focus: ["cp"], dim: ["dev"],
    },
    {
      title: "Node và kubelet",
      text: "Node là một máy (ảo hoặc thật) chạy ứng dụng. Mỗi node có kubelet, một tác tử thường xuyên báo cáo với control plane và nhận việc từ nó.",
      focus: ["cp", "node1", "node2"], dim: ["dev"],
      flows: [[["node1", "cp", "hs", "kubelet: Ready"], ["node2", "cp", "hs", "kubelet: Ready"]]],
      stats: { tt: "Ready" },
    },
    {
      title: "Container runtime làm phần chạy",
      text: "Khi control plane giao việc, kubelet nhờ container runtime trên node (vd containerd, CRI-O) kéo image và chạy container.",
      focus: ["cp", "node1"], dim: ["dev", "node2"],
      flows: [["cp", "node1", "req", "chạy container"], ["node1", "cp", "res", "đang chạy"]],
      note: "Trong cụm thật, control plane thường nằm trên máy riêng, tách khỏi các node chạy app.",
    },
    {
      title: "Dựng cụm trên máy bằng minikube",
      text: "minikube tạo một máy ảo trên máy bạn và dựng cụm chỉ có 1 node, đủ để học. Cả control plane và node nằm chung trong máy ảo đó.",
      focus: ["dev", "cp", "node1"], dim: ["node2"],
      cmd: ["minikube start", "> Done! kubectl is now configured to use \"minikube\" cluster"],
      flows: [["dev", "cp", "req", "minikube start"], ["node1", "cp", "hs", "Ready"], ["cp", "dev", "res", "Done!"]],
      stats: { node: "1", tt: "Đang chạy" },
    },
    {
      title: "Kiểm tra cụm",
      text: "minikube status cho biết máy ảo, kubelet và API server đều đang chạy.",
      focus: ["dev", "cp"], dim: ["node2"],
      cmd: ["minikube status", "> host: Running", "> kubelet: Running", "> apiserver: Running"],
      flows: [["dev", "cp", "req", "status"], ["cp", "dev", "res", "Running"]],
    },
    {
      title: "Nói chuyện với cụm bằng kubectl",
      text: "Từ đây bạn dùng kubectl, công cụ dòng lệnh gọi Kubernetes API. Cú pháp chung là kubectl <hành động> <tài nguyên>, vd get nodes.",
      focus: ["dev", "cp", "node1"], dim: ["node2"],
      cmd: ["kubectl get nodes", "> NAME       STATUS   ROLES           AGE", "> minikube   Ready    control-plane   1m"],
      flows: [["dev", "cp", "req", "get nodes"], ["cp", "dev", "res", "minikube Ready"]],
      note: "Các lệnh trong loạt bài này dùng cú pháp shell kiểu Linux (export, $(…)). Trên Windows hãy chạy trong WSL hoặc Git Bash.",
    },
  ],
  quiz: [
    { q: "Thành phần nào điều phối cả cụm: lập lịch, giữ trạng thái mong muốn, cập nhật?", step: 2,
      a: ["Control plane", "kubelet", "Container runtime", "kubectl"],
      explain: "Control plane là bộ não; mọi yêu cầu vào qua Kubernetes API của nó." },
    { q: "kubelet là gì?", step: 3,
      a: ["Tác tử trên mỗi node, nói chuyện với control plane và quản lý Pod trên node đó", "Công cụ dòng lệnh trên máy bạn", "Database lưu trạng thái cụm", "Bộ cân bằng tải ngoài"],
      explain: "Mỗi node có một kubelet nhận việc và báo cáo trạng thái." },
    { q: "minikube tạo ra cụm như thế nào?", step: 5,
      a: ["Một máy ảo chứa cụm 1 node, vừa là control plane vừa chạy app", "Ba node trên cloud", "Chỉ cài kubectl, không có cụm", "Một cụm production nhiều vùng"],
      explain: "Đủ để học, không dùng cho production." },
  ],
});
