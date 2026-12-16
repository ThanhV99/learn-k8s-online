/* learn-k8s-online — cấu hình "Ai đang chơi" của tab Thực hành và Thi thử (online.js).

   databaseURL: địa chỉ Firebase Realtime Database, dạng
     "https://<tên-project>-default-rtdb.<vùng>.firebasedatabase.app"
   Để trống thì chỉ thấy nhau giữa các tab của cùng một trình duyệt (chế độ thử).
   Cách tạo database và luật bảo mật cần dán vào: xem README.md, mục "Ai đang chơi". Tài khoản (tai-khoan.js) dùng chung database này. */
window.HTB_ONLINE_CONFIG = {
  databaseURL: "https://learn-k8s-online-default-rtdb.asia-southeast1.firebasedatabase.app",
};
