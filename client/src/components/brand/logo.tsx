import { Link } from "react-router";

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-3 text-navy-900">
      <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-navy-900 text-sm font-bold text-white">
        TC
      </span>
      {compact ? null : (
        <span>
          <span className="block font-display text-lg leading-none">TuitionConnect</span>
          <span className="mt-1 block text-[11px] uppercase tracking-[0.16em] text-muted">Learning marketplace</span>
        </span>
      )}
    </Link>
  );
}
