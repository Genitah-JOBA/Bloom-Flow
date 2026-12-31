# Polices du PDF

Fichiers `.woff` (sous-ensemble latin) utilisés par `@react-pdf/renderer`, qui ne lit pas le woff2.
Source : paquets Fontsource v4 (`@fontsource/inter`, `@fontsource/libre-baskerville`, `@fontsource/pacifico`).

Inter, Libre Baskerville et Pacifico sont distribuées sous licence SIL Open Font License 1.1
(https://openfontlicense.org). Elles sont embarquées avec la route `/factures/[id]/pdf`
via `outputFileTracingIncludes` dans `next.config.ts`.
