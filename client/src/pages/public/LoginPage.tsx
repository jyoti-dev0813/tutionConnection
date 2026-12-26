import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useLocation, useNavigate } from "react-router";
import { PageHeader } from "@/components/states/async-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { loginFormSchema, type LoginFormValues } from "@/features/auth/schemas";
import { getApiErrorMessage } from "@/services/api";
import { useAuthStore } from "@/store/auth-store";
import { dashboardPathForRole } from "@/types/auth";

export function LoginPage() {
  const login = useAuthStore((state) => state.login);
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: { email: "", password: "" },
  });

  async function onSubmit(values: LoginFormValues) {
    setError(null);
    try {
      const user = await login(values.email, values.password);
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from || dashboardPathForRole(user.role));
    } catch (err) {
      setError(getApiErrorMessage(err, "Unable to sign in."));
    }
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <PageHeader title="Login" description="Sign in to your parent, teacher or admin dashboard." />
      <Card>
        <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)} noValidate>
          <div>
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" autoComplete="email" className="mt-2" {...form.register("email")} />
            {form.formState.errors.email ? <p className="mt-1 text-sm text-red-700">{form.formState.errors.email.message}</p> : null}
          </div>
          <div>
            <Label htmlFor="password">Password</Label>
            <Input id="password" type="password" autoComplete="current-password" className="mt-2" {...form.register("password")} />
            {form.formState.errors.password ? <p className="mt-1 text-sm text-red-700">{form.formState.errors.password.message}</p> : null}
          </div>
          {error ? <p className="text-sm text-red-700">{error}</p> : null}
          <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? "Signing in…" : "Sign in"}
          </Button>
        </form>
        <p className="mt-4 text-sm text-muted">
          New here? <Link to="/register" className="font-semibold text-blue-700">Create an account</Link>
        </p>
        <p className="mt-2 text-sm text-muted">
          <Link to="/forgot-password" className="font-semibold text-blue-700">Forgot password?</Link>
        </p>
      </Card>
    </div>
  );
}
