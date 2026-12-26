import { lazy, type ComponentType } from "react";
import { createBrowserRouter } from "react-router";
import { ProtectedRoute } from "@/components/auth/protected-route";
import { DashboardLayout } from "@/layouts/DashboardLayout";
import { PublicLayout } from "@/layouts/PublicLayout";
import { ContactPage } from "@/pages/public/ContactPage";
import {
  AboutPage,
  BecomeTeacherPage,
  ChildSafetyPage,
  ClassesPage,
  FaqPage,
  FindTeacherPage,
  HowItWorksPage,
  PricingPage,
  PrivacyPage,
  RefundPolicyPage,
  SubjectsPage,
  TeacherGuidelinesPage,
  TermsPage,
} from "@/pages/public/content-pages";
import { HomePage } from "@/pages/public/HomePage";
import { ForgotPasswordPage, ResetPasswordPage, VerifyEmailPage } from "@/pages/public/PasswordPages";
import { LoginPage } from "@/pages/public/LoginPage";
import { RegisterPage } from "@/pages/public/RegisterPage";

function lazyNamed<TModule extends Record<string, unknown>>(loader: () => Promise<TModule>, exportName: keyof TModule) {
  return lazy(async () => {
    const module = await loader();
    return { default: module[exportName] as ComponentType };
  });
}

const ClassroomPage = lazyNamed(() => import("@/pages/dashboard/classroom-page"), "ClassroomPage");
const ChildrenPage = lazyNamed(() => import("@/pages/dashboard/parent-pages"), "ChildrenPage");
const HomeworkPage = lazyNamed(() => import("@/pages/dashboard/parent-pages"), "HomeworkPage");
const InvoicesPage = lazyNamed(() => import("@/pages/dashboard/parent-pages"), "InvoicesPage");
const MaterialsPage = lazyNamed(() => import("@/pages/dashboard/parent-pages"), "MaterialsPage");
const MessagesPage = lazyNamed(() => import("@/pages/dashboard/parent-pages"), "MessagesPage");
const MyTeacherPage = lazyNamed(() => import("@/pages/dashboard/parent-pages"), "MyTeacherPage");
const NotificationsPage = lazyNamed(() => import("@/pages/dashboard/parent-pages"), "NotificationsPage");
const ParentOverviewPage = lazyNamed(() => import("@/pages/dashboard/parent-pages"), "ParentOverviewPage");
const PaymentsPage = lazyNamed(() => import("@/pages/dashboard/parent-pages"), "PaymentsPage");
const ProfilePage = lazyNamed(() => import("@/pages/dashboard/parent-pages"), "ProfilePage");
const ProgressPage = lazyNamed(() => import("@/pages/dashboard/parent-pages"), "ProgressPage");
const RequestsPage = lazyNamed(() => import("@/pages/dashboard/parent-pages"), "RequestsPage");
const SchedulePage = lazyNamed(() => import("@/pages/dashboard/parent-pages"), "SchedulePage");
const SubscriptionsPage = lazyNamed(() => import("@/pages/dashboard/parent-pages"), "SubscriptionsPage");
const SupportPage = lazyNamed(() => import("@/pages/dashboard/parent-pages"), "SupportPage");
const AvailabilityPage = lazyNamed(() => import("@/pages/dashboard/teacher-pages"), "AvailabilityPage");
const EarningsPage = lazyNamed(() => import("@/pages/dashboard/teacher-pages"), "EarningsPage");
const MaterialsTeacherPage = lazyNamed(() => import("@/pages/dashboard/teacher-pages"), "MaterialsTeacherPage");
const OffersPage = lazyNamed(() => import("@/pages/dashboard/teacher-pages"), "OffersPage");
const PayoutsPage = lazyNamed(() => import("@/pages/dashboard/teacher-pages"), "PayoutsPage");
const StudentsPage = lazyNamed(() => import("@/pages/dashboard/teacher-pages"), "StudentsPage");
const TeacherAnalyticsPage = lazyNamed(() => import("@/pages/dashboard/teacher-pages"), "TeacherAnalyticsPage");
const TeacherHomeworkPage = lazyNamed(() => import("@/pages/dashboard/teacher-pages"), "TeacherHomeworkPage");
const TeacherOverviewPage = lazyNamed(() => import("@/pages/dashboard/teacher-pages"), "TeacherOverviewPage");
const TeacherProfilePage = lazyNamed(() => import("@/pages/dashboard/teacher-pages"), "TeacherProfilePage");
const TeacherSchedulePage = lazyNamed(() => import("@/pages/dashboard/teacher-pages"), "TeacherSchedulePage");
const VerificationPage = lazyNamed(() => import("@/pages/dashboard/teacher-pages"), "VerificationPage");
const AdminOverviewPage = lazyNamed(() => import("@/pages/dashboard/admin-pages"), "AdminOverviewPage");
const AnnouncementsPage = lazyNamed(() => import("@/pages/dashboard/admin-pages"), "AnnouncementsPage");
const AssignmentsPage = lazyNamed(() => import("@/pages/dashboard/admin-pages"), "AssignmentsPage");
const AuditPage = lazyNamed(() => import("@/pages/dashboard/admin-pages"), "AuditPage");
const CatalogAdminPage = lazyNamed(() => import("@/pages/dashboard/admin-pages"), "CatalogAdminPage");
const ClassesAdminPage = lazyNamed(() => import("@/pages/dashboard/admin-pages"), "ClassesAdminPage");
const CommissionsPage = lazyNamed(() => import("@/pages/dashboard/admin-pages"), "CommissionsPage");
const MatchingPage = lazyNamed(() => import("@/pages/dashboard/admin-pages"), "MatchingPage");
const NotificationsAdminPage = lazyNamed(() => import("@/pages/dashboard/admin-pages"), "NotificationsAdminPage");
const ParentsPage = lazyNamed(() => import("@/pages/dashboard/admin-pages"), "ParentsPage");
const PaymentsAdminPage = lazyNamed(() => import("@/pages/dashboard/admin-pages"), "PaymentsAdminPage");
const PlansPage = lazyNamed(() => import("@/pages/dashboard/admin-pages"), "PlansPage");
const PayoutsAdminPage = lazyNamed(() => import("@/pages/dashboard/admin-pages"), "PayoutsAdminPage");
const RefundsPage = lazyNamed(() => import("@/pages/dashboard/admin-pages"), "RefundsPage");
const ReportsPage = lazyNamed(() => import("@/pages/dashboard/admin-pages"), "ReportsPage");
const RequestsAdminPage = lazyNamed(() => import("@/pages/dashboard/admin-pages"), "RequestsAdminPage");
const SettingsPage = lazyNamed(() => import("@/pages/dashboard/admin-pages"), "SettingsPage");
const StudentsAdminPage = lazyNamed(() => import("@/pages/dashboard/admin-pages"), "StudentsAdminPage");
const SubscriptionsAdminPage = lazyNamed(() => import("@/pages/dashboard/admin-pages"), "SubscriptionsAdminPage");
const SupportAdminPage = lazyNamed(() => import("@/pages/dashboard/admin-pages"), "SupportAdminPage");
const TeachersPage = lazyNamed(() => import("@/pages/dashboard/admin-pages"), "TeachersPage");
const VerificationAdminPage = lazyNamed(() => import("@/pages/dashboard/admin-pages"), "VerificationAdminPage");

const parentNav = [
  { to: "/parent", label: "Overview" },
  { to: "/parent/children", label: "My Children" },
  { to: "/parent/tuition-requests", label: "Tuition Requests" },
  { to: "/parent/teacher", label: "My Teacher" },
  { to: "/parent/schedule", label: "Class Schedule" },
  { to: "/parent/homework", label: "Homework" },
  { to: "/parent/materials", label: "Study Materials" },
  { to: "/parent/progress", label: "Progress" },
  { to: "/parent/subscriptions", label: "Subscriptions" },
  { to: "/parent/payments", label: "Payments" },
  { to: "/parent/invoices", label: "Invoices" },
  { to: "/parent/messages", label: "Messages" },
  { to: "/parent/notifications", label: "Notifications" },
  { to: "/parent/support", label: "Support" },
  { to: "/parent/profile", label: "Profile" },
];

const teacherNav = [
  { to: "/teacher", label: "Overview" },
  { to: "/teacher/profile", label: "My Profile" },
  { to: "/teacher/verification", label: "Verification" },
  { to: "/teacher/availability", label: "Availability" },
  { to: "/teacher/offers", label: "Assignment Offers" },
  { to: "/teacher/students", label: "My Students" },
  { to: "/teacher/schedule", label: "Class Schedule" },
  { to: "/teacher/online-classes", label: "Online Classes" },
  { to: "/teacher/homework", label: "Homework" },
  { to: "/teacher/materials", label: "Study Materials" },
  { to: "/teacher/messages", label: "Messages" },
  { to: "/teacher/analytics", label: "Analytics" },
  { to: "/teacher/earnings", label: "Earnings" },
  { to: "/teacher/payouts", label: "Payout History" },
  { to: "/teacher/notifications", label: "Notifications" },
  { to: "/teacher/support", label: "Support" },
];

const adminNav = [
  { to: "/admin", label: "Overview" },
  { to: "/admin/parents", label: "Parents" },
  { to: "/admin/teachers", label: "Teachers" },
  { to: "/admin/verification", label: "Teacher Verification" },
  { to: "/admin/students", label: "Students" },
  { to: "/admin/catalog", label: "Subjects & Classes" },
  { to: "/admin/tuition-requests", label: "Tuition Requests" },
  { to: "/admin/matching", label: "Teacher Matching" },
  { to: "/admin/assignments", label: "Assignments" },
  { to: "/admin/subscriptions", label: "Subscriptions" },
  { to: "/admin/classes", label: "Video Classes" },
  { to: "/admin/plans", label: "Pricing" },
  { to: "/admin/payments", label: "Payments" },
  { to: "/admin/commissions", label: "Commissions" },
  { to: "/admin/payouts", label: "Teacher Payouts" },
  { to: "/admin/refunds", label: "Refunds" },
  { to: "/admin/reports", label: "Reports" },
  { to: "/admin/support", label: "Support" },
  { to: "/admin/notifications", label: "Notifications" },
  { to: "/admin/announcements", label: "Announcements" },
  { to: "/admin/settings", label: "Settings" },
  { to: "/admin/audit-logs", label: "Audit Logs" },
];

export const router = createBrowserRouter([
  {
    element: <PublicLayout />,
    children: [
      { path: "/", element: <HomePage /> },
      { path: "/how-it-works", element: <HowItWorksPage /> },
      { path: "/find-a-teacher", element: <FindTeacherPage /> },
      { path: "/become-a-teacher", element: <BecomeTeacherPage /> },
      { path: "/subjects", element: <SubjectsPage /> },
      { path: "/classes", element: <ClassesPage /> },
      { path: "/about", element: <AboutPage /> },
      { path: "/pricing", element: <PricingPage /> },
      { path: "/contact", element: <ContactPage /> },
      { path: "/faq", element: <FaqPage /> },
      { path: "/login", element: <LoginPage /> },
      { path: "/register", element: <RegisterPage /> },
      { path: "/forgot-password", element: <ForgotPasswordPage /> },
      { path: "/reset-password", element: <ResetPasswordPage /> },
      { path: "/verify-email", element: <VerifyEmailPage /> },
      { path: "/terms", element: <TermsPage /> },
      { path: "/privacy", element: <PrivacyPage /> },
      { path: "/refund-policy", element: <RefundPolicyPage /> },
      { path: "/teacher-guidelines", element: <TeacherGuidelinesPage /> },
      { path: "/child-safety", element: <ChildSafetyPage /> },
    ],
  },
  {
    element: <ProtectedRoute role="parent" />,
    children: [
      {
        element: <DashboardLayout title="Parent dashboard" items={parentNav} />,
        children: [
          { path: "/parent", element: <ParentOverviewPage /> },
          { path: "/parent/children", element: <ChildrenPage /> },
          { path: "/parent/tuition-requests", element: <RequestsPage /> },
          { path: "/parent/teacher", element: <MyTeacherPage /> },
          { path: "/parent/schedule", element: <SchedulePage /> },
          { path: "/parent/classroom/:id", element: <ClassroomPage /> },
          { path: "/parent/homework", element: <HomeworkPage /> },
          { path: "/parent/materials", element: <MaterialsPage /> },
          { path: "/parent/progress", element: <ProgressPage /> },
          { path: "/parent/subscriptions", element: <SubscriptionsPage /> },
          { path: "/parent/payments", element: <PaymentsPage /> },
          { path: "/parent/invoices", element: <InvoicesPage /> },
          { path: "/parent/messages", element: <MessagesPage /> },
          { path: "/parent/notifications", element: <NotificationsPage /> },
          { path: "/parent/support", element: <SupportPage /> },
          { path: "/parent/profile", element: <ProfilePage /> },
        ],
      },
    ],
  },
  {
    element: <ProtectedRoute role="teacher" />,
    children: [
      {
        element: <DashboardLayout title="Teacher dashboard" items={teacherNav} />,
        children: [
          { path: "/teacher", element: <TeacherOverviewPage /> },
          { path: "/teacher/profile", element: <TeacherProfilePage /> },
          { path: "/teacher/verification", element: <VerificationPage /> },
          { path: "/teacher/availability", element: <AvailabilityPage /> },
          { path: "/teacher/offers", element: <OffersPage /> },
          { path: "/teacher/students", element: <StudentsPage /> },
          { path: "/teacher/schedule", element: <TeacherSchedulePage /> },
          { path: "/teacher/online-classes", element: <TeacherSchedulePage /> },
          { path: "/teacher/classroom/:id", element: <ClassroomPage /> },
          { path: "/teacher/homework", element: <TeacherHomeworkPage /> },
          { path: "/teacher/materials", element: <MaterialsTeacherPage /> },
          { path: "/teacher/messages", element: <MessagesPage /> },
          { path: "/teacher/analytics", element: <TeacherAnalyticsPage /> },
          { path: "/teacher/earnings", element: <EarningsPage /> },
          { path: "/teacher/payouts", element: <PayoutsPage /> },
          { path: "/teacher/notifications", element: <NotificationsPage /> },
          { path: "/teacher/support", element: <SupportPage /> },
        ],
      },
    ],
  },
  {
    element: <ProtectedRoute role="admin" />,
    children: [
      {
        element: <DashboardLayout title="Admin dashboard" items={adminNav} />,
        children: [
          { path: "/admin", element: <AdminOverviewPage /> },
          { path: "/admin/parents", element: <ParentsPage /> },
          { path: "/admin/teachers", element: <TeachersPage /> },
          { path: "/admin/verification", element: <VerificationAdminPage /> },
          { path: "/admin/students", element: <StudentsAdminPage /> },
          { path: "/admin/catalog", element: <CatalogAdminPage /> },
          { path: "/admin/tuition-requests", element: <RequestsAdminPage /> },
          { path: "/admin/matching", element: <MatchingPage /> },
          { path: "/admin/assignments", element: <AssignmentsPage /> },
          { path: "/admin/subscriptions", element: <SubscriptionsAdminPage /> },
          { path: "/admin/classes", element: <ClassesAdminPage /> },
          { path: "/admin/plans", element: <PlansPage /> },
          { path: "/admin/payments", element: <PaymentsAdminPage /> },
          { path: "/admin/commissions", element: <CommissionsPage /> },
          { path: "/admin/payouts", element: <PayoutsAdminPage /> },
          { path: "/admin/refunds", element: <RefundsPage /> },
          { path: "/admin/reports", element: <ReportsPage /> },
          { path: "/admin/support", element: <SupportAdminPage /> },
          { path: "/admin/notifications", element: <NotificationsAdminPage /> },
          { path: "/admin/announcements", element: <AnnouncementsPage /> },
          { path: "/admin/settings", element: <SettingsPage /> },
          { path: "/admin/audit-logs", element: <AuditPage /> },
        ],
      },
    ],
  },
]);
