/* Danh mục bài học: nạp ngay khi mở trang (nhẹ). Nội dung từng bài nằm ở lessons/<id>.js, chỉ tải khi mở bài đó.

   Ba cấp: chủ đề (TOPICS) ⊃ nhóm bài (MODULES) ⊃ bài (LESSONS).
   window.TOPICS: các chủ đề hiện ở trang đầu {id, icon, title, summary}.
   window.MODULES: các nhóm bài trong một chủ đề {id, topic, title}; topic phải là một id trong TOPICS.
   window.LESSONS: thông tin chung của bài {id, module, title, summary, minutes, level}.
     Thứ tự: MODULES xếp theo thứ tự TOPICS, LESSONS xếp theo thứ tự MODULES (số thứ tự bài, nút Tiếp/Lùi đi theo thứ tự mảng).
     Nút Tiếp/Lùi chỉ đi trong cùng một chủ đề.
     module phải là một id trong MODULES; id phải trùng tên file lessons/<id>.js.

   lessons/<id>.js gọi htbLesson("<id>", { nodes, stats, steps, quiz }):
     nodes: {id: {x, y, icon, label, sub}}  — toạ độ tâm trên khung 800 × 460
     stats: [[khoá, nhãn]]                   — các ô số liệu trên sơ đồ
     steps[].flows: danh sách lượt; mỗi lượt là 1 gói tin [từ, tới, loại, nhãn] hoặc mảng gói chạy cùng lúc
       loại: req (request), res (response), hs (bắt tay / kiểm tra), fail (thất bại)
     steps[].stats: giá trị ô số liệu đặt từ bước này trở đi
     steps[].focus / down / dim: nút được tô sáng / đang sập / làm mờ
     steps[].badges: {nút: "chữ"} — nhãn nhỏ gắn trên nút (vd số tin trong hàng đợi)
     steps[].cmd: ["lệnh", "> kết quả", "# chú thích"] — khung terminal dưới phần giải thích (tuỳ chọn)
     steps[].say: lời giảng cho giọng đọc, viết để nghe như giảng viên (40–85 từ, tóm ý text + note; có say thì không đọc note)
     quiz: câu trắc nghiệm viết tay cho chế độ Kiểm tra
       [{ q: câu hỏi, a: [đáp án ĐÚNG, sai, sai, sai], explain: giải thích, step: bước để xem lại (đếm từ 1) }]
       Đáp án được xáo trộn khi hiển thị. Ngoài các câu này, app.js còn tự sinh câu “bấm vào sơ đồ”, “chọn lệnh” và “sắp xếp”.
   Thời gian trong bài là số minh hoạ để so sánh, không phải đo đạc thật.
   Các bài Kubernetes dựa theo https://kubernetes.io/docs/tutorials/ (viết lại bằng tiếng Việt, kèm sơ đồ). */
window.TOPICS = [
  { id: "thiet-ke-he-thong", icon: "🏗️", title: "Thiết kế hệ thống",
    summary: "Một request đi qua những đâu, cân bằng tải, cache, hàng đợi: những viên gạch nền của mọi hệ thống lớn." },
  { id: "k8s", icon: "☸️", title: "Kubernetes",
    summary: "Từ cụm, Pod, Deployment, Service tới cấu hình, ứng dụng có trạng thái, mạng, bảo mật và quản trị cụm. Theo các hướng dẫn chính thức trên kubernetes.io." },
];

window.MODULES = [
  { id: "nen-tang", topic: "thiet-ke-he-thong", title: "Nền tảng" },
  { id: "mo-rong", topic: "thiet-ke-he-thong", title: "Mở rộng hệ thống" },
  { id: "giao-tiep", topic: "thiet-ke-he-thong", title: "Giao tiếp giữa dịch vụ" },
  { id: "kubernetes", topic: "k8s", title: "Kubernetes cơ bản" },
  { id: "k8s-cau-hinh", topic: "k8s", title: "Cấu hình & Pod" },
  { id: "k8s-stateless", topic: "k8s", title: "Ứng dụng không trạng thái" },
  { id: "k8s-stateful", topic: "k8s", title: "Ứng dụng có trạng thái" },
  { id: "k8s-mang", topic: "k8s", title: "Service & mạng" },
  { id: "k8s-bao-mat", topic: "k8s", title: "Bảo mật" },
  { id: "k8s-quan-tri", topic: "k8s", title: "Quản trị cụm" },
];

window.LESSONS = [
  // ---------- Nền tảng ----------
  { id: "vong-doi-request", module: "nen-tang", minutes: 8, level: "Cơ bản",
    title: "Một request đi qua những đâu",
    summary: "Theo chân một lần mở trang web: hỏi DNS, bắt tay kết nối, server xử lý rồi trả trang về." },

  // ---------- Mở rộng hệ thống ----------
  { id: "can-bang-tai", module: "mo-rong", minutes: 7, level: "Cơ bản",
    title: "Cân bằng tải",
    summary: "Một server không gánh nổi thì thêm server — và cần một người đứng trước để chia việc." },
  { id: "cache", module: "mo-rong", minutes: 8, level: "Cơ bản",
    title: "Cache: nhớ tạm cho nhanh",
    summary: "Đọc từ bộ nhớ nhanh hơn đọc từ database hàng chục lần. Khó nhất là biết khi nào dữ liệu nhớ tạm đã cũ." },

  // ---------- Giao tiếp giữa dịch vụ ----------
  { id: "hang-doi", module: "giao-tiep", minutes: 9, level: "Trung bình",
    title: "Hàng đợi tin nhắn",
    summary: "Việc chậm thì đừng bắt khách chờ: bỏ vào hàng đợi, để worker làm dần ở phía sau." },

  // ---------- Kubernetes cơ bản: lộ trình "Learn Kubernetes Basics" + "Hello Minikube" ----------
  // Cụm minikube 1 node, app mẫu kubernetes-bootcamp (cổng 8080).
  { id: "k8s-cum", module: "kubernetes", minutes: 7, level: "Cơ bản",
    title: "Cụm Kubernetes gồm những gì",
    summary: "Control plane điều phối, các node chạy ứng dụng. Dựng thử một cụm nhỏ trên máy bằng minikube." },
  { id: "k8s-deployment", module: "kubernetes", minutes: 8, level: "Cơ bản",
    title: "Triển khai app bằng Deployment",
    summary: "Khai báo “tôi muốn 1 bản app này chạy”. Kubernetes chọn node, kéo image, dựng Pod và giữ nó sống." },
  { id: "k8s-pod-node", module: "kubernetes", minutes: 8, level: "Cơ bản",
    title: "Bên trong Pod và Node",
    summary: "Pod là nhóm container dùng chung IP và ổ đĩa. Xem Pod bằng get, describe, logs và chui vào bằng exec." },
  { id: "k8s-service", module: "kubernetes", minutes: 9, level: "Cơ bản",
    title: "Mở app ra ngoài bằng Service",
    summary: "Pod sinh ra rồi mất, IP đổi liên tục. Service cho một địa chỉ cố định và tìm Pod bằng nhãn." },
  { id: "k8s-scale", module: "kubernetes", minutes: 8, level: "Trung bình",
    title: "Chạy nhiều bản: scale",
    summary: "Đổi số bản (replicas) từ 1 lên 4 rồi về 2. Service tự chia tải cho các Pod đang sẵn sàng." },
  { id: "k8s-rolling-update", module: "kubernetes", minutes: 9, level: "Trung bình",
    title: "Cập nhật không gián đoạn",
    summary: "Rolling update thay Pod cũ bằng Pod mới từng cái một, khách không bị gián đoạn. Lỗi thì quay lại bản trước." },
  { id: "k8s-hello-minikube", module: "kubernetes", minutes: 6, level: "Cơ bản",
    title: "Hello Minikube: chạy thử nhanh",
    summary: "Ôn lại cả vòng trong một bài: dựng app, xem log, mở Service, bật add-on đo tài nguyên rồi dọn dẹp." },

  // ---------- K8s: Cấu hình & Pod ----------
  { id: "k8s-configmap-redis", module: "k8s-cau-hinh", minutes: 7, level: "Cơ bản",
    title: "Cấu hình Redis bằng ConfigMap",
    summary: "Tách cấu hình ra khỏi image: đưa redis.conf vào ConfigMap, gắn vào Pod thành file, đổi cấu hình rồi khởi động lại." },
  { id: "k8s-sidecar", module: "k8s-cau-hinh", minutes: 7, level: "Trung bình",
    title: "Sidecar container gắn sẵn",
    summary: "Container phụ chạy cạnh app để gom log, giám sát, bảo mật. Khởi động trước, dừng sau app." },

  // ---------- K8s: Ứng dụng không trạng thái ----------
  { id: "k8s-external-ip", module: "k8s-stateless", minutes: 6, level: "Cơ bản",
    title: "Mở IP công khai bằng LoadBalancer",
    summary: "Chạy 5 bản app Hello World và để cloud cấp một IP công khai đứng trước chúng." },
  { id: "k8s-guestbook", module: "k8s-stateless", minutes: 9, level: "Trung bình",
    title: "Guestbook: app nhiều tầng",
    summary: "Sổ lưu bút gồm frontend PHP, một Redis leader để ghi và hai Redis follower để đọc, nối với nhau qua Service." },

  // ---------- K8s: Ứng dụng có trạng thái ----------
  { id: "k8s-statefulset", module: "k8s-stateful", minutes: 10, level: "Trung bình",
    title: "StatefulSet: Pod có tên và ổ riêng",
    summary: "Khác Deployment: Pod tên cố định web-0, web-1, tạo theo thứ tự, mỗi Pod một ổ đĩa đi theo nó suốt đời." },
  { id: "k8s-wordpress-mysql", module: "k8s-stateful", minutes: 8, level: "Trung bình",
    title: "WordPress + MySQL với ổ đĩa bền",
    summary: "Hai Deployment, hai PersistentVolumeClaim, một Secret: dữ liệu web và database sống sót khi Pod chết." },
  { id: "k8s-cassandra", module: "k8s-stateful", minutes: 8, level: "Nâng cao",
    title: "Cassandra trên StatefulSet",
    summary: "Mỗi Pod là một node trong vòng (ring) Cassandra. Pod mới hỏi “seed” cassandra-0 để tìm đường vào vòng." },
  { id: "k8s-zookeeper", module: "k8s-stateful", minutes: 10, level: "Nâng cao",
    title: "ZooKeeper: luôn giữ đa số",
    summary: "3 server ZooKeeper chỉ chạy được khi còn đa số (2/3). PodDisruptionBudget và anti-affinity giữ đa số đó khi bảo trì." },

  // ---------- K8s: Service & mạng ----------
  { id: "k8s-ket-noi-service", module: "k8s-mang", minutes: 9, level: "Trung bình",
    title: "Kết nối ứng dụng bằng Service",
    summary: "Pod có IP riêng nhưng hay đổi. Service cho IP và tên DNS cố định, rồi bọc thêm HTTPS bằng Secret." },
  { id: "k8s-source-ip", module: "k8s-mang", minutes: 9, level: "Nâng cao",
    title: "Service có giữ IP người gọi?",
    summary: "Đi qua Service, IP nguồn có thể bị thay (SNAT). Xem từng loại Service và cách giữ IP bằng externalTrafficPolicy: Local." },

  // ---------- K8s: Bảo mật ----------
  { id: "k8s-pss-cum", module: "k8s-bao-mat", minutes: 8, level: "Trung bình",
    title: "Pod Security Standards cho cả cụm",
    summary: "Đặt mức bảo mật mặc định cho mọi namespace ngay khi dựng cụm: chặn Pod vi phạm baseline, cảnh báo nếu chưa đạt restricted." },
  { id: "k8s-pss-namespace", module: "k8s-bao-mat", minutes: 6, level: "Cơ bản",
    title: "Pod Security Standards theo namespace",
    summary: "Gắn nhãn lên namespace để chọn mức bảo mật riêng cho nó, các namespace khác không bị ảnh hưởng." },
  { id: "k8s-apparmor", module: "k8s-bao-mat", minutes: 8, level: "Nâng cao",
    title: "Giới hạn container bằng AppArmor",
    summary: "Nạp profile AppArmor lên node rồi gắn vào Pod: container cố ghi file sẽ bị kernel từ chối." },
  { id: "k8s-seccomp", module: "k8s-bao-mat", minutes: 8, level: "Nâng cao",
    title: "Giới hạn syscall bằng seccomp",
    summary: "Mỗi việc app làm đều qua lời gọi hệ thống (syscall). seccomp chỉ cho phép đúng các syscall cần thiết." },

  // ---------- K8s: Quản trị cụm ----------
  { id: "k8s-kubelet-doc-lap", module: "k8s-quan-tri", minutes: 8, level: "Nâng cao",
    title: "Chạy kubelet một mình",
    summary: "Không control plane, không API server: kubelet tự đọc file manifest trong thư mục và chạy Pod tĩnh." },
  { id: "k8s-swap", module: "k8s-quan-tri", minutes: 6, level: "Nâng cao",
    title: "Bật swap cho node",
    summary: "Tạo file swap 4GiB có mã hoá, bật lúc khởi động, rồi cho kubelet và Pod dùng swap ở chế độ LimitedSwap." },
  { id: "k8s-dra", module: "k8s-quan-tri", minutes: 9, level: "Nâng cao",
    title: "Cấp GPU bằng DRA",
    summary: "Dynamic Resource Allocation: driver quảng bá thiết bị, Pod xin thiết bị theo điều kiện, Kubernetes chọn và cấp đúng cái phù hợp." },
  { id: "k8s-admission-policy", module: "k8s-quan-tri", minutes: 9, level: "Nâng cao",
    title: "Kiểm tra và sửa yêu cầu bằng CEL",
    summary: "ValidatingAdmissionPolicy chặn Deployment ít hơn 2 bản; MutatingAdmissionPolicy tự gắn nhãn bảo mật cho namespace mới." },
];

// nội dung bài đã tải: lessons/<id>.js gọi hàm này khi được nạp
window.LESSON_DATA = {};
window.htbLesson = (id, data) => { window.LESSON_DATA[id] = data; };

// ---------- đề thi thử ngoài chủ đề (tab Thi thử) ----------
// KCNA: ngân hàng câu ở kcna/<domain>.js (mỗi file gọi htbKcna(domain, [câu])), chỉ tải khi mở đề KCNA.
// domains: theo đề cương KCNA hiện hành của CNCF, weight là % số câu trong đề; id phải trùng tên file kcna/<id>.js.
// sets: số đề cố định (Đề 1…sets); mỗi đề lấy questions câu chia theo weight. Ngoài ra luôn có “Đề ngẫu nhiên”.
window.EXAMS = [
  { id: "kcna", icon: "☸️", title: "KCNA: Kubernetes and Cloud Native Associate",
    summary: "Đề luyện thi chứng chỉ KCNA của CNCF: 60 câu trong 90 phút, đúng từ 75% là đạt. Giải thích từng đáp án bằng tiếng Việt, có sơ đồ minh hoạ, xem được bản tiếng Anh.",
    questions: 60, minutes: 90, pass: .75, sets: 7,
    domains: [
      { id: "fund", short: "K8s Fundamentals", title: "Kubernetes Fundamentals", weight: 44 },
      { id: "orch", short: "Orchestration", title: "Container Orchestration", weight: 28 },
      { id: "deliv", short: "App Delivery", title: "Cloud Native Application Delivery", weight: 16 },
      { id: "arch", short: "CN Architecture", title: "Cloud Native Architecture", weight: 12 },
    ] },
];
window.KCNA_DATA = {};
window.htbKcna = (domain, qs) => { window.KCNA_DATA[domain] = qs; };
