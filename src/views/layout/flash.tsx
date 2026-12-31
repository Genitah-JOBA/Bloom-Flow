import { CircleCheck } from "lucide-react";

/**
 * Message de confirmation après une redirection (ex. : ?soumise=1).
 * Lit les paramètres d'URL : à placer sous <Suspense>.
 */
export async function Flash({
  searchParams,
  messages,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
  messages: Record<string, string>;
}) {
  const params = await searchParams;
  const key = Object.keys(messages).find((k) => params[k] !== undefined);
  if (!key) return null;
  return (
    <p role="status" className="type-small flex gap-2 rounded-md bg-positive-bg px-3 py-2.5 text-positive">
      <CircleCheck aria-hidden className="size-4 shrink-0 translate-y-px" />
      {messages[key]}
    </p>
  );
}
