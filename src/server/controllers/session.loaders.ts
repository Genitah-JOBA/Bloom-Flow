import "server-only";
import { cache } from "react";
import { countExpenses, countMissingReceiptsOf } from "@/server/models/transaction.model";
import { requireUser } from "@/server/services/session.service";
import { can } from "@/shared/permissions";

/** Loaders communs : utilisateur connecté et compteurs de la navigation. */

/** Utilisateur connecté et actif (redirige vers la connexion sinon). */
export const loadCurrentUser = requireUser;

/** Données de la barre de navigation : utilisateur + compteurs des badges (une fois par requête). */
export const loadNavigation = cache(async () => {
  const user = await requireUser();
  const [pendingApprovals, missingReceipts] = await Promise.all([
    can(user.role, "expenses.approve") ? countExpenses("pending_approval") : 0,
    can(user.role, "expenses.submit") ? countMissingReceiptsOf(user.id) : 0,
  ]);
  return { user, pendingApprovals, missingReceipts };
});
