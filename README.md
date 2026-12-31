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
| 4 | Tableau de bord (vues Ensemble, National et International ; indicateurs, courbe entrées/sorties, dépenses par poste, alertes), exports CSV, Excel et PDF, journal d’audit, utilisateurs et rôles, matrice de sécurité par rôle | **Écrite** (à tester sur un vrai Supabase) ; reste la mise en production |

## Installation

### 1. Créer le projet Supabase

1. Créez un projet sur [supabase.com](https://supabase.com). Choisissez de préférence une région proche de Madagascar, par exemple Europe (Francfort).
2. Dans **SQL Editor**, exécutez dans l'ordre :
   - [supabase/migrations/20261220000100_socle.sql](supabase/migrations/20261220000100_socle.sql) : tables, triggers, RLS et buckets ;
   - [supabase/migrations/20261229000100_solde_initial_modifiable.sql](supabase/migrations/20261229000100_solde_initial_modifiable.sql) : solde initial modifiable tant que le compte n'a aucun mouvement ;
   - [supabase/migrations/20261229000200_recu_apres_validation.sql](supabase/migrations/20261229000200_recu_apres_validation.sql) : le reçu se joint après la validation ;
   - [supabase/migrations/20261231000100_facturation.sql](supabase/migrations/20261231000100_facturation.sql) : facturation (numéro attribué à l’émission, cycle de vie, conversion, encaissement, paramètres de l’entreprise) ;
   - [supabase/migrations/20261231000200_client_particulier.sql](supabase/migrations/20261231000200_client_particulier.sql) : clients particuliers (nom et prénom, CIN) en plus des entreprises ;
   - [supabase/migrations/20261231000300_tableau_de_bord.sql](supabase/migrations/20261231000300_tableau_de_bord.sql) : indicateurs du tableau de bord (fonctions agrégées réservées au DG, au CTO et au Directeur financier) et taux de change EUR/USD ;
   - [supabase/migrations/20261231000400_tableau_de_bord_zones.sql](supabase/migrations/20261231000400_tableau_de_bord_zones.sql) : vues « National » (ariary) et « International » (devises) du tableau de bord ;
   - [supabase/migrations/20261231000500_international_euro_profils.sql](supabase/migrations/20261231000500_international_euro_profils.sql) : vue International exprimée en euros, et fiches personnelles des collaborateurs (nom, prénom, CIN ou passeport, téléphone, adresse) ;
   - [supabase/migrations/20261231000600_notifications.sql](supabase/migrations/20261231000600_notifications.sql) : notifications internes — les cadres (DG, Directeur technique, Directeur financier) sont prévenus de chaque demande de dépense soumise par un autre ;
   - [supabase/migrations/20261231000700_notifications_decision.sql](supabase/migrations/20261231000700_notifications_decision.sql) : le demandeur est prévenu quand sa demande est validée ou rejetée (avec le motif) ;
   - [supabase/migrations/20261231000800_profil_obligatoire_15_jours.sql](supabase/migrations/20261231000800_profil_obligatoire_15_jours.sql) : fiche personnelle obligatoire sous 15 jours — au-delà, le compte est désactivé automatiquement (pg_cron, toutes les heures, et vérification à chaque connexion) et le Directeur financier est notifié ;
   - [supabase/migrations/20261231000900_flux_et_paiements.sql](supabase/migrations/20261231000900_flux_et_paiements.sql) : flux interne / externe des opérations, et détails des paiements reçus par banque ou Mobile Money (émetteur, numéro, date de l'envoi) ;
   - [supabase/migrations/20261231001000_tableau_de_bord_taux_manquants.sql](supabase/migrations/20261231001000_tableau_de_bord_taux_manquants.sql) : le bandeau « taux manquant » ne signale plus l'euro dans la vue International quand il n'y a pas de dollars ;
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

Ensuite, le Directeur financier gère les autres comptes dans l’écran **Utilisateurs** : rôle (`dg`, `cto`, `admin`, `investor`), service, activation. Personne ne peut modifier son propre rôle ni désactiver son propre compte.

- **Invitation depuis BloomFlow** (Utilisateurs › Ajouter un collaborateur) : renseignez `SUPABASE_SECRET_KEY` côté serveur (voir `.env.example`). Deux possibilités :
  - **Envoyer par email** : Supabase envoie le message (SMTP nécessaire pour écrire à des personnes hors du projet Supabase) ;
  - **Créer un lien d’invitation** : aucun email, le lien s’affiche et se transmet par WhatsApp ou Messenger. Il expire selon le réglage « Email OTP Expiration » de Supabase (1 h par défaut, 24 h au maximum). Tant que la personne ne s’est jamais connectée, un nouveau lien peut être créé depuis la liste.
- Dans les deux cas, le compte est actif avec le rôle choisi dès sa création.

> Le rôle n'est jamais lu dans les métadonnées modifiables par l'utilisateur. Seul `raw_app_meta_data.role` est lu (défini côté serveur, par exemple via l'API d'administration) : il crée directement un profil actif avec ce rôle.

## Rôles et permissions

| Module | DG (`dg`) | Directeur technique (`cto`) | Directeur financier (`admin`) | Investisseur (`investor`) |
|---|---|---|---|---|
| Tableau de bord et soldes | Oui | Oui | Oui | Non |
| Transactions | Ses demandes | Ses demandes | Toutes | Toutes, en lecture seule |
| Demande de dépense (+ reçu) | Oui | Oui | Oui | Non |
| Validation / rejet | Non | Non | Oui | Non |
| Entrées et virements, devis et factures, comptes, audit, utilisateurs | Non | Non | Oui | Non |
| Export PDF des transactions | Non | Non | Oui | Oui |
| Exports CSV et Excel | Non | Non | Oui | Non |

Ces permissions sont appliquées à trois niveaux :

1. **Proxy** ([src/proxy.ts](src/proxy.ts)) : redirige vers `/connexion` tout visiteur non connecté.
2. **Application** ([src/server/services/session.service.ts](src/server/services/session.service.ts), [src/shared/permissions.ts](src/shared/permissions.ts)) : `requireUser()` et `requirePermission()` dans chaque loader et chaque Server Action.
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
- **Tableau de bord** : le DG et le CTO ne lisent pas les transactions des autres (RLS). Les indicateurs passent donc par des fonctions qui ne renvoient que des **agrégats** (`dashboard_summary`, `dashboard_monthly`, `dashboard_expenses_by_category`), refusées à l’Investisseur. Le détail des factures échues n’est renvoyé qu’au Directeur financier. Les comptes en euros et en dollars sont convertis avec les taux saisis dans **Entreprise** ; une devise sans taux est signalée et exclue du solde consolidé.
- **Journal d'audit** : chaque création, modification ou suppression y est enregistrée avec l'auteur et les valeurs avant et après. Le journal n'accepte que des ajouts : modification, suppression et `TRUNCATE` y sont interdits, même au `service_role`.

## Scripts

| Commande | Rôle |
|---|---|
| `npm run dev` | Serveur de développement |
| `npm run build` | Build de production |
| `npm run lint` | ESLint |
| `npm run test:db` | Teste la migration et les règles ci-dessus (275 vérifications, dont une matrice de visibilité par rôle sur chaque table). Tourne sur PGlite, une version de PostgreSQL qui s'exécute localement, sans Supabase ni Docker. |

## Mise en production (Vercel + Supabase Cloud)

1. **Supabase** : exécutez toutes les migrations dans l’ordre (voir « Installation »), puis le seed. Vérifiez que les inscriptions publiques sont désactivées et qu’un SMTP est configuré.
2. **Vercel** : importez le dépôt Git (framework Next.js détecté, aucune commande à changer). Dans **Settings > Environment Variables** :

   | Variable | Valeur | Exposée au navigateur |
   |---|---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | URL du projet Supabase | Oui (publique par conception) |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | clé « publishable » | Oui (publique, la RLS protège les données) |
   | `NEXT_PUBLIC_SITE_URL` | URL de production, par exemple `https://bloomflow.vercel.app` | Oui |
   | `SUPABASE_SECRET_KEY` | clé secrète (facultative, pour les invitations) | **Non** : jamais de préfixe `NEXT_PUBLIC_` |

3. **Supabase > Authentication > URL Configuration** : Site URL = l’URL de production ; ajoutez `https://<votre-domaine>/auth/confirm` aux URL de redirection (gardez celle de `localhost` pour le développement).
4. **Vérifications après le premier déploiement** : connexion avec chaque rôle, une demande de dépense puis sa validation, une facture émise puis son PDF, un export CSV, Excel et PDF, et le journal d’audit.

L’application envoie des en-têtes de sécurité sur toutes les réponses (`X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`), voir [next.config.ts](next.config.ts). Vercel ajoute HSTS.

## Architecture (MVC)

Le front et le back sont dans le même projet Next.js, mais dans des couches séparées. Des règles ESLint (`no-restricted-imports` dans [eslint.config.mjs](eslint.config.mjs)) **refusent** tout import qui franchit une frontière interdite, et `npm run lint` échoue.

| Couche | Dossier | Rôle | Peut importer |
|---|---|---|---|
| **Model** | `src/server/models` | Seul accès à Supabase (tables, RPC, Storage). Une écriture renvoie un `Result`, dont le message d'erreur est déjà traduit. | `server/db`, `shared` |
| **Controller** | `src/server/controllers` | Les `*.actions.ts` sont les Server Actions des formulaires ; les `*.loaders.ts` fournissent les données d'une page. Ils vérifient la session et la permission, valident avec Zod, puis appellent les models. | models, services, `shared` |
| **Service** | `src/server/services` | Session (`requireUser`, `requirePermission`) et Supabase Auth. | models, `server/db`, `shared` |
| **View** | `src/views` | Composants React (UI, formulaires, PDF). Ils reçoivent leurs données en props et n'appellent que des Server Actions. | `shared`, `*.actions` |
| **Routage** | `src/app` | Pages, layouts et routes : ils appellent un loader, puis rendent les vues. | loaders, actions, views, `shared` |
| **Commun** | `src/shared` | Types du domaine et du schéma, validation Zod, formats, permissions, totaux. | rien d'autre |

Une requête suit ce chemin :
1. une page de `src/app` appelle un loader (controller) ;
2. le loader appelle un model ;
3. le model interroge Supabase, où la RLS et les triggers s'appliquent ;
4. les données reviennent à la page, qui les passe à une vue.

```
supabase/
  migrations/   schéma SQL, à exécuter dans l'ordre des noms
  seed.sql      données de départ
  tests/        tests de la base (PGlite)
src/
  proxy.ts      rafraîchissement de session + redirection
  app/          routage : écrans connectés (app), connexion, routes PDF / justificatifs / auth
  server/
    db/           client Supabase serveur, session du proxy, traduction des erreurs
    models/       account, category, profile, transaction, receipt, client, invoice, company, dashboard, audit
    services/     session.service (contrôle d'accès), auth.service (Supabase Auth)
    controllers/  *.actions.ts (Server Actions) et *.loaders.ts (données des pages)
  views/
    ui/         composants shadcn/ui adaptés à la charte
    layout/     navigation, en-têtes de page, messages
    auth/, treasury/, invoicing/, forms/, brand/   écrans et formulaires
    dashboard/  courbe entrées/sorties (Recharts) et dépenses par poste
    exports/    CSV et Excel du journal
    admin/      journal d'audit, utilisateurs
    pdf/        PDF des devis, factures et du journal (+ polices)
    services/   client Supabase du navigateur (liens d'email, dépôt des justificatifs)
  shared/
    types/      types du schéma et du domaine
    validation/ schémas Zod partagés client/serveur
    invoicing/  libellés et calcul des totaux
    format.ts, permissions.ts, config.ts, utils.ts
```

Deux opérations du navigateur passent directement par Supabase, sans le back : l'ouverture de session depuis un lien d'email, et le dépôt d'un justificatif dans le bucket privé `receipts` (le fichier ne transite donc pas par le serveur). Les politiques RLS et Storage s'appliquent quand même aux deux.
# Bloom-Flow
