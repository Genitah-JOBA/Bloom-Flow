import type { Metadata } from "next";
import { Suspense } from "react";
import { Clock, UserX } from "lucide-react";
import { AuthIcon, AuthShell } from "@/views/auth/auth-shell";
import { SignOutButton } from "@/views/auth/sign-out-button";

export const metadata: Metadata = { title: "Compte inactif" };

export default function InactiveAccountPage({ searchParams }: PageProps<"/compte-inactif">) {
  return (
    <Suspense fallback={<Pending />}>
      <Inactive searchParams={searchParams} />
    </Suspense>
  );
}

async function Inactive({ searchParams }: { searchParams: PageProps<"/compte-inactif">["searchParams"] }) {
  const { raison } = await searchParams;
  return raison === "profil" ? <ProfileExpired /> : <Pending />;
}

/** Compte jamais activé (en attente d'un rôle). */
function Pending() {
  return (
    <AuthShell
      overline="Accès au compte"
      icon={<AuthIcon icon={Clock} />}
      footer="Une fois votre rôle attribué, reconnectez-vous avec la même adresse."
      title="Compte en attente"
      description="Votre compte existe mais n'est pas encore activé. Le Directeur financier doit vous attribuer un rôle avant votre première connexion."
    >
      <SignOutButton variant="outline" />
    </AuthShell>
  );
}

/** Compte désactivé automatiquement : fiche personnelle incomplète après 15 jours. */
function ProfileExpired() {
  return (
    <AuthShell
      overline="Accès au compte"
      icon={<AuthIcon icon={UserX} />}
      footer="Après réactivation, vous aurez 15 jours pour compléter votre fiche dans « Mon profil »."
      title="Compte désactivé"
      description="Votre fiche personnelle (nom, CIN ou passeport, téléphone, adresse) n'a pas été complétée dans les 15 jours suivant la création du compte. Il a donc été désactivé automatiquement. Demandez au Directeur financier de le réactiver."
    >
      <SignOutButton variant="outline" />
    </AuthShell>
  );
}
