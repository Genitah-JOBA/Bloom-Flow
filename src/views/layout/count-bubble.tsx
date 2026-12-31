/** Pastille de compteur (Caramel sur Espresso), plafonnée à 99+. */
export function CountBubble({ count }: { count: number }) {
  return (
    <span
      aria-hidden
      className="absolute top-1 right-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-[11px] leading-none font-bold text-espresso tabular-nums ring-2 ring-background"
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}
