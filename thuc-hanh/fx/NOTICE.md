# Ghi công

Các sprite sheet trong thư mục này (`goi-set.png`, `set-lan.png`, `sam-no.png`) được xuất từ thư viện
**pixelfx** (https://github.com/patch-gg/pixelfx, bản 0.3.1) bằng `node tools/act.mjs <id> --sheet`, từ các hiệu ứng
`moves/lightning-call`, `lightning/chain-lightning` và `lightning/thunderclap`.

`pixelfx.js` là bản đóng gói mã nguồn pixelfx (lõi `src/core` và 8 chiêu `lightning/thunderclap`, `moves/lightning-call`,
`arcane/arcane-missiles`, `melee/sword-slash`, `melee/double-slash`, `moves/sword-combo`, `moves/dash-strike`,
`fire/fire-ring`) thành một file script thường, do `dong-goi.mjs` sinh ra, dùng cho Đấu trường (`thuc-hanh/dau-truong.js`).
Mã không bị sửa, chỉ đổi cách nạp module. Đóng gói lại: `node thuc-hanh/fx/dong-goi.mjs <bản-clone-pixelfx>`.

pixelfx dùng giấy phép MIT:

> MIT License
>
> Copyright (c) 2026 Patch
> Copyright (c) 2026 Hugo Duprez
>
> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
> documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
> rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit
> persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the
> Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
> WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
> COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
> OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

Theo NOTICE của pixelfx, một phần mã của họ phỏng theo hiệu ứng mã nguồn mở của Sprite Fusion
(Copyright (c) 2026 Hugo Duprez, MIT) và cách diễn chiêu của Hollow Crown
(https://github.com/rehan-remade/hollow-crown, Copyright (c) 2026 rehan-remade, MIT).

Xuất lại: trong bản clone pixelfx chạy `node tools/act.mjs <id> --sheet`, chép `records/act/<id>.sheet.png` vào đây
với tên tương ứng và cập nhật `sheets.js` theo `records/act/<id>.sheet.json`.
