import type { ComponentType } from "react";
import {
  BriefcaseIcon,
  FilesIcon,
  HomeIcon,
  InboxIcon,
  MailIcon,
  SettingsIcon,
  SortIcon,
  UsersIcon,
  type IconProps,
} from "@/components/icons";

export type NavItem = {
  label: string;
  href: string;
  icon: ComponentType<IconProps>;
  /** Shorter name for the phone's bottom tabs. Items without one go in the menu. */
  tab?: string;
  /** False until the screen is built. Those items show as "Soon". */
  ready: boolean;
};

export const mainNav: NavItem[] = [
  { label: "Dashboard", tab: "Home", href: "/dashboard", icon: HomeIcon, ready: true },
  { label: "Jobs", tab: "Jobs", href: "/jobs", icon: BriefcaseIcon, ready: false },
  { label: "Inbox", tab: "Inbox", href: "/inbox", icon: InboxIcon, ready: false },
  { label: "All CVs", href: "/cvs", icon: FilesIcon, ready: false },
  { label: "AI screening", tab: "Screening", href: "/screening", icon: SortIcon, ready: false },
  { label: "Candidates", tab: "Candidates", href: "/candidates", icon: UsersIcon, ready: false },
  { label: "Emails", href: "/emails", icon: MailIcon, ready: false },
];

export const settingsNav: NavItem = {
  label: "Settings",
  href: "/settings",
  icon: SettingsIcon,
  ready: false,
};

export function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}
