import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Plus, Search } from "lucide-react";
import { Flash } from "@/components/app/flash";
import { EmptyState, PageHeader, TableSkeleton } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CLIENT_KIND_LABEL, fiscalLine } from "@/lib/invoicing/labels";
import { requirePermission } from "@/lib/auth/dal";
import { getClients } from "@/lib/data/invoicing";

export const metadata: Metadata = { title: "Clients" };

export default function ClientsPage({ searchParams }: PageProps<"/clients">) {
  return (
    <div className="mx-auto grid max-w-6xl gap-8">
      <PageHeader
        overline="Facturation"
        title="Clients"
        description="Le répertoire des clients d'Oddity in Bloom, avec leurs identifiants fiscaux (NIF, STAT, RCS)."
        actions={
          <Button asChild size="lg">
            <Link href="/clients/nouveau">
              <Plus aria-hidden />
              Nouveau client
            </Link>
          </Button>
        }
      />
      <Suspense>
        <Flash searchParams={searchParams} messages={{ supprime: "Client supprimé." }} />
      </Suspense>
      <Suspense fallback={<TableSkeleton />}>
        <ClientList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ClientList({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requirePermission("invoices.manage");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 100) : "";
  const clients = await getClients(q || undefined);

  return (
    <div className="grid gap-4">
      <form role="search" className="flex max-w-md gap-2">
        <label htmlFor="q" className="sr-only">
          Rechercher un client
        </label>
        <div className="relative flex-1">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input id="q" name="q" type="search" defaultValue={q} placeholder="Nom, contact, email, NIF ou CIN" className="pl-9" />
        </div>
        <Button type="submit" variant="outline">
          Rechercher
        </Button>
      </form>

      {!clients.length ? (
        <EmptyState title={q ? "Aucun client trouvé" : "Aucun client pour l'instant"}>
          {q ? "Essayez un autre nom ou un autre numéro (NIF, CIN)." : "Créez votre premier client pour établir un devis ou une facture."}
        </EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Client</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Identifiants</TableHead>
                <TableHead className="text-right">Documents</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {clients.map((c) => (
                <TableRow key={c.id} className="relative">
                  <TableCell>
                    <Link href={`/clients/${c.id}`} className="font-medium after:absolute after:inset-0 hover:underline">
                      {c.name}
                    </Link>
                    <span className="type-small block text-muted-foreground">{CLIENT_KIND_LABEL[c.kind]}</span>
                  </TableCell>
                  <TableCell>
                    <span className="block">{c.contact_name ?? "—"}</span>
                    <span className="type-small text-muted-foreground">{[c.email, c.phone].filter(Boolean).join(" · ")}</span>
                  </TableCell>
                  <TableCell className="type-small text-muted-foreground">{fiscalLine(c) || "—"}</TableCell>
                  <TableCell className="type-amount text-right">{c.documents}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
