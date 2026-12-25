"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { signIn } from "@/lib/auth-client";

const fields = [
  { name: "email", label: "Email", type: "email", placeholder: "admin@example.com", autoComplete: "email" },
  { name: "password", label: "Password", type: "password", autoComplete: "current-password" },
];

export default function LoginPage() {
  const router = useRouter();

  return (
    <AuthForm
      title="Sign in to TraefikUI"
      description="Enter your credentials to access the dashboard"
      fields={fields}
      submitLabel="Sign In"
      pendingLabel="Signing in..."
      onSubmit={async ({ email, password }) => {
        const { error } = await signIn.email({ email, password });
        if (error) return error.message ?? "Login failed";
        router.push("/");
      }}
      footer={<>
        Don&apos;t have an account?{" "}
        <Link href="/register" className="text-primary hover:underline">Register</Link>
      </>}
    />
  );
}
