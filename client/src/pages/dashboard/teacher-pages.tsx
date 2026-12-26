import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router";
import { WeekCalendar } from "@/components/dashboard/week-calendar";
import { AreaField, Badge, rupees, SelectField, Stat, Submit, TextField, uploadFile } from "@/components/dashboard/widgets";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/states/async-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { api, getApiErrorMessage } from "@/services/api";

export function TeacherOverviewPage() {
  const profile = useQuery({ queryKey: ["teacher-profile"], queryFn: async () => (await api.get("/teacher/profile")).data });
  const students = useQuery({ queryKey: ["teacher-students"], queryFn: async () => (await api.get("/teacher/students")).data.students });
  const earnings = useQuery({ queryKey: ["earnings"], queryFn: async () => (await api.get("/teacher/earnings")).data });
  if (profile.isLoading || students.isLoading || earnings.isLoading) return <LoadingState />;
  if (profile.isError) return <ErrorState message={getApiErrorMessage(profile.error)} />;
  const payable = earnings.data.earnings.reduce((sum: number, item: { payable_paise: number }) => sum + Number(item.payable_paise), 0);
  return (
    <div>
      <PageHeader title="Teacher overview" description="Verification, assigned students and recorded earnings." />
      <div className="grid gap-4 md:grid-cols-3">
        <Stat label="Verification" value={profile.data.profile.verification_status} />
        <Stat label="Assigned students" value={students.data.length} />
        <Stat label="Recorded payable" value={rupees(payable)} />
      </div>
    </div>
  );
}

export function TeacherProfilePage() {
  const query = useQuery({ queryKey: ["teacher-profile"], queryFn: async () => (await api.get("/teacher/profile")).data });
  const subjects = useQuery({ queryKey: ["subjects"], queryFn: async () => (await api.get("/catalog/subjects")).data.subjects as Array<{ id: string; name: string }> });
  const classes = useQuery({ queryKey: ["class-levels"], queryFn: async () => (await api.get("/catalog/class-levels")).data.classLevels as Array<{ id: string; name: string }> });
  const [form, setForm] = useState<Record<string, string> | null>(null);
  const [subjectIds, setSubjectIds] = useState<string[] | null>(null);
  const [classIds, setClassIds] = useState<string[] | null>(null);
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: async () => api.put("/teacher/profile", {
      fullName: (form?.full_name ?? query.data.profile.full_name),
      phone: form?.phone ?? query.data.profile.phone,
      headline: form?.headline ?? query.data.profile.headline,
      bio: form?.bio ?? query.data.profile.bio,
      experienceYears: Number(form?.experience_years ?? query.data.profile.experience_years ?? 0),
      qualificationSummary: form?.qualification_summary ?? query.data.profile.qualification_summary,
      city: form?.city ?? query.data.profile.city,
      languages: form?.languages ?? query.data.profile.languages,
      subjectIds: subjectIds ?? query.data.subjects.map((item: { id: string }) => item.id),
      classLevelIds: classIds ?? query.data.classLevels.map((item: { id: string }) => item.id),
    }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ["teacher-profile"] }),
  });
  if (query.isLoading) return <LoadingState />;
  const values = { ...query.data.profile, ...form };
  return (
    <div>
      <PageHeader title="My Profile" description="Subjects, classes and experience used during matching." />
      <Card>
        <form className="grid gap-4 md:grid-cols-2" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
          <TextField label="Full name" value={values.full_name ?? ""} onChange={(event) => setForm({ ...values, full_name: event.target.value })} />
          <TextField label="Phone" value={values.phone ?? ""} onChange={(event) => setForm({ ...values, phone: event.target.value })} />
          <TextField label="Headline" value={values.headline ?? ""} onChange={(event) => setForm({ ...values, headline: event.target.value })} />
          <TextField label="Experience years" value={values.experience_years ?? ""} onChange={(event) => setForm({ ...values, experience_years: event.target.value })} />
          <TextField label="City" value={values.city ?? ""} onChange={(event) => setForm({ ...values, city: event.target.value })} />
          <TextField label="Languages" value={values.languages ?? ""} onChange={(event) => setForm({ ...values, languages: event.target.value })} />
          <div className="md:col-span-2"><AreaField label="Bio" value={values.bio ?? ""} onChange={(event) => setForm({ ...values, bio: event.target.value })} /></div>
          <div className="md:col-span-2"><AreaField label="Qualifications" value={values.qualification_summary ?? ""} onChange={(event) => setForm({ ...values, qualification_summary: event.target.value })} /></div>
          <fieldset className="md:col-span-2"><legend className="text-sm font-semibold">Subjects</legend><div className="mt-2 flex flex-wrap gap-3">{subjects.data?.map((subject) => <label key={subject.id} className="text-sm"><input type="checkbox" checked={(subjectIds ?? query.data.subjects.map((item: { id: string }) => item.id)).includes(subject.id)} onChange={(event) => { const current = subjectIds ?? query.data.subjects.map((item: { id: string }) => item.id); setSubjectIds(event.target.checked ? [...current, subject.id] : current.filter((id: string) => id !== subject.id)); }} /> {subject.name}</label>)}</div></fieldset>
          <fieldset className="md:col-span-2"><legend className="text-sm font-semibold">Classes</legend><div className="mt-2 flex flex-wrap gap-3">{classes.data?.map((item) => <label key={item.id} className="text-sm"><input type="checkbox" checked={(classIds ?? query.data.classLevels.map((level: { id: string }) => level.id)).includes(item.id)} onChange={(event) => { const current = classIds ?? query.data.classLevels.map((level: { id: string }) => level.id); setClassIds(event.target.checked ? [...current, item.id] : current.filter((id: string) => id !== item.id)); }} /> {item.name}</label>)}</div></fieldset>
          <Submit pending={save.isPending}>Save profile</Submit>
        </form>
      </Card>
    </div>
  );
}

export function VerificationPage() {
  const query = useQuery({ queryKey: ["teacher-profile"], queryFn: async () => (await api.get("/teacher/profile")).data });
  const client = useQueryClient();
  const [form, setForm] = useState({ title: "", institution: "", yearCompleted: "" });
  const [file, setFile] = useState<File | undefined>();
  const add = useMutation({
    mutationFn: async () => {
      const fileId = file ? await uploadFile(file, "qualification") : undefined;
      await api.post("/teacher/qualifications", { ...form, yearCompleted: form.yearCompleted ? Number(form.yearCompleted) : null, fileId });
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: ["teacher-profile"] }),
  });
  const submit = useMutation({ mutationFn: async () => api.post("/teacher/verification/submit"), onSuccess: () => void client.invalidateQueries({ queryKey: ["teacher-profile"] }) });
  if (query.isLoading) return <LoadingState />;
  return (
    <div>
      <PageHeader title="Verification" description={`Current status: ${query.data.profile.verification_status}. Submit qualifications for admin review.`} />
      <Card className="mb-4">
        <form className="grid gap-3 md:grid-cols-3" onSubmit={(event) => { event.preventDefault(); add.mutate(); }}>
          <TextField label="Qualification" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} required />
          <TextField label="Institution" value={form.institution} onChange={(event) => setForm({ ...form, institution: event.target.value })} />
          <TextField label="Year" value={form.yearCompleted} onChange={(event) => setForm({ ...form, yearCompleted: event.target.value })} />
          <input type="file" onChange={(event) => setFile(event.target.files?.[0])} />
          <Submit pending={add.isPending}>Add qualification</Submit>
        </form>
      </Card>
      {query.data.qualifications.map((item: Record<string, string>) => <Card key={item.id} className="mb-3"><p className="font-semibold">{item.title}</p><p className="text-sm text-muted">{item.institution} · {item.status}</p>{item.file_id ? <Button className="mt-2" variant="outline" onClick={() => window.open(`/api/files/${item.file_id}`, "_blank")}>View document</Button> : null}</Card>)}
      <Button onClick={() => submit.mutate()}>Submit for verification</Button>
    </div>
  );
}

export function AvailabilityPage() {
  const query = useQuery({ queryKey: ["availability"], queryFn: async () => (await api.get("/teacher/availability")).data.slots as Array<Record<string, string | number>> });
  const client = useQueryClient();
  const [form, setForm] = useState({ weekday: "1", startTime: "16:00", endTime: "17:00" });
  const save = useMutation({ mutationFn: async () => api.post("/teacher/availability", { ...form, weekday: Number(form.weekday) }), onSuccess: () => void client.invalidateQueries({ queryKey: ["availability"] }) });
  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  return (
    <div>
      <PageHeader title="Availability" description="Weekly windows used when scheduling classes." />
      <Card className="mb-4"><form className="grid gap-3 md:grid-cols-4" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}><SelectField label="Day" value={form.weekday} options={days.map((label, value) => ({ value: String(value), label }))} onChange={(event) => setForm({ ...form, weekday: event.target.value })} /><TextField label="Start" type="time" value={form.startTime} onChange={(event) => setForm({ ...form, startTime: event.target.value })} /><TextField label="End" type="time" value={form.endTime} onChange={(event) => setForm({ ...form, endTime: event.target.value })} /><div className="self-end"><Submit pending={save.isPending}>Add slot</Submit></div></form></Card>
      {query.data?.map((slot) => <Card key={String(slot.id)} className="mb-2">{days[Number(slot.weekday)]} {String(slot.start_time)} – {String(slot.end_time)}</Card>)}
    </div>
  );
}

export function OffersPage() {
  const query = useQuery({ queryKey: ["offers"], queryFn: async () => (await api.get("/teacher/offers")).data.offers as Array<Record<string, string | number>> });
  const client = useQueryClient();
  const respond = useMutation({ mutationFn: async (input: { id: string; accept: boolean }) => api.post(`/teacher/offers/${input.id}/respond`, { accept: input.accept }), onSuccess: () => void client.invalidateQueries({ queryKey: ["offers"] }) });
  return (
    <div>
      <PageHeader title="Assignment Offers" description="Accept or reject offers. An administrator still approves the assignment." />
      {query.data?.length === 0 ? <EmptyState title="No offers" description="Offers appear when an administrator proposes you for a request." /> : null}
      {query.data?.map((offer) => (
        <Card key={String(offer.id)} className="mb-3 flex items-center justify-between gap-4">
          <div><p className="font-semibold">{String(offer.student_name)} · {String(offer.subject_name)}</p><p className="text-sm">{rupees(Number(offer.monthly_fee_paise))}/month</p></div>
          <div className="flex items-center gap-2"><Badge>{String(offer.status)}</Badge>{offer.status === "offered" ? <><Button onClick={() => respond.mutate({ id: String(offer.id), accept: true })}>Accept</Button><Button variant="outline" onClick={() => respond.mutate({ id: String(offer.id), accept: false })}>Reject</Button></> : null}</div>
        </Card>
      ))}
    </div>
  );
}

export function StudentsPage() {
  const query = useQuery({ queryKey: ["teacher-students"], queryFn: async () => (await api.get("/teacher/students")).data.students as Array<Record<string, string>> });
  const progress = useQuery({ queryKey: ["progress"], queryFn: async () => (await api.get("/progress")).data as { progress: Array<Record<string, string | number>>; monthly: Array<Record<string, string | number>> } });
  const [notes, setNotes] = useState<Record<string, string>>({});
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: async (studentId: string) => api.put(`/teacher/progress/${studentId}`, { improvementNotes: notes[studentId] ?? "" }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ["progress"] }),
  });
  return (
    <div>
      <PageHeader title="My Students" description="Only students on assignments approved by an administrator." />
      {query.data?.length === 0 ? <EmptyState title="No assigned students" description="Students appear after admin approval and, for classes, after payment verification." /> : null}
      {query.data?.map((student) => {
        const record = progress.data?.progress.find((item) => String(item.student_id) === student.id);
        const monthly = progress.data?.monthly.find((item) => String(item.student_id) === student.id);
        return <Card key={student.assignment_id} className="mb-3"><p className="font-semibold">{student.full_name}</p><p className="text-sm text-muted">{student.subject_name} · {student.class_name || student.grade_level || "Class not set"} · {student.school_name || "School not set"} · {student.subscription_status || "payment pending"}</p><p className="mt-2 text-sm">{student.preferred_subjects || student.notes || "No academic notes yet."}</p>{record ? <p className="mt-2 text-sm">Attendance {Number(record.attendance_percent).toFixed(1)}% · Average marks {Number(record.average_marks).toFixed(1)} · Classes completed {String(record.classes_completed)}</p> : null}{monthly?.improvement_notes ? <p className="mt-2 text-sm">{String(monthly.improvement_notes)}</p> : null}<form className="mt-3 grid gap-3" onSubmit={(event) => { event.preventDefault(); save.mutate(student.id!); }}><TextField label="Improvement notes" value={notes[student.id!] ?? ""} onChange={(event) => setNotes({ ...notes, [student.id!]: event.target.value })} /><Submit pending={save.isPending}>Save progress notes</Submit></form></Card>;
      })}
    </div>
  );
}

export function TeacherSchedulePage() {
  const students = useQuery({ queryKey: ["teacher-students"], queryFn: async () => (await api.get("/teacher/students")).data.students as Array<{ assignment_id: string; full_name: string }> });
  const schedules = useQuery({ queryKey: ["schedules"], queryFn: async () => (await api.get("/schedules")).data.schedules as Array<Record<string, string>> });
  const client = useQueryClient();
  const [form, setForm] = useState({ assignmentId: "", title: "Weekly class", startsAt: "", endsAt: "", recurrenceRule: "", durationMinutes: "60" });
  const save = useMutation({ mutationFn: async () => api.post("/teacher/schedules", { ...form, durationMinutes: Number(form.durationMinutes) }), onSuccess: () => void client.invalidateQueries({ queryKey: ["schedules"] }) });
  const navigate = useNavigate();
  const cancel = useMutation({ mutationFn: async (id: string) => api.post(`/schedules/${id}/cancel`, { reason: "Cancelled by teacher" }), onSuccess: () => void client.invalidateQueries({ queryKey: ["schedules"] }) });
  const attendance = useMutation({ mutationFn: async (input: { id: string; userId: string; status: string; complete?: boolean }) => api.post(`/teacher/schedules/${input.id}/attendance`, { userId: input.userId, status: input.status, complete: input.complete }), onSuccess: () => void client.invalidateQueries({ queryKey: ["schedules"] }) });
  const [reschedule, setReschedule] = useState({ id: "", startsAt: "", endsAt: "", reason: "" });
  const requestMove = useMutation({
    mutationFn: async () => api.post(`/schedules/${reschedule.id}/reschedule`, reschedule),
    onSuccess: () => setReschedule({ id: "", startsAt: "", endsAt: "", reason: "" }),
  });
  return (
    <div>
      <PageHeader title="Class Schedule" description="Scheduling is blocked when the teacher already has an overlapping class." />
      <WeekCalendar schedules={schedules.data ?? []} />
      <Card className="mb-4"><form className="grid gap-3 md:grid-cols-2" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}><SelectField label="Student" value={form.assignmentId} options={(students.data ?? []).map((item) => ({ value: item.assignment_id, label: item.full_name }))} onChange={(event) => setForm({ ...form, assignmentId: event.target.value })} /><TextField label="Title" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /><TextField label="Starts" type="datetime-local" value={form.startsAt} onChange={(event) => setForm({ ...form, startsAt: event.target.value })} /><TextField label="Ends" type="datetime-local" value={form.endsAt} onChange={(event) => setForm({ ...form, endsAt: event.target.value })} /><TextField label="Duration minutes" value={form.durationMinutes} onChange={(event) => setForm({ ...form, durationMinutes: event.target.value })} /><SelectField label="Repeat" value={form.recurrenceRule} options={[{ value: "weekly", label: "Weekly for 4 weeks" }]} onChange={(event) => setForm({ ...form, recurrenceRule: event.target.value })} />{save.isError ? <p className="text-sm text-red-700">{getApiErrorMessage(save.error)}</p> : null}<Submit pending={save.isPending}>Schedule class</Submit></form></Card>
      {schedules.data?.map((item) => <Card key={item.id} className="mb-3"><div className="flex items-center justify-between gap-4"><div><p className="font-semibold">{item.title} · {item.student_name}</p><p className="text-sm text-muted">{new Date(item.starts_at ?? "").toLocaleString("en-IN")} · {item.duration_minutes || 60} min · {item.status}</p></div><div className="flex flex-wrap gap-2">{item.status === "scheduled" ? <><Button onClick={() => navigate(`/teacher/classroom/${item.id}`)}>Start class</Button><Button variant="outline" onClick={() => attendance.mutate({ id: item.id!, userId: item.parent_user_id!, status: "present" })}>Mark present</Button><Button variant="outline" onClick={() => attendance.mutate({ id: item.id!, userId: item.parent_user_id!, status: "absent" })}>Mark absent</Button><Button variant="outline" onClick={() => attendance.mutate({ id: item.id!, userId: item.parent_user_id!, status: "present", complete: true })}>Complete class</Button><Button variant="outline" onClick={() => setReschedule({ ...reschedule, id: item.id! })}>Request reschedule</Button><Button variant="outline" onClick={() => cancel.mutate(item.id!)}>Cancel</Button></> : null}</div></div></Card>)}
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
    </div>
  );
}

export function TeacherHomeworkPage() {
  const students = useQuery({ queryKey: ["teacher-students"], queryFn: async () => (await api.get("/teacher/students")).data.students as Array<{ assignment_id: string; full_name: string }> });
  const homework = useQuery({ queryKey: ["homework"], queryFn: async () => (await api.get("/homework")).data.homework as Array<Record<string, string>> });
  const client = useQueryClient();
  const [form, setForm] = useState({ assignmentId: "", title: "", instructions: "", dueAt: "", maxMarks: "20" });
  const [file, setFile] = useState<File | undefined>();
  const save = useMutation({
    mutationFn: async () => {
      const fileId = file ? await uploadFile(file, "homework") : undefined;
      await api.post("/teacher/homework", { ...form, maxMarks: Number(form.maxMarks), fileId });
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: ["homework"] }),
  });
  const review = useMutation({ mutationFn: async (input: { id: string; marks: number; feedback: string }) => api.post(`/teacher/homework/${input.id}/review`, { marks: input.marks, feedback: input.feedback }), onSuccess: () => void client.invalidateQueries({ queryKey: ["homework"] }) });
  return (
    <div>
      <PageHeader title="Homework" description="Create work, attach a file and review submissions." />
      <Card className="mb-4"><form className="grid gap-3" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}><SelectField label="Student" value={form.assignmentId} options={(students.data ?? []).map((item) => ({ value: item.assignment_id, label: item.full_name }))} onChange={(event) => setForm({ ...form, assignmentId: event.target.value })} /><TextField label="Title" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /><AreaField label="Instructions" value={form.instructions} onChange={(event) => setForm({ ...form, instructions: event.target.value })} /><TextField label="Due" type="datetime-local" value={form.dueAt} onChange={(event) => setForm({ ...form, dueAt: event.target.value })} /><input type="file" onChange={(event) => setFile(event.target.files?.[0])} /><Submit pending={save.isPending}>Assign homework</Submit></form></Card>
      {homework.data?.map((item) => <HomeworkReviewCard key={item.id} item={item} onReview={(marks, feedback) => review.mutate({ id: item.id!, marks, feedback })} pending={review.isPending} />)}
    </div>
  );
}

function HomeworkReviewCard({ item, onReview, pending }: { item: Record<string, string>; onReview: (marks: number, feedback: string) => void; pending: boolean }) {
  const [marks, setMarks] = useState(item.marks ?? "");
  const [feedback, setFeedback] = useState(item.feedback ?? "");
  return (
    <Card className="mb-3">
      <div className="flex justify-between"><p className="font-semibold">{item.title} · {item.student_name}</p><Badge>{item.submission_status || item.status}</Badge></div>
      {item.attachment_file_id ? <Button className="mt-2" variant="outline" onClick={() => window.open(`/api/files/${item.attachment_file_id}`, "_blank")}>Download attachment</Button> : null}
      {item.submission_status === "submitted" || item.submission_status === "reviewed" ? (
        <form className="mt-3 grid gap-3 md:grid-cols-2" onSubmit={(event) => { event.preventDefault(); onReview(Number(marks), feedback); }}>
          <TextField label="Marks" value={marks} onChange={(event) => setMarks(event.target.value)} required />
          <TextField label="Feedback" value={feedback} onChange={(event) => setFeedback(event.target.value)} required />
          <Submit pending={pending}>Save review</Submit>
        </form>
      ) : null}
    </Card>
  );
}

export function MaterialsTeacherPage() {
  const students = useQuery({ queryKey: ["teacher-students"], queryFn: async () => (await api.get("/teacher/students")).data.students as Array<{ assignment_id: string; full_name: string }> });
  const subjects = useQuery({ queryKey: ["subjects"], queryFn: async () => (await api.get("/catalog/subjects")).data.subjects as Array<{ id: string; name: string }> });
  const classes = useQuery({ queryKey: ["class-levels"], queryFn: async () => (await api.get("/catalog/class-levels")).data.classLevels as Array<{ id: string; name: string }> });
  const [q, setQ] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [classLevelId, setClassLevelId] = useState("");
  const materials = useQuery({ queryKey: ["materials", q, subjectId, classLevelId], queryFn: async () => (await api.get(`/materials?q=${encodeURIComponent(q)}&subjectId=${encodeURIComponent(subjectId)}&classLevelId=${encodeURIComponent(classLevelId)}`)).data.materials as Array<Record<string, string>> });
  const [form, setForm] = useState({ title: "", description: "", assignmentId: "", subjectId: "", classLevelId: "", visibility: "assigned" });
  const [file, setFile] = useState<File | undefined>();
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error("Choose a file");
      const fileId = await uploadFile(file, "study_material");
      await api.post("/teacher/materials", { ...form, fileId });
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: ["materials"] }),
  });
  return (
    <div>
      <PageHeader title="Study materials" description="Upload notes for an assigned student." />
      <Card className="mb-4"><form className="grid gap-3" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}><TextField label="Title" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /><AreaField label="Description" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /><SelectField label="Assignment" value={form.assignmentId} options={(students.data ?? []).map((item) => ({ value: item.assignment_id, label: item.full_name }))} onChange={(event) => setForm({ ...form, assignmentId: event.target.value })} /><SelectField label="Subject" value={form.subjectId} options={(subjects.data ?? []).map((item) => ({ value: item.id, label: item.name }))} onChange={(event) => setForm({ ...form, subjectId: event.target.value })} /><SelectField label="Class" value={form.classLevelId} options={(classes.data ?? []).map((item) => ({ value: item.id, label: item.name }))} onChange={(event) => setForm({ ...form, classLevelId: event.target.value })} /><SelectField label="Visibility" value={form.visibility} options={[{ value: "assigned", label: "Assigned parent" }, { value: "private", label: "Private to teacher" }]} onChange={(event) => setForm({ ...form, visibility: event.target.value })} /><input type="file" onChange={(event) => setFile(event.target.files?.[0])} />{save.isError ? <p className="text-sm text-red-700">{getApiErrorMessage(save.error)}</p> : null}<Submit pending={save.isPending}>Upload material</Submit></form></Card>
      <div className="mb-4 grid gap-3 md:grid-cols-3">
        <TextField label="Search" value={q} onChange={(event) => setQ(event.target.value)} />
        <SelectField label="Filter subject" value={subjectId} options={(subjects.data ?? []).map((item) => ({ value: item.id, label: item.name }))} onChange={(event) => setSubjectId(event.target.value)} />
        <SelectField label="Filter class" value={classLevelId} options={(classes.data ?? []).map((item) => ({ value: item.id, label: item.name }))} onChange={(event) => setClassLevelId(event.target.value)} />
      </div>
      {materials.data?.map((item) => <Card key={item.id} className="mb-2 flex items-center justify-between"><div><p className="font-semibold">{item.title}</p><p className="text-sm text-muted">{item.description} · {item.visibility}</p></div>{item.file_id ? <Button variant="outline" onClick={() => window.open(`/api/files/${item.file_id}`, "_blank")}>Download</Button> : null}</Card>)}
    </div>
  );
}

export function TeacherAnalyticsPage() {
  const query = useQuery({ queryKey: ["teacher-analytics"], queryFn: async () => (await api.get("/teacher/analytics")).data });
  if (query.isLoading) return <LoadingState />;
  if (query.isError) return <ErrorState message={getApiErrorMessage(query.error)} />;
  return (
    <div>
      <PageHeader title="Teaching analytics" description="Figures come from assigned students, classes, attendance and parent feedback." />
      <div className="grid gap-4 md:grid-cols-3">
        <Stat label="Assigned students" value={query.data.assignedStudents} />
        <Stat label="Active students" value={query.data.activeStudents} />
        <Stat label="Classes conducted" value={query.data.classesConducted} />
        <Stat label="Classes cancelled" value={query.data.classesCancelled} />
        <Stat label="Attendance" value={`${Number(query.data.attendancePercent).toFixed(1)}%`} />
        <Stat label="Monthly earnings" value={rupees(query.data.monthlyEarningsPaise)} />
        <Stat label="Average rating" value={Number(query.data.rating).toFixed(1)} />
      </div>
    </div>
  );
}

export function EarningsPage() {
  const query = useQuery({ queryKey: ["earnings"], queryFn: async () => (await api.get("/teacher/earnings")).data as { earnings: Array<Record<string, string | number>>; payouts: Array<Record<string, string | number>> } });
  return (
    <div>
      <PageHeader title="Earnings" description="Payable amounts are recorded only after an administrator verifies the parent payment." />
      {query.data?.earnings.map((item) => <Card key={String(item.id)} className="mb-3"><p>Gross {rupees(Number(item.gross_amount_paise))} · Commission {rupees(Number(item.commission_paise))} · Payable {rupees(Number(item.payable_paise))}</p><Badge>{String(item.status)}</Badge></Card>)}
    </div>
  );
}

export function PayoutsPage() {
  const query = useQuery({ queryKey: ["earnings"], queryFn: async () => (await api.get("/teacher/earnings")).data.payouts as Array<Record<string, string | number>> });
  return (
    <div>
      <PageHeader title="Payout History" description="A payout is marked paid only after the administrator records the transfer reference." />
      {query.data?.length === 0 ? <EmptyState title="No payouts" description="Payouts are created after a verified parent payment." /> : null}
      {query.data?.map((item) => <Card key={String(item.id)} className="mb-3"><p>{rupees(Number(item.amount_paise))}</p><Badge>{String(item.status)}</Badge>{item.transfer_reference ? <p className="text-sm">Transfer {String(item.transfer_reference)}</p> : null}</Card>)}
    </div>
  );
}
