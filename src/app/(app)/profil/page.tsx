import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { loadMyProfile } from "@/server/controllers/profile.loaders";
import { ROLE_LABELS } from "@/shared/permissions";
import { PageHeader, TableSkeleton } from "@/views/layout/page-header";
import { ProfileForm } from "@/views/profile/profile-form";

export const metadata: Metadata = { title: "Mon profil" };

export default function ProfilePage() {
  return (
    <div className="mx-auto grid max-w-5xl gap-8">
      <PageHeader
        overline="Mon compte"
        title="Mon profil"
        description="Vos informations personnelles (toutes obligatoires, sauf le prénom). Votre nom et prénom s'affichent dans BloomFlow (demandes, validations, journal) ; le reste n'est visible que par vous et le Directeur financier."
      />
      <Suspense fallback={<TableSkeleton rows={6} />}>
        <Profile />
      </Suspense>
    </div>
  );
}

async function Profile() {
  const { user, details } = await loadMyProfile();
  return (
    <div className="grid gap-8">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border bg-card p-5 text-sm">
        <span>
          Rôle : <strong className="text-foreground">{ROLE_LABELS[user.role]}</strong>
        </span>
        <span>
          Compte : <strong className="text-foreground">{user.isActive ? "actif" : "inactif"}</strong>
        </span>
        <Link href="/mot-de-passe" className="font-medium text-brand underline-offset-4 hover:underline sm:ml-auto">
          Changer mon mot de passe
        </Link>
      </div>
      <ProfileForm details={details} email={user.email} />
    </div>
  );
}
