import type { Metadata } from "next";
import Link from "next/link";
import { ShieldX } from "lucide-react";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Accès refusé" };

export default function AccessDeniedPage() {
  return (
    <div className="mx-auto grid max-w-xl justify-items-start gap-4 py-10">
      <ShieldX aria-hidden className="size-10 text-brand" />
      <h1 className="type-h1">Accès refusé</h1>
      <p className="type-body text-muted-foreground">
        Votre rôle ne donne pas accès à cette page. Si vous pensez que c&apos;est une erreur, adressez-vous au Directeur
        financier.
      </p>
      <Button asChild>
        <Link href="/">Retour à l&apos;accueil</Link>
      </Button>
    </div>
  );
}
