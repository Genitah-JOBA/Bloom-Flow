import type { Metadata } from "next";
import { Suspense } from "react";
import { EmptyState, PageHeader, TableSkeleton } from "@/components/app/page-header";
import { CompanyForm } from "@/components/invoicing/company-form";
import { requirePermission } from "@/lib/auth/dal";
import { getCompanySettings } from "@/lib/data/invoicing";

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
  await requirePermission("invoices.manage");
  const company = await getCompanySettings();
  if (!company) {
    return (
      <EmptyState title="Paramètres introuvables">
        La ligne « company_settings » n&apos;existe pas : exécutez la migration de la phase 3 dans Supabase.
      </EmptyState>
    );
  }
  return <CompanyForm company={company} />;
}
