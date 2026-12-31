import Link from "next/link";
import { DocStatusBadge } from "@/views/invoicing/doc-status";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/views/ui/table";
import type { InvoiceListItem } from "@/shared/types/domain";
import { formatAmount, formatDate } from "@/shared/format";
import { DOC_LABEL, displayStatus } from "@/shared/invoicing/labels";
import { cn } from "@/shared/utils";

/** Tableau de devis et factures : numéro, client, dates, montant TTC, statut. */
export function DocList({
  docs,
  today,
  showType = false,
  showClient = true,
}: {
  docs: InvoiceListItem[];
  today: string;
  showType?: boolean;
  showClient?: boolean;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Numéro</TableHead>
            {showType && <TableHead>Type</TableHead>}
            {showClient && <TableHead>Client</TableHead>}
            <TableHead>Date</TableHead>
            <TableHead>Échéance</TableHead>
            <TableHead className="text-right">Total TTC</TableHead>
            <TableHead>Statut</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {docs.map((d) => {
            const status = displayStatus(d, today);
            return (
              <TableRow key={d.id} className="relative">
                <TableCell className="whitespace-nowrap">
                  <Link
                    href={`/factures/${d.id}`}
                    className={cn(
                      "font-medium after:absolute after:inset-0 hover:underline",
                      !d.invoice_number && "text-muted-foreground italic",
                    )}
                  >
                    {d.invoice_number ?? "Brouillon"}
                  </Link>
                </TableCell>
                {showType && <TableCell>{DOC_LABEL[d.type].one}</TableCell>}
                {showClient && <TableCell className="max-w-64 truncate">{d.client?.name ?? "—"}</TableCell>}
                <TableCell className="whitespace-nowrap">{formatDate(d.issue_date)}</TableCell>
                <TableCell className={cn("whitespace-nowrap", status === "overdue" && "font-medium text-negative")}>
                  {d.due_date ? formatDate(d.due_date) : "—"}
                </TableCell>
                <TableCell className="type-amount text-right whitespace-nowrap">
                  {formatAmount(Number(d.total_ttc), { currency: d.currency })}
                </TableCell>
                <TableCell>
                  <DocStatusBadge type={d.type} status={status} />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
