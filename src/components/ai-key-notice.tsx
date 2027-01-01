import Link from "next/link";
import type { ReactNode } from "react";
import { PencilIcon } from "@/components/icons";
import { linkClass } from "@/components/ui/button";
import { useStore } from "@/lib/store";

/** True when the workspace has an AI key, so CVs can be read. */
export function useAiReady() {
  return useStore().settings.ai !== null;
}

/** Says that something needs an AI key, with a link to add one. Only admins can. */
export function AiKeyNotice({ children, small = false }: { children: ReactNode; small?: boolean }) {
  const { isAdmin } = useStore();
  const link = isAdmin ? (
    <Link href="/settings?section=ai" className={linkClass}>
      Add an AI key
    </Link>
  ) : (
    "Ask an admin of your workspace to add one."
  );
  if (small) {
    return (
      <p className="flex items-start gap-2 text-sm text-muted">
        <PencilIcon width={16} height={16} className="mt-0.5 shrink-0" aria-hidden="true" />
        <span>
          {children} {link}
        </span>
      </p>
    );
  }
  return (
    <div role="note" className="flex gap-3 rounded-2xl border border-line bg-paper p-4 text-[15px] md:p-5">
      <PencilIcon className="mt-0.5 shrink-0 text-muted" aria-hidden="true" />
      <p>
        {children} {link}
      </p>
    </div>
  );
}
