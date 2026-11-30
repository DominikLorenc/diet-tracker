import { ChevronLeft, ChevronRight } from "lucide-react";

type PageItem = number | "gap";

// How many pages to show on each side of the current one
const SIBLINGS = 1;

/**
 * Page numbers to render, with "gap" where a run of pages is skipped.
 * Always keeps the first and last page, e.g. 1 … 4 5 6 … 12.
 */
export const getPageItems = (
  current: number,
  totalPages: number,
): PageItem[] => {
  const pages = new Set<number>([1, totalPages]);
  for (let p = current - SIBLINGS; p <= current + SIBLINGS; p++) {
    if (p >= 1 && p <= totalPages) pages.add(p);
  }

  const sorted = [...pages].sort((a, b) => a - b);
  const items: PageItem[] = [];
  sorted.forEach((page, index) => {
    const previous = sorted[index - 1];
    if (previous !== undefined) {
      // A gap of exactly one page is shown as that page — "…" would take the same space
      if (page - previous === 2) items.push(previous + 1);
      else if (page - previous > 2) items.push("gap");
    }
    items.push(page);
  });
  return items;
};

type Props = {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  disabled?: boolean;
};

// One segmented bar in the nutrition-label style (same build as PortionStepper):
// cells share borders, the current page is inverted, numbers are mono.
const cellClass =
  "flex-1 min-w-0 h-12 flex items-center justify-center border-l-2 border-ink font-mono text-sm font-semibold first:border-l-0";
const interactiveClass =
  "cursor-pointer transition-colors hover:bg-ink hover:text-paper disabled:cursor-default disabled:text-ink-muted disabled:hover:bg-transparent disabled:hover:text-ink-muted";
const arrowClass = `${cellClass} ${interactiveClass} flex-none w-12`;

export const Pagination = ({
  page,
  totalPages,
  onPageChange,
  disabled = false,
}: Props) => {
  if (totalPages <= 1) return null;

  return (
    <nav aria-label="Paginacja" className="border-2 border-ink bg-card">
      <div className="flex items-baseline justify-between px-3 py-1 border-b-2 border-ink">
        <span className="text-xs font-extrabold uppercase">Strona</span>
        <span className="font-mono text-sm font-semibold">
          {page} <span className="text-ink-muted">z {totalPages}</span>
        </span>
      </div>

      <div className="flex items-stretch">
        <button
          type="button"
          onClick={() => onPageChange(page - 1)}
          disabled={disabled || page === 1}
          aria-label="Poprzednia strona"
          className={arrowClass}
        >
          <ChevronLeft size={18} strokeWidth={3} strokeLinecap="square" />
        </button>

        {getPageItems(page, totalPages).map((item, index) =>
          item === "gap" ? (
            <span
              key={`gap-${index}`}
              aria-hidden="true"
              className={`${cellClass} text-ink-muted`}
            >
              …
            </span>
          ) : item === page ? (
            <span
              key={item}
              aria-current="page"
              aria-label={`Strona ${item}, bieżąca`}
              className={`${cellClass} bg-ink text-paper`}
            >
              {item}
            </span>
          ) : (
            <button
              key={item}
              type="button"
              onClick={() => onPageChange(item)}
              disabled={disabled}
              aria-label={`Strona ${item}`}
              className={`${cellClass} ${interactiveClass}`}
            >
              {item}
            </button>
          ),
        )}

        <button
          type="button"
          onClick={() => onPageChange(page + 1)}
          disabled={disabled || page >= totalPages}
          aria-label="Następna strona"
          className={arrowClass}
        >
          <ChevronRight size={18} strokeWidth={3} strokeLinecap="square" />
        </button>
      </div>
    </nav>
  );
};
