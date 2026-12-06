/* Cấp GPU bằng DRA (k8s-dra): sơ đồ, các bước và câu kiểm tra viết tay của bài.
   Tên, tóm tắt, nhóm bài nằm trong catalog.js. File này chỉ được tải khi mở bài.
   Dựa theo https://kubernetes.io/docs/tutorials/ (viết lại bằng tiếng Việt, kèm sơ đồ). */
htbLesson("k8s-dra", {
  nodes: {
    driver: { x: 110, y: 110, icon: "🧩", label: "DRA driver", sub: "DaemonSet" },
    slice:  { x: 400, y: 110, icon: "📋", label: "ResourceSlice", sub: "9 GPU giả / node" },
    gpu:    { x: 690, y: 110, icon: "🎮", label: "gpu-0", sub: "pool kind-worker" },
    dc:     { x: 110, y: 250, icon: "🏷️", label: "DeviceClass", sub: "gpu.example.com" },
    claim:  { x: 110, y: 390, icon: "📝", label: "ResourceClaim", sub: "some-gpu · ≥10Gi" },
    sched:  { x: 400, y: 390, icon: "🗓️", label: "Scheduler", sub: "chọn thiết bị" },
    pod:    { x: 690, y: 390, icon: "📦", label: "pod0", sub: "ubuntu:24.04" },
  },
  stats: [["dev", "Thiết bị"], ["claim", "Claim"], ["pod", "Pod"]],
  steps: [
    {
      title: "Vì sao cần DRA",
      text: "CPU, RAM là con số đếm được. GPU hay card mạng đặc biệt thì khác: có loại, có bộ nhớ, có thuộc tính. DRA cho Pod mô tả “tôi cần GPU có ít nhất 10Gi bộ nhớ”, và Kubernetes tìm thiết bị khớp.",
      focus: ["claim", "gpu"], dim: ["driver", "slice", "dc", "sched", "pod"],
      stats: { dev: "—", claim: "—", pod: "—" },
    },
    {
      title: "Cài driver mẫu",
      text: "Tạo namespace dra-tutorial, rồi cài lần lượt DeviceClass, ServiceAccount, ClusterRole, ClusterRoleBinding, PriorityClass (giá trị cao để Pod driver không bị đẩy ra) và DaemonSet driver chạy trên mỗi node, giả lập 9 GPU.",
      focus: ["driver"], dim: ["slice", "gpu", "dc", "claim", "sched", "pod"],
      cmd: ["kubectl create namespace dra-tutorial", "kubectl apply --server-side -f https://k8s.io/examples/dra/driver-install/deviceclass.yaml", "# … serviceaccount, clusterrole, clusterrolebinding, priorityclass", "kubectl apply --server-side -f https://k8s.io/examples/dra/driver-install/daemonset.yaml"],
    },
    {
      title: "Driver quảng bá thiết bị",
      text: "Mỗi Pod driver đăng các thiết bị của node mình vào một ResourceSlice: tên, thuộc tính, bộ nhớ. Scheduler đọc đây để biết node nào có gì.",
      focus: ["driver", "slice"], dim: ["gpu", "dc", "claim", "sched", "pod"],
      cmd: ["kubectl get resourceslices", "> kind-worker-gpu.example.com-…    kind-worker    gpu.example.com", "> kind-worker2-gpu.example.com-…   kind-worker2   gpu.example.com"],
      flows: [["driver", "slice", "req", "đăng 9 GPU"]],
      stats: { dev: "9 GPU / node" },
    },
    {
      title: "DeviceClass: nhóm thiết bị",
      text: "DeviceClass gpu.example.com chọn thiết bị bằng biểu thức CEL: device.driver == 'gpu.example.com'. Claim chỉ cần nói thuộc class nào.",
      focus: ["dc"], dim: ["driver", "slice", "gpu", "claim", "sched", "pod"],
    },
    {
      title: "ResourceClaim: đơn xin thiết bị",
      text: "Claim some-gpu xin một thiết bị class gpu.example.com với điều kiện CEL: bộ nhớ từ 10Gi trở lên.",
      focus: ["dc", "claim"], dim: ["driver", "slice", "gpu", "sched", "pod"],
      cmd: ["# deviceClassName: gpu.example.com", "# selectors:", "# - cel:", "#     expression: device.capacity['gpu.example.com'].memory.compareTo(quantity('10Gi')) >= 0"],
      flows: [["dc", "claim", "req", "class"]],
      stats: { claim: "pending" },
    },
    {
      title: "Pod dùng claim, scheduler cấp",
      text: "Pod pod0 trỏ tới claim some-gpu. Scheduler đối chiếu ResourceSlice, chọn gpu-0 trên kind-worker, đánh dấu claim đã cấp và giữ cho pod0, rồi đặt Pod lên đúng node đó.",
      focus: ["claim", "sched", "slice", "gpu", "pod"], dim: ["driver", "dc"],
      cmd: ["kubectl apply --server-side -f resourceclaim.yaml -f pod.yaml", "kubectl get resourceclaims -n dra-tutorial", "> some-gpu   allocated,reserved"],
      flows: [["claim", "sched", "req", "≥10Gi?"], ["slice", "sched", "res", "danh sách GPU"], ["sched", "gpu", "req", "cấp gpu-0"], ["gpu", "pod", "req", "gắn vào"]],
      stats: { claim: "allocated,reserved", pod: "Running" },
    },
    {
      title: "Container thấy thiết bị",
      text: "Driver chuẩn bị thiết bị và báo cho container qua biến môi trường. Log của pod0 in ra GPU nó được cấp.",
      focus: ["pod", "gpu"], dim: ["driver", "slice", "dc", "claim", "sched"],
      cmd: ["kubectl logs pod0 -c ctr0 -n dra-tutorial | grep -E \"GPU_DEVICE_[0-9]+=\" | grep -v \"RESOURCE_CLAIM\"", "> declare -x GPU_DEVICE_0=\"gpu-0\""],
      flows: [["gpu", "pod", "res", "GPU_DEVICE_0"]],
    },
    {
      title: "Xoá Pod: thiết bị được trả",
      text: "Xoá pod0, driver dọn thiết bị (log UnprepareResourceClaims), claim quay về pending, gpu-0 sẵn sàng cho Pod khác.",
      focus: ["claim", "driver", "gpu"], down: ["pod"], dim: ["dc", "sched", "slice"],
      cmd: ["kubectl delete pod pod0 -n dra-tutorial", "kubectl get resourceclaims -n dra-tutorial", "> some-gpu   pending", "kubectl delete namespace dra-tutorial"],
      flows: [["gpu", "pod", "fail", "thu hồi"]],
      stats: { claim: "pending", pod: "—" },
    },
  ],
  quiz: [
    { q: "ResourceSlice chứa gì?", step: 3,
      a: ["Danh sách thiết bị driver quảng bá trên một node", "Yêu cầu thiết bị của Pod", "Quyền truy cập của driver", "Log của driver"],
      explain: "Scheduler đọc ResourceSlice để biết node nào có thiết bị gì." },
    { q: "Pod xin “GPU có ít nhất 10Gi bộ nhớ” bằng đối tượng nào?", step: 5,
      a: ["ResourceClaim với điều kiện CEL", "DeviceClass", "PriorityClass", "ResourceSlice"],
      explain: "DeviceClass chỉ nhóm thiết bị; điều kiện cụ thể nằm trong claim." },
    { q: "Xoá pod0 thì claim some-gpu ra sao?", step: 8,
      a: ["Quay về pending, thiết bị được trả lại", "Bị xoá theo", "Giữ gpu-0 mãi mãi", "Chuyển sang Pod khác ngay"],
      explain: "Driver gỡ chuẩn bị thiết bị (UnprepareResourceClaims)." },
  ],
});
