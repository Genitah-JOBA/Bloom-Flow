import { NextResponse, type NextRequest } from "next/server";
import { loadReceiptUrl } from "@/server/controllers/receipt.loaders";

/**
 * Ouvre une pièce justificative du bucket privé « receipts » via une URL signée de 60 s.
 * Le lien de l'application reste stable ; seule l'URL de redirection expire.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const url = await loadReceiptUrl(path.map(decodeURIComponent).join("/"));

  if (url === "unauthenticated") return NextResponse.redirect(new URL("/connexion", request.url));
  if (!url) {
    return new NextResponse("Pièce justificative introuvable ou accès refusé.", {
      status: 404,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  const response = NextResponse.redirect(url);
  response.headers.set("cache-control", "no-store");
  return response;
}
