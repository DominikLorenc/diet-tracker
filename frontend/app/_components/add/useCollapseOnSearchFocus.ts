"use client";

import { FocusEvent, useEffect, useRef, useState } from "react";

const isTextInput = (element: EventTarget | null) =>
  element instanceof HTMLInputElement && element.type === "text";

/**
 * Collapses a page header while the user types into a text input inside the
 * returned container, so the on-screen keyboard doesn't leave room only for
 * the header and the input.
 *
 * The header stays collapsed when focus (or a tap) moves elsewhere inside the
 * container — e.g. tapping a search result — so the layout doesn't jump
 * under the user's finger mid-tap. It expands again when the user interacts
 * with anything outside the container, or calls `expand()` explicitly.
 */
export function useCollapseOnSearchFocus() {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  // Tapping a non-focusable element blurs the input with relatedTarget=null,
  // so we remember where the last pointer press landed to tell inside from outside.
  const lastPointerDownInsideRef = useRef(false);

  useEffect(() => {
    if (!isCollapsed) return;
    const handlePointerDown = (event: PointerEvent) => {
      const container = containerRef.current;
      lastPointerDownInsideRef.current =
        !!container &&
        event.target instanceof Node &&
        container.contains(event.target);
    };
    document.addEventListener("pointerdown", handlePointerDown, true);
    return () =>
      document.removeEventListener("pointerdown", handlePointerDown, true);
  }, [isCollapsed]);

  const onFocus = (event: FocusEvent<HTMLDivElement>) => {
    if (isTextInput(event.target)) setIsCollapsed(true);
  };

  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    const next = event.relatedTarget;
    const focusStaysInside =
      next instanceof Node && !!containerRef.current?.contains(next);
    if (focusStaysInside) return;
    if (next === null && lastPointerDownInsideRef.current) return;
    setIsCollapsed(false);
  };

  return {
    isCollapsed,
    expand: () => setIsCollapsed(false),
    containerProps: { ref: containerRef, onFocus, onBlur },
  };
}
