// Tests de la migration du socle sur PGlite (PostgreSQL en WebAssembly, local).
// Les schémas Supabase auth et storage sont remplacés par des substituts minimaux.
// Lancer : npm run test:db
import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";

// Toutes les migrations, dans l’ordre de leur nom (horodatage).
const migrationsDir = new URL("../migrations/", import.meta.url);
const migrations = readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort()
  .map((f) => readFileSync(new URL(f, migrationsDir), "utf8"));
const db = new PGlite();

const stubs = `
create role anon nologin; create role authenticated nologin;
create schema auth;
create table auth.users (id uuid primary key, email text, raw_app_meta_data jsonb default '{}', raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$
  select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
grant usage on schema public, auth, storage to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
grant all on storage.objects to authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;
`;

let pass = 0, fail = 0;
const U = {
  admin: "00000000-0000-0000-0000-00000000000a",
  dg: "00000000-0000-0000-0000-00000000000d",
  cto: "00000000-0000-0000-0000-00000000000c",
  inv: "00000000-0000-0000-0000-00000000000e",
  unknown: "00000000-0000-0000-0000-00000000000f",
};

async function as(who) {
  if (who === "postgres") {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`);
  } else {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${U[who]}', false); set role authenticated;`);
  }
}
async function q(sql) {
  return (await db.query(sql)).rows;
}
async function ok(label, who, sql, check) {
  await as(who);
  try {
    const rows = await q(sql);
    if (check && !check(rows)) throw new Error("vérification échouée : " + JSON.stringify(rows));
    pass++; console.log("  ✓", label);
    return rows;
  } catch (e) {
    fail++; console.log("  ✗", label, "→", e.message);
  } finally { await as("postgres"); }
}
async function ko(label, who, sql, pattern) {
  await as(who);
  try {
    await q(sql);
    fail++; console.log("  ✗", label, "→ aurait dû échouer");
  } catch (e) {
    if (pattern && !pattern.test(e.message)) { fail++; console.log("  ✗", label, "→ erreur inattendue :", e.message); }
    else { pass++; console.log("  ✓", label, "→", e.message.split("\n")[0]); }
  } finally { await as("postgres"); }
}
const bal = async (name) => Number((await q(`select balance from public.accounts where name = '${name}'`))[0].balance);

await db.exec(stubs);
for (const sql of migrations) await db.exec(sql);
console.log("Migration appliquée.\n");

console.log("Profils");
await db.exec(`
  insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values
   ('${U.admin}', 'daf@oib.mg', '{"role":"admin"}', '{"full_name":"Directeur financier"}'),
   ('${U.dg}', 'dg@oib.mg', '{"role":"dg"}', '{}'),
   ('${U.cto}', 'cto@oib.mg', '{"role":"cto"}', '{}'),
   ('${U.inv}', 'invest@oib.mg', '{"role":"investor"}', '{}'),
   ('${U.unknown}', 'x@oib.mg', '{}', '{"role":"admin"}');`);
await ok("profils créés par trigger, rôle depuis app_metadata", "postgres",
  `select email, role, is_active from public.profiles order by email`,
  (r) => r.length === 5 && r.find((x) => x.email === "x@oib.mg").is_active === false && r.find((x) => x.email === "x@oib.mg").role === "investor");
await ko("le DG ne peut pas se promouvoir admin", "dg", `update public.profiles set role = 'admin' where id = '${U.dg}'`, /Directeur financier/);
await ok("le DG modifie son nom", "dg", `update public.profiles set full_name = 'Le DG' where id = '${U.dg}' returning full_name`, (r) => r.length === 1);
await ko("l'admin ne peut pas se désactiver", "admin", `update public.profiles set is_active = false where id = '${U.admin}'`, /propre/);
await ok("un compte inactif ne voit rien", "unknown", `select * from public.profiles where id <> '${U.unknown}'`, (r) => r.length === 0);

console.log("\nComptes et catégories");
await ok("l'admin crée des comptes (solde = solde initial)", "admin", `
  insert into public.accounts (name, type, currency, initial_balance, balance) values
   ('Caisse', 'cash', 'MGA', 1000000, 999999999),
   ('Banque BOA', 'bank', 'MGA', 5000000, 0),
   ('MVola', 'mobile_money', 'MGA', 300000, 0),
   ('Compte EUR', 'bank', 'EUR', 2000, 0)
  returning name, balance`, (r) => Number(r[0].balance) === 1000000);
await ko("le solde n'est pas modifiable via l'API", "admin", `update public.accounts set balance = 1 where name = 'Caisse'`, /permission/);
await ok("compte vierge : solde initial modifiable, le solde suit", "admin", `update public.accounts set initial_balance = 1000000 where name = 'MVola' returning balance`, (r) => Number(r[0].balance) === 1000000);
await ok("compte vierge : devise modifiable", "admin", `update public.accounts set currency = 'USD' where name = 'MVola' returning currency`, (r) => r[0].currency === "USD");
await db.exec(`update public.accounts set currency = 'MGA', initial_balance = 300000 where name = 'MVola'`);
await ko("le DG ne crée pas de compte", "dg", `insert into public.accounts (name, type) values ('X', 'cash')`, /row-level security/);
await ok("le DG voit les soldes", "dg", `select * from public.accounts`, (r) => r.length === 4);
await ok("l'Investisseur ne voit pas les soldes", "inv", `select * from public.accounts`, (r) => r.length === 0);
await ok("l'Investisseur voit les libellés des comptes", "inv", `select * from public.account_labels`, (r) => r.length === 4 && !("balance" in r[0]));
await ok("l'admin crée des catégories", "admin", `
  insert into public.categories (name, type) values ('Fournitures', 'expense'), ('Transport', 'expense'), ('Ventes', 'income')
  returning id`, (r) => r.length === 3);
await ko("catégorie unique par (nom, type)", "admin", `insert into public.categories (name, type) values ('Ventes', 'income')`, /duplicate|unique/);

const acc = async (n) => (await q(`select id from public.accounts where name = '${n}'`))[0].id;
const cat = async (n) => (await q(`select id from public.categories where name = '${n}'`))[0].id;
const caisse = await acc("Caisse"), banque = await acc("Banque BOA"), eur = await acc("Compte EUR");
const fourn = await cat("Fournitures"), ventes = await cat("Ventes");

console.log("\nCircuit de validation des dépenses");
// Le reçu se joint après validation (migration 20261229000200) : la demande peut partir sans reçu.
const mvola = await acc("MVola");
const [pre] = (await ok("demande sans justificatif acceptée (accord préalable)", "dg", `
  insert into public.transactions (account_id, category_id, type, amount, status, notes)
  values ('${mvola}', '${fourn}', 'expense', 100000, 'pending_approval', 'Achat prévu') returning id`)) ?? [];
await ok("l'admin valide la demande sans reçu : MVola débité", "admin", `
  update public.transactions set status = 'approved' where id = '${pre.id}' returning id`, (r) => r.length === 1);
if ((await bal("MVola")) !== 200000) { fail++; console.log("  ✗ MVola après validation =", await bal("MVola")); } else pass++;
await ok("un autre collaborateur ne peut pas joindre le reçu (0 ligne)", "cto", `
  update public.transactions set receipt_path = '${U.cto}/r.jpg' where id = '${pre.id}' returning id`, (r) => r.length === 0);
await ok("le Directeur financier ne joint pas le reçu à la place du demandeur (0 ligne)", "admin", `
  update public.transactions set receipt_path = '${U.admin}/r.jpg' where id = '${pre.id}' returning id`, (r) => r.length === 0);
await ko("le demandeur ne modifie que le reçu", "dg", `
  update public.transactions set receipt_path = '${U.dg}/r.jpg', amount = 1 where id = '${pre.id}'`, /seul le justificatif/);
await ko("le reçu doit être dans le dossier du demandeur", "dg", `
  update public.transactions set receipt_path = '${U.cto}/r.jpg' where id = '${pre.id}'`, /propre dossier/);
await ok("le demandeur joint le reçu après l'achat", "dg", `
  update public.transactions set receipt_path = '${U.dg}/recu-achat.jpg' where id = '${pre.id}' returning receipt_path`,
  (r) => r[0]?.receipt_path === `${U.dg}/recu-achat.jpg`);
if ((await bal("MVola")) !== 200000) { fail++; console.log("  ✗ MVola modifié par l'ajout du reçu"); } else pass++;
await ok("une fois joint, le reçu est figé (0 ligne)", "dg", `
  update public.transactions set receipt_path = '${U.dg}/autre.jpg' where id = '${pre.id}' returning id`, (r) => r.length === 0);
await ko("justificatif hors de son dossier refusé", "dg", `
  insert into public.transactions (account_id, category_id, type, amount, receipt_path)
  values ('${caisse}', '${fourn}', 'expense', 100000, '${U.cto}/recu.jpg')`, /propre dossier/);
await ko("montant nul refusé", "dg", `
  insert into public.transactions (account_id, category_id, type, amount, receipt_path)
  values ('${caisse}', '${fourn}', 'expense', 0, '${U.dg}/recu.jpg')`, /amount_check/);
await ko("le DG ne saisit pas d'entrée", "dg", `
  insert into public.transactions (account_id, category_id, type, amount)
  values ('${caisse}', '${ventes}', 'income', 1000)`, /Directeur financier/);
await ko("le DG ne crée pas de dépense déjà approuvée", "dg", `
  insert into public.transactions (account_id, category_id, type, amount, receipt_path, status)
  values ('${caisse}', '${fourn}', 'expense', 1000, '${U.dg}/r.jpg', 'approved')`, /brouillon/);
const [d1] = (await ok("le DG crée un brouillon", "dg", `
  insert into public.transactions (account_id, category_id, type, amount, receipt_path, notes)
  values ('${caisse}', '${fourn}', 'expense', 150000, '${U.dg}/recu-1.jpg', 'Ramettes') returning id, created_by`,
  (r) => r[0].created_by === U.dg)) ?? [];
await ko("le type d'un brouillon ne change pas", "dg", `update public.transactions set type = 'income', category_id = '${ventes}', receipt_path = null where id = '${d1.id}'`, /type/);
await ok("le DG modifie puis soumet son brouillon", "dg", `
  update public.transactions set amount = 120000, status = 'pending_approval' where id = '${d1.id}' returning status`, (r) => r[0]?.status === "pending_approval");
await ok("une demande soumise est verrouillée pour son créateur (0 ligne)", "dg", `
  update public.transactions set amount = 1 where id = '${d1.id}' returning id`, (r) => r.length === 0);
await ok("le CTO ne voit pas les demandes du DG", "cto", `select * from public.transactions`, (r) => r.length === 0);
await ok("l'Investisseur voit toutes les transactions", "inv", `select * from public.transactions`, (r) => r.length === 2);
await ok("l'Investisseur ne peut rien modifier (0 ligne)", "inv", `update public.transactions set status = 'approved' where id = '${d1.id}' returning id`, (r) => r.length === 0);
await ko("l'admin ne modifie pas le montant d'une demande", "admin", `update public.transactions set amount = 1, status = 'approved' where id = '${d1.id}'`, /contenu/);
await ko("rejet sans motif refusé", "admin", `update public.transactions set status = 'rejected' where id = '${d1.id}'`, /rejection_reason/);
await ok("l'admin valide : la caisse est débitée", "admin", `
  update public.transactions set status = 'approved' where id = '${d1.id}' returning approved_by, approved_at`,
  (r) => r[0].approved_by === U.admin && r[0].approved_at);
console.log("    Caisse =", await bal("Caisse"), "(attendu 880000)");
if ((await bal("Caisse")) !== 880000) { fail++; console.log("  ✗ solde caisse"); } else pass++;
await ok("une transaction approuvée est figée pour l'API (0 ligne)", "admin", `update public.transactions set notes = 'x' where id = '${d1.id}' returning id`, (r) => r.length === 0);
await ko("une transaction approuvée est figée même en SQL direct", "postgres", `update public.transactions set notes = 'x' where id = '${d1.id}'`, /approuvée/);
await ko("une transaction approuvée ne se supprime pas (même en SQL direct)", "postgres", `delete from public.transactions where id = '${d1.id}'`, /contre-passation/);

const [d2] = (await ok("le CTO soumet une demande", "cto", `
  insert into public.transactions (account_id, category_id, type, amount, receipt_path, status)
  values ('${banque}', '${fourn}', 'expense', 50000, '${U.cto}/f.pdf', 'pending_approval') returning id`)) ?? [];
await ok("l'admin rejette avec motif : solde inchangé", "admin", `
  update public.transactions set status = 'rejected', rejection_reason = 'Hors budget' where id = '${d2.id}' returning status`,
  (r) => r[0].status === "rejected");
if ((await bal("Banque BOA")) !== 5000000) { fail++; console.log("  ✗ solde banque après rejet"); } else pass++;

console.log("\nEntrées, virements, contre-passation");
await ok("l'admin enregistre une entrée (approuvée d'office)", "admin", `
  insert into public.transactions (account_id, category_id, type, amount) values ('${banque}', '${ventes}', 'income', 750000) returning status`,
  (r) => r[0].status === "approved");
await ok("l'admin fait un virement Banque → Caisse", "admin", `
  insert into public.transactions (account_id, target_account_id, type, amount) values ('${banque}', '${caisse}', 'transfer', 200000) returning id`);
console.log("    Banque =", await bal("Banque BOA"), "(attendu 5550000), Caisse =", await bal("Caisse"), "(attendu 1080000)");
if ((await bal("Banque BOA")) !== 5550000 || (await bal("Caisse")) !== 1080000) { fail++; console.log("  ✗ soldes après virement"); } else pass++;
await ko("virement entre devises différentes refusé", "admin", `
  insert into public.transactions (account_id, target_account_id, type, amount) values ('${banque}', '${eur}', 'transfer', 10)`, /même devise/);
await ko("virement avec catégorie refusé", "admin", `
  insert into public.transactions (account_id, target_account_id, category_id, type, amount) values ('${banque}', '${caisse}', '${fourn}', 'transfer', 10)`, /category_required/);
await ko("compte avec mouvements : solde initial figé", "admin", `update public.accounts set initial_balance = 1 where name = 'Caisse'`, /déjà des mouvements/);
await ko("compte avec mouvements : devise figée", "postgres", `update public.accounts set currency = 'EUR' where name = 'Caisse'`, /déjà des mouvements/);
await ok("contre-passation de la dépense validée : caisse recréditée", "admin", `
  insert into public.transactions (account_id, category_id, type, amount, reverses_id, notes)
  values ('${caisse}', '${fourn}', 'expense', 120000, '${d1.id}', 'Erreur de saisie') returning id`);
if ((await bal("Caisse")) !== 1200000) { fail++; console.log("  ✗ caisse après contre-passation =", await bal("Caisse")); } else { pass++; console.log("    Caisse = 1200000 ✓"); }
await ko("une seule contre-passation par transaction", "admin", `
  insert into public.transactions (account_id, category_id, type, amount, reverses_id) values ('${caisse}', '${fourn}', 'expense', 120000, '${d1.id}')`, /duplicate|unique/);

console.log("\nClients, devis et factures");
await ko("le DG n'accède pas aux clients", "dg", `insert into public.clients (name) values ('X')`, /row-level security/);
const [cl] = (await ok("l'admin crée un client", "admin", `insert into public.clients (name, nif, stat, rcs) values ('Société Test', '123', '456', 'RCS-1') returning id`)) ?? [];
const [qt] = (await ok("devis numéroté DEV-2026-0001", "admin", `
  insert into public.invoices (client_id, type, issue_date, total_ttc) values ('${cl.id}', 'quote', '2026-12-20', 999) returning id, invoice_number, total_ttc`,
  (r) => r[0].invoice_number === "DEV-2026-0001" && Number(r[0].total_ttc) === 0)) ?? [];
await ok("lignes : totaux HT / TVA / TTC calculés", "admin", `
  with ins as (insert into public.invoice_items (invoice_id, description, quantity, unit_price, tax_rate, discount_rate) values
   ('${qt.id}', 'Prestation A', 2, 100000, 20, 0), ('${qt.id}', 'Prestation B', 1, 50000, 20, 10) returning 1)
  select count(*) from ins`, (r) => Number(r[0].count) === 2);
await ok("  → HT 245000, TVA 49000, TTC 294000", "admin", `select subtotal_ht, tax_total, total_ttc from public.invoices where id = '${qt.id}'`,
  (r) => Number(r[0].subtotal_ht) === 245000 && Number(r[0].tax_total) === 49000 && Number(r[0].total_ttc) === 294000);
await ok("les totaux saisis directement sont ignorés", "admin", `update public.invoices set total_ttc = 1 where id = '${qt.id}' returning total_ttc`, (r) => Number(r[0].total_ttc) === 294000);
await ko("le numéro est inaltérable", "admin", `update public.invoices set invoice_number = 'DEV-2026-9999' where id = '${qt.id}'`, /inaltérables/);
await ok("devis accepté puis converti : FAC-2026-0001", "admin", `
  with u as (update public.invoices set status = 'accepted' where id = '${qt.id}' returning id)
  insert into public.invoices (client_id, type, quote_id, issue_date) select '${cl.id}', 'invoice', id, '2026-12-20' from u returning invoice_number`,
  (r) => r[0].invoice_number === "FAC-2026-0001");
await ko("lignes d'un devis accepté verrouillées", "admin", `insert into public.invoice_items (invoice_id, description, quantity, unit_price) values ('${qt.id}', 'X', 1, 1)`, /brouillon/);
await ko("une facture payée exige une transaction", "admin", `update public.invoices set status = 'paid' where invoice_number = 'FAC-2026-0001'`, /paid_has_transaction/);
await ko("un devis accepté ne se supprime pas", "admin", `delete from public.invoices where id = '${qt.id}'`, /brouillon/);

console.log("\nJournal d'audit");
await ok("le journal contient les opérations", "admin", `select action, count(*)::int n from public.audit_logs group by action order by action`, (r) => r.length === 2 && r[0].n > 0);
await ok("le DG ne lit pas le journal", "dg", `select * from public.audit_logs`, (r) => r.length === 0);
await ko("le journal ne se modifie pas via l'API", "admin", `update public.audit_logs set action = 'X'`, /permission/);
await ko("le journal ne se modifie pas même en SQL direct", "postgres", `delete from public.audit_logs`, /ajout seul/);
await ko("ni TRUNCATE", "postgres", `truncate public.audit_logs`, /ajout seul/);

console.log("\nStockage");
await ok("le DG dépose dans son dossier", "dg", `insert into storage.objects (bucket_id, name) values ('receipts', '${U.dg}/recu-2.jpg') returning id`);
await ko("le DG ne dépose pas dans un autre dossier", "dg", `insert into storage.objects (bucket_id, name) values ('receipts', '${U.cto}/x.jpg')`, /row-level security/);
await ko("l'Investisseur ne dépose pas", "inv", `insert into storage.objects (bucket_id, name) values ('receipts', '${U.inv}/x.jpg')`, /row-level security/);
await ok("le CTO ne voit pas les pièces du DG", "cto", `select * from storage.objects where bucket_id = 'receipts'`, (r) => r.length === 0);
await ok("l'admin voit toutes les pièces", "admin", `select * from storage.objects where bucket_id = 'receipts'`, (r) => r.length === 1);

console.log(`\n${pass} réussis, ${fail} échoués`);
process.exit(fail ? 1 : 0);
