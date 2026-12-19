import Link from "next/link";

import { AuthHeading, AuthShell } from "../_components/auth-shell";
import { LoginForm } from "../_components/login-form";

export default function LoginPage() {
  return (
    <AuthShell variant="login">
      <div className="space-y-8">
        <AuthHeading title="Se connecter">
          Accédez à votre espace entreprise, centre de formation ou candidat.
        </AuthHeading>

        <LoginForm />

        <p className="text-center text-muted-foreground text-sm">
          Pas encore de compte ?{" "}
          <Link href="/auth/register" className="font-medium text-primary hover:underline">
            Créer un compte
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}
