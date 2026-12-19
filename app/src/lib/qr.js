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
// the code itself: round dots and soft-cornered eyes
export function drawQr(x, text, X, Y, size) {
  const { n, dots, eyes } = qrShapes(text);
  const m = size / n;
  x.fillStyle = QR_INK;
  for (const [r, c] of dots) {
    x.beginPath();
    x.arc(X + (c + 0.5) * m, Y + (r + 0.5) * m, m * 0.46, 0, Math.PI * 2);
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

// d: { couple, when, venue, guest, rows: [{ name, pref, tone }], notes }
export async function qrCanvas(text, d) {
  try {
    await Promise.all([document.fonts.load(`600 80px ${SERIF}`), document.fonts.load(`400 30px ${SANS}`), document.fonts.load(`600 30px ${SANS}`)]);
  } catch (e) {
    /* fall back to system fonts */
  }
  const W = 1080, PAD = 60, IN = 120;
  const cv = document.createElement("canvas");
  let x = cv.getContext("2d");
  x.font = `400 30px ${SANS}`;
  const notes = d.notes ? wrap(x, `Notes: ${d.notes}`, W - IN * 2 - 40) : [];
  const rows = d.rows || [];
  // content ends below the party box and notes; leave the corner sprigs and
  // the footer their own space underneath
  const end = 1128 + (rows.length ? 14 + rows.length * 62 + 26 : 0) + (notes.length ? 24 + notes.length * 40 : 0);
  const H = end + 260;
  cv.width = W;
  cv.height = H;
  x = cv.getContext("2d");
  x.textAlign = "center";
  x.textBaseline = "alphabetic";
  // backdrop and card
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
  // heading
  let y = 210;
  x.fillStyle = P.gold;
  x.font = `500 26px ${SANS}`;
  spaced(x, "THE WEDDING OF", W / 2, y, 7);
  y += 80;
  x.fillStyle = P.ink;
  x.font = `600 76px ${SERIF}`;
  x.fillText(d.couple || "Our Wedding", W / 2, y, W - IN * 2);
  y += 56;
  x.fillStyle = P.muted;
  x.font = `400 30px ${SANS}`;
  if (d.when) x.fillText(d.when, W / 2, y, W - IN * 2);
  y += 44;
  if (d.venue) x.fillText(d.venue, W / 2, y, W - IN * 2);
  y += 48;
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
  y += QS + 68 + 76;
  // who it's for
  x.fillStyle = P.ink;
  x.font = `600 58px ${SERIF}`;
  x.fillText(d.guest || "", W / 2, y, W - IN * 2);
  y += 30;
  if (rows.length) {
    const top = y + 14, bw = W - IN * 2, bh = rows.length * 62 + 26;
    x.fillStyle = P.soft;
    rr(x, IN, top, bw, bh, 20);
    x.fill();
    x.strokeStyle = P.line;
    x.stroke();
    rows.forEach((r, i) => {
      const ry = top + 56 + i * 62;
      if (i) {
        x.strokeStyle = P.line;
        x.lineWidth = 1.5;
        x.beginPath();
        x.moveTo(IN + 28, ry - 40);
        x.lineTo(IN + bw - 28, ry - 40);
        x.stroke();
      }
      x.textAlign = "left";
      x.fillStyle = P.ink;
      x.font = `500 32px ${SANS}`;
      x.fillText(r.name, IN + 32, ry, bw * 0.6);
      x.textAlign = "right";
      x.font = `600 28px ${SANS}`;
      x.fillStyle = r.tone === "green" ? P.green : r.tone === "gold" ? P.gold : P.muted;
      x.fillText(r.pref, IN + bw - 32, ry);
      x.textAlign = "center";
    });
    y = top + bh;
  }
  if (notes.length) {
    y += 24;
    x.fillStyle = P.muted;
    x.font = `400 30px ${SANS}`;
    notes.forEach((l) => {
      y += 40;
      x.fillText(l, W / 2, y);
    });
  }
  x.fillStyle = P.muted;
  x.font = `500 24px ${SANS}`;
  spaced(x, "SHOW THIS AT CHECK-IN", W / 2, H - PAD - 90, 5);
  return cv;
}
export const qrPng = async (text, d) => (await qrCanvas(text, d)).toDataURL("image/png");
export const qrBlob = async (text, d) => {
  const cv = await qrCanvas(text, d);
  return new Promise((res) => cv.toBlob(res, "image/png"));
};
