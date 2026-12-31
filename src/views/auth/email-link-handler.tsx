"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { createClient } from "@/views/services/supabase-browser";
import { FormMessage } from "./form-parts";

const noopSubscribe = () => () => {};
const readHash = () => window.location.hash;
const serverHash = () => "";

/**
 * Lien d'invitation envoyé avec le modèle d'email par défaut de Supabase : après vérification,
 * Supabase renvoie vers le site avec la session dans le fragment d'URL
 * (#access_token=…&refresh_token=…&type=invite). Le fragment n'atteint jamais le serveur :
 * on l'ouvre ici, côté navigateur, puis on envoie l'utilisateur choisir son mot de passe.
 */
export function EmailLinkHandler() {
  const router = useRouter();
  const hash = useSyncExternalStore(noopSubscribe, readHash, serverHash);
  const params = new URLSearchParams(hash.slice(1));
  const hasTokens = params.has("access_token") && params.has("refresh_token");
  const linkError = params.get("error_code") ?? params.get("error");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const current = new URLSearchParams(window.location.hash.slice(1));
    const accessToken = current.get("access_token");
    const refreshToken = current.get("refresh_token");
    if (!accessToken || !refreshToken) return;

    // Retire les jetons de la barre d'adresse et de l'historique.
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    const type = current.get("type");
    createClient()
      .auth.setSession({ access_token: accessToken, refresh_token: refreshToken })
      .then(({ error }) => {
        if (error) {
          setFailed(true);
          return;
        }
        router.replace(type === "invite" || type === "recovery" ? "/mot-de-passe" : "/");
        router.refresh();
      });
  }, [router]);

  if (failed) {
    return (
      <div className="mb-5">
        <FormMessage message="Ce lien n'est plus valide. Demandez-en un nouveau." />
      </div>
    );
  }
  if (hasTokens) {
    return (
      <p role="status" className="type-small mb-5 flex items-center gap-2 text-muted-foreground">
        <LoaderCircle aria-hidden className="size-4 animate-spin" />
        Ouverture de votre invitation…
      </p>
    );
  }
  if (linkError) {
    return (
      <div className="mb-5">
        <FormMessage
          message={
            linkError === "otp_expired"
              ? "Ce lien a expiré ou a déjà servi. Demandez une nouvelle invitation au Directeur financier, ou utilisez « Mot de passe oublié »."
              : "Ce lien n'est pas valide. Demandez-en un nouveau."
          }
        />
      </div>
    );
  }
  return null;
}
