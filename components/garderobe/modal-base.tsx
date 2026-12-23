"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode, RefObject } from "react";

export type ModalPlacement = "centre" | "top" | "bottom" | "side";

export type ModalBaseProps = {
  open: boolean;
  /** Called by Escape and by a tap on the scrim. */
  onClose: () => void;
  /** The id of the visible title. Pass this or `label`. */
  labelledBy?: string;
  /** A spoken name, for the rare modal with no visible title. */
  label?: string;
  describedBy?: string;
  placement?: ModalPlacement;
  /** Set to false for a decision that must be answered. Escape and the scrim then do nothing. */
  dismissible?: boolean;
  /** The element that takes focus on opening. The panel itself takes it by default. */
  initialFocusRef?: RefObject<HTMLElement | null>;
  /** Classes for the panel: its width, padding and ground. */
  className?: string;
  children: ReactNode;
};

const WRAPPER: Record<ModalPlacement, string> = {
  centre: "items-center justify-center px-s20",
  // Search opens here, because the keyboard covers the lower half of a phone.
  top: "items-start justify-center px-s14 pt-[max(14px,env(safe-area-inset-top))] md:pt-[15vh]",
  bottom: "items-end justify-center",
  side: "items-end justify-center md:items-stretch md:justify-end"
};

const PANEL: Record<ModalPlacement, string> = {
  centre: "animate-pop max-h-[calc(100dvh-40px)] rounded-modal",
  top: "animate-pop max-h-[min(480px,70dvh)] rounded-modal",
  bottom: "slide-panel starting:translate-y-full max-h-[88dvh] rounded-t-sheet",
  side: [
    "slide-panel max-h-[88dvh] rounded-t-sheet starting:translate-y-full",
    "md:max-h-none md:rounded-none md:shadow-panel-edge",
    "md:starting:translate-x-full md:starting:translate-y-0"
  ].join(" ")
};

const FOCUSABLE = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "summary",
  "[contenteditable='true']",
  "[tabindex]:not([tabindex='-1'])"
].join(",");

function getFocusable(panel: HTMLElement): HTMLElement[] {
  const candidates = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((element) => {
    if (element.tabIndex < 0 || element.closest("[hidden],[inert]")) return false;
    return typeof element.checkVisibility !== "function" || element.checkVisibility();
  });

  // Tab stops once per radio group, on the checked radio or else the first one.
  return candidates.filter((element) => {
    if (!(element instanceof HTMLInputElement) || element.type !== "radio" || !element.name) return true;
    const group = candidates.filter(
      (other): other is HTMLInputElement =>
        other instanceof HTMLInputElement &&
        other.type === "radio" &&
        other.name === element.name &&
        other.form === element.form
    );
    return element === (group.find((radio) => radio.checked) ?? group[0]);
  });
}

type OpenModal = { panel: HTMLElement; returnTargets: HTMLElement[] };

/** Modals open now, oldest first. Only the last one listens to the keyboard. */
const openModals: OpenModal[] = [];

/** Where focus goes after each panel, kept past closing for a modal that opens as another closes. */
const returnTargetsOf = new WeakMap<Element, HTMLElement[]>();

let restoreScroll: (() => void) | null = null;

function lockScroll() {
  const root = document.documentElement;
  const body = document.body;
  const previousOverflow = root.style.overflow;
  const previousPadding = body.style.paddingRight;
  const scrollbar = window.innerWidth - root.clientWidth;

  root.style.overflow = "hidden";
  // The page keeps its width when the scrollbar goes, so nothing jumps sideways.
  if (scrollbar > 0 && root.clientWidth > 0) body.style.paddingRight = `${scrollbar}px`;

  restoreScroll = () => {
    root.style.overflow = previousOverflow;
    body.style.paddingRight = previousPadding;
    restoreScroll = null;
  };
}

/**
 * The behaviour under every Garderobe modal: a named dialog role, a focus trap,
 * Escape, focus return and a page that does not scroll behind it.
 *
 * Screens use Dialog, BottomSheet or SidePanel. This component is for building
 * another of those, not for building a one-off modal.
 */
export function ModalBase({ open, ...props }: ModalBaseProps) {
  return open ? <OpenModalBase {...props} /> : null;
}

function OpenModalBase({
  onClose,
  labelledBy,
  label,
  describedBy,
  placement = "centre",
  dismissible = true,
  initialFocusRef,
  className = "",
  children
}: Omit<ModalBaseProps, "open">) {
  const panelRef = useRef<HTMLDivElement>(null);

  // Read during the first render, because an autoFocus child moves focus before effects run.
  const [opener] = useState<HTMLElement | null>(() =>
    typeof document !== "undefined" && document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null
  );

  const handleKey = (event: KeyboardEvent | ReactKeyboardEvent) => {
    const panel = panelRef.current;
    if (!panel || event.defaultPrevented || openModals.at(-1)?.panel !== panel) return;

    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (dismissible) onClose();
      return;
    }

    if (event.key !== "Tab") return;

    const focusable = getFocusable(panel);
    const first = focusable[0];
    const last = focusable.at(-1);
    const active = document.activeElement;

    if (!first || !last) {
      event.preventDefault();
      panel.focus();
    } else if (!panel.contains(active) || (event.shiftKey ? active === first || active === panel : active === last)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  };

  const latestHandleKey = useRef(handleKey);
  useLayoutEffect(() => {
    latestHandleKey.current = handleKey;
  });

  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;

    // When one modal opens from another that then closes, focus falls back to
    // whatever opened the first of them.
    const parentPanel = opener?.closest('[role="dialog"]');
    const inherited = (parentPanel && returnTargetsOf.get(parentPanel)) || [];
    const entry: OpenModal = {
      panel,
      returnTargets: [...(opener ? [opener] : []), ...inherited]
    };
    returnTargetsOf.set(panel, entry.returnTargets);
    openModals.push(entry);
    if (openModals.length === 1) lockScroll();

    if (initialFocusRef?.current) initialFocusRef.current.focus();
    else if (!panel.contains(document.activeElement)) panel.focus({ preventScroll: true });

    // Keys pressed inside the panel arrive through React first. This listener
    // covers the moment when focus has dropped to the page behind.
    const onDocumentKey = (event: KeyboardEvent) => {
      if (event.target instanceof Node && panel.contains(event.target)) return;
      latestHandleKey.current(event);
    };
    document.addEventListener("keydown", onDocumentKey);

    return () => {
      document.removeEventListener("keydown", onDocumentKey);
      openModals.splice(openModals.indexOf(entry), 1);
      if (openModals.length === 0) restoreScroll?.();

      const active = document.activeElement;
      if (!active || active === document.body || panel.contains(active)) {
        entry.returnTargets
          .find((target) => target !== document.body && target.isConnected && !panel.contains(target))
          ?.focus({ preventScroll: true });
      }
    };
    // The modal is set up once per opening. Later renders reach it through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className={`fixed inset-0 z-[70] flex ${WRAPPER[placement]}`} onKeyDown={handleKey}>
      {/* The scrim is for a pointer. Escape and the panel's own buttons serve the keyboard. */}
      <button
        type="button"
        tabIndex={-1}
        aria-label="dismiss"
        onClick={dismissible ? onClose : undefined}
        className="absolute inset-0 cursor-default bg-scrim"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-label={labelledBy ? undefined : label}
        aria-describedby={describedBy}
        tabIndex={-1}
        className={[
          "relative w-full overflow-y-auto overscroll-contain bg-cream text-ink outline-none",
          PANEL[placement],
          className
        ].join(" ")}
      >
        {children}
      </div>
    </div>
  );
}
