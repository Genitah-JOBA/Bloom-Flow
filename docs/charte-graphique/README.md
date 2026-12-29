# Charte graphique BloomFlow

Référence : [Charte graphique.pdf](Charte%20graphique.pdf). Ce document explique comment la charte est appliquée dans le code (Tailwind CSS 4 + shadcn/ui).

**Règle absolue : aucun dégradé.** Uniquement des aplats.

## Couleurs

| Nom | Hex | Usage | Classe Tailwind |
|---|---|---|---|
| Espresso | `#1F130E` | Fonds sombres, grands titres | `bg-espresso`, `text-heading` |
| Chocolat | `#4A2C1D` | Texte sur fond clair, bouton principal | `text-foreground`, `bg-primary` |
| Cuivre | `#9A5F2E` | Accent sur fond clair | `text-brand` (thème clair) |
| Caramel | `#D9A066` | Accent sur fond sombre | `text-brand` (thème sombre) |
| Crème | `#F4EBDD` | Fonds clairs (cartes), texte sur sombre | `bg-card` |
| Sable | `#E4D5C0` | Cartes, surfaces, bordures, en-têtes de tableau | `bg-secondary`, `border-border` |
| Positif | `#3F6B3C` | Gains, hausses | `text-positive`, `bg-positive-bg` |
| Négatif | `#A8322A` | Pertes, alertes | `text-negative`, `bg-negative-bg`, `destructive` |

Utilisez de préférence les classes de **rôle** (`brand`, `heading`, `primary`…), qui changent d'elles-mêmes entre thème clair et sombre. Les classes de **palette** (`bg-espresso`, `text-caramel`…) gardent toujours la même couleur.

### Règles de couleur

- Le vert et le rouge servent **uniquement** à indiquer le sens d'un montant (composant `Variation`) et les alertes. Ils ne remplacent jamais la couleur de marque.
- Cuivre sur fond clair, Caramel sur fond sombre. **Jamais de Caramel sur Crème** (contraste 1,9:1).
- Cuivre sur Crème donne 4,4:1. Réservez-le aux textes de 18 px et plus (ou 14 px en gras) et aux éléments d'interface. Sur le fond de page `#FBF7F1`, il atteint 4,9:1.

### Teintes dérivées (ajoutées pour l'interface)

La charte ne définit pas ces nuances. Elles sont dérivées de la palette, et leur contraste a été vérifié (WCAG AA).

| Rôle | Clair | Sombre |
|---|---|---|
| Fond de page | `#FBF7F1` | `#1F130E` (Espresso) |
| Carte | `#F4EBDD` (Crème) | `#2B1C15` |
| Texte secondaire | `#6E5444` (5,9:1) | `#C4AE95` (7,7:1) |
| Bord des champs | `#9C7F63` (3,5:1) | `#8A6A52` (3,3:1) |
| Fond positif / négatif | `#E1EAD9` / `#F5DCD6` | `#22341F` / `#3A1A15` |
| Texte positif / négatif | `#3F6B3C` / `#A8322A` | `#8FBF87` / `#E8806F` |

## Typographies

| Police | Usage | Classe |
|---|---|---|
| Libre Baskerville Bold | Titres et « Bloom » | `font-heading`, `type-display`, `type-h1`, `type-h2`, `type-h3`, `section-title` |
| Pacifico | « Flow » et **un seul** mot-clé par écran. Jamais en texte courant. | `font-script`, `type-script` |
| Inter | Interface, tableaux et chiffres | `font-sans` (par défaut), `type-body`, `type-label`, `type-amount-xl`, `type-amount` |

Les montants s'écrivent en Inter gras avec des chiffres tabulaires (`type-amount-xl`, `type-amount`). Pour les formater, utilisez `formatAmount` dans `src/lib/format.ts` : il produit par exemple « 12 480,00 Ar », avec le vrai signe moins « − ».

## Logo

- Composant React : `<Logo />` dans `src/components/bloomflow/logo.tsx` (« Bl◯◯m » en Libre Baskerville + « Flow » en Pacifico).
- Icône : `<LogoIcon />`, `src/app/icon.svg` (favicon) et `public/brand/bloomflow-icone.svg`.
- **Marque « OO »** : deux octogones entrelacés (le 2nd passe dessus en haut, le 1er en bas) et trois petits pixels en haut à droite. La géométrie est générée par `node scripts/brand-mark.mjs`, qui réécrit les SVG ci-dessous et l'icône de l'application.
- Anneaux seuls : `public/brand/bloomflow-anneaux-fond-clair.svg` et `public/brand/bloomflow-anneaux-fond-sombre.svg`.
- **Zone de protection** : laissez autour du logo un espace libre au moins égal à la hauteur d'un anneau.
- **Taille minimale** : 110 px de large à l'écran, 30 mm à l'impression. En dessous, utilisez l'icône aux deux anneaux.
- **À éviter** : étirer ou incliner le logo, changer ses couleurs, ajouter une ombre, un contour ou un dégradé, séparer les deux anneaux, écrire « Flow » en Caramel sur fond Crème.

> Le mot-symbole est composé en texte avec les polices web. Pour l'impression ou un usage hors de l'application, il faut une version vectorisée (texte converti en tracés) fournie par la personne qui a dessiné le logo.

## Composants

| Composant | Rendu |
|---|---|
| `Button` | Chocolat sur Crème (Caramel en sombre). Hauteur 40 px, cible tactile de 44 px en `lg`. |
| `KpiCard` | Fond Crème, bord Sable, sur-titre en capitales, montant en Inter gras. Variante `inverse` (Espresso) réservée au solde consolidé. |
| `Variation` | Pastille verte ou rouge avec un signe + ou −. C'est le seul endroit où ces couleurs apparaissent. |
| `StatusBadge` | Brouillon (contour), En attente (Caramel), Validée (Chocolat), Rejetée (Négatif clair), Échue (Négatif plein), Virement (Sable). Toujours une icône et un libellé. |
| `Alert` | Variantes `brand`, `positive`, `negative`. |
| `Table` | En-tête Sable, texte Chocolat. |

Pour une démonstration de tous ces éléments, lancez `npm run dev` et ouvrez `/`.
