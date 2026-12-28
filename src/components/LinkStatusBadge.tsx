import type { LinkStatus } from "../lib/api";

const STYLES: Record<LinkStatus, { wrapper: string; dot: string; label: string }> = {
  active: {
    wrapper: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    dot: "bg-emerald-500",
    label: "Active",
  },
  paused: {
    wrapper: "bg-amber-50 text-amber-700 ring-amber-200",
    dot: "bg-amber-500",
    label: "Paused",
  },
  expired: {
    wrapper: "bg-rose-50 text-rose-700 ring-rose-200",
    dot: "bg-rose-500",
    label: "Expired",
  },
};

export function LinkStatusBadge({ status }: { status: LinkStatus }) {
  const s = STYLES[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${s.wrapper}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {s.label}
    </span>
  );
}
