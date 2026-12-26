import { Menu, X } from "lucide-react";
import { useState } from "react";
import { Link, NavLink, Outlet } from "react-router";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/store/auth-store";
import { dashboardPathForRole } from "@/types/auth";
import { cn } from "@/utils/cn";

const navItems = [
  { to: "/how-it-works", label: "How It Works" },
  { to: "/find-a-teacher", label: "Find a Teacher" },
  { to: "/become-a-teacher", label: "Become a Teacher" },
  { to: "/subjects", label: "Subjects" },
  { to: "/classes", label: "Classes" },
  { to: "/pricing", label: "Pricing" },
  { to: "/about", label: "About" },
];

export function PublicLayout() {
  const [open, setOpen] = useState(false);
  const user = useAuthStore((state) => state.user);

  return (
    <div className="min-h-screen bg-paper">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="sticky top-0 z-40 border-b border-line/80 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 md:px-6">
          <Logo />
          <nav className="hidden items-center gap-5 lg:flex" aria-label="Primary">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn("text-sm font-medium text-navy-800 hover:text-blue-700", isActive && "text-blue-700")
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="hidden items-center gap-3 lg:flex">
            {user ? (
              <Button asChild>
                <Link to={dashboardPathForRole(user.role)}>Dashboard</Link>
              </Button>
            ) : (
              <>
                <Button asChild variant="ghost">
                  <Link to="/login">Login</Link>
                </Button>
                <Button asChild>
                  <Link to="/register">Register</Link>
                </Button>
              </>
            )}
          </div>
          <button
            className="rounded-xl border border-line p-2 lg:hidden"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((value) => !value)}
          >
            {open ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
        {open ? (
          <div className="border-t border-line bg-white px-4 py-4 lg:hidden">
            <div className="flex flex-col gap-3">
              {navItems.map((item) => (
                <NavLink key={item.to} to={item.to} onClick={() => setOpen(false)} className="text-sm font-medium">
                  {item.label}
                </NavLink>
              ))}
              <Link to="/contact" onClick={() => setOpen(false)}>
                Contact
              </Link>
              <Link to={user ? dashboardPathForRole(user.role) : "/login"} onClick={() => setOpen(false)}>
                {user ? "Dashboard" : "Login"}
              </Link>
            </div>
          </div>
        ) : null}
      </header>
      <main id="main">
        <Outlet />
      </main>
      <footer className="mt-20 border-t border-line bg-navy-950 text-white">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 md:grid-cols-4 md:px-6">
          <div className="md:col-span-2">
            <p className="font-display text-2xl">TuitionConnect</p>
            <p className="mt-3 max-w-md text-sm leading-6 text-white/70">
              The Right Teacher. The Right Learning Journey. A professional marketplace for personalised online tuition.
            </p>
          </div>
          <div>
            <p className="text-sm font-semibold">Explore</p>
            <div className="mt-3 flex flex-col gap-2 text-sm text-white/70">
              <Link to="/how-it-works">How It Works</Link>
              <Link to="/faq">FAQ</Link>
              <Link to="/contact">Contact</Link>
              <Link to="/teacher-guidelines">Teacher Guidelines</Link>
              <Link to="/child-safety">Child Safety</Link>
            </div>
          </div>
          <div>
            <p className="text-sm font-semibold">Policies</p>
            <div className="mt-3 flex flex-col gap-2 text-sm text-white/70">
              <Link to="/terms">Terms and Conditions</Link>
              <Link to="/privacy">Privacy Policy</Link>
              <Link to="/refund-policy">Refund and Cancellation</Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
