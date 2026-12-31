import type { Option } from "@/views/forms/fields";
import type { Account, AccountLabel, Category } from "@/shared/types/domain";
import { ACCOUNT_TYPE_LABELS } from "@/shared/validation/treasury";
import type { AccountOption } from "./expense-form";

/** Options de comptes actifs, groupées par type (Caisse, Banque, Mobile Money). */
export function accountOptions(accounts: (Account | AccountLabel)[]): AccountOption[] {
  return accounts
    .filter((a) => !a.is_archived)
    .map((a) => ({
      value: a.id,
      label: a.currency === "MGA" ? a.name : `${a.name} (${a.currency})`,
      group: ACCOUNT_TYPE_LABELS[a.type],
      currency: a.currency,
      kind: a.type,
    }));
}

export function categoryOptions(categories: Category[]): Option[] {
  return categories.filter((c) => !c.is_archived).map((c) => ({ value: c.id, label: c.name }));
}
