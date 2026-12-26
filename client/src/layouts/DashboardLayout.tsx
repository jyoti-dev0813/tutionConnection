import { LogOut, Menu } from "lucide-react";
import { Suspense, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router";
import { Logo } from "@/components/brand/logo";
import { LoadingState } from "@/components/states/async-state";
import { Button } from "@/components/ui/button";
import { api, getApiErrorMessage } from "@/services/api";
import { useAuthStore } from "@/store/auth-store";
import { cn } from "@/utils/cn";

export interface DashboardNavItem {
  to: string;
  label: string;
}

export function DashboardLayout({
  title,
  items,
}: {
  title: string;
  items: DashboardNavItem[];
}) {
  const [open, setOpen] = useState(false);
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const navigate = useNavigate();
  const [verifyMessage, setVerifyMessage] = useState<string | null>(null);

  async function handleLogout() {
    await logout();
    navigate("/login");
  }

  const nav = (
    <nav className="flex flex-col gap-1" aria-label={`${title} navigation`}>
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to.split("/").length === 2}
          onClick={() => setOpen(false)}
          className={({ isActive }) =>
            cn(
              "rounded-xl px-3 py-2 text-sm font-medium text-navy-800 hover:bg-paper",
              isActive && "bg-navy-900 text-white hover:bg-navy-900",
            )
          }
        >
          {item.label}
        </NavLink>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen bg-paper">
      <div className="flex min-h-screen">
        <aside className="hidden w-72 shrink-0 border-r border-line bg-white p-5 lg:block">
          <Logo />
          <p className="mt-8 text-xs font-semibold uppercase tracking-[0.18em] text-muted">{title}</p>
          <div className="mt-4">{nav}</div>
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex items-center justify-between border-b border-line bg-white px-4 py-4 md:px-6">
            <div className="flex items-center gap-3">
              <button className="rounded-xl border border-line p-2 lg:hidden" onClick={() => setOpen((value) => !value)} aria-label="Open dashboard menu">
                <Menu size={18} />
              </button>
              <div>
                <p className="text-sm text-muted">{title}</p>
                <p className="font-semibold text-navy-900">{user?.fullName}</p>
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={() => void handleLogout()}>
              <LogOut size={16} />
              Logout
            </Button>
          </header>
          {open ? <div className="border-b border-line bg-white p-4 lg:hidden">{nav}</div> : null}
          {user && user.emailVerified === false ? (
            <div className="border-b border-line bg-white px-4 py-3 text-sm md:px-6">
              Verify your email to keep account recovery available.
              <Button
                className="ml-3"
                size="sm"
                variant="outline"
                onClick={() => {
                  void api.post("/auth/resend-verification").then((response) => {
                    setVerifyMessage(response.data.devVerificationToken ? `Development token: ${response.data.devVerificationToken}` : response.data.message);
                  }).catch((error) => setVerifyMessage(getApiErrorMessage(error)));
                }}
              >
                Resend verification
              </Button>
              {verifyMessage ? <p className="mt-2 text-muted">{verifyMessage}</p> : null}
            </div>
          ) : null}
          <main className="flex-1 px-4 py-8 md:px-8">
            <Suspense fallback={<LoadingState />}>
              <Outlet />
            </Suspense>
          </main>
        </div>
      </div>
    </div>
  );
}
