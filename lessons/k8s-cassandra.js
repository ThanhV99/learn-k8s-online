/* Cassandra trên StatefulSet (k8s-cassandra): sơ đồ, các bước và câu kiểm tra viết tay của bài.
   Tên, tóm tắt, nhóm bài nằm trong catalog.js. File này chỉ được tải khi mở bài.
   Dựa theo https://kubernetes.io/docs/tutorials/ (viết lại bằng tiếng Việt, kèm sơ đồ). */
htbLesson("k8s-cassandra", {
  nodes: {
    dev: { x: 110, y: 110, icon: "💻", label: "kubectl", sub: "máy bạn" },
    svc: { x: 110, y: 390, icon: "📖", label: "Svc cassandra", sub: "headless · 9042" },
    c0:  { x: 400, y: 110, icon: "💍", label: "cassandra-0", sub: "seed" },
    c1:  { x: 690, y: 110, icon: "💍", label: "cassandra-1", sub: "Rack1-K8Demo" },
    c2:  { x: 690, y: 390, icon: "💍", label: "cassandra-2", sub: "Rack1-K8Demo" },
    c3:  { x: 400, y: 390, icon: "💍", label: "cassandra-3", sub: "thêm khi scale" },
  },
  stats: [["desired", "DESIRED"], ["ready", "Sẵn sàng"], ["ring", "nodetool"]],
  steps: [
    {
      title: "Vòng Cassandra",
      text: "Cassandra là database phân tán: các node xếp thành vòng, dữ liệu chia và nhân bản quanh vòng. Node mới cần biết ít nhất một node “seed” để gia nhập. StatefulSet cho mỗi Pod tên cố định, nên seed có địa chỉ ổn định.",
      focus: ["c0", "c1", "c2"], dim: ["dev", "svc", "c3"],
      stats: { desired: "—", ready: "—", ring: "—" },
    },
    {
      title: "Headless Service",
      text: "Service cassandra (clusterIP: None, cổng 9042) cho mỗi Pod tên DNS riêng, vd cassandra-0.cassandra.default.svc.cluster.local. Trên minikube nên cho máy ảo nhiều RAM vì Cassandra khá nặng.",
      focus: ["dev", "svc"], dim: ["c0", "c1", "c2", "c3"],
      cmd: ["minikube start --memory 5120 --cpus=4", "kubectl apply -f https://k8s.io/examples/application/cassandra/cassandra-service.yaml"],
    },
    {
      title: "Tạo StatefulSet 3 bản",
      text: "StatefulSet cassandra: 3 bản, image cassandra:v13, mỗi Pod 500m CPU, 1Gi RAM, ổ 1Gi riêng tại /cassandra_data. Biến CASSANDRA_SEEDS trỏ tới tên DNS của cassandra-0. Pod khởi động lần lượt.",
      focus: ["dev", "c0"], dim: ["c3", "svc"],
      cmd: ["kubectl apply -f https://k8s.io/examples/application/cassandra/cassandra-statefulset.yaml", "kubectl get statefulset cassandra", "> cassandra   3   0   13s"],
      flows: [["dev", "c0", "req", "apply"]],
      stats: { desired: "3", ready: "0/3" },
    },
    {
      title: "Gia nhập vòng qua seed",
      text: "cassandra-1 rồi cassandra-2 lần lượt hỏi seed cassandra-0 để biết vòng gồm những ai, rồi nhận phần dữ liệu của mình. readinessProbe chỉ báo Ready khi node đã vào vòng; việc này có thể mất vài phút.",
      focus: ["c0", "c1", "c2"], dim: ["dev", "svc", "c3"],
      flows: [["c1", "c0", "hs", "seed?"], ["c0", "c1", "res", "danh sách vòng"], ["c2", "c0", "hs", "seed?"], ["c0", "c2", "res", "danh sách vòng"]],
      stats: { ready: "3/3" },
    },
    {
      title: "Kiểm tra vòng",
      text: "nodetool status trong cassandra-0 cho thấy 3 node trạng thái UN (Up, Normal) cùng datacenter DC1-K8Demo.",
      focus: ["dev", "c0"], dim: ["svc", "c3"],
      cmd: ["kubectl exec -it cassandra-0 -- nodetool status", "> Datacenter: DC1-K8Demo", "> UN  10.244.0.5  …  Rack1-K8Demo", "> UN  10.244.0.6  …  Rack1-K8Demo", "> UN  10.244.0.7  …  Rack1-K8Demo"],
      flows: [["dev", "c0", "req", "nodetool status"], ["c0", "dev", "res", "UN ×3"]],
      stats: { ring: "UN ×3" },
    },
    {
      title: "Scale lên 4",
      text: "Sửa replicas từ 3 thành 4. cassandra-3 ra đời, hỏi seed và gia nhập vòng; dữ liệu được chia lại cho 4 node.",
      focus: ["dev", "c0", "c3"], dim: ["svc"],
      cmd: ["kubectl edit statefulset cassandra", "# replicas: 3 → 4", "kubectl get statefulset cassandra", "> cassandra   4   4   …"],
      flows: [["c3", "c0", "hs", "seed?"], ["c0", "c3", "res", "danh sách vòng"]],
      stats: { desired: "4", ready: "4/4", ring: "UN ×4" },
    },
    {
      title: "Dừng an toàn và dọn dẹp",
      text: "Khi Pod dừng, preStop chạy nodetool drain để ghi hết dữ liệu xuống đĩa; terminationGracePeriodSeconds là 500 giây cho việc này. Xoá StatefulSet không xoá ổ: chờ hết thời gian đó rồi xoá PVC.",
      focus: ["dev"], down: ["c0", "c1", "c2", "c3"], dim: ["svc"],
      cmd: ["grace=$(kubectl get pod cassandra-0 -o=jsonpath='{.spec.terminationGracePeriodSeconds}') \\", "  && kubectl delete statefulset -l app=cassandra \\", "  && sleep $grace \\", "  && kubectl delete persistentvolumeclaim -l app=cassandra", "kubectl delete service -l app=cassandra"],
      stats: { desired: "0", ready: "—", ring: "—" },
    },
  ],
  quiz: [
    { q: "Node Cassandra mới gia nhập vòng nhờ đâu?", step: 4,
      a: ["Hỏi node seed (cassandra-0) qua tên DNS ổn định", "Quét toàn bộ mạng", "Đọc danh sách từ kubectl", "Nhận cấu hình từ Service LoadBalancer"],
      explain: "CASSANDRA_SEEDS trỏ tới cassandra-0.cassandra.default.svc.cluster.local." },
    { q: "Vì sao StatefulSet hợp với Cassandra hơn Deployment?", step: 1,
      a: ["Mỗi Pod có tên cố định và ổ riêng đi theo nó", "Vì Deployment không chạy được Java", "Vì StatefulSet nhanh hơn", "Vì Cassandra cần LoadBalancer"],
      explain: "Seed cần địa chỉ ổn định và mỗi node giữ phần dữ liệu riêng." },
    { q: "Xoá StatefulSet cassandra thì PVC thế nào?", step: 7,
      a: ["Vẫn còn, phải xoá riêng", "Bị xoá theo ngay", "Chuyển cho StatefulSet khác", "Bị format lại"],
      explain: "Kubernetes giữ ổ để tránh mất dữ liệu ngoài ý muốn." },
  ],
});
