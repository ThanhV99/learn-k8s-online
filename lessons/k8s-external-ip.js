/* Mở IP công khai bằng LoadBalancer (k8s-external-ip): sơ đồ, các bước và câu kiểm tra viết tay của bài.
   Tên, tóm tắt, nhóm bài nằm trong catalog.js. File này chỉ được tải khi mở bài.
   Dựa theo https://kubernetes.io/docs/tutorials/ (viết lại bằng tiếng Việt, kèm sơ đồ). */
htbLesson("k8s-external-ip", {
  nodes: {
    dev:  { x: 110, y: 110, icon: "💻", label: "kubectl", sub: "máy bạn" },
    rs:   { x: 400, y: 110, icon: "🧠", label: "hello-world", sub: "Deployment ×5" },
    user: { x: 110, y: 390, icon: "🌍", label: "Internet", sub: "người dùng" },
    lb:   { x: 400, y: 390, icon: "⚖️", label: "my-service", sub: "LoadBalancer" },
    p1:   { x: 690, y: 110, icon: "📦", label: "Pod 1", sub: "10.0.0.6" },
    p2:   { x: 690, y: 250, icon: "📦", label: "Pod 2", sub: "10.0.1.6" },
    p3:   { x: 690, y: 390, icon: "📦", label: "Pod 3 … 5", sub: "10.0.1.7 …" },
  },
  stats: [["pods", "Pod"], ["ip", "External IP"], ["np", "NodePort"]],
  steps: [
    {
      title: "Chạy 5 bản app",
      text: "File mẫu tạo Deployment hello-world: 5 bản, image hello-app:2.0, cổng 8080. Sơ đồ vẽ gộp Pod 3 tới 5 vào một hộp.",
      focus: ["dev", "rs", "p1", "p2", "p3"], dim: ["user", "lb"],
      cmd: ["kubectl apply -f https://k8s.io/examples/service/load-balancer-example.yaml"],
      flows: [["dev", "rs", "req", "apply"], [["rs", "p1", "req", "tạo"], ["rs", "p2", "req", "tạo"], ["rs", "p3", "req", "tạo ×3"]]],
      stats: { pods: "5/5", ip: "—", np: "—" },
    },
    {
      title: "Deployment → ReplicaSet → Pod",
      text: "Deployment tạo một ReplicaSet; ReplicaSet giữ đủ 5 Pod chạy. Xem từng lớp bằng get và describe.",
      focus: ["rs"], dim: ["user", "lb", "dev"],
      cmd: ["kubectl get deployments hello-world", "kubectl get replicasets", "kubectl describe replicasets"],
    },
    {
      title: "Xin một IP công khai",
      text: "expose với --type=LoadBalancer tạo Service my-service. Cloud dựng bộ cân bằng tải ngoài và cấp IP công khai; lúc đầu cột EXTERNAL-IP là <pending>, chờ một chút rồi xem lại.",
      focus: ["dev", "lb"], dim: ["p1", "p2", "p3", "user"],
      cmd: ["kubectl expose deployment hello-world --type=LoadBalancer --name=my-service", "kubectl get services my-service", "> my-service   LoadBalancer   10.3.245.137   104.198.205.71   8080:32377/TCP"],
      flows: [["dev", "lb", "req", "expose"], ["lb", "dev", "res", "104.198.205.71"]],
      stats: { ip: "104.198.205.71", np: "32377" },
    },
    {
      title: "Service biết các Pod",
      text: "describe service liệt kê Endpoints: IP và cổng của cả 5 Pod. Service chia request cho các địa chỉ này.",
      focus: ["lb", "p1", "p2", "p3"], dim: ["dev", "user", "rs"],
      cmd: ["kubectl describe services my-service", "> Endpoints: 10.0.0.6:8080,10.0.1.6:8080,10.0.1.7:8080 + 2 more..."],
      flows: [[["lb", "p1", "hs", "endpoint"], ["lb", "p2", "hs", "endpoint"], ["lb", "p3", "hs", "endpoint ×3"]]],
    },
    {
      title: "Gọi từ Internet",
      text: "Ai cũng gọi được IP công khai ở cổng 8080. Mỗi request rơi vào một Pod.",
      focus: ["user", "lb", "p2"], dim: ["dev", "rs"],
      cmd: ["curl http://104.198.205.71:8080", "> Hello, world!", "> Version: 2.0.0", "> Hostname: hello-world-…"],
      flows: [["user", "lb", "req", "GET :8080"], ["lb", "p2", "req", "GET"], ["p2", "lb", "res", "Hello, world!"], ["lb", "user", "res", "Hello, world!"]],
      note: "Trên minikube không có cloud để cấp IP: EXTERNAL-IP giữ <pending>. Dùng minikube service my-service thay thế.",
    },
    {
      title: "Dọn dẹp",
      text: "Xoá Service rồi xoá Deployment; ReplicaSet và Pod bị xoá theo.",
      focus: ["dev"], down: ["lb", "p1", "p2", "p3"], dim: ["user"],
      cmd: ["kubectl delete services my-service", "kubectl delete deployment hello-world"],
      flows: [["dev", "lb", "fail", "delete"], ["dev", "rs", "fail", "delete"]],
      stats: { pods: "0", ip: "—", np: "—" },
    },
  ],
  quiz: [
    { q: "Service kiểu LoadBalancer trên cloud cho bạn thêm gì so với NodePort?", step: 3,
      a: ["Bộ cân bằng tải ngoài với một IP công khai", "Mã hoá HTTPS tự động", "Database đi kèm", "Tự scale số Pod"],
      explain: "Cloud dựng LB và cấp EXTERNAL-IP trỏ vào các node." },
    { q: "describe service cho thấy Endpoints có 5 địa chỉ. Đó là gì?", step: 4,
      a: ["IP:cổng của 5 Pod đang chạy app", "5 node của cụm", "5 IP công khai", "5 bản sao của Service"],
      explain: "Service chia request cho các endpoint này." },
    { q: "Xoá Deployment hello-world thì ReplicaSet và Pod ra sao?", step: 6,
      a: ["Bị xoá theo", "Vẫn chạy độc lập", "Chuyển sang Deployment khác", "Chỉ Pod bị xoá, ReplicaSet còn"],
      explain: "Deployment sở hữu ReplicaSet, ReplicaSet sở hữu Pod." },
  ],
});
