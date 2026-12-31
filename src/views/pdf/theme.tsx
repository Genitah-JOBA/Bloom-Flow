import "server-only";
import path from "node:path";
import { Font, Path, Svg } from "@react-pdf/renderer";

/**
 * Thème commun des PDF BloomFlow (charte graphique) : polices, couleurs, monogramme.
 * Les polices sont des .woff (react-pdf ne lit pas le woff2), copiées dans ./fonts (licence SIL OFL).
 */

const FONTS = path.join(process.cwd(), "src/views/pdf/fonts");
let registered = false;
export function registerFonts() {
  if (registered) return;
  Font.register({
    family: "Inter",
    fonts: [
      { src: path.join(FONTS, "inter-latin-400-normal.woff"), fontWeight: 400 },
      { src: path.join(FONTS, "inter-latin-600-normal.woff"), fontWeight: 600 },
      { src: path.join(FONTS, "inter-latin-700-normal.woff"), fontWeight: 700 },
    ],
  });
  Font.register({ family: "Baskerville", src: path.join(FONTS, "libre-baskerville-latin-700-normal.woff"), fontWeight: 700 });
  Font.register({ family: "Pacifico", src: path.join(FONTS, "pacifico-latin-400-normal.woff") });
  // Pas de césure automatique : les désignations restent lisibles.
  Font.registerHyphenationCallback((word) => [word]);
  registered = true;
}

export const C = {
  espresso: "#1F130E",
  chocolat: "#4A2C1D",
  cuivre: "#9A5F2E",
  caramel: "#D9A066",
  creme: "#F4EBDD",
  sable: "#E4D5C0",
  muted: "#6B5546",
  white: "#FFFFFF",
};

/** Monogramme « OO » sur octogone Espresso (même géométrie que l'icône de l'application). */
export function Mark({ size = 30 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Path d="M13 0H51L64 13V51L51 64H13L0 51V13Z" fill={C.espresso} />
      {/* translate(8.6 16.6) scale(1.25) appliqué aux tracés */}
      <Path
        d="M17.06 20.98L26.39 20.98L32.98 27.56L32.98 36.89L26.39 43.48L17.06 43.48L10.48 36.89L10.48 27.56Z"
        stroke={C.creme}
        strokeWidth={2.5}
        fill="none"
      />
      <Path
        d="M32.69 20.98L42.01 20.98L48.6 27.56L48.6 36.89L42.01 43.48L32.69 43.48L26.1 36.89L26.1 27.56Z"
        stroke={C.caramel}
        strokeWidth={2.5}
        fill="none"
      />
      <Path d="M32.98 32.23L32.98 36.89L26.39 43.48L17.06 43.48" stroke={C.creme} strokeWidth={2.5} fill="none" />
    </Svg>
  );
}

