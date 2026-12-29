import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Plus } from "lucide-react";
import { Flash } from "@/components/app/flash";
import { EmptyState, PageHeader, TableSkeleton } from "@/components/app/page-header";
import { StatusBadge } from "@/components/bloomflow/status-badge";
import { CategoryChip, TransactionAmount, TransactionDate, isMissingReceipt, MissingReceiptBadge } from "@/components/bloomflow/transaction-parts";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePermission } from "@/lib/auth/dal";
import { getTransactions } from "@/lib/data/treasury";

export const metadata: Metadata = { title: "Mes demandes" };

export default function ExpensesPage({ searchParams }: PageProps<"/depenses">) {
  return (
    <div className="mx-auto grid max-w-6xl gap-8">
      <PageHeader
        overline="Dépenses"
        title="Mes demandes"
        description="Vos demandes de dépense et leur état. Le Directeur financier valide ou rejette chaque demande soumise."
        actions={
          <Button asChild size="lg">
            <Link href="/depenses/nouvelle">
              <Plus aria-hidden />
              Nouvelle demande
            </Link>
          </Button>
        }
      />
      <Suspense>
        <Flash searchParams={searchParams} messages={{ supprimee: "Brouillon supprimé." }} />
      </Suspense>
      <Suspense fallback={<TableSkeleton />}>
        <MyExpenses />
      </Suspense>
    </div>
  );
}

async function MyExpenses() {
  const user = await requirePermission("expenses.submit");
  const { rows } = await getTransactions({ type: "expense", createdBy: user.id });

  if (!rows.length) {
    return (
      <EmptyState title="Aucune demande pour l'instant">
        Créez une demande et soumettez-la au Directeur financier. Après validation et achat, joignez le reçu.
      </EmptyState>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Date</TableHead>
            <TableHead>Motif</TableHead>
            <TableHead>Catégorie</TableHead>
            <TableHead>Compte</TableHead>
            <TableHead className="text-right">Montant</TableHead>
            <TableHead>Statut</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((t) => (
            <TableRow key={t.id} className="relative">
              <TableCell>
                <TransactionDate value={t.transaction_date} />
              </TableCell>
              <TableCell className="max-w-72">
                <Link href={`/depenses/${t.id}`} className="line-clamp-1 font-medium after:absolute after:inset-0 hover:underline">
                  {t.notes || "Sans motif"}
                </Link>
              </TableCell>
              <TableCell>
                <CategoryChip category={t.category} />
              </TableCell>
              <TableCell>{t.account?.name}</TableCell>
              <TableCell className="text-right">
                <TransactionAmount transaction={t} />
              </TableCell>
              <TableCell>
                <div className="flex flex-wrap gap-1.5">
                  <StatusBadge status={t.status} />
                  {isMissingReceipt(t) && <MissingReceiptBadge />}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
