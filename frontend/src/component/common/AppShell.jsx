import React, { useState, useEffect, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Users,
  BookMarked,
  Calendar,
  Settings,
  Upload,
  UserCog,
  BookOpen,
  Building2,
  LifeBuoy,
  Package,
  FileText,
  DollarSign,
  ClipboardCheck,
  PenSquare,
  Ticket,
  LayoutDashboard,
  Network,
  Megaphone,
  Bell,
  Award,
  Activity,
  Camera,
  UserCheck,
  Grid,
  Scan,
  CalendarDays,
  Sparkles,
  UserPlus,
  FolderGit2,
  CreditCard,
  ShieldCheck,
  Globe,
  ArrowUpRight,
  Palette,
} from 'lucide-react';

import api from '../../utils/api';
import { usePermissions } from '../../contexts/PermissionsContext';
import { clearTenantFaceCache } from '../../utils/idbStorage';
import { purgeServiceWorkerData } from '../../serviceWorkerRegistration';
import { initOfflineSync, onSyncEvent } from '../../utils/offlineSync';
import {
  fetchTenantInfo as fetchTenantInfoService,
  fetchTenantUsage as fetchTenantUsageService,
  getCachedTenantBranding,
} from '../../utils/tenantService';

import { useSidebarState } from '../../hooks/useSidebarState';
import SkipLink from './SkipLink';
import Sidebar from './Sidebar';
import Topbar from './Topbar';
import CommandPalette from './CommandPalette';
import KeyboardShortcutsModal from './KeyboardShortcutsModal';
import DemoBanner from './DemoBanner';
import TrialBanner from './TrialBanner';
import SurveyModal from './SurveyModal';
import { BackgroundActivityDock } from './ui';

export const roleNav = {
  super_admin: [
    { group: 'Platform', items: [
      { to: '/super-admin/dashboard', label: 'Dashboard', icon: LayoutDashboard, keywords: ['overview', 'metrics', 'stats'] },
      { to: '/super-admin/tenants', label: 'Tenants', icon: Building2, keywords: ['campuses', 'colleges', 'institutions'] },
      { to: '/super-admin/leads', label: 'Inbound Inquiries', icon: Ticket, keywords: ['demo', 'prospects', 'contacts'] },
      { to: '/super-admin/plans', label: 'Plans & Pricing', icon: Package, keywords: ['subscriptions', 'tiers', 'limits'] },
      { to: '/super-admin/support', label: 'Support Desk', icon: LifeBuoy, keywords: ['help', 'tickets', 'issues'] },
      { to: '/super-admin/monitoring', label: 'System Logs', icon: Activity, keywords: ['audit', 'health', 'server'] },
    ]},
  ],
  admin: [
    { group: 'Academic Ops', items: [
      { to: '/dashboard', label: 'Overview', icon: LayoutDashboard, keywords: ['home', 'kpi', 'telemetry', 'analytics'] },
      { to: '/admin/academic-structure', label: 'Academic Structure', icon: Network, module: 'academicStructure', keywords: ['departments', 'programs', 'degrees', 'branches'] },
      { to: '/admin/manage-subjects', label: 'Courses & Syllabi', icon: BookMarked, keywords: ['subjects', 'curriculum', 'credits'] },
      { to: '/admin/assign-subjects', label: 'Assign Faculty', icon: BookOpen, keywords: ['workload', 'allocation', 'professors'] },
      { to: '/admin/timetable', label: 'Timetable Matrix', icon: Calendar, module: 'timetable', keywords: ['schedule', 'periods', 'routine', 'clashes'] },
      { to: '/calendar', label: 'Academic Calendar', icon: CalendarDays, keywords: ['holidays', 'events', 'terms', 'semesters'] },
    ]},
    { group: 'People & Rosters', items: [
      { to: '/students', label: 'Student Roster', icon: Users, permission: 'students:read', keywords: ['scholars', 'roll number', 'directory', 'face'] },
      { to: '/admin/manage-teachers', label: 'Faculty Directory', icon: Users, keywords: ['professors', 'staff', 'instructors'] },
      { to: '/admin/admissions', label: 'Admissions Desk', icon: UserPlus, keywords: ['intake', 'applications', 'leads', 'candidates'] },
      { to: '/admin/identity', label: 'Institutional Accounts', icon: ShieldCheck, keywords: ['sso', 'email', 'provisioning', 'google workspace'] },
      { to: '/admin/roles', label: 'Roles & RBAC', icon: UserCog, module: 'customRoles', keywords: ['permissions', 'access control', 'hod', 'dean'] },
      { to: '/admin/events', label: 'Campus Events', icon: Sparkles, module: 'campusEvents', keywords: ['fest', 'seminar', 'symposium', 'conference'] },
    ]},
    { group: 'Exams & Seating', items: [
      { to: '/admin/exams', label: 'Exam Master', icon: FileText, module: 'examManagement', keywords: ['midterm', 'finals', 'assessment', 'papers'] },
      { to: '/admin/exams/halls', label: 'Exam Halls', icon: Building2, module: 'examSeating', keywords: ['rooms', 'blocks', 'capacity', 'benches'] },
      { to: '/admin/exams/seating', label: 'Seating Engine', icon: Grid, module: 'examSeating', keywords: ['generator', 'anti-cheat', 'allocation', 'matrix'] },
      { to: '/exams/grades', label: 'Grade Registry', icon: ClipboardCheck, module: 'examManagement', keywords: ['marks', 'scores', 'gpa', 'transcript'] },
      { to: '/exams', label: 'Exam Schedule', icon: Calendar, module: 'examManagement', keywords: ['datesheet', 'timetable', 'shifts'] },
    ]},
    { group: 'Finance & Staff', items: [
      { to: '/admin/fees', label: 'Fees & Invoicing', icon: DollarSign, module: 'financeManagement', keywords: ['dues', 'payments', 'tuition', 'receipts'] },
      { to: '/admin/payroll', label: 'Staff Payroll', icon: CreditCard, module: 'hrManagement', keywords: ['salaries', 'disbursements', 'slips', 'compensation'] },
      { to: '/admin/leaves', label: 'Leave Management', icon: CalendarDays, keywords: ['approvals', 'faculty requests', 'vacation', 'sick'] },
    ]},
    { group: 'Institutional Health', items: [
      { to: '/attendance-history', label: 'Live Attendance Stream', icon: ClipboardCheck, keywords: ['biometric', 'logs', 'defaulters', 'turnstile'] },
      { to: '/campus-access/scanner', label: 'Gate Turnstile Terminal', icon: Scan, module: 'campusAccess', keywords: ['turnstile', 'gate pass', 'ingress', 'qr scan', 'security', 'kiosk'] },
      { to: '/campus-access/ledger', label: 'Gate Turnstile Audit Ledger', icon: Activity, module: 'campusAccess', permission: 'campus_access:manage', keywords: ['gate pass', 'turnstile', 'ingress', 'audit', 'ledger'] },
      { to: '/mentor/cohort', label: 'Section Mentorship Console', icon: UserCheck, keywords: ['mentor', 'truancy', 'photo approval', 'cohort'] },
      { to: '/reports', label: 'Reports & UGC Audits', icon: Activity, permission: 'reports:view', keywords: ['compliance', 'export', 'defaulter radar', 'csv'] },
      { to: '/admin/accreditation', label: 'NAAC / NIRF Console', icon: Award, keywords: ['ranking', 'criteria', 'iqac', 'autonomous'] },
      { to: '/admin/automated-notifications', label: 'Automated Alerts', icon: Bell, module: 'alerts', keywords: ['sms', 'whatsapp', 'triggers', 'defaulter notice'] },
    ]},
    { group: 'Portal & System', items: [
      { to: '/portal', label: 'Public Portal & CMS', icon: Globe, module: 'portalCMS', keywords: ['landing page', 'website', 'branding', 'canvas'] },
      { to: '/admin/announcements', label: 'Announcements', icon: Megaphone, module: 'alerts', keywords: ['circulars', 'notices', 'bulletin'] },
      { to: '/admin/upload-enrollments', label: 'Bulk Enrollments', icon: Upload, module: 'bulkOperations', keywords: ['import csv', 'excel', 'batch add'] },
      { to: '/admin/library', label: 'Library Catalog', icon: BookOpen, module: 'libraryManagement', keywords: ['books', 'rfid', 'circulation', 'isbn'] },
      { to: '/admin/lms', label: 'Course Hub (LMS)', icon: FolderGit2, module: 'lms', keywords: ['assignments', 'notes', 'syllabus', 'materials'] },
      { to: '/admin/settings', label: 'System Settings', icon: Settings, keywords: ['branding', 'tenant', 'configurations', 'threshold'] },
      { to: '/admin/migration', label: 'ERP Migration', icon: ArrowUpRight, module: 'erpMigration', keywords: ['import', 'fedena', 'quickschool', 'csv', 'migrate'] },
      { to: '/admin/sla', label: 'SLA & Reliability', icon: ShieldCheck, module: 'slaMonitoring', keywords: ['contract', 'uptime', 'outage', 'ledger', 'credits'] },
      { to: '/admin/white-label', label: 'White-Label Setup', icon: Palette, module: 'whiteLabel', keywords: ['reseller', 'domain', 'vanity', 'whitelabel'] },
      { to: '/admin/support', label: 'Helpdesk & Support', icon: LifeBuoy, keywords: ['tickets', 'contact', 'troubleshoot'] },
    ]},
  ],
  teacher: [
    { group: 'Teaching Ops', items: [
      { to: '/dashboard', label: 'Faculty Dashboard', icon: LayoutDashboard, keywords: ['home', 'today', 'quick launch', 'schedule'] },
      { to: '/attendance', label: 'Mark Attendance', icon: PenSquare, permission: 'attendance:write', keywords: ['register', 'roll call', 'present', 'absent'] },
      { to: '/attendance-overview', label: 'Daily Register', icon: ClipboardCheck, permission: 'attendance:read', keywords: ['summary', 'day sheet', 'status'] },
      { to: '/attendance-history', label: 'Attendance History', icon: ClipboardCheck, permission: 'attendance:history_all', keywords: ['past logs', 'records', 'audit'] },
      { to: '/face-attendance', label: 'Face Biometric Scanner', icon: Camera, module: 'biometricAttendance', keywords: ['camera', 'facial recognition', 'ai'] },
      { to: '/face-registration', label: 'Face Registration', icon: UserCheck, module: 'biometricAttendance', keywords: ['enroll', 'vector', 'capture'] },
    ]},
    { group: 'Schedule & Courses', items: [
      { to: '/timetable', label: 'My Timetable', icon: Calendar, module: 'timetable', permission: 'timetable:read', keywords: ['routine', 'classes', 'periods'] },
      { to: '/calendar', label: 'Academic Calendar', icon: CalendarDays, keywords: ['holidays', 'terms', 'events'] },
      { to: '/teacher/subjects', label: 'My Assigned Subjects', icon: BookMarked, permission: 'subjects:read', keywords: ['courses', 'syllabus', 'students'] },
      { to: '/admin/manage-subjects', label: 'Manage Subjects', icon: BookMarked, permission: 'subjects:write', keywords: ['curriculum'] },
      { to: '/admin/timetable', label: 'Timetable Manager', icon: Calendar, module: 'timetable', permission: 'timetable:write', keywords: ['department schedule'] },
      { to: '/lms', label: 'Course Hub (LMS)', icon: FolderGit2, keywords: ['notes', 'assignments', 'materials'] },
      { to: '/library', label: 'Library Catalog', icon: BookOpen, keywords: ['books', 'search', 'borrow'] },
    ]},
    { group: 'Exams & Invigilation', items: [
      { to: '/exams/invigilator-scanner', label: 'Invigilator Scanner', icon: Scan, module: 'examSeating', permission: 'exam:grade', keywords: ['qr scan', 'hall attendance', 'verify'] },
      { to: '/exams', label: 'Exam Schedule', icon: FileText, module: 'examManagement', permission: 'exam:read', keywords: ['datesheet', 'supervision'] },
      { to: '/exams/grades', label: 'Grade Entry & Registry', icon: ClipboardCheck, module: 'examManagement', permission: 'exam:grade', keywords: ['marks', 'internal assessment', 'results'] },
      { to: '/admin/exams', label: 'Exam Manager', icon: FileText, module: 'examManagement', permission: 'exam:create', keywords: ['controller of exams'] },
      { to: '/admin/exams/halls', label: 'Exam Halls', icon: Building2, module: 'examSeating', permission: 'exam:create', keywords: ['seating blocks'] },
      { to: '/admin/exams/seating', label: 'Seating Engine', icon: Grid, module: 'examSeating', permission: 'exam:create', keywords: ['anti cheat'] },
    ]},
    { group: 'Students & Leaves', items: [
      { to: '/students', label: 'Student Directory', icon: Users, permission: 'students:read', keywords: ['profiles', 'defaulters', 'contact'] },
      { to: '/mentor/cohort', label: 'Section Mentorship & Truancy', icon: UserCheck, keywords: ['mentor', 'truancy', 'photo approval', 'cohort', 'leaves'] },
      { to: '/teacher/leaves', label: 'Leave Portal', icon: CalendarDays, keywords: ['apply leave', 'casual', 'earned', 'medical'] },
      { to: '/admin/leaves', label: 'Faculty Leaves Review', icon: CalendarDays, permission: ['leaves:faculty_manage', 'leaves:manage', 'leaves:faculty_approve'], keywords: ['hod approval', 'sanction'] },
      { to: '/reports', label: 'Attendance Reports', icon: Activity, permission: 'reports:view', keywords: ['defaulter radar', 'ugc audit'] },
      { to: '/admin/fees', label: 'Fee Collection', icon: DollarSign, module: 'financeManagement', permission: 'fee:collect', keywords: ['counter', 'receipt'] },
    ]},
    { group: 'Campus & Alerts', items: [
      { to: '/teacher/alerts', label: 'Announcements', icon: Megaphone, module: 'alerts', keywords: ['broadcasts', 'circulars'] },
      { to: '/events', label: 'Campus Events', icon: Sparkles, keywords: ['symposium', 'workshops'] },
      { to: '/events/scanner', label: 'Gate Scanner', icon: Scan, permission: 'events:scan', keywords: ['entry qr', 'wristband'] },
    ]},
  ],
  student: [
    { group: 'Academic Desk', items: [
      { to: '/dashboard', label: 'Student Dashboard', icon: LayoutDashboard, keywords: ['home', 'ugc gauge', 'digital id', 'agenda'] },
      { to: '/timetable', label: 'Timetable Matrix', icon: Calendar, module: 'timetable', permission: 'timetable:read', keywords: ['classes today', 'schedule'] },
      { to: '/student/subjects', label: 'Enrolled Subjects', icon: BookMarked, permission: 'subjects:read', keywords: ['courses', 'professors', 'syllabus'] },
      { to: '/calendar', label: 'Academic Calendar', icon: CalendarDays, keywords: ['holidays', 'exams', 'events'] },
      { to: '/attendance-history', label: 'Attendance Ledger', icon: ClipboardCheck, keywords: ['percentages', '75% margin', 'bunk safe'] },
    ]},
    { group: 'Exams & Records', items: [
      { to: '/exams/hall-ticket', label: 'Admit Card (Hall Ticket)', icon: Award, module: 'examSeating', permission: 'exam:read', keywords: ['desk number', 'hall barcode', 'seat'] },
      { to: '/exams', label: 'Exam Schedule', icon: FileText, module: 'examManagement', permission: 'exam:read', keywords: ['datesheet', 'timings'] },
      { to: '/exams/results', label: 'Grade Card & Results', icon: Award, module: 'examManagement', permission: 'exam:read', keywords: ['sgpa', 'cgpa', 'marks'] },
    ]},
    { group: 'Campus Life', items: [
      { to: '/leaves', label: 'Apply Leave', icon: CalendarDays, keywords: ['medical', 'duty leave', 'outstation'] },
      { to: '/events', label: 'Campus Events', icon: Sparkles, keywords: ['fest', 'registration', 'tickets'] },
      { to: '/student/library', label: 'Library Books', icon: BookOpen, keywords: ['issued', 'due dates', 'renew'] },
      { to: '/lms', label: 'Course Hub (LMS)', icon: FolderGit2, keywords: ['lecture notes', 'assignments', 'submissions'] },
    ]},
    { group: 'Finance & Support', items: [
      { to: '/fees', label: 'Fee Clearance & Dues', icon: DollarSign, module: 'financeManagement', permission: 'fee:read', keywords: ['receipts', 'online payment', 'dues'] },
      { to: '/student/announcements', label: 'Announcements', icon: Megaphone, module: 'alerts', keywords: ['notices', 'circulars'] },
      { to: '/tickets', label: 'Helpdesk Tickets', icon: Ticket, keywords: ['grievance', 'query', 'support'] },
    ]},
  ],
  parent: [
    { group: 'Ward Overview', items: [
      { to: '/dashboard', label: 'Dashboard & Check-In', icon: LayoutDashboard, keywords: ['ward overview', 'campus gate', 'pulse'] },
      { to: '/attendance-history', label: 'Attendance Stream', icon: ClipboardCheck, keywords: ['daily check-in', 'percentage', '75% status'] },
      { to: '/calendar', label: 'Academic Calendar', icon: CalendarDays, keywords: ['holidays', 'exam schedules'] },
    ]},
    { group: 'Academic Progress', items: [
      { to: '/exams/results', label: 'Exam Results & GPA', icon: Award, module: 'examManagement', permission: 'exam:read', keywords: ['grades', 'marksheet', 'progress'] },
    ]},
    { group: 'Finance & Care', items: [
      { to: '/fees', label: 'Fee Dues & Receipts', icon: DollarSign, module: 'financeManagement', permission: 'fee:read', keywords: ['tuition dues', 'receipt download'] },
    ]},
  ],
};

const roleLabels = {
  super_admin: 'Super Admin',
  admin: 'Administrator',
  teacher: 'Teacher',
  student: 'Student',
  parent: 'Parent',
};

const moduleLabels = {
  examManagement: 'Exam Management',
  examStructure: 'Exam Structure',
  examSeating: 'Exam Seating & Anti-Cheat',
  financeManagement: 'Fee Management',
  parentPortal: 'Parent Portal',
  timetable: 'Timetable Management',
  customRoles: 'Custom Roles & RBAC',
  bulkOperations: 'Bulk Operations & Import',
  academicStructure: 'Academic Structure',
  campusAccess: 'Campus Turnstile & Gate Terminal',
  campusEvents: 'Campus Events Management',
  libraryManagement: 'Smart Library Management',
  lms: 'Course Hub (LMS)',
  portalCMS: 'Public Portal & CMS Builder',
  hrManagement: 'Staff Payroll & HR Management',
  erpMigration: 'ERP Migration Wizard',
  slaMonitoring: 'SLA & Reliability Ledger',
  whiteLabel: 'White-Label Setup',
  alerts: 'Automated Alerts',
  reports: 'Reports & UGC Audits',
};

const isModuleActive = (modules, mod) => {
  if (!modules || !mod) return true;
  if (modules[mod] === true) return true;
  const snakeKey = mod.replace(/([A-Z])/g, "_$1").toLowerCase();
  const camelKey = mod.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
  if (modules[snakeKey] === true || modules[camelKey] === true) return true;
  if ((mod === 'biometricAttendance' || mod === 'faceAttendance') && (modules.biometricAttendance || modules.biometric_attendance || modules.faceAttendance || modules.face_attendance)) return true;
  return Boolean(modules[mod]);
};

/**
 * AppShell
 * Modern, accessible layout orchestrator coordinating sidebar, topbar, mobile bottom navigation, and command palette.
 */
export const AppShell = ({ role, userName, userId, onLogout, children }) => {
  const { can } = usePermissions();
  const location = useLocation();

  // Layout & Navigation State
  const [mobileOpen, setMobileOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const { collapsed, setCollapsed, toggleGroup, isGroupCollapsed } = useSidebarState(role);

  // Track recently visited routes for CommandPalette Recents
  useEffect(() => {
    const groupsForRole = roleNav[role] || [];
    const matchedRoute = groupsForRole
      .flatMap((g) => g.items || [])
      .find((item) => item.to === location.pathname);
    if (!matchedRoute) return;
    try {
      const stored = localStorage.getItem('attendease:recent-nav');
      const paths = stored ? JSON.parse(stored) : [];
      const next = [matchedRoute.to, ...paths.filter((p) => p !== matchedRoute.to)].slice(0, 10);
      localStorage.setItem('attendease:recent-nav', JSON.stringify(next));
    } catch {
      /* ignore */
    }
  }, [location.pathname, role]);

  // Global '?' Keyboard Shortcuts Cheatsheet trigger
  useEffect(() => {
    const handleShortcutKey = (e) => {
      if (e.key !== '?' || e.metaKey || e.ctrlKey || e.altKey || commandOpen) return;
      const target = e.target;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      e.preventDefault();
      setShortcutsOpen((prev) => !prev);
    };
    const handleOpenEvent = () => setShortcutsOpen(true);
    window.addEventListener('keydown', handleShortcutKey);
    window.addEventListener('attendease:open-shortcuts', handleOpenEvent);
    return () => {
      window.removeEventListener('keydown', handleShortcutKey);
      window.removeEventListener('attendease:open-shortcuts', handleOpenEvent);
    };
  }, [commandOpen]);

  // Tenant Branding & Modules
  const cachedBranding = role !== 'super_admin' ? getCachedTenantBranding() : null;
  const [planModules, setPlanModules] = useState(null);
  const [tenantName, setTenantName] = useState(cachedBranding?.name || 'AttendEase');
  const [tenantLogo, setTenantLogo] = useState(cachedBranding?.branding?.logo || null);
  const [tenantSubdomain, setTenantSubdomain] = useState(cachedBranding?.subdomain || null);
  const [tenantSubscription, setTenantSubscription] = useState(null);
  const [tenantId, setTenantId] = useState(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const [userAvatar, setUserAvatar] = useState(localStorage.getItem('userAvatar') || null);
  const [activeSurvey, setActiveSurvey] = useState(null);
  const [surveyOpen, setSurveyOpen] = useState(false);

  // Check if an active CSAT survey campaign is broadcast by campus administration
  useEffect(() => {
    let isMounted = true;
    const checkActiveSurvey = async () => {
      try {
        const res = await api.get('/surveys/active');
        if (isMounted && res.data?.success && res.data?.data) {
          const campaign = res.data.data;
          const isDismissed = localStorage.getItem(`attendease_survey_${campaign._id}_done`);
          if (!campaign.alreadySubmitted && !isDismissed) {
            setActiveSurvey(campaign);
            const timer = setTimeout(() => {
              if (isMounted) setSurveyOpen(true);
            }, 5000);
            return () => clearTimeout(timer);
          }
        }
      } catch (err) {
        // Non-critical background survey check
      }
    };

    if (role && role !== 'super_admin') {
      checkActiveSurvey();
    }
    return () => {
      isMounted = false;
    };
  }, [role]);

  const handleCloseSurvey = () => {
    if (activeSurvey?._id) {
      localStorage.setItem(`attendease_survey_${activeSurvey._id}_done`, 'true');
    }
    localStorage.setItem('attendease_last_survey_prompt', Date.now().toString());
    setSurveyOpen(false);
  };

  // Keyboard shortcut for Cmd+K command palette
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Fetch Tenant Info & Subdomain Branding
  const fetchTenantInfo = useCallback(async () => {
    if (role === 'super_admin') {
      setTenantName('AttendEase');
      setTenantLogo(null);
      setTenantSubdomain(null);
      setTenantSubscription(null);
      setTenantId(null);
      const faviconLink = document.querySelector("link[rel='icon']");
      if (faviconLink) faviconLink.href = '/favicon.ico';
      return;
    }
    try {
      const [usageRes, infoRes] = await Promise.all([
        fetchTenantUsageService(),
        fetchTenantInfoService(),
      ]);
      if (usageRes.data?.data?.plan?.modules) {
        setPlanModules(usageRes.data.data.plan.modules);
      }
      const tenant = infoRes.data?.data?.tenant;
      if (tenant) {
        setTenantSubscription(tenant.subscription || null);
        setTenantId(tenant._id || null);
        setTenantName(tenant.name || 'AttendEase');
        setTenantLogo(tenant.branding?.logo || null);
        setTenantSubdomain(tenant.subdomain || null);
        if (tenant.subdomain) localStorage.setItem('tenantSubdomain', tenant.subdomain);
        if (tenant.branding?.favicon) {
          let faviconLink = document.querySelector("link[rel='icon']");
          if (!faviconLink) {
            faviconLink = document.createElement('link');
            faviconLink.rel = 'icon';
            document.head.appendChild(faviconLink);
          }
          faviconLink.href = tenant.branding.favicon;
        }
      }
    } catch {
      /* ignore */
    }
  }, [role]);

  useEffect(() => {
    fetchTenantInfo();
    const handleBranding = () => fetchTenantInfo();
    window.addEventListener('attendease:branding-updated', handleBranding);
    window.addEventListener('attendease:auth-changed', handleBranding);
    return () => {
      window.removeEventListener('attendease:branding-updated', handleBranding);
      window.removeEventListener('attendease:auth-changed', handleBranding);
    };
  }, [fetchTenantInfo]);

  // Sync avatar updates
  useEffect(() => {
    const handleAvatarUpdate = () => {
      setUserAvatar(localStorage.getItem('userAvatar') || null);
    };
    window.addEventListener('userAvatarUpdated', handleAvatarUpdate);

    const cachedAv = localStorage.getItem('userAvatar');
    if ((localStorage.getItem('userId') || localStorage.getItem('token')) && !cachedAv) {
      api.get('/users/profile')
        .then((res) => {
          const av = res.data?.data?.avatar;
          if (av) {
            setUserAvatar(av);
            localStorage.setItem('userAvatar', av);
          }
        })
        .catch(() => {});
    }

    return () => {
      window.removeEventListener('userAvatarUpdated', handleAvatarUpdate);
    };
  }, []);

  // Offline Sync Initializer
  useEffect(() => {
    initOfflineSync().catch(() => {});

    const unsubscribe = onSyncEvent((event) => {
      if (event.type === 'SYNC_COMPLETE' && event.syncedCount > 0) {
        if (typeof window !== 'undefined' && window.notifyToast) {
          window.notifyToast(
            `✅ Auto-synced ${event.syncedCount} offline attendance record(s) successfully!`,
            'success',
            4000
          );
        }
      }
    });

    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, []);

  const handleLogout = () => {
    const currentTenantId = localStorage.getItem('tenantId');
    if (currentTenantId) {
      clearTenantFaceCache(currentTenantId).catch(() => {});
    }
    purgeServiceWorkerData().catch(() => {});
    if (onLogout) onLogout();
  };

  const handleCopyLoginLink = () => {
    if (!tenantSubdomain) return;
    navigator.clipboard?.writeText(`${window.location.origin}/login/${tenantSubdomain}`);
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 2000);
  };

  const groups = roleNav[role] || [];
  const displayName = userName || localStorage.getItem('userName') || 'Account';
  const roleLabel = roleLabels[role] || role;

  return (
    <div className="min-h-screen bg-background text-ink flex flex-col lg:flex-row">
      <SkipLink targetId="main-content" />

      {/* Responsive Sidebar (Desktop Collapse & Mobile Drawer) */}
      <Sidebar
        role={role}
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
        tenantName={tenantName}
        tenantLogo={tenantLogo}
        tenantSubdomain={tenantSubdomain}
        linkCopied={linkCopied}
        onCopyLoginLink={handleCopyLoginLink}
        groups={groups}
        planModules={planModules}
        isModuleActive={isModuleActive}
        moduleLabels={moduleLabels}
        can={can}
        isGroupCollapsed={isGroupCollapsed}
        onToggleGroup={toggleGroup}
        onLogout={handleLogout}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        <DemoBanner />
        <TrialBanner
          subscription={tenantSubscription}
          tenantId={tenantId}
          onRefresh={fetchTenantInfo}
          role={role}
        />
        <Topbar
          onMenuClick={() => setMobileOpen(true)}
          onCollapseClick={() => setCollapsed((prev) => !prev)}
          collapsed={collapsed}
          onCommandClick={() => setCommandOpen(true)}
          displayName={displayName}
          userAvatar={userAvatar}
          role={role}
          roleLabel={roleLabel}
          onLogout={handleLogout}
          groups={groups}
        />

        {/* Dynamic Page Content */}
        <main
          id="main-content"
          className="flex-1 px-4 sm:px-6 lg:px-8 py-6 w-full mx-auto pb-8 outline-none"
          tabIndex={-1}
        >
          {children}
        </main>
      </div>

      {/* Long-running Background Task & Progress Dock */}
      <BackgroundActivityDock />

      {/* Accessible Command Palette (Cmd+K) */}
      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        groups={groups}
      />

      {/* Keyboard Shortcuts Cheatsheet (?) */}
      <KeyboardShortcutsModal
        isOpen={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />

      {/* Institutional In-App Feedback & CSAT Survey Modal */}
      <SurveyModal
        isOpen={surveyOpen}
        onClose={handleCloseSurvey}
        surveyId={activeSurvey?._id}
        category={activeSurvey?.category || "campus_experience"}
        title={activeSurvey?.title || "Help us improve your campus experience"}
        subtitle={activeSurvey?.subtitle || "Share quick feedback on your daily attendance, lectures, and portals."}
        metadata={{ role, tenantId, surveyCampaignId: activeSurvey?._id }}
      />
    </div>
  );
};

export default AppShell;
