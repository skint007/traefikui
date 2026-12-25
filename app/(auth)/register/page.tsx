"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldOff } from "lucide-react";
import { AuthForm } from "@/components/auth-form";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { authClient, signUp } from "@/lib/auth-client";
import { fetchAPI } from "@/lib/client-request";

const fields = [
  { name: "name", label: "Name", placeholder: "Admin", autoComplete: "name" },
  { name: "email", label: "Email", type: "email", placeholder: "admin@example.com", autoComplete: "email" },
  { name: "password", label: "Password", type: "password", minLength: 8, autoComplete: "new-password" },
  { name: "confirmPassword", label: "Confirm Password", type: "password", autoComplete: "new-password" },
];

export default function RegisterPage() {
  const router = useRouter();
  const [enabled, setEnabled] = useState<boolean | null>(null);

  useEffect(() => {
    fetchAPI<{ enabled: boolean }>("/api/settings/registration")
      .then((setting) => setEnabled(setting.enabled))
      // The server still refuses a sign-up when registration is off.
      .catch(() => setEnabled(true));
  }, []);

  if (enabled === false) {
    return (
      <Card>
        <CardHeader className="text-center">
          <div className="mb-2 flex justify-center">
            <ShieldOff className="h-10 w-10 text-muted-foreground" />
          </div>
          <CardTitle className="text-2xl">Registration Disabled</CardTitle>
          <CardDescription>
            New account registration is currently disabled. Contact an
            administrator if you need access.
          </CardDescription>
        </CardHeader>
        <CardFooter className="justify-center">
          <Button asChild variant="outline"><Link href="/login">Back to Sign In</Link></Button>
        </CardFooter>
      </Card>
    );
  }

  return (
    <AuthForm
      title="Create an account"
      description="Set up your TraefikUI admin account"
      fields={fields}
      submitLabel="Create Account"
      pendingLabel="Creating account..."
      disabled={enabled === null}
      onSubmit={async ({ name, email, password, confirmPassword }) => {
        if (password !== confirmPassword) return "Passwords don't match";
        const { error } = await signUp.email({ name, email, password });
        if (error) return error.message ?? "Registration failed";
        // The first user becomes an admin after the session is created. Without
        // this, the session cookie keeps the old role for up to 5 minutes.
        await authClient.getSession({ query: { disableCookieCache: true } }).catch(() => undefined);
        router.push("/");
      }}
      footer={<>
        Already have an account?{" "}
        <Link href="/login" className="text-primary hover:underline">Sign in</Link>
      </>}
    />
  );
}
