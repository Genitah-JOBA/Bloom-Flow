import Link from "next/link";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Undo2 } from "lucide-react";
import type { TransactionView } from "@/shared/types/domain";
import { StatusBadge } from "@/views/brand/status-badge";
import {
  AccountFlow,
  CategoryChip,
  isMissingReceipt,
  MissingReceiptBadge,
  TransactionAmount,
  TransactionDate,
  TransactionTypeLabel,
  TYPE_LABELS,
} from "@/views/brand/transaction-parts";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/views/ui/table";

/**
 * Liste des opérations, responsive :
 * - téléphone et tablette (< xl) : une carte par opération, lisible sans défilement horizontal ;
 * - grand écran (≥ xl) : tableau complet.
 * Chaque ligne / carte est entièrement cliquable vers le détail.
 */
export function TransactionList({ rows, showAuthor }: { rows: TransactionView[]; showAuthor: boolean }) {
  return (
    <>
      <ul className="grid gap-3 xl:hidden" aria-label="Opérations">
        {rows.map((t) => (
          <TransactionCard key={t.id} transaction={t} showAuthor={showAuthor} />
        ))}
      </ul>
      <div className="hidden overflow-hidden rounded-lg border xl:block">
        <TransactionTable rows={rows} showAuthor={showAuthor} />
      </div>
    </>
  );
}

function TypeIcon({ transaction }: { transaction: TransactionView }) {
  const Icon = transaction.reverses_id
    ? Undo2
    : transaction.type === "income"
      ? ArrowDownLeft
      : transaction.type === "expense"
        ? ArrowUpRight
        : ArrowLeftRight;
  return (
    <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary text-chocolat dark:text-caramel">
      <Icon className="size-[18px]" />
    </span>
  );
}

function TransactionCard({ transaction: t, showAuthor }: { transaction: TransactionView; showAuthor: boolean }) {
  const typeLabel = t.reverses_id ? `Contre-passation (${TYPE_LABELS[t.type].toLowerCase()})` : TYPE_LABELS[t.type];
  return (
    <li className="relative grid gap-3 rounded-lg border bg-card p-4 transition-colors focus-within:ring-3 focus-within:ring-ring/50 hover:border-brand">
      <div className="flex items-start gap-3">
        <TypeIcon transaction={t} />
        <div className="grid min-w-0 flex-1 gap-0.5">
          <Link
            href={`/transactions/${t.id}`}
            className="line-clamp-2 font-semibold text-heading outline-none after:absolute after:inset-0 after:rounded-lg"
          >
            {t.notes || "Sans libellé"}
          </Link>
          <p className="type-small text-muted-foreground">
            <span>{typeLabel}</span>
            <span aria-hidden> · </span>
            <span>{t.flow === "external" ? "Externe" : "Interne"}</span>
            <span aria-hidden> · </span>
            <TransactionDate value={t.transaction_date} />
          </p>
        </div>
        <TransactionAmount transaction={t} className="shrink-0 text-right text-base font-semibold" />
      </div>

      <dl className="type-small grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 border-t pt-3 sm:grid-cols-[auto_1fr_auto_1fr]">
        <dt className="text-muted-foreground">Compte</dt>
        <dd className="min-w-0 break-words [&>span]:whitespace-normal">
          <AccountFlow transaction={t} />
        </dd>
        <dt className="text-muted-foreground">Catégorie</dt>
        <dd className="min-w-0 break-words [&>span]:whitespace-normal">
          <CategoryChip category={t.category} />
        </dd>
        {showAuthor && (
          <>
            <dt className="text-muted-foreground">Saisie par</dt>
            <dd className="min-w-0 break-words [&>span]:whitespace-normal">{t.created_by.name}</dd>
          </>
        )}
      </dl>

      <div className="flex flex-wrap gap-1.5">
        <StatusBadge status={t.status} />
        {isMissingReceipt(t) && <MissingReceiptBadge />}
      </div>
    </li>
  );
}

function TransactionTable({ rows, showAuthor }: { rows: TransactionView[]; showAuthor: boolean }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Date</TableHead>
          <TableHead>Type</TableHead>
          <TableHead>Libellé</TableHead>
          <TableHead>Catégorie</TableHead>
          <TableHead>Compte</TableHead>
          <TableHead className="text-right">Montant</TableHead>
          <TableHead>Statut</TableHead>
          {showAuthor && <TableHead>Saisie par</TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((t) => (
          <TableRow key={t.id} className="relative">
            <TableCell>
              <TransactionDate value={t.transaction_date} />
            </TableCell>
            <TableCell>
              <TransactionTypeLabel type={t.type} reversal={Boolean(t.reverses_id)} />
              <span className="type-small block text-muted-foreground">{t.flow === "external" ? "Externe" : "Interne"}</span>
            </TableCell>
            <TableCell className="max-w-72">
              <Link href={`/transactions/${t.id}`} className="line-clamp-1 font-medium after:absolute after:inset-0 hover:underline">
                {t.notes || "Sans libellé"}
              </Link>
            </TableCell>
            <TableCell>
              <CategoryChip category={t.category} />
            </TableCell>
            <TableCell>
              <AccountFlow transaction={t} />
            </TableCell>
            <TableCell className="text-right">
              <TransactionAmount transaction={t} />
            </TableCell>
            <TableCell>
              <div className="flex flex-wrap gap-1.5">
                <StatusBadge status={t.status} />
                {isMissingReceipt(t) && <MissingReceiptBadge />}
              </div>
            </TableCell>
            {showAuthor && <TableCell className="whitespace-nowrap">{t.created_by.name}</TableCell>}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
