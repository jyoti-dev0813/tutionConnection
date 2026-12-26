import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { PageHeader } from "@/components/states/async-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, getApiErrorMessage } from "@/services/api";

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [devToken, setDevToken] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      const response = await api.post("/auth/forgot-password", { email });
      setMessage(response.data.message);
      setDevToken(response.data.devResetToken ?? null);
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <PageHeader title="Forgot password" description="Reset instructions are emailed when SMTP is configured. Otherwise the platform stores a secure reset token." />
      <Card>
        <form className="space-y-4" onSubmit={onSubmit}>
          <div>
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" className="mt-2" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </div>
          {error ? <p className="text-sm text-red-700">{error}</p> : null}
          {message ? <p className="text-sm text-blue-700">{message}</p> : null}
          {devToken ? <p className="text-sm">Development reset token: {devToken}</p> : null}
          <Button type="submit" className="w-full">Send reset instructions</Button>
        </form>
        <p className="mt-4 text-sm"><Link to="/reset-password" className="font-semibold text-blue-700">Have a reset token?</Link></p>
      </Card>
    </div>
  );
}

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const [token, setToken] = useState(params.get("token") ?? "");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await api.post("/auth/verify-email", { token });
      setMessage("Email verified.");
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <PageHeader title="Verify email" description="Enter the verification token sent to your email, or the development token shown after registration." />
      <Card>
        <form className="space-y-4" onSubmit={onSubmit}>
          <div>
            <Label htmlFor="token">Verification token</Label>
            <Input id="token" className="mt-2" value={token} onChange={(event) => setToken(event.target.value)} required />
          </div>
          {error ? <p className="text-sm text-red-700">{error}</p> : null}
          {message ? <p className="text-sm text-blue-700">{message}</p> : null}
          <Button type="submit" className="w-full">Verify email</Button>
        </form>
      </Card>
    </div>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const [token, setToken] = useState(params.get("token") ?? "");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await api.post("/auth/reset-password", { token, password });
      setMessage("Password updated. You can sign in with the new password.");
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <PageHeader title="Reset password" description="Enter the reset token and a new password." />
      <Card>
        <form className="space-y-4" onSubmit={onSubmit}>
          <div>
            <Label htmlFor="token">Reset token</Label>
            <Input id="token" className="mt-2" value={token} onChange={(event) => setToken(event.target.value)} required />
          </div>
          <div>
            <Label htmlFor="password">New password</Label>
            <Input id="password" type="password" className="mt-2" value={password} onChange={(event) => setPassword(event.target.value)} required />
          </div>
          {error ? <p className="text-sm text-red-700">{error}</p> : null}
          {message ? <p className="text-sm text-blue-700">{message}</p> : null}
          <Button type="submit" className="w-full">Update password</Button>
        </form>
      </Card>
    </div>
  );
}
