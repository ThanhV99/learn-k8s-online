#!/usr/bin/env node
/* Đóng gói pixelfx (ES module) thành một file script thường (thuc-hanh/fx/pixelfx.js) để chạy được cả khi mở bằng file://.
   Không cần npm hay mạng: một bộ đóng gói tối giản chỉ hiểu đúng các dạng import/export mà pixelfx dùng
   (import {a, b as c} from, import * as X from, export function/const/let/class, export {a, b as c}, export {…} from, export * from).
   Gặp dạng khác thì dừng và báo lỗi, không đoán.

   Dùng:  node thuc-hanh/fx/dong-goi.mjs <đường-dẫn-tới-bản-clone-pixelfx>
   Ra:    thuc-hanh/fx/pixelfx.js, đặt window.PIXELFX = { ...lõi, FX: { "<nhóm>/<tên>": module } }.
   Muốn thêm chiêu: thêm id vào FX_IDS rồi chạy lại. */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve, relative, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const FX_IDS = [
  "lightning/thunderclap", "moves/lightning-call", "arcane/arcane-missiles",
  "melee/sword-slash", "melee/double-slash", "moves/sword-combo", "moves/dash-strike", "fire/fire-ring",
];

const root = resolve(process.argv[2] || "../pixelfx");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
if (pkg.name !== "pixelfx") throw new Error(`${root} không phải bản clone pixelfx`);
const SRC = join(root, "src");
const out = join(dirname(fileURLToPath(import.meta.url)), "pixelfx.js");

const mods = new Map();
const nsOf = new Map();          // đường dẫn → namespace thật (Node import) để biết chính xác các tên được xuất
const reexported = tail => tail.flatMap(t => [...t.matchAll(/__def\(__ex, "([\w$]+)"/g)].map(m => m[1]))
  .concat(tail.some(t => t.startsWith("__star")) ? STAR_NAMES : []);
let STAR_NAMES = [];          // đường dẫn tuyệt đối → { id, code }
const idOf = file => relative(SRC, file).replace(/\\/g, "/");

function load(file) {
  if (mods.has(file)) return;
  mods.set(file, null);          // đánh dấu đang xử lý (chống lặp vô hạn)
  let src = readFileSync(file, "utf8");
  const exportsList = [];        // [tên xuất, tên cục bộ]
  const tail = [];               // dòng chạy cuối module (re-export)
  const dep = spec => {
    if (!spec.startsWith(".")) throw new Error(`${idOf(file)}: chỉ hỗ trợ import tương đối, gặp "${spec}"`);
    const f = resolve(dirname(file), spec);
    load(f);
    return JSON.stringify(idOf(f));
  };
  const names = list => list.split(",").map(s => s.trim()).filter(Boolean).map(s => {
    const m = s.match(/^([\w$]+)(?:\s+as\s+([\w$]+))?$/);
    if (!m) throw new Error(`${idOf(file)}: không hiểu "${s}"`);
    return [m[1], m[2] || m[1]];
  });
  let n = 0;
  // import { a, b as c } from "x";  (có thể nhiều dòng)
  src = src.replace(/^import\s*\{([^}]*)\}\s*from\s*["']([^"']+)["'];?/gm, (_, list, spec) =>
    `const { ${names(list).map(([a, b]) => (a === b ? a : `${a}: ${b}`)).join(", ")} } = __req(${dep(spec)});`);
  // import * as X from "x";
  src = src.replace(/^import\s*\*\s*as\s+([\w$]+)\s+from\s*["']([^"']+)["'];?/gm, (_, X, spec) => `const ${X} = __req(${dep(spec)});`);
  // export * from "x";
  src = src.replace(/^export\s*\*\s*from\s*["']([^"']+)["'];?/gm, (_, spec) => {
    const f = resolve(dirname(file), spec);
    STAR_NAMES = STAR_NAMES.concat(Object.keys(nsOf.get(f) || {}));
    tail.push(`__star(__ex, __req(${dep(spec)}));`);
    return "";
  });
  // export { a, b as c } from "x";
  src = src.replace(/^export\s*\{([^}]*)\}\s*from\s*["']([^"']+)["'];?/gm, (_, list, spec) => {
    const v = `__r${n++}`;
    tail.push(`const ${v} = __req(${dep(spec)});` + names(list).map(([a, b]) => `__def(__ex, ${JSON.stringify(b)}, () => ${v}.${a});`).join(""));
    return "";
  });
  // export { a, b as c };
  src = src.replace(/^export\s*\{([^}]*)\};?/gm, (_, list) => { names(list).forEach(([a, b]) => exportsList.push([b, a])); return ""; });
  // export function / class / const / let: bỏ chữ export; tên xuất lấy từ chính Node (import thật module, xem bên dưới)
  src = src.replace(/^export\s+(?=(?:async\s+)?function\b|class\b|const\b|let\b|var\b)/gm, "");
  const handled = new Set([...exportsList.map(([ex]) => ex), ...reexported(tail)]);
  for (const k of Object.keys(nsOf.get(file))) if (!handled.has(k)) exportsList.push([k, k]);
  if (/^\s*(import|export)\b/m.test(src)) {
    const line = src.split("\n").find(l => /^\s*(import|export)\b/.test(l));
    throw new Error(`${idOf(file)}: còn câu import/export chưa xử lý: ${line.trim()}`);
  }
  const defs = exportsList.map(([ex, local]) => `__def(__ex, ${JSON.stringify(ex)}, () => ${local});`).join("");
  mods.set(file, { id: idOf(file), code: `${defs}\n${src}\n${tail.join("\n")}` });
}

const fxFiles = FX_IDS.map(id => join(SRC, "fx", id + ".js"));
// nạp thật mọi module bằng Node trước để có danh sách tên xuất chính xác (pixelfx không dùng API riêng của Node)
async function scan(file) {
  if (nsOf.has(file)) return;
  nsOf.set(file, await import(pathToFileURL(file).href));
  const src = readFileSync(file, "utf8");
  for (const m of src.matchAll(/^(?:import|export)\b[^;]*?from\s*["'](\.[^"']+)["']/gms)) await scan(resolve(dirname(file), m[1]));
}
await scan(join(SRC, "core", "index.js"));
for (const f of fxFiles) await scan(f);
load(join(SRC, "core", "index.js"));
fxFiles.forEach(load);

const body = [...mods.values()].map(m => `__mods[${JSON.stringify(m.id)}] = function (__ex) {\n${m.code}\n};`).join("\n");
const banner = `/* pixelfx ${pkg.version} (github.com/patch-gg/pixelfx) — MIT License, Copyright (c) 2026 Patch, Copyright (c) 2026 Hugo Duprez.
   Xem thuc-hanh/fx/NOTICE.md. File sinh tự động bởi thuc-hanh/fx/dong-goi.mjs từ ${mods.size} module, đừng sửa tay.
   Chiêu có trong gói: ${FX_IDS.join(", ")}. */`;
writeFileSync(out, `${banner}
(() => {
"use strict";
const __mods = {}, __cache = {};
const __def = (o, k, get) => Object.defineProperty(o, k, { get, enumerable: true, configurable: true });
const __star = (o, m) => { for (const k of Object.keys(m)) if (k !== "default" && !(k in o)) __def(o, k, () => m[k]); };
function __req(id) {
  if (__cache[id]) return __cache[id];
  const ex = (__cache[id] = {});
  __mods[id](ex);
  return ex;
}
${body}
window.PIXELFX = Object.assign({}, __req("core/index.js"), { FX: {
${FX_IDS.map(id => `  ${JSON.stringify(id)}: __req(${JSON.stringify("fx/" + id + ".js")}),`).join("\n")}
} });
})();
`);
console.log(`${out}: ${mods.size} module, ${(readFileSync(out).length / 1024).toFixed(0)} KB`);
