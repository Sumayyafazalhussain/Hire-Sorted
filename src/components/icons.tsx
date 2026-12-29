import type { SVGProps } from "react";

export type IconProps = SVGProps<SVGSVGElement>;

function Icon({ children, ...props }: IconProps) {
  return (
    <svg
      width={20}
      height={20}
      viewBox="0 0 22 22"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  );
}

export function LogoMark(props: IconProps) {
  return (
    <svg width={26} height={22} viewBox="0 0 26 22" aria-hidden="true" focusable="false" {...props}>
      <rect x="0" y="0" width="26" height="5" rx="2.5" fill="#2446d8" />
      <rect x="0" y="8.5" width="19" height="5" rx="2.5" fill="#5e6878" />
      <rect x="0" y="17" width="12" height="5" rx="2.5" fill="#5e6878" />
    </svg>
  );
}

export const HomeIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M3 10l8-6 8 6v9h-5v-6H8v6H3z" />
  </Icon>
);

export const BriefcaseIcon = (p: IconProps) => (
  <Icon {...p}>
    <rect x="3" y="7" width="16" height="12" rx="2" />
    <path d="M8 7V4h6v3" />
  </Icon>
);

export const InboxIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M3 12l3-7h10l3 7v7H3z" />
    <path d="M3 12h5l1 2h4l1-2h5" />
  </Icon>
);

export const FilesIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M7 3h7l4 4v10H7z" />
    <path d="M14 3v4h4" />
    <path d="M4 7v12h10" />
  </Icon>
);

export const SortIcon = (p: IconProps) => (
  <Icon {...p} strokeWidth={2.2}>
    <path d="M4 6h14M4 11h10M4 16h6" />
  </Icon>
);

export const UsersIcon = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="9" cy="8" r="3" />
    <path d="M3 18c0-3 3-5 6-5s6 2 6 5" />
    <path d="M15 5.5a2.5 2.5 0 0 1 0 5M17 13c2 .6 3 2.3 3 5" />
  </Icon>
);

export const MailIcon = (p: IconProps) => (
  <Icon {...p}>
    <rect x="3" y="5" width="16" height="12" rx="2" />
    <path d="M3.5 6l7.5 6 7.5-6" />
  </Icon>
);

export const SettingsIcon = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="11" cy="11" r="3" />
    <path d="M11 2.5v2.2M11 17.3v2.2M2.5 11h2.2M17.3 11h2.2M5 5l1.6 1.6M15.4 15.4L17 17M5 17l1.6-1.6M15.4 6.6L17 5" />
  </Icon>
);

export const MenuIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M4 6h14M4 11h14M4 16h14" />
  </Icon>
);

export const CloseIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M5 5l12 12M17 5L5 17" />
  </Icon>
);

export const ChevronDownIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M6 9l5 5 5-5" />
  </Icon>
);

export const ArrowLeftIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M13 5l-6 6 6 6" />
  </Icon>
);

export const EyeIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M2 11s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z" />
    <circle cx="11" cy="11" r="2.5" />
  </Icon>
);

export const EyeOffIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M9 5.3A9.6 9.6 0 0 1 11 5c5.5 0 9 6 9 6a15 15 0 0 1-2.4 3M6 6.6C3.6 8.2 2 11 2 11s3.5 6 9 6c1.6 0 3-.5 4.2-1.2" />
    <path d="M3 3l16 16" />
  </Icon>
);

export const CheckIcon = (p: IconProps) => (
  <Icon {...p} strokeWidth={2.2}>
    <path d="M5 11.5l4 4 8-9" />
  </Icon>
);

export const CircleIcon = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="11" cy="11" r="6" />
  </Icon>
);

export const AlertIcon = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="11" cy="11" r="8" />
    <path d="M11 7v5M11 15v.5" />
  </Icon>
);

export const LogOutIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M9 4H5v14h4M13 7l4 4-4 4M17 11H8" />
  </Icon>
);
