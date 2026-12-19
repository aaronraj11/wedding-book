// Colour palettes: options for the wedding's colours.
//
// Stored in the wedding doc as
//   palettes: [{ id, name, note, chosen: bool, colors: [{ id, hex: "#RRGGBB", name }] }]
// Only the colours are kept, never the photo they were picked from (the doc
// has to stay small).
import { uid } from "./utils.js";

export const newColor = (hex, name = "") => ({ id: "pc-" + uid(), hex: normHex(hex) || "#CCCCCC", name });
export const newPalette = (name = "", colors = []) => ({ id: "pl-" + uid(), name, note: "", chosen: false, colors });

export function normHex(s) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(s || "").trim());
  if (!m) return "";
  let h = m[1];
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  return "#" + h.toUpperCase();
}
export const toRgb = (hex) => {
  const h = normHex(hex).slice(1);
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
};
export const toHex = (r, g, b) => "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("").toUpperCase();

export function hsl(hex) {
  const [r, g, b] = toRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const c = max - min;
  let h = 0;
  if (c) {
    if (max === r) h = ((g - b) / c) % 6;
    else if (max === g) h = (b - r) / c + 2;
    else h = (r - g) / c + 4;
    h = (h * 60 + 360) % 360;
  }
  const s = c ? c / (1 - Math.abs(2 * l - 1)) : 0;
  return { h, s, l, c };
}

// light swatches get dark text
export function inkOn(hex) {
  const [r, g, b] = toRgb(hex).map((v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45 ? "#2B2723" : "#FFFFFF";
}

// colour families, in the order they're shown
export const FAMILIES = [
  { key: "blue", label: "Blues & teals" },
  { key: "green", label: "Greens & sage" },
  { key: "orange", label: "Oranges, rust & terracotta" },
  { key: "red", label: "Reds & burgundy" },
  { key: "pink", label: "Pinks, mauves & purples" },
  { key: "yellow", label: "Golds & yellows" },
  { key: "neutral", label: "Neutrals, creams & browns" },
];
export function familyOf(hex) {
  const { h, l, c } = hsl(hex);
  // greys, near-black/white, and pale washed-out tones (champagne, cream) read as neutrals
  if (c < 0.12 || (l > 0.72 && c < 0.4)) return "neutral";
  if (h < 12 || h >= 340) return "red";
  if (h < 42) return l < 0.3 && c < 0.35 ? "neutral" : "orange"; // dark low-chroma orange = brown
  if (h < 68) return "yellow";
  if (h < 165) return "green";
  if (h < 255) return "blue";
  return "pink";
}
// sort a palette dark to light inside each family, families in FAMILIES order
export const famIndex = (hex) => FAMILIES.findIndex((f) => f.key === familyOf(hex));

// ---- picking colours from a photo ------------------------------------------------
// k-means on a downscaled copy; returns up to k colours, biggest cluster first,
// skipping near-duplicates
export function dominant(pixels, k = 6) {
  if (!pixels.length) return [];
  // spread the starting centres through the pixel list (deterministic)
  let cents = Array.from({ length: k }, (_, i) => pixels[Math.floor(((i + 0.5) * pixels.length) / k)].slice());
  let counts = [];
  for (let it = 0; it < 12; it++) {
    const sums = cents.map(() => [0, 0, 0]);
    counts = cents.map(() => 0);
    for (const p of pixels) {
      let best = 0;
      let bd = Infinity;
      for (let j = 0; j < cents.length; j++) {
        const c = cents[j];
        const d = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2;
        if (d < bd) {
          bd = d;
          best = j;
        }
      }
      sums[best][0] += p[0];
      sums[best][1] += p[1];
      sums[best][2] += p[2];
      counts[best]++;
    }
    cents = cents.map((c, j) => (counts[j] ? sums[j].map((s) => s / counts[j]) : c));
  }
  const out = [];
  cents
    .map((c, j) => ({ c, n: counts[j] }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n)
    .forEach(({ c }) => {
      if (!out.some((o) => (o[0] - c[0]) ** 2 + (o[1] - c[1]) ** 2 + (o[2] - c[2]) ** 2 < 900)) out.push(c);
    });
  return out.map((c) => toHex(...c));
}

// a short everyday name for a colour, as a starting point
export function guessName(hex) {
  const { h, l, c } = hsl(hex);
  const fam = familyOf(hex);
  const dark = l < 0.25;
  const light = l > 0.75;
  if (fam === "neutral") {
    if (l > 0.9) return "Ivory";
    if (light) return h > 20 && h < 50 && c > 0.15 ? "Champagne" : "Cream";
    if (l < 0.15) return "Charcoal";
    return h > 10 && h < 45 ? "Mocha" : "Stone";
  }
  const names = {
    blue: dark ? (h > 200 ? "Navy" : "Deep teal") : light ? "Powder blue" : h < 200 ? "Teal" : "Dusty blue",
    green: dark ? "Forest green" : light ? "Mint" : "Sage",
    orange: dark || l < 0.4 ? "Rust" : light ? "Peach" : h < 22 ? "Terracotta" : "Burnt orange",
    red: dark ? "Burgundy" : light ? "Blush" : "Red",
    pink: dark ? "Plum" : light ? "Lavender" : "Mauve",
    yellow: dark ? "Olive gold" : light ? "Butter" : "Mustard",
  };
  return names[fam] || "Colour";
}
