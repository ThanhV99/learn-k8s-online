/* Cache: nhớ tạm cho nhanh (cache): sơ đồ, các bước và câu kiểm tra viết tay của bài.
   Tên, tóm tắt, nhóm bài nằm trong catalog.js. File này chỉ được tải khi mở bài. */
htbLesson("cache", {
  nodes: {
    client: { x: 110, y: 230, icon: "📱", label: "Ứng dụng", sub: "khách xem hàng" },
    app:    { x: 360, y: 230, icon: "🖥️", label: "App server", sub: "cache-aside" },
    cache:  { x: 650, y: 100, icon: "⚡", label: "Cache", sub: "Redis · RAM" },
    db:     { x: 650, y: 360, icon: "🗄️", label: "Database", sub: "ổ đĩa" },
  },
  stats: [["hit", "Hit"], ["miss", "Miss"], ["tg", "Thời gian"], ["ttl", "TTL"]],
  steps: [
    {
      title: "Khách mở trang sản phẩm",
      text: "Ứng dụng hỏi app server thông tin sản phẩm #42. App server có thể đọc từ database, nhưng thử cache trước.",
      focus: ["client", "app"],
      flows: [["client", "app", "req", "SP #42"]],
      stats: { hit: "0", miss: "0", ttl: "—" },
    },
    {
      title: "Tìm trong cache: không có (miss)",
      text: "Lần đầu chưa ai hỏi #42 nên cache trống. Đây là “cache miss”.",
      focus: ["app", "cache"],
      flows: [["app", "cache", "req", "GET sp:42"], ["cache", "app", "fail", "không có"]],
      stats: { miss: "1" },
    },
    {
      title: "Đọc database",
      text: "App server đọc database — chậm hơn vì phải truy vấn, có thể chạm ổ đĩa.",
      focus: ["app", "db"],
      flows: [["app", "db", "req", "SELECT"], ["db", "app", "res", "SP #42"]],
      stats: { tg: "40 ms" },
    },
    {
      title: "Ghi vào cache, kèm hạn dùng",
      text: "App server lưu kết quả vào cache với TTL 60 giây rồi trả cho khách. Cách “app tự đọc cache, thiếu thì tự nạp” gọi là cache-aside.",
      focus: ["app", "cache", "client"],
      flows: [["app", "cache", "req", "SET sp:42"], ["app", "client", "res", "SP #42"]],
      stats: { ttl: "60 s" },
    },
    {
      title: "Khách thứ hai: có sẵn (hit)",
      text: "Khách khác xem #42. Lần này cache có sẵn, trả về ngay, database không phải làm gì.",
      focus: ["client", "app", "cache"], dim: ["db"],
      flows: [["client", "app", "req", "SP #42"], ["app", "cache", "req", "GET sp:42"], ["cache", "app", "res", "có!"], ["app", "client", "res", "SP #42"]],
      stats: { hit: "1", tg: "2 ms" },
    },
    {
      title: "Giá thay đổi: xoá cache",
      text: "Shop đổi giá #42. Ghi vào database xong thì xoá khoá sp:42 trong cache. Lần đọc sau sẽ miss và nạp giá mới.",
      focus: ["app", "db", "cache"],
      flows: [["app", "db", "req", "UPDATE giá"], ["app", "cache", "fail", "DEL sp:42"]],
      stats: { ttl: "—" },
      note: "Quên xoá cache = khách thấy giá cũ tới khi hết TTL. TTL là lưới an toàn: dữ liệu cũ không sống quá lâu.",
    },
    {
      title: "Đo hiệu quả bằng hit rate",
      text: "Hit rate = hit / (hit + miss). Trang sản phẩm hot thường đạt trên 90%: database chỉ còn gánh phần nhỏ, còn người dùng thấy trang nhanh hơn rõ rệt.",
      focus: ["cache"],
      stats: { hit: "9.420", miss: "580", tg: "≈ 4 ms" },
      note: "Cache tốt nhất cho dữ liệu đọc nhiều, ghi ít, và chấp nhận cũ một chút.",
    },
  ],
  quiz: [
    { q: "“Cache miss” nghĩa là gì?", step: 2,
      a: ["Dữ liệu cần tìm chưa có trong cache", "Cache bị sập", "Dữ liệu trong cache đã sai", "Database trả về lỗi"],
      explain: "Miss thì app phải đọc từ database rồi nạp vào cache cho lần sau." },
    { q: "Khi giá sản phẩm thay đổi, cách làm đúng với cache là gì?", step: 6,
      a: ["Ghi database rồi xoá khoá tương ứng trong cache", "Chỉ cập nhật cache, bỏ qua database", "Tắt cache đi", "Không làm gì, chờ người dùng tải lại"],
      explain: "Xoá khoá để lần đọc sau miss và nạp giá mới; TTL là lưới an toàn nếu quên." },
    { q: "Cache phù hợp nhất với loại dữ liệu nào?", step: 7,
      a: ["Đọc nhiều, ghi ít, chấp nhận cũ một chút", "Ghi liên tục mỗi giây", "Phải luôn chính xác tuyệt đối, như số dư tài khoản", "Mỗi người dùng chỉ đọc một lần"],
      explain: "Hit rate cao khi cùng dữ liệu được đọc lặp lại nhiều lần." },
  ],
});
