// check-in QR codes: what the guest shows at the door, and reading it back
import qrcode from "qrcode-generator";

// payload is the wedding code and the guest's id, nothing personal: the
// kiosk looks up their latest reply, so the code never goes stale
export const checkinPayload = (wedding, guestId) => `WB:${wedding}:${guestId}`;
export function readPayload(text, wedding) {
  const m = /^WB:([^:]+):(.+)$/.exec((text || "").trim());
  if (!m) return { error: "That isn't a wedding check-in code." };
  if (m[1] !== wedding) return { error: "That code is for a different wedding." };
  return { guestId: m[2] };
}

// QR colours: dark enough on white for any scanner
export const QR_INK = "#3A3632";
export const QR_EYE = "#3F5E4F";

// the code as shapes: n modules square, dots (row, col) outside the three
// corner "eyes", and the eyes' top-left corners
export function qrShapes(text) {
  const q = qrcode(0, "Q");
  q.addData(text);
  q.make();
  const n = q.getModuleCount();
  const eyes = [[0, 0], [0, n - 7], [n - 7, 0]];
  const inEye = (r, c) => eyes.some(([er, ec]) => r >= er && r < er + 7 && c >= ec && c < ec + 7);
  const dots = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c) && !inEye(r, c)) dots.push([r, c]);
  return { n, dots, eyes };
}

// ---- the saved picture: a small pass with the party on it ----
const P = { ivory: "#FAF5F1", card: "#FFFFFF", soft: "#FDFAF7", line: "#EAE0D5", ink: "#443F3A", muted: "#9A8E82", gold: "#BC9459", goldSoft: "#F6EEDF", green: "#6B8E7B", greenSoft: "#E8F1EB" };
const SERIF = "'Cormorant Garamond', Georgia, serif";
const SANS = "Jost, 'Helvetica Neue', Arial, sans-serif";

function rr(x, X, Y, W, H, R) {
  x.beginPath();
  x.moveTo(X + R, Y);
  x.arcTo(X + W, Y, X + W, Y + H, R);
  x.arcTo(X + W, Y + H, X, Y + H, R);
  x.arcTo(X, Y + H, X, Y, R);
  x.arcTo(X, Y, X + W, Y, R);
  x.closePath();
}
function spaced(x, text, cx, y, gap) {
  const chars = [...text];
  const w = chars.reduce((a, ch) => a + x.measureText(ch).width, 0) + gap * (chars.length - 1);
  let at = cx - w / 2;
  x.textAlign = "left";
  for (const ch of chars) {
    x.fillText(ch, at, y);
    at += x.measureText(ch).width + gap;
  }
  x.textAlign = "center";
}
function wrap(x, text, maxW) {
  const out = [];
  let line = "";
  for (const w of String(text).split(/\s+/)) {
    const t = line ? line + " " + w : w;
    if (x.measureText(t).width > maxW && line) {
      out.push(line);
      line = w;
    } else line = t;
  }
  if (line) out.push(line);
  return out;
}
function bloom(x, cx, cy, r) {
  x.save();
  x.translate(cx, cy);
  for (let i = 0; i < 5; i++) {
    x.rotate((Math.PI * 2) / 5);
    x.beginPath();
    x.ellipse(0, -r * 0.62, r * 0.36, r * 0.62, 0, 0, Math.PI * 2);
    x.fillStyle = P.goldSoft;
    x.fill();
    x.strokeStyle = P.gold;
    x.lineWidth = 1.6;
    x.stroke();
  }
  x.beginPath();
  x.arc(0, 0, r * 0.22, 0, Math.PI * 2);
  x.fillStyle = P.gold;
  x.fill();
  x.restore();
}
function leaf(x, px, py, ang, len) {
  x.save();
  x.translate(px, py);
  x.rotate(ang);
  x.beginPath();
  x.moveTo(0, 0);
  x.bezierCurveTo(len * 0.35, -len * 0.34, len * 0.8, -len * 0.22, len, 0);
  x.bezierCurveTo(len * 0.8, len * 0.22, len * 0.35, len * 0.34, 0, 0);
  x.fillStyle = P.greenSoft;
  x.fill();
  x.strokeStyle = P.green;
  x.lineWidth = 1.6;
  x.stroke();
  x.restore();
}
// corner sprig drawn for the top-left; sx/sy mirror it
function sprig(x, ox, oy, sx, sy, s) {
  x.save();
  x.translate(ox, oy);
  x.scale(sx * s, sy * s);
  x.beginPath();
  x.moveTo(6, 120);
  x.bezierCurveTo(10, 60, 50, 14, 130, 8);
  x.strokeStyle = P.green;
  x.lineWidth = 1.6;
  x.stroke();
  [[34, 62, -0.6, 30], [58, 34, -0.9, 26], [92, 16, -0.2, 26], [20, 92, 0.9, 26], [112, 12, 0.4, 20], [12, 110, 1.4, 20]].forEach(([a, b, g, l]) => leaf(x, a, b, g, l));
  bloom(x, 44, 44, 16);
  bloom(x, 78, 24, 11);
  x.restore();
}
function divider(x, cx, y, w) {
  x.strokeStyle = P.gold;
  x.globalAlpha = 0.6;
  x.lineWidth = 1.5;
  x.beginPath();
  x.moveTo(cx - w / 2, y);
  x.lineTo(cx - 40, y);
  x.moveTo(cx + 40, y);
  x.lineTo(cx + w / 2, y);
  x.stroke();
  x.globalAlpha = 1;
  leaf(x, cx - 38, y, Math.PI, 26);
  leaf(x, cx + 38, y, 0, 26);
  bloom(x, cx, y, 16);
}
// the code itself: soft-cornered modules (touching, so scanners read them
// as reliably as plain squares; round dots failed at some sizes) and eyes
export const DOT_R = 0.3;
export function drawQr(x, text, X, Y, size) {
  const { n, dots, eyes } = qrShapes(text);
  const m = size / n;
  x.fillStyle = QR_INK;
  for (const [r, c] of dots) {
    rr(x, X + c * m, Y + r * m, m, m, DOT_R * m);
    x.fill();
  }
  for (const [r, c] of eyes) {
    const ex = X + c * m, ey = Y + r * m;
    x.fillStyle = QR_EYE;
    rr(x, ex, ey, 7 * m, 7 * m, 2.2 * m);
    x.fill();
    x.fillStyle = "#FFFFFF";
    rr(x, ex + m, ey + m, 5 * m, 5 * m, 1.5 * m);
    x.fill();
    x.fillStyle = QR_EYE;
    rr(x, ex + 2 * m, ey + 2 * m, 3 * m, 3 * m, 1 * m);
    x.fill();
  }
}

// ---- text that always fits: shrink, then wrap, then cut with "…" ----
function ellipsize(x, text, maxW) {
  if (x.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && x.measureText(t + "…").width > maxW) t = t.slice(0, -1);
  return t.trimEnd() + "…";
}
// largest size from big down to small where the text fits in maxLines lines
function fitLines(x, text, maxW, weight, family, big, small, maxLines) {
  text = String(text || "").trim();
  for (let size = big; size >= small; size -= 2) {
    x.font = `${weight} ${size}px ${family}`;
    const lines = wrap(x, text, maxW);
    if (lines.length <= maxLines && lines.every((l) => x.measureText(l).width <= maxW)) return { size, lines };
  }
  x.font = `${weight} ${small}px ${family}`;
  const lines = wrap(x, text, maxW).slice(0, maxLines);
  const all = wrap(x, text, maxW);
  if (all.length > maxLines) lines[maxLines - 1] += " …";
  return { size: small, lines: lines.map((l) => ellipsize(x, l, maxW)) };
}
function drawLines(x, block, weight, family, color, cx, y, lh) {
  x.font = `${weight} ${block.size}px ${family}`;
  x.fillStyle = color;
  block.lines.forEach((l, i) => x.fillText(l, cx, y + i * lh));
  return y + (block.lines.length - 1) * lh;
}

const W = 1080, PAD = 60, IN = 120, CW = W - IN * 2;
const MAX_AREA = 12e6; // pixels: comfortably under what phones will save
const NOTE_LINES = 6;

// Draws the pass content from the top and returns where it ends. Run once on
// a scratch canvas to measure, then again for real with the final height.
function paint(x, text, d, H) {
  x.textAlign = "center";
  x.textBaseline = "alphabetic";
  if (H) {
    x.fillStyle = P.ivory;
    x.fillRect(0, 0, W, H);
    x.fillStyle = P.card;
    rr(x, PAD, PAD, W - PAD * 2, H - PAD * 2, 36);
    x.fill();
    x.strokeStyle = P.line;
    x.lineWidth = 2;
    x.stroke();
    x.strokeStyle = P.gold;
    x.globalAlpha = 0.45;
    rr(x, PAD + 16, PAD + 16, W - PAD * 2 - 32, H - PAD * 2 - 32, 26);
    x.stroke();
    x.globalAlpha = 1;
    sprig(x, PAD + 18, PAD + 18, 1, 1, 1.15);
    sprig(x, W - PAD - 18, PAD + 18, -1, 1, 1.15);
    sprig(x, PAD + 18, H - PAD - 18, 1, -1, 1.15);
    sprig(x, W - PAD - 18, H - PAD - 18, -1, -1, 1.15);
  }
  // heading
  let y = 210;
  x.fillStyle = P.gold;
  x.font = `500 26px ${SANS}`;
  spaced(x, "THE WEDDING OF", W / 2, y, 7);
  const couple = fitLines(x, d.couple || "Our Wedding", CW, 600, SERIF, 76, 50, 2);
  y += couple.size + 4;
  y = drawLines(x, couple, 600, SERIF, P.ink, W / 2, y, couple.size * 1.08);
  for (const t of [d.when, d.venue]) {
    if (!t) continue;
    const b = fitLines(x, t, CW, 400, SANS, 30, 24, 2);
    y += 48;
    y = drawLines(x, b, 400, SANS, P.muted, W / 2, y, 40);
  }
  y += 52;
  divider(x, W / 2, y, 560);
  // the code
  y += 46;
  const QS = 470, qx = (W - QS) / 2;
  x.fillStyle = "#FFFFFF";
  rr(x, qx - 34, y, QS + 68, QS + 68, 28);
  x.fill();
  x.strokeStyle = P.line;
  x.lineWidth = 2;
  x.stroke();
  drawQr(x, text, qx, y + 34, QS);
  y += QS + 68;
  // who it's for
  const guest = fitLines(x, d.guest || "", CW, 600, SERIF, 58, 40, 2);
  y += 20 + guest.size;
  y = drawLines(x, guest, 600, SERIF, P.ink, W / 2, y, guest.size * 1.1);
  // everyone coming: one column for a small party, two for a big one
  const rows = d.rows || [];
  if (rows.length) {
    const two = rows.length > 8;
    const cols = two ? 2 : 1;
    const perCol = Math.ceil(rows.length / cols);
    const rowH = two ? 84 : 62;
    const top = y + 30, bh = perCol * rowH + 26;
    x.fillStyle = P.soft;
    rr(x, IN, top, CW, bh, 20);
    x.fill();
    x.strokeStyle = P.line;
    x.lineWidth = 2;
    x.stroke();
    if (two) {
      x.beginPath();
      x.moveTo(W / 2, top + 20);
      x.lineTo(W / 2, top + bh - 20);
      x.stroke();
    }
    const cw = CW / cols;
    rows.forEach((r, i) => {
      const col = two ? Math.floor(i / perCol) : 0, k = two ? i % perCol : i;
      const cx0 = IN + col * cw;
      const ry = top + 13 + k * rowH;
      if (k) {
        x.strokeStyle = P.line;
        x.lineWidth = 1.5;
        x.beginPath();
        x.moveTo(cx0 + 28, ry);
        x.lineTo(cx0 + cw - 28, ry);
        x.stroke();
      }
      const tone = r.tone === "green" ? P.green : r.tone === "gold" ? P.gold : P.muted;
      x.textAlign = "left";
      if (two) {
        // name on top, meal underneath
        x.font = `500 29px ${SANS}`;
        x.fillStyle = P.ink;
        x.fillText(ellipsize(x, r.name, cw - 56), cx0 + 28, ry + 38);
        x.font = `600 23px ${SANS}`;
        x.fillStyle = tone;
        x.fillText(ellipsize(x, r.pref, cw - 56), cx0 + 28, ry + 70);
      } else {
        x.font = `600 28px ${SANS}`;
        const pw = x.measureText(r.pref).width;
        x.textAlign = "right";
        x.fillStyle = tone;
        x.fillText(r.pref, cx0 + cw - 32, ry + 43);
        x.textAlign = "left";
        x.font = `500 32px ${SANS}`;
        x.fillStyle = P.ink;
        x.fillText(ellipsize(x, r.name, cw - 64 - pw - 24), cx0 + 32, ry + 43);
      }
      x.textAlign = "center";
    });
    y = top + bh;
  }
  if (d.notes) {
    x.font = `400 30px ${SANS}`;
    const all = wrap(x, `Notes: ${String(d.notes).replace(/\s+/g, " ").trim()}`, CW - 40);
    const lines = all.slice(0, NOTE_LINES).map((l) => ellipsize(x, l, CW - 40));
    if (all.length > NOTE_LINES) lines[NOTE_LINES - 1] = ellipsize(x, lines[NOTE_LINES - 1] + " …", CW - 40);
    x.fillStyle = P.muted;
    y += 24;
    lines.forEach((l) => {
      y += 40;
      x.fillText(l, W / 2, y);
    });
  }
  if (H) {
    x.fillStyle = P.muted;
    x.font = `500 24px ${SANS}`;
    spaced(x, "SHOW THIS AT CHECK-IN", W / 2, H - PAD - 90, 5);
  }
  return y;
}

// d: { couple, when, venue, guest, rows: [{ name, pref, tone }], notes }
export async function qrCanvas(text, d) {
  try {
    await Promise.all([document.fonts.load(`600 80px ${SERIF}`), document.fonts.load(`400 30px ${SANS}`), document.fonts.load(`600 30px ${SANS}`)]);
  } catch (e) {
    /* fall back to system fonts */
  }
  const scratch = document.createElement("canvas");
  scratch.width = scratch.height = 1;
  const H = Math.ceil(paint(scratch.getContext("2d"), text, d, 0)) + 260;
  // a very large party still saves: draw smaller rather than fail
  const s = Math.min(1, Math.sqrt(MAX_AREA / (W * H)));
  const cv = document.createElement("canvas");
  cv.width = Math.round(W * s);
  cv.height = Math.round(H * s);
  const x = cv.getContext("2d");
  x.scale(s, s);
  paint(x, text, d, H);
  return cv;
}
export const qrPng = async (text, d) => (await qrCanvas(text, d)).toDataURL("image/png");
export const qrBlob = async (text, d) => {
  const cv = await qrCanvas(text, d);
  return new Promise((res) => cv.toBlob(res, "image/png"));
};
