import "server-only";
import { headers } from "next/headers";

const isLocal = (host: string) => /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);

/**
 * URL publique de l'application, pour les liens d'invitation et de mot de passe.
 * NEXT_PUBLIC_SITE_URL est prioritaire, sauf s'il pointe vers localhost alors que
 * la requête vient d'ailleurs (variable copiée de .env.local vers Vercel par erreur) :
 * on prend alors le domaine réellement utilisé.
 */
export async function publicSiteUrl(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? process.env.VERCEL_PROJECT_PRODUCTION_URL ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (isLocal(host) ? "http" : "https");
  const fromRequest = `${proto}://${host}`;

  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "");
  if (!configured) return fromRequest;
  try {
    if (isLocal(new URL(configured).host) && !isLocal(host)) return fromRequest;
  } catch {
    return fromRequest;
  }
  return configured;
}
