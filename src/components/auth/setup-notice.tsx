import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Info } from "lucide-react";

/** Affiché tant que .env.local ne contient pas la configuration Supabase. */
export function SetupNotice() {
  return (
    <Alert variant="brand">
      <Info />
      <AlertTitle>Supabase n&apos;est pas encore configuré</AlertTitle>
      <AlertDescription>
        Copiez <code>.env.example</code> en <code>.env.local</code>, renseignez l&apos;URL et la clé de votre projet
        Supabase, puis relancez <code>npm run dev</code>. Les étapes complètes sont dans le README.
      </AlertDescription>
    </Alert>
  );
}
