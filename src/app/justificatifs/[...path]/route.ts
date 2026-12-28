import { NextResponse, type NextRequest } from "next/server";
import { SIGNED_URL_TTL_SECONDS } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

/**
 * Ouvre une pièce justificative du bucket privé « receipts » via une URL signée de 60 s.
 * Les politiques Storage décident : le déposant voit ses pièces, le Directeur financier toutes.
 * Le lien de l'application reste stable ; seule l'URL de redirection expire.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const objectPath = path.map(decodeURIComponent).join("/");

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) {
    return NextResponse.redirect(new URL("/connexion", request.url));
  }

  const { data, error } = await supabase.storage.from("receipts").createSignedUrl(objectPath, SIGNED_URL_TTL_SECONDS);
  if (error || !data?.signedUrl) {
    return new NextResponse("Pièce justificative introuvable ou accès refusé.", {
      status: 404,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  const response = NextResponse.redirect(data.signedUrl);
  response.headers.set("cache-control", "no-store");
  return response;
}
