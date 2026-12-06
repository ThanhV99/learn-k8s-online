/* Cân bằng tải (can-bang-tai): sơ đồ, các bước và câu kiểm tra viết tay của bài.
   Tên, tóm tắt, nhóm bài nằm trong catalog.js. File này chỉ được tải khi mở bài. */
htbLesson("can-bang-tai", {
  nodes: {
    users: { x: 110, y: 230, icon: "👥", label: "Người dùng", sub: "3.000 req/s" },
    lb:    { x: 360, y: 230, icon: "⚖️", label: "Load balancer", sub: "round robin" },
    s1:    { x: 650, y: 90,  icon: "🖥️", label: "Server 1", sub: "stateless" },
    s2:    { x: 650, y: 230, icon: "🖥️", label: "Server 2", sub: "stateless" },
    s3:    { x: 650, y: 370, icon: "🖥️", label: "Server 3", sub: "stateless" },
  },
  stats: [["song", "Server sống"], ["moi", "Mỗi server"], ["algo", "Cách chia"]],
  steps: [
    {
      title: "Một cửa vào duy nhất",
      text: "Người dùng không biết có bao nhiêu server. Họ chỉ gửi tới một địa chỉ — địa chỉ của load balancer (LB).",
      focus: ["users", "lb"],
      flows: [["users", "lb", "req", "GET /"]],
      stats: { song: "3/3", algo: "—" },
    },
    {
      title: "Chia lần lượt (round robin)",
      text: "LB chuyển request thứ nhất cho Server 1, thứ hai cho Server 2, thứ ba cho Server 3, rồi quay vòng. Đơn giản và đều khi các request nặng như nhau.",
      focus: ["lb", "s1", "s2", "s3"],
      flows: [["users", "lb", "req", "#1"], ["lb", "s1", "req", "#1"], ["users", "lb", "req", "#2"], ["lb", "s2", "req", "#2"], ["users", "lb", "req", "#3"], ["lb", "s3", "req", "#3"]],
      stats: { moi: "1.000 req/s", algo: "Round robin" },
    },
    {
      title: "Kiểm tra sức khoẻ",
      text: "Cứ vài giây LB gọi /health trên từng server. Server trả lời “ổn” thì còn được nhận việc.",
      focus: ["lb", "s1", "s2", "s3"],
      flows: [[["lb", "s1", "hs", "/health"], ["lb", "s2", "hs", "/health"], ["lb", "s3", "hs", "/health"]],
              [["s1", "lb", "res", "ổn"], ["s2", "lb", "res", "ổn"], ["s3", "lb", "res", "ổn"]]],
    },
    {
      title: "Server 2 sập",
      text: "Server 2 hết bộ nhớ và không trả lời health check nữa. Sau vài lần thất bại liên tiếp, LB gạch nó khỏi danh sách.",
      focus: ["lb"], down: ["s2"],
      flows: [[["lb", "s1", "hs", "/health"], ["lb", "s2", "fail", "/health"], ["lb", "s3", "hs", "/health"]],
              [["s1", "lb", "res", "ổn"], ["s3", "lb", "res", "ổn"]]],
      stats: { song: "2/3" },
    },
    {
      title: "Chia lại cho server còn sống",
      text: "Request mới chỉ đi tới Server 1 và 3. Người dùng không thấy lỗi — chỉ là mỗi server gánh nhiều hơn.",
      focus: ["lb", "s1", "s3"], down: ["s2"],
      flows: [["users", "lb", "req", "#4"], ["lb", "s1", "req", "#4"], ["users", "lb", "req", "#5"], ["lb", "s3", "req", "#5"]],
      stats: { moi: "1.500 req/s" },
      note: "Luôn để dư sức chứa: nếu mất 1 server mà các server còn lại quá tải thì sập dây chuyền.",
    },
    {
      title: "Vì sao server phải “stateless”",
      text: "Request sau của cùng một người có thể rơi vào server khác. Nếu giỏ hàng chỉ nằm trong RAM của Server 2 thì giờ đã mất. Cách đúng: để phiên làm việc ở chỗ chung (Redis, database) để server nào cũng phục vụ được.",
      focus: ["s1", "s3"], down: ["s2"],
      note: "Cách khác là “sticky session” (gắn người dùng với 1 server) — dễ làm nhưng chia tải kém đều và vẫn mất phiên khi server đó sập.",
    },
  ],
  quiz: [
    { q: "Load balancer biết server nào đã sập bằng cách nào?", step: 3,
      a: ["Gọi health check định kỳ; không trả lời vài lần liên tiếp thì loại", "Người dùng báo lỗi cho nó", "Đợi server tự gửi thông báo sập", "Đọc log của database"],
      explain: "Health check định kỳ là cách LB tự phát hiện server hỏng và ngừng gửi việc tới đó." },
    { q: "Vì sao server phía sau load balancer nên “stateless”?", step: 6,
      a: ["Request sau của cùng người có thể rơi vào server khác", "Để server chạy nhanh hơn", "Vì load balancer không hỗ trợ cookie", "Để tiết kiệm ổ đĩa"],
      explain: "Phiên làm việc phải để ở chỗ chung (Redis, DB) thì server nào cũng phục vụ được." },
    { q: "3 server chia 3.000 req/s, một server sập. Hai server còn lại mỗi cái gánh bao nhiêu?", step: 5,
      a: ["1.500 req/s", "1.000 req/s", "3.000 req/s", "750 req/s"],
      explain: "3.000 chia cho 2 server còn sống. Vì vậy luôn cần để dư sức chứa." },
  ],
});
