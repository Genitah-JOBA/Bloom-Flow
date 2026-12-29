import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/auth-shell";
import { EmailLinkHandler } from "@/components/auth/email-link-handler";
import { LoginForm } from "@/components/auth/login-form";
import { SetupNotice } from "@/components/auth/setup-notice";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const metadata: Metadata = { title: "Connexion" };

export default function SignInPage() {
  return (
    <AuthShell
      title="Connexion"
      description="Connectez-vous avec l'adresse email de votre compte BloomFlow."
      footer="Pas encore de compte ? Les accès sont créés par le Directeur financier."
    >
      {isSupabaseConfigured() ? (
        <>
          {/* Les liens d'invitation (modèle d'email par défaut) arrivent ici avec la session dans l'URL. */}
          <EmailLinkHandler />
          <Suspense>
            <LoginForm />
          </Suspense>
        </>
      ) : (
        <SetupNotice />
      )}
    </AuthShell>
  );
}
