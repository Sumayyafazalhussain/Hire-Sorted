"use client";

import Link from "next/link";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AlertIcon, CheckIcon, CloseIcon } from "@/components/icons";

type ToastInput = {
  message: string;
  /** Something didn't work. Shows a warning sign instead of a tick. */
  problem?: boolean;
  /** A button in the message, such as Undo. */
  action?: { label: string; onClick: () => void };
  /** A link in the message, such as "See candidates". */
  link?: { label: string; href: string };
};

type Toast = ToastInput & { id: number };

const ToastContext = createContext<((toast: ToastInput) => void) | null>(null);

/** Short messages at the bottom of the screen that say what happened. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setToasts((list) => list.filter((t) => t.id !== id));
  }, []);

  const show = useCallback((toast: ToastInput) => {
    const id = nextId.current++;
    // Keep at most three on screen.
    setToasts((list) => [...list.slice(-2), { ...toast, id }]);
  }, []);

  const value = useMemo(() => show, [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex flex-col items-center gap-2 px-4 md:bottom-6 md:items-end md:px-6"
      >
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onDismiss={() => dismiss(toast.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastItem({ toast, onDismiss }: { toast: Toast; onDismiss: () => void }) {
  const [paused, setPaused] = useState(false);

  // Go away after a few seconds, unless the pointer or focus is on it.
  useEffect(() => {
    if (paused) return;
    const timer = setTimeout(onDismiss, 6000);
    return () => clearTimeout(timer);
  }, [paused, onDismiss]);

  return (
    <div
      role="status"
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="toast-in pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-xl bg-ink py-2 pl-4 pr-2 text-[15px] text-white shadow-lg"
    >
      {toast.problem ? (
        <AlertIcon width={18} height={18} className="shrink-0 text-highlighter" />
      ) : (
        <CheckIcon width={18} height={18} className="shrink-0 text-highlighter" />
      )}
      <span className="min-w-0 flex-1 py-1.5">{toast.message}</span>
      {toast.action ? (
        <button
          type="button"
          onClick={() => {
            toast.action?.onClick();
            onDismiss();
          }}
          className="shrink-0 rounded-lg px-3 py-2 font-bold text-highlighter hover:bg-white/10"
        >
          {toast.action.label}
        </button>
      ) : null}
      {toast.link ? (
        <Link
          href={toast.link.href}
          onClick={onDismiss}
          className="shrink-0 rounded-lg px-3 py-2 font-bold text-highlighter hover:bg-white/10"
        >
          {toast.link.label}
        </Link>
      ) : null}
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss"
        className="flex size-9 shrink-0 items-center justify-center rounded-lg text-white/80 hover:bg-white/10 hover:text-white"
      >
        <CloseIcon width={16} height={16} />
      </button>
    </div>
  );
}

export function useToast() {
  const toast = useContext(ToastContext);
  if (!toast) throw new Error("useToast must be used inside ToastProvider");
  return toast;
}
