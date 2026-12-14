// v12：按真实卡片范围 (4..345, 0..155) 重建背景，均匀缩放 350x155@4x
const sharp = require("sharp");
const fs = require("fs");

const REF = "C:/Users/Administrator/.workbuddy/clipboard-images/clipboard-2026-12-12T02-33-22-404Z-dbcee0e9.png";
const S = 4;
const OUTW = 350, OUTH = 155;
const X0 = 4, X1 = 345, Y0 = 0, Y1 = 155;
const CW = X1 - X0 + 1, CH = Y1 - Y0 + 1;   // 342 x 156
const CAR = { x: 192, y: 43, w: 134 };      // 卡片坐标

function kernel(sigma) {
  const r = Math.max(1, Math.ceil(sigma * 3));
  const k = new Float32Array(r * 2 + 1);
  let s = 0;
  for (let i = -r; i <= r; i++) { const v = Math.exp(-(i * i) / (2 * sigma * sigma)); k[i + r] = v; s += v; }
  for (let i = 0; i < k.length; i++) k[i] /= s;
  return { k, r };
}
function blurF(src, w, h, sigma) {
  const { k, r } = kernel(sigma);
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0;
    for (let i = -r; i <= r; i++) s += src[y * w + Math.min(w - 1, Math.max(0, x + i))] * k[i + r];
    tmp[y * w + x] = s;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0;
    for (let i = -r; i <= r; i++) s += tmp[Math.min(h - 1, Math.max(0, y + i)) * w + x] * k[i + r];
    out[y * w + x] = s;
  }
  return out;
}

(async () => {
  const { data, info } = await sharp(REF).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;
  const gray = Buffer.alloc(W * H * 3);
  for (let i = 0; i < W * H; i++) {
    const v = Math.round((data[i * 3] * 299 + data[i * 3 + 1] * 587 + data[i * 3 + 2] * 114) / 1000);
    gray[i * 3] = v; gray[i * 3 + 1] = v; gray[i * 3 + 2] = v;
  }
  const dn = await sharp(gray, { raw: { width: W, height: H, channels: 3 } }).blur(0.65).raw().toBuffer();
  const G = (x, y) => dn[(y * W + x) * 3];
  const bSmall = await sharp(dn, { raw: { width: W, height: H, channels: 3 } }).blur(2.4).raw().toBuffer();
  const BS = (x, y) => bSmall[(y * W + x) * 3];

  // 车体 alpha 掩膜
  const carMeta = await sharp("assets/widget-car.png").metadata();
  const carH = Math.round(CAR.w * carMeta.height / carMeta.width);
  const carMask = await sharp("assets/widget-car.png")
    .resize(CAR.w, carH, { fit: "fill" }).ensureAlpha()
    .extractChannel("alpha").raw().toBuffer();
  let carA = new Uint8Array(CW * CH);
  for (let y = 0; y < carH; y++) for (let x = 0; x < CAR.w; x++) {
    const cx = CAR.x - X0 + x, cy = CAR.y + y;
    if (cx < 0 || cy < 0 || cx >= CW || cy >= CH) continue;
    if (carMask[y * CAR.w + x] > 8) carA[cy * CW + cx] = 1;
  }
  for (let p = 0; p < 3; p++) {
    const t = new Uint8Array(CW * CH);
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
      let m = 0;
      for (let dy = -1; dy <= 1 && !m; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < CW && ny < CH && carA[ny * CW + nx]) { m = 1; break; }
      }
      t[y * CW + x] = m;
    }
    carA = t;
  }
  const inCarBox = (x, y) => x > CAR.x - X0 - 8 && x < CAR.x - X0 + CAR.w + 10 && y > CAR.y - 10 && y < CAR.y + carH + 16;

  const maskBase = new Uint8Array(CW * CH);
  const maskStar = new Uint8Array(CW * CH);
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
    const i = y * CW + x;
    let m = false;
    if (inCarBox(x, y) || carA[i]) m = true;
    if (y >= 2 && y <= 36 && x >= 14 && x < 200) m = true;   // 标题
    if (y > 36 && y <= 66 && x >= 14 && x < 160) m = true;    // 里程行
    if (y >= 100 && y <= 120 && x > 198) m = true;        // 同步文字
    // 图标行：只遮亮像素（图标笔画/分隔线），保留暗底，避免底部被拉亮
    if (y >= 112) {
      const gg2 = G(x + X0, y + Y0);
      if (gg2 > 32 || (gg2 - BS(x + X0, y + Y0)) > 5) m = true;
    }
    const R = 16;
    if ((x < R || x > CW - R) && (y < R || y > CH - R)) m = true;  // 四角圆弧
    if ((G(x + X0, y + Y0) - BS(x + X0, y + Y0)) > 85) m = true;
    maskBase[i] = m ? 1 : 0;
    maskStar[i] = m ? 1 : 0;
  }

  const img = new Float32Array(CW * CH), kn = new Float32Array(CW * CH);
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
    const i = y * CW + x;
    img[i] = G(x + X0, y + Y0);
    kn[i] = maskBase[i] ? 0 : 1;
  }
  const prod = new Float32Array(CW * CH);
  for (let i = 0; i < CW * CH; i++) prod[i] = img[i] * kn[i];
  const num = blurF(prod, CW, CH, 24), den = blurF(kn, CW, CH, 24);
  const numC = blurF(prod, CW, CH, 80), denC = blurF(kn, CW, CH, 80);

  const low = new Float32Array(CW * CH);
  for (let i = 0; i < CW * CH; i++) {
    low[i] = den[i] > 0.02 ? num[i] / den[i] : (denC[i] > 0.002 ? numC[i] / denC[i] : 0);
  }

  const lowBuf = Buffer.alloc(CW * CH * 3);
  for (let i = 0; i < CW * CH; i++) {
    const v = Math.max(0, Math.min(255, Math.round(low[i])));
    lowBuf[i * 3] = v; lowBuf[i * 3 + 1] = v; lowBuf[i * 3 + 2] = v;
  }
  const sBuf = Buffer.alloc(CW * CH * 3);
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
    const i = y * CW + x;
    let v = 0;
    if (!maskStar[i]) {
      const gg = G(x + X0, y + Y0);
      const hp = gg - BS(x + X0, y + Y0);
      v = (hp > 4 && gg < 108) ? Math.min(150, (hp - 4) * 5.9) : 0;
    }
    sBuf[i * 3] = v; sBuf[i * 3 + 1] = v; sBuf[i * 3 + 2] = v;
  }

  const w2 = OUTW * S, h2 = OUTH * S;
  const bw = CW * S, bh = CH * S;
  const baseUp = await sharp(lowBuf, { raw: { width: CW, height: CH, channels: 3 } })
    .resize(bw, bh, { kernel: "lanczos3" }).raw().toBuffer();
  const starUp = await sharp(sBuf, { raw: { width: CW, height: CH, channels: 3 } })
    .resize(bw, bh, { kernel: "lanczos3" }).raw().toBuffer();

  const out = Buffer.alloc(w2 * h2 * 3);
  for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) {
    const sx = Math.min(bw - 1, x), sy = Math.min(bh - 1, y);
    const si = (sy * bw + sx) * 3, di = (y * w2 + x) * 3;
    const a = starUp[si] / 255 * 0.8;
    const b = baseUp[si];
    const v = Math.min(255, Math.round(b + (255 - b) * a));
    out[di] = v; out[di + 1] = v; out[di + 2] = v;
  }

  const r = 16 * S;
  const svgMask = Buffer.from(`<svg width="${w2}" height="${h2}"><rect width="${w2}" height="${h2}" rx="${r}" ry="${r}" fill="#fff"/></svg>`);
  const rounded = await sharp(out, { raw: { width: w2, height: h2, channels: 3 } })
    .composite([{ input: svgMask, blend: "dest-in" }]).png().toBuffer();
  await sharp({ create: { width: w2, height: h2, channels: 4, background: "#00000000" } })
    .composite([{ input: rounded, left: 0, top: 0 }])
    .png({ compressionLevel: 9 }).toFile("assets/widget-bg.png");

  // 数值校验：与参考图（卡片区）做 6x8 网格对比
  const fin = await sharp("assets/widget-bg.png").removeAlpha().greyscale()
    .resize(CW, CH, { kernel: "lanczos3" }).raw().toBuffer();
  console.log("cell diff (ref/syn):");
  for (let gy = 0; gy < 8; gy++) {
    const row = [];
    for (let gx = 0; gx < 6; gx++) {
      const ax = Math.floor(gx * CW / 6) + 6, bx = Math.floor((gx + 1) * CW / 6) - 6;
      const ay = Math.floor(gy * CH / 8) + 4, by = Math.floor((gy + 1) * CH / 8) - 4;
      let sr = 0, ss = 0, n = 0;
      for (let y = ay; y < by; y++) for (let x = ax; x < bx; x++) { sr += G(x + X0, y + Y0); ss += fin[y * CW + x]; n++; }
      row.push((sr / n).toFixed(0) + "/" + (ss / n).toFixed(0));
    }
    console.log("  " + row.join("  "));
  }
  console.log("bg", (fs.statSync("assets/widget-bg.png").size / 1024 | 0) + "KB", "car", CAR.w + "x" + carH);
})();
