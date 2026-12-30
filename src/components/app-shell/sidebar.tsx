"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { logOut } from "@/app/(app)/actions";
import { LogOutIcon } from "@/components/icons";
import { Logo } from "@/components/ui/brand";
import { useStore } from "@/lib/store";
import { isActive, mainNav, settingsNav, type NavItem } from "@/lib/nav";
import { initialsOf } from "@/lib/people";
import { InventedDataSwitch } from "./invented-data-switch";

function SidebarLink({ item, pathname }: { item: NavItem; pathname: string }) {
  const Icon = item.icon;
  const base = "flex min-h-11 items-center gap-3 rounded-lg px-3 text-[15px]";

  if (!item.ready) {
    return (
      <span aria-disabled="true" className={`${base} cursor-not-allowed text-muted`}>
        <Icon className="shrink-0" />
        {item.label}
        <span className="ml-auto rounded border border-line bg-mist px-1.5 text-xs">Soon</span>
      </span>
    );
  }

  const active = isActive(pathname, item.href);
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={`${base} transition-colors ${active ? "bg-pen-tint font-bold text-pen" : "text-ink hover:bg-desk"}`}
    >
      <Icon className="shrink-0" />
      {item.label}
    </Link>
  );
}

/** The menu down the left side on a laptop or tablet. */
export function Sidebar({ invented }: { invented: boolean }) {
  const pathname = usePathname();
  const { workspace, user } = useStore();
  return (
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-6 overflow-y-auto border-r border-line bg-paper px-3 py-6 md:flex lg:w-64">
      <Link href="/dashboard" className="self-start rounded-md px-3" aria-label="HireSorted dashboard">
        <Logo />
      </Link>
      <p className="flex flex-col px-3 text-sm">
        <span className="text-muted">Workspace</span>
        <span className="font-bold text-ink">{workspace.name}</span>
      </p>
      <nav aria-label="Main">
        <ul className="flex flex-col gap-0.5">
          {mainNav.map((item) => (
            <li key={item.href}>
              <SidebarLink item={item} pathname={pathname} />
            </li>
          ))}
        </ul>
      </nav>
      <div className="mt-auto flex flex-col gap-0.5 border-t border-line-soft pt-4">
        <SidebarLink item={settingsNav} pathname={pathname} />
        <div className="mt-2 flex items-center gap-3 px-3 py-2">
          <span
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-desk text-sm font-bold"
            aria-hidden="true"
          >
            {initialsOf(user.name)}
          </span>
          <span className="flex min-w-0 flex-col text-sm">
            <span className="truncate font-bold">{user.name}</span>
            <span className="truncate text-muted">{user.email}</span>
          </span>
        </div>
        {/* Logs out on this device only. */}
        <form action={logOut}>
          <button
            type="submit"
            className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-[15px] text-ink transition-colors hover:bg-desk"
          >
            <LogOutIcon className="shrink-0" />
            Log out
          </button>
        </form>
        <div className="mt-3 empty:hidden">
          <InventedDataSwitch on={invented} />
        </div>
      </div>
    </aside>
  );
}
