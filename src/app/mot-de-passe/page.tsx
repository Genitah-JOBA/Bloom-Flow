import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { NewPasswordForm } from "@/components/auth/new-password-form";

export const metadata: Metadata = { title: "Nouveau mot de passe" };

// Accessible uniquement connecté (proxy) : on y arrive depuis un lien d'invitation
// ou de réinitialisation, qui ouvre une session temporaire.
export default function NewPasswordPage() {
  return (
    <AuthShell overline="Accès au compte" title="Choisissez votre mot de passe" description="Il vous servira à vous connecter à BloomFlow.">
      <NewPasswordForm />
    </AuthShell>
  );
}
