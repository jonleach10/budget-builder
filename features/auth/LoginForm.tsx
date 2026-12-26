"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthError } from "./AuthCard";
import { useEarlyText } from "@/hooks/use-early-text";
import { signIn } from "./browserAuth";
import { HOME_PATH } from "./routeFor";

export function LoginForm() {
  const [email, setEmail] = useState(useEarlyText("#email"));
  const [password, setPassword] = useState(useEarlyText("#password"));
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);

    const result = await signIn(email, password);
    if (result.ok) {
      // A full load, so the proxy picks the next step from the new session.
      window.location.assign(HOME_PATH);
      return;
    }
    setPassword("");
    setError(result.message);
    setPending(false);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
      </div>
      <div className="space-y-1">
        <Label htmlFor="password">Password</Label>
        <Input
          id="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
      </div>
      <AuthError message={error} />
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Logging In..." : "Log In"}
      </Button>
    </form>
  );
}
