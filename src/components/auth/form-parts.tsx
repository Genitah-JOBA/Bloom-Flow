"use client";

import type { ComponentProps } from "react";
import { SubmitButton as BaseSubmitButton } from "@/components/forms/fields";

export { Field, FormMessage } from "@/components/forms/fields";

/** Sur les écrans d'authentification, le bouton d'envoi occupe toute la largeur. */
export function SubmitButton(props: ComponentProps<typeof BaseSubmitButton>) {
  return <BaseSubmitButton fullWidth {...props} />;
}
