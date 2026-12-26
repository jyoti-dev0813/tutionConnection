import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/states/async-state";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { api } from "@/services/api";

function PublicPage({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-14 md:px-6">
      <PageHeader title={title} description={description} />
      {children}
    </div>
  );
}

export function HowItWorksPage() {
  const steps = [
    ["Share the learning need", "Parents create an account, add a child and describe the subject, class and schedule."],
    ["Review and match", "The platform reviews the request and prepares suitable teacher options."],
    ["Approve the assignment", "A teacher may accept an offer, and an administrator confirms the assignment."],
    ["Learn and review", "Classes, homework and monthly payments are managed through dedicated dashboards."],
  ];
  return (
    <PublicPage title="How It Works" description="A supervised path from tuition request to an approved teacher assignment.">
      <div className="grid gap-4 md:grid-cols-2">
        {steps.map(([title, text], index) => (
          <Card key={title}>
            <p className="text-sm font-semibold text-blue-700">Step {index + 1}</p>
            <CardTitle className="mt-2">{title}</CardTitle>
            <CardDescription>{text}</CardDescription>
          </Card>
        ))}
      </div>
    </PublicPage>
  );
}

export function FindTeacherPage() {
  return (
    <PublicPage
      title="Find a Teacher"
      description="Tell us what your child needs. Matching is reviewed by the platform rather than left to an open, unmoderated directory."
    >
      <Card>
        <CardTitle>Start with a parent account</CardTitle>
        <CardDescription>
          After registration you can add your child and submit a tuition request. Teacher proposals appear in the parent dashboard once matching begins.
        </CardDescription>
        <Button asChild className="mt-6">
          <Link to="/register">Create a parent account</Link>
        </Button>
      </Card>
    </PublicPage>
  );
}

export function BecomeTeacherPage() {
  return (
    <PublicPage
      title="Become a Teacher"
      description="Create a teaching profile, submit qualifications for verification and receive assignment offers that require administrative approval."
    >
      <Card>
        <CardTitle>Teach with a reviewed profile</CardTitle>
        <CardDescription>
          Teacher accounts cannot self-assign students. Offers, verification and payouts are managed through the teacher and admin dashboards.
        </CardDescription>
        <Button asChild className="mt-6">
          <Link to="/register">Create a teacher account</Link>
        </Button>
      </Card>
    </PublicPage>
  );
}

export function SubjectsPage() {
  const query = useQuery({
    queryKey: ["subjects"],
    queryFn: async () => (await api.get<{ subjects: Array<{ id: string; name: string; description: string }> }>("/catalog/subjects")).data.subjects,
  });

  return (
    <PublicPage title="Subjects" description="Current subjects available for tuition requests.">
      {query.isLoading ? <LoadingState /> : null}
      {query.isError ? <ErrorState message="Unable to load subjects." /> : null}
      {query.data?.length === 0 ? <EmptyState title="No subjects published" description="The catalogue will appear here once subjects are available." /> : null}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {query.data?.map((subject) => (
          <Card key={subject.id}>
            <CardTitle>{subject.name}</CardTitle>
            <CardDescription>{subject.description}</CardDescription>
          </Card>
        ))}
      </div>
    </PublicPage>
  );
}

export function ClassesPage() {
  const query = useQuery({
    queryKey: ["class-levels"],
    queryFn: async () => (await api.get<{ classLevels: Array<{ id: string; name: string; description: string }> }>("/catalog/class-levels")).data.classLevels,
  });

  return (
    <PublicPage title="Classes" description="Tuition support is organised by class level so requests stay specific.">
      {query.isLoading ? <LoadingState /> : null}
      {query.isError ? <ErrorState message="Unable to load class levels." /> : null}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {query.data?.map((level) => (
          <Card key={level.id}>
            <CardTitle>{level.name}</CardTitle>
            <CardDescription>{level.description}</CardDescription>
          </Card>
        ))}
      </div>
    </PublicPage>
  );
}

export function AboutPage() {
  return (
    <PublicPage
      title="About TuitionConnect"
      description="TuitionConnect is being built as a professional online tuition marketplace for parents, teachers and platform administrators."
    >
      <Card>
        <CardDescription>
          The product focuses on careful matching, verified teaching profiles and a clear monthly payment model. Public pages do not publish invented teacher counts, testimonials or performance claims.
        </CardDescription>
      </Card>
    </PublicPage>
  );
}

export function PricingPage() {
  return (
    <PublicPage
      title="Pricing"
      description="Parents pay the full monthly tuition amount. The platform retains a configurable commission, and the teacher receives the remaining payable amount."
    >
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardTitle>Parent payment</CardTitle>
          <CardDescription>The monthly tuition fee is agreed for the approved assignment and invoiced to the parent.</CardDescription>
        </Card>
        <Card>
          <CardTitle>Platform commission</CardTitle>
          <CardDescription>Commission is stored in admin payment settings and is not hardcoded in application logic.</CardDescription>
        </Card>
        <Card>
          <CardTitle>Teacher payable</CardTitle>
          <CardDescription>The teacher amount is the remainder after commission, taxes and fees. Payouts require transfer confirmation.</CardDescription>
        </Card>
      </div>
      <p className="mt-6 text-sm text-muted">Parents pay the monthly fee by UPI. A screenshot is reviewed by an administrator against the bank record before the subscription becomes active.</p>
    </PublicPage>
  );
}

export function FaqPage() {
  const faqs = [
    ["Can anyone register as an admin?", "No. Public registration is limited to parents and teachers. Admin accounts are created through a secure bootstrap process."],
    ["Are teachers assigned automatically?", "No. Teachers may accept or reject offers, and an administrator must approve every assignment."],
    ["How is payment collected?", "Parents pay the full monthly fee by UPI. An administrator verifies the transfer against the bank record. A screenshot alone never marks a payment successful."],
    ["How are online classes handled?", "Teachers schedule classes after payment verification. Assigned families join a unique Jitsi classroom, and attendance is recorded."],
  ];
  return (
    <PublicPage title="FAQ" description="Straight answers about matching, payments and online classes.">
      <div className="space-y-4">
        {faqs.map(([question, answer]) => (
          <Card key={question}>
            <CardTitle>{question}</CardTitle>
            <CardDescription>{answer}</CardDescription>
          </Card>
        ))}
      </div>
    </PublicPage>
  );
}

function PolicyPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <PublicPage title={title} description="Please read this document carefully. It will be updated as later product phases go live.">
      <Card className="space-y-4 text-sm leading-7 text-muted">{children}</Card>
    </PublicPage>
  );
}

export function TermsPage() {
  return (
    <PolicyPage title="Terms and Conditions">
      <p>TuitionConnect provides a marketplace for parents and teachers. Accounts must be used by the registered person, and public users may not create administrator accounts.</p>
      <p>Teacher assignments require administrative approval. Users must provide accurate information and use the platform lawfully.</p>
    </PolicyPage>
  );
}

export function PrivacyPage() {
  return (
    <PolicyPage title="Privacy Policy">
      <p>We collect account, profile and learning-request information needed to operate the marketplace. Session cookies are HTTP-only and used for authentication.</p>
      <p>Payment details are not published on public pages. Access to personal records is limited by role and resource ownership.</p>
    </PolicyPage>
  );
}

export function RefundPolicyPage() {
  return (
    <PolicyPage title="Refund and Cancellation Policy">
      <p>Refunds and cancellations will be reviewed by administrators against the invoice, payment record and class history. A payment is never treated as successful from a screenshot alone.</p>
      <p>Detailed operational rules will be published before live payment collection begins.</p>
    </PolicyPage>
  );
}

export function TeacherGuidelinesPage() {
  return (
    <PolicyPage title="Teacher Guidelines">
      <p>Teachers must keep profile information accurate, submit qualifications for verification and communicate professionally with families.</p>
      <p>Assignments may be accepted or rejected. Classes, homework and student information must be handled with care and confidentiality.</p>
    </PolicyPage>
  );
}

export function ChildSafetyPage() {
  return (
    <PolicyPage title="Child Safety">
      <p>TuitionConnect is designed around supervised matching, verified teacher profiles and administrator oversight. Online classrooms use unique meeting rooms and attendance records.</p>
      <p>Parents remain responsible for supervising their child's participation. Concerns can be raised through the support ticket workflow.</p>
    </PolicyPage>
  );
}
