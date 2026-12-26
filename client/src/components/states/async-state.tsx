import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";

export function LoadingState({ label = "Loading…" }: { label?: string }) {
  return (
    <Card className="space-y-3" role="status" aria-live="polite">
      <p className="text-sm text-muted">{label}</p>
      <div className="h-3 w-2/3 animate-pulse rounded-full bg-line" />
      <div className="h-3 w-1/2 animate-pulse rounded-full bg-line" />
      <div className="h-24 animate-pulse rounded-xl bg-paper" />
    </Card>
  );
}

export function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <Card>
      <h2 className="font-display text-2xl text-navy-900">{title}</h2>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">{description}</p>
    </Card>
  );
}

export function ErrorState({ message }: { message: string }) {
  return (
    <Card className="border-red-200 bg-red-50 text-red-800" role="alert">
      {message}
    </Card>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div>
        {eyebrow ? <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-700">{eyebrow}</p> : null}
        <h1 className="mt-2 font-display text-3xl text-navy-900 md:text-4xl">{title}</h1>
        {description ? <p className="mt-3 max-w-2xl text-base leading-7 text-muted">{description}</p> : null}
      </div>
      {actions}
    </div>
  );
}
