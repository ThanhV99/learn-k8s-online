/* Kết nối ứng dụng bằng Service (k8s-ket-noi-service): sơ đồ, các bước và câu kiểm tra viết tay của bài.
   Tên, tóm tắt, nhóm bài nằm trong catalog.js. File này chỉ được tải khi mở bài.
   Dựa theo https://kubernetes.io/docs/tutorials/ (viết lại bằng tiếng Việt, kèm sơ đồ). */
htbLesson("k8s-ket-noi-service", {
  nodes: {
    client: { x: 110, y: 250, icon: "🧪", label: "Pod curl", sub: "trong cụm" },
    dns:    { x: 400, y: 100, icon: "📖", label: "CoreDNS", sub: "10.0.0.10" },
    svc:    { x: 400, y: 250, icon: "🔀", label: "my-nginx", sub: "ClusterIP" },
    secret: { x: 400, y: 400, icon: "🔑", label: "nginxsecret", sub: "Secret TLS" },
    p1:     { x: 690, y: 110, icon: "📦", label: "nginx 1", sub: "10.244.3.4" },
    p2:     { x: 690, y: 390, icon: "📦", label: "nginx 2", sub: "10.244.2.5" },
  },
  stats: [["pods", "Pod"], ["vip", "IP Service"], ["ep", "Endpoints"], ["proto", "Giao thức"]],
  steps: [
    {
      title: "Mỗi Pod một IP thật",
      text: "Deployment my-nginx chạy 2 Pod nginx, nhãn run=my-nginx. Mỗi Pod có IP riêng trong cụm, gọi thẳng được từ Pod khác mà không qua NAT. Nhưng Pod chết là IP mất, Pod mới có IP khác.",
      focus: ["p1", "p2"], dim: ["client", "dns", "svc", "secret"],
      cmd: ["kubectl apply -f ./run-my-nginx.yaml", "kubectl get pods -l run=my-nginx -o wide", "> my-nginx-…   Running   10.244.3.4", "> my-nginx-…   Running   10.244.2.5"],
      stats: { pods: "2", vip: "—", ep: "—", proto: "HTTP" },
    },
    {
      title: "Service: một địa chỉ cho cả nhóm",
      text: "expose tạo Service my-nginx với IP ảo cố định, chọn Pod theo nhãn run=my-nginx. Gọi IP này là tới một trong các Pod.",
      focus: ["svc", "p1", "p2"], dim: ["client", "dns", "secret"],
      cmd: ["kubectl expose deployment/my-nginx", "kubectl describe svc my-nginx", "> IP:         10.0.162.149", "> Port:       80/TCP", "> Endpoints:  10.244.2.5:80,10.244.3.4:80"],
      flows: [[["svc", "p1", "hs", "run=my-nginx?"], ["svc", "p2", "hs", "run=my-nginx?"]]],
      stats: { vip: "10.0.162.149", ep: "2" },
    },
    {
      title: "EndpointSlice theo dõi Pod",
      text: "Danh sách Pod phía sau Service nằm trong các EndpointSlice và được cập nhật liên tục: Pod mới Ready thì vào, Pod chết thì ra.",
      focus: ["svc"], dim: ["client", "dns", "secret"],
      cmd: ["kubectl get endpointslices -l kubernetes.io/service-name=my-nginx", "> my-nginx-7vzhx   IPv4   80   10.244.2.5,10.244.3.4"],
    },
    {
      title: "Tìm Service bằng biến môi trường",
      text: "Khi Pod khởi động, kubelet thêm biến môi trường cho các Service đang có, vd MY_NGINX_SERVICE_HOST. Pod tạo trước Service thì không có, nên phải scale về 0 rồi lên lại để thấy.",
      focus: ["p1", "p2"], dim: ["client", "dns", "secret"],
      cmd: ["kubectl scale deployment my-nginx --replicas=0; kubectl scale deployment my-nginx --replicas=2", "kubectl exec my-nginx-… -- printenv | grep SERVICE", "> MY_NGINX_SERVICE_HOST=10.0.162.149", "> MY_NGINX_SERVICE_PORT=80"],
    },
    {
      title: "Tìm Service bằng DNS",
      text: "Cách được khuyên dùng: hỏi DNS của cụm. Tên my-nginx trả về IP của Service, không phụ thuộc thứ tự tạo Pod.",
      focus: ["client", "dns", "svc", "p2"], dim: ["secret", "p1"],
      cmd: ["kubectl run curl --image=busybox:1.28 -i --tty --rm", "nslookup my-nginx", "> Address 1: 10.0.162.149"],
      flows: [["client", "dns", "req", "my-nginx?"], ["dns", "client", "res", "10.0.162.149"], ["client", "svc", "req", "GET /"], ["svc", "p2", "req", "GET /"], ["p2", "client", "res", "200 OK"]],
    },
    {
      title: "Thêm HTTPS",
      text: "Tạo khoá và chứng chỉ, cất vào Secret kiểu TLS; cấu hình nginx cất vào ConfigMap. Bản nginx mới gắn Secret vào /etc/nginx/ssl và nghe cả cổng 80 lẫn 443.",
      focus: ["secret", "p1", "p2"], dim: ["client", "dns"],
      cmd: ["make keys KEY=/tmp/nginx.key CERT=/tmp/nginx.crt", "kubectl create secret tls nginxsecret --key /tmp/nginx.key --cert /tmp/nginx.crt", "kubectl create configmap nginxconfigmap --from-file=default.conf", "kubectl delete deployments,svc my-nginx; kubectl create -f ./nginx-secure-app.yaml"],
      flows: [[["secret", "p1", "req", "/etc/nginx/ssl"], ["secret", "p2", "req", "/etc/nginx/ssl"]]],
      stats: { proto: "HTTPS :443" },
    },
    {
      title: "Gọi HTTPS trong cụm",
      text: "Pod curl gắn cùng Secret để có chứng chỉ, rồi gọi https://my-nginx và kiểm tra chứng chỉ của server.",
      focus: ["client", "svc", "p1"], dim: ["dns", "p2"],
      cmd: ["kubectl exec curl-deployment-… -- curl https://my-nginx --cacert /etc/nginx/ssl/tls.crt", "> <title>Welcome to nginx!</title>"],
      flows: [["client", "svc", "req", "https://my-nginx"], ["svc", "p1", "req", ":443"], ["p1", "svc", "res", "TLS · 200"], ["svc", "client", "res", "Welcome!"]],
    },
    {
      title: "Mở ra ngoài cụm",
      text: "File nginx-secure-app.yaml đặt Service kiểu NodePort (vd cổng 31704 cho http, 32453 cho https), gọi được bằng IP node. Trên cloud, đổi type thành LoadBalancer bằng kubectl edit svc để có IP công khai.",
      focus: ["svc"], dim: ["client", "dns", "secret"],
      cmd: ["curl https://<IP-node>:32453 -k", "kubectl edit svc my-nginx", "# type: NodePort → LoadBalancer"],
      stats: { vip: "NodePort / LB" },
    },
  ],
  quiz: [
    { q: "Cách được khuyên dùng để Pod tìm Service là gì?", step: 5,
      a: ["DNS của cụm (tên Service)", "Biến môi trường", "Ghi cứng IP Pod", "Hỏi kubectl"],
      explain: "Biến môi trường chỉ có ở Pod tạo sau Service; DNS không phụ thuộc thứ tự." },
    { q: "Pod tạo TRƯỚC Service có biến MY_NGINX_SERVICE_HOST không?", step: 4,
      a: ["Không, biến chỉ được thêm lúc Pod khởi động", "Có, được cập nhật liên tục", "Có, nhưng sai giá trị", "Chỉ khi dùng NodePort"],
      explain: "Vì vậy bài scale về 0 rồi lên lại để Pod mới có biến." },
    { q: "Chứng chỉ TLS cho nginx được đưa vào Pod bằng gì?", step: 6,
      a: ["Secret kiểu TLS gắn thành file trong /etc/nginx/ssl", "ConfigMap", "Biến môi trường", "Annotation trên Service"],
      explain: "Secret chứa khoá và chứng chỉ; ConfigMap chứa cấu hình nginx." },
  ],
});
