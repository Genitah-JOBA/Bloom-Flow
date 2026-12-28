-- Données de départ BloomFlow : comptes de trésorerie et postes budgétaires.
-- À exécuter une fois, après la migration, dans l'éditeur SQL de Supabase
-- (ou automatiquement par `supabase db reset` en local).
-- Les soldes initiaux sont à 0 : le Directeur financier les ajuste à la création réelle.

insert into public.accounts (name, type, currency, initial_balance) values
  ('Caisse', 'cash', 'MGA', 0),
  ('Banque', 'bank', 'MGA', 0),
  ('MVola', 'mobile_money', 'MGA', 0),
  ('Orange Money', 'mobile_money', 'MGA', 0),
  ('Airtel Money', 'mobile_money', 'MGA', 0)
on conflict do nothing;

insert into public.categories (name, type, color_hex) values
  ('Ventes et prestations', 'income', '#3F6B3C'),
  ('Apports', 'income', '#4A2C1D'),
  ('Remboursements reçus', 'income', '#9A5F2E'),
  ('Fournitures', 'expense', '#9A5F2E'),
  ('Transport', 'expense', '#D9A066'),
  ('Loyer et charges', 'expense', '#4A2C1D'),
  ('Salaires', 'expense', '#1F130E'),
  ('Matériel', 'expense', '#C9B293'),
  ('Logiciels et abonnements', 'expense', '#6E5444'),
  ('Paiements fournisseurs', 'expense', '#A8322A')
on conflict (name, type) do nothing;
