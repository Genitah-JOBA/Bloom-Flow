import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

/**
 * Architecture MVC : chaque couche n'importe que ce qu'elle a le droit de voir.
 *   src/shared       → rien du front ni du back (code commun pur)
 *   src/server       → models / services / controllers, jamais les vues (sauf le rendu PDF)
 *   src/views        → shared + actions des controllers (Server Actions), jamais models / services / db
 *   src/app          → routage : controllers (loaders, actions) + views + shared
 */
const MODELS = { group: ["@/server/models/*", "@/server/db/*", "@/server/services/*"], message: "Passez par un controller (loader ou action) : la base n'est accessible qu'au back." };
const LOADERS = { group: ["@/server/controllers/*.loaders", "@/server/controllers/form"], message: "Une vue reçoit ses données en props : seule une page (src/app) appelle un loader." };
const VIEWS = { group: ["@/views/*", "!@/views/pdf/*"], message: "Le back ne dépend pas des vues." };
const BACK = { group: ["@/server/*", "@/views/*", "@/app/*"], message: "src/shared ne dépend ni du front ni du back." };

const layer = (files, patterns) => ({ files, rules: { "no-restricted-imports": ["error", { patterns }] } });

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  layer(["src/shared/**"], [BACK]),
  layer(["src/views/**"], [MODELS, LOADERS]),
  layer(["src/app/**"], [MODELS]),
  layer(["src/server/models/**", "src/server/services/**", "src/server/db/**"], [
    VIEWS,
    { group: ["@/server/controllers/*"], message: "Un model ou un service n'appelle pas de controller." },
  ]),
  layer(["src/server/controllers/**"], [VIEWS]),
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
