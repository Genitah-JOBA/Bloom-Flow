import type { Metadata } from "next";
import { Clock } from "lucide-react";
import { AuthIcon, AuthShell } from "@/components/auth/auth-shell";
import { SignOutButton } from "@/components/auth/sign-out-button";

export const metadata: Metadata = { title: "Compte en attente d'activation" };

export default function InactiveAccountPage() {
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
