"use client";

import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { CloseIcon } from "@/components/icons";
import { Button } from "./button";

/**
 * A pop-up window built on the browser's own dialog, which keeps keyboard
 * focus inside and closes with Escape. On a phone it fills the screen.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  wide = false,
  compact = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  /** A small window in the middle, even on a phone, for questions such as "Delete?". */
  compact?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  // Next.js keeps pages alive after you leave them. Close the dialog then.
  useLayoutEffect(() => {
    const dialog = ref.current;
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={() => {
        // The browser closed it by itself (for example after a second
        // Escape). Ignore the late notice from a close the app already made,
        // or from a window that has opened again since.
        if (open && !ref.current?.open) onClose();
      }}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        // A click on the dark area around the window closes it.
        if (e.target === e.currentTarget) onClose();
      }}
      // An open dialog is pinned to the top and bottom of the screen, so it
      // needs h-fit to be as tall as its content instead of the whole screen.
      className={
        compact
          ? "m-auto h-fit max-h-[90dvh] w-[calc(100%-2rem)] max-w-md rounded-2xl bg-paper p-0 text-ink shadow-xl"
          : `m-0 h-dvh max-h-none w-full max-w-none bg-paper p-0 text-ink sm:m-auto sm:h-fit sm:max-h-[90dvh] sm:rounded-2xl sm:shadow-xl ${
              wide ? "sm:max-w-3xl" : "sm:max-w-lg"
            }`
      }
    >
      {open ? (
        <div className={`toast-in flex flex-col ${compact ? "max-h-[90dvh]" : "h-full sm:max-h-[90dvh]"}`}>
          <div className="flex items-start justify-between gap-4 border-b border-line-soft px-5 py-4 sm:px-6">
            <div>
              <h2 id={titleId} className="text-[21px] font-bold leading-tight">
                {title}
              </h2>
              {description ? <div className="mt-1 text-[15px] text-muted">{description}</div> : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="-mr-2 -mt-1 flex size-11 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-desk hover:text-ink"
            >
              <CloseIcon />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
          {footer ? (
            <div className="flex flex-col-reverse gap-2 border-t border-line-soft px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
              {footer}
            </div>
          ) : null}
        </div>
      ) : null}
    </dialog>
  );
}

/**
 * Asks before something that is hard to undo, such as deleting. The question
 * says exactly what will happen, and the button repeats the action.
 */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  danger = false,
  busy = false,
  confirmDisabled = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  children?: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  busy?: boolean;
  confirmDisabled?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Dialog
      open={open}
      onClose={onCancel}
      title={title}
      compact
      footer={
        <>
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant={danger ? "danger" : "primary"} onClick={onConfirm} busy={busy} disabled={confirmDisabled}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 text-[15px] leading-relaxed text-ink-soft">{children}</div>
    </Dialog>
  );
}
