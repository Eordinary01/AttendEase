import React, { useState, useEffect, lazy, Suspense, createContext, useContext, useMemo } from "react";
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";
import Header from "./component/header";
import PlanGate from "./component/common/PlanGate";
import AppShell from "./component/common/AppShell";
import { onAuthError, onUpgradeError, getApiBaseUrl } from "./utils/api";
import { ThemeProvider } from "./contexts/ThemeContexts";
import { PermissionsProvider, usePermissions } from "./contexts/PermissionsContext";
import { ToastProvider } from "./contexts/ToastContext";
import { ConfirmProvider } from "./contexts/ConfirmContext";
import { UndoToastProvider } from "./component/common/UndoToast";
import { NotificationProvider } from "./contexts/NotificationContext";
import { JobProvider } from "./contexts/JobContext";
import { DemoProvider } from "./contexts/DemoContext";
import { isDemoActive, getDemoSession } from "./utils/demoSandbox";
import ErrorBoundary from "./component/common/ErrorBoundary";
import { getPostLogoutPath } from "./utils/loginPath";
import PricingModal from "./component/common/PricingModal";
import MaintenanceNoticeBanner from "./component/common/MaintenanceNoticeBanner";
import PWAInstallPrompt from "./component/PWA/PWAInstallPrompt";

// Dynamic component imports for optimal code splitting
const NewLogin = lazy(() => import("./component/newLogin"));
const Register = lazy(() => import("./component/login"));
const Dashboard = lazy(() => import("./component/Dashboard"));
const Ticket = lazy(() => import("./component/add-tickets"));
const TeacherDashboard = lazy(() => import("./component/teacherDashboard"));
const AdminDashboard = lazy(() => import("./component/Admin/AdminDashboard"));
const MarkAttendance = lazy(() => import("./component/markAttendance"));
const Profile = lazy(() => import("./component/profile"));
const AttendanceOverview = lazy(() => import("./component/AttendanceTable"));
const AttendanceHistory = lazy(() => import("./component/AttendanceHistory"));
const UploadEnrollments = lazy(() => import("./component/Admin/UploadEnrollments"));
const ManageTeachers = lazy(() => import("./component/Admin/ManageTeachers"));
const ManageSubjects = lazy(() => import("./component/Admin/ManageSubjects"));
const AssignSubjects = lazy(() => import("./component/Admin/AssignSubjects"));
const SubjectList = lazy(() => import("./component/Subjects/SubjectsList"));
const StudentSubjects = lazy(() => import("./component/Subjects/StudentsSubjects"));
const TeacherSubjects = lazy(() => import("./component/Subjects/TeachersSubjects"));
const TeacherAlerts = lazy(() => import("./component/Teacher/TeacherAlerts"));
const StudentAlerts = lazy(() => import("./component/Student/StudentAlerts"));
const TeacherFaceSession = lazy(() => import("./component/FaceAttendance/TeacherFaceSession"));
const FaceRegistration = lazy(() => import("./component/FaceAttendance/FaceRegistration"));
const LandingPage = lazy(() => import("./component/Landing/LandingPage"));
const TenantPublicPortal = lazy(() => import("./component/Landing/TenantPublicPortal"));
const TenantRegistration = lazy(() => import("./component/Landing/TenantRegistration"));
const OnboardingWizard = lazy(() => import("./component/Admin/OnboardingWizard"));
const TenantSettings = lazy(() => import("./component/Admin/TenantSettings"));
const SuperAdminDashboard = lazy(() => import("./component/SuperAdmin/SuperAdminDashboard"));
const SuperAdminMonitoring = lazy(() => import("./component/SuperAdmin/SuperAdminMonitoring"));
const TenantList = lazy(() => import("./component/SuperAdmin/TenantList"));
const TenantDetails = lazy(() => import("./component/SuperAdmin/TenantDetails"));
const SupportPanel = lazy(() => import("./component/Admin/SupportPanel"));
const SupportDashboard = lazy(() => import("./component/SuperAdmin/SupportDashboard"));
const LeadManager = lazy(() => import("./component/SuperAdmin/LeadManager"));
const PlanManager = lazy(() => import("./component/SuperAdmin/PlanManager"));
const RoleManager = lazy(() => import("./component/Admin/RoleManager"));
const EventManager = lazy(() => import("./component/Events/EventManager"));
const EventScanner = lazy(() => import("./component/Events/EventScanner"));
const StudentEventPortal = lazy(() => import("./component/Events/StudentEventPortal"));
const EventDetailView = lazy(() => import("./component/Events/EventDetailView"));
const PublicCertificateView = lazy(() => import("./component/Events/PublicCertificateView"));
const ParentDashboard = lazy(() => import("./component/ParentDashboard"));
const TimetableManager = lazy(() => import("./component/Admin/TimetableManager"));
const TimetableView = lazy(() => import("./component/TimetableView"));
const FeeManager = lazy(() => import("./component/Admin/FeeManager"));
const FeePortal = lazy(() => import("./component/FeePortal"));
const ExamSchedule = lazy(() => import("./component/ExamSchedule"));
const GradeManager = lazy(() => import("./component/GradeManager"));
const ResultsView = lazy(() => import("./component/ResultsView"));
const ExamManager = lazy(() => import("./component/Admin/ExamManager"));
const ExamStructureConfig = lazy(() => import("./component/Admin/ExamStructureConfig"));
const ExamHallManager = lazy(() => import("./component/Admin/ExamHallManager"));
const ExamSeatingEngine = lazy(() => import("./component/Admin/ExamSeatingEngine"));
const StudentHallTicket = lazy(() => import("./component/exam/StudentHallTicket"));
const InvigilatorQRScanner = lazy(() => import("./component/exam/InvigilatorQRScanner"));
const CampusGateScanner = lazy(() => import("./component/CampusAccess/CampusGateScanner"));
const CampusAccessLedger = lazy(() => import("./component/CampusAccess/CampusAccessLedger"));
const SectionMentorCohort = lazy(() => import("./component/Teacher/SectionMentorCohort"));
const Announcements = lazy(() => import("./component/Admin/Announcements"));
const AutomatedNotifications = lazy(() => import("./component/Admin/AutomatedNotifications"));
const StudentsManager = lazy(() => import("./component/Admin/StudentsManager"));
const ReportsManager = lazy(() => import("./component/Admin/ReportsManager"));
const AcademicStructure = lazy(() => import("./component/Admin/AcademicStructure"));
const CalendarManager = lazy(() => import("./component/Admin/CalendarManager"));
const ForgotPassword = lazy(() => import("./component/Auth/ForgotPassword"));
const ResetPassword = lazy(() => import("./component/Auth/ResetPassword"));
const LeaveApplication = lazy(() => import("./component/Student/LeaveApplication"));
const LeaveApprovalQueue = lazy(() => import("./component/Teacher/LeaveApprovalQueue"));
const LeaveManagement = lazy(() => import("./component/Admin/LeaveManagement"));
const PrivacyPolicy = lazy(() => import("./component/Legal/PrivacyPolicy"));
const TermsOfService = lazy(() => import("./component/Legal/TermsOfService"));
const PublicSupport = lazy(() => import("./component/Legal/PublicSupport"));
const LibraryManager = lazy(() => import("./component/Library/LibraryManager"));
const StudentLibraryView = lazy(() => import("./component/Library/StudentLibraryView"));
const AccreditationConsole = lazy(() => import("./component/Admin/AccreditationConsole"));
const AdmissionsManager = lazy(() => import("./component/Admin/AdmissionsManager"));
const PayrollManager = lazy(() => import("./component/Admin/PayrollManager"));
const CourseHub = lazy(() => import("./component/LMS/CourseHub"));
const InstitutionalIdentityConsole = lazy(() => import("./component/Admin/InstitutionalIdentityConsole"));
const StatusPage = lazy(() => import("./pages/StatusPage"));
const SLADashboard = lazy(() => import("./component/Admin/SLADashboard"));
const MigrationWizard = lazy(() => import("./component/Admin/MigrationWizard"));
const MaintenanceMode = lazy(() => import("./component/Admin/MaintenanceMode"));
const WhiteLabelSetup = lazy(() => import("./component/Admin/WhiteLabelSetup"));
const PWAInstallGuide = lazy(() => import("./component/PWA/PWAInstallGuide"));

const PageLoader = () => (
  <div className="min-h-[60vh] flex items-center justify-center">
    <div className="flex flex-col items-center gap-3">
      <div className="w-10 h-10 border-4 border-primary/20 border-t-primary rounded-full animate-spin" />
      <p className="text-sm font-semibold text-ink-soft">Loading page...</p>
    </div>
  </div>
);
// Improved PrivateRoute component
const PrivateRoute = ({
  children,
  isAuthenticated,
  requiredRole,
  userRole,
}) => {
  if (!isAuthenticated) {
    return <Navigate to={getPostLogoutPath(userRole)} replace />;
  }

  // Check if user has required role (supports single string or array of strings)
  if (requiredRole) {
    const isAllowedRole = Array.isArray(requiredRole)
      ? requiredRole.includes(userRole) || (requiredRole.includes("admin") && userRole === "super_admin")
      : userRole === requiredRole || (requiredRole === "admin" && userRole === "super_admin");

    if (!isAllowedRole) {
      return <Navigate to="/dashboard" replace />;
    }
  }

  return children;
};

// Public Route (redirects if already authenticated)
const PublicRoute = ({ children, isAuthenticated }) => {
  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }
  return children;
};

// Header shown only on public non-auth pages (hidden on login and standalone public pages)
const PublicHeader = ({ isAuthenticated, onLogout, role, userName }) => {
  const location = useLocation();
  if (
    isAuthenticated || 
    location.pathname.startsWith("/login") ||
    location.pathname === "/" ||
    location.pathname === "/privacy" ||
    location.pathname === "/terms" ||
    location.pathname === "/support" ||
    location.pathname.startsWith("/register") ||
    location.pathname.startsWith("/portal")
  ) return null;
  return (
    <Header isAuthenticated={isAuthenticated} onLogout={onLogout} role={role} userName={userName} />
  );
};

// Wrapper component for role-based routing
const DashboardRouter = ({ role, userId, userName, userEmail }) => {  switch (role) {
    case "super_admin":
      return (
        <Navigate to="/super-admin/dashboard" replace />
      );
    case "admin":
      return (
        <AdminDashboard
          userId={userId}
          userName={userName}
          userEmail={userEmail}
          role={role}
        />
      );
    case "teacher":
      return (
        <TeacherDashboard
          userId={userId}
          userName={userName}
          userEmail={userEmail}
          role={role}
        />
      );
    case "student":
      return (
        <Dashboard
          userId={userId}
          userName={userName}
          userEmail={userEmail}
          role={role}
        />
      );
    case "parent":
      return <Navigate to="/parent/dashboard" replace />;
    default:
      return <Navigate to={getPostLogoutPath(role)} replace />;
  }
};

// Direct backend pass-through for uploaded assets (PDFs, docs, images)
const UploadsPassThrough = () => {
  const location = useLocation();
  useEffect(() => {
    const apiBase = getApiBaseUrl();
    const origin = apiBase.replace(/\/api\/?$/, "");
    window.location.replace(`${origin}${location.pathname}${location.search}`);
  }, [location]);
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-3">
        <div className="w-10 h-10 border-4 border-primary/20 border-t-primary rounded-full animate-spin" />
        <p className="text-sm font-semibold text-ink-soft">Loading attachment...</p>
      </div>
    </div>
  );
};

const AuthContext = createContext({
  isAuthenticated: false,
  role: "",
  userId: null,
  userName: "",
  userEmail: "",
  handleLogout: () => {},
});

// App shell wrapper for all protected routes
const Shell = ({ role, userName, userId, onLogout, children }) => (
  <AppShell role={role} userName={userName} userId={userId} onLogout={onLogout}>
    {children}
  </AppShell>
);

// Combined guard: auth + role/permission + app shell
const Protected = ({ requiredRole, requiredPermission, children }) => {
  const { isAuthenticated, role, userName, userId, handleLogout } = useContext(AuthContext);
  const { can, loading } = usePermissions();

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-primary/20 border-t-primary rounded-full animate-spin" />
          <p className="text-sm font-semibold text-ink-soft">Checking access...</p>
        </div>
      </div>
    );
  }

  const roleMatches = Array.isArray(requiredRole)
    ? requiredRole.includes(role) || (requiredRole.includes("admin") && role === "super_admin")
    : role === requiredRole || (requiredRole === "admin" && role === "super_admin");

  const hasPermission = Array.isArray(requiredPermission)
    ? requiredPermission.some((p) => can(p))
    : requiredPermission
      ? can(requiredPermission)
      : false;

  const allowed =
    (!requiredRole && !requiredPermission) ||
    (role === "super_admin") ||
    (role === "admin") ||
    (roleMatches && (!requiredPermission || hasPermission)) ||
    hasPermission;

  if (!allowed) {
    return <Navigate to={role ? "/dashboard" : getPostLogoutPath(role)} replace />;
  }

  return (
    <PrivateRoute isAuthenticated={isAuthenticated}>
      <Shell role={role} userName={userName} userId={userId} onLogout={handleLogout}>
        {children}
      </Shell>
    </PrivateRoute>
  );
};

const App = () => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [role, setRole] = useState("");
  const [userId, setUserId] = useState(null);
  const [userName, setUserName] = useState("");
  const [userEmail, setUserEmail] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Purge any legacy refreshToken from localStorage (refreshToken is strictly an httpOnly cookie)
    localStorage.removeItem("refreshToken");

    // Load user data from localStorage or active demo session
    const userRole = localStorage.getItem("role");
    const storedUserId = localStorage.getItem("userId");
    const storedUserName = localStorage.getItem("userName");
    const storedUserEmail = localStorage.getItem("userEmail");

    if (storedUserId && userRole) {
      setIsAuthenticated(true);
      setRole(userRole);
      setUserId(storedUserId);
      setUserName(storedUserName || "");
      setUserEmail(storedUserEmail || "");
    } else if (isDemoActive()) {
      const demo = getDemoSession();
      if (demo && demo.role) {
        setIsAuthenticated(true);
        setRole(demo.role);
        setUserId(demo.user?.id || demo.user?._id || storedUserId || `demo-${demo.role}`);
        setUserName(demo.user?.name || `${demo.role.toUpperCase()} Demo`);
        setUserEmail(demo.user?.email || `${demo.role}.demo@attendease.internal`);
      }
    }

    setLoading(false);

    const handleAuthSync = () => {
      const userRole = localStorage.getItem("role");
      const storedUserId = localStorage.getItem("userId");
      const storedUserName = localStorage.getItem("userName");
      const storedUserEmail = localStorage.getItem("userEmail");

      if (storedUserId && userRole) {
        setIsAuthenticated(true);
        setRole(userRole);
        setUserId(storedUserId);
        setUserName(storedUserName || "");
        setUserEmail(storedUserEmail || "");
      } else if (isDemoActive()) {
        const demo = getDemoSession();
        if (demo && demo.role) {
          setIsAuthenticated(true);
          setRole(demo.role);
          setUserId(demo.user?.id || demo.user?._id || storedUserId || `demo-${demo.role}`);
          setUserName(demo.user?.name || `${demo.role.toUpperCase()} Demo`);
          setUserEmail(demo.user?.email || `${demo.role}.demo@attendease.internal`);
        }
      } else {
        setIsAuthenticated(false);
        setRole("");
        setUserId(null);
        setUserName("");
        setUserEmail("");
      }
    };

    window.addEventListener("attendease:auth-changed", handleAuthSync);
    return () => window.removeEventListener("attendease:auth-changed", handleAuthSync);
  }, []);

  // Listen for 401 token expiry → auto-logout
    useEffect(() => {
      const unsubAuthError = onAuthError(() => {
        setIsAuthenticated(false);
        setRole("");
        setUserId(null);
        setUserName("");
        setUserEmail("");
      });
      return unsubAuthError;
    }, []);

    // Listen for upgradeRequired / expired trial → open global PricingModal
    const [upgradeModal, setUpgradeModal] = useState({ isOpen: false, context: null });

    useEffect(() => {
      const handleUpgradeError = (context) => {
        setUpgradeModal({ isOpen: true, context: context || null });
      };
      const unsubUpgradeError = onUpgradeError(handleUpgradeError);
      return unsubUpgradeError;
    }, []);

  const handleLogin = (token, role, userId, userName, userEmail) => {
    if (token) {
      localStorage.setItem("token", token);
    }
    localStorage.removeItem("refreshToken");
    localStorage.setItem("role", role);
    localStorage.setItem("userId", userId);
    localStorage.setItem("userName", userName);
    localStorage.setItem("userEmail", userEmail);

    // Update state
    setIsAuthenticated(true);
    setRole(role);
    setUserId(userId);
    setUserName(userName);
    setUserEmail(userEmail);

    // Signal theme/branding consumers to re-fetch for this tenant
    window.dispatchEvent(new CustomEvent("attendease:auth-changed"));
  };

  // Handle registration success
  const handleRegisterSuccess = () => {};

  const handleLogout = () => {
    const destination = getPostLogoutPath();

    // Clear all user data
    localStorage.removeItem("token");
    localStorage.removeItem("role");
    localStorage.removeItem("userId");
    localStorage.removeItem("userName");
    localStorage.removeItem("userEmail");

    // Reset state
    setIsAuthenticated(false);
    setRole("");
    setUserId(null);
    setUserName("");
    setUserEmail("");

    // Signal theme/branding consumers to reset to defaults
    window.dispatchEvent(new CustomEvent("attendease:auth-changed"));

    // Navigate to the role-appropriate login page (subdomain link for non-admins)
    window.location.href = destination;
  };

  const authContextValue = useMemo(
    () => ({
      isAuthenticated,
      role,
      userId,
      userName,
      userEmail,
      handleLogout,
    }),
    [isAuthenticated, role, userId, userName, userEmail]
  );

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-purple-50 to-blue-50">
        <div className="flex flex-col items-center">
          <div className="w-16 h-16 border-4 border-purple-200 border-t-purple-600 rounded-full animate-spin mb-4"></div>
          <div className="text-purple-700 font-semibold">Loading...</div>
        </div>
      </div>
    );
  }

  return (
    <ErrorBoundary>
    <AuthContext.Provider value={authContextValue}>
    <ThemeProvider>
    <ToastProvider>
    <ConfirmProvider>
    <UndoToastProvider>
    <DemoProvider>
    <NotificationProvider isAuthenticated={isAuthenticated} role={role} userId={userId}>
    <JobProvider isAuthenticated={isAuthenticated}>
    <PermissionsProvider role={role}>
    <Router>
      <MaintenanceNoticeBanner />
      <PWAInstallPrompt />
      <PublicHeader
        isAuthenticated={isAuthenticated}
        onLogout={handleLogout}
        role={role}
        userName={userName}
      />
      <Suspense fallback={<PageLoader />}>
        <Routes>
        {/* Landing Page - Public Route (No header) */}
        <Route
          path="/"
          element={
            isAuthenticated ? (
              <Navigate to="/dashboard" replace />
            ) : (
              (() => {
                const hostname = window.location.hostname;
                const isIpAddress = /^(\d{1,3}\.){3}\d{1,3}$/.test(hostname);
                const hostParts = hostname.split('.');
                const hasSubdomain = !isIpAddress && hostParts.length > 2 && hostParts[0] !== 'www' && hostParts[0] !== 'localhost';
                const urlParams = new URLSearchParams(window.location.search);
                const forcePortal = urlParams.get('portal') === '1' || urlParams.get('tenant');
                if (hasSubdomain || forcePortal) {
                  return <TenantPublicPortal />;
                }
                return <LandingPage />;
              })()
            )
          }
        />

        {/* Tenant Public Portal & Admissions Route */}
        <Route path="/portal" element={<TenantPublicPortal />} />
        <Route path="/portal/:subdomain" element={<TenantPublicPortal />} />

        {/* Public Status Page */}
        <Route
          path="/status"
          element={
            <Suspense fallback={<PageLoader />}>
              <StatusPage />
            </Suspense>
          }
        />

        {/* Public PWA Installation & User Guide Route */}
        <Route
          path="/install"
          element={
            <Suspense fallback={<PageLoader />}>
              <PWAInstallGuide />
            </Suspense>
          }
        />

        {/* Login Route - Public only */}
        <Route
          path="/login"
          element={
            <PublicRoute isAuthenticated={isAuthenticated}>
              <NewLogin onLogin={handleLogin} />
            </PublicRoute>
          }
        />

        {/* Tenant-specific login link (unique endpoint per institution) */}
        <Route
          path="/login/:subdomain"
          element={
            <PublicRoute isAuthenticated={isAuthenticated}>
              <NewLogin onLogin={handleLogin} />
            </PublicRoute>
          }
        />

        {/* Forgot Password Route - Public only */}
        <Route
          path="/forgot-password"
          element={
            <PublicRoute isAuthenticated={isAuthenticated}>
              <ForgotPassword />
            </PublicRoute>
          }
        />

        {/* Reset Password Route - Public only */}
        <Route
          path="/reset-password"
          element={
            <PublicRoute isAuthenticated={isAuthenticated}>
              <ResetPassword />
            </PublicRoute>
          }
        />

        {/* Register Route - Public only */}
        <Route
          path="/register"
          element={
            <PublicRoute isAuthenticated={isAuthenticated}>
              <Register
                setIsRegistered={handleRegisterSuccess}
                onRegisterSuccess={handleRegisterSuccess}
              />
            </PublicRoute>
          }
        />
        <Route
          path="/register/tenant"
          element={
            <PublicRoute isAuthenticated={isAuthenticated}>
              <TenantRegistration />
            </PublicRoute>
          }
        />

        {/* Public Legal & Support Routes */}
        <Route path="/privacy" element={<PrivacyPolicy />} />
        <Route path="/terms" element={<TermsOfService />} />
        <Route path="/support" element={<PublicSupport />} />
        <Route path="/verify-certificate/:proofHash" element={<PublicCertificateView />} />

        {/* Dashboard Route - Protected */}
        <Route
          path="/dashboard"
          element={
            <Protected>
              <DashboardRouter role={role} userId={userId} userName={userName} userEmail={userEmail} />
            </Protected>
          }
        />

        {/* Student Routes */}
        <Route
          path="/tickets"
          element={
            <Protected requiredRole="student">
              <Ticket />
            </Protected>
          }
        />
        <Route
          path="/leaves"
          element={
            <Protected requiredRole="student">
              <LeaveApplication />
            </Protected>
          }
        />
        <Route
          path="/student/subjects"
          element={
            <Protected requiredRole="student">
              <StudentSubjects userId={userId} userName={userName} userEmail={userEmail} />
            </Protected>
          }
        />
        <Route
          path="/student/alerts"
          element={
            <Protected requiredRole="student">
              <PlanGate requiredModule="alerts">
                <StudentAlerts />
              </PlanGate>
            </Protected>
          }
        />
        <Route
          path="/student/announcements"
          element={
            <Protected requiredRole="student">
              <PlanGate requiredModule="alerts">
                <StudentAlerts />
              </PlanGate>
            </Protected>
          }
        />

        {/* Teacher Routes */}
        <Route
          path="/attendance"
          element={
            <Protected requiredRole="teacher">
              <MarkAttendance />
            </Protected>
          }
        />
        <Route
          path="/attendance-overview"
          element={
            <Protected requiredRole="teacher">
              <AttendanceOverview />
            </Protected>
          }
        />
        <Route
          path="/teacher/subjects"
          element={
            <Protected requiredRole="teacher">
              <TeacherSubjects userId={userId} userName={userName} userEmail={userEmail} />
            </Protected>
          }
        />
        <Route
          path="/teacher/alerts"
          element={
            <Protected requiredRole="teacher">
              <PlanGate requiredModule="alerts">
                <TeacherAlerts />
              </PlanGate>
            </Protected>
          }
        />
        <Route
          path="/teacher/announcements"
          element={
            <Protected requiredRole="teacher">
              <PlanGate requiredModule="alerts">
                <TeacherAlerts />
              </PlanGate>
            </Protected>
          }
        />
        <Route
          path="/teacher/leaves"
          element={
            <Protected requiredRole="teacher">
              <LeaveApprovalQueue />
            </Protected>
          }
        />
        <Route
          path="/face-attendance"
          element={
            <Protected requiredRole="teacher">
              <PlanGate requiredModule="biometricAttendance">
                <TeacherFaceSession />
              </PlanGate>
            </Protected>
          }
        />
        <Route
          path="/face-registration"
          element={
            <Protected requiredRole="teacher">
              <PlanGate requiredModule="biometricAttendance">
                <FaceRegistration />
              </PlanGate>
            </Protected>
          }
        />

        {/* Admin Routes */}
        <Route
          path="/admin/upload-enrollments"
          element={
            <Protected requiredRole="admin">
              <PlanGate requiredModule="bulkOperations">
                <UploadEnrollments />
              </PlanGate>
            </Protected>
          }
        />
        {/* Admin Support — no requiredRole lock so expired tenants can still reach it */}
        <Route
          path="/admin/support"
          element={
            <Protected requiredRole="admin">
              <SupportPanel />
            </Protected>
          }
        />
        <Route
          path="/admin/manage-teachers"
          element={
            <Protected requiredRole="admin">
              <ManageTeachers />
            </Protected>
          }
        />
        <Route
          path="/admin/manage-subjects"
          element={
            <Protected requiredPermission="subjects:write">
              <ManageSubjects />
            </Protected>
          }
        />
        <Route
          path="/admin/assign-subjects"
          element={
            <Protected requiredRole="admin">
              <AssignSubjects />
            </Protected>
          }
        />
        <Route
          path="/onboarding"
          element={
            <Protected requiredRole="admin">
              <OnboardingWizard />
            </Protected>
          }
        />
        <Route
          path="/admin/settings"
          element={
            <Protected requiredRole="admin">
              <TenantSettings />
            </Protected>
          }
        />
        <Route
          path="/admin/sla"
          element={
            <Protected requiredRole={["admin", "super_admin"]}>
              <PlanGate requiredModule="slaMonitoring">
                <Suspense fallback={<PageLoader />}>
                  <SLADashboard />
                </Suspense>
              </PlanGate>
            </Protected>
          }
        />
        <Route
          path="/admin/migration"
          element={
            <Protected requiredRole={["admin", "super_admin"]}>
              <PlanGate requiredModule="erpMigration">
                <Suspense fallback={<PageLoader />}>
                  <MigrationWizard />
                </Suspense>
              </PlanGate>
            </Protected>
          }
        />
        <Route
          path="/admin/white-label"
          element={
            <Protected requiredRole={["admin", "reseller", "super_admin"]}>
              <PlanGate requiredModule="whiteLabel">
                <Suspense fallback={<PageLoader />}>
                  <WhiteLabelSetup />
                </Suspense>
              </PlanGate>
            </Protected>
          }
        />
        <Route
          path="/admin/calendar"
          element={
            <Protected requiredRole="admin">
              <CalendarManager role={role} />
            </Protected>
          }
        />
        <Route
          path="/admin/leaves"
          element={
            <Protected
              requiredRole={["admin", "super_admin", "teacher"]}
              requiredPermission={["leaves:faculty_manage", "leaves:faculty_approve", "leaves:manage"]}
            >
              <LeaveManagement />
            </Protected>
          }
        />

        {/* Super Admin Routes */}
        <Route
          path="/super-admin/dashboard"
          element={
            <Protected requiredRole="super_admin">
              <SuperAdminDashboard
                role={role}
                userId={userId}
                userName={userName}
                userEmail={userEmail}
              />
            </Protected>
          }
        />
        <Route
          path="/super-admin/monitoring"
          element={
            <Protected requiredRole="super_admin">
              <SuperAdminMonitoring />
            </Protected>
          }
        />
        <Route
          path="/super-admin/tenants"
          element={
            <Protected requiredRole="super_admin">
              <TenantList />
            </Protected>
          }
        />
        <Route
          path="/super-admin/support"
          element={
            <Protected requiredRole="super_admin">
              <SupportDashboard />
            </Protected>
          }
        />
        <Route
          path="/super-admin/tenants/:tenantId"
          element={
            <Protected requiredRole="super_admin">
              <TenantDetails />
            </Protected>
          }
        />
        <Route
          path="/super-admin/plans"
          element={
            <Protected requiredRole="super_admin">
              <PlanManager />
            </Protected>
          }
        />
        <Route
          path="/super-admin/plan"
          element={
            <Protected requiredRole="super_admin">
              <PlanManager />
            </Protected>
          }
        />
        <Route
          path="/super-admin/leads"
          element={
            <Protected requiredRole="super_admin">
              <LeadManager />
            </Protected>
          }
        />

        {/* Profile Route - Available to all authenticated users */}
        <Route
          path="/profile"
          element={
            <Protected>
              <Profile userId={userId} />
            </Protected>
          }
        />

        <Route
          path="/attendance-history"
          element={
            <Protected>
              <AttendanceHistory role={role} />
            </Protected>
          }
        />

        {/* Academic Calendar Route - Accessible to all authenticated users */}
        <Route
          path="/calendar"
          element={
            <Protected>
              <CalendarManager role={role} />
            </Protected>
          }
        />

        {/* Parent Portal Route */}
        <Route
          path="/parent/dashboard"
          element={
            <Protected requiredRole="parent">
              <PlanGate requiredModule="parentPortal">
                <ParentDashboard />
              </PlanGate>
            </Protected>
          }
        />

        {/* Campus Turnstile & Gate Terminal Route - Gated to campus_access:scan or admin */}
        <Route
          path="/campus-access/scanner"
          element={
            <Protected requiredPermission="campus_access:scan">
              <PlanGate requiredModule="campusAccess">
                <CampusGateScanner />
              </PlanGate>
            </Protected>
          }
        />

        {/* Campus Turnstile Access Audit Ledger (Gated to campus_access:manage) */}
        <Route
          path="/campus-access/ledger"
          element={
            <Protected requiredPermission="campus_access:manage">
              <PlanGate requiredModule="campusAccess">
                <CampusAccessLedger />
              </PlanGate>
            </Protected>
          }
        />

        {/* Academic Section Mentorship & Truancy Console */}
        <Route
          path="/mentor/cohort"
          element={
            <Protected requiredRole={["teacher", "admin", "super_admin"]}>
              <SectionMentorCohort />
            </Protected>
          }
        />

        {/* Timetable Routes */}
        <Route
          path="/admin/timetable"
          element={
            <Protected requiredPermission="timetable:write">
              <PlanGate requiredModule="timetable">
                <TimetableManager role={role} userId={userId} userName={userName} />
              </PlanGate>
            </Protected>
          }
        />
        <Route
          path="/timetable"
          element={
            <Protected>
              <PlanGate requiredModule="timetable">
                <TimetableView role={role} userId={userId} />
              </PlanGate>
            </Protected>
          }
        />

        {/* Campus Events & Dynamic Roles */}
        <Route
          path="/events"
          element={
            <Protected>
              <PlanGate requiredModule="campusEvents">
                {role === "student" ? <StudentEventPortal /> : <EventManager />}
              </PlanGate>
            </Protected>
          }
        />
        <Route
          path="/admin/events"
          element={
            <Protected requiredRole="admin">
              <PlanGate requiredModule="campusEvents">
                <EventManager />
              </PlanGate>
            </Protected>
          }
        />
        <Route
          path="/events/:id"
          element={
            <Protected>
              <PlanGate requiredModule="campusEvents">
                <EventDetailView />
              </PlanGate>
            </Protected>
          }
        />
        <Route
          path="/events/scanner"
          element={
            <Protected>
              <PlanGate requiredModule="campusEvents">
                <EventScanner />
              </PlanGate>
            </Protected>
          }
        />

        {/* Smart QR Library Routes */}
        <Route
          path="/admin/library"
          element={
            <Protected requiredRole={["admin", "super_admin"]}>
              <PlanGate requiredModule="libraryManagement">
                <LibraryManager />
              </PlanGate>
            </Protected>
          }
        />
        <Route
          path="/library"
          element={
            <Protected>
              <PlanGate requiredModule="libraryManagement">
                {role === "student" ? <StudentLibraryView /> : <LibraryManager />}
              </PlanGate>
            </Protected>
          }
        />
        <Route
          path="/student/library"
          element={
            <Protected requiredRole="student">
              <PlanGate requiredModule="libraryManagement">
                <StudentLibraryView />
              </PlanGate>
            </Protected>
          }
        />

        {/* NAAC & NIRF Accreditation Intelligence */}
        <Route
          path="/admin/accreditation"
          element={
            <Protected requiredRole={["admin", "super_admin"]}>
              <AccreditationConsole />
            </Protected>
          }
        />

        {/* Smart Admissions & Student Intake */}
        <Route
          path="/admin/admissions"
          element={
            <Protected requiredRole={["admin", "super_admin"]}>
              <AdmissionsManager />
            </Protected>
          }
        />

        {/* Attendance-Linked Staff Payroll */}
        <Route
          path="/admin/payroll"
          element={
            <Protected requiredRole={["admin", "super_admin"]}>
              <PlanGate requiredModule="hrManagement">
                <PayrollManager />
              </PlanGate>
            </Protected>
          }
        />

        {/* Institutional Identity & Accounts Console */}
        <Route
          path="/admin/identity"
          element={
            <Protected requiredRole={["admin", "super_admin"]}>
              <InstitutionalIdentityConsole />
            </Protected>
          }
        />

        {/* Smart LMS Course Hub */}
        <Route
          path="/lms"
          element={
            <Protected>
              <PlanGate requiredModule="lms">
                <CourseHub />
              </PlanGate>
            </Protected>
          }
        />
        <Route
          path="/admin/lms"
          element={
            <Protected>
              <PlanGate requiredModule="lms">
                <CourseHub />
              </PlanGate>
            </Protected>
          }
        />

        {/* Admin Custom Roles Route */}
        <Route
          path="/admin/roles"
          element={
            <Protected requiredRole="admin">
              <PlanGate requiredModule="customRoles">
                <RoleManager />
              </PlanGate>
            </Protected>
          }
        />

        {/* Exam Routes */}
        <Route
          path="/exams"
          element={
            <Protected>
              <PlanGate requiredModule="examManagement">
                <ExamSchedule role={role} userId={userId} />
              </PlanGate>
            </Protected>
          }
        />
        <Route
          path="/admin/exams"
          element={
            <Protected requiredPermission="exam:create">
              <PlanGate requiredModule="examManagement">
                <ExamManager />
              </PlanGate>
            </Protected>
          }
        />
        <Route
          path="/admin/exams/halls"
          element={
            <Protected requiredPermission="exam:create">
              <PlanGate requiredModule="examSeating">
                <ExamHallManager />
              </PlanGate>
            </Protected>
          }
        />
        <Route
          path="/admin/exams/seating"
          element={
            <Protected requiredPermission="exam:create">
              <PlanGate requiredModule="examSeating">
                <ExamSeatingEngine />
              </PlanGate>
            </Protected>
          }
        />
        <Route
          path="/exams/hall-ticket"
          element={
            <Protected>
              <PlanGate requiredModule="examSeating">
                <StudentHallTicket />
              </PlanGate>
            </Protected>
          }
        />
        <Route
          path="/exams/invigilator-scanner"
          element={
            <Protected requiredPermission="exam:grade">
              <PlanGate requiredModule="examSeating">
                <InvigilatorQRScanner />
              </PlanGate>
            </Protected>
          }
        />
        <Route
          path="/admin/exam-structure"
          element={
            <Protected requiredPermission="exam:update">
              <PlanGate requiredModule="examManagement">
                <ExamStructureConfig />
              </PlanGate>
            </Protected>
          }
        />
        <Route
          path="/admin/announcements"
          element={
            <Protected requiredRole="admin">
              <PlanGate requiredModule="alerts">
                <Announcements />
              </PlanGate>
            </Protected>
          }
        />
        <Route
          path="/admin/automated-notifications"
          element={
            <Protected requiredRole="admin">
              <PlanGate requiredModule="alerts">
                <AutomatedNotifications />
              </PlanGate>
            </Protected>
          }
        />
        <Route
          path="/exams/grades"
          element={
            <Protected>
              <PlanGate requiredModule="examManagement">
                <GradeManager role={role} userId={userId} />
              </PlanGate>
            </Protected>
          }
        />
        <Route
          path="/exams/results"
          element={
            <Protected>
              <PlanGate requiredModule="examManagement">
                <ResultsView role={role} userId={userId} />
              </PlanGate>
            </Protected>
          }
        />

        {/* Fee Management Routes */}
        <Route
          path="/admin/fees"
          element={
            <Protected requiredPermission="fee:collect">
              <PlanGate requiredModule="financeManagement">
                <FeeManager />
              </PlanGate>
            </Protected>
          }
        />
        <Route
          path="/fees"
          element={
            <Protected requiredRole={["student", "parent"]}>
              <PlanGate requiredModule="financeManagement">
                <FeePortal role={role} userId={userId} />
              </PlanGate>
            </Protected>
          }
        />
        <Route
          path="/admin/billing"
          element={
            <Protected requiredRole="admin">
              <Navigate to="/admin/settings" replace />
            </Protected>
          }
        />

        {/* Subjects Route - Available to all authenticated users */}
        <Route
          path="/subjects"
          element={
            <Protected>
              <SubjectList role={role} userId={userId} userName={userName} userEmail={userEmail} />
            </Protected>
          }
        />

        {/* Students Management Route - Permission-gated */}
        <Route
          path="/students"
          element={
            <Protected requiredPermission="students:read">
              <StudentsManager role={role} userId={userId} />
            </Protected>
          }
        />

        {/* Academic Structure Route - Basic plan+ gated */}
        <Route
          path="/admin/academic-structure"
          element={
            <Protected requiredPermission="students:write">
              <PlanGate requiredModule="academicStructure">
                <AcademicStructure />
              </PlanGate>
            </Protected>
          }
        />

        {/* Reports Route - Permission-gated */}
        <Route
          path="/reports"
          element={
            <Protected requiredPermission="reports:view">
              <ReportsManager role={role} userId={userId} />
            </Protected>
          }
        />

        {/* Static Uploads Pass-Through */}
        <Route path="/uploads/*" element={<UploadsPassThrough />} />

        {/* 404 Route */}
        <Route
          path="*"
          element={
            <div className="min-h-screen flex items-center justify-center bg-background">
              <div className="text-center p-8">
                <div className="text-9xl font-bold text-primary mb-4 opacity-20">
                  404
                </div>
                <h1 className="text-3xl font-bold text-ink mb-4">
                  Page Not Found
                </h1>
                <p className="text-lg text-ink-soft mb-6">
                  The page you're looking for doesn't exist.
                </p>
                <div className="space-x-4">
                  <button
                    onClick={() => window.history.back()}
                    className="px-6 py-2 border border-line text-ink-soft rounded-lg hover:bg-background transition-colors duration-200"
                  >
                    Go Back
                  </button>
                  <button
                    onClick={() =>
                      (window.location.href = isAuthenticated
                        ? "/dashboard"
                        : "/login")
                    }
                    className="px-6 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors duration-200"
                  >
                    {isAuthenticated ? "Go to Dashboard" : "Go to Login"}
                  </button>
                </div>
              </div>
            </div>
          }
        />
      </Routes>
      </Suspense>
    </Router>
        </PermissionsProvider>
        </JobProvider>
        </NotificationProvider>
        </DemoProvider>
        </UndoToastProvider>
        </ConfirmProvider>
        </ToastProvider>
            <PricingModal
              {...upgradeModal}
              currentPlanCode={localStorage.getItem("tenantPlan") || upgradeModal.context?.currentPlan || "basic"}
              onClose={() => setUpgradeModal({ isOpen: false, context: null })}
            />
            <Suspense fallback={null}>
              <MaintenanceMode />
            </Suspense>
            </ThemeProvider>
            </AuthContext.Provider>
            </ErrorBoundary>
      );
};

export default App;
