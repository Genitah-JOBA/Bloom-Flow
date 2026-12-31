import type { AuditEntry } from "@/shared/types/domain";
import { FIELD_LABEL, HIDDEN_FIELDS } from "./audit-labels";

/** Valeur brute du JSON d'audit, lisible (null → « — », booléens en mots). */
function show(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "oui" : "non";
  if (typeof v === "object") return JSON.stringify(v);
  const s = String(v);
  return s.length > 120 ? `${s.slice(0, 117)}…` : s;
}

/** Détail d'une entrée : champs modifiés (avant → après), ou valeurs créées / supprimées. */
export function AuditChanges({ entry }: { entry: AuditEntry }) {
  const before = entry.old_data ?? {};
  const after = entry.new_data ?? {};
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((k) => !HIDDEN_FIELDS.has(k));
  const changed =
    entry.action === "UPDATE" ? keys.filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k])) : keys.filter((k) => (entry.action === "INSERT" ? after[k] : before[k]) != null);

  if (!changed.length) return <p className="type-small text-muted-foreground">Aucun champ visible modifié (mise à jour technique).</p>;

  return (
    <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[minmax(8rem,auto)_1fr]">
      {changed.map((k) => (
        <div key={k} className="contents">
          <dt className="text-muted-foreground">{FIELD_LABEL[k] ?? k}</dt>
          <dd className="break-words">
            {entry.action === "UPDATE" ? (
              <>
                <del className="text-muted-foreground decoration-muted-foreground/60">{show(before[k])}</del>
                <span aria-hidden className="mx-1.5 text-muted-foreground">→</span>
                <span className="sr-only"> devient </span>
                <ins className="font-medium text-foreground no-underline">{show(after[k])}</ins>
              </>
            ) : (
              <span className={entry.action === "DELETE" ? "text-muted-foreground line-through" : "text-foreground"}>
                {show(entry.action === "INSERT" ? after[k] : before[k])}
              </span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
