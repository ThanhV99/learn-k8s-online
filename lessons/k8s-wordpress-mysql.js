/* WordPress + MySQL với ổ đĩa bền (k8s-wordpress-mysql): sơ đồ, các bước và câu kiểm tra viết tay của bài.
   Tên, tóm tắt, nhóm bài nằm trong catalog.js. File này chỉ được tải khi mở bài.
   Dựa theo https://kubernetes.io/docs/tutorials/ (viết lại bằng tiếng Việt, kèm sơ đồ). */
htbLesson("k8s-wordpress-mysql", {
  nodes: {
    user:   { x: 110, y: 110, icon: "🌐", label: "Trình duyệt", sub: "minikube service" },
    wp:     { x: 400, y: 110, icon: "📝", label: "WordPress", sub: "apache · :80" },
    wpv:    { x: 690, y: 110, icon: "💽", label: "wp-pv-claim", sub: "20Gi · /var/www" },
    secret: { x: 110, y: 390, icon: "🔑", label: "mysql-pass", sub: "Secret" },
    mysql:  { x: 400, y: 390, icon: "🐬", label: "MySQL", sub: "mysql:8.0 · :3306" },
    dbv:    { x: 690, y: 390, icon: "💽", label: "mysql-pv-claim", sub: "20Gi · lib/mysql" },
  },
  stats: [["pvc", "PVC"], ["secret", "Secret"], ["data", "Dữ liệu"]],
  steps: [
    {
      title: "PV và PVC",
      text: "PersistentVolume (PV) là một phần ổ lưu trữ của cụm. PersistentVolumeClaim (PVC) là đơn xin ổ: “tôi cần 20Gi, đọc-ghi từ một node”. Cụm tìm hoặc tự tạo PV khớp rồi gắn với PVC. Pod chỉ cần nói dùng PVC nào.",
      focus: ["wpv", "dbv", "wp", "mysql"], dim: ["user", "secret"],
      stats: { pvc: "—", secret: "—", data: "—" },
    },
    {
      title: "Mật khẩu trong Secret",
      text: "kustomization.yaml dùng secretGenerator sinh Secret mysql-pass từ mật khẩu của bạn, và gom hai file mysql-deployment.yaml, wordpress-deployment.yaml lại.",
      focus: ["secret"], dim: ["user", "wp", "wpv", "mysql", "dbv"],
      cmd: ["# kustomization.yaml", "# secretGenerator:", "# - name: mysql-pass", "#   literals:", "#   - password=YOUR_PASSWORD", "# resources:", "#   - mysql-deployment.yaml", "#   - wordpress-deployment.yaml"],
    },
    {
      title: "Áp dụng một lần",
      text: "kubectl apply -k tạo cả Secret, 2 PVC, 2 Service và 2 Deployment. Cả MySQL và WordPress đọc mật khẩu từ cùng Secret qua biến môi trường.",
      focus: ["secret", "wp", "mysql"], dim: ["user"],
      cmd: ["kubectl apply -k ./", "kubectl get secrets", "> mysql-pass-c57bb4t7mf   Opaque   1"],
      flows: [[["secret", "mysql", "req", "mật khẩu"], ["secret", "wp", "req", "mật khẩu"]]],
      stats: { secret: "mysql-pass" },
    },
    {
      title: "Gắn ổ bền",
      text: "Hai PVC đều Bound 20Gi. MySQL ghi vào /var/lib/mysql, WordPress ghi file tải lên vào /var/www/html, đều nằm trên PV chứ không trong container.",
      focus: ["wp", "wpv", "mysql", "dbv"], dim: ["user", "secret"],
      cmd: ["kubectl get pvc", "> mysql-pv-claim   Bound   20Gi   RWO   standard", "> wp-pv-claim      Bound   20Gi   RWO   standard"],
      flows: [[["mysql", "dbv", "req", "gắn"], ["wp", "wpv", "req", "gắn"]]],
      stats: { pvc: "2 Bound" },
    },
    {
      title: "WordPress tìm MySQL qua tên",
      text: "Service wordpress-mysql là headless. WordPress đặt WORDPRESS_DB_HOST=wordpress-mysql và nối tới cổng 3306 bằng tên đó.",
      focus: ["wp", "mysql"], dim: ["user", "secret", "wpv", "dbv"],
      flows: [["wp", "mysql", "req", "wordpress-mysql:3306"], ["mysql", "wp", "res", "kết nối OK"]],
    },
    {
      title: "Mở trang",
      text: "Service wordpress kiểu LoadBalancer; trên minikube lấy URL bằng minikube service. Mở ra là trang cài đặt WordPress.",
      focus: ["user", "wp", "mysql", "dbv"], dim: ["secret"],
      cmd: ["minikube service wordpress --url", "> http://1.2.3.4:32406"],
      flows: [["user", "wp", "req", "GET /"], ["wp", "mysql", "req", "SELECT"], ["mysql", "dbv", "req", "đọc"], ["mysql", "wp", "res", "dữ liệu"], ["wp", "user", "res", "trang"]],
      stats: { data: "bài viết" },
      note: "Đặt mật khẩu admin ngay khi cài: trang cài đặt ai vào trước cũng chiếm được.",
    },
    {
      title: "Pod MySQL chết, dữ liệu còn",
      text: "Pod MySQL bị xoá. Deployment tạo Pod mới và gắn lại đúng PVC mysql-pv-claim nên bài viết vẫn còn. Cả hai Deployment dùng strategy Recreate: dừng Pod cũ hẳn rồi mới chạy Pod mới, tránh hai Pod cùng ghi một ổ ReadWriteOnce.",
      focus: ["mysql", "dbv"], dim: ["user", "secret", "wpv"],
      flows: [["mysql", "dbv", "fail", "Pod cũ dừng"], ["mysql", "dbv", "req", "Pod mới gắn lại"]],
      note: "Trên minikube, ổ hostPath nằm trong /tmp của một node: tiện để học, không dùng cho production.",
    },
    {
      title: "Dọn dẹp",
      text: "kubectl delete -k xoá Secret, Deployment, Service và cả PVC. Xoá PVC là mất dữ liệu.",
      focus: ["user"], down: ["wp", "mysql", "wpv", "dbv", "secret"],
      cmd: ["kubectl delete -k ./"],
      stats: { pvc: "0", secret: "—", data: "đã xoá" },
    },
  ],
  quiz: [
    { q: "PVC là gì?", step: 1,
      a: ["Đơn xin ổ lưu trữ của Pod (dung lượng, kiểu truy cập)", "Ổ đĩa vật lý", "Một loại Secret", "Bản sao dự phòng của Pod"],
      explain: "Cụm tìm hoặc tạo PersistentVolume khớp rồi gắn cho PVC." },
    { q: "Pod MySQL chết rồi được tạo lại. Dữ liệu bài viết ra sao?", step: 7,
      a: ["Còn nguyên vì nằm trên PV qua PVC mysql-pv-claim", "Mất hết", "Chỉ còn bài mới nhất", "Phải khôi phục từ Secret"],
      explain: "Dữ liệu nằm ngoài container nên sống sót khi Pod chết." },
    { q: "Vì sao dùng strategy Recreate thay vì RollingUpdate ở đây?", step: 7,
      a: ["Tránh hai Pod cùng ghi một ổ ReadWriteOnce", "Để cập nhật nhanh hơn", "Vì WordPress không hỗ trợ HTTP", "Để tiết kiệm RAM"],
      explain: "Recreate dừng Pod cũ hẳn rồi mới chạy Pod mới." },
  ],
});
