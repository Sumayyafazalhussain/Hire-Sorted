"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, type ComponentType, type SVGProps } from "react";
import { BuildingIcon, MailIcon, PencilIcon, ShieldIcon, UserIcon } from "@/components/icons";
import { phoneBleed } from "@/lib/page-width";
import { useStore } from "@/lib/store";
import { AiSettings } from "./ai-settings";
import { CompanySettings } from "./company-settings";
import { InboxSettings } from "./inbox-settings";
import { PrivacySettings } from "./privacy-settings";
import { ProfileSettings } from "./profile-settings";

const sections = [
  { key: "profile", label: "Your profile", icon: UserIcon, intro: "How you log in, and the name candidates see." },
  { key: "workspace", label: "Company", icon: BuildingIcon, intro: "Your company details, and who can sign in." },
  { key: "email", label: "Email inbox", icon: MailIcon, intro: "Where CVs arrive, and where emails to candidates go from." },
  { key: "ai", label: "AI provider", icon: PencilIcon, intro: "The AI that reads and scores CVs, using your company’s own key." },
  { key: "privacy", label: "Privacy and data", icon: ShieldIcon, intro: "How long CVs are kept, and deleting the workspace." },
] as const satisfies readonly { key: string; label: string; icon: ComponentType<SVGProps<SVGSVGElement>>; intro: string }[];

type Section = (typeof sections)[number]["key"];

function isSection(value: string | null): value is Section {
  return sections.some((s) => s.key === value);
}

/** The open section comes from the address, so a link can open "Email inbox" directly. */
export function SettingsRoute() {
  const params = useSearchParams();
  const section = params.get("section");
  return <SettingsView section={isSection(section) ? section : "profile"} />;
}

export function SettingsView({ section = "profile" }: { section?: Section }) {
  const { workspace, user } = useStore();
  const current = sections.find((s) => s.key === section) ?? sections[0];
  const listRef = useRef<HTMLUListElement>(null);

  // On a phone the menu scrolls sideways. Bring the chosen section into view,
  // for example when a link opens "Privacy and data".
  useEffect(() => {
    const list = listRef.current;
    const item = list?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!list || !item || list.scrollWidth <= list.clientWidth) return;
    const left = item.offsetLeft - 16;
    const right = item.offsetLeft + item.offsetWidth + 16;
    if (left < list.scrollLeft) list.scrollLeft = left;
    else if (right > list.scrollLeft + list.clientWidth) list.scrollLeft = right - list.clientWidth;
  }, [section]);

  function open(key: Section) {
    // Changes the address without leaving the page, so unsaved changes stay.
    window.history.replaceState(null, "", key === "profile" ? "/settings" : `/settings?section=${key}`);
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-[30px] font-bold leading-tight">Settings</h1>
        <p className="mt-1 text-muted">{workspace.name}</p>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10 xl:grid-cols-[15rem_minmax(0,1fr)]">
        {/* A row that scrolls sideways on phones; a list down the side on laptops. */}
        <nav aria-label="Settings" className="min-w-0 lg:sticky lg:top-8 lg:self-start">
          <ul
            ref={listRef}
            className={`${phoneBleed} relative flex gap-1 overflow-x-auto border-y border-line bg-paper py-1 sm:mx-0 sm:w-fit sm:max-w-full sm:rounded-xl sm:border sm:px-1 lg:w-auto lg:flex-col lg:border-0 lg:bg-transparent lg:p-0`}
          >
            {sections.map((s) => {
              const selected = s.key === section;
              const Icon = s.icon;
              return (
                <li key={s.key} className="shrink-0">
                  <button
                    type="button"
                    aria-current={selected ? "page" : undefined}
                    onClick={() => open(s.key)}
                    className={`flex min-h-10 w-full items-center gap-2.5 whitespace-nowrap rounded-lg px-3.5 text-left text-[15px] transition-colors lg:min-h-11 ${
                      selected ? "bg-ink font-bold text-white" : "text-ink hover:bg-desk"
                    }`}
                  >
                    <Icon width={18} height={18} className={`hidden lg:block ${selected ? "" : "text-muted"}`} aria-hidden="true" />
                    {s.label}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="flex min-w-0 max-w-3xl flex-col gap-5">
          <div>
            <h2 className="text-[22px] font-bold leading-tight">{current.label}</h2>
            <p className="mt-1 text-[15px] text-muted">{current.intro}</p>
          </div>
          {/* Every section stays on the page, hidden when not chosen, so changes you
              haven't saved are still there when you come back to it. */}
          <div hidden={section !== "profile"}>
            <ProfileSettings key={user.name} />
          </div>
          <div hidden={section !== "workspace"}>
            <CompanySettings
              key={[workspace.name, workspace.industry, workspace.size, workspace.country].join("|")}
            />
          </div>
          <div hidden={section !== "email"}>
            <InboxSettings />
          </div>
          <div hidden={section !== "ai"}>
            <AiSettings />
          </div>
          <div hidden={section !== "privacy"}>
            <PrivacySettings />
          </div>
        </div>
      </div>
    </div>
  );
}
