"use client";

import { useId, useRef, useState } from "react";
import { CircleAlert, FileText, LoaderCircle, Paperclip, RefreshCw } from "lucide-react";
import { Button } from "@/views/ui/button";
import { Label } from "@/views/ui/label";
import { discardReceipt } from "@/server/controllers/expense.actions";
import { createClient } from "@/views/services/supabase-browser";
import { RECEIPT_MAX_BYTES, RECEIPT_TYPES } from "@/shared/validation/treasury";

/**
 * Pièce justificative : le fichier part directement du navigateur vers le bucket privé
 * « receipts », dans le dossier de l'utilisateur (la politique Storage l'impose).
 * Le formulaire n'envoie ensuite que le chemin (champ caché receipt_path).
 */
export function ReceiptUpload({
  userId,
  defaultPath,
  errors,
  label = "Pièce justificative",
  hint = "JPG, PNG ou PDF, 5 Mo au maximum. Sur téléphone, vous pouvez photographier le reçu.",
}: {
  userId: string;
  defaultPath?: string | null;
  errors?: string[];
  label?: string;
  hint?: string;
}) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [path, setPath] = useState(defaultPath ?? "");
  const [fileName, setFileName] = useState(defaultPath ? "Pièce enregistrée" : "");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Fichier déposé pendant cette saisie et pas encore rattaché : à supprimer s'il est remplacé.
  const uploadedHere = useRef<string | null>(null);

  async function onChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError(null);

    const ext = RECEIPT_TYPES[file.type];
    if (!ext) return setError("Format non accepté : photo JPG ou PNG, ou facture PDF.");
    if (file.size > RECEIPT_MAX_BYTES) return setError("Fichier trop lourd : 5 Mo au maximum.");

    setUploading(true);
    const newPath = `${userId}/${crypto.randomUUID()}.${ext}`;
    const { error: uploadError } = await createClient()
      .storage.from("receipts")
      .upload(newPath, file, { contentType: file.type, upsert: false });
    setUploading(false);

    if (uploadError) {
      setError("Le fichier n'a pas pu être envoyé. Vérifiez votre connexion et réessayez.");
      return;
    }
    if (uploadedHere.current) void discardReceipt(uploadedHere.current);
    uploadedHere.current = newPath;
    setPath(newPath);
    setFileName(file.name);
  }

  const shownErrors = error ? [error] : path ? undefined : errors;
  const describedBy = shownErrors?.length ? `${inputId}-erreur` : `${inputId}-aide`;

  return (
    <div className="grid content-start gap-2">
      <Label htmlFor={inputId}>{label}</Label>
      <input type="hidden" name="receipt_path" value={path} />
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept="image/jpeg,image/png,application/pdf"
        className="sr-only"
        aria-describedby={describedBy}
        onChange={onChange}
      />

      {path ? (
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-input bg-background px-3 py-2">
          <FileText aria-hidden className="size-5 shrink-0 text-brand" />
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{fileName}</span>
          <a
            href={`/justificatifs/${path}`}
            target="_blank"
            rel="noreferrer"
            className="text-sm font-medium text-brand underline-offset-4 hover:underline"
          >
            Voir
          </a>
          <Button type="button" variant="ghost" size="sm" disabled={uploading} onClick={() => inputRef.current?.click()}>
            <RefreshCw aria-hidden data-icon="inline-start" />
            Remplacer
          </Button>
        </div>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="justify-start border-dashed"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          aria-invalid={shownErrors?.length ? true : undefined}
        >
          {uploading ? <LoaderCircle aria-hidden className="animate-spin" /> : <Paperclip aria-hidden />}
          {uploading ? "Envoi du fichier…" : "Joindre une photo du reçu ou une facture PDF"}
        </Button>
      )}

      {shownErrors?.length ? (
        <p id={`${inputId}-erreur`} className="type-small flex items-center gap-1.5 text-negative">
          <CircleAlert aria-hidden className="size-4 shrink-0" />
          {shownErrors[0]}
        </p>
      ) : (
        <p id={`${inputId}-aide`} className="type-small text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}
