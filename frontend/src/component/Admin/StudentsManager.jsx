import React, { useState, useEffect, useCallback, useMemo } from "react";
import { Users, Plus, Edit, Search, AlertCircle, Check, Save, GraduationCap, Filter, RotateCcw, Mail, Phone, ShieldCheck, ScanFace, Clock, Sparkles, Send, ChevronLeft, ChevronRight, Download, X } from "lucide-react";
import api from "../../utils/api";
import Modal from "../common/ui/Modal";
import Button from "../common/ui/Button";
import Card from "../common/ui/Card";
import Badge from "../common/ui/Badge";
import DashboardHeader from "../common/ui/DashboardHeader";
import EmptyState from "../common/ui/EmptyState";
import DataGrid from "../common/ui/DataGrid";
import Drawer from "../common/ui/Drawer";
import Input, { Select } from "../common/ui/Input";
import Skeleton from "../common/ui/Skeleton";
import { usePermissions } from "../../contexts/PermissionsContext";

const formatBranch = (branch) => {
  if (!branch) return "";
  if (typeof branch === "object") return branch.code || branch.name || "";
  const str = String(branch).trim();
  if (str.startsWith("{") || str.includes("name:") || str.includes('"name":')) {
    const codeMatch = str.match(/code[:=]\s*['"]?([^,'"}]+)/i);
    if (codeMatch && codeMatch[1]) return codeMatch[1].trim();
    const nameMatch = str.match(/name[:=]\s*['"]?([^,'"}]+)/i);
    if (nameMatch && nameMatch[1]) return nameMatch[1].trim();
  }
  return str;
};

const StudentsManager = ({ role }) => {
  const { can } = usePermissions();
  const canWrite = can("students:write");
  const isTeacher = role === "teacher";
  const [students, setStudents] = useState([]);
  const [sections, setSections] = useState([]);
  const [selectedSection, setSelectedSection] = useState("");
  const [courses, setCourses] = useState([]);
  const [selectedCourse, setSelectedCourse] = useState("");
  const [selectedBranch, setSelectedBranch] = useState("");
  const [selectedSemester, setSelectedSemester] = useState("");
  const [search, setSearch] = useState(() =>
    typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("search") || "" : ""
  );

  useEffect(() => {
    const syncSearchParam = () => {
      const q = new URLSearchParams(window.location.search).get("search");
      if (q !== null) setSearch(q);
    };
    window.addEventListener("popstate", syncSearchParam);
    window.addEventListener("attendease:student-search", syncSearchParam);
    return () => {
      window.removeEventListener("popstate", syncSearchParam);
      window.removeEventListener("attendease:student-search", syncSearchParam);
    };
  }, []);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    name: "", email: "", rollNo: "", section: "", phone: "", parentName: "", parentPhone: "", parentEmail: "",
    courseId: "", branch: "", semester: 1, admissionYear: new Date().getFullYear(),
  });

  // 360° Profile Detail Modal & Verification States
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [detailedData, setDetailedData] = useState(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [actionLoading, setActionLoading] = useState({});

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [pagination, setPagination] = useState({ page: 1, limit: 25, total: 0, pages: 1 });
  const [cohortType, setCohortType] = useState("all"); // 'all' | 'mentoring' | 'teaching'
  const [cohortStats, setCohortStats] = useState({ all: 0, mentoring: 0, teaching: 0 });
  const [isTeacherScoped, setIsTeacherScoped] = useState(false);
  const [allowedSemesters, setAllowedSemesters] = useState([]);

  // Compute branches available for the selected course filter
  const filterSelectedCourseObj = useMemo(() => {
    return courses.find((c) => String(c._id) === String(selectedCourse));
  }, [courses, selectedCourse]);

  const filterBranchOptions = useMemo(() => {
    return filterSelectedCourseObj?.branches?.filter((b) => b.isActive !== false) || [];
  }, [filterSelectedCourseObj]);

  const fetchSections = useCallback(async () => {
    try {
      const res = await api.get("/admin/active-sections");
      const secList = res.data?.data || res.data?.sections || [];
      if (Array.isArray(secList) && secList.length > 0) {
        setSections(secList.sort());
      }
    } catch (err) {
      // Fallback
    }
  }, []);

  const fetchCourses = useCallback(async () => {
    try {
      const res = await api.get("/academic/courses");
      setCourses(res.data?.data || []);
    } catch (err) {
      // Course structure may be empty/not configured — ignore silently
    }
  }, []);

  const fetchStudents = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({ page: String(page), limit: String(limit) });
      if (selectedSection) params.set("section", selectedSection);
      if (selectedCourse) params.set("courseId", selectedCourse);
      if (selectedBranch) params.set("branch", selectedBranch);
      if (selectedSemester) params.set("semester", selectedSemester);
      if (search) params.set("search", search);
      if (isTeacher) params.set("cohortType", cohortType);

      const res = await api.get(`/attendance/admin/students?${params}`);
      const data = res.data.data || [];
      setStudents(data);
      if (res.data.pagination) {
        setPagination(res.data.pagination);
      }
      if (res.data.cohortStats) {
        setCohortStats(res.data.cohortStats);
      }
      if (typeof res.data.isTeacherScoped === "boolean") {
        setIsTeacherScoped(res.data.isTeacherScoped);
      }
      if (res.data.filterOptions) {
        if (Array.isArray(res.data.filterOptions.courses) && res.data.filterOptions.courses.length > 0) {
          setCourses(res.data.filterOptions.courses);
        }
        if (Array.isArray(res.data.filterOptions.sections) && res.data.filterOptions.sections.length > 0) {
          setSections(res.data.filterOptions.sections);
        }
        if (Array.isArray(res.data.filterOptions.semesters) && res.data.filterOptions.semesters.length > 0) {
          setAllowedSemesters(res.data.filterOptions.semesters);
        }
      } else if (sections.length === 0) {
        setSections(prev => {
          const combined = new Set([...prev, ...data.map(s => s.section).filter(Boolean)]);
          return Array.from(combined).sort();
        });
      }
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load students");
    } finally {
      setLoading(false);
    }
  }, [page, limit, selectedSection, selectedCourse, selectedBranch, selectedSemester, search, isTeacher, cohortType, sections.length]);

  useEffect(() => {
    setPage(1);
  }, [selectedSection, selectedCourse, selectedBranch, selectedSemester, search, cohortType]);

  const hasActiveFilters = Boolean(
    search || selectedSection || selectedCourse || selectedBranch || selectedSemester
  );

  const handleClearFilters = () => {
    setSearch("");
    setSelectedSection("");
    setSelectedCourse("");
    setSelectedBranch("");
    setSelectedSemester("");
    setPage(1);
  };

  useEffect(() => {
    fetchStudents();
    if (!isTeacher) {
      fetchCourses();
      fetchSections();
    }
  }, [fetchStudents, fetchCourses, fetchSections, isTeacher]);

  useEffect(() => {
    if (error || success) {
      const t = setTimeout(() => { setError(null); setSuccess(null); }, 4000);
      return () => clearTimeout(t);
    }
  }, [error, success]);

  const openCreate = () => {
    setEditing(null);
    setFormData({
      name: "", email: "", rollNo: "", section: selectedSection, phone: "",
      parentName: "", parentPhone: "", parentEmail: "",
      courseId: "", branch: "", semester: 1, admissionYear: new Date().getFullYear(),
    });
    setShowForm(true);
  };

  const openEdit = (s) => {
    setEditing(s);
    setFormData({
      name: s.name || "",
      email: s.email || "",
      rollNo: s.rollNo || "",
      section: s.section || "",
      phone: s.phone || "",
      parentName: s.parentName || "",
      parentPhone: s.parentPhone || "",
      parentEmail: s.parentEmail || "",
      courseId: s.courseId?._id || s.courseId || "",
      branch: s.branch || "",
      semester: s.semester || 1,
      admissionYear: s.admissionYear || new Date().getFullYear(),
    });
    setShowForm(true);
  };

  const formSelectedCourse = courses.find((c) => String(c._id) === String(formData.courseId));
  const branchOptions = formSelectedCourse?.branches?.filter((b) => b.isActive !== false) || [];

  const handleCourseChange = (courseId) => {
    setFormData((p) => ({ ...p, courseId, branch: "" }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name || !formData.email || !formData.rollNo || !formData.section) {
      setError("Fill all required fields"); return;
    }
    if (courses.length > 0 && !formData.courseId) {
      setError("Please select a course for the student"); return;
    }
    try {
      setSubmitting(true);
      if (editing) {
        const studentId = editing._id || editing.id;
        if (!studentId) {
          throw new Error("Missing student identifier for update");
        }
        await api.put(`/students/${studentId}`, formData);
        setSuccess("Student updated successfully");
      } else {
        await api.post('/students', formData);
        setSuccess("Student enrolled successfully");
      }
      setShowForm(false);
      fetchStudents();
    } catch (err) {
      setError(err.response?.data?.message || err.message || "Failed to save student");
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenDetails = async (s) => {
    setSelectedStudent(s);
    setLoadingDetails(true);
    setDetailedData(null);
    try {
      const studentId = s._id || s.id;
      const res = await api.get(`/students/${studentId}/detailed`);
      if (res.data?.success) {
        setDetailedData(res.data.data);
      } else {
        setDetailedData(s);
      }
    } catch (err) {
      setDetailedData(s);
    } finally {
      setLoadingDetails(false);
    }
  };

  const handleOverrideVerification = async (target, currentStatus) => {
    if (!detailedData) return;
    const studentId = detailedData._id || detailedData.id;
    const newStatus = !currentStatus;
    try {
      setActionLoading((p) => ({ ...p, [`override_${target}`]: true }));
      const res = await api.patch(`/students/${studentId}/override-verification`, {
        target,
        verified: newStatus,
      });
      if (res.data?.success) {
        setSuccess(res.data.message);
        setDetailedData((prev) => ({
          ...prev,
          ...(target === 'student' ? { emailVerified: newStatus } : { parentEmailVerified: newStatus }),
        }));
        setStudents((prev) =>
          prev.map((item) =>
            (item._id === studentId || item.id === studentId)
              ? { ...item, ...(target === 'student' ? { emailVerified: newStatus } : { parentEmailVerified: newStatus }) }
              : item
          )
        );
      }
    } catch (err) {
      setError(err.response?.data?.message || "Failed to override verification status");
    } finally {
      setActionLoading((p) => ({ ...p, [`override_${target}`]: false }));
    }
  };

  const handleResendVerification = async (target) => {
    if (!detailedData) return;
    const studentId = detailedData._id || detailedData.id;
    try {
      setActionLoading((p) => ({ ...p, [`resend_${target}`]: true }));
      const res = await api.post(`/students/${studentId}/resend-verification`, { target });
      if (res.data?.success) {
        setSuccess(res.data.message);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Failed to dispatch verification email");
    } finally {
      setActionLoading((p) => ({ ...p, [`resend_${target}`]: false }));
    }
  };

  const attendanceBadge = (s) => {
    const pct = s.attendance?.percentage;
    if (pct === undefined || pct === null) return <Badge tone="neutral" size="sm">—</Badge>;
    const tone = pct >= 75 ? "success" : pct >= 60 ? "warning" : "danger";
    return <Badge tone={tone} size="sm">{pct}%</Badge>;
  };

  const columns = [
    {
      key: "name",
      header: "Student Name",
      sortValue: (s) => (s.name || "").toLowerCase(),
      cell: (s) => (
        <button
          type="button"
          onClick={() => handleOpenDetails(s)}
          className="flex items-center gap-2.5 text-left group hover:opacity-90 transition-opacity cursor-pointer focus:outline-none"
          title="Click to view 360° student telemetry profile"
        >
          <div className="w-8 h-8 rounded-xl bg-primary/10 text-primary group-hover:bg-primary group-hover:text-white transition-colors font-bold text-xs flex items-center justify-center shrink-0 shadow-xs">
            {s.name?.charAt(0)?.toUpperCase()}
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <p className="font-bold text-ink text-xs group-hover:text-primary transition-colors underline-offset-2 group-hover:underline">
                {s.name}
              </p>
              {s.isMentored && (
                <span className="inline-flex items-center text-[9px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 rounded-full" title="You are the assigned mentor for this student">
                  Mentee
                </span>
              )}
              {s.isTaught && (
                <span className="inline-flex items-center text-[9px] font-bold text-status-success-text bg-status-success-bg border border-status-success-border px-1.5 py-0.5 rounded-full" title="Enrolled in your teaching subject">
                  Class
                </span>
              )}
              {s.emailVerified ? (
                <span className="inline-flex items-center text-[10px] text-status-success-text bg-status-success-bg border border-status-success-border px-1 rounded font-semibold" title="Email Verified">
                  ✓
                </span>
              ) : (
                <span className="inline-flex items-center text-[10px] text-status-warning-text bg-status-warning-bg border border-status-warning-border px-1 rounded font-semibold" title="Email Unverified">
                  !
                </span>
              )}
            </div>
            <p className="text-[11px] text-ink-soft">{s.email}</p>
          </div>
        </button>
      )
    },
    { key: "rollNo", header: "Roll No", sortValue: (s) => s.rollNo || "", cell: (s) => <span className="font-mono text-xs font-bold text-ink">{s.rollNo}</span> },
    {
      key: "section",
      header: "Section",
      sortValue: (s) => s.section || "",
      cell: (s) => (
        <span className="px-2 py-0.5 rounded-lg text-[11px] font-bold bg-primary/10 text-primary border border-primary/20">
          Section {s.section}
        </span>
      )
    },
    {
      key: "courseName",
      header: "Course / Branch",
      sortValue: (s) => (s.courseName || s.courseId?.name || "").toLowerCase(),
      cell: (s) => (
        <span className="text-xs text-ink-soft font-medium">
          {(s.courseName || s.courseId?.name || s.courseId?.code || "—")}{formatBranch(s.branch) ? ` / ${formatBranch(s.branch)}` : ""}
        </span>
      )
    },
    { key: "semester", header: "Semester", sortValue: (s) => Number(s.semester || 0), cell: (s) => s.semester ? <Badge tone="primary" size="sm">Sem {s.semester}</Badge> : <Badge tone="neutral" size="sm">—</Badge> },
    { key: "batch", header: "Batch", sortValue: (s) => Number(s.batch || s.admissionYear || 0), cell: (s) => <span className="text-xs text-ink-soft font-medium">{s.batch || s.admissionYear || "—"}</span> },
    { key: "attendance", header: "Attendance", sortValue: (s) => Number(s.attendance?.percentage ?? -1), cell: attendanceBadge },
    ...(canWrite ? [{
      header: "",
      cell: (s) => (
        <button
          onClick={() => openEdit(s)}
          className="p-1.5 hover:bg-background rounded-lg text-ink-soft hover:text-primary transition cursor-pointer"
          title="Edit student"
        >
          <Edit className="w-3.5 h-3.5" />
        </button>
      )
    }] : []),
  ];

  return (
    <div className="space-y-6 font-sans antialiased text-ink">
      <DashboardHeader
        greeting="Student Directory & Enrollment"
        badge={`${pagination.total || students.length} Students`}
        meta={isTeacherScoped ? "Viewing your assigned subject classes and mentored student cohorts" : "Managing student profiles, academic rosters, and attendance telemetry"}
        actions={
          canWrite ? (
            <Button
              variant="primary"
              size="sm"
              onClick={openCreate}
              leftIcon={Plus}
            >
              Enroll Student
            </Button>
          ) : null
        }
      />

      {error && (
        <div className="p-4 bg-status-error-bg border border-status-error-border rounded-2xl text-status-error-text text-xs font-semibold shadow-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-status-error-text" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="p-4 bg-status-success-bg border border-status-success-border rounded-2xl text-status-success-text text-xs font-semibold shadow-xs flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0 text-status-success-text" />
          <span>{success}</span>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="bg-surface rounded-2xl border border-line shadow-card p-4 space-y-3">
        {/* Cohort Scope Segmented Controls for Scoped Teachers */}
        {isTeacherScoped && (
          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-surface-container rounded-xl w-full sm:w-auto border border-line">
            <button
              type="button"
              onClick={() => setCohortType("all")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                cohortType === "all"
                  ? "bg-surface text-primary shadow-xs"
                  : "text-ink-soft hover:text-ink"
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>All My Students</span>
              <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-primary/10 text-primary font-bold">
                {cohortStats.all}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setCohortType("mentoring")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                cohortType === "mentoring"
                  ? "bg-surface text-primary shadow-xs"
                  : "text-ink-soft hover:text-ink"
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 text-primary" />
              <span>Mentored Cohort</span>
              <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-primary/10 text-primary font-bold">
                {cohortStats.mentoring}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setCohortType("teaching")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                cohortType === "teaching"
                  ? "bg-surface text-status-success-text shadow-xs"
                  : "text-ink-soft hover:text-ink"
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5 text-status-success-text" />
              <span>Teaching Classes</span>
              <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-emerald-500/10 text-status-success-text font-bold">
                {cohortStats.teaching}
              </span>
            </button>
          </div>
        )}

        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            {/* Search */}
            <div className="relative flex-1 min-w-[200px] sm:min-w-[240px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-ink-faint" />
              <input
                type="text"
                placeholder="Search by student name, roll no, email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-line bg-surface-subtle text-ink outline-none focus:bg-surface focus:ring-2 focus:ring-primary/20 transition-all font-medium"
              />
            </div>

            {/* Course Filter */}
            <div className="relative w-full sm:w-44">
              <select
                value={selectedCourse}
                onChange={(e) => {
                  setSelectedCourse(e.target.value);
                  setSelectedBranch("");
                }}
                className="w-full px-3 py-2 text-xs rounded-xl border border-line bg-surface-subtle text-ink outline-none focus:bg-surface focus:ring-2 focus:ring-primary/20 cursor-pointer font-semibold transition-all"
                title="Filter by Course"
              >
                <option value="">All Courses</option>
                {courses.map(c => (
                  <option key={c._id} value={c._id}>
                    {c.code || c.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Branch Filter */}
            <div className="relative w-full sm:w-36">
              <select
                value={selectedBranch}
                onChange={(e) => setSelectedBranch(e.target.value)}
                disabled={!selectedCourse || filterBranchOptions.length === 0}
                className="w-full px-3 py-2 text-xs rounded-xl border border-line bg-surface-subtle text-ink outline-none focus:bg-surface focus:ring-2 focus:ring-primary/20 cursor-pointer font-semibold transition-all disabled:opacity-50"
                title="Filter by Branch"
              >
                <option value="">
                  {!selectedCourse ? "All Branches" : filterBranchOptions.length === 0 ? "No Branches" : "All Branches"}
                </option>
                {filterBranchOptions.map((b, i) => (
                  <option key={b.code || b.name || i} value={b.code || b.name}>
                    {b.code || b.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Semester Filter */}
            <div className="relative w-full sm:w-32">
              <select
                value={selectedSemester}
                onChange={(e) => setSelectedSemester(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-line bg-surface-subtle text-ink outline-none focus:bg-surface focus:ring-2 focus:ring-primary/20 cursor-pointer font-semibold transition-all"
                title="Filter by Semester"
              >
                <option value="">All Semesters</option>
                {(allowedSemesters.length > 0 ? allowedSemesters : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]).map(sem => (
                  <option key={sem} value={sem}>
                    Semester {sem}
                  </option>
                ))}
              </select>
            </div>

            {/* Section Filter */}
            <div className="relative w-full sm:w-36">
              <select
                value={selectedSection}
                onChange={(e) => setSelectedSection(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-line bg-surface-subtle text-ink outline-none focus:bg-surface focus:ring-2 focus:ring-primary/20 cursor-pointer font-semibold transition-all"
                title="Filter by Section"
              >
                <option value="">{isTeacher ? "All Assigned Sections" : "All Sections"}</option>
                {sections.map(s => <option key={s} value={s}>Section {s}</option>)}
              </select>
            </div>

            {/* Reset Filters button */}
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="px-2.5 py-2 text-xs text-ink-soft hover:text-ink bg-surface-container hover:bg-surface-container-high rounded-xl transition flex items-center gap-1 cursor-pointer font-medium"
                title="Clear all active filters"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-3 self-end sm:self-center shrink-0">
            <div className="flex items-center gap-1.5 text-xs text-ink-soft">
              <span className="font-medium">Rows:</span>
              <select
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
                className="px-2 py-1 text-xs rounded-lg border border-line/50 bg-background text-ink outline-none cursor-pointer focus:ring-1 focus:ring-primary"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
                <option value={500}>500</option>
              </select>
            </div>
            <span className="text-xs text-ink-soft font-semibold">{pagination.total || students.length} students found</span>
          </div>
        </div>
      </div>

        {loading ? (
          <Card padding="lg" bordered><Skeleton rows={6} /></Card>
        ) : students.length === 0 ? (
          <EmptyState
            title={
              isTeacherScoped && cohortType === "mentoring" && cohortStats.mentoring === 0
                ? "No Mentored Cohort Assigned"
                : "No Students Found"
            }
            description={
              isTeacherScoped && cohortType === "mentoring" && cohortStats.mentoring === 0
                ? "Currently you are not assigned as a section mentor. Switch to 'Teaching Classes' or 'All My Students' to view your instructional rosters."
                : hasActiveFilters
                ? "No students matching your active search/filter criteria."
                : "No student records available."
            }
            icon={Users}
            action={canWrite ? <Button variant="primary" size="sm" onClick={openCreate} leftIcon={Plus}>Enroll Student</Button> : null}
          />
        ) : (
          <div className="space-y-3">
            {selectedIds.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-primary/10 border border-primary/25 text-xs">
                <span className="font-bold text-primary">
                  {selectedIds.length} student{selectedIds.length === 1 ? "" : "s"} selected
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    size="xs"
                    variant="primary"
                    leftIcon={Download}
                    onClick={() => {
                      const picked = students.filter((s) => selectedIds.includes(s._id || s.id || s.rollNo));
                      const headers = ["Name", "Email", "Roll No", "Section", "Course", "Branch", "Semester", "Batch", "Attendance %"];
                      const csvRows = [
                        headers.join(","),
                        ...picked.map((s) =>
                          [
                            `"${(s.name || "").replace(/"/g, '""')}"`,
                            `"${(s.email || "").replace(/"/g, '""')}"`,
                            `"${(s.rollNo || "").replace(/"/g, '""')}"`,
                            `"${(s.section || "").replace(/"/g, '""')}"`,
                            `"${(s.courseName || s.courseId?.name || "").replace(/"/g, '""')}"`,
                            `"${formatBranch(s.branch).replace(/"/g, '""')}"`,
                            s.semester || "",
                            s.batch || s.admissionYear || "",
                            s.attendance?.percentage ?? "",
                          ].join(",")
                        ),
                      ];
                      const blob = new Blob([csvRows.join("\n")], { type: "text/csv;charset=utf-8;" });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement("a");
                      a.href = url;
                      a.download = `students_selected_${new Date().toISOString().slice(0, 10)}.csv`;
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                  >
                    Export CSV
                  </Button>
                  <Button
                    size="xs"
                    variant="ghost"
                    leftIcon={X}
                    onClick={() => setSelectedIds([])}
                  >
                    Clear
                  </Button>
                </div>
              </div>
            )}
            <DataGrid
              columns={columns}
              data={students}
              rowKey={(s) => s._id || s.id || s.rollNo}
              pagination={pagination}
              onPageChange={setPage}
              stickyHeader
              striped
              sortable
              selectable
              selected={selectedIds}
              onSelectionChange={setSelectedIds}
              onRowClick={handleOpenDetails}
            />
          </div>
        )}

        {/* Student Form Modal */}
        <Modal isOpen={showForm} onClose={() => setShowForm(false)} title={editing ? "Edit Student Profile" : "Enroll New Student"} size="lg" error={error}>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid md:grid-cols-2 gap-3.5">
              <Input label="Full Name *" value={formData.name} onChange={e => setFormData(p => ({ ...p, name: e.target.value }))} required placeholder="e.g. Alex Johnson" />
              <Input label="Student Email *" type="email" value={formData.email} onChange={e => setFormData(p => ({ ...p, email: e.target.value }))} required placeholder="alex@campus.edu" />
              <Input label="Roll Number *" value={formData.rollNo} onChange={e => setFormData(p => ({ ...p, rollNo: e.target.value }))} required placeholder="e.g. CS2026-042" />
              <Input label="Section *" value={formData.section} onChange={e => setFormData(p => ({ ...p, section: e.target.value.toUpperCase() }))} required placeholder="A" />
            </div>

            <div className="grid md:grid-cols-3 gap-3">
              <div>
                <Select
                  label={courses.length > 0 ? "Course *" : "Course"}
                  value={formData.courseId}
                  onChange={e => handleCourseChange(e.target.value)}
                  required={courses.length > 0}
                >
                  <option value="">{courses.length > 0 ? "Select course *" : "No courses available"}</option>
                  {courses.map(c => <option key={c._id} value={c._id}>{c.name} ({c.code})</option>)}
                </Select>
              </div>
              <div>
                <Select label="Branch / Stream" value={formData.branch} onChange={e => setFormData(p => ({ ...p, branch: e.target.value }))} disabled={!formData.courseId || branchOptions.length === 0}>
                  <option value="">
                    {!formData.courseId ? "Select course first" : branchOptions.length === 0 ? "No branches" : "Select branch"}
                  </option>
                  {branchOptions.map((b, i) => (
                    <option key={b._id || b.name + i} value={b.name}>{b.name}{b.totalSemesters ? ` (${b.durationYears}y / ${b.totalSemesters}s)` : ""}</option>
                  ))}
                </Select>
              </div>
              <div>
                <Input label="Admission Year" type="number" min="2000" max="2100" value={formData.admissionYear} onChange={e => setFormData(p => ({ ...p, admissionYear: e.target.value }))} />
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-3.5 pt-2 border-t border-line/50">
              <Input label="Student Phone" value={formData.phone} onChange={e => setFormData(p => ({ ...p, phone: e.target.value }))} placeholder="+91 9876543210" />
              <Input label="Current Semester" type="number" min="1" max="16" value={formData.semester} onChange={e => setFormData(p => ({ ...p, semester: parseInt(e.target.value, 10) || 1 }))} />
              <Input label="Parent / Guardian Name" value={formData.parentName} onChange={e => setFormData(p => ({ ...p, parentName: e.target.value }))} placeholder="Parent name" />
              <Input label="Parent Phone" value={formData.parentPhone} onChange={e => setFormData(p => ({ ...p, parentPhone: e.target.value }))} placeholder="Parent contact" />
              <div className="md:col-span-2">
                <Input label="Parent / Guardian Email" type="email" value={formData.parentEmail} onChange={e => setFormData(p => ({ ...p, parentEmail: e.target.value }))} placeholder="guardian@example.com" />
              </div>
            </div>

            <div className="flex justify-end pt-3 gap-2.5 border-t border-line/50">
              <Button type="button" variant="subtle" size="sm" onClick={() => setShowForm(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" loading={submitting}>
                {editing ? "Update Profile" : "Save Enrollment"}
              </Button>
            </div>
          </form>
        </Modal>

        {/* 360° Student Profile Slide-Over Drawer with Prev/Next Stepping */}
        <Drawer
          open={!!selectedStudent}
          onClose={() => { setSelectedStudent(null); setDetailedData(null); }}
          side="right"
          size="lg"
          title="Student Academic Profile"
          subtitle={detailedData ? `${detailedData.name} • Roll: ${detailedData.rollNo || "—"} • Section ${detailedData.section || "—"}` : "Loading student profile..."}
          footer={(() => {
            const currentIdx = selectedStudent
              ? students.findIndex((s) => (s._id || s.id) === (selectedStudent._id || selectedStudent.id))
              : -1;
            const prevStudent = currentIdx > 0 ? students[currentIdx - 1] : null;
            const nextStudent = currentIdx >= 0 && currentIdx < students.length - 1 ? students[currentIdx + 1] : null;
            return (
              <div className="flex items-center justify-between w-full gap-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <Button
                    size="xs"
                    variant="outline"
                    leftIcon={ChevronLeft}
                    disabled={!prevStudent}
                    onClick={() => prevStudent && handleOpenDetails(prevStudent)}
                  >
                    Prev
                  </Button>
                  <Button
                    size="xs"
                    variant="outline"
                    rightIcon={ChevronRight}
                    disabled={!nextStudent}
                    onClick={() => nextStudent && handleOpenDetails(nextStudent)}
                  >
                    Next
                  </Button>
                </div>
                <div className="flex items-center gap-2">
                  {canWrite && detailedData && (
                    <Button
                      size="sm"
                      variant="outline"
                      leftIcon={Edit}
                      onClick={() => {
                        const current = detailedData;
                        setSelectedStudent(null);
                        setDetailedData(null);
                        openEdit(current);
                      }}
                    >
                      Edit Profile
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => { setSelectedStudent(null); setDetailedData(null); }}
                  >
                    Close
                  </Button>
                </div>
              </div>
            );
          })()}
        >
          {loadingDetails ? (
            <div className="py-8 space-y-4">
              <Skeleton rows={8} />
            </div>
          ) : detailedData ? (
            <div className="space-y-4">
              {/* Profile Identity Bar */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 rounded-xl bg-surface-subtle border border-line">
                <div className="flex items-center gap-3.5">
                  <div className="w-13 h-13 rounded-2xl bg-gradient-to-br from-primary/20 via-primary/10 to-secondary/20 text-primary border border-primary/30 flex items-center justify-center text-xl font-bold shadow-xs shrink-0">
                    {detailedData.name?.charAt(0)?.toUpperCase()}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-base font-bold text-ink">{detailedData.name}</h4>
                      <Badge tone={detailedData.isActive !== false ? "success" : "neutral"} size="sm">
                        {detailedData.isActive !== false ? "Active Student" : "Inactive"}
                      </Badge>
                      <Badge tone={detailedData.academicStatus === "graduated" ? "neutral" : "primary"} size="sm">
                        {detailedData.academicStatus ? detailedData.academicStatus.toUpperCase() : "ACTIVE"}
                      </Badge>
                    </div>
                    <p className="text-xs text-ink-soft mt-0.5">
                      Roll No: <span className="font-mono font-bold text-ink">{detailedData.rollNo || "—"}</span> • Section: <span className="font-bold text-ink">{detailedData.section || "—"}</span> • Enrolled Batch: <span className="font-semibold text-ink">{detailedData.batch || detailedData.admissionYear || "—"}</span>
                    </p>
                  </div>
                </div>

                <div className="text-left sm:text-right shrink-0">
                  <p className="text-[10px] uppercase tracking-wider text-ink-muted font-bold">Biometric Pass</p>
                  <div className="flex items-center gap-1.5 sm:justify-end mt-0.5">
                    <span className={`w-2 h-2 rounded-full ${detailedData.faceRegistered ? "bg-emerald-500 animate-pulse" : "bg-amber-400"}`} />
                    <span className="text-xs font-bold text-ink">
                      {detailedData.faceRegistered ? "Face Enrolled" : "Pending Enrollment"}
                    </span>
                  </div>
                </div>
              </div>

              {/* 4 Bento Cards */}
              <div className="grid md:grid-cols-2 gap-4">
                {/* Bento 1: Academic Cohort & Degree */}
                <Card padding="md" bordered className="space-y-3 bg-surface">
                  <div className="flex items-center justify-between pb-2 border-b border-line">
                    <div className="flex items-center gap-2 text-primary font-bold text-xs uppercase tracking-wider">
                      <GraduationCap className="w-4 h-4" />
                      <span>Academic Enrollment</span>
                    </div>
                    {detailedData.semester && (
                      <Badge tone="primary" size="sm">Semester {detailedData.semester}</Badge>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-[10px] text-ink-muted uppercase font-semibold">Course Program</span>
                      <p className="font-bold text-ink mt-0.5">{detailedData.courseName || detailedData.courseId?.name || "—"}</p>
                    </div>
                    <div>
                      <span className="text-[10px] text-ink-muted uppercase font-semibold">Branch / Stream</span>
                      <p className="font-bold text-ink mt-0.5">{formatBranch(detailedData.branch) || "Core"}</p>
                    </div>
                    <div>
                      <span className="text-[10px] text-ink-muted uppercase font-semibold">Total Semesters</span>
                      <p className="font-bold text-ink mt-0.5">{detailedData.totalSemesters || "—"}</p>
                    </div>
                    <div>
                      <span className="text-[10px] text-ink-muted uppercase font-semibold">Promotion Lock</span>
                      <p className="font-bold text-ink mt-0.5">{detailedData.holdPromotion ? "Locked (On Hold)" : "Standard Flow"}</p>
                    </div>
                  </div>
                </Card>

                {/* Bento 2: Biometric & AI Fast-Pass */}
                <Card padding="md" bordered className="space-y-3 bg-surface">
                  <div className="flex items-center justify-between pb-2 border-b border-line">
                    <div className="flex items-center gap-2 text-primary font-bold text-xs uppercase tracking-wider">
                      <ScanFace className="w-4 h-4" />
                      <span>Biometric & Kiosk Pass</span>
                    </div>
                    <Badge tone={detailedData.faceRegistered ? "success" : "warning"} size="sm">
                      {detailedData.faceRegistered ? "Active Fast-Pass" : "Awaiting Scan"}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-[10px] text-ink-muted uppercase font-semibold">Vector Embedding</span>
                      <p className="font-mono text-xs font-bold text-ink mt-0.5">
                        {detailedData.descriptorLength ? `${detailedData.descriptorLength}-D Float Vector` : "Not Enrolled"}
                      </p>
                    </div>
                    <div>
                      <span className="text-[10px] text-ink-muted uppercase font-semibold">Kiosk Terminal Status</span>
                      <p className="font-bold text-ink mt-0.5">
                        {detailedData.faceRegistered ? "Instant Recognition" : "ID Card / Manual Only"}
                      </p>
                    </div>
                    <div className="col-span-2 pt-1 text-[11px] text-ink-muted">
                      Face signature can be registered by the student in the Student Portal or at the Reception Kiosk.
                    </div>
                  </div>
                </Card>

                {/* Bento 3: Live Attendance Telemetry & UGC Margin */}
                <Card padding="md" bordered className="space-y-3 bg-surface">
                  <div className="flex items-center justify-between pb-2 border-b border-line">
                    <div className="flex items-center gap-2 text-primary font-bold text-xs uppercase tracking-wider">
                      <Clock className="w-4 h-4" />
                      <span>Attendance & UGC Margin</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] text-ink-muted uppercase font-semibold">Overall:</span>
                      {attendanceBadge(detailedData)}
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center py-1">
                    <div className="p-2 rounded-lg bg-surface-subtle border border-line">
                      <p className="text-[10px] uppercase font-bold text-ink-muted">Total</p>
                      <p className="text-base font-extrabold text-ink mt-0.5">{detailedData.attendance?.totalClasses || 0}</p>
                    </div>
                    <div className="p-2 rounded-lg bg-status-success-bg/70 border border-status-success-border">
                      <p className="text-[10px] uppercase font-bold text-status-success-text">Present</p>
                      <p className="text-base font-extrabold text-status-success-text mt-0.5">{detailedData.attendance?.presentCount || 0}</p>
                    </div>
                    <div className="p-2 rounded-lg bg-status-error-bg/70 border border-status-error-border">
                      <p className="text-[10px] uppercase font-bold text-status-error-text">Absent</p>
                      <p className="text-base font-extrabold text-status-error-text mt-0.5">{detailedData.attendance?.absentCount || 0}</p>
                    </div>
                  </div>

                  {/* UGC 75% Telemetry Banner */}
                  <div className={`p-2.5 rounded-xl border text-xs flex items-center gap-2.5 ${
                    detailedData.marginStatus === "surplus"
                      ? "bg-status-success-bg border-status-success-border text-status-success-text"
                      : "bg-status-warning-bg border-status-warning-border text-status-warning-text"
                  }`}>
                    <Sparkles className="w-4 h-4 shrink-0" />
                    <div className="flex-1 text-[11px]">
                      {detailedData.marginStatus === "surplus" ? (
                        <span><strong>UGC 75% Safety Buffer:</strong> Student can miss up to <strong>{detailedData.marginTo75} class(es)</strong> and stay compliant.</span>
                      ) : (
                        <span><strong>UGC 75% Deficit Alert:</strong> Student must attend next <strong>{detailedData.marginTo75} consecutive class(es)</strong> to recover 75%.</span>
                      )}
                    </div>
                  </div>
                </Card>

                {/* Bento 4: Communication Gateway & Email Verification */}
                <Card padding="md" bordered className="space-y-3 bg-surface">
                  <div className="flex items-center justify-between pb-2 border-b border-line">
                    <div className="flex items-center gap-2 text-primary font-bold text-xs uppercase tracking-wider">
                      <Mail className="w-4 h-4" />
                      <span>Email Gate & Cost Shield</span>
                    </div>
                    <Badge tone={detailedData.emailVerified ? "success" : "warning"} size="sm">
                      {detailedData.emailVerified ? "Verified Active" : "Suppression Active"}
                    </Badge>
                  </div>

                  <div className="p-2.5 rounded-xl bg-primary/5 border border-primary/20 text-[11px] text-ink-soft leading-relaxed flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                    <span>
                      <strong>Zero-Cost Gate:</strong> Outbound digests, escalation alerts, and circulars are suppressed for unverified addresses.
                    </span>
                  </div>

                  {/* Student Email Row */}
                  <div className="p-2.5 rounded-lg border border-line bg-surface-subtle space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <span className="text-[10px] text-ink-muted uppercase font-bold">Student Email</span>
                        <p className="text-xs font-semibold text-ink truncate" title={detailedData.email || "—"}>{detailedData.email || "—"}</p>
                      </div>
                      <Badge tone={detailedData.emailVerified ? "success" : "danger"} size="sm" className="shrink-0">
                        {detailedData.emailVerified ? "Verified" : "Unverified"}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2 pt-1 border-t border-line/60">
                      <Button
                        size="xs"
                        variant={detailedData.emailVerified ? "subtle" : "primary"}
                        loading={actionLoading['override_student']}
                        onClick={() => handleOverrideVerification('student', detailedData.emailVerified)}
                      >
                        {detailedData.emailVerified ? "Mark Unverified" : "Admin Override: Mark Verified"}
                      </Button>
                      <Button
                        size="xs"
                        variant="outline"
                        leftIcon={Send}
                        loading={actionLoading['resend_student']}
                        onClick={() => handleResendVerification('student')}
                      >
                        Resend OTP
                      </Button>
                    </div>
                  </div>

                  {/* Guardian Email Row */}
                  <div className="p-2.5 rounded-lg border border-line bg-surface-subtle space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <span className="text-[10px] text-ink-muted uppercase font-bold">Guardian Email</span>
                        <p className="text-xs font-semibold text-ink truncate" title={detailedData.parentEmail || "No guardian email recorded"}>
                          {detailedData.parentEmail || "No guardian email recorded"}
                        </p>
                        {detailedData.parentName && (
                          <p className="text-[11px] text-ink-soft truncate">{detailedData.parentName} {detailedData.parentPhone ? `• ${detailedData.parentPhone}` : ""}</p>
                        )}
                      </div>
                      <Badge tone={detailedData.parentEmailVerified ? "success" : "danger"} size="sm" className="shrink-0">
                        {detailedData.parentEmailVerified ? "Verified" : "Unverified"}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2 pt-1 border-t border-line/60">
                      <Button
                        size="xs"
                        variant={detailedData.parentEmailVerified ? "subtle" : "primary"}
                        disabled={!detailedData.parentEmail}
                        loading={actionLoading['override_guardian']}
                        onClick={() => handleOverrideVerification('guardian', detailedData.parentEmailVerified)}
                      >
                        {detailedData.parentEmailVerified ? "Mark Unverified" : "Admin Override: Mark Verified"}
                      </Button>
                      <Button
                        size="xs"
                        variant="outline"
                        leftIcon={Send}
                        disabled={!detailedData.parentEmail}
                        loading={actionLoading['resend_guardian']}
                        onClick={() => handleResendVerification('guardian')}
                      >
                        Resend Guardian OTP
                      </Button>
                    </div>
                  </div>
                </Card>
              </div>
            </div>
          ) : (
            <div className="py-8 text-center text-xs text-ink-muted">
              No detailed profile data available for this student.
            </div>
          )}
        </Drawer>
    </div>
  );
};

export default StudentsManager;
