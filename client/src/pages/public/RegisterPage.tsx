import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router";
import { PageHeader } from "@/components/states/async-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { registerFormSchema, type RegisterFormValues } from "@/features/auth/schemas";
import { getApiErrorMessage } from "@/services/api";
import { useAuthStore } from "@/store/auth-store";
import { dashboardPathForRole } from "@/types/auth";

export function RegisterPage() {
  const registerUser = useAuthStore((state) => state.register);
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<RegisterFormValues>({
    resolver: zodResolver(registerFormSchema),
    defaultValues: { fullName: "", email: "", phone: "", password: "", role: "parent" },
  });

  async function onSubmit(values: RegisterFormValues) {
    setError(null);
    try {
      const user = await registerUser({
        fullName: values.fullName,
        email: values.email,
        password: values.password,
        phone: values.phone || undefined,
        role: values.role,
      });
      navigate(dashboardPathForRole(user.role));
    } catch (err) {
      setError(getApiErrorMessage(err, "Unable to create the account."));
    }
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <PageHeader title="Register" description="Create a parent or teacher account. Administrator accounts cannot be registered publicly." />
      <Card>
        <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)} noValidate>
          <div>
            <Label htmlFor="fullName">Full name</Label>
            <Input id="fullName" className="mt-2" {...form.register("fullName")} />
          </div>
          <div>
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" className="mt-2" {...form.register("email")} />
          </div>
          <div>
            <Label htmlFor="phone">Phone (optional)</Label>
            <Input id="phone" className="mt-2" {...form.register("phone")} />
          </div>
          <div>
            <Label htmlFor="password">Password</Label>
            <Input id="password" type="password" className="mt-2" {...form.register("password")} />
          </div>
          <fieldset>
            <legend className="text-sm font-semibold text-navy-900">I am a</legend>
            <div className="mt-2 flex gap-4 text-sm">
              <label className="flex items-center gap-2">
                <input type="radio" value="parent" {...form.register("role")} />
                Parent
              </label>
              <label className="flex items-center gap-2">
                <input type="radio" value="teacher" {...form.register("role")} />
                Teacher
              </label>
            </div>
          </fieldset>
          {error ? <p className="text-sm text-red-700">{error}</p> : null}
          <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Creating account…" : "Create account"}
          </Button>
        </form>
        <p className="mt-4 text-sm text-muted">
          Already registered? <Link to="/login" className="font-semibold text-blue-700">Login</Link>
        </p>
      </Card>
    </div>
  );
}
