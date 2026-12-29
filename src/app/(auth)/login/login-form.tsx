"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { PasswordField, TextField } from "@/components/ui/fields";
import { checkEmail } from "@/lib/validation";

type Errors = { email?: string; password?: string };

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  // Next.js keeps this page alive after you leave it. Clear the password and
  // the busy state then, so they are not there when you come back.
  useLayoutEffect(() => {
    return () => {
      setPassword("");
      setBusy(false);
    };
  }, []);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next: Errors = {
      email: checkEmail(email),
      password: password ? undefined : "Enter your password.",
    };
    setErrors(next);
    if (next.email) return emailRef.current?.focus();
    if (next.password) return passwordRef.current?.focus();

    // No database yet: any email and password goes to the dashboard.
    setBusy(true);
    router.push("/dashboard");
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="mt-8 flex flex-col gap-5">
      <TextField
        ref={emailRef}
        label="Email"
        type="email"
        name="email"
        autoComplete="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        error={errors.email}
      />
      <PasswordField
        ref={passwordRef}
        label="Password"
        name="password"
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={errors.password}
        labelAside={
          <Link href="/forgot-password" className="text-sm font-bold text-pen hover:text-pen-dark">
            Forgot password?
          </Link>
        }
      />
      <Button type="submit" size="lg" full disabled={busy} className="mt-2">
        {busy ? "Logging in…" : "Log in"}
      </Button>
    </form>
  );
}
