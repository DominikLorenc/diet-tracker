"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { MoreHorizontal } from "lucide-react";

export type MealAction = {
  label: string;
  icon: ReactNode;
  onSelect: () => void;
};

type MealActionsMenuProps = {
  mealLabel: string;
  actions: MealAction[];
};

type MenuPosition = { top: number; right: number };

const MENU_GAP_PX = 4;

// Secondary meal actions (copy, save as recipe) behind a "⋯" button, so the primary
// "add" link keeps the whole row and never wraps on narrow screens.
// The menu is portaled to <body>: the meal list wrapper is overflow-hidden (collapse animation)
// and would clip an absolutely positioned dropdown.
export const MealActionsMenu = ({
  mealLabel,
  actions,
}: MealActionsMenuProps) => {
  const [position, setPosition] = useState<MenuPosition | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const isOpen = position !== null;

  // The menu is position: fixed, so it is anchored by re-reading where the button is right now
  const measurePosition = (): MenuPosition | null => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return null;
    return {
      top: rect.bottom + MENU_GAP_PX,
      right: window.innerWidth - rect.right,
    };
  };

  const open = () => setPosition(measurePosition());

  const close = (returnFocus: boolean) => {
    setPosition(null);
    if (returnFocus) triggerRef.current?.focus();
  };

  useEffect(() => {
    if (!isOpen) return;
    // preventScroll: focusing the first item must not jump the page
    itemRefs.current[0]?.focus({ preventScroll: true });

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target)) return;
      if (triggerRef.current?.contains(target)) return;
      setPosition(null);
    };

    // Follow the button while the page scrolls or resizes; one update per frame at most
    let frameId = 0;
    const handleViewportChange = () => {
      cancelAnimationFrame(frameId);
      frameId = requestAnimationFrame(() => setPosition(measurePosition()));
    };

    document.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("scroll", handleViewportChange, true);
    window.addEventListener("resize", handleViewportChange);
    return () => {
      cancelAnimationFrame(frameId);
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("scroll", handleViewportChange, true);
      window.removeEventListener("resize", handleViewportChange);
    };
  }, [isOpen]);

  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const items = itemRefs.current.filter(
      (item): item is HTMLButtonElement => item !== null,
    );
    const currentIndex = items.findIndex(
      (item) => item === document.activeElement,
    );

    if (event.key === "Escape") {
      event.preventDefault();
      close(true);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      items[(currentIndex + 1) % items.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      items[(currentIndex - 1 + items.length) % items.length]?.focus();
    } else if (event.key === "Tab") {
      event.preventDefault();
      close(true);
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => (isOpen ? close(false) : open())}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label={`Więcej akcji: ${mealLabel}`}
        className={`w-11 h-11 shrink-0 flex items-center justify-center border-2 transition-colors cursor-pointer ${
          isOpen
            ? "border-ink bg-ink text-paper"
            : "border-transparent text-ink-muted hover:text-ink hover:border-ink"
        }`}
      >
        <MoreHorizontal size={20} strokeWidth={2.5} strokeLinecap="square" />
      </button>

      {position &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={`Akcje: ${mealLabel}`}
            onKeyDown={handleMenuKeyDown}
            style={{ top: position.top, right: position.right }}
            className="fixed z-50 min-w-56 border-2 border-ink bg-card shadow-[var(--shadow-hard)]"
          >
            {actions.map((action, index) => (
              <button
                key={action.label}
                ref={(element) => {
                  itemRefs.current[index] = element;
                }}
                type="button"
                role="menuitem"
                onClick={() => {
                  close(false);
                  action.onSelect();
                }}
                className="w-full flex items-center gap-3 min-h-12 px-3.5 text-left text-sm font-extrabold uppercase tracking-wide text-ink border-b border-ink last:border-b-0 hover:bg-paper focus:bg-paper focus:outline-none cursor-pointer"
              >
                {action.icon}
                {action.label}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
};
