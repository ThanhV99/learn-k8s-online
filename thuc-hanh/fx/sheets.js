/* Sinh tự động từ pixelfx (github.com/patch-gg/pixelfx, MIT): node tools/act.mjs <id> --sheet.
   Mỗi chiêu: ảnh lưới khung hình (cols cột, khung w×h), phát fps khung/giây; khựng và rung khi trúng đã có sẵn trong khung.
   pivot = chân nhân vật trong khung; windup = số giây lấy đà trước khi hiệu ứng bắt đầu. Đừng sửa tay: xuất lại từ pixelfx. */
window.HTB_FX_SHEETS = {
 "goi-set": {
  "src": "moves/lightning-call",
  "img": "thuc-hanh/fx/goi-set.png",
  "fps": 30,
  "frames": 99,
  "w": 302,
  "h": 278,
  "cols": 10,
  "pivot": [
   48,
   237
  ],
  "windup": 0
 },
 "set-lan": {
  "src": "lightning/chain-lightning",
  "img": "thuc-hanh/fx/set-lan.png",
  "fps": 30,
  "frames": 74,
  "w": 260,
  "h": 116,
  "cols": 6,
  "pivot": [
   46,
   88
  ],
  "windup": 0.46
 },
 "sam-no": {
  "src": "lightning/thunderclap",
  "img": "thuc-hanh/fx/sam-no.png",
  "fps": 30,
  "frames": 76,
  "w": 300,
  "h": 168,
  "cols": 7,
  "pivot": [
   150,
   130
  ],
  "windup": 0.46
 }
};
