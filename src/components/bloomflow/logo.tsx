import { cn } from "@/lib/utils";

/**
 * Les deux anneaux de BloomFlow : le 1er reprend la couleur de « Bloom »,
 * le 2nd la couleur d'accent (Cuivre sur fond clair, Caramel sur fond sombre).
 * Ne jamais séparer les deux anneaux, ni leur ajouter ombre, contour ou dégradé.
 */
export function Rings({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 42 24" fill="none" aria-hidden className={className}>
      <circle cx="11.5" cy="12" r="9.4" stroke="var(--ring-mark)" strokeWidth="3.4" />
      <circle cx="29.5" cy="12" r="9.4" stroke="var(--brand)" strokeWidth="3.4" />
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
          <Rings className="mx-[0.02em] inline-block h-[0.62em] w-[1.08em] align-baseline" />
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

/** Icône : les deux anneaux seuls sur fond Espresso, pour l'application et les petits formats. */
export function LogoIcon({ size = 40, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="BloomFlow" className={className}>
      <rect width="64" height="64" rx="14" fill="#1f130e" />
      <circle cx="24.5" cy="32" r="10" fill="none" stroke="#f4ebdd" strokeWidth="3.6" />
      <circle cx="39.5" cy="32" r="10" fill="none" stroke="#d9a066" strokeWidth="3.6" />
    </svg>
  );
}
