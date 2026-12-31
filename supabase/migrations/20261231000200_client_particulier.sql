-- BloomFlow — Clients particuliers
--
-- Un client n'est pas forcément une entreprise. Deux types :
--   company     : raison sociale, contact principal, NIF, STAT, RCS ;
--   individual  : nom et prénom, NIF éventuel, numéro de CIN (carte d'identité nationale).
-- STAT, RCS et contact principal n'ont pas de sens pour un particulier ; la CIN n'en a pas pour une entreprise.

create type public.client_kind as enum ('company', 'individual');

alter table public.clients
  add column kind public.client_kind not null default 'company',
  add column cin text;

comment on column public.clients.name is 'Raison sociale (entreprise) ou nom et prénom (particulier).';
comment on column public.clients.cin is 'Numéro de carte d''identité nationale (particulier).';

alter table public.clients
  add constraint clients_individual_fields check (
    kind = 'company' or (stat is null and rcs is null and contact_name is null)
  ),
  add constraint clients_company_fields check (kind = 'individual' or cin is null);
