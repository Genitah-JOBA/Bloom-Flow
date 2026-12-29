import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";

export const metadata: Metadata = { title: "Mot de passe oublié" };

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      overline="Accès au compte"
      title="Mot de passe oublié"
      description="Saisissez votre adresse : vous recevrez un lien pour choisir un nouveau mot de passe."
      footer="Le lien n'arrive pas ? Vérifiez vos courriers indésirables, ou contactez le Directeur financier."
    >
      <ForgotPasswordForm />
    </AuthShell>
  );
}
