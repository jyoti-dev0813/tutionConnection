import type { TextareaHTMLAttributes } from "react";
import { cn } from "@/utils/cn";

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "min-h-32 w-full rounded-xl border border-line bg-white px-3.5 py-3 text-sm text-ink shadow-sm placeholder:text-muted",
        className,
      )}
      {...props}
    />
  );
}
