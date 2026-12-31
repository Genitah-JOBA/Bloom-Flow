import { cn } from "@/shared/utils";

/**
 * La marque « OO » de BloomFlow : deux octogones entrelacés et trois pixels.
 * Le 1er anneau reprend la couleur de « Bloom », le 2nd la couleur d'accent
 * (Cuivre sur fond clair, Caramel sur fond sombre). Le 2nd passe dessus en haut,
 * le 1er repasse dessus en bas.
 * Géométrie partagée avec scripts/brand-mark.mjs (fichiers SVG de la charte) : modifier les deux.
 * Ne jamais séparer les anneaux, ni leur ajouter ombre, contour ou dégradé.
 */
export const MARK_VIEWBOX = "0 0 38 24";
const RING_1 = "M6.77 3.5L14.23 3.5L19.5 8.77L19.5 16.23L14.23 21.5L6.77 21.5L1.5 16.23L1.5 8.77Z";
const RING_2 = "M19.27 3.5L26.73 3.5L32 8.77L32 16.23L26.73 21.5L19.27 21.5L14 16.23L14 8.77Z";
const RING_1_OVER = "M19.5 12.5L19.5 16.23L14.23 21.5L6.77 21.5";
const PIXELS = [
  { x: 32.65, y: 0.55, size: 1.9, ring: 2 },
  { x: 35.45, y: 3.75, size: 1.5, ring: 1 },
  { x: 34.25, y: 6.25, size: 1.5, ring: 2 },
] as const;

/** Éléments de la marque, à placer dans un <svg viewBox={MARK_VIEWBOX}> (ou un <g> transformé). */
export function MarkShapes({
  colorA = "var(--ring-mark)",
  colorB = "var(--brand)",
  strokeWidth = 2,
}: {
  colorA?: string;
  colorB?: string;
  /** 2 pour la marque seule ; plus épais dans le mot « Bloom », pour suivre la graisse du Baskerville. */
  strokeWidth?: number;
}) {
  const stroke = { fill: "none", strokeWidth, strokeLinejoin: "miter" as const };
  return (
    <>
      <path d={RING_1} stroke={colorA} {...stroke} />
      <path d={RING_2} stroke={colorB} {...stroke} />
      <path d={RING_1_OVER} stroke={colorA} {...stroke} />
      {PIXELS.map((p) => (
        <rect key={p.x} x={p.x} y={p.y} width={p.size} height={p.size} fill={p.ring === 1 ? colorA : colorB} />
      ))}
    </>
  );
}

export function Rings({ className, strokeWidth }: { className?: string; strokeWidth?: number }) {
  return (
    <svg viewBox={MARK_VIEWBOX} aria-hidden className={className}>
      <MarkShapes strokeWidth={strokeWidth} />
    </svg>
  );
}

/**
 * Logo BloomFlow : « Bl◯◯m » en Libre Baskerville Bold + « Flow » en Pacifico.
 * Taille minimale : 110 px de large. En dessous, utiliser <LogoIcon />.
 * Zone de protection : un espace libre au moins égal à la hauteur d'un anneau.
 */
export function Logo({
  size = "md",
  withTagline = false,
  className,
}: {
  size?: "sm" | "md" | "lg" | "xl";
  withTagline?: boolean;
  className?: string;
}) {
  const text = { sm: "text-[20px]", md: "text-[26px]", lg: "text-[40px]", xl: "text-[64px]" }[size];
  return (
    <div className={cn("inline-flex flex-col items-start", className)}>
      <span role="img" aria-label="BloomFlow" className={cn("inline-flex items-baseline leading-none whitespace-nowrap", text)}>
        <span aria-hidden className="font-heading font-bold text-ring-mark">
          Bl
          <Rings strokeWidth={3} className="mr-[-0.05em] ml-[0.02em] inline-block h-[0.72em] w-[1.14em] align-baseline" />
          m
        </span>
        <span aria-hidden className="ml-[0.12em] font-script text-brand">
          Flow
        </span>
      </span>
      {withTagline && (
        <span className="mt-2 font-heading text-[11px] tracking-[0.24em] text-muted-foreground uppercase">
          Gestion financière · Confiance · Clarté
        </span>
      )}
    </div>
  );
}

/** Icône : la marque sur un octogone Espresso, pour l'application et les petits formats. */
export function LogoIcon({ size = 40, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="BloomFlow" className={className}>
      <path d="M13 0H51L64 13V51L51 64H13L0 51V13Z" fill="#1f130e" />
      <g transform="translate(8.6 16.6) scale(1.25)">
        <MarkShapes colorA="#f4ebdd" colorB="#d9a066" />
      </g>
    </svg>
  );
}
