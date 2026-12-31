import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, FilePlus2, ReceiptText } from "lucide-react";
import { Flash } from "@/components/app/flash";
import { EmptyState, PageHeader, TableSkeleton } from "@/components/app/page-header";
import { DocList } from "@/components/invoicing/doc-list";
import { ClientForm, DeleteClientButton } from "@/components/invoicing/client-form";
import { Button } from "@/components/ui/button";
import { requirePermission } from "@/lib/auth/dal";
import { getClient, getInvoices } from "@/lib/data/invoicing";
import { todayIso } from "@/lib/format";
import { CLIENT_KIND_LABEL } from "@/lib/invoicing/labels";

export const metadata: Metadata = { title: "Fiche client" };

export default function ClientPage({ params, searchParams }: PageProps<"/clients/[id]">) {
  return (
    <div className="mx-auto grid max-w-6xl gap-8">
      <Link href="/clients" className="inline-flex min-h-10 w-fit items-center gap-2 text-sm font-medium text-brand hover:underline">
        <ArrowLeft aria-hidden className="size-4" />
        Clients
      </Link>
      <Suspense>
        <Flash searchParams={searchParams} messages={{ cree: "Client créé. Vous pouvez maintenant lui établir un devis ou une facture." }} />
      </Suspense>
      <Suspense fallback={<TableSkeleton rows={6} />}>
        <ClientDetail params={params} />
      </Suspense>
    </div>
  );
}

async function ClientDetail({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("invoices.manage");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [client, docs] = await Promise.all([getClient(id), getInvoices({ clientId: id })]);
  if (!client) notFound();

  return (
    <div className="grid gap-12">
      <PageHeader
        overline={`Fiche client · ${CLIENT_KIND_LABEL[client.kind]}`}
        title={client.name}
        actions={
          <>
            <Button asChild size="lg">
              <Link href={`/factures/nouveau?type=quote&client=${client.id}`}>
                <FilePlus2 aria-hidden />
                Nouveau devis
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link href={`/factures/nouveau?type=invoice&client=${client.id}`}>
                <ReceiptText aria-hidden />
                Nouvelle facture
              </Link>
            </Button>
            <DeleteClientButton id={client.id} name={client.name} documents={docs.length} />
          </>
        }
      />

      <section aria-labelledby="documents" className="grid gap-4">
        <h2 id="documents" className="type-h2">
          Devis et factures
        </h2>
        {docs.length ? (
          <DocList docs={docs} today={todayIso()} showType showClient={false} />
        ) : (
          <EmptyState title="Aucun document">Établissez un devis ou une facture pour ce client.</EmptyState>
        )}
      </section>

      <section aria-labelledby="fiche" className="grid gap-4">
        <h2 id="fiche" className="type-h2">
          Coordonnées
        </h2>
        <ClientForm client={client} />
      </section>
    </div>
  );
}
