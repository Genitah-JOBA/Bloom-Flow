import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { SignOutButton } from "@/components/auth/sign-out-button";

export const metadata: Metadata = { title: "Compte en attente d'activation" };

export default function InactiveAccountPage() {
  return (
    <AuthShell
      title="Compte en attente"
      description="Votre compte existe mais n'est pas encore activé. Le Directeur financier doit vous attribuer un rôle avant votre première connexion."
    >
      <SignOutButton variant="outline" />
    </AuthShell>
  );
}
