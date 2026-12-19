// check-in QR codes: what the guest shows at the door, and reading it back
import qrcode from "qrcode-generator";

// payload is the wedding code and the guest's id, nothing personal
export const checkinPayload = (wedding, guestId) => `WB:${wedding}:${guestId}`;
export function readPayload(text, wedding) {
  const m = /^WB:([^:]+):(.+)$/.exec((text || "").trim());
  if (!m) return { error: "That isn't a wedding check-in code." };
  if (m[1] !== wedding) return { error: "That code is for a different wedding." };
  return { guestId: m[2] };
}

// square grid of dark modules
export function qrMatrix(text) {
  const q = qrcode(0, "M");
  q.addData(text);
  q.make();
  const n = q.getModuleCount();
  return { n, dark: (r, c) => q.isDark(r, c) };
}

// one SVG path for all dark modules (scales crisply)
export function qrPath(text) {
  const { n, dark } = qrMatrix(text);
  let d = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (dark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  return { n, d };
}

// a shareable PNG: the code with the couple's names and the guest's name under it
export function qrCanvas(text, { title = "", name = "", note = "" } = {}) {
  const { n, dark } = qrMatrix(text);
  const cell = 12, quiet = 4, W = (n + quiet * 2) * cell, H = W + 150;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const x = cv.getContext("2d");
  x.fillStyle = "#fff";
  x.fillRect(0, 0, W, H);
  x.fillStyle = "#1f1d1b";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (dark(r, c)) x.fillRect((c + quiet) * cell, (r + quiet) * cell, cell, cell);
  x.textAlign = "center";
  x.font = "600 34px Georgia, serif";
  x.fillText(name, W / 2, W + 30, W - 40);
  x.font = "24px Georgia, serif";
  x.fillStyle = "#8a7a66";
  x.fillText(title, W / 2, W + 72, W - 40);
  x.font = "20px sans-serif";
  x.fillText(note, W / 2, W + 110, W - 40);
  return cv;
}
export const qrPng = (text, opts) => qrCanvas(text, opts).toDataURL("image/png");
export const qrBlob = (text, opts) => new Promise((res) => qrCanvas(text, opts).toBlob(res, "image/png"));
