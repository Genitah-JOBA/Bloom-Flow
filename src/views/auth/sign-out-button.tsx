import { LogOut } from "lucide-react";
import { signOut } from "@/server/controllers/auth.actions";
import { Button } from "@/views/ui/button";

export function SignOutButton({ variant = "ghost" }: { variant?: "ghost" | "outline" | "default" }) {
  return (
    <form action={signOut}>
      <Button type="submit" variant={variant}>
        <LogOut aria-hidden data-icon="inline-start" />
        Se déconnecter
      </Button>
    </form>
  );
}
