import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  return (
    <>
      <h1 className="text-[30px] font-bold leading-tight">Log in to HireSorted</h1>
      <p className="mt-2 text-muted">
        New here?{" "}
        <Link href="/signup" className="font-bold text-pen hover:text-pen-dark">
          Create an account
        </Link>
      </p>
      <LoginForm />
    </>
  );
}
