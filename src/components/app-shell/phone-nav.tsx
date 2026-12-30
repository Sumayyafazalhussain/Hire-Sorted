"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { logOut } from "@/app/(app)/actions";
import { CloseIcon, LogOutIcon, LogoMark, MenuIcon } from "@/components/icons";
import { pageWidth } from "@/lib/page-width";
import { useStore } from "@/lib/store";
import { isActive, mainNav, settingsNav, type NavItem } from "@/lib/nav";
import { InventedDataSwitch } from "./invented-data-switch";

const tabs = mainNav.filter((item) => item.tab);
const menuItems = [...mainNav.filter((item) => !item.tab), settingsNav];

/** The bar at the top on a phone: workspace name and a menu for the rest. */
export function PhoneHeader({ invented }: { invented: boolean }) {
  const [open, setOpen] = useState(false);
  const { workspace, user } = useStore();
  const pathname = usePathname();
  const menuId = useId();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // Next.js keeps pages alive after you leave them. Close the menu then.
  useLayoutEffect(() => {
    return () => setOpen(false);
  }, []);

  // Close on Escape or on a tap outside the menu.
  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    function onPointer(event: PointerEvent) {
      if (!wrapperRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-paper md:hidden">
      <div className={`${pageWidth} flex items-center justify-between py-2`}>
        <Link href="/dashboard" className="flex min-w-0 items-center gap-2 rounded-md py-2">
          <LogoMark className="h-[17px] w-5 shrink-0" />
          <span className="text-[15px] font-bold">{workspace.name}</span>
        </Link>
        <div ref={wrapperRef} className="relative">
          <button
            ref={buttonRef}
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls={menuId}
            aria-label={open ? "Close menu" : "Open menu"}
            className="-mr-2 flex size-11 items-center justify-center rounded-lg text-ink hover:bg-desk"
          >
            {open ? <CloseIcon width={22} height={22} /> : <MenuIcon width={22} height={22} />}
          </button>
          <div
            id={menuId}
            hidden={!open}
            className="toast-in absolute right-0 top-full mt-2 w-64 rounded-xl border border-line bg-paper p-2 shadow-lg"
          >
            <ul className="flex flex-col">
              {menuItems.map((item) => (
                <li key={item.href}>
                  <MenuLink item={item} active={isActive(pathname, item.href)} onNavigate={() => setOpen(false)} />
                </li>
              ))}
            </ul>
            <div className="mt-2 border-t border-line-soft px-3 pb-1 pt-3 text-sm">
              <p className="font-bold">{user.name}</p>
              <p className="break-all text-muted">{user.email}</p>
            </div>
            {/* Logs out on this device only. */}
            <form action={logOut}>
              <button
                type="submit"
                className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-[15px] hover:bg-desk"
              >
                <LogOutIcon className="shrink-0" />
                Log out
              </button>
            </form>
            <div className="mt-2 empty:hidden">
              <InventedDataSwitch on={invented} />
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}

function MenuLink({ item, active, onNavigate }: { item: NavItem; active: boolean; onNavigate: () => void }) {
  const Icon = item.icon;
  const base = "flex min-h-11 items-center gap-3 rounded-lg px-3 text-[15px]";
  if (!item.ready) {
    return (
      <span aria-disabled="true" className={`${base} text-muted`}>
        <Icon className="shrink-0" />
        {item.label}
        <span className="ml-auto rounded border border-line bg-mist px-1.5 text-xs">Soon</span>
      </span>
    );
  }
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={`${base} transition-colors ${active ? "bg-pen-tint font-bold text-pen" : "hover:bg-desk"}`}
    >
      <Icon className="shrink-0" />
      {item.label}
    </Link>
  );
}

/** The five tabs along the bottom on a phone. */
export function PhoneTabs() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-paper px-1 pb-[max(env(safe-area-inset-bottom),8px)] pt-1 md:hidden"
    >
      <ul className="flex">
        {tabs.map((item) => {
          const Icon = item.icon;
          const base =
            "flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg text-xs";
          if (!item.ready) {
            return (
              <li key={item.href} className="flex-1">
                <span aria-disabled="true" className={`${base} text-muted opacity-60`}>
                  <Icon width={22} height={22} />
                  {item.tab}
                </span>
              </li>
            );
          }
          const active = isActive(pathname, item.href);
          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`${base} transition-colors ${active ? "font-bold text-pen" : "text-muted hover:text-ink"}`}
              >
                <Icon width={22} height={22} strokeWidth={active ? 2.2 : 1.8} />
                {item.tab}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
