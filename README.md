# BloomFlow

Portail interne d'Oddity in Bloom : trésorerie (Caisse, Banque, Mobile Money), validation des dépenses par le Directeur financier, devis et factures.

- Cahier des charges : V1.3 du 20/12/2026
- Charte graphique : [docs/charte-graphique/](docs/charte-graphique/)
- Stack : Next.js 16 (App Router, Cache Components), TypeScript, Tailwind CSS 4, shadcn/ui, Supabase (PostgreSQL, Auth, Storage), Zod

## Avancement

| Phase | Contenu | État |
|---|---|---|
| 1 | Socle : schéma SQL, triggers de solde et d'audit, RLS, buckets, connexion | **Livrée** |
| 2 | Trésorerie et validation des dépenses : comptes et catégories, demandes de dépense (reçu joint après validation), file de validation, entrées, virements, contre-passation, journal filtrable | **Livrée** (à tester sur un vrai Supabase) |
| 3 | Facturation : répertoire clients (NIF, STAT, RCS), éditeur de devis et factures, conversion devis → facture, PDF, encaissement automatique, mentions de l’entreprise | **Livrée** (à tester sur un vrai Supabase) |
| 4 | Tableau de bord, exports, mise en production | À venir |

## Installation

### 1. Créer le projet Supabase

1. Créez un projet sur [supabase.com](https://supabase.com). Choisissez de préférence une région proche de Madagascar, par exemple Europe (Francfort).
2. Dans **SQL Editor**, exécutez dans l'ordre :
   - [supabase/migrations/20261220000100_socle.sql](supabase/migrations/20261220000100_socle.sql) : tables, triggers, RLS et buckets ;
   - [supabase/migrations/20261229000100_solde_initial_modifiable.sql](supabase/migrations/20261229000100_solde_initial_modifiable.sql) : solde initial modifiable tant que le compte n'a aucun mouvement ;
   - [supabase/migrations/20261229000200_recu_apres_validation.sql](supabase/migrations/20261229000200_recu_apres_validation.sql) : le reçu se joint après la validation ;
   - [supabase/migrations/20261231000100_facturation.sql](supabase/migrations/20261231000100_facturation.sql) : facturation (numéro attribué à l’émission, cycle de vie, conversion, encaissement, paramètres de l’entreprise) ;
   - [supabase/migrations/20261231000200_client_particulier.sql](supabase/migrations/20261231000200_client_particulier.sql) : clients particuliers (nom et prénom, CIN) en plus des entreprises ;
   - [supabase/seed.sql](supabase/seed.sql) : comptes Caisse, Banque, MVola, Orange Money et Airtel Money, plus les catégories de départ.
3. Dans **Authentication > Sign In / Providers**, **désactivez « Allow new users to sign up »**. BloomFlow est réservé aux collaborateurs : les comptes sont créés sur invitation uniquement.
4. Dans **Authentication > URL Configuration**, renseignez l'URL du site (`http://localhost:3000` en développement) et ajoutez `http://localhost:3000/auth/confirm` aux URL de redirection.
5. **Modèles d’email** : rien à modifier. BloomFlow fonctionne avec les modèles par défaut de Supabase (liens d’invitation et de réinitialisation).
   - Sans SMTP personnalisé, Supabase n’envoie qu’environ 2 emails par heure, et uniquement aux membres de votre organisation Supabase. Pour inviter des collaborateurs par email, configurez un SMTP (Authentication > Emails > Set up SMTP, par exemple Resend ou Brevo en offre gratuite).
   - En attendant, créez les comptes directement (voir l’étape 3 ci-dessous).

### 2. Configurer l'application

```bash
cp .env.example .env.local   # puis renseignez l'URL et la clé « publishable » (Project Settings > API)
npm install
npm run dev                  # http://localhost:3000
```

### 3. Créer les utilisateurs

Créez chaque collaborateur depuis **Authentication > Users > Add user > Create new user** : email, mot de passe provisoire, et cochez **Auto Confirm User**. Il pourra changer ce mot de passe sur `/mot-de-passe`. Avec un SMTP configuré, vous pouvez aussi l’inviter par email (**Invite user**). À sa première connexion, le profil est créé automatiquement, mais **inactif**, avec le rôle par défaut « Investisseur ». Un profil inactif n'a accès à rien.

Pour le premier Directeur financier, exécutez dans le SQL Editor (une seule fois) :

```sql
update public.profiles set role = 'admin', is_active = true where email = 'daf@exemple.mg';
```

Ensuite, pour activer les autres comptes et leur attribuer un rôle (`dg`, `cto`, `admin`, `investor`), en attendant l'écran « Utilisateurs » prévu en phase 4 :

```sql
update public.profiles set role = 'dg', is_active = true where email = 'dg@exemple.mg';
```

> Le rôle n'est jamais lu dans les métadonnées modifiables par l'utilisateur. Seul `raw_app_meta_data.role` est lu (défini côté serveur, par exemple via l'API d'administration) : il crée directement un profil actif avec ce rôle.

## Rôles et permissions

| Module | DG (`dg`) | Directeur technique (`cto`) | Directeur financier (`admin`) | Investisseur (`investor`) |
|---|---|---|---|---|
| Tableau de bord et soldes | Oui | Oui | Oui | Non |
| Transactions | Ses demandes | Ses demandes | Toutes | Toutes, en lecture seule |
| Demande de dépense (+ reçu) | Oui | Oui | Oui | Non |
| Validation / rejet | Non | Non | Oui | Non |
| Entrées et virements, devis et factures, comptes, audit, utilisateurs | Non | Non | Oui | Non |
| Export PDF | Non | Non | Oui | Oui |

Ces permissions sont appliquées à trois niveaux :

1. **Proxy** ([src/proxy.ts](src/proxy.ts)) : redirige vers `/connexion` tout visiteur non connecté.
2. **Application** ([src/lib/auth/dal.ts](src/lib/auth/dal.ts), [src/lib/auth/permissions.ts](src/lib/auth/permissions.ts)) : `requireUser()` et `requirePermission()` dans chaque page et chaque Server Action.
3. **Base de données** : RLS sur 100 % des tables, plus des triggers qui imposent les règles métier. **C'est ce niveau qui fait foi.**

## Règles garanties par la base

- **Montants** : `NUMERIC(15,2)`, jamais en flottant.
- **Soldes** : non modifiables depuis l'API. Ils ne bougent que lorsqu'une transaction est approuvée (trigger atomique).
- **Circuit des dépenses** : `draft` → `pending_approval` → `approved` | `rejected`.
  - Un brouillon n'est modifiable et supprimable que par son créateur.
  - Une demande en attente est verrouillée ; seul le Directeur financier la valide ou la rejette, et un rejet exige un motif.
- **Justificatif** : facultatif au moment de la demande, puisqu'on demande l'accord avant d'acheter. Après validation (le compte est débité), seul le demandeur peut joindre le reçu, une seule fois, sans rien modifier d'autre. Tant qu'il manque, la dépense porte le badge « Justificatif manquant », et le Directeur financier la retrouve sur la page Validation. Le fichier est déposé dans le dossier de son auteur (bucket privé `receipts`, JPG, PNG ou PDF, 5 Mo maximum).
- **Virements internes** : un débit et un crédit simultanés, uniquement entre comptes de même devise.
- **Inaltérabilité** :
  - une transaction approuvée ne se modifie ni ne se supprime ; on la corrige par contre-passation (`reverses_id`) ;
  - une facture payée est figée ;
  - seul un brouillon de devis ou de facture se supprime.
- **Numérotation** : séquentielle et inaltérable (`DEV-2026-0001`, `FAC-2026-0001`), attribuée à l’**émission** (un brouillon n’a pas de numéro, donc aucun trou si on le supprime). La date d’émission devient celle du jour (Antananarivo). Les totaux HT, TVA et TTC sont calculés à partir des lignes.
- **Cycle de vie** :
  - devis : `draft` → `sent` → `accepted` | `declined` | `cancelled` ;
  - facture : `draft` → `sent` → `paid` | `cancelled`. « Échue » est calculé à l’affichage (émise et échéance dépassée).
  - Un document émis ne se modifie plus. Seul un brouillon avec au moins une ligne peut être émis.
- **Conversion** : un devis accepté devient une facture brouillon en un clic (`convert_quote_to_invoice`), une seule fois (hors factures annulées).
- **Encaissement** : `record_invoice_payment` crée une entrée approuvée du montant TTC, sur un compte de la devise de la facture, et passe la facture en « payée » dans la même transaction. Si cette entrée est contre-passée, la facture redevient « émise ».
- **Journal d'audit** : chaque création, modification ou suppression y est enregistrée avec l'auteur et les valeurs avant et après. Le journal n'accepte que des ajouts : modification, suppression et `TRUNCATE` y sont interdits, même au `service_role`.

## Scripts

| Commande | Rôle |
|---|---|
| `npm run dev` | Serveur de développement |
| `npm run build` | Build de production |
| `npm run lint` | ESLint |
| `npm run test:db` | Teste la migration et les règles ci-dessus (121 vérifications). Tourne sur PGlite, une version de PostgreSQL qui s'exécute localement, sans Supabase ni Docker. |

## Structure

```
supabase/
  migrations/   schéma SQL, à exécuter dans l'ordre des noms
  seed.sql      données de départ
  tests/        tests de la base (PGlite)
src/
  proxy.ts      rafraîchissement de session + redirection
  app/
    (app)/      écrans connectés : accueil, comptes, depenses, validation, transactions, charte
    justificatifs/  ouverture d’une pièce par URL signée de 60 s
    connexion/, mot-de-passe/, mot-de-passe-oublie/, compte-inactif/
    auth/confirm/  arrivée des liens d'invitation et de réinitialisation
  lib/
    auth/       DAL, permissions, Server Actions d'authentification
    actions/    Server Actions métier (trésorerie)
    data/       lectures côté serveur (soumises à la RLS)
    supabase/   clients serveur/navigateur/proxy, types du schéma
    validation/ schémas Zod partagés client/serveur
  components/
    app/        navigation, menu utilisateur
    auth/       formulaires d'authentification
    bloomflow/  logo, montants, statuts, cartes KPI
    ui/         composants shadcn/ui adaptés à la charte
```
# Bloom-Flow
