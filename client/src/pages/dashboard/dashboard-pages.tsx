import { useQuery } from "@tanstack/react-query";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/states/async-state";
import { Card } from "@/components/ui/card";
import { api, getApiErrorMessage } from "@/services/api";

export function FoundationPage({
  title,
  description,
  emptyTitle,
  emptyDescription,
}: {
  title: string;
  description: string;
  emptyTitle: string;
  emptyDescription: string;
}) {
  return (
    <div>
      <PageHeader eyebrow="Phase 1 foundation" title={title} description={description} />
      <EmptyState title={emptyTitle} description={emptyDescription} />
    </div>
  );
}

export function ParentOverviewPage() {
  const query = useQuery({
    queryKey: ["parent-overview"],
    queryFn: async () => (await api.get<{ childrenCount: number; tuitionRequestCount: number; notice: string }>("/parent/overview")).data,
  });

  return (
    <div>
      <PageHeader title="Parent overview" description="A calm starting point for children, tuition requests and upcoming learning activity." />
      {query.isLoading ? <LoadingState /> : null}
      {query.isError ? <ErrorState message={getApiErrorMessage(query.error)} /> : null}
      {query.data ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <p className="text-sm text-muted">Children</p>
            <p className="mt-2 font-display text-4xl text-navy-900">{query.data.childrenCount}</p>
          </Card>
          <Card>
            <p className="text-sm text-muted">Tuition requests</p>
            <p className="mt-2 font-display text-4xl text-navy-900">{query.data.tuitionRequestCount}</p>
          </Card>
          <Card className="md:col-span-2">
            <p className="text-sm leading-6 text-muted">{query.data.notice}</p>
          </Card>
        </div>
      ) : null}
    </div>
  );
}

export function TeacherOverviewPage() {
  const query = useQuery({
    queryKey: ["teacher-overview"],
    queryFn: async () =>
      (await api.get<{ profile: { verification_status: string } | null; notice: string }>("/teacher/overview")).data,
  });

  return (
    <div>
      <PageHeader title="Teacher overview" description="Track verification, assignment offers and teaching activity from this workspace." />
      {query.isLoading ? <LoadingState /> : null}
      {query.isError ? <ErrorState message={getApiErrorMessage(query.error)} /> : null}
      {query.data ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <p className="text-sm text-muted">Verification status</p>
            <p className="mt-2 font-display text-3xl capitalize text-navy-900">
              {query.data.profile?.verification_status ?? "unsubmitted"}
            </p>
          </Card>
          <Card>
            <p className="text-sm leading-6 text-muted">{query.data.notice}</p>
          </Card>
        </div>
      ) : null}
    </div>
  );
}

export function AdminOverviewPage() {
  const query = useQuery({
    queryKey: ["admin-overview"],
    queryFn: async () =>
      (
        await api.get<{ parentCount: number; teacherCount: number; tuitionRequestCount: number; notice: string }>(
          "/admin/overview",
        )
      ).data,
  });

  return (
    <div>
      <PageHeader title="Admin overview" description="Operational counts from the live database. These figures are not marketing statistics." />
      {query.isLoading ? <LoadingState /> : null}
      {query.isError ? <ErrorState message={getApiErrorMessage(query.error)} /> : null}
      {query.data ? (
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <p className="text-sm text-muted">Parents</p>
            <p className="mt-2 font-display text-4xl text-navy-900">{query.data.parentCount}</p>
          </Card>
          <Card>
            <p className="text-sm text-muted">Teachers</p>
            <p className="mt-2 font-display text-4xl text-navy-900">{query.data.teacherCount}</p>
          </Card>
          <Card>
            <p className="text-sm text-muted">Tuition requests</p>
            <p className="mt-2 font-display text-4xl text-navy-900">{query.data.tuitionRequestCount}</p>
          </Card>
          <Card className="md:col-span-3">
            <p className="text-sm leading-6 text-muted">{query.data.notice}</p>
          </Card>
        </div>
      ) : null}
    </div>
  );
}

export function AdminPaymentSettingsPage() {
  const query = useQuery({
    queryKey: ["admin-payment-settings"],
    queryFn: async () =>
      (
        await api.get<{
          settings: {
            mode: string;
            fixedPaise: number;
            percentBps: number;
            upiId: string | null;
            upiPayeeName: string | null;
            paymentsLive: boolean;
          };
        }>("/admin/settings/payment")
      ).data.settings,
  });

  return (
    <div>
      <PageHeader
        title="Payment settings"
        description="Commission, UPI ID and UPI QR are stored here for administrators. Live collection remains disabled in Phase 1."
      />
      {query.isLoading ? <LoadingState /> : null}
      {query.isError ? <ErrorState message={getApiErrorMessage(query.error)} /> : null}
      {query.data ? (
        <Card className="space-y-3 text-sm">
          <p>Commission mode: {query.data.mode}</p>
          <p>Fixed commission: ₹{(query.data.fixedPaise / 100).toFixed(2)}</p>
          <p>Percentage commission: {(query.data.percentBps / 100).toFixed(2)}%</p>
          <p>UPI ID: {query.data.upiId ?? "Not configured"}</p>
          <p>Payee name: {query.data.upiPayeeName ?? "Not configured"}</p>
          <p>Live collection: {query.data.paymentsLive ? "Enabled" : "Disabled"}</p>
          <p className="text-muted">Editing controls will be completed with the payment operations phase. Values are already persisted in platform settings.</p>
        </Card>
      ) : null}
    </div>
  );
}
