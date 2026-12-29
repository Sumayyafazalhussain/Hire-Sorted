import { redirect } from "next/navigation";

// There is no public home page yet, so send people to log in.
export default function Home() {
  redirect("/login");
}
