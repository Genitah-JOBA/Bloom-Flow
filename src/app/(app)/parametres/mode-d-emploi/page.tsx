import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Check, Minus } from "lucide-react";
import { loadCurrentUser } from "@/server/controllers/session.loaders";
import { can, PERMISSION_LABELS, PERMISSIONS, ROLE_LABELS, type Permission } from "@/shared/permissions";
import { PageHeader } from "@/views/layout/page-header";

export const metadata: Metadata = { title: "Mode d'emploi" };

type Guide = {
  id: string;
  title: string;
  /** Qui peut le faire (au moins une permission). */
  anyOf: Permission[];
  intro: string;
  steps: string[];
  link?: { href: string; label: string };
};

const GUIDES: Guide[] = [
  {
    id: "tableau-de-bord",
    title: "Lire le tableau de bord",
    anyOf: ["dashboard.view"],
    intro: "Le tableau de bord résume la trésorerie : soldes, flux du mois, factures impayées et dépenses en attente.",
    steps: [
      "Choisissez la zone en haut de page : « Ensemble » (tout), « National » (comptes et factures en ariary) ou « International » (euros et dollars, exprimés en euros).",
      "Les montants en devises sont convertis au taux saisi dans Entreprise. Si un taux manque, un bandeau le signale et ces montants sont exclus des totaux.",
      "Sous la courbe, passez de 12 à 6 mois, ou ouvrez « Voir les données en tableau » pour les chiffres exacts.",
      "Les cartes « Factures échues » et « Dépenses en attente » mènent directement aux écrans concernés.",
    ],
    link: { href: "/tableau-de-bord", label: "Ouvrir le tableau de bord" },
  },
  {
    id: "demande",
    title: "Demander une dépense",
    anyOf: ["expenses.submit"],
    intro: "On demande l'accord avant d'acheter : le reçu se joint après, une fois la dépense validée.",
    steps: [
      "Mes demandes › Nouvelle demande : montant, compte à débiter, catégorie, motif.",
      "Enregistrez en brouillon pour la compléter plus tard, ou soumettez-la : elle part dans la file de validation et n'est plus modifiable.",
      "Une fois validée, le compte est débité. Après l'achat, ouvrez la demande et joignez le reçu (photo ou PDF, 5 Mo maximum). Tant qu'il manque, la demande porte le badge « Justificatif manquant ».",
      "Une notification vous prévient quand elle est validée ou rejetée ; en cas de rejet, le motif s'affiche sur la demande.",
      "À la soumission, les autres cadres (DG, Directeur technique, Directeur financier) reçoivent une notification. Les vôtres arrivent dans Notifications, avec un compteur dans le menu.",
    ],
    link: { href: "/depenses/nouvelle", label: "Nouvelle demande" },
  },
  {
    id: "validation",
    title: "Valider ou rejeter",
    anyOf: ["expenses.approve"],
    intro: "Le Directeur financier est le seul à valider. Une dépense validée débite le compte immédiatement.",
    steps: [
      "Validation : les onglets séparent les demandes en attente, validées et rejetées.",
      "Validez, ou rejetez en indiquant obligatoirement le motif.",
      "Dans l'onglet « Validées », le filtre « Justificatif manquant » liste les dépenses dont le reçu n'a pas encore été joint.",
    ],
    link: { href: "/validation", label: "Ouvrir la validation" },
  },
  {
    id: "tresorerie",
    title: "Entrées, virements et corrections",
    anyOf: ["treasury.record"],
    intro: "Les entrées et virements sont enregistrés directement, sans circuit de validation.",
    steps: [
      "Transactions › Nouvelle entrée : un encaissement (vente, apport…) crédite le compte choisi.",
      "Transactions › Nouveau virement : déplace de l'argent entre deux comptes de même devise (par exemple Banque vers Caisse).",
      "Une opération validée ne se modifie jamais. Pour corriger une erreur, ouvrez-la et faites une contre-passation : une opération inverse qui annule l'effet sur le solde, en gardant l'historique.",
    ],
    link: { href: "/transactions", label: "Ouvrir les transactions" },
  },
  {
    id: "facturation",
    title: "Devis, factures et paiements",
    anyOf: ["invoices.manage"],
    intro: "Un devis accepté devient une facture en un clic ; le paiement crée l'entrée de trésorerie automatiquement.",
    steps: [
      "Clients : créez une entreprise (NIF, STAT, RCS) ou un particulier (nom, CIN).",
      "Devis et factures › Nouveau : ajoutez les lignes ; les totaux HT, TVA et TTC se calculent seuls. Un brouillon n'a pas de numéro.",
      "Émettez le document : il reçoit son numéro définitif (DEV-2026-0001, FAC-2026-0001) et ne se modifie plus. Téléchargez le PDF.",
      "Devis accepté › « Convertir en facture ». Facture réglée › « Enregistrer le paiement » : la facture passe en payée et l'entrée est créée sur le compte choisi.",
      "Les mentions légales, coordonnées bancaires et taux de change se règlent dans Entreprise.",
    ],
    link: { href: "/factures", label: "Ouvrir la facturation" },
  },
  {
    id: "exports",
    title: "Exporter le journal",
    anyOf: ["transactions.exportPdf", "transactions.exportSheets"],
    intro: "Les exports reprennent exactement la sélection affichée dans le journal des transactions.",
    steps: [
      "Transactions : filtrez par période, type, statut, compte ou catégorie.",
      "Cliquez sur PDF, CSV ou Excel. Le CSV s'ouvre directement dans Excel (accents et montants à la française).",
      "Un export est limité à 5 000 opérations ; au-delà, resserrez la période.",
    ],
    link: { href: "/transactions", label: "Ouvrir le journal" },
  },
  {
    id: "utilisateurs",
    title: "Inviter et gérer les utilisateurs",
    anyOf: ["users.manage"],
    intro: "Chaque collaborateur a un rôle ; un compte inactif ne peut plus se connecter.",
    steps: [
      "Utilisateurs › Ajouter un collaborateur : email, nom et rôle. Envoyez l'invitation par email, ou créez un lien d'invitation à transmettre vous-même (WhatsApp, Messenger…).",
      "Le collaborateur ouvre le lien, choisit son mot de passe, et arrive sur BloomFlow avec le rôle prévu.",
      "Dans la liste, chaque fiche montre les coordonnées de la personne. Modifiez son rôle ou son service, ou utilisez « Désactiver le compte » pour couper l'accès (« Activer le compte » pour le rétablir). Votre propre compte est verrouillé.",
      "Une fiche personnelle incomplète 15 jours après la création du compte entraîne sa désactivation automatique ; vous en êtes prévenu par une notification. Réactiver le compte donne 15 jours de plus.",
      "Journal d'audit : chaque création, modification ou suppression est tracée avec son auteur et les valeurs avant et après.",
    ],
    link: { href: "/utilisateurs", label: "Ouvrir les utilisateurs" },
  },
  {
    id: "compte",
    title: "Mon profil et mon mot de passe",
    anyOf: [],
    intro: "Vos informations personnelles et votre mot de passe.",
    steps: [
      "Cliquez sur votre nom en bas du menu pour ouvrir Mon profil : renseignez nom, prénom, CIN ou passeport, téléphone et adresse (tous obligatoires, sauf le prénom). Votre nom s'affiche ensuite partout dans BloomFlow ; le reste n'est visible que par vous et le Directeur financier.",
      "La fiche doit être complète dans les 15 jours suivant la création du compte : un bandeau rappelle la date limite. Passé ce délai, le compte est désactivé automatiquement (sauf celui du Directeur financier) et seul le Directeur financier peut le réactiver.",
      "Pour changer de mot de passe : « Changer mon mot de passe » sur la page Mon profil.",
      "Mot de passe oublié : sur l'écran de connexion, « Mot de passe oublié ? », puis suivez le lien reçu par email.",
    ],
    link: { href: "/profil", label: "Ouvrir mon profil" },
  },
];

export default function GuidePage() {
  return (
    <div className="mx-auto grid max-w-5xl gap-10">
      <PageHeader
        overline="Paramètres"
        title="Mode d'emploi"
        description="Les gestes essentiels de BloomFlow, selon votre rôle. Les rubriques qui ne vous concernent pas sont indiquées comme telles."
      />
      <Suspense fallback={<div aria-hidden className="h-60 animate-pulse rounded-lg bg-muted" />}>
        <Guides />
      </Suspense>
    </div>
  );
}

async function Guides() {
  const user = await loadCurrentUser();
  const permissions = Object.keys(PERMISSIONS) as Permission[];
  const allowed = (g: Guide) => g.anyOf.length === 0 || g.anyOf.some((p) => can(user.role, p));
  const ordered = [...GUIDES.filter(allowed), ...GUIDES.filter((g) => !allowed(g))];

  return (
    <div className="grid gap-12">
      <section aria-labelledby="acces" className="grid gap-4 rounded-xl border bg-card p-6">
        <div>
          <p className="type-overline">{ROLE_LABELS[user.role]}</p>
          <h2 id="acces" className="type-h3 mt-1">
            Vos accès
          </h2>
        </div>
        <ul className="grid gap-x-8 gap-y-1 sm:grid-cols-2">
          {permissions.map((permission) => {
            const ok = can(user.role, permission);
            return (
              <li key={permission} className="flex min-h-10 items-center gap-3 border-b border-border/70 py-2">
                {ok ? <Check aria-hidden className="size-4 shrink-0 text-brand" /> : <Minus aria-hidden className="size-4 shrink-0 text-muted-foreground" />}
                <span className={ok ? "text-foreground" : "text-muted-foreground"}>
                  {PERMISSION_LABELS[permission]}
                  <span className="sr-only">{ok ? " : autorisé" : " : non autorisé"}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <nav aria-label="Sommaire" className="grid gap-2">
        <h2 className="section-title">Sommaire</h2>
        <ol className="flex flex-wrap gap-2">
          {ordered.map((g) => (
            <li key={g.id}>
              <a
                href={`#${g.id}`}
                className={
                  allowed(g)
                    ? "inline-flex min-h-10 items-center rounded-md border bg-background px-3 text-sm font-medium text-foreground hover:border-brand"
                    : "inline-flex min-h-10 items-center rounded-md border border-dashed px-3 text-sm text-muted-foreground hover:text-foreground"
                }
              >
                {g.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <div className="grid gap-8">
        {ordered.map((g) => {
          const mine = allowed(g);
          return (
            <section key={g.id} id={g.id} aria-labelledby={`${g.id}-titre`} className="grid scroll-mt-24 gap-4 border-t pt-8">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <h2 id={`${g.id}-titre`} className="type-h3">
                  {g.title}
                </h2>
                {!mine && <span className="type-small rounded-full border px-2 py-0.5 text-muted-foreground">Hors de votre rôle</span>}
              </div>
              <p className="type-body max-w-3xl text-muted-foreground">{g.intro}</p>
              <ol className="grid max-w-3xl gap-3">
                {g.steps.map((step, i) => (
                  <li key={i} className="flex gap-3">
                    <span
                      aria-hidden
                      className="flex size-7 shrink-0 items-center justify-center rounded-full border border-brand/40 text-xs font-semibold text-foreground"
                    >
                      {i + 1}
                    </span>
                    <span className="type-body pt-0.5 text-foreground">{step}</span>
                  </li>
                ))}
              </ol>
              {mine && g.link && (
                <Link href={g.link.href} className="type-small w-fit font-medium text-brand underline-offset-4 hover:underline">
                  {g.link.label} →
                </Link>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
