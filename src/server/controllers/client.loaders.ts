import "server-only";
import { findClient, listClients } from "@/server/models/client.model";
import { listInvoices } from "@/server/models/invoice.model";
import { requirePermission } from "@/server/services/session.service";
import { isUuid } from "./form";

/** Loaders du répertoire clients (Directeur financier). */

export async function loadClients(q?: string) {
  await requirePermission("invoices.manage");
  return listClients(q);
}

/** Fiche client et ses documents ; null si introuvable. */
export async function loadClient(id: string) {
  await requirePermission("invoices.manage");
  if (!isUuid(id)) return null;
  const [client, documents] = await Promise.all([findClient(id), listInvoices({ clientId: id })]);
  return client ? { client, documents } : null;
}

/** Formulaire de création : contrôle d'accès seulement. */
export async function loadNewClient() {
  await requirePermission("invoices.manage");
}
