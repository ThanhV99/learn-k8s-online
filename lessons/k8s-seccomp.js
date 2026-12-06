/* Giới hạn syscall bằng seccomp (k8s-seccomp): sơ đồ, các bước và câu kiểm tra viết tay của bài.
   Tên, tóm tắt, nhóm bài nằm trong catalog.js. File này chỉ được tải khi mở bài.
   Dựa theo https://kubernetes.io/docs/tutorials/ (viết lại bằng tiếng Việt, kèm sơ đồ). */
htbLesson("k8s-seccomp", {
  nodes: {
    curl:     { x: 110, y: 110, icon: "👤", label: "curl", sub: "NodePort 5678" },
    app:      { x: 110, y: 330, icon: "📦", label: "http-echo", sub: "container" },
    filter:   { x: 400, y: 330, icon: "🧱", label: "seccomp", sub: "bộ lọc syscall" },
    kernel:   { x: 690, y: 330, icon: "🐧", label: "Kernel Linux", sub: "thực thi syscall" },
    log:      { x: 400, y: 110, icon: "📜", label: "syslog", sub: "audit log" },
    profiles: { x: 690, y: 110, icon: "📂", label: "Profile JSON", sub: "trên node" },
  },
  stats: [["profile", "Profile"], ["state", "Pod"], ["syscall", "Syscall"]],
  steps: [
    {
      title: "Mọi việc đều là syscall",
      text: "Mở file, đọc mạng, tạo tiến trình… đều là syscall gửi cho kernel. seccomp đứng giữa container và kernel, xét từng syscall theo profile: cho qua, ghi log, hay trả lỗi.",
      focus: ["app", "filter", "kernel"], dim: ["curl", "log", "profiles"],
      flows: [["app", "filter", "req", "syscall"], ["filter", "kernel", "req", "cho qua"]],
      stats: { profile: "—", state: "—", syscall: "—" },
    },
    {
      title: "Chuẩn bị profile",
      text: "Ba profile mẫu: audit.json ghi log mọi syscall (SCMP_ACT_LOG); violation.json trả lỗi cho mọi syscall (SCMP_ACT_ERRNO); fine-grained.json chỉ cho phép một danh sách. Cụm kind gắn thư mục profiles vào /var/lib/kubelet/seccomp/profiles trên node.",
      focus: ["profiles", "filter"], dim: ["curl", "app", "kernel", "log"],
      cmd: ["ls profiles", "> audit.json  fine-grained.json  violation.json", "kind create cluster --config=kind.yaml"],
      flows: [["profiles", "filter", "req", "nạp profile"]],
    },
    {
      title: "RuntimeDefault",
      text: "Cách dễ nhất: seccompProfile type RuntimeDefault, dùng profile mặc định của container runtime, chặn sẵn các syscall nguy hiểm hiếm khi cần.",
      focus: ["app", "filter"], dim: ["curl", "log", "profiles", "kernel"],
      cmd: ["kubectl apply -f https://k8s.io/examples/pods/security/seccomp/ga/default-pod.yaml"],
      stats: { profile: "RuntimeDefault", state: "Running" },
    },
    {
      title: "Profile audit: cho qua nhưng ghi lại",
      text: "audit-pod dùng profiles/audit.json. Gọi app qua NodePort: app chạy bình thường, còn syslog ghi lại từng syscall nó dùng. Đây là cách tìm xem app thực sự cần syscall nào.",
      focus: ["curl", "app", "filter", "kernel", "log"], dim: ["profiles"],
      cmd: ["kubectl expose pod audit-pod --type NodePort --port 5678", "curl localhost:32373", "> just made some syscalls!", "tail -f /var/log/syslog | grep 'http-echo'", "> audit: type=1326 … comm=\"http-echo\" … syscall=51"],
      flows: [["curl", "app", "req", "GET"], ["app", "filter", "req", "syscall"], [["filter", "kernel", "req", "cho qua"], ["filter", "log", "hs", "ghi log"]], ["app", "curl", "res", "OK"]],
      stats: { profile: "audit.json", state: "Running", syscall: "cho qua + log" },
    },
    {
      title: "Profile violation: chặn tất cả",
      text: "violation-pod dùng profile trả lỗi cho mọi syscall. App không làm được gì kể cả khởi động, nên Pod rơi vào CrashLoopBackOff.",
      focus: ["app", "filter", "kernel"], down: ["app"], dim: ["curl", "log", "profiles"],
      cmd: ["kubectl apply -f https://k8s.io/examples/pods/security/seccomp/ga/violation-pod.yaml", "kubectl get pod violation-pod", "> violation-pod   0/1   CrashLoopBackOff   1"],
      flows: [["app", "filter", "req", "syscall"], ["filter", "kernel", "fail", "ERRNO"]],
      stats: { profile: "violation.json", state: "CrashLoopBackOff", syscall: "chặn hết" },
    },
    {
      title: "Profile vừa đủ",
      text: "fine-pod dùng fine-grained.json: mặc định chặn, chỉ mở danh sách syscall app cần. App chạy tốt và syslog im lặng vì không có gì bất thường. Đây là mục tiêu: đặc quyền tối thiểu.",
      focus: ["curl", "app", "filter", "kernel"], dim: ["log", "profiles"],
      cmd: ["kubectl apply -f https://k8s.io/examples/pods/security/seccomp/ga/fine-pod.yaml", "kubectl expose pod fine-pod --type NodePort --port 5678", "curl localhost:<nodePort>", "> just made some syscalls!"],
      flows: [["curl", "app", "req", "GET"], ["app", "filter", "req", "syscall"], ["filter", "kernel", "req", "trong danh sách"], ["app", "curl", "res", "OK"]],
      stats: { profile: "fine-grained.json", state: "Running", syscall: "chỉ syscall cần" },
    },
    {
      title: "Mặc định cho cả node",
      text: "Bật seccompDefault trên kubelet (cờ --seccomp-default) thì Pod không khai báo gì cũng nhận RuntimeDefault. Lưu ý: container privileged: true luôn chạy không có seccomp.",
      focus: ["filter"], dim: ["curl", "log", "profiles", "app", "kernel"],
      cmd: ["# kubeletExtraArgs:", "#   seccomp-default: \"true\"", "kubectl delete pod audit-pod fine-pod default-pod violation-pod --wait --now"],
      stats: { profile: "RuntimeDefault (mặc định)" },
    },
  ],
  quiz: [
    { q: "seccomp lọc thứ gì?", step: 1,
      a: ["Lời gọi hệ thống (syscall) từ container tới kernel", "Gói tin mạng", "File trên ổ đĩa", "Biến môi trường"],
      explain: "Mỗi syscall bị xét: cho qua, ghi log hay trả lỗi." },
    { q: "Profile audit.json (SCMP_ACT_LOG) dùng để làm gì?", step: 4,
      a: ["Cho qua nhưng ghi log, để tìm app cần syscall nào", "Chặn tất cả syscall", "Tăng tốc syscall", "Mã hoá syscall"],
      explain: "Từ log đó bạn viết profile chỉ mở đúng syscall cần." },
    { q: "Vì sao violation-pod rơi vào CrashLoopBackOff?", step: 5,
      a: ["Mọi syscall đều bị trả lỗi nên app không khởi động được", "Thiếu RAM", "Sai cổng", "Image không tồn tại"],
      explain: "Chặn hết thì ngay cả việc khởi động cũng không làm được." },
  ],
});
