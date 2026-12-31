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

console.log("\nNotifications des demandes");
await ok("le Directeur financier est notifié des 3 demandes soumises", "admin", `select count(*)::int n from public.notifications where kind = 'expense_submitted'`, (r) => r[0].n === 3);
await ok("le CTO est notifié des demandes du DG, pas des siennes", "cto", `select actor_id from public.notifications where kind = 'expense_submitted'`,
  (r) => r.length === 2 && r.every((x) => x.actor_id === U.dg));
await ok("le DG est notifié de la demande du CTO, avec son résumé", "dg", `select actor_id, amount, currency, category_name from public.notifications where kind = 'expense_submitted'`,
  (r) => r.length === 1 && r[0].actor_id === U.cto && Number(r[0].amount) === 50000 && r[0].currency === "MGA" && r[0].category_name === "Fournitures");
await ok("un brouillon ne notifie personne", "postgres", `select count(*)::int n from public.notifications where transaction_id = '${d1.id}' and kind = 'expense_submitted'`, (r) => r[0].n === 2);
await ok("l'Investisseur n'est pas notifié", "inv", `select * from public.notifications`, (r) => r.length === 0);
await ok("le DG marque sa notification comme lue", "dg", `update public.notifications set read_at = now() where kind = 'expense_submitted' returning read_at`, (r) => r.length === 1 && r[0].read_at);
await ok("le DG est prévenu de ses 2 demandes validées, par le Directeur financier", "dg",
  `select actor_id, reason from public.notifications where kind = 'expense_approved'`, (r) => r.length === 2 && r.every((x) => x.actor_id === U.admin && x.reason === null));
await ok("le CTO est prévenu du rejet, avec le motif", "cto",
  `select reason, amount from public.notifications where kind = 'expense_rejected'`, (r) => r.length === 1 && r[0].reason === "Hors budget" && Number(r[0].amount) === 50000);
await ok("le Directeur financier n'est pas notifié de ses propres décisions", "admin",
  `select count(*)::int n from public.notifications where kind <> 'expense_submitted'`, (r) => r[0].n === 0);
await ok("le DG ne touche pas aux notifications des autres (0 ligne)", "dg", `update public.notifications set read_at = now() where recipient_id <> '${U.dg}' returning id`, (r) => r.length === 0);
await ko("une notification ne change pas de destinataire", "dg", `update public.notifications set recipient_id = '${U.cto}'`, /permission/);
await ko("personne ne crée de notification via l'API", "admin", `insert into public.notifications (recipient_id, kind, actor_name) values ('${U.dg}', 'expense_submitted', 'x')`, /permission/);
await ko("personne ne supprime de notification via l'API", "admin", `delete from public.notifications`, /permission/);

console.log("\nEntrées, virements, contre-passation");
await ko("entrée par banque sans détails du paiement refusée", "admin", `
  insert into public.transactions (account_id, category_id, type, amount) values ('${banque}', '${ventes}', 'income', 750000)`, /banque/);
await ko("la date de l'envoi ne suit pas l'encaissement", "admin", `
  insert into public.transactions (account_id, category_id, type, amount, transaction_date, payer_bank, payer_name, sent_on)
  values ('${banque}', '${ventes}', 'income', 750000, public.today_mg() - 1, 'BOA', 'Client SARL', public.today_mg())`, /postérieure/);
await ok("l'admin enregistre une entrée (approuvée d'office), banque avec détails", "admin", `
  insert into public.transactions (account_id, category_id, type, amount, payer_bank, payer_name, payer_phone, sent_on)
  values ('${banque}', '${ventes}', 'income', 750000, ' BOA ', 'Client SARL', '034 00 000 00', public.today_mg() - 2)
  returning status, flow, payer_bank, payer_phone, payer_account`,
  (r) => r[0].status === "approved" && r[0].flow === "external" && r[0].payer_bank === "BOA" && r[0].payer_phone === null && r[0].payer_account === null);
await ko("entrée Mobile Money sans numéro de l'émetteur refusée", "admin", `
  insert into public.transactions (account_id, category_id, type, amount, payer_name, sent_on)
  values ('${mvola}', '${ventes}', 'income', 1000, 'Rabe', public.today_mg())`, /Mobile Money/);
await ko("flux inconnu refusé", "admin", `
  insert into public.transactions (account_id, category_id, type, amount, flow) values ('${caisse}', '${ventes}', 'income', 1, 'autre')`, /flow_check/);
await ok("dépenses et virements toujours internes", "postgres",
  `select count(*)::int n from public.transactions where type <> 'income' and flow <> 'internal'`, (r) => r[0].n === 0);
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

console.log("\nClients, devis et factures (phase 3)");
await ko("le DG n'accède pas aux clients", "dg", `insert into public.clients (name) values ('X')`, /row-level security/);
const [cl] = (await ok("l'admin crée un client", "admin", `insert into public.clients (name, nif, stat, rcs) values ('Société Test', '123', '456', 'RCS-1') returning id`)) ?? [];
const [pa] = (await ok("l'admin crée un client particulier (nom, NIF, CIN)", "admin", `insert into public.clients (kind, name, nif, cin) values ('individual', 'Rasoa Hery', '999', '101 211 123 456') returning id, kind`, (r) => r[0].kind === "individual")) ?? [];
await ko("un particulier n'a ni STAT ni RCS", "admin", `update public.clients set stat = '456' where id = '${pa.id}'`, /clients_individual_fields/);
await ko("une entreprise n'a pas de CIN", "admin", `update public.clients set cin = '101' where id = '${cl.id}'`, /clients_company_fields/);

const [qt] = (await ok("un devis brouillon n'a pas encore de numéro ; totaux saisis ignorés", "admin", `
  insert into public.invoices (client_id, type, issue_date, due_date, total_ttc) values ('${cl.id}', 'quote', '2026-12-01', '2026-12-31', 999) returning id, invoice_number, total_ttc`,
  (r) => r[0].invoice_number === null && Number(r[0].total_ttc) === 0)) ?? [];
await ok("lignes ajoutées au brouillon", "admin", `
  with ins as (insert into public.invoice_items (invoice_id, description, quantity, unit_price, tax_rate, discount_rate) values
    ('${qt.id}', 'Conception', 2, 100000, 20, 0), ('${qt.id}', 'Impression', 1, 50000, 20, 10) returning id) select count(*) from ins`);
await ok("  → HT 245000, TVA 49000, TTC 294000", "admin", `select subtotal_ht, tax_total, total_ttc from public.invoices where id = '${qt.id}'`,
  (r) => Number(r[0].subtotal_ht) === 245000 && Number(r[0].tax_total) === 49000 && Number(r[0].total_ttc) === 294000);
await ok("les totaux saisis directement sont ignorés", "admin", `update public.invoices set total_ttc = 1 where id = '${qt.id}' returning total_ttc`, (r) => Number(r[0].total_ttc) === 294000);
await ko("on ne crée pas un document déjà émis", "admin", `insert into public.invoices (client_id, type, status) values ('${cl.id}', 'quote', 'sent')`, /brouillon/);
const [empty] = (await ok("brouillon vide", "admin", `insert into public.invoices (client_id, type) values ('${cl.id}', 'quote') returning id`)) ?? [];
await ko("on n'émet pas un document sans ligne", "admin", `update public.invoices set status = 'sent' where id = '${empty.id}'`, /au moins une ligne/);
await ok("un brouillon se supprime (sans trou de numérotation)", "admin", `delete from public.invoices where id = '${empty.id}' returning id`, (r) => r.length === 1);

await ok("émission : numéro DEV-année-0001, date du jour, délai de 30 jours conservé", "admin", `
  update public.invoices set status = 'sent' where id = '${qt.id}'
  returning invoice_number = 'DEV-' || extract(year from public.today_mg())::int || '-0001' as numero_ok,
            issue_date = public.today_mg() as date_ok, due_date - issue_date as delai, issued_at is not null as horodate`,
  (r) => r[0].numero_ok && r[0].date_ok && r[0].delai === 30 && r[0].horodate);
await ko("le numéro est inaltérable", "admin", `update public.invoices set invoice_number = 'DEV-2026-9999' where id = '${qt.id}'`, /inaltérable/);
await ko("le contenu d'un document émis est figé", "admin", `update public.invoices set notes = 'X' where id = '${qt.id}'`, /émis ne se modifie plus/);
await ko("les lignes d'un document émis sont verrouillées", "admin", `insert into public.invoice_items (invoice_id, description, quantity, unit_price) values ('${qt.id}', 'X', 1, 1)`, /brouillon/);
await ko("un devis émis ne se supprime pas", "admin", `delete from public.invoices where id = '${qt.id}'`, /brouillon/);
await ko("un devis non accepté ne se convertit pas", "admin", `select public.convert_quote_to_invoice('${qt.id}')`, /accepté/);
await ko("un devis émis ne passe pas à « payé »", "admin", `update public.invoices set status = 'paid' where id = '${qt.id}'`, /paid|statut/);
await ok("le client accepte le devis", "admin", `update public.invoices set status = 'accepted' where id = '${qt.id}' returning status`, (r) => r[0].status === "accepted");

const [conv] = (await ok("conversion en un clic", "admin", `select public.convert_quote_to_invoice('${qt.id}') as id`)) ?? [];
await ok("  → facture brouillon, sans numéro, mêmes lignes et totaux, liée au devis", "admin", `
  select type, status, invoice_number, total_ttc, quote_id from public.invoices where id = '${conv?.id}'`,
  (r) => r[0].type === "invoice" && r[0].status === "draft" && r[0].invoice_number === null && Number(r[0].total_ttc) === 294000 && r[0].quote_id === qt.id);
await ko("un devis ne se convertit qu'une fois", "admin", `select public.convert_quote_to_invoice('${qt.id}')`, /déjà été converti/);
await ko("un devis converti ne s'annule pas", "admin", `update public.invoices set status = 'cancelled' where id = '${qt.id}'`, /converti/);
await ko("le DG ne convertit pas de devis", "dg", `select public.convert_quote_to_invoice('${qt.id}')`, /Directeur financier/);

await ok("save_invoice_draft : en-tête et lignes remplacés d'un bloc", "admin", `
  select public.save_invoice_draft('${conv.id}',
    '{"client_id":"${cl.id}","currency":"MGA","due_date":null,"notes":"Acompte déduit"}'::jsonb,
    '[{"description":"Conception","quantity":2,"unit_price":100000,"tax_rate":20,"discount_rate":0}]'::jsonb) as id`,
  (r) => r[0].id === conv.id);
await ok("  → TTC recalculé : 240000", "admin", `select total_ttc, notes from public.invoices where id = '${conv.id}'`, (r) => Number(r[0].total_ttc) === 240000 && r[0].notes === "Acompte déduit");
await ok("  → une seule ligne, position 0", "admin", `select position from public.invoice_items where invoice_id = '${conv.id}'`, (r) => r.length === 1 && r[0].position === 0);
await ko("save_invoice_draft refuse un document émis", "admin", `
  select public.save_invoice_draft('${qt.id}', '{"client_id":"${cl.id}","currency":"MGA"}'::jsonb, '[]'::jsonb)`, /brouillon/);
await ok("émission de la facture : FAC-année-0001", "admin", `
  update public.invoices set status = 'sent' where id = '${conv.id}'
  returning invoice_number = 'FAC-' || extract(year from public.today_mg())::int || '-0001' as numero_ok`, (r) => r[0].numero_ok);

const anyIncome = (await q(`select id from public.transactions where type = 'income' and status = 'approved' limit 1`))[0]?.id;
await ko("« payée » à la main avec une transaction quelconque : refusé", "admin", `update public.invoices set status = 'paid', transaction_id = '${anyIncome}' where id = '${conv.id}'`, /paiement doit être/);
await ko("paiement : pas de date future", "admin", `select public.record_invoice_payment('${conv.id}', '${caisse}', public.today_mg() + 1, '${ventes}')`, /futur/);
await ko("paiement : compte dans la devise de la facture", "admin", `select public.record_invoice_payment('${conv.id}', '${eur}', public.today_mg(), '${ventes}')`, /en MGA/);
await ko("paiement : pas avant la date de la facture", "admin", `select public.record_invoice_payment('${conv.id}', '${caisse}', public.today_mg() - 1, '${ventes}')`, /précéder/);
await ko("le DG n'enregistre pas de paiement", "dg", `select public.record_invoice_payment('${conv.id}', '${caisse}', public.today_mg(), '${ventes}')`, /Directeur financier/);
const caisseAvant = await bal("Caisse");
const [pay] = (await ok("« Enregistrer le paiement » : entrée validée créée, facture payée", "admin", `
  select public.record_invoice_payment('${conv.id}', '${caisse}', public.today_mg(), '${ventes}') as tx`)) ?? [];
await ok("  → facture payée et liée à la transaction", "admin", `select status, transaction_id from public.invoices where id = '${conv.id}'`,
  (r) => r[0].status === "paid" && r[0].transaction_id === pay.tx);
await ok("  → entrée approuvée de 240000, libellé avec le numéro", "admin", `select type, status, amount, notes from public.transactions where id = '${pay.tx}'`,
  (r) => r[0].type === "income" && r[0].status === "approved" && Number(r[0].amount) === 240000 && r[0].notes.startsWith("Encaissement FAC-"));
await ok("  → la Caisse est créditée de 240000", "admin", `select balance from public.accounts where id = '${caisse}'`, (r) => Number(r[0].balance) === caisseAvant + 240000);
await ko("une facture ne s'encaisse qu'une fois", "admin", `select public.record_invoice_payment('${conv.id}', '${caisse}', public.today_mg(), '${ventes}')`, /non payée/);
await ko("une facture payée est figée", "admin", `update public.invoices set status = 'cancelled' where id = '${conv.id}'`, /payé/);
await ko("une facture payée ne se supprime pas", "admin", `delete from public.invoices where id = '${conv.id}'`, /brouillon/);
await ko("même en SQL direct, une facture payée est figée", "postgres", `update public.invoices set notes = 'X' where id = '${conv.id}'`, /payé/);

await ok("contre-passation de l'encaissement : la facture redevient émise", "admin", `
  with r as (
    insert into public.transactions (account_id, category_id, type, amount, transaction_date, reverses_id, notes)
    select account_id, category_id, 'income', amount, public.today_mg(), id, 'Erreur de compte' from public.transactions where id = '${pay.tx}'
    returning id)
  select count(*) from r`);
await ok("  → statut « émise », lien d'encaissement retiré", "admin", `select status, transaction_id from public.invoices where id = '${conv.id}'`,
  (r) => r[0].status === "sent" && r[0].transaction_id === null);
await ok("  → la Caisse revient à son solde d'avant", "admin", `select balance from public.accounts where id = '${caisse}'`, (r) => Number(r[0].balance) === caisseAvant);
await ok("une facture émise s'annule", "admin", `update public.invoices set status = 'cancelled' where id = '${conv.id}' returning status`, (r) => r[0].status === "cancelled");
await ko("une facture annulée est figée", "admin", `update public.invoices set status = 'sent' where id = '${conv.id}'`, /annulé/);
const [conv2] = (await ok("après annulation, le devis se reconvertit", "admin", `select public.convert_quote_to_invoice('${qt.id}') as id`)) ?? [];
await ok("le nouveau brouillon se supprime", "admin", `delete from public.invoices where id = '${conv2.id}' returning id`, (r) => r.length === 1);

console.log("\nMentions légales (company_settings)");
await ok("l'admin lit la fiche de l'entreprise", "admin", `select legal_name, default_tax_rate from public.company_settings`, (r) => r.length === 1 && r[0].legal_name === "Oddity in Bloom" && Number(r[0].default_tax_rate) === 20);
await ok("le DG ne la lit pas", "dg", `select * from public.company_settings`, (r) => r.length === 0);
await ok("l'admin la modifie", "admin", `update public.company_settings set nif = '1234567890', payment_terms_days = 15 returning nif`, (r) => r[0].nif === "1234567890");
await ko("une seule fiche entreprise", "admin", `insert into public.company_settings (legal_name) values ('Autre')`, /permission/);

console.log("\nJournal d'audit");
await ok("le journal contient les opérations", "admin", `select action, count(*)::int n from public.audit_logs group by action order by action`, (r) => r.map((x) => x.action).join() === "DELETE,INSERT,UPDATE" && r.every((x) => x.n > 0));
await ok("le DG ne lit pas le journal", "dg", `select * from public.audit_logs`, (r) => r.length === 0);
await ko("le journal ne se modifie pas via l'API", "admin", `update public.audit_logs set action = 'X'`, /permission/);
await ko("le journal ne se modifie pas même en SQL direct", "postgres", `delete from public.audit_logs`, /ajout seul/);
await ko("ni TRUNCATE", "postgres", `truncate public.audit_logs`, /ajout seul/);

console.log("\nTableau de bord (phase 4)");
await ko("l'Investisseur n'a pas de tableau de bord", "inv", `select public.dashboard_summary()`, /réservé/);
await ko("ni les courbes", "inv", `select * from public.dashboard_monthly(6)`, /réservé/);
await ko("les mouvements internes ne sont pas exposés", "dg", `select * from public.dashboard_movements`, /permission/);
await ko("la période est bornée", "admin", `select * from public.dashboard_monthly(48)`, /entre 1 et 24/);
const [sumDg] = (await ok("le DG lit les indicateurs globaux", "dg", `select public.dashboard_summary() as s`, (r) => r[0].s.accounts.length > 0)) ?? [];
await ok("  → le DG ne voit pas le détail des factures échues", "dg", `select public.dashboard_summary()->'overdue'->'items' as i`, (r) => r[0].i.length === 0);
// Calcul indépendant, en SQL direct, de ce que la fonction doit renvoyer.
const [ref] = (await ok("référence calculée directement", "postgres", `
  select
    (select coalesce(sum(balance), 0) from public.accounts where not is_archived and currency = 'MGA') as consolidated,
    (select coalesce(sum(case when t.reverses_id is null then t.amount else -t.amount end), 0)
       from public.transactions t join public.accounts a on a.id = t.account_id
      where t.status = 'approved' and t.type = 'income' and a.currency = 'MGA'
        and t.transaction_date >= date_trunc('month', public.today_mg()) and t.transaction_date <= public.today_mg()) as income,
    (select coalesce(sum(case when t.reverses_id is null then t.amount else -t.amount end), 0)
       from public.transactions t join public.accounts a on a.id = t.account_id
      where t.status = 'approved' and t.type = 'expense' and a.currency = 'MGA'
        and t.transaction_date >= date_trunc('month', public.today_mg()) and t.transaction_date <= public.today_mg()) as expense,
    (select count(*)::int from public.transactions where type = 'expense' and status = 'pending_approval') as pending`)) ?? [];
await ok("  → solde consolidé, encaissements, décaissements et attente exacts", "dg", `select public.dashboard_summary() as s`, (r) => {
  const s = r[0].s;
  return Number(s.consolidated_mga) === Number(ref.consolidated) && Number(s.month_income_mga) === Number(ref.income)
    && Number(s.month_expense_mga) === Number(ref.expense) && Number(s.pending.count) === ref.pending;
});
await ok("courbe sur 6 mois : 6 points, le mois courant reprend les totaux du mois", "cto", `select * from public.dashboard_monthly(6)`, (r) =>
  r.length === 6 && Number(r[5].income) === Number(ref.income) && Number(r[5].expense) === Number(ref.expense));
await ok("répartition des dépenses : total cohérent avec la courbe", "admin", `
  select (select coalesce(sum(total), 0) from public.dashboard_expenses_by_category(12)) as parts,
         (select coalesce(sum(expense), 0) from public.dashboard_monthly(12)) as curve`, (r) => Number(r[0].parts) === Number(r[0].curve));
await ok("un compte en euros sans taux est signalé et exclu", "admin", `
  insert into public.accounts (name, type, currency, initial_balance) values ('Banque EUR', 'bank', 'EUR', 1000) returning id`);
await ok("  → devise EUR manquante, consolidé inchangé", "admin", `select public.dashboard_summary() as s`, (r) =>
  r[0].s.missing_rates.includes("EUR") && Number(r[0].s.consolidated_mga) === Number(ref.consolidated));
const [eurTotal] = (await ok("total des comptes en euros", "postgres", `select sum(balance) as total from public.accounts where currency = 'EUR' and not is_archived`)) ?? [];
await ok("taux saisi : 1 € = 5 000 Ar", "admin", `update public.company_settings set eur_rate = 5000 returning eur_rate`);
await ok("  → consolidé = comptes MGA + euros × 5 000", "dg", `select public.dashboard_summary() as s`, (r) =>
  !r[0].s.missing_rates.includes("EUR") && Number(r[0].s.consolidated_mga) === Number(ref.consolidated) + Number(eurTotal.total) * 5000);
await ko("un taux doit être positif", "admin", `update public.company_settings set usd_rate = 0`, /check|usd_rate/);

console.log("\nTableau de bord : national / international");
await ok("national = comptes en ariary uniquement", "dg", `select public.dashboard_summary('national') as s`, (r) =>
  r[0].s.accounts.length > 0 && r[0].s.accounts.every((a) => a.currency === "MGA") && Number(r[0].s.consolidated_mga) === Number(ref.consolidated));
await ok("international = comptes en devises uniquement, exprimés en euros", "dg", `select public.dashboard_summary('international') as s`, (r) =>
  r[0].s.display_currency === "EUR" && r[0].s.accounts.length > 0 && r[0].s.accounts.every((a) => a.currency !== "MGA") && Number(r[0].s.consolidated_mga) === Number(eurTotal.total));
await ok("  → national et ensemble restent en ariary", "dg", `select public.dashboard_summary('national')->>'display_currency' as n, public.dashboard_summary()->>'display_currency' as a`, (r) => r[0].n === "MGA" && r[0].a === "MGA");
await ok("national + international = ensemble (solde, mois, impayés, attente)", "admin", `
  select public.dashboard_summary('all') as a, public.dashboard_summary('national') as n, public.dashboard_summary('international') as i`, (r) => {
  const { a, n, i } = r[0];
  const k = (s, f) => Number(f(s));
  // International est en euros (1 € = 5 000 Ar) ; les compteurs ne dépendent pas de la devise.
  return [(s) => s.consolidated_mga, (s) => s.month_income_mga, (s) => s.month_expense_mga, (s) => s.unpaid.total_mga].every((f) => k(a, f) === k(n, f) + k(i, f) * 5000)
    && [(s) => s.pending.count, (s) => s.overdue.count, (s) => s.unpaid.count].every((f) => k(a, f) === k(n, f) + k(i, f));
});
await ok("courbes : national + international = ensemble, mois par mois", "cto", `
  select a.month, a.income = n.income + i.income * 5000 and a.expense = n.expense + i.expense * 5000 as eq
    from public.dashboard_monthly(12, 'all') a
    join public.dashboard_monthly(12, 'national') n using (month)
    join public.dashboard_monthly(12, 'international') i using (month)`, (r) => r.length === 12 && r.every((x) => x.eq));
await ok("postes : national + international = ensemble", "admin", `
  select (select coalesce(sum(total), 0) from public.dashboard_expenses_by_category(12, 'all')) as a,
         (select coalesce(sum(total), 0) from public.dashboard_expenses_by_category(12, 'national'))
       + 5000 * (select coalesce(sum(total), 0) from public.dashboard_expenses_by_category(12, 'international')) as ni`, (r) => Number(r[0].a) === Number(r[0].ni));
await ok("sans argument : comportement d'origine (ensemble)", "dg", `select public.dashboard_summary() = public.dashboard_summary('all') as eq`, (r) => r[0].eq);
await ko("zone inconnue refusée", "dg", `select public.dashboard_summary('europe')`, /Zone inconnue/);
await ko("l'Investisseur n'a pas la vue nationale", "inv", `select public.dashboard_summary('national')`, /réservé/);
await ko("les fonctions internes ne sont pas exposées", "dg", `select public.dashboard_in_scope('MGA', 'all')`, /permission/);
await ok("un compte en dollars sans taux du dollar est signalé (USD)", "admin", `insert into public.accounts (name, type, currency, initial_balance) values ('Banque USD', 'bank', 'USD', 200) returning id`);
await ok("  → USD manquant en international, total en euros inchangé", "dg", `select public.dashboard_summary('international') as s`, (r) =>
  r[0].s.missing_rates.includes("USD") && Number(r[0].s.consolidated_mga) === Number(eurTotal.total));
await ok("taux du dollar : 1 $ = 4 000 Ar", "admin", `update public.company_settings set usd_rate = 4000 returning usd_rate`);
await ok("  → 200 $ = 160 € ajoutés au total en euros", "dg", `select public.dashboard_summary('international') as s`, (r) =>
  r[0].s.missing_rates.length === 0 && Number(r[0].s.consolidated_mga) === Number(eurTotal.total) + 160);
await ok("sans taux de l'euro, l'international réclame aussi EUR", "admin", `update public.company_settings set eur_rate = null returning id`);
await ok("  → EUR signalé ; les comptes en euros restent comptés à leur valeur", "dg", `select public.dashboard_summary('international') as s`, (r) =>
  r[0].s.missing_rates.includes("EUR") && Number(r[0].s.consolidated_mga) === Number(eurTotal.total));
await ok("on remet les taux pour la suite", "admin", `update public.company_settings set eur_rate = 5000, usd_rate = null returning id`);
await q(`update public.accounts set is_archived = true where name = 'Banque USD'`);
await db.exec(`update public.company_settings set eur_rate = null`);
await ok("  → international : aucun taux manquant ; ensemble : EUR manquant", "dg",
  `select public.dashboard_summary('international') as i, public.dashboard_summary() as a`,
  (r) => r[0].i.missing_rates.length === 0 && Number(r[0].i.consolidated_mga) === Number(eurTotal.total) && r[0].a.missing_rates.includes("EUR"));
await db.exec(`update public.company_settings set eur_rate = 5000`);

console.log("\nInformations personnelles (profile_details)");
await ok("le DG renseigne ses informations", "dg", `insert into public.profile_details (id, last_name, first_name, id_document, phone, address)
  values ('${U.dg}', 'Rakoto', 'Jean', '101 211 000 111', '+261 34 00 000 01', 'Lot II A 1, Antananarivo') returning id`);
await ok("  → et les modifie", "dg", `update public.profile_details set phone = '+261 34 00 000 02' where id = '${U.dg}' returning phone`, (r) => r.length === 1);
await ko("le DG ne crée pas la fiche d'un autre", "dg", `insert into public.profile_details (id, last_name) values ('${U.cto}', 'X')`, /row-level security/);
await ok("le CTO ne voit pas la fiche du DG", "cto", `select * from public.profile_details`, (r) => r.length === 0);
await ok("l'Investisseur non plus (il ne voit que les noms des profils)", "inv", `select * from public.profile_details`, (r) => r.length === 0);
await ok("le Directeur financier voit et corrige la fiche", "admin", `update public.profile_details set address = 'Lot II A 2, Antananarivo' where id = '${U.dg}' returning id`, (r) => r.length === 1);
await ok("  → changement tracé dans le journal", "admin", `select count(*)::int n from public.audit_logs where table_name = 'profile_details'`, (r) => r[0].n >= 3);
await ko("l'identifiant d'une fiche ne se modifie pas", "dg", `update public.profile_details set id = '${U.cto}' where id = '${U.dg}'`, /permission/);
await ko("un compte inactif n'écrit rien", "unknown", `insert into public.profile_details (id, last_name) values ('${U.unknown}', 'X')`, /row-level security/);

console.log("\nMatrice de sécurité par rôle (phase 4)");
// Ce que chaque rôle voit de chaque table, comparé au contenu réel (lu en superutilisateur).
// all = toutes les lignes, none = aucune, self = uniquement les siennes.
const MATRIX = {
  profiles:         { admin: "all", dg: "self", cto: "self", inv: "all",  unknown: "self" },
  accounts:         { admin: "all", dg: "all",  cto: "all",  inv: "none", unknown: "none" },
  account_labels:   { admin: "all", dg: "all",  cto: "all",  inv: "all",  unknown: "none" },
  categories:       { admin: "all", dg: "all",  cto: "all",  inv: "all",  unknown: "none" },
  transactions:     { admin: "all", dg: "self", cto: "self", inv: "all",  unknown: "none" },
  clients:          { admin: "all", dg: "none", cto: "none", inv: "none", unknown: "none" },
  invoices:         { admin: "all", dg: "none", cto: "none", inv: "none", unknown: "none" },
  invoice_items:    { admin: "all", dg: "none", cto: "none", inv: "none", unknown: "none" },
  company_settings: { admin: "all", dg: "none", cto: "none", inv: "none", unknown: "none" },
  audit_logs:       { admin: "all", dg: "none", cto: "none", inv: "none", unknown: "none" },
  profile_details:  { admin: "all", dg: "self", cto: "self", inv: "none", unknown: "none" },
  notifications:    { admin: "self", dg: "self", cto: "self", inv: "none", unknown: "none" },
};
const OWNER = { profiles: "id", transactions: "created_by", profile_details: "id", notifications: "recipient_id" };
for (const [table, rules] of Object.entries(MATRIX)) {
  // La vue account_labels filtre sur le rôle connecté : sa référence est la table des comptes.
  const [{ n: total }] = await q(`select count(*)::int as n from public.${table === "account_labels" ? "accounts" : table}`);
  for (const [who, rule] of Object.entries(rules)) {
    const owner = OWNER[table];
    const [{ n: own }] = owner ? await q(`select count(*)::int as n from public.${table} where ${owner} = '${U[who]}'`) : [{ n: 0 }];
    const expected = rule === "all" ? total : rule === "self" ? own : 0;
    await ok(`${table} · ${who} : ${rule === "all" ? "tout" : rule === "self" ? "ses lignes" : "rien"} (${expected}/${total})`, who,
      `select ${owner ? `count(*) filter (where ${owner} <> '${U[who]}')::int as foreign,` : "0 as foreign,"} count(*)::int as n from public.${table}`,
      (r) => r[0].n === expected && (rule !== "self" || r[0].foreign === 0) && (rule !== "all" || total > 0 || table === "audit_logs"));
  }
}
for (const who of ["admin", "dg", "cto", "inv"]) {
  await ko(`invoice_counters · ${who} : aucun accès`, who, `select * from public.invoice_counters`, /permission/);
}
// Écritures refusées à l'Investisseur (lecture seule) et aux rôles non financiers.
await ko("l'Investisseur ne crée pas de transaction", "inv", `insert into public.transactions (type, amount, account_id, category_id, notes)
  values ('income', 1, '${caisse}', '${ventes}', 'x')`, /row-level security|permission|Seul le Directeur financier/);
await ok("l'Investisseur ne modifie aucune transaction", "inv", `update public.transactions set notes = 'x' returning id`, (r) => r.length === 0);
await ok("le DG ne modifie pas les mentions légales", "dg", `update public.company_settings set legal_name = 'x' returning id`, (r) => r.length === 0);
await ok("le CTO ne modifie pas un compte", "cto", `update public.accounts set name = 'x' returning id`, (r) => r.length === 0);
await ko("le DG ne crée pas de client", "dg", `insert into public.clients (name) values ('x')`, /row-level security/);
await ko("l'Investisseur ne change pas son propre rôle", "inv", `update public.profiles set role = 'admin' where id = '${U.inv}'`, /Directeur financier|réservé|rôle/i);
await ko("l'admin ne se désactive pas lui-même", "admin", `update public.profiles set is_active = false where id = '${U.admin}'`, /propre|vous-même|soi/i);
await ko("le CTO ne lance pas une conversion de devis", "cto", `select public.convert_quote_to_invoice('${qt.id}')`, /réservé|permission|Directeur/i);

console.log("\nFiche personnelle obligatoire sous 15 jours");
await ok("fiche complète (DG) : plus d'échéance ; les autres : 15 jours", "postgres",
  `select id, profile_due_at is null as none, profile_due_at between now() + interval '14 days' and now() + interval '16 days' as d15 from public.profiles`,
  (r) => r.length === 5 && r.every((p) => (p.id === U.dg ? p.none : p.d15)));
await ok("fiche redevenue incomplète : nouvelle échéance", "admin",
  `update public.profile_details set phone = '' where id = '${U.dg}' returning id`, (r) => r.length === 1);
await ok("  → puis complétée : échéance levée", "admin",
  `update public.profile_details set phone = '+261 34 00 000 03' where id = '${U.dg}' returning id`, (r) => r.length === 1);
await ok("  → état final", "postgres", `select profile_due_at from public.profiles where id = '${U.dg}'`, (r) => r[0].profile_due_at === null);
await ok("fiche complète du DG reconnue", "dg", `select public.profile_is_complete('${U.dg}') c`, (r) => r[0].c === true);
await ok("fiche du CTO incomplète", "postgres", `select public.profile_is_complete('${U.cto}') c`, (r) => r[0].c === false);
await db.exec(`update public.profiles set profile_due_at = now() - interval '1 day' where id in ('${U.dg}', '${U.cto}', '${U.admin}')`);
await ko("un utilisateur ne lance pas la désactivation générale", "admin", `select public.deactivate_incomplete_profiles()`, /permission/);
await ko("un utilisateur ne repousse pas son échéance", "cto", `update public.profiles set profile_due_at = now() + interval '1 year' where id = '${U.cto}'`, /permission/);
await ok("passage automatique : seul le CTO (fiche incomplète, échéance passée) est désactivé", "postgres",
  `select public.deactivate_incomplete_profiles() n`, (r) => r[0].n === 1);
await ok("  → CTO inactif, désactivation datée ; DG (fiche complète) et Directeur financier restent actifs", "postgres",
  `select id, is_active, auto_deactivated_at from public.profiles where id in ('${U.dg}', '${U.cto}', '${U.admin}')`,
  (r) => r.find((x) => x.id === U.cto).is_active === false && r.find((x) => x.id === U.cto).auto_deactivated_at
    && r.find((x) => x.id === U.dg).is_active === true && r.find((x) => x.id === U.admin).is_active === true);
await ok("  → le Directeur financier est notifié", "admin",
  `select actor_id from public.notifications where kind = 'account_deactivated'`, (r) => r.length === 1 && r[0].actor_id === U.cto);
await ok("  → le CTO n'a plus accès à rien", "cto", `select * from public.accounts`, (r) => r.length === 0);
await ok("vérification à la connexion : le DG (fiche complète) reste actif", "dg", `select public.enforce_my_profile_deadline() d`, (r) => r[0].d === false);
await db.exec(`update public.profiles set profile_due_at = now() - interval '1 day' where id = '${U.inv}'`);
await ok("vérification à la connexion : l'Investisseur (fiche incomplète, échéance passée) est désactivé", "inv",
  `select public.enforce_my_profile_deadline() d`, (r) => r[0].d === true);
await ok("  → sans toucher aux autres comptes", "postgres", `select count(*)::int n from public.profiles where is_active`, (r) => r[0].n === 2);
await ok("réactivation par le Directeur financier : nouveau délai de 15 jours", "admin",
  `update public.profiles set is_active = true where id in ('${U.cto}', '${U.inv}') returning profile_due_at > now() + interval '14 days' as delai, auto_deactivated_at`,
  (r) => r.length === 2 && r.every((x) => x.delai && x.auto_deactivated_at === null));
await ko("le garde-fou des profils reste actif pour l'API", "cto", `update public.profiles set role = 'admin' where id = '${U.cto}'`, /Directeur financier/);

console.log("\nStockage");
await ok("le DG dépose dans son dossier", "dg", `insert into storage.objects (bucket_id, name) values ('receipts', '${U.dg}/recu-2.jpg') returning id`);
await ko("le DG ne dépose pas dans un autre dossier", "dg", `insert into storage.objects (bucket_id, name) values ('receipts', '${U.cto}/x.jpg')`, /row-level security/);
await ko("l'Investisseur ne dépose pas", "inv", `insert into storage.objects (bucket_id, name) values ('receipts', '${U.inv}/x.jpg')`, /row-level security/);
await ok("le CTO ne voit pas les pièces du DG", "cto", `select * from storage.objects where bucket_id = 'receipts'`, (r) => r.length === 0);
await ok("l'admin voit toutes les pièces", "admin", `select * from storage.objects where bucket_id = 'receipts'`, (r) => r.length === 1);

console.log("\nFlux (fin de parcours)");
await ok("entrée en caisse : aucun détail exigé, entrée interne possible", "admin", `
  insert into public.transactions (account_id, category_id, type, amount, flow, payer_name)
  values ('${caisse}', '${ventes}', 'income', 1, 'internal', 'ignoré') returning flow, payer_name`,
  (r) => r[0].flow === "internal" && r[0].payer_name === null);
await ok("paiement de facture : flux externe", "postgres",
  `select flow from public.transactions where notes like 'Encaissement %' and reverses_id is null`, (r) => r.length > 0 && r.every((x) => x.flow === "external"));
await ok("contre-passation d'une entrée : même flux que l'original", "postgres",
  `select r.flow = o.flow as same from public.transactions r join public.transactions o on o.id = r.reverses_id`, (r) => r.length > 0 && r.every((x) => x.same));
await ko("le flux d'une écriture ne change pas", "postgres", `update public.transactions set flow = 'internal' where type = 'income' and status = 'approved'`, /approuvée/);
console.log(`\n${pass} réussis, ${fail} échoués`);
process.exit(fail ? 1 : 0);
