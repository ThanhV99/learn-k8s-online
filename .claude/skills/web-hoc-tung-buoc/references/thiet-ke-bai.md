# Thiết kế một bài học

## Quy trình

1. **Tìm câu chuyện.** Chọn một hành trình cụ thể thay vì định nghĩa trừu tượng. Ví dụ: "theo chân một lần mở trang web", "đơn #981 đi qua hàng đợi", "cập nhật v1 → v2 mà khách không biết". Mỗi bước là một chặng của hành trình đó.
2. **Chọn hộp.** Mỗi hộp là một tác nhân. Icon dùng một emoji gợi nghĩa: 💻 máy bạn, 🧠 bộ điều phối hoặc control plane, 🖥️ server, 🗄️ database, 📦 Pod hoặc container, 🔀 Service, ⚖️ load balancer, 📬 hàng đợi, 🔑 Secret, 💽 ổ đĩa, 🌍 Internet. `label` là tên, `sub` là chi tiết nhỏ (IP, cổng, vai trò).
3. **Xếp lên lưới** 3 cột × 3 hàng (x 110/400/690, y 110/250/390). Bên gửi đặt bên trái, bên phục vụ ở giữa, nơi lưu trữ bên phải hoặc dưới cùng. Hai hộp nói chuyện nhiều với nhau thì đặt cùng hàng hoặc cùng cột cho đường nối thẳng.
4. **Viết bước** (6–9 bước):
   - Bước 1: bối cảnh. Thường chưa có gói tin, chỉ `focus` các hộp chính và `dim` phần còn lại.
   - Các bước giữa: luồng bình thường, mỗi bước một lượt trao đổi rõ ràng.
   - Ít nhất một bước sự cố: `down` một hộp, gói `fail`, ô số liệu xấu đi.
   - Bước xử lý: hệ thống tự phục hồi hoặc người vận hành can thiệp.
   - Bước cuối: tổng kết con số, hoặc dọn dẹp. Kèm `note` rút ra bài học.
5. **Chọn ô số liệu** (2–4 ô) để thấy tiến triển, ví dụ "Tổng 140 ms", "READY 4/4", "Hit 9.420". Ô nào chưa có giá trị thì hiện "—".
6. **Khung lệnh** (chỉ dùng với chủ đề có thao tác dòng lệnh): mỗi bước 1–6 dòng. Dòng kết quả in ra viết rút gọn, bỏ cột không quan trọng bằng "…".
7. **3 câu trắc nghiệm** hỏi về *hiểu*: "Vì sao…?", "Chuyện gì xảy ra khi…?", "Cách nào đúng…?". Ba đáp án sai là những hiểu lầm hay gặp, độ dài tương đương đáp án đúng để không lộ. `explain` một câu, nói vì sao đáp án đúng.

## Giọng văn

- Xưng "bạn", câu chủ động, ngắn: "Server 2 hết bộ nhớ và không trả lời health check nữa."
- Thuật ngữ tiếng Anh giữ nguyên, giải thích ngay lần đầu: "cache miss, tức là cache chưa có dữ liệu cần tìm".
- Tiêu đề bước là một cụm động từ hoặc sự kiện: "Hỏi DNS", "Server 2 sập", "Chia lại cho server còn sống".
- `note` là bài học rút ra hoặc cạm bẫy thường gặp, không lặp lại `text`.
- Tóm tắt bài (summary) là một câu: vấn đề + ý chính.

## Bẫy bố cục hay gặp

- **Đường chéo xuyên hộp giữa.** Ví dụ A(110,110) → B(690,390) đi qua (400,250). Cách sửa: dời hộp giữa, hoặc nối qua hộp trung gian (A→giữa→B).
- **Bốn hộp cùng cột x = 690 với y cách nhau ~105.** Đường chéo từ cột giữa sẽ sượt qua hộp kế bên. Đưa chúng xuống thành một hàng ngang ở đáy (x 100/300/500/700, y ≈ 405).
- **Hộp ở y < 100** bị hàng ô số liệu che.
- **`sub` quá dài**, ví dụ "app=kubernetes-bootcamp". Rút gọn thành "nhãn app khớp", hoặc đưa chi tiết vào `text`.
- **Gói song song cùng xuất phát từ một hộp** (A gửi tới 3 Pod) là được trong bài học, nhưng không dùng được cho câu "bấm vào sơ đồ".

## Ví dụ hoàn chỉnh (rút gọn)

```js
window.MODULES = [{ id: "mo-rong", title: "Mở rộng hệ thống" }];
window.LESSONS = [{
  id: "cache", module: "mo-rong",
  title: "Cache: nhớ tạm cho nhanh",
  summary: "Đọc từ bộ nhớ nhanh hơn đọc từ database hàng chục lần. Khó nhất là biết khi nào dữ liệu nhớ tạm đã cũ.",
  minutes: 8, level: "Cơ bản",
  nodes: {
    client: { x: 110, y: 230, icon: "📱", label: "Ứng dụng", sub: "khách xem hàng" },
    app:    { x: 360, y: 230, icon: "🖥️", label: "App server", sub: "cache-aside" },
    cache:  { x: 650, y: 100, icon: "⚡", label: "Cache", sub: "Redis · RAM" },
    db:     { x: 650, y: 360, icon: "🗄️", label: "Database", sub: "ổ đĩa" },
  },
  stats: [["hit", "Hit"], ["miss", "Miss"], ["tg", "Thời gian"]],
  steps: [
    { title: "Tìm trong cache: không có (miss)", text: "Lần đầu chưa ai hỏi #42 nên cache trống. Đây là “cache miss”.",
      focus: ["app", "cache"], flows: [["app", "cache", "req", "GET sp:42"], ["cache", "app", "fail", "không có"]], stats: { miss: "1" } },
    { title: "Đọc database", text: "App server đọc database: chậm hơn vì phải truy vấn, có thể phải đọc ổ đĩa.",
      focus: ["app", "db"], flows: [["app", "db", "req", "SELECT"], ["db", "app", "res", "SP #42"]], stats: { tg: "40 ms" } },
    { title: "Giá thay đổi: xoá cache", text: "Ghi database xong thì xoá khoá sp:42; lần đọc sau sẽ nạp giá mới.",
      focus: ["app", "db", "cache"], flows: [["app", "db", "req", "UPDATE giá"], ["app", "cache", "fail", "DEL sp:42"]],
      note: "Quên xoá cache = khách thấy giá cũ tới khi hết TTL." },
  ],
}];
window.QUIZ = { cache: [
  { q: "Khi giá sản phẩm thay đổi, cách làm đúng với cache là gì?", step: 3,
    a: ["Ghi database rồi xoá khoá tương ứng trong cache", "Chỉ cập nhật cache, bỏ qua database", "Tắt cache đi", "Không làm gì, chờ người dùng tải lại"],
    explain: "Xoá khoá để lần đọc sau miss và nạp giá mới; TTL là lưới an toàn nếu quên." },
] };
```
