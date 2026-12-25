"use client";

import { useState, type ReactNode } from "react";
import { Route } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface AuthFormProps {
  title: string;
  description: string;
  fields: ({ name: string; label: string } & React.InputHTMLAttributes<HTMLInputElement>)[];
  submitLabel: string;
  pendingLabel: string;
  disabled?: boolean;
  /** Returns a message to show, or nothing when it worked. */
  onSubmit: (values: Record<string, string>) => Promise<string | undefined>;
  footer: ReactNode;
}

/** The browser checks required fields, email addresses and lengths. */
export function AuthForm({
  title,
  description,
  fields,
  submitLabel,
  pendingLabel,
  disabled = false,
  onSubmit,
  footer,
}: AuthFormProps) {
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = Object.fromEntries(
      [...new FormData(event.currentTarget)].map(([name, value]) => [name, String(value)]),
    );
    setError(undefined);
    setPending(true);
    try {
      setError(await onSubmit(values));
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setPending(false);
    }
  };

  return (
    <Card>
      <CardHeader className="text-center">
        <div className="mb-2 flex justify-center">
          <Route className="h-10 w-10 text-primary" />
        </div>
        <CardTitle className="text-2xl">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <form method="post" onSubmit={handleSubmit}>
        <CardContent className="space-y-4">
          {error && (
            <div role="alert" className="rounded-md bg-destructive/15 p-3 text-sm text-destructive">
              {error}
            </div>
          )}
          {fields.map(({ name, label, ...input }) => (
            <div key={name} className="space-y-2">
              <Label htmlFor={name}>{label}</Label>
              <Input id={name} name={name} required {...input} />
            </div>
          ))}
        </CardContent>
        <CardFooter className="flex flex-col gap-3">
          <Button type="submit" className="w-full" disabled={pending || disabled}>
            {pending ? pendingLabel : submitLabel}
          </Button>
          <p className="text-sm text-muted-foreground">{footer}</p>
        </CardFooter>
      </form>
    </Card>
  );
}
