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

export const SearchIcon = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="10" cy="10" r="6" />
    <path d="M14.5 14.5L19 19" />
  </Icon>
);

export const PlusIcon = (p: IconProps) => (
  <Icon {...p} strokeWidth={2}>
    <path d="M11 4v14M4 11h14" />
  </Icon>
);

/** A pencil: the AI's drafts and suggestions. */
export const PencilIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M14.5 4.5l3 3L8 17H5v-3z" />
    <path d="M12.5 6.5l3 3" />
  </Icon>
);

/** Editing something HR owns. */
export const EditIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M10 4H5v13h13v-5" />
    <path d="M15.5 3.5l3 3L11 14H8v-3z" />
  </Icon>
);

export const CopyIcon = (p: IconProps) => (
  <Icon {...p}>
    <rect x="7" y="7" width="11" height="11" rx="2" />
    <path d="M4 14V4h10" />
  </Icon>
);

export const ArrowRightIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M4 11h13M12 6l5 5-5 5" />
  </Icon>
);

export const ChevronLeftIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M13 5l-6 6 6 6" />
  </Icon>
);

export const ChevronRightIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M9 5l6 6-6 6" />
  </Icon>
);

export const PaperclipIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M16 10l-6 6a3 3 0 0 1-4.2-4.2l7-7a2 2 0 0 1 2.8 2.8l-7 7a1 1 0 0 1-1.4-1.4l6-6" />
  </Icon>
);

export const LinkIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M9.5 12.5a3.5 3.5 0 0 0 5 0l3-3a3.5 3.5 0 0 0-5-5l-1 1" />
    <path d="M12.5 9.5a3.5 3.5 0 0 0-5 0l-3 3a3.5 3.5 0 0 0 5 5l1-1" />
  </Icon>
);

export const FileIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M6 3h7l4 4v12H6z" />
    <path d="M13 3v4h4" />
  </Icon>
);

export const ImageFileIcon = (p: IconProps) => (
  <Icon {...p}>
    <rect x="3" y="4" width="16" height="14" rx="2" />
    <circle cx="8" cy="9" r="1.5" />
    <path d="M19 15l-4.5-4.5L6 18" />
  </Icon>
);

export const RefreshIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M18 11a7 7 0 1 1-2-4.9" />
    <path d="M18 3v4h-4" />
  </Icon>
);

export const UploadIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M11 15V4M6.5 8.5L11 4l4.5 4.5" />
    <path d="M4 15v3h14v-3" />
  </Icon>
);

export const LockIcon = (p: IconProps) => (
  <Icon {...p}>
    <rect x="4.5" y="10" width="13" height="9" rx="2" />
    <path d="M7.5 10V7a3.5 3.5 0 0 1 7 0v3" />
  </Icon>
);

export const ShieldIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M11 3l7 3v5c0 4.5-3 7.5-7 8.5-4-1-7-4-7-8.5V6z" />
    <path d="M8 11l2 2 4-4" />
  </Icon>
);

export const ScaleIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M11 4v15M7 19h8M4 7h14" />
    <path d="M4 7l-2 5a2.5 2.5 0 0 0 4 0zM18 7l-2 5a2.5 2.5 0 0 0 4 0z" />
  </Icon>
);

export const HighlighterIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M13 4l5 5-7 7H6v-5z" />
    <path d="M4 19h8" />
  </Icon>
);

export const MoreIcon = (p: IconProps) => (
  <Icon {...p} strokeWidth={2.6}>
    <path d="M5 11h.01M11 11h.01M17 11h.01" />
  </Icon>
);

export const LogOutIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M9 4H5v14h4M13 7l4 4-4 4M17 11H8" />
  </Icon>
);

export const TrashIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M4 6h14M9 6V4h4v2M6 6l1 13h8l1-13" />
    <path d="M9.5 10v5.5M12.5 10v5.5" />
  </Icon>
);

export const SendIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M19 3L9.5 12.5M19 3l-6 16-3.5-6.5L3 9z" />
  </Icon>
);

export const UserIcon = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="11" cy="7.5" r="3.5" />
    <path d="M4 19c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5" />
  </Icon>
);

export const BuildingIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M4 19V4h9v15M13 9h5v10M2.5 19h17" />
    <path d="M7 7.5h3M7 11h3M7 14.5h3" />
  </Icon>
);
