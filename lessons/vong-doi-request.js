/* Một request đi qua những đâu (vong-doi-request): sơ đồ, các bước và câu kiểm tra viết tay của bài.
   Tên, tóm tắt, nhóm bài nằm trong catalog.js. File này chỉ được tải khi mở bài. */
htbLesson("vong-doi-request", {
  nodes: {
    client: { x: 130, y: 250, icon: "💻", label: "Trình duyệt", sub: "máy bạn" },
    dns:    { x: 400, y: 110, icon: "📖", label: "DNS resolver", sub: "tra tên miền" },
    server: { x: 660, y: 250, icon: "🖥️", label: "Web server", sub: "203.0.113.7" },
    db:     { x: 660, y: 395, icon: "🗄️", label: "Database", sub: "PostgreSQL" },
  },
  stats: [["dns", "DNS"], ["conn", "Kết nối"], ["server", "Server"], ["tai", "Tải về"], ["tong", "Tổng"]],
  steps: [
    {
      title: "Bạn gõ địa chỉ",
      text: "Bạn gõ cuahang.vn rồi Enter. Trình duyệt chỉ biết tên miền, chưa biết máy nào giữ trang web. Máy tính nói chuyện với nhau bằng địa chỉ IP, nên việc đầu tiên là đổi tên thành IP.",
      focus: ["client"], dim: ["dns", "server", "db"],
    },
    {
      title: "Hỏi DNS",
      text: "Trình duyệt hỏi DNS resolver: “cuahang.vn ở IP nào?”. Resolver trả lời 203.0.113.7. Lần sau sẽ nhanh hơn vì kết quả được lưu tạm (cache) theo TTL.",
      focus: ["client", "dns"], dim: ["server", "db"],
      flows: [["client", "dns", "req", "cuahang.vn?"], ["dns", "client", "res", "203.0.113.7"]],
      stats: { dns: "20 ms" },
    },
    {
      title: "Bắt tay TCP",
      text: "Có IP rồi, trình duyệt mở kết nối TCP tới server bằng 3 lần gửi: SYN → SYN-ACK → ACK. Mỗi chiều đi về tốn 1 RTT (thời gian khứ hồi).",
      focus: ["client", "server"], dim: ["dns", "db"],
      flows: [["client", "server", "hs", "SYN"], ["server", "client", "hs", "SYN-ACK"], ["client", "server", "hs", "ACK"]],
      stats: { conn: "25 ms" },
    },
    {
      title: "Bắt tay TLS (HTTPS)",
      text: "Với HTTPS, hai bên thêm một vòng bắt tay TLS để thống nhất khoá mã hoá và kiểm tra chứng chỉ của server. Từ đây mọi dữ liệu đều được mã hoá.",
      focus: ["client", "server"], dim: ["dns", "db"],
      flows: [["client", "server", "hs", "ClientHello"], ["server", "client", "hs", "chứng chỉ"], ["client", "server", "hs", "Finished"]],
      stats: { conn: "55 ms" },
      note: "Đây là lý do dùng lại kết nối (keep-alive, HTTP/2) giúp nhanh hơn hẳn: không phải bắt tay lại mỗi request.",
    },
    {
      title: "Gửi HTTP request",
      text: "Trình duyệt gửi “GET /” kèm header (cookie, ngôn ngữ, loại trình duyệt…) qua kết nối đã mã hoá.",
      focus: ["client", "server"], dim: ["dns", "db"],
      flows: [["client", "server", "req", "GET /"]],
    },
    {
      title: "Server làm việc",
      text: "Server chạy code, cần dữ liệu sản phẩm nên truy vấn database. Đây thường là phần chậm và khó đoán nhất của cả hành trình.",
      focus: ["server", "db"], dim: ["dns"],
      flows: [["server", "db", "req", "SELECT …"], ["db", "server", "res", "24 dòng"]],
      stats: { server: "45 ms" },
    },
    {
      title: "Trả response",
      text: "Server ghép dữ liệu thành HTML rồi gửi về “200 OK”. Trình duyệt nhận, vẽ trang, rồi tiếp tục tải CSS, JS, ảnh — mỗi thứ lại là một request (thường dùng lại kết nối cũ).",
      focus: ["client", "server"], dim: ["dns", "db"],
      flows: [["server", "client", "res", "200 OK · HTML"]],
      stats: { tai: "20 ms", tong: "140 ms" },
    },
    {
      title: "Nhìn lại cả hành trình",
      text: "Tổng ≈ 140 ms: DNS 20 + kết nối 55 + server 45 + tải về 20. Muốn nhanh hơn thì cắt bớt từng phần: cache DNS, dùng lại kết nối, đặt server gần người dùng (CDN), tối ưu truy vấn.",
      focus: ["client", "dns", "server", "db"],
      note: "Câu hỏi phỏng vấn kinh điển “Điều gì xảy ra khi gõ URL rồi Enter?” chính là bài này.",
    },
  ],
  quiz: [
    { q: "Vì sao trình duyệt phải hỏi DNS trước khi gửi request?", step: 2,
      a: ["Vì máy tính liên lạc bằng địa chỉ IP, cần đổi tên miền thành IP", "Để mã hoá dữ liệu trước khi gửi", "Để kiểm tra chứng chỉ của server", "Để nén trang web cho nhẹ"],
      explain: "Tên miền chỉ để người nhớ; DNS đổi nó thành IP để máy biết gửi tới đâu." },
    { q: "Bắt tay TLS dùng để làm gì?", step: 4,
      a: ["Thống nhất khoá mã hoá và kiểm tra chứng chỉ server", "Tìm IP của tên miền", "Truy vấn database", "Chia tải giữa các server"],
      explain: "Sau TLS, mọi dữ liệu giữa trình duyệt và server được mã hoá." },
    { q: "Vì sao dùng lại kết nối (keep-alive, HTTP/2) giúp trang nhanh hơn?", step: 4,
      a: ["Không phải bắt tay TCP/TLS lại cho mỗi request", "Server không phải truy vấn database nữa", "DNS được bỏ qua vĩnh viễn", "Dữ liệu không cần mã hoá"],
      explain: "Mỗi lần bắt tay tốn thêm vài RTT; giữ kết nối mở thì các request sau bỏ được phần này." },
  ],
});
