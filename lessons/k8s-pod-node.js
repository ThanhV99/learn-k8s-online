/* Bên trong Pod và Node (k8s-pod-node): sơ đồ, các bước và câu kiểm tra viết tay của bài.
   Tên, tóm tắt, nhóm bài nằm trong catalog.js. File này chỉ được tải khi mở bài.
   Dựa theo https://kubernetes.io/docs/tutorials/ (viết lại bằng tiếng Việt, kèm sơ đồ). */
htbLesson("k8s-pod-node", {
  nodes: {
    dev:     { x: 110, y: 110, icon: "💻", label: "kubectl", sub: "máy bạn" },
    cp:      { x: 110, y: 350, icon: "🧠", label: "Control plane", sub: "Kubernetes API" },
    kubelet: { x: 400, y: 110, icon: "🤖", label: "kubelet", sub: "quản lý node" },
    runtime: { x: 400, y: 350, icon: "🐳", label: "Runtime", sub: "containerd" },
    app:     { x: 690, y: 110, icon: "🟦", label: "Container app", sub: "Node.js · :8080" },
    vol:     { x: 690, y: 250, icon: "💾", label: "Volume", sub: "ổ đĩa chung" },
    side:    { x: 690, y: 390, icon: "🟨", label: "Container phụ", sub: "nạp dữ liệu" },
  },
  stats: [["pod", "Pod"], ["ip", "IP của Pod"], ["ct", "Container"]],
  steps: [
    {
      title: "Pod: nhóm container sống chung",
      text: "Pod gói một hoặc vài container cùng tài nguyên chung: một IP và dải cổng chung, ổ đĩa chung (volume), và thông tin chạy như phiên bản image, cổng. Các container trong Pod luôn nằm cùng node.",
      focus: ["app", "vol", "side"], dim: ["dev", "cp", "kubelet", "runtime"],
      stats: { pod: "1", ip: "10.244.0.5", ct: "2" },
    },
    {
      title: "Container trong Pod dùng chung đồ",
      text: "Ví dụ: container phụ tải dữ liệu về, ghi vào volume; container app đọc từ volume để phục vụ. Hai container còn gọi nhau qua localhost vì chung IP.",
      focus: ["app", "vol", "side"], dim: ["dev", "cp", "kubelet", "runtime"],
      flows: [["side", "vol", "req", "ghi dữ liệu"], ["vol", "app", "res", "đọc dữ liệu"]],
      note: "Chỉ gộp container vào chung một Pod khi chúng gắn chặt và cần chia sẻ tài nguyên. Còn lại, mỗi app một Pod.",
    },
    {
      title: "Ai dựng Pod trên node",
      text: "Trên mỗi node, kubelet nhận mô tả Pod từ control plane rồi nhờ container runtime kéo image, giải nén và chạy từng container.",
      focus: ["cp", "kubelet", "runtime", "app", "side"], dim: ["dev", "vol"],
      flows: [["cp", "kubelet", "req", "mô tả Pod"], ["kubelet", "runtime", "req", "chạy"], [["runtime", "app", "hs", "start"], ["runtime", "side", "hs", "start"]]],
    },
    {
      title: "kubectl get: liệt kê",
      text: "Bốn lệnh hay dùng nhất để soi app: get (liệt kê), describe (chi tiết), logs (nhật ký), exec (chạy lệnh trong container). Bắt đầu với get.",
      focus: ["dev", "cp"], dim: ["kubelet", "runtime", "app", "vol", "side"],
      cmd: ["kubectl get pods", "> NAME                                  READY   STATUS    RESTARTS", "> kubernetes-bootcamp-5485cc6795-…   1/1     Running   0"],
      flows: [["dev", "cp", "req", "get pods"], ["cp", "dev", "res", "1 Running"]],
      stats: { ct: "1 (app mẫu)" },
    },
    {
      title: "kubectl describe: xem chi tiết",
      text: "describe in ra IP, image, cổng và các sự kiện trong đời Pod (được lập lịch, kéo image, khởi động…). Đây là chỗ đầu tiên để tìm lý do khi Pod lỗi.",
      focus: ["dev", "cp"], dim: ["kubelet", "runtime", "app", "vol", "side"],
      cmd: ["kubectl describe pods", "> IP:     10.244.0.5", "> Image:  gcr.io/google-samples/kubernetes-bootcamp:v1", "> Port:   8080/TCP", "> Events: Scheduled · Pulled · Created · Started"],
      flows: [["dev", "cp", "req", "describe pods"], ["cp", "dev", "res", "IP · image · events"]],
    },
    {
      title: "kubectl logs: đọc nhật ký",
      text: "Những gì app in ra stdout được kubelet giữ lại. logs đi qua control plane tới kubelet để lấy về.",
      focus: ["dev", "cp", "kubelet", "app"], dim: ["runtime", "vol", "side"],
      cmd: ["kubectl logs \"$POD_NAME\"", "> Kubernetes Bootcamp App Started At: …  | Running On: kubernetes-bootcamp-… "],
      flows: [["dev", "cp", "req", "logs"], ["cp", "kubelet", "req", "logs"], ["kubelet", "app", "req", "stdout"], ["app", "kubelet", "res", "nhật ký"], ["kubelet", "cp", "res", "nhật ký"], ["cp", "dev", "res", "nhật ký"]],
    },
    {
      title: "kubectl exec: chui vào container",
      text: "exec chạy lệnh ngay trong container: xem biến môi trường, mở shell, đọc mã nguồn server.js, gọi thử app qua localhost:8080 từ bên trong.",
      focus: ["dev", "cp", "kubelet", "app"], dim: ["runtime", "vol", "side"],
      cmd: ["kubectl exec \"$POD_NAME\" -- env", "kubectl exec -ti $POD_NAME -- bash", "# giờ đang ở trong container:", "cat server.js", "curl http://localhost:8080", "> Hello Kubernetes bootcamp! | Running on: … | v=1", "exit"],
      flows: [["dev", "cp", "req", "exec bash"], ["cp", "kubelet", "req", "exec"], ["kubelet", "app", "hs", "mở shell"]],
      note: "Pod gắn với node tới khi bị xoá. Nếu node hỏng, Kubernetes dựng Pod giống hệt trên node khác (IP mới).",
    },
  ],
  quiz: [
    { q: "Các container trong cùng một Pod chia sẻ gì?", step: 1,
      a: ["Một IP, dải cổng và có thể cả volume", "Không chia sẻ gì cả", "Chỉ chia sẻ tên", "Cùng image"],
      explain: "Vì chung IP nên chúng gọi nhau qua localhost." },
    { q: "Khi Pod lỗi, lệnh nào nên xem đầu tiên để biết sự kiện (kéo image, khởi động…)?", step: 5,
      a: ["kubectl describe pods", "kubectl get nodes", "kubectl version", "minikube status"],
      explain: "describe in IP, image, cổng và danh sách Events của Pod." },
    { q: "Khi nào nên đặt hai container chung một Pod?", step: 2,
      a: ["Khi chúng gắn chặt và cần chia sẻ tài nguyên", "Luôn luôn, cho tiết kiệm", "Khi chúng thuộc hai team khác nhau", "Khi muốn scale riêng từng cái"],
      explain: "Còn lại mỗi app một Pod để scale và cập nhật độc lập." },
  ],
});
