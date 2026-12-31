import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AlertTriangle, ArrowRight, Clock, FileWarning } from "lucide-react";
import { loadDashboard } from "@/server/controllers/dashboard.loaders";
import { formatAmount, formatDate } from "@/shared/format";
import type { AccountType, DashboardScope } from "@/shared/types/database.types";
import type { DashboardAccount } from "@/shared/types/domain";
import { cn } from "@/shared/utils";
import { KpiCard } from "@/views/brand/kpi-card";
import { CategoryBars } from "@/views/dashboard/category-bars";
import { FlowChart } from "@/views/dashboard/flow-chart";
import { EmptyState, PageHeader, TableSkeleton } from "@/views/layout/page-header";

export const metadata: Metadata = { title: "Tableau de bord" };

type SP = Record<string, string | string[] | undefined>;

const TYPE_LABEL: Record<AccountType, string> = { cash: "Caisse", bank: "Banque", mobile_money: "Mobile Money" };
const ZONES: { value: DashboardScope; param?: string; label: string; hint: string }[] = [
  { value: "all", label: "Ensemble", hint: "Tous les comptes, convertis en ariary" },
  { value: "national", param: "national", label: "National", hint: "Comptes et factures en ariary" },
  { value: "international", param: "international", label: "International", hint: "Comptes et factures en euros et en dollars, exprimés en euros (dollars convertis au taux saisi)" },
];

function dashboardHref(months: 6 | 12, zone: DashboardScope) {
  const p = new URLSearchParams();
  if (months === 6) p.set("mois", "6");
  const z = ZONES.find((x) => x.value === zone)?.param;
  if (z) p.set("zone", z);
  const q = p.toString();
  return q ? `/tableau-de-bord?${q}` : "/tableau-de-bord";
}

const SYMBOL = { MGA: "Ar", EUR: "€" } as const;
const money = (n: number, currency: "MGA" | "EUR") => formatAmount(n, { currency, decimals: 0 }).replace(/\u00a0(Ar|€)$/, "");

export default function DashboardPage({ searchParams }: PageProps<"/tableau-de-bord">) {
  return (
    <div className="mx-auto grid max-w-7xl gap-8">
      <PageHeader
        overline="Pilotage"
        title="Tableau de bord"
        description="Liquidités, flux du mois et points d'attention. Montants en ariary (en euros pour la vue International), au taux saisi par le Directeur financier."
      />
      <Suspense fallback={<TableSkeleton rows={8} />}>
        <Dashboard searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Dashboard({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const months = sp.mois === "6" ? 6 : 12;
  const zone: DashboardScope = sp.zone === "national" ? "national" : sp.zone === "international" ? "international" : "all";
  const { summary, monthly, categories, canApprove, canManageInvoices } = await loadDashboard(months, zone);

  if (!summary) {
    return (
      <EmptyState title="Indicateurs indisponibles">
        La base ne répond pas encore aux fonctions du tableau de bord : exécutez la migration de la phase 4 dans Supabase.
      </EmptyState>
    );
  }

  const net = summary.month_income_mga - summary.month_expense_mga;
  const monthName = new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" }).format(new Date(`${summary.today}T00:00:00Z`));

  const current = ZONES.find((z) => z.value === zone)!;
  const cur = summary.display_currency;
  const unit = SYMBOL[cur];

  return (
    <div className="grid gap-8">
      <nav aria-label="Zone" className="grid gap-2">
        <div className="flex w-fit flex-wrap gap-1 rounded-lg border bg-card p-1">
          {ZONES.map((z) => (
            <Link
              key={z.value}
              href={dashboardHref(months, z.value)}
              aria-current={zone === z.value ? "page" : undefined}
              className={cn(
                "inline-flex min-h-10 items-center rounded-md px-4 text-sm font-medium transition-colors",
                zone === z.value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-background hover:text-foreground",
              )}
            >
              {z.label}
            </Link>
          ))}
        </div>
        <p className="type-small text-muted-foreground">{current.hint}.</p>
      </nav>

      {zone === "international" && summary.accounts.length === 0 && (
        <p role="status" className="type-small rounded-md border bg-card px-3 py-2.5 text-muted-foreground">
          Aucun compte en euros ou en dollars pour l&apos;instant. Les factures en devises apparaissent quand même ci-dessous.
        </p>
      )}

      {summary.missing_rates.length > 0 && (
        <p role="status" className="type-small flex gap-2 rounded-md border border-sable bg-card px-3 py-2.5 text-foreground">
          <AlertTriangle aria-hidden className="size-4 shrink-0 translate-y-px text-brand" />
          <span>
            Taux de change manquant pour {summary.missing_rates.join(", ")} : ces montants sont exclus des totaux {cur === "EUR" ? "en euros" : "en ariary"}.{" "}
            {canManageInvoices ? (
              <Link href="/entreprise" className="font-medium text-brand underline-offset-4 hover:underline">
                Renseigner les taux
              </Link>
            ) : (
              "Le Directeur financier peut les renseigner."
            )}
          </span>
        </p>
      )}

      {/* Indicateurs clés */}
      <section aria-label="Indicateurs clés" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard inverse label={zone === "national" ? "Solde total en ariary" : zone === "international" ? "Solde en devises (en euros)" : "Solde total consolidé"} value={money(summary.consolidated_mga, cur)} unit={unit} meta={<span className="type-small text-muted-foreground">{summary.accounts.length} compte{summary.accounts.length > 1 ? "s" : ""} actif{summary.accounts.length > 1 ? "s" : ""}</span>} />
        <KpiCard
          label={`Encaissements de ${monthName}`}
          value={money(summary.month_income_mga, cur)}
          unit={unit}
          meta={<span className="type-small text-muted-foreground">Entrées validées depuis le 1er</span>}
        />
        <KpiCard
          label={`Décaissements de ${monthName}`}
          value={money(summary.month_expense_mga, cur)}
          unit={unit}
          meta={
            <span className={cn("type-small font-medium", net < 0 ? "text-negative" : net > 0 ? "text-positive" : "text-muted-foreground")}>
              Solde du mois {formatAmount(net, { currency: cur, decimals: 0, sign: net < 0 ? "out" : net > 0 ? "in" : "none" })}
            </span>
          }
        />
        <KpiCard
          label="Factures impayées"
          value={money(summary.unpaid.total_mga, cur)}
          unit={unit}
          meta={
            <span className="type-small text-muted-foreground">
              {summary.unpaid.count} facture{summary.unpaid.count > 1 ? "s" : ""} émise{summary.unpaid.count > 1 ? "s" : ""}
            </span>
          }
          action={
            canManageInvoices && summary.unpaid.count > 0 ? (
              <Link href="/factures" className="type-small inline-flex min-h-10 items-center gap-1 font-medium text-brand hover:underline">
                Voir les factures <ArrowRight aria-hidden className="size-3.5" />
              </Link>
            ) : undefined
          }
        />
      </section>

      {/* Alertes et actions rapides */}
      <section aria-label="Points d'attention" className="grid gap-4 lg:grid-cols-2">
        <OverdueCard summary={summary} canManageInvoices={canManageInvoices} />
        <div className="grid content-start gap-3 rounded-xl border bg-card p-6">
          <p className="type-eyebrow flex items-center gap-2 text-muted-foreground">
            <Clock aria-hidden className="size-3.5" />
            Dépenses en attente de validation
          </p>
          <p className="type-amount-xl text-heading">
            {summary.pending.count}
            <small className="ml-2 text-base font-medium text-muted-foreground">
              demande{summary.pending.count > 1 ? "s" : ""} · {formatAmount(summary.pending.total_mga, { currency: cur, decimals: 0 })}
            </small>
          </p>
          {canApprove && summary.pending.count > 0 && (
            <Link
              href="/validation"
              className="inline-flex min-h-11 w-fit items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              Ouvrir la file de validation <ArrowRight aria-hidden className="size-4" />
            </Link>
          )}
          {summary.pending.count === 0 && <p className="type-small text-muted-foreground">Aucune demande à traiter.</p>}
        </div>
      </section>

      {/* Graphiques */}
      <section aria-labelledby="flux" className="grid gap-6 rounded-xl border bg-background p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 id="flux" className="type-h3">
            Entrées et sorties par mois
          </h2>
          <div className="flex gap-1 rounded-md border p-1" role="group" aria-label="Période">
            {([6, 12] as const).map((m) => (
              <Link
                key={m}
                href={dashboardHref(m, zone)}
                aria-current={months === m ? "true" : undefined}
                className={cn(
                  "inline-flex min-h-9 items-center rounded px-3 text-sm font-medium",
                  months === m ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {m} mois
              </Link>
            ))}
          </div>
        </div>
        <FlowChart data={monthly} currency={cur} />
      </section>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-labelledby="postes" className="grid content-start gap-5 rounded-xl border bg-background p-6">
          <h2 id="postes" className="type-h3">
            Dépenses par poste <span className="type-small font-normal text-muted-foreground">· {months} derniers mois</span>
          </h2>
          <CategoryBars data={categories} currency={cur} />
        </section>
        <AccountsCard accounts={summary.accounts} currency={cur} />
      </div>
    </div>
  );
}

function OverdueCard({ summary, canManageInvoices }: { summary: NonNullable<Awaited<ReturnType<typeof loadDashboard>>["summary"]>; canManageInvoices: boolean }) {
  const { overdue } = summary;
  if (!overdue.count) {
    return (
      <div className="grid content-start gap-3 rounded-xl border bg-card p-6">
        <p className="type-eyebrow flex items-center gap-2 text-muted-foreground">
          <FileWarning aria-hidden className="size-3.5" />
          Factures échues
        </p>
        <p className="type-body text-muted-foreground">Aucune facture en retard de paiement.</p>
      </div>
    );
  }
  return (
    <div className="grid content-start gap-3 rounded-xl border border-negative/30 bg-negative-bg p-6">
      <p className="type-eyebrow flex items-center gap-2 text-negative">
        <FileWarning aria-hidden className="size-3.5" />
        Factures échues
      </p>
      <p className="type-amount-xl text-negative">
        {overdue.count}
        <small className="ml-2 text-base font-medium">
          facture{overdue.count > 1 ? "s" : ""} · {formatAmount(overdue.total_mga, { currency: summary.display_currency, decimals: 0 })}
        </small>
      </p>
      {overdue.items.length > 0 && (
        <ul className="grid gap-1 text-sm">
          {overdue.items.map((i) => (
            <li key={i.id}>
              <Link href={`/factures/${i.id}`} className="flex flex-wrap justify-between gap-x-4 rounded px-1 py-1 hover:bg-background/60">
                <span className="font-medium text-foreground">
                  {i.invoice_number} · {i.client}
                </span>
                <span className="text-negative">
                  {formatAmount(i.total_ttc, { currency: i.currency, decimals: 0 })} · échue le {formatDate(i.due_date)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {canManageInvoices && (
        <Link href="/factures?statut=overdue" className="type-small inline-flex min-h-10 w-fit items-center gap-1 font-medium text-negative hover:underline">
          Toutes les factures échues <ArrowRight aria-hidden className="size-3.5" />
        </Link>
      )}
    </div>
  );
}

function AccountsCard({ accounts, currency }: { accounts: DashboardAccount[]; currency: "MGA" | "EUR" }) {
  const groups = (["cash", "bank", "mobile_money"] as const)
    .map((t) => ({ type: t, items: accounts.filter((a) => a.type === t) }))
    .filter((g) => g.items.length);
  return (
    <section aria-labelledby="comptes" className="grid content-start gap-5 rounded-xl border bg-background p-6">
      <h2 id="comptes" className="type-h3">
        Solde par compte
      </h2>
      {groups.length === 0 && <p className="type-body text-muted-foreground">Aucun compte actif.</p>}
      {groups.map((g) => (
        <div key={g.type} className="grid gap-1">
          <p className="type-eyebrow text-muted-foreground">{TYPE_LABEL[g.type]}</p>
          <ul className="divide-y">
            {g.items.map((a) => (
              <li key={a.id} className="flex items-baseline justify-between gap-4 py-2 text-sm">
                <span className="text-foreground">{a.name}</span>
                <span className="text-right">
                  <span className={cn("type-amount", a.balance < 0 ? "text-negative" : "text-foreground")}>
                    {formatAmount(a.balance, { currency: a.currency })}
                  </span>
                  {a.currency !== currency && (
                    <span className="type-small block text-muted-foreground">
                      {a.balance_mga === null ? "taux manquant" : `≈ ${formatAmount(a.balance_mga, { currency, decimals: 0 })}`}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
