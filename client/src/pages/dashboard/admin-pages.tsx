import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { WeekCalendar } from "@/components/dashboard/week-calendar";
import { Badge, rupees, SelectField, Stat, Submit, TextField } from "@/components/dashboard/widgets";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/states/async-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { api, getApiErrorMessage } from "@/services/api";

export function AdminOverviewPage() {
  const query = useQuery({ queryKey: ["admin-analytics"], queryFn: async () => (await api.get("/admin/analytics")).data });
  if (query.isLoading) return <LoadingState />;
  if (query.isError) return <ErrorState message={getApiErrorMessage(query.error)} />;
  const totals = query.data.totals;
  return (
    <div>
      <PageHeader title="Admin overview" description="Counts and collections come from recorded database activity." />
      <div className="grid gap-4 md:grid-cols-4">
        <Stat label="Parents" value={totals.parents} />
        <Stat label="Students" value={totals.students} />
        <Stat label="Teachers" value={totals.teachers} />
        <Stat label="Verified teachers" value={totals.verifiedTeachers} />
        <Stat label="Active subscriptions" value={totals.activeSubscriptions} />
        <Stat label="Pending requests" value={totals.pendingRequests} />
        <Stat label="Collections" value={rupees(totals.monthlyCollectionsPaise)} />
        <Stat label="Commission" value={rupees(totals.commissionPaise)} />
        <Stat label="Teacher payable" value={rupees(totals.teacherPayablePaise)} />
        <Stat label="Pending payouts" value={totals.pendingPayouts} />
        <Stat label="Payment reviews" value={totals.paymentVerificationRequests} />
        <Stat label="Monthly recurring revenue" value={rupees(query.data.mrrPaise)} />
        <Stat label="Request conversion" value={`${query.data.conversion?.assigned ?? 0}/${query.data.conversion?.requests ?? 0}`} />
        <Stat label="Active / expired" value={`${query.data.renewal?.active ?? 0}/${query.data.renewal?.expired ?? 0}`} />
        <Stat label="Renewal rate" value={`${query.data.renewalRate?.renewed ?? 0}/${query.data.renewalRate?.total ?? 0}`} />
      </div>
      <Card className="mt-6 h-72">
        <p className="mb-3 text-sm font-semibold">Verified collections by month</p>
        <ResponsiveContainer width="100%" height="85%">
          <BarChart data={query.data.revenue.map((row: { month: string; collections: number }) => ({ month: row.month, amount: Number(row.collections) / 100 }))}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="month" />
            <YAxis />
            <Tooltip />
            <Bar dataKey="amount" fill="#1d4f91" />
          </BarChart>
        </ResponsiveContainer>
      </Card>
      <Card className="mt-6 h-72">
        <p className="mb-3 text-sm font-semibold">Subscription growth</p>
        <ResponsiveContainer width="100%" height="85%">
          <BarChart data={(query.data.subscriptionGrowth ?? []).map((row: { month: string; subscriptions: number }) => ({ month: row.month, subscriptions: Number(row.subscriptions) }))}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="month" />
            <YAxis />
            <Tooltip />
            <Bar dataKey="subscriptions" fill="#1d4f91" />
          </BarChart>
        </ResponsiveContainer>
      </Card>
      <Card className="mt-6 h-72">
        <p className="mb-3 text-sm font-semibold">Platform commission growth</p>
        <ResponsiveContainer width="100%" height="85%">
          <BarChart data={(query.data.commissionGrowth ?? []).map((row: { month: string; commission: number }) => ({ month: row.month, amount: Number(row.commission) / 100 }))}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="month" />
            <YAxis />
            <Tooltip />
            <Bar dataKey="amount" fill="#1d4f91" />
          </BarChart>
        </ResponsiveContainer>
      </Card>
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <Card>
          <p className="font-semibold">Popular subjects</p>
          {(query.data.popularSubjects ?? []).map((row: { name: string; requests: number }) => <p key={row.name} className="mt-2 text-sm">{row.name}: {row.requests}</p>)}
        </Card>
        <Card>
          <p className="font-semibold">Popular classes</p>
          {(query.data.popularClasses ?? []).map((row: { name: string; requests: number }) => <p key={row.name} className="mt-2 text-sm">{row.name}: {row.requests}</p>)}
        </Card>
        <Card>
          <p className="font-semibold">Teacher demand and parent retention</p>
          <p className="mt-2 text-sm">Retained parents {query.data.retention?.retained ?? 0} of {query.data.retention?.parents ?? 0}</p>
          {(query.data.teacherDemand ?? []).map((row: { name: string; assignments: number }) => <p key={row.name} className="mt-2 text-sm">{row.name}: {row.assignments} assignments</p>)}
        </Card>
        <Card>
          <p className="font-semibold">Registration growth</p>
          {(query.data.parentGrowth ?? []).map((row: { month: string; count: number }) => <p key={`parent-${row.month}`} className="mt-2 text-sm">Parents {row.month}: {row.count}</p>)}
          {(query.data.teacherGrowth ?? []).map((row: { month: string; count: number }) => <p key={`teacher-${row.month}`} className="mt-2 text-sm">Teachers {row.month}: {row.count}</p>)}
        </Card>
      </div>
    </div>
  );
}

function UserList({ role }: { role: "parent" | "teacher" }) {
  const [page, setPage] = useState(1);
  const query = useQuery({ queryKey: ["users", role, page], queryFn: async () => (await api.get(`/admin/users/${role}?page=${page}&pageSize=20`)).data as { users: Array<Record<string, string>>; total: number; pageSize: number } });
  const client = useQueryClient();
  const update = useMutation({ mutationFn: async (input: { id: string; status: string }) => api.post(`/admin/users/${input.id}/status`, { status: input.status }), onSuccess: () => void client.invalidateQueries({ queryKey: ["users", role] }) });
  const totalPages = Math.max(1, Math.ceil((query.data?.total ?? 0) / (query.data?.pageSize ?? 20)));
  return (
    <div>
      <PageHeader title={role === "parent" ? "Parents" : "Teachers"} description="Suspend or reactivate accounts. Suspended users cannot sign in." />
      {query.data?.users.map((user) => (
        <Card key={user.id} className="mb-3 flex items-center justify-between">
          <div><p className="font-semibold">{user.full_name}</p><p className="text-sm text-muted">{user.email} · {user.verification_status || user.status}</p></div>
          <Button variant="outline" onClick={() => update.mutate({ id: user.id!, status: user.status === "suspended" ? "active" : "suspended" })}>{user.status === "suspended" ? "Reactivate" : "Suspend"}</Button>
        </Card>
      ))}
      <div className="mt-4 flex gap-2">
        <Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
        <Button variant="outline" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next</Button>
      </div>
    </div>
  );
}

export function ParentsPage() { return <UserList role="parent" />; }
export function TeachersPage() { return <UserList role="teacher" />; }

export function VerificationAdminPage() {
  const query = useQuery({ queryKey: ["verification"], queryFn: async () => (await api.get("/admin/verification")).data.teachers as Array<Record<string, unknown>> });
  const client = useQueryClient();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const review = useMutation({ mutationFn: async (input: { id: string; approve: boolean }) => api.post(`/admin/verification/${input.id}`, { approve: input.approve, notes: notes[input.id] || (input.approve ? "Verified" : "Please update the submitted documents.") }), onSuccess: () => void client.invalidateQueries({ queryKey: ["verification"] }) });
  return (
    <div>
      <PageHeader title="Teacher Verification" description="Review qualifications and documents before verifying a teacher. Only verified teachers can be assigned." />
      {query.data?.map((teacher) => (
        <Card key={String(teacher.user_id)} className="mb-3">
          <div className="flex items-center justify-between gap-4">
            <div><p className="font-semibold">{String(teacher.full_name)}</p><p className="text-sm text-muted">{String(teacher.email)} · {String(teacher.verification_status)}</p></div>
            <div className="flex gap-2"><Button onClick={() => review.mutate({ id: String(teacher.user_id), approve: true })}>Verify</Button><Button variant="outline" onClick={() => review.mutate({ id: String(teacher.user_id), approve: false })}>Reject</Button></div>
          </div>
          <div className="mt-3"><TextField label="Review notes" value={notes[String(teacher.user_id)] ?? ""} onChange={(event) => setNotes({ ...notes, [String(teacher.user_id)]: event.target.value })} /></div>
          {((teacher.qualifications as Array<Record<string, string>> | undefined) ?? []).map((item) => (
            <div key={item.id} className="mt-3 text-sm">
              <p>{item.title} · {item.institution || "Institution not set"} · {item.status}</p>
              {item.file_id ? <Button className="mt-2" variant="outline" onClick={() => window.open(`/api/files/${item.file_id}`, "_blank")}>View document</Button> : null}
            </div>
          ))}
        </Card>
      ))}
    </div>
  );
}

export function StudentsAdminPage() {
  const query = useQuery({ queryKey: ["admin-students"], queryFn: async () => (await api.get("/admin/students")).data.students as Array<Record<string, string>> });
  return <div><PageHeader title="Students" description="Student profiles created by parents." />{query.data?.map((student) => <Card key={student.id} className="mb-3"><p className="font-semibold">{student.full_name}</p><p className="text-sm text-muted">Parent {student.parent_name} · {student.school_name || "School not set"}</p></Card>)}</div>;
}

export function RequestsAdminPage() {
  const query = useQuery({ queryKey: ["admin-requests"], queryFn: async () => (await api.get("/admin/tuition-requests")).data.requests as Array<Record<string, string>> });
  const client = useQueryClient();
  const review = useMutation({ mutationFn: async (id: string) => api.post(`/admin/tuition-requests/${id}/review`, { status: "under_review" }), onSuccess: () => void client.invalidateQueries({ queryKey: ["admin-requests"] }) });
  return <div><PageHeader title="Tuition Requests" description="Review incoming requests before assigning a teacher." />{query.data?.map((request) => <Card key={request.id} className="mb-3 flex items-center justify-between"><div><p className="font-semibold">{request.student_name} · {request.subject_name}</p><p className="text-sm text-muted">{request.parent_name} · {request.preferred_schedule}</p></div><div className="flex items-center gap-2"><Badge>{request.status}</Badge><Button variant="outline" onClick={() => review.mutate(request.id!)}>Mark under review</Button></div></Card>)}</div>;
}

export function MatchingPage() {
  const requests = useQuery({ queryKey: ["admin-requests"], queryFn: async () => (await api.get("/admin/tuition-requests")).data.requests as Array<Record<string, string>> });
  const teachers = useQuery({ queryKey: ["matching"], queryFn: async () => (await api.get("/admin/matching")).data.teachers as Array<{ id: string; full_name: string }> });
  const [form, setForm] = useState({ tuitionRequestId: "", teacherUserId: "", monthlyFeePaise: "150000" });
  const client = useQueryClient();
  const save = useMutation({ mutationFn: async () => api.post("/admin/assignments", { ...form, monthlyFeePaise: Number(form.monthlyFeePaise) }), onSuccess: () => void client.invalidateQueries({ queryKey: ["assignments"] }) });
  return (
    <div>
      <PageHeader title="Teacher Matching" description="Propose a verified teacher. The teacher can accept, and you still approve the assignment." />
      <Card>
        <form className="grid gap-3 md:grid-cols-2" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
          <SelectField label="Request" value={form.tuitionRequestId} options={(requests.data ?? []).map((item) => ({ value: item.id!, label: `${item.student_name} · ${item.subject_name}` }))} onChange={(event) => setForm({ ...form, tuitionRequestId: event.target.value })} />
          <SelectField label="Verified teacher" value={form.teacherUserId} options={(teachers.data ?? []).map((item) => ({ value: item.id, label: item.full_name }))} onChange={(event) => setForm({ ...form, teacherUserId: event.target.value })} />
          <TextField label="Monthly fee in paise" value={form.monthlyFeePaise} onChange={(event) => setForm({ ...form, monthlyFeePaise: event.target.value })} />
          {save.isError ? <p className="text-sm text-red-700">{getApiErrorMessage(save.error)}</p> : null}
          <Submit pending={save.isPending}>Create offer</Submit>
        </form>
      </Card>
    </div>
  );
}

export function AssignmentsPage() {
  const query = useQuery({ queryKey: ["assignments"], queryFn: async () => (await api.get("/admin/assignments")).data.assignments as Array<Record<string, string | number>> });
  const teachers = useQuery({ queryKey: ["matching"], queryFn: async () => (await api.get("/admin/matching")).data.teachers as Array<{ id: string; full_name: string }> });
  const client = useQueryClient();
  const [replace, setReplace] = useState({ id: "", teacherUserId: "", monthlyFeePaise: "150000" });
  const approve = useMutation({ mutationFn: async (id: string) => api.post(`/admin/assignments/${id}/approve`, { notes: "Approved" }), onSuccess: () => void client.invalidateQueries({ queryKey: ["assignments"] }) });
  const replaceTeacher = useMutation({
    mutationFn: async () => api.post(`/admin/assignments/${replace.id}/replace`, { teacherUserId: replace.teacherUserId, monthlyFeePaise: Number(replace.monthlyFeePaise) }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ["assignments"] }),
  });
  return (
    <div>
      <PageHeader title="Assignments" description="Approval creates a pending subscription and invoice. The subscription stays inactive until payment is verified." />
      {query.data?.map((item) => (
        <Card key={String(item.id)} className="mb-3 flex items-center justify-between">
          <div><p className="font-semibold">{String(item.student_name)} · {String(item.teacher_name)}</p><p className="text-sm">{rupees(Number(item.monthly_fee_paise))}</p></div>
          <div className="flex items-center gap-2">
            <Badge>{String(item.status)}</Badge>
            {["offered", "accepted"].includes(String(item.status)) ? <Button onClick={() => approve.mutate(String(item.id))}>Approve</Button> : null}
            {item.status !== "cancelled" ? <Button variant="outline" onClick={() => setReplace({ ...replace, id: String(item.id), monthlyFeePaise: String(item.monthly_fee_paise) })}>Replace teacher</Button> : null}
          </div>
        </Card>
      ))}
      {replace.id ? (
        <Card>
          <form className="grid gap-3 md:grid-cols-2" onSubmit={(event) => { event.preventDefault(); replaceTeacher.mutate(); }}>
            <SelectField label="Replacement teacher" value={replace.teacherUserId} options={(teachers.data ?? []).map((item) => ({ value: item.id, label: item.full_name }))} onChange={(event) => setReplace({ ...replace, teacherUserId: event.target.value })} />
            <TextField label="Monthly fee in paise" value={replace.monthlyFeePaise} onChange={(event) => setReplace({ ...replace, monthlyFeePaise: event.target.value })} />
            <Submit pending={replaceTeacher.isPending}>Create replacement offer</Submit>
          </form>
        </Card>
      ) : null}
    </div>
  );
}

export function PaymentsAdminPage() {
  const query = useQuery({ queryKey: ["admin-payments"], queryFn: async () => (await api.get("/admin/payments")).data.payments as Array<Record<string, string | number>> });
  const [reference, setReference] = useState<Record<string, string>>({});
  const client = useQueryClient();
  const verify = useMutation({ mutationFn: async (input: { id: string; approve: boolean }) => api.post(`/admin/payments/${input.id}/verify`, { approve: input.approve, bankReference: reference[input.id] || "", notes: input.approve ? "Matched bank record" : "Not found in bank record" }), onSuccess: () => void client.invalidateQueries({ queryKey: ["admin-payments"] }) });
  return (
    <div>
      <PageHeader title="Payments" description="A screenshot does not approve a payment. Enter the bank or UPI reference you reconciled." />
      {query.data?.length === 0 ? <EmptyState title="No payments yet" description="Invoices appear after an assignment is approved." /> : null}
      {query.data?.map((payment) => (
        <Card key={String(payment.id)} className="mb-3">
          <div className="flex justify-between"><p className="font-semibold">{String(payment.parent_name)} · {rupees(Number(payment.gross_amount_paise))}</p><Badge>{String(payment.status)}</Badge></div>
          <p className="text-sm text-muted">Reference {String(payment.payment_reference)}</p>
          {payment.screenshot_file_id ? <Button className="mt-2" variant="outline" onClick={() => window.open(`/api/files/${payment.screenshot_file_id}`, "_blank")}>View payment proof</Button> : null}
          {payment.status === "awaiting_verification" ? <form className="mt-3 grid gap-3 md:grid-cols-3" onSubmit={(event) => { event.preventDefault(); verify.mutate({ id: String(payment.id), approve: true }); }}><TextField label="Bank reference" value={reference[String(payment.id)] ?? ""} onChange={(event) => setReference({ ...reference, [String(payment.id)]: event.target.value })} /><Button type="submit">Verify</Button><Button type="button" variant="outline" onClick={() => verify.mutate({ id: String(payment.id), approve: false })}>Reject</Button></form> : null}
        </Card>
      ))}
    </div>
  );
}

export function CommissionsPage() {
  const query = useQuery({ queryKey: ["commissions"], queryFn: async () => (await api.get("/admin/commissions")).data.commissions as Array<Record<string, string | number>> });
  return <div><PageHeader title="Commissions" description="Commission snapshots are stored with each verified payment." />{query.data?.length === 0 ? <EmptyState title="No commissions yet" description="A commission record is created when a payment is verified." /> : null}{query.data?.map((item) => <Card key={String(item.id)} className="mb-3">{item.commission_mode} · {rupees(Number(item.commission_amount_paise))}</Card>)}</div>;
}

export function PayoutsAdminPage() {
  const query = useQuery({ queryKey: ["payouts"], queryFn: async () => (await api.get("/admin/payouts")).data.payouts as Array<Record<string, string | number>> });
  const [refs, setRefs] = useState<Record<string, string>>({});
  const client = useQueryClient();
  const pay = useMutation({ mutationFn: async (id: string) => api.post(`/admin/payouts/${id}/pay`, { transferReference: refs[id] }), onSuccess: () => void client.invalidateQueries({ queryKey: ["payouts"] }) });
  return <div><PageHeader title="Teacher Payouts" description="Mark a payout paid only after the transfer has actually been made." />{query.data?.map((item) => <Card key={String(item.id)} className="mb-3"><p className="font-semibold">{String(item.teacher_name)} · {rupees(Number(item.amount_paise))}</p><Badge>{String(item.status)}</Badge>{item.status !== "paid" ? <form className="mt-3 grid gap-3 md:grid-cols-2" onSubmit={(event) => { event.preventDefault(); pay.mutate(String(item.id)); }}><TextField label="Transfer reference" value={refs[String(item.id)] ?? ""} onChange={(event) => setRefs({ ...refs, [String(item.id)]: event.target.value })} /><Submit pending={pay.isPending}>Record payout</Submit></form> : <p className="text-sm">Transfer {String(item.transfer_reference)}</p>}</Card>)}</div>;
}

export function RefundsPage() {
  const payments = useQuery({ queryKey: ["admin-payments"], queryFn: async () => (await api.get("/admin/payments")).data.payments as Array<Record<string, string | number>> });
  const refunds = useQuery({ queryKey: ["refunds"], queryFn: async () => (await api.get("/admin/refunds")).data.refunds as Array<Record<string, string | number>> });
  const [form, setForm] = useState({ paymentId: "", amountPaise: "", reason: "" });
  const client = useQueryClient();
  const create = useMutation({ mutationFn: async () => api.post("/admin/refunds", { ...form, amountPaise: Number(form.amountPaise) }), onSuccess: () => void client.invalidateQueries({ queryKey: ["refunds"] }) });
  const process = useMutation({ mutationFn: async (id: string) => api.post(`/admin/refunds/${id}/process`), onSuccess: () => void client.invalidateQueries({ queryKey: ["refunds"] }) });
  return <div><PageHeader title="Refunds" description="Record a refund only after the amount has been reversed." /><Card className="mb-4"><form className="grid gap-3 md:grid-cols-3" onSubmit={(event) => { event.preventDefault(); create.mutate(); }}><SelectField label="Payment" value={form.paymentId} options={(payments.data ?? []).map((item) => ({ value: String(item.id), label: `${item.parent_name} · ${rupees(Number(item.gross_amount_paise))}` }))} onChange={(event) => setForm({ ...form, paymentId: event.target.value })} /><TextField label="Amount in paise" value={form.amountPaise} onChange={(event) => setForm({ ...form, amountPaise: event.target.value })} /><TextField label="Reason" value={form.reason} onChange={(event) => setForm({ ...form, reason: event.target.value })} /><Submit pending={create.isPending}>Create refund</Submit></form></Card>{refunds.data?.map((item) => <Card key={String(item.id)} className="mb-3 flex justify-between"><p>{rupees(Number(item.amount_paise))} · {String(item.status)}</p>{item.status !== "processed" ? <Button onClick={() => process.mutate(String(item.id))}>Mark processed</Button> : null}</Card>)}</div>;
}

export function ReportsPage() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const query = useQuery({
    queryKey: ["reports", from, to],
    queryFn: async () => (await api.get(`/admin/reports?from=${encodeURIComponent(from || "1970-01-01")}&to=${encodeURIComponent(to || "2999-12-31")}`)).data,
  });
  if (query.isLoading) return <LoadingState />;
  return (
    <div>
      <PageHeader title="Reports" description="Collections use verified payments only." actions={<div className="flex gap-2"><Button variant="outline" onClick={() => window.open(`/api/admin/reports.csv?from=${encodeURIComponent(from || "1970-01-01")}&to=${encodeURIComponent(to || "2999-12-31")}`, "_blank")}>Download CSV</Button><Button variant="outline" onClick={() => window.open(`/api/admin/reports.pdf?from=${encodeURIComponent(from || "1970-01-01")}&to=${encodeURIComponent(to || "2999-12-31")}`, "_blank")}>Download PDF</Button></div>} />
      <div className="mb-4 grid gap-3 md:grid-cols-2">
        <TextField label="From" type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
        <TextField label="To" type="date" value={to} onChange={(event) => setTo(event.target.value)} />
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <Stat label="Today" value={rupees(query.data.dailyPaise)} />
        <Stat label="This week" value={rupees(query.data.weeklyPaise)} />
        <Stat label="This month" value={rupees(query.data.monthlyPaise)} />
        <Stat label="This year" value={rupees(query.data.yearlyPaise)} />
        <Stat label="Verified collections" value={rupees(query.data.collectionsPaise)} />
        <Stat label="Commission" value={rupees(query.data.commissionPaise)} />
        <Stat label="Teacher earnings" value={rupees(query.data.teacherEarningsPaise)} />
        <Stat label="Payouts" value={rupees(query.data.payoutsPaise)} />
        <Stat label="Pending payouts" value={rupees(query.data.pendingPayoutsPaise)} />
        <Stat label="Refunds" value={rupees(query.data.refundsPaise)} />
        <Stat label="Outstanding" value={rupees(query.data.outstandingPaise)} />
      </div>
      <div className="mt-4 space-y-2">{query.data.bySubject.map((row: { name: string; collections: number }) => <Card key={row.name}>Subject {row.name}: {rupees(Number(row.collections))}</Card>)}</div>
      <div className="mt-4 space-y-2">{(query.data.byClass ?? []).map((row: { name: string; collections: number }) => <Card key={row.name}>Class {row.name}: {rupees(Number(row.collections))}</Card>)}</div>
      <div className="mt-4 space-y-2">{(query.data.byTeacher ?? []).map((row: { name: string; collections: number }) => <Card key={row.name}>Teacher {row.name}: {rupees(Number(row.collections))}</Card>)}</div>
    </div>
  );
}

export function SupportAdminPage() {
  const query = useQuery({ queryKey: ["support"], queryFn: async () => (await api.get("/support")).data.tickets as Array<Record<string, string>> });
  const [response, setResponse] = useState<Record<string, string>>({});
  const client = useQueryClient();
  const update = useMutation({ mutationFn: async (id: string) => api.post(`/admin/support/${id}`, { status: "resolved", adminResponse: response[id] }), onSuccess: () => void client.invalidateQueries({ queryKey: ["support"] }) });
  return <div><PageHeader title="Support" description="Reply to parent and teacher tickets." />{query.data?.map((ticket) => <Card key={ticket.id} className="mb-3"><p className="font-semibold">{ticket.full_name}: {ticket.subject}</p><p className="text-sm">{ticket.message}</p><form className="mt-3 grid gap-3" onSubmit={(event) => { event.preventDefault(); update.mutate(ticket.id!); }}><TextField label="Response" value={response[ticket.id!] ?? ""} onChange={(event) => setResponse({ ...response, [ticket.id!]: event.target.value })} /><Submit pending={update.isPending}>Resolve</Submit></form></Card>)}</div>;
}

export function SettingsPage() {
  const query = useQuery({ queryKey: ["settings"], queryFn: async () => (await api.get("/admin/settings/payment")).data.settings });
  const [form, setForm] = useState<Record<string, string> | null>(null);
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: async () => api.put("/admin/settings/payment", {
      commissionMode: form?.mode ?? query.data.mode,
      commissionFixedPaise: Number(form?.fixedPaise ?? query.data.fixedPaise),
      commissionPercentBps: Number(form?.percentBps ?? query.data.percentBps),
      taxPaise: 0,
      feePaise: 0,
      upiId: form?.upiId ?? query.data.upiId,
      upiPayeeName: form?.upiPayeeName ?? query.data.upiPayeeName,
      upiQrUrl: form?.upiQrUrl ?? query.data.upiQrUrl,
      graceDays: Number(form?.graceDays ?? query.data.graceDays ?? 5),
    }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ["settings"] }),
  });
  if (query.isLoading) return <LoadingState />;
  const values = {
    mode: query.data.mode,
    fixedPaise: String(query.data.fixedPaise),
    percentBps: String(query.data.percentBps),
    upiId: query.data.upiId ?? "",
    upiPayeeName: query.data.upiPayeeName ?? "",
    upiQrUrl: query.data.upiQrUrl ?? "",
    graceDays: String(query.data.graceDays ?? 5),
    ...form,
  };
  return (
    <div>
      <PageHeader title="Settings" description="Commission and UPI details are stored in platform settings. Payment QR codes are generated from the saved UPI ID when no image URL is set." />
      <Card>
        <form className="grid gap-4 md:grid-cols-2" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
          <SelectField label="Commission mode" value={values.mode} options={[{ value: "fixed", label: "Fixed" }, { value: "percentage", label: "Percentage" }]} onChange={(event) => setForm({ ...values, mode: event.target.value })} />
          <TextField label="Fixed commission (paise)" value={values.fixedPaise} onChange={(event) => setForm({ ...values, fixedPaise: event.target.value })} />
          <TextField label="Percentage basis points" value={values.percentBps} onChange={(event) => setForm({ ...values, percentBps: event.target.value })} />
          <TextField label="UPI ID" value={values.upiId} onChange={(event) => setForm({ ...values, upiId: event.target.value })} />
          <TextField label="Payee name" value={values.upiPayeeName} onChange={(event) => setForm({ ...values, upiPayeeName: event.target.value })} />
          <TextField label="Optional QR image URL" value={values.upiQrUrl} onChange={(event) => setForm({ ...values, upiQrUrl: event.target.value })} />
          <TextField label="Grace days" value={values.graceDays} onChange={(event) => setForm({ ...values, graceDays: event.target.value })} />
          <Submit pending={save.isPending}>Save settings</Submit>
          {save.isSuccess ? <p className="text-sm text-blue-700">Settings saved.</p> : null}
          {save.isError ? <p className="text-sm text-red-700">{getApiErrorMessage(save.error)}</p> : null}
        </form>
      </Card>
    </div>
  );
}

export function AuditPage() {
  const [page, setPage] = useState(1);
  const query = useQuery({ queryKey: ["audit", page], queryFn: async () => (await api.get(`/admin/audit-logs?page=${page}&pageSize=20`)).data as { logs: Array<Record<string, string>>; total: number; pageSize: number } });
  const totalPages = Math.max(1, Math.ceil((query.data?.total ?? 0) / (query.data?.pageSize ?? 20)));
  if (query.isLoading) return <LoadingState />;
  if (query.isError) return <ErrorState message={getApiErrorMessage(query.error)} />;
  return <div><PageHeader title="Audit Logs" description="Authentication, verification, payment and payout actions." />{query.data?.logs.length === 0 ? <EmptyState title="No audit events" description="Security and payment actions appear here as they happen." /> : null}{query.data?.logs.map((log) => <Card key={log.id} className="mb-2 text-sm"><strong>{log.action}</strong> · {log.entity_type} · {new Date(log.created_at ?? "").toLocaleString("en-IN")}</Card>)}<div className="mt-4 flex gap-2"><Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button><Button variant="outline" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next</Button></div></div>;
}

export function PlansPage() {
  const subjects = useQuery({ queryKey: ["subjects"], queryFn: async () => (await api.get("/catalog/subjects")).data.subjects as Array<{ id: string; name: string }> });
  const plans = useQuery({ queryKey: ["admin-plans"], queryFn: async () => (await api.get("/admin/plans")).data.plans as Array<Record<string, string | number>> });
  const [form, setForm] = useState({ name: "Standard monthly", subjectId: "", monthlyFeePaise: "150000", classesPerWeek: "3" });
  const client = useQueryClient();
  const save = useMutation({ mutationFn: async () => api.post("/admin/plans", { ...form, monthlyFeePaise: Number(form.monthlyFeePaise), classesPerWeek: Number(form.classesPerWeek) }), onSuccess: () => void client.invalidateQueries({ queryKey: ["admin-plans"] }) });
  return <div><PageHeader title="Pricing" description="Monthly plans used when parents request tuition." /><Card className="mb-4"><form className="grid gap-3 md:grid-cols-2" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}><TextField label="Name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /><SelectField label="Subject" value={form.subjectId} options={(subjects.data ?? []).map((item) => ({ value: item.id, label: item.name }))} onChange={(event) => setForm({ ...form, subjectId: event.target.value })} /><TextField label="Monthly fee (paise)" value={form.monthlyFeePaise} onChange={(event) => setForm({ ...form, monthlyFeePaise: event.target.value })} /><Submit pending={save.isPending}>Create plan</Submit></form></Card>{plans.data?.map((plan) => <Card key={String(plan.id)} className="mb-2">{String(plan.name)} · {rupees(Number(plan.monthly_fee_paise))}</Card>)}</div>;
}

export function CatalogAdminPage() {
  const subjects = useQuery({ queryKey: ["admin-subjects"], queryFn: async () => (await api.get("/admin/catalog/subjects")).data.subjects as Array<Record<string, string>> });
  const classes = useQuery({ queryKey: ["admin-classes"], queryFn: async () => (await api.get("/admin/catalog/classes")).data.classLevels as Array<Record<string, string>> });
  const [subject, setSubject] = useState({ slug: "", name: "", description: "" });
  const [level, setLevel] = useState({ slug: "", name: "", description: "" });
  const client = useQueryClient();
  const saveSubject = useMutation({ mutationFn: async () => api.post("/admin/catalog/subjects", subject), onSuccess: () => void client.invalidateQueries({ queryKey: ["admin-subjects"] }) });
  const saveClass = useMutation({ mutationFn: async () => api.post("/admin/catalog/classes", level), onSuccess: () => void client.invalidateQueries({ queryKey: ["admin-classes"] }) });
  return (
    <div>
      <PageHeader title="Subjects and classes" description="Catalogue items used by parents, teachers and tuition plans." />
      <Card className="mb-4"><form className="grid gap-3 md:grid-cols-3" onSubmit={(event) => { event.preventDefault(); saveSubject.mutate(); }}><TextField label="Subject slug" value={subject.slug} onChange={(event) => setSubject({ ...subject, slug: event.target.value })} /><TextField label="Subject name" value={subject.name} onChange={(event) => setSubject({ ...subject, name: event.target.value })} /><TextField label="Description" value={subject.description} onChange={(event) => setSubject({ ...subject, description: event.target.value })} /><Submit pending={saveSubject.isPending}>Add subject</Submit></form></Card>
      <div className="mb-6 grid gap-2 md:grid-cols-2">{subjects.data?.map((item) => <Card key={item.id}>{item.name}</Card>)}</div>
      <Card className="mb-4"><form className="grid gap-3 md:grid-cols-3" onSubmit={(event) => { event.preventDefault(); saveClass.mutate(); }}><TextField label="Class slug" value={level.slug} onChange={(event) => setLevel({ ...level, slug: event.target.value })} /><TextField label="Class name" value={level.name} onChange={(event) => setLevel({ ...level, name: event.target.value })} /><TextField label="Description" value={level.description} onChange={(event) => setLevel({ ...level, description: event.target.value })} /><Submit pending={saveClass.isPending}>Add class</Submit></form></Card>
      <div className="grid gap-2 md:grid-cols-3">{classes.data?.map((item) => <Card key={item.id}>{item.name}</Card>)}</div>
    </div>
  );
}

export function SubscriptionsAdminPage() {
  const query = useQuery({ queryKey: ["admin-subscriptions"], queryFn: async () => (await api.get("/admin/subscriptions")).data.subscriptions as Array<Record<string, string | number>> });
  return <div><PageHeader title="Subscriptions" description="Subscriptions stay inactive until a payment is verified against a bank reference." />{query.data?.map((item) => <Card key={String(item.id)} className="mb-3"><div className="flex justify-between"><p className="font-semibold">{String(item.student_name)} · {String(item.teacher_name)}</p><Badge>{String(item.status)}</Badge></div><p className="text-sm text-muted">{String(item.parent_name)} · {rupees(Number(item.monthly_fee_paise))}</p></Card>)}</div>;
}

export function ClassesAdminPage() {
  const query = useQuery({ queryKey: ["schedules"], queryFn: async () => (await api.get("/schedules")).data.schedules as Array<Record<string, string>> });
  const requests = useQuery({ queryKey: ["reschedules"], queryFn: async () => (await api.get("/admin/reschedule-requests")).data.requests as Array<Record<string, string>> });
  const assignments = useQuery({ queryKey: ["assignments"], queryFn: async () => (await api.get("/admin/assignments")).data.assignments as Array<Record<string, string>> });
  const client = useQueryClient();
  const [create, setCreate] = useState({ assignmentId: "", title: "Tuition class", startsAt: "", endsAt: "", durationMinutes: "60" });
  const [move, setMove] = useState({ id: "", startsAt: "", endsAt: "", durationMinutes: "60" });
  const cancel = useMutation({ mutationFn: async (id: string) => api.post(`/schedules/${id}/cancel`, { reason: "Cancelled by admin" }), onSuccess: () => void client.invalidateQueries({ queryKey: ["schedules"] }) });
  const review = useMutation({ mutationFn: async (input: { id: string; approve: boolean }) => api.post(`/admin/reschedule-requests/${input.id}/review`, { approve: input.approve }), onSuccess: () => { void client.invalidateQueries({ queryKey: ["reschedules"] }); void client.invalidateQueries({ queryKey: ["schedules"] }); } });
  const addClass = useMutation({ mutationFn: async () => api.post("/admin/schedules", { ...create, durationMinutes: Number(create.durationMinutes) }), onSuccess: () => void client.invalidateQueries({ queryKey: ["schedules"] }) });
  const moveClass = useMutation({ mutationFn: async () => api.put(`/admin/schedules/${move.id}`, { startsAt: move.startsAt, endsAt: move.endsAt, durationMinutes: Number(move.durationMinutes) }), onSuccess: () => { setMove({ id: "", startsAt: "", endsAt: "", durationMinutes: "60" }); void client.invalidateQueries({ queryKey: ["schedules"] }); } });
  return (
    <div>
      <PageHeader title="Video classes" description="Administrators can review the timetable, cancel a class, or approve a reschedule request." />
      <WeekCalendar schedules={query.data ?? []} />
      <Card className="mb-4">
        <form className="grid gap-3 md:grid-cols-2" onSubmit={(event) => { event.preventDefault(); addClass.mutate(); }}>
          <SelectField label="Approved assignment" value={create.assignmentId} options={(assignments.data ?? []).filter((item) => item.status === "admin_approved").map((item) => ({ value: item.id!, label: `${item.student_name} · ${item.teacher_name}` }))} onChange={(event) => setCreate({ ...create, assignmentId: event.target.value })} />
          <TextField label="Title" value={create.title} onChange={(event) => setCreate({ ...create, title: event.target.value })} />
          <TextField label="Starts" type="datetime-local" value={create.startsAt} onChange={(event) => setCreate({ ...create, startsAt: event.target.value })} />
          <TextField label="Ends" type="datetime-local" value={create.endsAt} onChange={(event) => setCreate({ ...create, endsAt: event.target.value })} />
          <TextField label="Duration minutes" value={create.durationMinutes} onChange={(event) => setCreate({ ...create, durationMinutes: event.target.value })} />
          {addClass.isError ? <p className="text-sm text-red-700">{getApiErrorMessage(addClass.error)}</p> : null}
          <Submit pending={addClass.isPending}>Schedule class</Submit>
        </form>
      </Card>
      {query.data?.map((item) => <Card key={item.id} className="mb-3 flex items-center justify-between"><div><p className="font-semibold">{item.title || "Class"} · {item.student_name}</p><p className="text-sm text-muted">{item.teacher_name} · {new Date(item.starts_at ?? "").toLocaleString("en-IN")} · {item.duration_minutes || 60} min · {item.status}</p></div>{item.status === "scheduled" ? <div className="flex gap-2"><Button variant="outline" onClick={() => setMove({ id: item.id!, startsAt: "", endsAt: "", durationMinutes: String(item.duration_minutes || 60) })}>Move class</Button><Button variant="outline" onClick={() => cancel.mutate(item.id!)}>Cancel</Button></div> : null}</Card>)}
      {move.id ? (
        <Card className="mb-4">
          <form className="grid gap-3 md:grid-cols-2" onSubmit={(event) => { event.preventDefault(); moveClass.mutate(); }}>
            <TextField label="New start" type="datetime-local" value={move.startsAt} onChange={(event) => setMove({ ...move, startsAt: event.target.value })} required />
            <TextField label="New end" type="datetime-local" value={move.endsAt} onChange={(event) => setMove({ ...move, endsAt: event.target.value })} required />
            <TextField label="Duration minutes" value={move.durationMinutes} onChange={(event) => setMove({ ...move, durationMinutes: event.target.value })} />
            {moveClass.isError ? <p className="text-sm text-red-700">{getApiErrorMessage(moveClass.error)}</p> : null}
            <Submit pending={moveClass.isPending}>Save new time</Submit>
          </form>
        </Card>
      ) : null}
      <h2 className="mt-8 font-display text-2xl">Reschedule requests</h2>
      {requests.data?.map((item) => <Card key={item.id} className="mt-3 flex items-center justify-between"><div><p className="font-semibold">{item.title || "Class"}</p><p className="text-sm text-muted">{item.requested_by_name} · {item.status}</p></div>{item.status === "pending" ? <div className="flex gap-2"><Button onClick={() => review.mutate({ id: item.id!, approve: true })}>Approve</Button><Button variant="outline" onClick={() => review.mutate({ id: item.id!, approve: false })}>Reject</Button></div> : null}</Card>)}
    </div>
  );
}

export function NotificationsAdminPage() {
  const query = useQuery({ queryKey: ["templates"], queryFn: async () => (await api.get("/admin/notification-templates")).data.templates as Array<Record<string, string | boolean>> });
  const client = useQueryClient();
  const save = useMutation({ mutationFn: async (item: Record<string, string | boolean>) => api.put(`/admin/notification-templates/${item.code}`, { title: item.title, body: item.body, isActive: item.is_active }), onSuccess: () => void client.invalidateQueries({ queryKey: ["templates"] }) });
  return <div><PageHeader title="Notification templates" description="In-app templates. Email is sent only when SMTP is configured." />{query.data?.map((item) => <TemplateCard key={String(item.code)} item={item} onSave={(next) => save.mutate(next)} pending={save.isPending} />)}</div>;
}

function TemplateCard({ item, onSave, pending }: { item: Record<string, string | boolean>; onSave: (item: Record<string, string | boolean>) => void; pending: boolean }) {
  const [form, setForm] = useState(item);
  return <Card className="mb-3"><p className="font-semibold">{String(item.code)}</p><form className="mt-3 grid gap-3" onSubmit={(event) => { event.preventDefault(); onSave(form); }}><TextField label="Title" value={String(form.title ?? "")} onChange={(event) => setForm({ ...form, title: event.target.value })} /><TextField label="Body" value={String(form.body ?? "")} onChange={(event) => setForm({ ...form, body: event.target.value })} /><Submit pending={pending}>Save template</Submit></form></Card>;
}

export function AnnouncementsPage() {
  const [form, setForm] = useState({ title: "", body: "", audience: "all" });
  const save = useMutation({ mutationFn: async () => api.post("/admin/announcements", form) });
  return <div><PageHeader title="Announcements" description="In-app announcements. Email is sent only when SMTP is configured." /><Card><form className="grid gap-3" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}><TextField label="Title" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /><TextField label="Message" value={form.body} onChange={(event) => setForm({ ...form, body: event.target.value })} /><SelectField label="Audience" value={form.audience} options={[{ value: "all", label: "Everyone" }, { value: "parent", label: "Parents" }, { value: "teacher", label: "Teachers" }]} onChange={(event) => setForm({ ...form, audience: event.target.value })} /><Submit pending={save.isPending}>Send announcement</Submit>{save.isSuccess ? <p className="text-sm text-blue-700">Announcement sent.</p> : null}</form></Card></div>;
}
