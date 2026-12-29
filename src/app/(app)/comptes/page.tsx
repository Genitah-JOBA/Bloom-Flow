import type { Metadata } from "next";
import { Suspense } from "react";
import { EmptyState, PageHeader, TableSkeleton } from "@/components/app/page-header";
import {
  ArchiveButton,
  CreateAccountForm,
  CreateCategoryForm,
  EditAccountDialog,
  EditCategoryDialog,
} from "@/components/treasury/settings-forms";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth/dal";
import { getAccounts, getCategories, type Category } from "@/lib/data/treasury";
import { formatAmount } from "@/lib/format";
import { ACCOUNT_TYPE_LABELS } from "@/lib/validation/treasury";

export const metadata: Metadata = { title: "Comptes et catégories" };

export default function SettingsPage() {
  return (
    <div className="mx-auto grid max-w-6xl gap-12">
      <PageHeader
        overline="Paramètres"
        title="Comptes et catégories"
        description="Comptes de trésorerie (Caisse, Banque, Mobile Money) et postes budgétaires. Un élément déjà utilisé s'archive : il n'est jamais supprimé."
      />
      <Suspense fallback={<TableSkeleton />}>
        <AccountsSection />
      </Suspense>
      <Suspense fallback={<TableSkeleton />}>
        <CategoriesSection />
      </Suspense>
    </div>
  );
}

async function AccountsSection() {
  await requirePermission("settings.manage");
  const accounts = await getAccounts({ includeArchived: true });

  return (
    <section aria-labelledby="comptes" className="grid gap-5">
      <h2 id="comptes" className="section-title">
        Comptes de trésorerie
      </h2>
      {accounts.length ? (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Compte</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Devise</TableHead>
                <TableHead className="text-right">Solde initial</TableHead>
                <TableHead className="text-right">Solde actuel</TableHead>
                <TableHead>
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {accounts.map((a) => (
                <TableRow key={a.id} className={a.is_archived ? "text-muted-foreground" : undefined}>
                  <TableCell className="font-semibold">
                    {a.name}
                    {a.is_archived && (
                      <Badge variant="draft" className="ml-2">
                        Archivé
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell>{ACCOUNT_TYPE_LABELS[a.type]}</TableCell>
                  <TableCell>{a.currency}</TableCell>
                  <TableCell className="type-amount text-right font-normal">
                    {formatAmount(a.initial_balance, { currency: a.currency })}
                  </TableCell>
                  <TableCell className="type-amount text-right">{formatAmount(a.balance, { currency: a.currency })}</TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <EditAccountDialog
                      account={{ id: a.id, name: a.name, type: a.type, currency: a.currency, initial_balance: Number(a.initial_balance) }}
                    />
                    <ArchiveButton kind="account" id={a.id} name={a.name} archived={a.is_archived} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <EmptyState title="Aucun compte">Créez votre premier compte ci-dessous, ou exécutez supabase/seed.sql.</EmptyState>
      )}
      <CreateAccountForm />
    </section>
  );
}

async function CategoriesSection() {
  await requirePermission("settings.manage");
  const categories = await getCategories({ includeArchived: true });
  const income = categories.filter((c) => c.type === "income");
  const expense = categories.filter((c) => c.type === "expense");

  return (
    <section aria-labelledby="categories" className="grid gap-5">
      <h2 id="categories" className="section-title">
        Catégories
      </h2>
      <div className="grid gap-6 lg:grid-cols-2">
        <CategoryList title="Sorties (dépenses)" items={expense} />
        <CategoryList title="Entrées" items={income} />
      </div>
      <CreateCategoryForm />
    </section>
  );
}

function CategoryList({ title, items }: { title: string; items: Category[] }) {
  return (
    <div className="grid content-start gap-3">
      <h3 className="type-h3">{title}</h3>
      {items.length ? (
        <ul className="divide-y rounded-lg border bg-background">
          {items.map((c) => (
            <li key={c.id} className="flex min-h-12 items-center gap-3 px-4 py-1.5">
              <span aria-hidden className="size-3 shrink-0 rounded-full" style={{ backgroundColor: c.color_hex }} />
              <span className={c.is_archived ? "flex-1 text-muted-foreground" : "flex-1 font-medium"}>
                {c.name}
                {c.is_archived && (
                  <Badge variant="draft" className="ml-2">
                    Archivée
                  </Badge>
                )}
              </span>
              <EditCategoryDialog category={{ id: c.id, name: c.name, type: c.type, color_hex: c.color_hex }} />
              <ArchiveButton kind="category" id={c.id} name={c.name} archived={c.is_archived} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="type-small text-muted-foreground">Aucune catégorie.</p>
      )}
    </div>
  );
}
