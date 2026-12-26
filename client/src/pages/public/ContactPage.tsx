import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { PageHeader } from "@/components/states/async-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api, getApiErrorMessage } from "@/services/api";

const contactSchema = z.object({
  fullName: z.string().min(2, "Enter your name."),
  email: z.string().email("Enter a valid email."),
  phone: z.string().optional(),
  topic: z.string().min(2, "Choose a topic."),
  message: z.string().min(10, "Please write a little more detail."),
});

type ContactValues = z.infer<typeof contactSchema>;

export function ContactPage() {
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const form = useForm<ContactValues>({
    resolver: zodResolver(contactSchema),
    defaultValues: { fullName: "", email: "", phone: "", topic: "General enquiry", message: "" },
  });

  async function onSubmit(values: ContactValues) {
    setError(null);
    setStatus(null);
    try {
      const response = await api.post<{ message: string }>("/catalog/contact", values);
      setStatus(response.data.message);
      form.reset();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-14 md:px-6">
      <PageHeader title="Contact" description="Send a message to the TuitionConnect team. We will review enquiries from this form." />
      <Card>
        <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)} noValidate>
          <div>
            <Label htmlFor="fullName">Full name</Label>
            <Input id="fullName" className="mt-2" {...form.register("fullName")} />
            {form.formState.errors.fullName ? <p className="mt-1 text-sm text-red-700">{form.formState.errors.fullName.message}</p> : null}
          </div>
          <div>
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" className="mt-2" {...form.register("email")} />
            {form.formState.errors.email ? <p className="mt-1 text-sm text-red-700">{form.formState.errors.email.message}</p> : null}
          </div>
          <div>
            <Label htmlFor="phone">Phone (optional)</Label>
            <Input id="phone" className="mt-2" {...form.register("phone")} />
          </div>
          <div>
            <Label htmlFor="topic">Topic</Label>
            <Input id="topic" className="mt-2" {...form.register("topic")} />
          </div>
          <div>
            <Label htmlFor="message">Message</Label>
            <Textarea id="message" className="mt-2" {...form.register("message")} />
            {form.formState.errors.message ? <p className="mt-1 text-sm text-red-700">{form.formState.errors.message.message}</p> : null}
          </div>
          {error ? <p className="text-sm text-red-700">{error}</p> : null}
          {status ? <p className="text-sm text-blue-700">{status}</p> : null}
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Sending…" : "Send message"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
