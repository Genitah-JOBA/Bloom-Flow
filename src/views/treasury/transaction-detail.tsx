import Link from "next/link";
import type { ReactNode } from "react";
import { FileText, TriangleAlert } from "lucide-react";
import { StatusBadge } from "@/views/brand/status-badge";
import {
  AccountFlow,
  CategoryChip,
  isMissingReceipt,
  MissingReceiptBadge,
  TransactionAmount,
  TransactionDate,
  TransactionTypeLabel,
} from "@/views/brand/transaction-parts";
import type { TransactionView } from "@/shared/types/domain";
import { formatDate, formatDateTime } from "@/shared/format";

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 border-b py-3 sm:grid-cols-[12rem_1fr] sm:gap-4">
      <dt className="type-label text-muted-foreground">{label}</dt>
      <dd className="text-foreground">{children}</dd>
    </div>
  );
}

function PaymentFact({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </>
  );
}

/** Fiche d'une transaction (lecture seule). */
export function TransactionDetail({ transaction: t }: { transaction: TransactionView }) {
  return (
    <div className="grid gap-6">
      {t.status === "rejected" && t.rejection_reason && (
        <div role="note" className="flex gap-3 rounded-lg border border-negative/30 bg-negative-bg px-4 py-3 text-negative">
          <TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
          <div>
            <p className="font-semibold">Demande rejetée</p>
            <p className="text-foreground">{t.rejection_reason}</p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-end justify-between gap-4 rounded-xl border bg-card p-6">
        <div>
          <p className="type-eyebrow text-muted-foreground">
            <TransactionTypeLabel type={t.type} reversal={Boolean(t.reverses_id)} />
          </p>
          <TransactionAmount transaction={t} className="type-amount-xl mt-2 block text-heading" />
        </div>
        <div className="flex flex-wrap gap-2">
          <StatusBadge status={t.status} />
          {isMissingReceipt(t) && <MissingReceiptBadge />}
        </div>
      </div>

      <dl className="border-t">
        <Row label="Date">
          <TransactionDate value={t.transaction_date} />
        </Row>
        <Row label="Flux">
          {t.flow === "external" ? "Externe — entre l’entreprise et un client" : "Interne — au sein de l’entreprise"}
        </Row>
        <Row label={t.type === "transfer" ? "Comptes" : "Compte"}>
          <AccountFlow transaction={t} />
        </Row>
        {t.type !== "transfer" && (
          <Row label="Catégorie">
            <CategoryChip category={t.category} />
          </Row>
        )}
        {t.payment.sentOn && (
          <Row label={t.payment.bank ? "Paiement par banque" : "Paiement Mobile Money"}>
            <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-[auto_1fr]">
              {t.payment.bank && <PaymentFact label="Banque" value={t.payment.bank} />}
              {t.payment.name && <PaymentFact label="Émetteur" value={t.payment.name} />}
              {t.payment.phone && <PaymentFact label="Numéro" value={t.payment.phone} />}
              {t.payment.account && <PaymentFact label="N° de compte" value={t.payment.account} />}
              <PaymentFact label="Envoyé le" value={formatDate(t.payment.sentOn)} />
            </dl>
          </Row>
        )}
        <Row label={t.type === "expense" ? "Motif" : "Notes"}>
          <span className="whitespace-pre-line">{t.notes || "—"}</span>
        </Row>
        {t.type === "expense" && !t.receipt_path && !t.reverses_id && (
          <Row label="Pièce justificative">
            <span className="text-muted-foreground">
              {t.status === "approved" ? "Pas encore jointe : le demandeur la joint après l'achat." : "Pas encore jointe."}
            </span>
          </Row>
        )}
        {t.receipt_path && (
          <Row label="Pièce justificative">
            <a
              href={`/justificatifs/${t.receipt_path}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-10 items-center gap-2 font-medium text-brand underline-offset-4 hover:underline"
            >
              <FileText aria-hidden className="size-4" />
              Ouvrir la pièce (lien valable 60 secondes)
            </a>
          </Row>
        )}
        <Row label="Saisie par">
          {t.created_by.name}, le {formatDateTime(t.created_at)}
        </Row>
        {t.approved_by && t.approved_at && (
          <Row label={t.status === "rejected" ? "Rejetée par" : "Validée par"}>
            {t.approved_by.name}, le {formatDateTime(t.approved_at)}
          </Row>
        )}
        {t.reverses_id && (
          <Row label="Annule">
            <Link href={`/transactions/${t.reverses_id}`} className="font-medium text-brand underline-offset-4 hover:underline">
              Voir la transaction d&apos;origine
            </Link>
          </Row>
        )}
        {t.reversed_by_id && (
          <Row label="Contre-passée par">
            <Link href={`/transactions/${t.reversed_by_id}`} className="font-medium text-brand underline-offset-4 hover:underline">
              Voir l&apos;écriture de contre-passation
            </Link>
          </Row>
        )}
      </dl>
    </div>
  );
}
