/* Bật swap cho node (k8s-swap): sơ đồ, các bước và câu kiểm tra viết tay của bài.
   Tên, tóm tắt, nhóm bài nằm trong catalog.js. File này chỉ được tải khi mở bài.
   Dựa theo https://kubernetes.io/docs/tutorials/ (viết lại bằng tiếng Việt, kèm sơ đồ). */
htbLesson("k8s-swap", {
  nodes: {
    kubelet: { x: 400, y: 110, icon: "🤖", label: "kubelet", sub: "failSwapOn: false" },
    pod:     { x: 690, y: 110, icon: "📦", label: "Pod", sub: "LimitedSwap" },
    file:    { x: 110, y: 390, icon: "📄", label: "/swapfile", sub: "4GiB · chmod 600" },
    crypt:   { x: 400, y: 390, icon: "🔐", label: "cryptsetup", sub: "aes-xts-plain64" },
    swap:    { x: 690, y: 390, icon: "💾", label: "cryptswap", sub: "swapon" },
  },
  stats: [["swap", "Swap"], ["enc", "Mã hoá"], ["mode", "swapBehavior"]],
  steps: [
    {
      title: "Swap trên node Kubernetes",
      text: "Swap cho phép dời bớt trang bộ nhớ ít dùng xuống đĩa khi RAM căng. Trước đây kubelet bắt buộc tắt swap; bài này cần Kubernetes 1.33 trở lên, dựng bằng kubeadm.",
      focus: ["kubelet", "swap"], dim: ["pod", "file", "crypt"],
      stats: { swap: "tắt", enc: "—", mode: "—" },
    },
    {
      title: "Tạo file swap",
      text: "Tạo file 4GiB và chỉ cho root đọc ghi.",
      focus: ["file"], dim: ["kubelet", "pod", "crypt", "swap"],
      cmd: ["fallocate --length 4GiB /swapfile", "chmod 600 /swapfile"],
    },
    {
      title: "Mã hoá bằng khoá ngẫu nhiên",
      text: "Trang bộ nhớ có thể chứa mật khẩu, khoá bí mật. cryptsetup bọc file bằng khoá lấy từ /dev/urandom, không lưu ở đâu cả: khởi động lại là khoá mất, dữ liệu cũ trong swap không ai đọc được nữa.",
      focus: ["file", "crypt"], dim: ["kubelet", "pod", "swap"],
      cmd: ["cryptsetup --type plain --cipher aes-xts-plain64 --key-size 256 -d /dev/urandom open /swapfile cryptswap"],
      flows: [["file", "crypt", "req", "mã hoá"]],
      stats: { enc: "aes-xts-plain64" },
    },
    {
      title: "Bật swap",
      text: "Định dạng thiết bị đã mã hoá thành swap rồi bật lên; kiểm tra bằng swapon -s hoặc free -h.",
      focus: ["crypt", "swap"], dim: ["kubelet", "pod", "file"],
      cmd: ["mkswap /dev/mapper/cryptswap", "swapon /dev/mapper/cryptswap", "free -h", "> Swap:  4.0Gi   0B   4.0Gi"],
      flows: [["crypt", "swap", "req", "mkswap · swapon"]],
      stats: { swap: "4.0Gi" },
    },
    {
      title: "Bật lại sau khi khởi động",
      text: "Không có gì tự chạy lại sau reboot. Dùng một unit systemd chạy các lệnh trên lúc khởi động (với swap không mã hoá có thể thêm dòng vào /etc/fstab).",
      focus: ["file", "crypt", "swap"], dim: ["kubelet", "pod"],
      cmd: ["# /etc/fstab (swap không mã hoá):", "# /swapfile swap swap defaults 0 0"],
    },
    {
      title: "Cho kubelet dùng swap",
      text: "Trong file cấu hình kubelet: failSwapOn: false để kubelet chịu chạy khi có swap, và memorySwap.swapBehavior: LimitedSwap để Pod được dùng swap trong giới hạn. Khởi động lại kubelet.",
      focus: ["kubelet", "swap", "pod"], dim: ["file", "crypt"],
      cmd: ["# failSwapOn: false", "# memorySwap:", "#   swapBehavior: LimitedSwap", "systemctl restart kubelet.service"],
      flows: [["kubelet", "swap", "hs", "phát hiện swap"], ["kubelet", "pod", "req", "cho phép swap"]],
      stats: { mode: "LimitedSwap" },
    },
    {
      title: "Pod dùng swap có giới hạn",
      text: "Khi RAM căng, kernel dời trang ít dùng của Pod xuống swap thay vì giết Pod ngay. Với LimitedSwap, lượng swap mỗi Pod được dùng bị giới hạn theo bộ nhớ nó yêu cầu, nên một Pod không thể chiếm hết swap.",
      focus: ["pod", "swap"], dim: ["file", "crypt", "kubelet"],
      flows: [["pod", "swap", "req", "trang ít dùng"], ["swap", "pod", "res", "đọc lại khi cần"]],
    },
  ],
  quiz: [
    { q: "Vì sao mã hoá swap bằng khoá ngẫu nhiên?", step: 3,
      a: ["Swap có thể chứa dữ liệu nhạy cảm; khởi động lại là khoá mất, dữ liệu cũ không đọc được", "Để swap nhanh hơn", "Vì kubelet bắt buộc", "Để tiết kiệm ổ đĩa"],
      explain: "Trang bộ nhớ có thể chứa mật khẩu, khoá bí mật." },
    { q: "Cấu hình kubelet nào cho phép kubelet chạy khi node có swap?", step: 6,
      a: ["failSwapOn: false", "swapBehavior: NoSwap", "readOnlyPort: 10255", "staticPodPath"],
      explain: "Thêm memorySwap.swapBehavior: LimitedSwap để Pod được dùng swap." },
    { q: "LimitedSwap giới hạn điều gì?", step: 7,
      a: ["Lượng swap mỗi Pod được dùng, theo bộ nhớ nó yêu cầu", "Tổng dung lượng file swap", "Số node có swap", "Tốc độ đọc ghi đĩa"],
      explain: "Không Pod nào chiếm hết swap của node." },
  ],
});
