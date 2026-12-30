import { ToastProvider } from "@/components/ui/toast";

// Everything after login. Workspace setup and the app screens share the
// toast messages, so "Your workspace is ready" still shows after moving on.
// Who is signed in is checked in each page and layout below, on the server.
export default function SignedInLayout({ children }: LayoutProps<"/">) {
  return <ToastProvider>{children}</ToastProvider>;
}
