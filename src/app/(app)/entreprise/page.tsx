import type { Metadata } from "next";
import { Suspense } from "react";
import { EmptyState, PageHeader, TableSkeleton } from "@/views/layout/page-header";
import { CompanyForm } from "@/views/invoicing/company-form";
import { loadCompany } from "@/server/controllers/company.loaders";

export const metadata: Metadata = { title: "Entreprise" };

export default function CompanyPage() {
  return (
    <div className="mx-auto grid max-w-6xl gap-8">
      <PageHeader
        overline="Administration"
        title="Entreprise"
        description="Mentions légales et coordonnées d'Oddity in Bloom, reprises sur chaque devis et facture (NIF, STAT, RCS, règlement)."
      />
      <Suspense fallback={<TableSkeleton rows={8} />}>
        <Company />
      </Suspense>
    </div>
  );
}

async function Company() {
  const company = await loadCompany();
  if (!company) {
    return (
      <EmptyState title="Paramètres introuvables">
        La ligne « company_settings » n&apos;existe pas : exécutez la migration de la phase 3 dans Supabase.
      </EmptyState>
    );
  }
  return <CompanyForm company={company} />;
}
