import { formatAmount, type AmountSign, type Currency } from "@/shared/format";
import { cn } from "@/shared/utils";

/** Montant aligné, Inter chiffres tabulaires. Dans les tableaux, le signe porte le sens, pas la couleur. */
export function Amount({
  value,
  currency = "MGA",
  sign = "none",
  className,
}: {
  value: number | string;
  currency?: Currency;
  sign?: AmountSign;
  className?: string;
}) {
  return (
    <span className={cn("type-amount whitespace-nowrap", className)}>
      {formatAmount(value, { currency, sign })}
    </span>
  );
}

/**
 * Indicateur de variation : seul endroit où le vert (Positif) et le rouge (Négatif) apparaissent.
 * Toujours un signe (+ / −) en plus de la couleur.
 */
export function Variation({
  direction,
  children,
  className,
}: {
  direction: "up" | "down";
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-7 items-center rounded-full px-3 text-[13px] font-semibold tabular-nums whitespace-nowrap",
        direction === "up" ? "bg-positive-bg text-positive" : "bg-negative-bg text-negative",
        className,
      )}
    >
      {children}
    </span>
  );
}
