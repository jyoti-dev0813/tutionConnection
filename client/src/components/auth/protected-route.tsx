import { Navigate, Outlet, useLocation } from "react-router";
import { LoadingState } from "@/components/states/async-state";
import { useAuthStore } from "@/store/auth-store";
import { dashboardPathForRole, type RoleCode } from "@/types/auth";

export function ProtectedRoute({ role }: { role: RoleCode }) {
  const user = useAuthStore((state) => state.user);
  const status = useAuthStore((state) => state.status);
  const location = useLocation();

  if (status !== "ready") {
    return (
      <div className="p-8">
        <LoadingState label="Checking your session…" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (user.role !== role) {
    return <Navigate to={dashboardPathForRole(user.role)} replace />;
  }

  return <Outlet />;
}
