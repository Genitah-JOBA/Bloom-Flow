import { LogOut } from "lucide-react";
import { signOut } from "@/lib/auth/actions";
import { Button } from "@/components/ui/button";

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
