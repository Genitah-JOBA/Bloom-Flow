// Génère la marque BloomFlow « OO » : deux octogones entrelacés + trois pixels.
// Une seule géométrie pour le logo, l'icône, le favicon et les fichiers de la charte.
// Usage : node scripts/brand-mark.mjs   (réécrit les SVG de public/brand, docs et src/app/icon.svg)
import { writeFileSync } from "node:fs";

/** Géométrie dans un repère 38 × 24. */
export const MARK = {
  viewBox: "0 0 38 24",
  stroke: 2,
  apothem: 9, // demi-largeur de l'octogone, au milieu du trait
  c1: [10.5, 12.5],
  c2: [23, 12.5],
  // [x, y, côté, couleur : "a" = 1er anneau, "b" = 2nd anneau]
  pixels: [
    [32.65, 0.55, 1.9, "b"],
    [35.45, 3.75, 1.5, "a"],
    [34.25, 6.25, 1.5, "b"],
  ],
};

const T = Math.tan(Math.PI / 8);
const f = (n) => Number(n.toFixed(2));

/** Les 8 sommets d'un octogone à côtés plats (haut, bas, gauche, droite). */
export function octagon([cx, cy], a = MARK.apothem) {
  const t = a * T;
  return [
    [cx - t, cy - a], [cx + t, cy - a], [cx + a, cy - t], [cx + a, cy + t],
    [cx + t, cy + a], [cx - t, cy + a], [cx - a, cy + t], [cx - a, cy - t],
  ].map(([x, y]) => [f(x), f(y)]);
}

export function paths() {
  const p1 = octagon(MARK.c1);
  const p2 = octagon(MARK.c2);
  const poly = (pts) => "M" + pts.map((p) => p.join(" ")).join("L") + "Z";
  // Entrelacement : le 2nd anneau passe dessus en haut ; le 1er repasse dessus en bas
  // (on redessine le quart inférieur droit du 1er anneau, du milieu du côté droit au sommet bas).
  const [cx, cy] = MARK.c1;
  const over = `M${f(cx + MARK.apothem)} ${f(cy)}L${p1[3].join(" ")}L${p1[4].join(" ")}L${p1[5].join(" ")}`;
  return { ring1: poly(p1), ring2: poly(p2), over };
}

/** Éléments SVG de la marque, couleurs données. */
export function markElements(colorA, colorB, { pixelsOn = true } = {}) {
  const { ring1, ring2, over } = paths();
  const s = `fill="none" stroke-width="${MARK.stroke}" stroke-linejoin="miter"`;
  const px = pixelsOn
    ? MARK.pixels.map(([x, y, w, c]) => `<rect x="${x}" y="${y}" width="${w}" height="${w}" fill="${c === "a" ? colorA : colorB}"/>`).join("")
    : "";
  return `<path d="${ring1}" ${s} stroke="${colorA}"/><path d="${ring2}" ${s} stroke="${colorB}"/><path d="${over}" ${s} stroke="${colorA}"/>${px}`;
}

/** Fond de l'icône : octogone aux coins coupés à 20 %. */
export const ICON_BG = "M13 0H51L64 13V51L51 64H13L0 51V13Z";
export const ICON_MARK_TRANSFORM = "translate(8.6 16.6) scale(1.25)";

export function iconSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path d="${ICON_BG}" fill="#1f130e"/><g transform="${ICON_MARK_TRANSFORM}">${markElements("#f4ebdd", "#d9a066")}</g></svg>\n`;
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, "/")}` || process.argv[1]?.endsWith("brand-mark.mjs")) {
  const light = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${MARK.viewBox}">${markElements("#4a2c1d", "#9a5f2e")}</svg>\n`;
  const dark = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${MARK.viewBox}">${markElements("#f4ebdd", "#d9a066")}</svg>\n`;
  for (const dir of ["public/brand", "docs/charte-graphique/logos"]) {
    writeFileSync(`${dir}/bloomflow-anneaux-fond-clair.svg`, light);
    writeFileSync(`${dir}/bloomflow-anneaux-fond-sombre.svg`, dark);
    writeFileSync(`${dir}/bloomflow-icone.svg`, iconSvg());
  }
  writeFileSync("src/app/icon.svg", iconSvg());
  console.log(JSON.stringify(paths(), null, 1));
}
