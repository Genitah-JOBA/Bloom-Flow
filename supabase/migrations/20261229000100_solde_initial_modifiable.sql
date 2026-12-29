-- =============================================================================
-- BloomFlow — Solde initial et devise modifiables tant que le compte est vierge
--
-- Les comptes créés par seed.sql démarrent à 0 : le Directeur financier doit pouvoir
-- saisir le solde réel d'ouverture. Dès qu'un mouvement existe (quel que soit son
-- statut), solde initial et devise redeviennent figés.
-- =============================================================================

create or replace function public.guard_account_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.balance := new.initial_balance;
    return new;
  end if;

  if new.currency <> old.currency or new.initial_balance <> old.initial_balance then
    if exists (
      select 1 from public.transactions t
      where t.account_id = old.id or t.target_account_id = old.id
    ) then
      raise exception 'La devise et le solde initial ne sont plus modifiables : ce compte a déjà des mouvements.'
        using errcode = '42501';
    end if;
    -- Compte vierge : le solde courant suit le solde initial.
    new.balance := new.initial_balance;
  end if;
  return new;
end;
$$;

grant update (initial_balance, currency) on public.accounts to authenticated;
