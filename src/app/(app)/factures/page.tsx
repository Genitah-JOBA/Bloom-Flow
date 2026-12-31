import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FilePlus2, ReceiptText, Search } from "lucide-react";
import { Flash } from "@/components/app/flash";
import { EmptyState, PageHeader, TableSkeleton } from "@/components/app/page-header";
import { DocList } from "@/components/invoicing/doc-list";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requirePermission } from "@/lib/auth/dal";
import { getInvoices } from "@/lib/data/invoicing";
import { formatAmount, todayIso, type Currency } from "@/lib/format";
import { DOC_LABEL, INVOICE_STATUSES, QUOTE_STATUSES, displayStatus, statusLabel, type DisplayStatus } from "@/lib/invoicing/labels";
import type { InvoiceType } from "@/lib/supabase/database.types";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Devis et factures" };

type SP = Record<string, string | string[] | undefined>;
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

export default function InvoicesPage({ searchParams }: PageProps<"/factures">) {
  return (
    <div className="mx-auto grid max-w-6xl gap-8">
      <PageHeader
        overline="Facturation"
        title="Devis et factures"
        description="Numérotation automatique à l'émission, conversion d'un devis accepté en facture, encaissement en un clic."
        actions={
          <>
            <Button asChild size="lg">
              <Link href="/factures/nouveau?type=invoice">
                <ReceiptText aria-hidden />
                Nouvelle facture
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link href="/factures/nouveau?type=quote">
                <FilePlus2 aria-hidden />
                Nouveau devis
              </Link>
            </Button>
          </>
        }
      />
      <Suspense>
        <Flash searchParams={searchParams} messages={{ supprime: "Brouillon supprimé." }} />
      </Suspense>
      <Suspense fallback={<TableSkeleton />}>
        <Invoices searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Invoices({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePermission("invoices.manage");
  const sp = await searchParams;
  const type: InvoiceType = str(sp.type) === "quote" ? "quote" : "invoice";
  const statuses: DisplayStatus[] = type === "quote" ? QUOTE_STATUSES : INVOICE_STATUSES;
  const statut = statuses.find((s) => s === str(sp.statut));
  const q = str(sp.q)?.trim().slice(0, 100) ?? "";
  const today = todayIso();

  const all = await getInvoices({ type, q: q || undefined });
  const docs = statut ? all.filter((d) => displayStatus(d, today) === statut) : all;

  const href = (params: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const merged = { type, statut, q: q || undefined, ...params };
    for (const [k, v] of Object.entries(merged)) if (v && !(k === "type" && v === "invoice")) p.set(k, v);
    const s = p.toString();
    return s ? `/factures?${s}` : "/factures";
  };

  // Encours (factures émises non payées), par devise.
  const open = type === "invoice" ? all.filter((d) => ["sent", "overdue"].includes(displayStatus(d, today))) : [];
  const overdue = open.filter((d) => displayStatus(d, today) === "overdue");
  const sums = (list: typeof open) =>
    Object.entries(
      list.reduce<Record<string, number>>((acc, d) => ({ ...acc, [d.currency]: (acc[d.currency] ?? 0) + Number(d.total_ttc) }), {}),
    );

  return (
    <div className="grid gap-6">
      <nav aria-label="Type de document" className="flex gap-1 border-b">
        {(["invoice", "quote"] as const).map((t) => (
          <Link
            key={t}
            href={t === "invoice" ? "/factures" : "/factures?type=quote"}
            aria-current={type === t ? "page" : undefined}
            className={cn(
              "-mb-px inline-flex min-h-11 items-center border-b-2 px-4 text-sm font-medium",
              type === t ? "border-brand text-heading" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {DOC_LABEL[t].many}
          </Link>
        ))}
      </nav>

      {type === "invoice" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border bg-card p-5">
            <p className="type-eyebrow text-muted-foreground">À encaisser</p>
            <p className="type-amount-xl mt-2 text-heading">
              {open.length ? sums(open).map(([c, n]) => formatAmount(n, { currency: c as Currency })).join(" · ") : formatAmount(0)}
            </p>
            <p className="type-small mt-1 text-muted-foreground">
              {open.length} facture{open.length > 1 ? "s" : ""} émise{open.length > 1 ? "s" : ""} non payée{open.length > 1 ? "s" : ""}
            </p>
          </div>
          <div className={cn("rounded-xl border p-5", overdue.length ? "border-negative/30 bg-negative-bg" : "bg-card")}>
            <p className={cn("type-eyebrow", overdue.length ? "text-negative" : "text-muted-foreground")}>Échues</p>
            <p className={cn("type-amount-xl mt-2", overdue.length ? "text-negative" : "text-heading")}>
              {overdue.length ? sums(overdue).map(([c, n]) => formatAmount(n, { currency: c as Currency })).join(" · ") : formatAmount(0)}
            </p>
            {overdue.length > 0 ? (
              <Link href={href({ statut: "overdue" })} className="type-small mt-1 inline-block font-medium text-negative underline-offset-4 hover:underline">
                Voir les {overdue.length} facture{overdue.length > 1 ? "s" : ""} échue{overdue.length > 1 ? "s" : ""}
              </Link>
            ) : (
              <p className="type-small mt-1 text-muted-foreground">Aucune facture en retard.</p>
            )}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrer par statut">
          <Button asChild size="sm" variant={statut ? "outline" : "default"}>
            <Link href={href({ statut: undefined })} aria-current={statut ? undefined : "true"}>
              Tous
            </Link>
          </Button>
          {statuses.map((s) => (
            <Button key={s} asChild size="sm" variant={statut === s ? "default" : "outline"}>
              <Link href={href({ statut: s })} aria-current={statut === s ? "true" : undefined}>
                {statusLabel(type, s)}
              </Link>
            </Button>
          ))}
        </div>
        <form role="search" className="flex w-full max-w-sm gap-2 sm:w-auto">
          {type === "quote" && <input type="hidden" name="type" value="quote" />}
          {statut && <input type="hidden" name="statut" value={statut} />}
          <label htmlFor="q" className="sr-only">
            Rechercher par numéro ou client
          </label>
          <div className="relative flex-1">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input id="q" name="q" type="search" defaultValue={q} placeholder="Numéro ou client" className="pl-9" />
          </div>
          <Button type="submit" variant="outline">
            Rechercher
          </Button>
        </form>
      </div>

      {docs.length ? (
        <DocList docs={docs} today={today} />
      ) : (
        <EmptyState title={q || statut ? "Aucun document trouvé" : `Aucun${type === "invoice" ? "e facture" : " devis"} pour l'instant`}>
          {q || statut ? "Modifiez la recherche ou le filtre." : `Créez ${DOC_LABEL[type].a} depuis le bouton en haut de la page.`}
        </EmptyState>
      )}
    </div>
  );
}
