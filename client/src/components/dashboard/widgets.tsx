import type { ComponentProps, ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/services/api";

export function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <Card>
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-2 font-display text-3xl text-navy-900">{value}</p>
    </Card>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-sm font-semibold text-navy-900">
      {label}
      <div className="mt-2 font-normal">{children}</div>
    </label>
  );
}

export function TextField(props: ComponentProps<typeof Input> & { label: string }) {
  const { label, ...input } = props;
  return (
    <Field label={label}>
      <Input {...input} />
    </Field>
  );
}

export function AreaField(props: ComponentProps<typeof Textarea> & { label: string }) {
  const { label, ...input } = props;
  return (
    <Field label={label}>
      <Textarea {...input} />
    </Field>
  );
}

export function SelectField({
  label,
  options,
  ...props
}: ComponentProps<"select"> & { label: string; options: Array<{ value: string; label: string }> }) {
  return (
    <Field label={label}>
      <select className="h-11 w-full rounded-xl border border-line bg-white px-3 text-sm" {...props}>
        <option value="">Select</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function rupees(paise?: number | null) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format((paise ?? 0) / 100);
}

export function Badge({ children }: { children: ReactNode }) {
  return <span className="rounded-full bg-paper px-2.5 py-1 text-xs font-semibold capitalize text-navy-800">{children}</span>;
}

export async function uploadFile(file: File, purpose: string) {
  const body = new FormData();
  body.append("file", file);
  body.append("purpose", purpose);
  const response = await api.post<{ file: { id: string } }>("/files/upload", body, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return response.data.file.id;
}

export function Submit({ pending, children }: { pending: boolean; children: ReactNode }) {
  return (
    <Button type="submit" disabled={pending}>
      {pending ? "Saving…" : children}
    </Button>
  );
}

export { Label };
