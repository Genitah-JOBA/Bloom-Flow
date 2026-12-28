import { Info, TriangleAlert } from "lucide-react";
import { Amount, Variation } from "@/components/bloomflow/amount";
import { KpiCard } from "@/components/bloomflow/kpi-card";
import { Logo, LogoIcon } from "@/components/bloomflow/logo";
import { StatusBadge } from "@/components/bloomflow/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

// Démonstration de la charte graphique (docs/charte-graphique/README.md).
const EXPENSES = [
  { ref: "DEP-2026-0042", label: "Fournitures de bureau", account: "Caisse", amount: 185000, status: "approved" },
  { ref: "DEP-2026-0043", label: "Transport client", account: "MVola", amount: 42000, status: "pending_approval" },
  { ref: "DEP-2026-0044", label: "Matériel photo", account: "Banque", amount: 1250000, status: "rejected" },
  { ref: "DEP-2026-0045", label: "Abonnement logiciel", account: "Orange Money", amount: 96000, status: "draft" },
] as const;

export const metadata = { title: "Charte graphique" };

export default function CharteGraphiquePage() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="dark bg-background px-8 py-8">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-6">
          <Logo size="lg" withTagline />
          <LogoIcon size={48} />
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-5xl gap-12 px-8 py-12">
        <section className="grid gap-6">
          <h2 className="section-title">1 · Trésorerie</h2>
          <div className="grid gap-6 md:grid-cols-2">
            <KpiCard
              label="Trésorerie"
              value="12 480 000"
              meta={
                <>
                  <Variation direction="up">+ 3,2 % ce mois</Variation>
                  <Variation direction="down">− 1 920 000</Variation>
                </>
              }
              action={<Button>Voir le détail</Button>}
            />
            <KpiCard
              inverse
              label="Solde total consolidé"
              value="48 215 300"
              meta={<span className="type-small text-muted-foreground">Caisse, Banque, MVola, Orange Money, Airtel Money</span>}
              action={<Button>Voir les comptes</Button>}
            />
          </div>
        </section>

        <section className="grid gap-6">
          <h2 className="section-title">2 · Dépenses à valider</h2>
          <p className="type-h2">
            Validez vos dépenses en toute <span className="type-script text-[1.15em] font-normal">sérénité</span>
          </p>
          <div className="overflow-hidden rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Référence</TableHead>
                  <TableHead>Libellé</TableHead>
                  <TableHead>Compte</TableHead>
                  <TableHead className="text-right">Montant</TableHead>
                  <TableHead>Statut</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {EXPENSES.map((e) => (
                  <TableRow key={e.ref}>
                    <TableCell className="type-code">{e.ref}</TableCell>
                    <TableCell>{e.label}</TableCell>
                    <TableCell>{e.account}</TableCell>
                    <TableCell className="text-right">
                      <Amount value={e.amount} sign="out" />
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={e.status} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button>Valider</Button>
            <Button variant="outline">Demander une correction</Button>
            <Button variant="destructive">Rejeter</Button>
            <Button variant="ghost">Annuler</Button>
          </div>
        </section>

        <section className="grid gap-6 md:grid-cols-2">
          <div className="grid content-start gap-4">
            <h2 className="section-title">3 · Formulaire</h2>
            <div className="grid gap-2">
              <Label htmlFor="montant">Montant (Ar)</Label>
              <Input id="montant" inputMode="decimal" placeholder="0,00" />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="motif">Motif</Label>
              <Input id="motif" placeholder="Ex. : achat de fournitures" />
            </div>
          </div>
          <div className="grid content-start gap-4">
            <h2 className="section-title">4 · Alertes</h2>
            <Alert variant="brand">
              <Info />
              <AlertTitle>Seuil de validation</AlertTitle>
              <AlertDescription>Au-delà de 500 000 Ar, la dépense passe par le service Finance.</AlertDescription>
            </Alert>
            <Alert variant="negative">
              <TriangleAlert />
              <AlertTitle>Solde insuffisant</AlertTitle>
              <AlertDescription>Le compte MVola ne couvre pas cette dépense.</AlertDescription>
            </Alert>
          </div>
        </section>
      </main>
    </div>
  );
}
