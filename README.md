# learn-k8s-online

Học Kubernetes và thiết kế hệ thống bằng sơ đồ động, từng bước một, bằng tiếng Việt.
HTML / CSS / JS thuần — không cần cài gì, không cần build.

**👉 Học ngay: https://thanhv99.github.io/learn-k8s-online/**

## Chạy

Mở thẳng `index.html` bằng trình duyệt, hoặc chạy một server tĩnh bất kỳ:

```
npx serve .
```

Phím tắt: `→` / `←` qua lại các bước · `R` chạy lại bước · `Space` bật/tắt tự chạy (kèm giọng giảng) · `V` tắt/bật tiếng · `Ctrl K` tìm bài · `Esc` đóng menu.
Địa chỉ: `#/` chọn chủ đề, `#/chu-de/<mã-chủ-đề>` danh sách bài của chủ đề, `#/<mã-bài>/<bước>` một bước trong bài (gửi link thẳng được).
Bài được tính là đã học (dấu ✓) khi bấm “✓ Xong bài” ở bước cuối.

## Cấu trúc

| File | Việc |
|---|---|
| `index.html` | khung trang |
| `styles.css` | style "giấy kem + chữ mono", sáng / tối |
| `catalog.js` | **danh mục bài**: nhóm bài (`MODULES`) và thông tin chung của từng bài (`LESSONS`: tên, tóm tắt, thời lượng, mức độ). Nạp ngay khi mở trang |
| `lessons/<mã-bài>.js` | **nội dung một bài**: sơ đồ, các bước và câu trắc nghiệm viết tay. Chỉ tải khi mở bài đó (bài Kubernetes dựa theo https://kubernetes.io/docs/tutorials/) |
| `kcna/<domain>.js` | **ngân hàng câu thi thử KCNA** theo domain. Chỉ tải khi mở đề KCNA |
| `online.js`, `online.css`, `online-config.js` | ô **👥 Ai đang chơi / Ai đang thi** của tab Thực hành và Thi thử (qua Firebase Realtime Database, xem mục bên dưới). Chỉ tải khi mở hai tab đó |
| `thuc-hanh/` | **tab Thực hành**: `levels.js` (dữ liệu màn chơi), `game.js` (luật, mô phỏng, giao diện), `game.css` (style riêng), `nhan-vat.js` (nhân vật pixel art thử nghiệm), `dau-truong.js` (hai nhân vật tự đánh nhau), dùng [pixelfx](https://github.com/patch-gg/pixelfx) (MIT) trong `fx/`: sprite sheet và bản đóng gói `pixelfx.js` (đóng gói lại bằng `node thuc-hanh/fx/dong-goi.mjs <bản-clone-pixelfx>`). Chỉ tải khi mở tab |
| `fonts/` | font JetBrains Mono tự host (giấy phép OFL trong `fonts/OFL.txt`) |
| `app.js` | bộ chạy: danh sách bài, vẽ sơ đồ SVG, chạy gói tin, lưu tiến độ, chế độ kiểm tra |

## Kiểm tra

Tab **✍️ Kiểm tra** (địa chỉ `#/kiem-tra/<mã-bài>`) dùng chung sơ đồ của bài. Mỗi lượt gồm:

- câu trắc nghiệm viết tay trong `quiz` của file bài: `{ q, a: [đáp án đúng, sai, sai, sai], explain, step }` (đáp án đúng đặt đầu, khi hiện sẽ được xáo trộn; `step` là bước để xem lại);
- câu sinh tự động từ dữ liệu bài: **bấm vào sơ đồ** (gói tin đi tới hộp nào), **chọn lệnh** (từ `cmd`) và **sắp xếp** 4 bước.

Đúng từ 80% là đạt. Điểm cao nhất lưu trong `localStorage` (khoá `htb-quiz`). Phím tắt: `1`–`4` / `A`–`D` chọn đáp án, `→` hoặc `Enter` sang câu tiếp.

## Thực hành (mini game)

> **Đang tạm khoá** vì còn đang phát triển: nút tab bị ẩn, mở `#/thuc-hanh` thì về trang chủ (`GAME_LOCKED` ở đầu `app.js`). Muốn mở trên máy mình để làm tiếp: chạy `localStorage.setItem("htb-dev", "1")` trong console rồi tải lại trang (xoá khoá đó để khoá lại). Mở cho mọi người: đặt `GAME_LOCKED = false`.

Tab **🎮 Thực hành** (`#/thuc-hanh`, `#/thuc-hanh/<mã-màn>`) là các màn chơi trên sơ đồ, mã nằm trong thư mục `thuc-hanh/` (tải khi mở tab lần đầu): `levels.js` là dữ liệu màn chơi, `game.js` là luật, mô phỏng và giao diện, `game.css` là style riêng của tab:

- **🏗️ Kiến trúc sư cụm**: kéo linh kiện (Ingress, Service, Deployment, StatefulSet, ConfigMap, Node) từ khay vào bản đồ, kéo dây từ chấm ● của hộp này sang hộp khác để nối, rồi bấm **🔍 Kiểm tra đường đi** (một gói tin dò đường, chỗ đứt tô đỏ kèm giải thích) hoặc **▶ Chạy thử** (các bài test như giờ cao điểm, node chết, lên version). Luật nối dây theo Kubernetes thật: Khách → Ingress → Service → Deployment, app gọi app khác qua Service, Deployment → ConfigMap là mount cấu hình. Màn dễ thì dây tự đặt selector; màn khó thì dây chỉ là ý định, phải tự đặt nhãn và selector cho khớp. Pod do scheduler tự xếp lên node. Mô phỏng theo luật đơn giản, không chạy Kubernetes thật.
- **🚨 Trực ca đêm**: hệ thống đang lỗi; bấm các lệnh `kubectl` để xem kết quả, rồi chọn cách sửa.

Mỗi màn tối đa 3 sao, số sao tốt nhất lưu trong `localStorage` (khoá `htb-game`). Nút **👀 Đáp án** hiện các bước giải và lời giải thích. Ở màn lắp ráp còn có nút **🧩 Lắp sẵn đáp án** lên bản đồ. Đã xem đáp án thì lần chơi đó chỉ tính 1 sao. Qua màn xong luôn hiện phần “Vì sao”. Thêm màn = thêm một mục vào mảng `LEVELS` trong `thuc-hanh/levels.js`.

### Ai đang chơi / Ai đang thi

Ở đầu trang **Thực hành**, đầu trang **Thi thử** và trang giới thiệu từng đề có ô **👥 Ai đang chơi / Ai đang thi**. Đăng nhập bằng tên + mật khẩu ngay trong ô đó (xem mục Tài khoản) thì mọi người thấy nhau, tên hiện ra chính là tên đăng nhập:

- **Thực hành**: tên, màn đang mở, tổng số sao. Trong từng màn có dòng ngắn “Đang cùng chơi: …”.
- **Thi thử**: tên, đề đang làm, đang ở câu nào (“✍️ Đang làm câu 7/60”); nộp xong thì số câu đúng và đạt hay chưa (“🏁 45/60 đúng · ✅ Đạt”). Ở tab Thi thử có cột **🏆 Bảng theo dõi** bên phải (màn hình hẹp thì nằm dưới nội dung): **mỗi người một dòng** (gom theo tên tài khoản, dù mở ở nhiều máy hay làm nhiều đề), xếp theo điểm lần nộp mới nhất; bài nộp được giữ mãi, kể cả người đã thoát. Mỗi dòng có ô online / offline, đề đang làm hoặc đang xem, đề nộp gần nhất kèm giờ nộp (“11:34”, “hôm qua”…), số đề đã thi và tổng số lần nộp; người chưa nộp đề nào xếp sau, theo câu đang làm. Bấm vào tên để xem từng đề người đó đã thi (điểm lần nộp mới nhất, đạt hay chưa, số lần nộp); bấm tiếp vào một đề để xem số câu đúng từng phần (domain KCNA, hoặc từng bài với đề theo chủ đề) và các câu sai / bỏ trống. **Bắt buộc đăng nhập mới làm bài được**: bấm Bắt đầu, Làm tiếp hay Làm lại khi chưa đăng nhập thì trang nhắc đăng nhập ở ô “Ai đang thi” (nằm ngay trên phần luật thi). Trước khi nộp không ai biết bạn chọn gì hay câu nào đúng sai. Sau khi nộp, các câu sai / bỏ trống được gửi lên bảng theo dõi kèm câu hỏi, đáp án bạn đã chọn và đáp án đúng (câu làm đúng thì không gửi): bấm vào tên một người đã nộp là xem được. Lúc đang làm bài có dòng ngắn “Đang cùng thi: …” dưới thanh đồng hồ, và trên dãy ô số câu bên dưới đề, mỗi người đang làm **cùng đề** hiện một chấm tròn màu riêng có chữ cái đầu tên (“Nguyễn Văn Bình” → B) ở đúng ô câu họ đang làm, di chuyển theo khi họ chuyển câu; trang kết quả hiện cả danh sách để so kết quả.

Có thông báo nhỏ ở góc màn hình khi có người vào phòng, bắt đầu làm một đề, nộp bài hoặc đạt thêm sao. Tên trong phòng là tên tài khoản nên không bao giờ trùng (“Thanh” và “thanh” là hai người). Đăng nhập giữ trên máy: tắt Chrome mở lại vẫn còn, mọi tab của cùng một trình duyệt là cùng một người. Mở nhiều tab thì chỉ tab bạn dùng gần nhất gửi trạng thái, đóng tab đó thì tab còn lại gửi tiếp. Chế độ thử (không có `databaseURL`) giữ đăng nhập theo tab (`sessionStorage`) để mỗi tab giả làm một người, và tài khoản lưu trong `localStorage` thay cho máy chủ. Chưa đăng nhập thì trang không gửi gì lên máy chủ, chỉ xem danh sách. **Đăng xuất** là rời phòng (bài đã nộp vẫn ở trên bảng tới 0h). Mã nằm ở `online.js` và `tai-khoan.js` (giao diện `online.css`, cấu hình `online-config.js`), tải khi mở tab Thực hành hoặc Thi thử.

Nếu `databaseURL` để trống, đây là chế độ thử: chỉ các tab trong cùng một trình duyệt thấy nhau (dùng BroadcastChannel; mỗi tab là một người). Muốn người ở máy khác thấy nhau thì cần một Firebase Realtime Database (gói miễn phí là đủ):

1. Vào [console.firebase.google.com](https://console.firebase.google.com), tạo project. Analytics không cần.
2. **Build → Realtime Database → Create database**: chọn vùng (ví dụ Singapore `asia-southeast1`), chọn **Start in locked mode**.
3. Mở tab **Rules**, dán luật dưới đây rồi bấm **Publish**. Luật này chỉ cho đọc và ghi nhánh `/online` (và `/results`, xem dưới), và chỉ nhận đúng các trường `n` (tên), `v` (phiên bản dữ liệu, phải bằng 2: tab còn chạy code cũ bị từ chối nên không ghi lại được mục đã bị xoá), `r` (phòng `game`/`exam`), `w` (chỗ đang làm), `st` (sao, hoặc số câu đúng sau khi nộp), `q` (câu đang làm), `qn` (số câu / số sao tối đa), `f` (đã nộp), `p` (đạt), `gs` (sau khi nộp: số câu đúng từng phần và số thứ tự các câu sai; không bắt buộc), `t` (giờ máy chủ):

   ```json
   {
     "rules": {
       ".read": false,
       ".write": false,
       "online": {
         ".read": true,
         "$id": {
           ".write": "$id.matches(/^[a-z0-9]{8,24}$/)",
           ".validate": "newData.hasChildren(['n', 'r', 'w', 'st', 'q', 'qn', 'f', 'p', 't', 'v'])",
           "n": { ".validate": "newData.isString() && newData.val().length >= 1 && newData.val().length <= 24" },
           "r": { ".validate": "newData.val() === 'game' || newData.val() === 'exam'" },
           "w": { ".validate": "newData.isString() && newData.val().length <= 60" },
           "st": { ".validate": "newData.isNumber() && newData.val() >= 0 && newData.val() <= 999" },
           "q": { ".validate": "newData.isNumber() && newData.val() >= 0 && newData.val() <= 999" },
           "qn": { ".validate": "newData.isNumber() && newData.val() >= 0 && newData.val() <= 999" },
           "f": { ".validate": "newData.val() === 0 || newData.val() === 1" },
           "p": { ".validate": "newData.val() === 0 || newData.val() === 1" },
           "gs": { ".validate": "newData.isString() && newData.val().length <= 2000" },
           "v": { ".validate": "newData.val() === 2" },
           "t": { ".validate": "newData.val() === now" },
           "$other": { ".validate": false }
         }
       },
       "results": {
         ".read": true,
         "$k": {
           ".write": "$k.matches(/^[a-z0-9]{8,24}-[a-z0-9]{1,8}$/)",
           ".validate": "newData.hasChildren(['n', 'w', 'st', 'qn', 'p', 't', 'v'])",
           "n": { ".validate": "newData.isString() && newData.val().length >= 1 && newData.val().length <= 24" },
           "w": { ".validate": "newData.isString() && newData.val().length >= 1 && newData.val().length <= 60" },
           "st": { ".validate": "newData.isNumber() && newData.val() >= 0 && newData.val() <= 999" },
           "qn": { ".validate": "newData.isNumber() && newData.val() >= 0 && newData.val() <= 999" },
           "p": { ".validate": "newData.val() === 0 || newData.val() === 1" },
           "gs": { ".validate": "newData.isString() && newData.val().length <= 2000" },
           "wa": { ".validate": "newData.isString() && newData.val().length <= 12000" },
           "c": { ".validate": "newData.isNumber() && newData.val() >= 1 && newData.val() <= 9999" },
           "v": { ".validate": "newData.val() === 2" },
           "t": { ".validate": "newData.val() === now" },
           "$other": { ".validate": false }
         }
       },
       "users": {
         "$k": {
           ".read": true,
           ".write": "$k.matches(/^[0-9a-f]{32}$/)",
           ".validate": "newData.hasChild('n')",
           "n": { ".validate": "newData.isString() && newData.val().length >= 1 && newData.val().length <= 24" },
           "best": { "$e": { ".validate": "newData.hasChildren(['best', 'total']) && newData.child('best').isNumber() && newData.child('total').isNumber()" } },
           "last": { "$e": { ".validate": "newData.isString() && newData.val().length <= 200000" } },
           "t": { ".validate": "newData.val() === now" },
           "$other": { ".validate": false }
         }
       },
       "names": {
         "$h": {
           ".read": true,
           ".write": "!data.exists()",
           ".validate": "$h.matches(/^[0-9a-f]{32}$/) && newData.isString() && newData.val().length >= 1 && newData.val().length <= 24"
         }
       }
     }
   }
   ```

   Nhánh `/results` giữ bài đã nộp cho bảng theo dõi, không tự xoá: mỗi tài khoản, mỗi đề một mục `<mã tài khoản>-<băm tên đề>` gồm tên, đề, số câu đúng, số câu, đạt, kết quả theo phần, các câu sai, `c` (số lần đã nộp đề đó) và giờ nộp lần mới nhất. Làm lại đề thì mục đó được ghi đè bằng kết quả mới và `c` tăng 1. Luật chưa có `c` thì trang tự gửi lại không kèm `c` (số lần nộp hiện là 1). Chưa thêm nhánh này thì trang vẫn chạy, chỉ là bảng theo dõi không còn giữ người đã thoát.

   Nhánh `/users` và `/names` dành cho tài khoản (xem mục Tài khoản bên dưới). Cả hai chỉ đọc được từng mục chứ không liệt kê được: `/users/<khoá>` chỉ tìm ra được khi biết đúng tên và mật khẩu, `/names/<băm tên>` chỉ ghi được một lần.

4. Chép địa chỉ database ở đầu tab **Data** (dạng `https://<project>-default-rtdb.asia-southeast1.firebasedatabase.app`) vào `databaseURL` trong `online-config.js`.

### Tài khoản

Form đăng nhập nằm trong ô **👥 Ai đang thi / Ai đang chơi**: nhập tên và mật khẩu (tuỳ ý, để trống cũng được) rồi bấm **Vào**. Tên đã có tài khoản thì đăng nhập và lấy kết quả các lần thi về; tên chưa có thì trang hỏi “Tạo tài khoản mới?”, đồng ý mới tạo. Tên phân biệt chữ hoa / thường và có dấu / không dấu (“Thanh”, “thanh”, “Thành” là ba tài khoản), chỉ bỏ khoảng trắng thừa.

Đã đăng nhập thì điểm cao nhất (`htb-exam`) và bài nộp gần nhất của mỗi đề (`htb-exam-last`, gồm cả đáp án đã chọn) được lưu thêm ở `/users/<uid>` trên Firebase; sang máy khác đăng nhập là có lại, kể cả nút **📋 Xem lại bài lần trước**. Dữ liệu trên máy và trên tài khoản được gộp: điểm lấy tỉ lệ cao hơn, bài gần nhất lấy bài nộp sau. Đồng bộ khi đăng nhập, khi mở trang Thi thử (tối đa mỗi 30 giây một lần), khi bấm **↻ Đồng bộ** và ngay sau khi nộp bài. **Đăng xuất** đồng bộ lần cuối rồi xoá kết quả khỏi trình duyệt (tài khoản vẫn giữ), để người dùng máy sau không thấy; nếu không đồng bộ được thì giữ lại trên máy.

Không dùng Firebase Authentication (không cần `apiKey`), chỉ dùng database ở trên. Tên và mật khẩu được trộn bằng PBKDF2-SHA256 (100 000 vòng, muối là tên) thành một khoá 32 ký tự hex; dữ liệu nằm ở `/users/<khoá>`, nên phải gõ đúng cả tên lẫn mật khẩu mới tìm ra. `/names/<SHA-256 của tên>` = tên, đánh dấu tên đã có người dùng, để phân biệt “sai mật khẩu” với “tên chưa có”.

**Mời ai đó ra / xoá tài khoản** (Firebase console, tab **Data**): xoá mục của người đó trong `/online` thì tab của họ tự thoát khỏi phòng và phải nhập lại tên (không tự ghi lại nữa). Xoá tài khoản: xoá mục trong `/users` có `n` là tên đó **và** mục trong `/names` có giá trị là tên đó; máy đang đăng nhập tài khoản ấy sẽ tự đăng xuất trong khoảng một phút. Chỉ xoá `/users` mà để lại `/names` thì tên vẫn bị giữ, đăng nhập lại sẽ luôn báo sai mật khẩu. Mật khẩu không gửi đi đâu và không được lưu; trình duyệt chỉ giữ tên và khoá ở `localStorage["htb-acc"]` (Đăng xuất xoá). Giới hạn của cách đơn giản này: máy chủ không chặn đoán mật khẩu liên tục (nên đặt mật khẩu khó đoán), không đổi hay lấy lại được mật khẩu, và ai đó có thể chiếm trước một tên. Tên đăng nhập chính là tên trong phòng và trên bảng theo dõi; bài nộp trên bảng được lưu theo tài khoản (nộp từ máy nào cũng là một dòng). Mã nằm ở `tai-khoan.js`, tải ngay sau `online.js`.

Trang gọi thẳng REST API của Firebase: nghe thay đổi bằng `EventSource`, ghi bằng `fetch`. Vì vậy không cần tải SDK, và mở `file://` vẫn chạy. REST không tự xoá người đã tắt máy, nên mỗi trang gửi lại trạng thái mỗi 20 giây; ai im quá 70 giây thì không còn hiện trong danh sách. Chỉ có hai trạng thái online / offline: đang làm bài thi (đã bắt đầu, chưa nộp) thì luôn online, kể cả khi chuyển sang tab khác; ngoài lúc đó, không thao tác gì trên trang (bấm, gõ, cuộn, rê chuột) quá 5 phút là offline (trang xoá mục của mình), thao tác lại là online ngay. Khi rời tab hoặc đóng trang, trang tự xoá mục của mình ở `/online`. Bài đã nộp ở `/results` thì ở lại mãi (mỗi tài khoản mỗi đề chỉ một mục nên dữ liệu không phình nhanh); muốn dọn thì xoá trong tab **Data** của Firebase. Không có đăng nhập: ai biết địa chỉ database cũng ghi được vào `/online` và `/results` (luật trên chỉ giới hạn hình dạng dữ liệu), nên điểm trong danh sách là để vui, không phải bảng xếp hạng chính thức.

## Thi thử

Tab **🎓 Thi thử** (địa chỉ `#/thi-thu`, hoặc `#/thi-thu/<mã-chủ-đề>`) là một đề tính giờ cho cả chủ đề: tối đa 20 câu, 60 giây mỗi câu, lấy từ câu trắc nghiệm viết tay và câu “chọn lệnh” của mọi bài trong chủ đề, chia đều theo bài. Chọn đáp án chưa báo đúng sai, được đổi và quay lại câu trước; hết giờ thì tự nộp. Nộp xong mới chấm: điểm, kết quả theo từng bài (link ôn lại) và xem lại từng câu kèm giải thích. Đúng từ 80% là đạt; điểm cao nhất lưu trong `localStorage` (khoá `htb-exam`). Bài nộp gần nhất của mỗi đề (câu hỏi, đáp án đã chọn, đánh dấu) lưu ở `localStorage["htb-exam-last"]`: trang giới thiệu đề có nút **📋 Xem lại bài lần trước** mở lại đúng trang kết quả đó (làm lại đề thì ghi đè). Dữ liệu này nằm trên trình duyệt của bạn, không bao giờ gửi cho người khác; nếu đăng nhập tài khoản thì được lưu thêm vào tài khoản của bạn (xem mục Tài khoản). Phím tắt: `1`–`4` / `A`–`D` chọn đáp án, `←` `→` sang câu trước / sau.

### Đề KCNA

Trong tab Thi thử còn có **đề luyện thi KCNA** (`#/thi-thu/kcna/<số đề>` hoặc `#/thi-thu/kcna/ngau-nhien`): 60 câu, 90 phút, đúng từ 75% là đạt, chia câu theo tỉ trọng domain của đề cương KCNA hiện hành (Kubernetes Fundamentals 44%, Container Orchestration 28%, Cloud Native Application Delivery 16%, Cloud Native Architecture 12%).

- Ngân hàng câu nằm ở `kcna/<domain>.js` (`fund`, `orch`, `deliv`, `arch`), mỗi file gọi `htbKcna(domain, [câu])`. Một câu: `{ id, domain, topic, q, opts, answer: [chỉ số đúng], explain, why: [giải thích từng đáp án], fig?, lesson?, keepOrder?, en }`. Chữ trong backtick hiện thành code.
- **Song ngữ**: `en` là bản tiếng Anh đầy đủ của câu: `{ topic, q, opts, explain, why, fig?: { nodes: { id: [nhãn, phụ?] }, arrows: [nhãn | null], caption? } }`. `opts` / `why` cùng thứ tự với bản tiếng Việt; `fig` chỉ chứa chữ, bố cục và icon lấy từ `fig` tiếng Việt. Sửa nội dung một câu thì sửa cả hai bản.
- `fig` là sơ đồ minh hoạ trong phần giải thích: `{ cols: [[id…]…], nodes: { id: [icon, nhãn ≤14, phụ ≤17] }, arrows: [[từ, tới, nhãn?, req|res|hs|fail]], caption? }`. Các hộp xếp theo cột từ trái sang phải, gói tin chạy lần lượt trên mũi tên.
- Thông tin đề (số câu, thời gian, điểm đạt, số đề cố định, các domain và tỉ trọng) ở `window.EXAMS` trong `catalog.js`. Đề số k luôn ra cùng bộ câu (xáo có hạt giống); “Đề ngẫu nhiên” bốc mới mỗi lần.
- Nút **VI / EN** đổi ngôn ngữ cả đề (câu hỏi, đáp án, giải thích, sơ đồ và chữ giao diện của đề) ở trang giới thiệu, lúc đang làm và trang kết quả; bài làm giữ nguyên. Lựa chọn lưu ở `localStorage["htb-exam-lang"]`.
- Khi làm: đánh dấu câu (`F`), câu nhiều đáp án ghi rõ “Chọn 2/3” / “Choose 2/3”. Bài đang làm (cả đề KCNA lẫn đề theo chủ đề) lưu ở `localStorage["htb-exam-run"]`: tải lại trang, đóng tab hay tắt Chrome vẫn bấm **⏯ Làm tiếp** được tới khi hết giờ (đồng hồ vẫn chạy lúc tắt máy). Nộp xong mới xem điểm theo domain, đáp án đúng, giải thích từng lựa chọn và sơ đồ.
- Câu hỏi được lấy từ bộ đề luyện tập tại kcna.vercel.app, dịch sang tiếng Việt, kiểm lại đáp án theo tài liệu Kubernetes / CNCF hiện hành và viết thêm giải thích.

## Thêm một bài

Bài được xếp theo ba cấp trong `catalog.js`: **chủ đề** (`TOPICS`, hiện ở trang đầu `#/`) ⊃ **nhóm bài** (`MODULES`, mỗi nhóm có `topic`) ⊃ **bài** (`LESSONS`). Muốn thêm chủ đề mới: thêm vào `TOPICS` rồi tạo các nhóm bài trỏ `topic` tới nó.

1. Thêm một dòng vào `window.LESSONS` trong `catalog.js`, đặt trong đúng nhóm: `{ id, module, minutes, level, title, summary }`.
2. Tạo file `lessons/<id>.js` (tên file trùng `id`) gọi `htbLesson("<id>", { nodes, stats, steps, quiz })`:

- `nodes`: các hộp trên sơ đồ, toạ độ tâm trong khung 800 × 460.
- `stats`: các ô số liệu phía trên sơ đồ.
- `steps`: mỗi bước có `title`, `text`, `say` (lời giảng cho giọng đọc: viết để nghe, tóm ý `text` và `note`, khoảng 40–85 từ), `note`, `focus` / `dim` / `down` (tô sáng / làm mờ / đang sập),
  `stats` (giá trị ô số liệu), `badges` (nhãn nhỏ trên hộp), `cmd` (các dòng lệnh terminal; dòng bắt đầu `> ` là kết quả in ra, `# ` là chú thích) và `flows`.
- `flows`: danh sách lượt; mỗi lượt là một gói tin `[từ, tới, loại, nhãn]` hoặc mảng các gói chạy cùng lúc.
  Loại: `req`, `res`, `hs` (bắt tay / kiểm tra), `fail`.

Đường nối giữa các hộp được vẽ tự động từ các `flows`.
