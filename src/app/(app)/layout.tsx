import { ToastProvider } from "@/components/ui/toast";
import { StoreProvider } from "@/lib/store";

// Everything after login shares one store of fake data, so a decision made
// on one screen shows on the others.
export default function SignedInLayout({ children }: LayoutProps<"/">) {
  return (
    <StoreProvider>
      <ToastProvider>{children}</ToastProvider>
    </StoreProvider>
  );
}
