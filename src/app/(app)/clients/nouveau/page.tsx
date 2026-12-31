import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { PageHeader, TableSkeleton } from "@/components/app/page-header";
import { ClientForm } from "@/components/invoicing/client-form";
import { requirePermission } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "Nouveau client" };

export default function NewClientPage({ searchParams }: PageProps<"/clients/nouveau">) {
  return (
    <div className="mx-auto grid max-w-6xl gap-8">
      <Link href="/clients" className="inline-flex min-h-10 w-fit items-center gap-2 text-sm font-medium text-brand hover:underline">
        <ArrowLeft aria-hidden className="size-4" />
        Clients
      </Link>
      <PageHeader overline="Facturation" title="Nouveau client" />
      <Suspense fallback={<TableSkeleton rows={4} />}>
        <NewClient searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function NewClient({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requirePermission("invoices.manage");
  const { next } = await searchParams;
  return <ClientForm next={next === "devis" || next === "facture" ? next : undefined} />;
}
