import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { WeekCalendar } from "@/components/dashboard/week-calendar";
import { AreaField, Badge, Field, rupees, SelectField, Stat, Submit, TextField, uploadFile } from "@/components/dashboard/widgets";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/states/async-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { api, getApiErrorMessage } from "@/services/api";

function useCatalog() {
  const subjects = useQuery({ queryKey: ["subjects"], queryFn: async () => (await api.get("/catalog/subjects")).data.subjects as Array<{ id: string; name: string }> });
  const classes = useQuery({ queryKey: ["class-levels"], queryFn: async () => (await api.get("/catalog/class-levels")).data.classLevels as Array<{ id: string; name: string }> });
  const plans = useQuery({ queryKey: ["plans"], queryFn: async () => (await api.get("/plans")).data.plans as Array<{ id: string; name: string; monthly_fee_paise: number }> });
  return { subjects, classes, plans };
}

export function ParentOverviewPage() {
  const children = useQuery({ queryKey: ["children"], queryFn: async () => (await api.get("/parent/children")).data.children });
  const requests = useQuery({ queryKey: ["requests"], queryFn: async () => (await api.get("/parent/tuition-requests")).data.requests });
  const subscriptions = useQuery({ queryKey: ["subscriptions"], queryFn: async () => (await api.get("/parent/subscriptions")).data.subscriptions });
  const classes = useQuery({ queryKey: ["schedules"], queryFn: async () => (await api.get("/schedules")).data.schedules });
  if (children.isLoading || requests.isLoading || subscriptions.isLoading || classes.isLoading) return <LoadingState />;
  if (children.isError) return <ErrorState message={getApiErrorMessage(children.error)} />;
  return (
    <div>
      <PageHeader title="Parent overview" description="Children, requests, subscriptions and upcoming classes from your account." />
      <div className="grid gap-4 md:grid-cols-4">
        <Stat label="Children" value={children.data.length} />
        <Stat label="Requests" value={requests.data.length} />
        <Stat label="Subscriptions" value={subscriptions.data.length} />
        <Stat label="Classes" value={classes.data.length} />
      </div>
    </div>
  );
}

export function ChildrenPage() {
  const client = useQueryClient();
  const query = useQuery({ queryKey: ["children"], queryFn: async () => (await api.get("/parent/children")).data.children as Array<Record<string, string>> });
  const availability = useQuery({ queryKey: ["student-availability"], queryFn: async () => (await api.get("/parent/availability")).data.slots as Array<Record<string, string | number>> });
  const catalog = useCatalog();
  const [form, setForm] = useState({ fullName: "", schoolName: "", classLevelId: "", preferredSubjects: "", notes: "", dateOfBirth: "", availabilityNotes: "" });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [slot, setSlot] = useState({ studentId: "", weekday: "1", startTime: "16:00", endTime: "17:00" });
  const save = useMutation({
    mutationFn: async () => editingId ? api.put(`/parent/children/${editingId}`, form) : api.post("/parent/children", form),
    onSuccess: () => {
      setForm({ fullName: "", schoolName: "", classLevelId: "", preferredSubjects: "", notes: "", dateOfBirth: "", availabilityNotes: "" });
      setEditingId(null);
      void client.invalidateQueries({ queryKey: ["children"] });
    },
  });
  const saveSlot = useMutation({
    mutationFn: async () => api.post("/parent/availability", { ...slot, weekday: Number(slot.weekday) }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ["student-availability"] }),
  });
  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  return (
    <div>
      <PageHeader title="My Children" description="Add or update a student profile, including class, subjects and weekly availability." />
      <Card className="mb-6">
        <form className="grid gap-4 md:grid-cols-2" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
          <TextField label="Full name" value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} required />
          <TextField label="School" value={form.schoolName} onChange={(event) => setForm({ ...form, schoolName: event.target.value })} />
          <SelectField label="Class" value={form.classLevelId} options={(catalog.classes.data ?? []).map((item) => ({ value: item.id, label: item.name }))} onChange={(event) => setForm({ ...form, classLevelId: event.target.value })} />
          <TextField label="Preferred subjects" value={form.preferredSubjects} onChange={(event) => setForm({ ...form, preferredSubjects: event.target.value })} />
          <TextField label="Date of birth" type="date" value={form.dateOfBirth} onChange={(event) => setForm({ ...form, dateOfBirth: event.target.value })} />
          <TextField label="Availability notes" value={form.availabilityNotes} onChange={(event) => setForm({ ...form, availabilityNotes: event.target.value })} />
          <div className="md:col-span-2"><AreaField label="Notes" value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} /></div>
          {save.isError ? <p className="text-sm text-red-700">{getApiErrorMessage(save.error)}</p> : null}
          <Submit pending={save.isPending}>{editingId ? "Save student" : "Add student"}</Submit>
        </form>
      </Card>
      {query.isLoading ? <LoadingState /> : null}
      {query.data?.length === 0 ? <EmptyState title="No students yet" description="Add a child to start a tuition request." /> : null}
      <div className="grid gap-4 md:grid-cols-2">
        {query.data?.map((child) => (
          <Card key={child.id}>
            <h2 className="font-display text-2xl">{child.full_name}</h2>
            <p className="mt-2 text-sm text-muted">{child.class_name || child.grade_level || "Class not set"} · {child.school_name || "School not set"}</p>
            <p className="mt-2 text-sm">{child.preferred_subjects}</p>
            <p className="mt-2 text-sm text-muted">{child.availability_notes}</p>
            <Button className="mt-3" variant="outline" onClick={() => {
              setEditingId(child.id ?? null);
              setForm({
                fullName: child.full_name ?? "",
                schoolName: child.school_name ?? "",
                classLevelId: child.class_level_id ?? "",
                preferredSubjects: child.preferred_subjects ?? "",
                notes: child.notes ?? "",
                dateOfBirth: child.date_of_birth ? String(child.date_of_birth).slice(0, 10) : "",
                availabilityNotes: child.availability_notes ?? "",
              });
            }}>Edit student</Button>
          </Card>
        ))}
      </div>
      <Card className="mt-6">
        <h2 className="font-display text-2xl">Student availability</h2>
        <form className="mt-4 grid gap-3 md:grid-cols-4" onSubmit={(event) => { event.preventDefault(); saveSlot.mutate(); }}>
          <SelectField label="Student" value={slot.studentId} options={(query.data ?? []).map((child) => ({ value: child.id!, label: child.full_name! }))} onChange={(event) => setSlot({ ...slot, studentId: event.target.value })} />
          <SelectField label="Day" value={slot.weekday} options={days.map((label, value) => ({ value: String(value), label }))} onChange={(event) => setSlot({ ...slot, weekday: event.target.value })} />
          <TextField label="Start" type="time" value={slot.startTime} onChange={(event) => setSlot({ ...slot, startTime: event.target.value })} />
          <TextField label="End" type="time" value={slot.endTime} onChange={(event) => setSlot({ ...slot, endTime: event.target.value })} />
          <Submit pending={saveSlot.isPending}>Add availability</Submit>
        </form>
        {availability.data?.map((item) => <p key={String(item.id)} className="mt-2 text-sm">{days[Number(item.weekday)]} {String(item.start_time)} – {String(item.end_time)}</p>)}
      </Card>
    </div>
  );
}

export function RequestsPage() {
  const client = useQueryClient();
  const query = useQuery({ queryKey: ["requests"], queryFn: async () => (await api.get("/parent/tuition-requests")).data.requests as Array<Record<string, string>> });
  const children = useQuery({ queryKey: ["children"], queryFn: async () => (await api.get("/parent/children")).data.children as Array<{ id: string; full_name: string }> });
  const catalog = useCatalog();
  const teachers = useQuery({ queryKey: ["verified-teachers"], queryFn: async () => (await api.get("/parent/verified-teachers")).data.teachers as Array<{ id: string; full_name: string }> });
  const [form, setForm] = useState({ studentId: "", subjectId: "", classLevelId: "", preferredSchedule: "", preferredTiming: "", monthlyBudgetPaise: "150000", notes: "", planId: "", preferredTeacherId: "" });
  const save = useMutation({
    mutationFn: async () => api.post("/parent/tuition-requests", { ...form, monthlyBudgetPaise: Number(form.monthlyBudgetPaise) }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ["requests"] }),
  });
  return (
    <div>
      <PageHeader title="Tuition Requests" description="Tell the platform what your child needs. An administrator reviews and assigns a verified teacher." />
      <Card className="mb-6">
        <form className="grid gap-4 md:grid-cols-2" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
          <SelectField label="Student" value={form.studentId} options={(children.data ?? []).map((item) => ({ value: item.id, label: item.full_name }))} onChange={(event) => setForm({ ...form, studentId: event.target.value })} required />
          <SelectField label="Subject" value={form.subjectId} options={(catalog.subjects.data ?? []).map((item) => ({ value: item.id, label: item.name }))} onChange={(event) => setForm({ ...form, subjectId: event.target.value })} required />
          <SelectField label="Class" value={form.classLevelId} options={(catalog.classes.data ?? []).map((item) => ({ value: item.id, label: item.name }))} onChange={(event) => setForm({ ...form, classLevelId: event.target.value })} />
          <SelectField label="Plan" value={form.planId} options={(catalog.plans.data ?? []).map((item) => ({ value: item.id, label: `${item.name} · ${rupees(item.monthly_fee_paise)}` }))} onChange={(event) => setForm({ ...form, planId: event.target.value })} />
          <SelectField label="Preferred teacher" value={form.preferredTeacherId} options={(teachers.data ?? []).map((item) => ({ value: item.id, label: item.full_name }))} onChange={(event) => setForm({ ...form, preferredTeacherId: event.target.value })} />
          <TextField label="Preferred days" value={form.preferredSchedule} onChange={(event) => setForm({ ...form, preferredSchedule: event.target.value })} />
          <TextField label="Preferred timing" value={form.preferredTiming} onChange={(event) => setForm({ ...form, preferredTiming: event.target.value })} />
          <TextField label="Monthly budget in paise" value={form.monthlyBudgetPaise} onChange={(event) => setForm({ ...form, monthlyBudgetPaise: event.target.value })} />
          <div className="md:col-span-2"><AreaField label="Notes" value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} /></div>
          {save.isError ? <p className="text-sm text-red-700">{getApiErrorMessage(save.error)}</p> : null}
          <Submit pending={save.isPending}>Submit request</Submit>
        </form>
      </Card>
      <div className="space-y-3">
        {query.data?.map((request) => (
          <Card key={request.id} className="flex items-center justify-between gap-4">
            <div>
              <p className="font-semibold">{request.student_name} · {request.subject_name}</p>
              <p className="text-sm text-muted">{request.preferred_schedule} {request.preferred_timing}</p>
            </div>
            <Badge>{request.status}</Badge>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function MyTeacherPage() {
  const query = useQuery({ queryKey: ["teachers"], queryFn: async () => (await api.get("/parent/teachers")).data.teachers as Array<Record<string, string | number>> });
  const [rating, setRating] = useState("5");
  const [comment, setComment] = useState("");
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: async (assignmentId: string) => api.post("/parent/feedback", { assignmentId, rating: Number(rating), comment }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ["teachers"] }),
  });
  return (
    <div>
      <PageHeader title="My Teacher" description="Assigned teachers and their verification status." />
      {query.data?.length === 0 ? <EmptyState title="No teacher assigned yet" description="An administrator assigns a verified teacher after reviewing your request." /> : null}
      <div className="space-y-4">
        {query.data?.map((teacher) => (
          <Card key={String(teacher.assignment_id)}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl">{String(teacher.full_name)}</h2>
                <p className="text-sm text-muted">{String(teacher.subject_name)} · {String(teacher.student_name)} · {rupees(Number(teacher.monthly_fee_paise))}/month</p>
                <p className="mt-2 text-sm text-muted">{String(teacher.headline || "Verified teacher")} · {String(teacher.experience_years || 0)} years · {String(teacher.verification_status)}</p>
                <p className="mt-3 text-sm">{String(teacher.qualification_summary || "Qualifications will appear after the teacher completes the profile.")}</p>
                <p className="mt-2 text-sm">{String(teacher.bio || "Profile details will appear after the teacher completes them.")}</p>
              </div>
              <Badge>{String(teacher.status)}</Badge>
            </div>
            {teacher.status === "admin_approved" ? (
              <form className="mt-4 grid gap-3 md:grid-cols-3" onSubmit={(event) => { event.preventDefault(); save.mutate(String(teacher.assignment_id)); }}>
                <TextField label="Rating 1-5" value={rating} onChange={(event) => setRating(event.target.value)} />
                <TextField label="Feedback" value={comment} onChange={(event) => setComment(event.target.value)} />
                <div className="self-end"><Submit pending={save.isPending}>Save feedback</Submit></div>
              </form>
            ) : null}
          </Card>
        ))}
      </div>
    </div>
  );
}

export function SubscriptionsPage() {
  const query = useQuery({ queryKey: ["subscriptions"], queryFn: async () => (await api.get("/parent/subscriptions")).data.subscriptions as Array<Record<string, string | number>> });
  const client = useQueryClient();
  const renew = useMutation({
    mutationFn: async (id: string) => api.post(`/parent/subscriptions/${id}/renew`),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["subscriptions"] });
      void client.invalidateQueries({ queryKey: ["payments"] });
    },
  });
  return (
    <div>
      <PageHeader title="Subscriptions" description="A subscription becomes active only after an administrator verifies the monthly payment." />
      {query.data?.length === 0 ? <EmptyState title="No subscriptions" description="A pending subscription is created after an administrator approves a teacher assignment." /> : null}
      {query.data?.map((item) => (
        <Card key={String(item.id)} className="mb-3">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="font-semibold">{String(item.student_name)} · {String(item.teacher_name)}</p>
              <p className="text-sm text-muted">{rupees(Number(item.monthly_fee_paise))}/month · {String(item.starts_on || "Not started")} to {String(item.ends_on || "Pending")}</p>
            </div>
            <Badge>{String(item.status)}</Badge>
          </div>
          {["active", "grace", "expired"].includes(String(item.status)) ? (
            <Button className="mt-3" variant="outline" onClick={() => renew.mutate(String(item.id))}>Create renewal invoice</Button>
          ) : null}
          {renew.isError ? <p className="mt-2 text-sm text-red-700">{getApiErrorMessage(renew.error)}</p> : null}
        </Card>
      ))}
    </div>
  );
}

export function PaymentsPage() {
  const query = useQuery({ queryKey: ["payments"], queryFn: async () => (await api.get("/parent/payments")).data.payments as Array<Record<string, string | number>> });
  const [selected, setSelected] = useState<string | null>(null);
  const instructions = useQuery({
    queryKey: ["instructions", selected],
    enabled: Boolean(selected),
    queryFn: async () => (await api.get(`/parent/payments/${selected}/instructions`)).data,
  });
  const client = useQueryClient();
  const proof = useMutation({
    mutationFn: async (file: File) => {
      const fileId = await uploadFile(file, "payment_proof");
      await api.post(`/parent/payments/${selected}/proof`, { fileId });
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: ["payments"] }),
  });
  return (
    <div>
      <PageHeader title="Payments" description="Pay the full monthly fee by UPI. A screenshot is proof for review, not confirmation of success." />
      <div className="space-y-4">
        {query.data?.map((payment) => (
          <Card key={String(payment.id)}>
            <div className="flex items-center justify-between">
              <div>
                <p className="font-semibold">{rupees(Number(payment.gross_amount_paise))}</p>
                <p className="text-sm text-muted">Reference {String(payment.payment_reference)}</p>
              </div>
              <Badge>{String(payment.status)}</Badge>
            </div>
            {payment.status !== "verified" ? (
              <Button className="mt-4" variant="outline" onClick={() => setSelected(String(payment.id))}>Show payment instructions</Button>
            ) : null}
          </Card>
        ))}
      </div>
      {instructions.data ? (
        <Card className="mt-6">
          <p className="font-semibold">Pay {rupees(instructions.data.amountPaise)} to {instructions.data.upiId}</p>
          <p className="mt-2 text-sm text-muted">{instructions.data.note}</p>
          <img className="mt-4 h-56 w-56" alt="UPI QR code" src={instructions.data.qrDataUrl} />
          <Field label="Upload payment screenshot">
            <input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" onChange={(event) => { const file = event.target.files?.[0]; if (file) proof.mutate(file); }} />
          </Field>
          {proof.isError ? <p className="mt-2 text-sm text-red-700">{getApiErrorMessage(proof.error)}</p> : null}
        </Card>
      ) : null}
    </div>
  );
}

export function InvoicesPage() {
  const query = useQuery({ queryKey: ["invoices"], queryFn: async () => (await api.get("/parent/invoices")).data.invoices as Array<Record<string, string | number>> });
  return (
    <div>
      <PageHeader title="Invoices" description="Each invoice keeps the parent amount, commission and teacher payable separate." />
      {query.data?.map((invoice) => (
        <Card key={String(invoice.id)} className="mb-3">
          <div className="flex justify-between"><p className="font-semibold">{String(invoice.invoice_number)}</p><Badge>{String(invoice.status)}</Badge></div>
          <p className="mt-2 text-sm">Gross {rupees(Number(invoice.gross_amount_paise))} · Commission {rupees(Number(invoice.commission_paise))} · Teacher payable {rupees(Number(invoice.teacher_payable_paise))}</p>
          <Button className="mt-3" variant="outline" onClick={() => window.open(`/api/parent/invoices/${invoice.id}/pdf`, "_blank")}>Download PDF</Button>
        </Card>
      ))}
    </div>
  );
}

export function SchedulePage() {
  const query = useQuery({ queryKey: ["schedules"], queryFn: async () => (await api.get("/schedules")).data.schedules as Array<Record<string, string>> });
  const attendance = useQuery({ queryKey: ["attendance"], queryFn: async () => (await api.get("/attendance")).data.attendance as Array<Record<string, string>> });
  const navigate = useNavigate();
  const [reschedule, setReschedule] = useState({ id: "", startsAt: "", endsAt: "", reason: "" });
  const client = useQueryClient();
  const requestMove = useMutation({
    mutationFn: async () => api.post(`/schedules/${reschedule.id}/reschedule`, reschedule),
    onSuccess: () => {
      setReschedule({ id: "", startsAt: "", endsAt: "", reason: "" });
      void client.invalidateQueries({ queryKey: ["schedules"] });
    },
  });
  return (
    <div>
      <PageHeader title="Class Schedule" description="Join only classes assigned to your child. Reschedule requests go to an administrator." />
      <WeekCalendar schedules={query.data ?? []} />
      {query.data?.length === 0 ? <EmptyState title="No classes scheduled" description="Classes appear after a subscription is active and the teacher schedules them." /> : null}
      {query.data?.map((item) => (
        <Card key={item.id} className="mb-3">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="font-semibold">{item.title || "Class"} · {item.student_name}</p>
              <p className="text-sm text-muted">{new Date(item.starts_at ?? "").toLocaleString("en-IN")} · {item.duration_minutes || 60} min · {item.status}</p>
            </div>
            <div className="flex gap-2">
              {item.status === "scheduled" ? <Button onClick={() => navigate(`/parent/classroom/${item.id}`)}>Join class</Button> : null}
              {item.status === "scheduled" ? <Button variant="outline" onClick={() => setReschedule({ ...reschedule, id: item.id! })}>Request reschedule</Button> : null}
            </div>
          </div>
        </Card>
      ))}
      {reschedule.id ? (
        <Card className="mt-4">
          <form className="grid gap-3 md:grid-cols-2" onSubmit={(event) => { event.preventDefault(); requestMove.mutate(); }}>
            <TextField label="Proposed start" type="datetime-local" value={reschedule.startsAt} onChange={(event) => setReschedule({ ...reschedule, startsAt: event.target.value })} required />
            <TextField label="Proposed end" type="datetime-local" value={reschedule.endsAt} onChange={(event) => setReschedule({ ...reschedule, endsAt: event.target.value })} required />
            <div className="md:col-span-2"><AreaField label="Reason" value={reschedule.reason} onChange={(event) => setReschedule({ ...reschedule, reason: event.target.value })} /></div>
            <Submit pending={requestMove.isPending}>Send reschedule request</Submit>
          </form>
        </Card>
      ) : null}
      <h2 className="mt-8 font-display text-2xl">Attendance history</h2>
      {attendance.data?.map((item) => (
        <Card key={item.id} className="mt-3"><p className="font-semibold">{item.student_name}</p><p className="text-sm text-muted">{new Date(item.starts_at ?? "").toLocaleString("en-IN")} · {item.status}</p></Card>
      ))}
    </div>
  );
}

export function HomeworkPage() {
  const query = useQuery({ queryKey: ["homework"], queryFn: async () => (await api.get("/homework")).data.homework as Array<Record<string, string>> });
  const client = useQueryClient();
  const submit = useMutation({
    mutationFn: async (input: { id: string; answerText: string; file?: File }) => {
      const fileId = input.file ? await uploadFile(input.file, "homework_answer") : undefined;
      await api.post(`/parent/homework/${input.id}/submit`, { answerText: input.answerText, fileId });
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: ["homework"] }),
  });
  return (
    <div>
      <PageHeader title="Homework" description="Submit answers and read teacher feedback." />
      {query.data?.map((item) => (
        <HomeworkCard key={item.id} item={item} onSubmit={(answerText, file) => submit.mutate({ id: item.id!, answerText, file })} pending={submit.isPending} />
      ))}
    </div>
  );
}

function HomeworkCard({ item, onSubmit, pending }: { item: Record<string, string>; onSubmit: (answer: string, file?: File) => void; pending: boolean }) {
  const [answer, setAnswer] = useState("");
  const [file, setFile] = useState<File | undefined>();
  return (
    <Card className="mb-3">
      <div className="flex justify-between"><p className="font-semibold">{item.title}</p><Badge>{item.submission_status || item.status}</Badge></div>
      <p className="mt-2 text-sm text-muted">{item.instructions}</p>
      {item.due_at ? <p className="mt-2 text-sm text-muted">Due {new Date(item.due_at).toLocaleString("en-IN")}</p> : null}
      {item.attachment_file_id ? <Button className="mt-2" variant="outline" onClick={() => window.open(`/api/files/${item.attachment_file_id}`, "_blank")}>Download attachment</Button> : null}
      {item.feedback ? <p className="mt-2 text-sm">Feedback: {item.feedback} · Marks: {item.marks}</p> : null}
      <form className="mt-3 grid gap-3" onSubmit={(event) => { event.preventDefault(); onSubmit(answer, file); }}>
        <AreaField label="Answer" value={answer} onChange={(event) => setAnswer(event.target.value)} />
        <input type="file" onChange={(event) => setFile(event.target.files?.[0])} />
        <Submit pending={pending}>Submit homework</Submit>
      </form>
    </Card>
  );
}

export function MaterialsPage() {
  const catalog = useCatalog();
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [classLevelId, setClassLevelId] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(q), 300);
    return () => window.clearTimeout(timer);
  }, [q]);
  const query = useQuery({
    queryKey: ["materials", debounced, subjectId, classLevelId],
    queryFn: async () => (await api.get(`/materials?q=${encodeURIComponent(debounced)}&subjectId=${encodeURIComponent(subjectId)}&classLevelId=${encodeURIComponent(classLevelId)}`)).data.materials as Array<Record<string, string>>,
  });
  return (
    <div>
      <PageHeader title="Study materials" description="Files shared by the assigned teacher." />
      <div className="grid gap-3 md:grid-cols-3">
        <TextField label="Search" value={q} onChange={(event) => setQ(event.target.value)} />
        <SelectField label="Subject" value={subjectId} options={(catalog.subjects.data ?? []).map((item) => ({ value: item.id, label: item.name }))} onChange={(event) => setSubjectId(event.target.value)} />
        <SelectField label="Class" value={classLevelId} options={(catalog.classes.data ?? []).map((item) => ({ value: item.id, label: item.name }))} onChange={(event) => setClassLevelId(event.target.value)} />
      </div>
      <div className="mt-4 space-y-3">
        {query.data?.map((item) => (
          <Card key={item.id} className="flex items-center justify-between">
            <div><p className="font-semibold">{item.title}</p><p className="text-sm text-muted">{item.description}</p></div>
            <Button variant="outline" onClick={() => window.open(`/api/files/${item.file_id}`, "_blank")}>Download</Button>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function ProgressPage() {
  const query = useQuery({ queryKey: ["progress"], queryFn: async () => (await api.get("/progress")).data as { progress: Array<Record<string, string | number>>; monthly: Array<Record<string, string | number>> } });
  return (
    <div>
      <PageHeader title="Progress" description="Attendance, marks and completed classes from recorded activity." />
      {query.data?.progress.map((item) => (
        <Card key={String(item.student_id)} className="mb-3">
          <div className="flex items-center justify-between">
            <p className="font-semibold">{String(item.full_name)}</p>
            <Button variant="outline" onClick={() => window.open(`/api/parent/progress/${item.student_id}/report`, "_blank")}>Download PDF</Button>
          </div>
          <p className="mt-2 text-sm">Attendance {Number(item.attendance_percent).toFixed(1)}% · Average marks {Number(item.average_marks).toFixed(1)} · Classes completed {String(item.classes_completed)}</p>
          <div className="mt-3 h-2 rounded-full bg-paper"><div className="h-2 rounded-full bg-blue-700" style={{ width: `${Math.min(100, Number(item.attendance_percent))}%` }} /></div>
        </Card>
      ))}
      <h2 className="mt-8 font-display text-2xl">Monthly records</h2>
      {query.data?.monthly?.length === 0 ? <p className="mt-3 text-sm text-muted">Monthly records appear after homework is reviewed.</p> : null}
      {query.data?.monthly?.map((item) => (
        <Card key={`${item.student_id}-${item.period_month}-${item.subject_name}`} className="mt-3">
          <p className="font-semibold">{String(item.full_name)} · {String(item.subject_name || "Subject")}</p>
          <p className="mt-2 text-sm text-muted">{String(item.period_month).slice(0, 7)} · Attendance {Number(item.attendance_percent).toFixed(1)}% · Marks {Number(item.average_marks).toFixed(1)}</p>
          {item.teacher_feedback ? <p className="mt-2 text-sm">{String(item.teacher_feedback)}</p> : null}
          {item.improvement_notes ? <p className="mt-2 text-sm">{String(item.improvement_notes)}</p> : null}
        </Card>
      ))}
    </div>
  );
}

export function NotificationsPage() {
  const query = useQuery({ queryKey: ["notifications"], queryFn: async () => (await api.get("/notifications")).data.notifications as Array<Record<string, string>> });
  const client = useQueryClient();
  const read = useMutation({ mutationFn: async (id: string) => api.post(`/notifications/${id}/read`), onSuccess: () => void client.invalidateQueries({ queryKey: ["notifications"] }) });
  return (
    <div>
      <PageHeader title="Notifications" description="In-app notices for payments, classes and assignments." />
      {query.data?.length === 0 ? <EmptyState title="No notifications" description="New activity will appear here." /> : null}
      {query.data?.map((item) => (
        <Card key={item.id} className="mb-3">
          <p className="font-semibold">{item.title}</p>
          <p className="text-sm text-muted">{item.body}</p>
          {!item.read_at ? <Button className="mt-3" variant="outline" onClick={() => read.mutate(item.id!)}>Mark read</Button> : null}
        </Card>
      ))}
    </div>
  );
}

export function SupportPage() {
  const query = useQuery({ queryKey: ["support"], queryFn: async () => (await api.get("/support")).data.tickets as Array<Record<string, string>> });
  const client = useQueryClient();
  const [form, setForm] = useState({ subject: "", message: "" });
  const save = useMutation({ mutationFn: async () => api.post("/support", form), onSuccess: () => void client.invalidateQueries({ queryKey: ["support"] }) });
  return (
    <div>
      <PageHeader title="Support" description="Send a ticket to the platform team." />
      <Card className="mb-4">
        <form className="grid gap-3" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
          <TextField label="Subject" value={form.subject} onChange={(event) => setForm({ ...form, subject: event.target.value })} required />
          <AreaField label="Message" value={form.message} onChange={(event) => setForm({ ...form, message: event.target.value })} required />
          <Submit pending={save.isPending}>Send ticket</Submit>
        </form>
      </Card>
      {query.data?.map((ticket) => <Card key={ticket.id} className="mb-3"><p className="font-semibold">{ticket.subject}</p><Badge>{ticket.status}</Badge><p className="mt-2 text-sm">{ticket.message}</p>{ticket.admin_response ? <p className="mt-2 text-sm">Response: {ticket.admin_response}</p> : null}</Card>)}
    </div>
  );
}

export function ProfilePage() {
  const query = useQuery({ queryKey: ["profile"], queryFn: async () => (await api.get("/parent/profile")).data.profile as Record<string, string> });
  const [form, setForm] = useState<Record<string, string> | null>(null);
  const values = form ?? query.data ?? {};
  const save = useMutation({ mutationFn: async () => api.put("/parent/profile", { fullName: values.full_name, phone: values.phone, city: values.city, addressLine: values.address_line }) });
  if (query.isLoading) return <LoadingState />;
  return (
    <div>
      <PageHeader title="Profile" description="Update the contact details on your parent account." />
      <Card>
        <form className="grid gap-4" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
          <TextField label="Full name" value={values.full_name ?? ""} onChange={(event) => setForm({ ...values, full_name: event.target.value })} />
          <TextField label="Phone" value={values.phone ?? ""} onChange={(event) => setForm({ ...values, phone: event.target.value })} />
          <TextField label="City" value={values.city ?? ""} onChange={(event) => setForm({ ...values, city: event.target.value })} />
          <TextField label="Address" value={values.address_line ?? ""} onChange={(event) => setForm({ ...values, address_line: event.target.value })} />
          <Submit pending={save.isPending}>Save profile</Submit>
        </form>
      </Card>
    </div>
  );
}

export function MessagesPage() {
  const conversations = useQuery({ queryKey: ["conversations"], queryFn: async () => (await api.get("/conversations")).data.conversations as Array<Record<string, string>> });
  const [selected, setSelected] = useState<string | null>(null);
  const messages = useQuery({ queryKey: ["messages", selected], enabled: Boolean(selected), queryFn: async () => (await api.get(`/conversations/${selected}/messages`)).data.messages as Array<Record<string, string>> });
  const [body, setBody] = useState("");
  const client = useQueryClient();
  const send = useMutation({ mutationFn: async () => api.post(`/conversations/${selected}/messages`, { body }), onSuccess: () => { setBody(""); void client.invalidateQueries({ queryKey: ["messages", selected] }); } });
  return (
    <div>
      <PageHeader title="Messages" description="Conversations are limited to the parent and teacher on an approved assignment." />
      <div className="grid gap-4 md:grid-cols-[240px_1fr]">
        <div className="space-y-2">{conversations.data?.map((item) => <Button key={item.id} variant="outline" className="w-full justify-start" onClick={() => setSelected(item.id ?? null)}>{item.teacher_name}</Button>)}</div>
        <Card>
          {messages.data?.map((message) => <p key={message.id} className="mb-2 text-sm"><strong>{message.full_name}:</strong> {message.body}</p>)}
          {selected ? <form className="mt-4 grid gap-3" onSubmit={(event) => { event.preventDefault(); send.mutate(); }}><AreaField label="Message" value={body} onChange={(event) => setBody(event.target.value)} /><Submit pending={send.isPending}>Send</Submit></form> : <p className="text-sm text-muted">Select a conversation.</p>}
        </Card>
      </div>
    </div>
  );
}
