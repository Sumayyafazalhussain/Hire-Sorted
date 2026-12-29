import type { Metadata } from "next";
import Link from "next/link";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = { title: "Create account" };

export default function SignupPage() {
  return (
    <>
      <h1 className="text-[30px] font-bold leading-tight">Create your account</h1>
      <p className="mt-2 text-muted">
        Already have an account?{" "}
        <Link href="/login" className="font-bold text-pen hover:text-pen-dark">
          Log in
        </Link>
      </p>
      <SignupForm />
    </>
  );
}
