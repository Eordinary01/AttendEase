import React, { useState, useEffect, useCallback, useRef } from "react";
import { useConfirm } from '../../contexts/ConfirmContext';
import {
  Network,
  Plus,
  Trash2,
  Save,
  GraduationCap,
  Layers,
  ChevronRight,
  Check,
  AlertCircle,
  TrendingUp,
  UserCheck,
  Calendar,
  RefreshCw,
  Play,
  History,
  Pencil,
  Search,
  Building,
  Sparkles,
  Users,
} from "lucide-react";
import api from "../../utils/api";
import Modal from "../common/ui/Modal";
import Button from "../common/ui/Button";
import Card from "../common/ui/Card";
import Badge from "../common/ui/Badge";
import DashboardHeader from "../common/ui/DashboardHeader";
import Input, { Select } from "../common/ui/Input";
import Skeleton from "../common/ui/Skeleton";
import BulkImportModal from "../common/ui/BulkImportModal";
import EmptyState from "../common/ui/EmptyState";
import DraftRestoredBanner from "../common/ui/DraftRestoredBanner";
import useFormDraft from "../../utils/useFormDraft";

const emptyBranch = () => ({ name: "", code: "", durationYears: 3, totalSemesters: 6, feeAmount: "" });
const emptyCourseForm = () => ({
  name: "",
  code: "",
  description: "",
  durationYears: 3,
  semestersPerYear: 2,
  branches: [emptyBranch()],
  feeStructure: { enabled: false, totalFee: "", description: "" },
});

const BULK_COURSES_EXAMPLE = [
  {
    name: "Bachelor of Technology",
    code: "BTECH",
    description: "Four-year engineering program",
    durationYears: 4,
    semestersPerYear: 2,
    totalFee: 120000,
    branches: '[{"name":"Computer Science","code":"CSE","durationYears":4,"totalSemesters":8,"feeAmount":120000},{"name":"Civil Engineering","code":"CIVIL","durationYears":4,"totalSemesters":8,"feeAmount":90000}]',
  },
  {
    name: "Bachelor of Medicine & Surgery",
    code: "MBBS",
    description: "Medical program",
    durationYears: 5,
    semestersPerYear: 2,
    totalFee: 250000,
    branches: '[{"name":"MBBS","code":"GEN","durationYears":5,"totalSemesters":10,"feeAmount":250000}]',
  },
];

const BULK_COURSES_COLUMNS = [
  { key: "name", required: true, description: "Program / course name", example: "Course {{i}}" },
  { key: "code", required: true, description: "Unique course code (auto-uppercased)", example: "CRS{{i}}" },
  { key: "description", required: false, description: "Short course description", example: "Bulk-imported course {{i}}" },
  { key: "durationYears", required: false, description: "Default duration in years (used when a branch omits its own)", example: 3 },
  { key: "semestersPerYear", required: false, description: "Fixed to 2 semesters per academic year", example: 2 },
  { key: "totalFee", required: false, description: "Default base course fee (INR)", example: 120000 },
  { key: "branches", required: false, description: 'Optional JSON array of branches: [{"name","code","durationYears","totalSemesters","feeAmount"}]', example: '[{"name":"CSE","code":"CSE","durationYears":4,"totalSemesters":8,"feeAmount":120000}]' },
  { key: "isActive", required: false, description: "true or false (default true)", example: true },
];

const AcademicStructure = () => {
  const confirm = useConfirm();
  const [courses, setCourses] = useState([]);
  const [structure, setStructure] = useState({ semestersPerYear: 2, autoPromote: true, academicStartMonth: 5 });
  const [summary, setSummary] = useState({ courses: 0, students: 0, studentBySemester: {} });
  const [preview, setPreview] = useState({ eligible: [], skipped: [], eligibleCount: 0, skippedCount: 0, graduatingCount: 0, missingAdmissionYearCount: 0 });
  const [loading, setLoading] = useState(true);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [promoting, setPromoting] = useState(false);
  const [bgJob, setBgJob] = useState(null); // { jobId, status, progress, result, failedReason }
  const bgPollIntervalRef = useRef(null);

  useEffect(() => {
    return () => {
      if (bgPollIntervalRef.current) clearInterval(bgPollIntervalRef.current);
    };
  }, []);

  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [showModal, setShowModal] = useState(false);
  const [showBulkImport, setShowBulkImport] = useState(false);
  const [editingCourse, setEditingCourse] = useState(null);
  const [form, setForm] = useState(emptyCourseForm());
  const [saving, setSaving] = useState(false);

  // Tab switching state
  const [activeMainTab, setActiveMainTab] = useState("curriculum"); // "curriculum" | "sections"

  // Managed Academic Sections State
  const [sections, setSections] = useState([]);
  const [sectionsLoading, setSectionsLoading] = useState(false);
  const [teachers, setTeachers] = useState([]);
  const [sectionFilterCourse, setSectionFilterCourse] = useState("all");
  const [sectionSearchQuery, setSectionSearchQuery] = useState("");
  const [showSectionModal, setShowSectionModal] = useState(false);
  const [editingSection, setEditingSection] = useState(null);
  const [savingSection, setSavingSection] = useState(false);
  const [discoveringSections, setDiscoveringSections] = useState(false);
  const [sectionForm, setSectionForm] = useState({
    name: "",
    title: "",
    description: "",
    courseId: "",
    branch: "",
    academicYear: `${new Date().getFullYear()}-${new Date().getFullYear() + 1}`,
    semester: 1,
    maxCapacity: 60,
    assignedRoom: "",
    classAdvisorId: "",
  });

  const {
    hasDraft: hasSectionDraft,
    draftRestoredTime: sectionDraftTime,
    discardDraft: discardSectionDraft,
    clearOnSubmit: clearSectionDraftOnSubmit,
  } = useFormDraft(
    'academic_section_form_draft',
    sectionForm,
    setSectionForm,
    showSectionModal,
    !!editingSection,
    (d) => Boolean(d?.name?.trim() || d?.title?.trim() || d?.description?.trim() || d?.assignedRoom?.trim())
  );

  const loadSections = useCallback(async () => {
    try {
      setSectionsLoading(true);
      const [secRes, teachRes] = await Promise.allSettled([
        api.get("/academic/sections"),
        api.get("/admin/teachers"),
      ]);
      if (secRes.status === "fulfilled" && secRes.value.data?.success) {
        setSections(secRes.value.data.sections || []);
      }
      if (teachRes.status === "fulfilled") {
        const tList = teachRes.value.data?.data?.teachers || teachRes.value.data?.teachers || teachRes.value.data?.data || [];
        setTeachers(Array.isArray(tList) ? tList : []);
      }
    } catch (err) {
      flash("error", err.response?.data?.message || "Failed to load sections");
    } finally {
      setSectionsLoading(false);
    }
  }, []);

  const openCreateSection = () => {
    setEditingSection(null);
    if (!hasSectionDraft) {
      const defaultCourse = courses[0];
      const defaultBranch = defaultCourse?.branches?.[0]?.name || "";
      setSectionForm({
        name: "",
        title: "",
        description: "",
        courseId: defaultCourse?._id || "",
        branch: defaultBranch,
        academicYear: `${new Date().getFullYear()}-${new Date().getFullYear() + 1}`,
        semester: 1,
        maxCapacity: 60,
        assignedRoom: "",
        classAdvisorId: "",
      });
    }
    setShowSectionModal(true);
  };

  const openEditSection = (sec) => {
    setEditingSection(sec);
    setSectionForm({
      name: sec.name || "",
      title: sec.title || "",
      description: sec.description || "",
      courseId: sec.courseId?._id || sec.courseId || "",
      branch: sec.branch || "",
      academicYear: sec.academicYear || `${new Date().getFullYear()}-${new Date().getFullYear() + 1}`,
      semester: sec.semester || 1,
      maxCapacity: sec.maxCapacity || 60,
      assignedRoom: sec.assignedRoom || "",
      classAdvisorId: sec.classAdvisorId?._id || sec.classAdvisorId || "",
    });
    setShowSectionModal(true);
  };

  const handleSaveSection = async (e) => {
    e.preventDefault();
    if (!sectionForm.name || !sectionForm.title || !sectionForm.courseId || !sectionForm.branch) {
      flash("error", "Section code, title, course, and branch are required.");
      return;
    }
    try {
      setSavingSection(true);
      const payload = {
        ...sectionForm,
        semester: Number(sectionForm.semester),
        maxCapacity: Number(sectionForm.maxCapacity),
        classAdvisorId: sectionForm.classAdvisorId || null,
      };
      if (editingSection) {
        await api.put(`/academic/sections/${editingSection._id}`, payload);
        flash("success", "Section updated successfully!");
      } else {
        await api.post("/academic/sections", payload);
        flash("success", "Academic section created successfully!");
        await clearSectionDraftOnSubmit();
      }
      setShowSectionModal(false);
      setEditingSection(null);
      await loadSections();
    } catch (err) {
      flash("error", err.response?.data?.message || "Failed to save section");
    } finally {
      setSavingSection(false);
    }
  };

  const handleDeleteSection = async (sec) => {
    if (!(await confirm({ title: "Delete Section", description: `Delete Section "${sec.name} - ${sec.title}"?`, confirmLabel: "Delete" }))) return;
    try {
      await api.delete(`/academic/sections/${sec._id}`);
      flash("success", `Section "${sec.name}" deleted.`);
      await loadSections();
    } catch (err) {
      flash("error", err.response?.data?.message || "Failed to delete section");
    }
  };

  const handleDiscoverLegacySections = async () => {
    try {
      setDiscoveringSections(true);
      const res = await api.post("/academic/sections/discover", {});
      if (res.data?.success) {
        flash("success", res.data.message || `Discovered ${res.data.discoveredCount} sections from enrollments!`);
        await loadSections();
      }
    } catch (err) {
      flash("error", err.response?.data?.message || "Failed to discover sections");
    } finally {
      setDiscoveringSections(false);
    }
  };

  // Audit Logs and Course Assignment
  const [auditLogs, setAuditLogs] = useState([]);
  const [showBulkAssignCourse, setShowBulkAssignCourse] = useState(false);
  const [assignTargetCourse, setAssignTargetCourse] = useState("");
  const [assignTargetBranch, setAssignTargetBranch] = useState("");
  const [assignSelectedStudents, setAssignSelectedStudents] = useState(new Set());
  const [assigning, setAssigning] = useState(false);

  const flash = (type, msg) => {
    if (type === "error") setError(msg); else setSuccess(msg);
    setTimeout(() => { if (type === "error") setError(null); else setSuccess(null); }, 4000);
  };

  const loadAll = useCallback(async () => {
    try {
      const [coursesRes, structureRes, previewRes, auditRes] = await Promise.allSettled([
        api.get("/academic/courses"),
        api.get("/academic/structure"),
        api.get("/academic/promotion-preview"),
        api.get("/academic/promote/audit"),
      ]);
      if (coursesRes.status === "fulfilled") setCourses(coursesRes.value.data?.data || []);
      if (structureRes.status === "fulfilled") setStructure(structureRes.value.data?.data?.structure || { semestersPerYear: 2, autoPromote: true, academicStartMonth: 5 });
      if (structureRes.status === "fulfilled") setSummary(structureRes.value.data?.data?.summary || { courses: 0, students: 0, studentBySemester: {} });
      if (previewRes.status === "fulfilled") setPreview(previewRes.value.data?.data || { eligible: [], skipped: [], eligibleCount: 0, skippedCount: 0, graduatingCount: 0 });
      if (auditRes.status === "fulfilled") setAuditLogs(auditRes.value.data?.data || []);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load academic structure");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  const loadPreview = async () => {
    setPreviewLoading(true);
    try {
      const [res, auditRes] = await Promise.allSettled([
        api.get("/academic/promotion-preview"),
        api.get("/academic/promote/audit"),
      ]);
      if (res.status === "fulfilled") {
        setPreview(res.value.data?.data || preview);
        setSelectedIds(new Set());
      }
      if (auditRes.status === "fulfilled") {
        setAuditLogs(auditRes.value.data?.data || []);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load promotion preview");
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleBulkAssignCourse = async (e) => {
    e.preventDefault();
    if (!assignTargetCourse) {
      flash("error", "Please select a target course");
      return;
    }
    const studentIds = assignSelectedStudents.size > 0
      ? Array.from(assignSelectedStudents)
      : (preview.missingCourseStudents || []).map(s => s._id);

    if (studentIds.length === 0) {
      flash("error", "No students selected to assign");
      return;
    }

    setAssigning(true);
    try {
      const res = await api.post("/academic/students/bulk-assign-course", {
        studentIds,
        courseId: assignTargetCourse,
        branch: assignTargetBranch || undefined,
      });
      flash("success", res.data?.message || "Course assigned successfully");
      setShowBulkAssignCourse(false);
      setAssignTargetCourse("");
      setAssignTargetBranch("");
      setAssignSelectedStudents(new Set());
      await Promise.all([loadAll(), loadPreview()]);
    } catch (err) {
      flash("error", err.response?.data?.message || "Failed to assign course");
    } finally {
      setAssigning(false);
    }
  };

  const openCreate = () => {
    setEditingCourse(null);
    setForm(emptyCourseForm());
    setShowModal(true);
  };

  const openEdit = (course) => {
    setEditingCourse(course);
    setForm({
      name: course.name,
      code: course.code,
      description: course.description || "",
      durationYears: course.durationYears || 3,
      semestersPerYear: 2,
      branches: (course.branches && course.branches.length ? course.branches : [emptyBranch()]).map((b) => ({
        name: b.name,
        code: b.code || "",
        durationYears: b.durationYears || 3,
        totalSemesters: b.totalSemesters || 6,
        feeAmount: b.feeStructure?.totalFee || b.feeAmount || "",
      })),
      feeStructure: {
        enabled: course.feeStructure?.enabled || false,
        totalFee: course.feeStructure?.totalFee || "",
        description: course.feeStructure?.description || "",
      },
    });
    setShowModal(true);
  };

  const updateBranch = (idx, key, value) => {
    setForm((f) => {
      const branches = f.branches.map((b, i) => (i === idx ? { ...b, [key]: value } : b));
      return { ...f, branches };
    });
  };

  const addBranch = () => setForm((f) => ({ ...f, branches: [...f.branches, emptyBranch()] }));
  const removeBranch = (idx) => setForm((f) => ({ ...f, branches: f.branches.filter((_, i) => i !== idx) }));

  const saveCourse = async (e) => {
    e.preventDefault();
    if (!form.name || !form.code) {
      flash("error", "Course name and code are required");
      return;
    }
    const branches = form.branches
      .filter((b) => b.name && b.name.trim())
      .map((b) => ({
        name: b.name.trim(),
        code: (b.code || "").trim(),
        durationYears: parseInt(b.durationYears, 10) || 3,
        totalSemesters: parseInt(b.totalSemesters, 10) || 6,
        feeAmount: parseFloat(b.feeAmount) || 0,
        feeStructure: parseFloat(b.feeAmount) > 0 ? {
          enabled: true,
          totalFee: parseFloat(b.feeAmount) || 0,
          description: `Branch tuition fee for ${b.name.trim()}`
        } : undefined,
      }));
    const feeStructure = {
      enabled: !!form.feeStructure.enabled,
      totalFee: parseFloat(form.feeStructure.totalFee) || 0,
      description: form.feeStructure.description || "",
    };
    setSaving(true);
    try {
      if (editingCourse) {
        await api.put(`/academic/courses/${editingCourse._id}`, { ...form, name: form.name.trim(), code: form.code.trim().toUpperCase(), branches, feeStructure });
        flash("success", "Course updated");
      } else {
        await api.post("/academic/courses", { ...form, name: form.name.trim(), code: form.code.trim().toUpperCase(), branches, feeStructure });
        flash("success", "Course created");
      }
      setShowModal(false);
      loadAll();
    } catch (err) {
      flash("error", err.response?.data?.message || "Failed to save course");
    } finally {
      setSaving(false);
    }
  };

  const deleteCourse = async (course) => {
    if (!(await confirm({ title: "Delete Course", description: `Delete course "${course.name}"? This action cannot be undone.`, confirmLabel: "Delete" }))) return;
    try {
      await api.delete(`/academic/courses/${course._id}`);
      flash("success", "Course deleted successfully");
      loadAll();
    } catch (err) {
      const data = err.response?.data;
      if (data?.canForce) {
        const confirmForce = await confirm({
          title: "Force Delete Course",
          description: `Course "${course.name}" is linked to ${data.linkedStudents || 0} student(s) and ${data.linkedSubjects || 0} subject(s). Unassign these records and force delete this course?`,
          confirmLabel: "Force Delete"
        });
        if (confirmForce) {
          try {
            await api.delete(`/academic/courses/${course._id}?force=true`);
            flash("success", "Course deleted and linked records unassigned");
            loadAll();
            return;
          } catch (forceErr) {
            flash("error", forceErr.response?.data?.message || "Failed to force delete course");
            return;
          }
        }
      }
      flash("error", data?.message || "Failed to delete course");
    }
  };

  const saveStructure = async () => {
    try {
      const res = await api.put("/academic/structure", {
        semestersPerYear: structure.semestersPerYear,
        autoPromote: structure.autoPromote,
        academicStartMonth: structure.academicStartMonth,
      });
      setStructure(res.data?.data?.structure || structure);
      flash("success", "Semester rules updated");
      loadAll();
    } catch (err) {
      flash("error", err.response?.data?.message || "Failed to update semester rules");
    }
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    setSelectedIds((prev) => (prev.size === preview.eligible.length ? new Set() : new Set(preview.eligible.map((s) => s._id))));
  };

  const promote = async () => {
    if (preview.eligibleCount === 0) return;
    const studentIds = selectedIds.size > 0 ? Array.from(selectedIds) : undefined;
    const scope = studentIds ? "selected" : "all";
    if (!(await confirm({ title: "Promote Students", description: `Promote ${scope === "all" ? `${preview.eligibleCount} student(s)` : `${selectedIds.size} selected student(s)`} to the next semester?`, confirmLabel: "Promote", confirmVariant: "primary" }))) return;
    setPromoting(true);
    try {
      const res = await api.post("/academic/promote", { studentIds });
      flash("success", res.data?.message || "Promotion complete");
      await Promise.all([loadAll(), loadPreview()]);
    } catch (err) {
      flash("error", err.response?.data?.message || "Failed to promote students");
    } finally {
      setPromoting(false);
    }
  };

  const promoteBackground = async () => {
    if (preview.eligibleCount === 0) return;
    const studentIds = selectedIds.size > 0 ? Array.from(selectedIds) : undefined;
    const scope = studentIds ? `${selectedIds.size} selected` : `all ${preview.eligibleCount}`;
    if (!(await confirm({ title: "Queue Promotion Job", description: `Queue background promotion for ${scope} student(s)?`, confirmLabel: "Queue Job", confirmVariant: "primary" }))) return;

    try {
      const res = await api.post("/academic/promote/batch", { studentIds });
      if (res.data?.fallbackSync || !res.data?.jobId) {
        flash("info", res.data?.message || "Queue unavailable; executing directly...");
        promote();
        return;
      }

      const jobId = res.data.jobId;
      setBgJob({ jobId, status: "queued", progress: 0 });
      flash("success", "Background promotion queued. Monitoring progress...");

      if (bgPollIntervalRef.current) clearInterval(bgPollIntervalRef.current);

      bgPollIntervalRef.current = setInterval(async () => {
        try {
          const statusRes = await api.get(`/academic/promote/status/${jobId}`);
          const job = statusRes.data?.data;
          if (!job) return;

          setBgJob({
            jobId: job.jobId,
            status: job.state,
            progress: typeof job.progress === "number" ? job.progress : 0,
            result: job.result,
            failedReason: job.failedReason,
          });

          if (job.state === "completed") {
            clearInterval(bgPollIntervalRef.current);
            bgPollIntervalRef.current = null;
            flash(
              "success",
              `Batch promotion complete: ${job.result?.promoted || 0} promoted, ${job.result?.graduated || 0} graduated.`
            );
            await Promise.all([loadAll(), loadPreview()]);
            setTimeout(() => setBgJob(null), 5000);
          } else if (job.state === "failed") {
            clearInterval(bgPollIntervalRef.current);
            bgPollIntervalRef.current = null;
            flash("error", `Promotion job failed: ${job.failedReason || "Unknown error"}`);
            setTimeout(() => setBgJob(null), 5000);
          }
        } catch (pollErr) {
          console.error("Poll error", pollErr);
        }
      }, 1500);
    } catch (err) {
      flash("error", err.response?.data?.message || "Failed to queue background promotion");
    }
  };

  const targetCourseObj = courses.find((c) => String(c._id) === String(assignTargetCourse));
  const targetBranches = targetCourseObj?.branches?.filter((b) => b.isActive !== false) || [];

  if (loading) {
    return (
      <div className="space-y-6">
        <DashboardHeader greeting="Curricular Architecture & Promotion Engine" meta="Courses, branches & semester management" />
        <Card padding="lg" bordered><Skeleton rows={6} /></Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <DashboardHeader
        greeting="Curricular Architecture & Promotion Engine"
        meta={`Degree programs, branch streams, semester boundaries, and auto-increment terms (${courses.length} courses registered)`}
        actions={
          <div className="flex items-center gap-2">
            {activeMainTab === "curriculum" ? (
              <>
                <Button variant="subtle" size="sm" onClick={() => setShowBulkImport(true)} leftIcon={Layers}>Bulk Import</Button>
                <Button variant="primary" size="sm" onClick={openCreate} leftIcon={Plus}>Add Program</Button>
              </>
            ) : (
              <>
                <Button
                  variant="subtle"
                  size="sm"
                  onClick={handleDiscoverLegacySections}
                  loading={discoveringSections}
                  leftIcon={Sparkles}
                  title="Discover legacy string sections from past student enrollments and convert them into managed records"
                >
                  Discover Legacy
                </Button>
                <Button variant="primary" size="sm" onClick={openCreateSection} leftIcon={Plus}>
                  New Section
                </Button>
              </>
            )}
          </div>
        }
      />

      {/* Main Tab Navigation */}
      <div className="flex items-center gap-2 border-b border-line pb-2">
        <button
          type="button"
          onClick={() => setActiveMainTab("curriculum")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
            activeMainTab === "curriculum"
              ? "bg-primary text-white shadow-xs"
              : "text-ink-soft hover:text-ink hover:bg-surface"
          }`}
        >
          <GraduationCap className="w-4 h-4" />
          <span>Curricular Architecture & Semesters</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveMainTab("sections");
            loadSections();
          }}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
            activeMainTab === "sections"
              ? "bg-primary text-white shadow-xs"
              : "text-ink-soft hover:text-ink hover:bg-surface"
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Academic Sections & Specializations</span>
          {sections.length > 0 && (
            <span className={`px-2 py-0.5 rounded-full text-xs font-mono ${
              activeMainTab === "sections" ? "bg-white/20 text-white" : "bg-line text-ink"
            }`}>
              {sections.length}
            </span>
          )}
        </button>
      </div>

      {error && <div className="p-3.5 bg-rose-500/10 border border-rose-500/20 rounded-xl flex items-center gap-2 text-rose-600 text-xs font-semibold"><AlertCircle className="w-4 h-4" />{error}</div>}
      {success && <div className="p-3.5 bg-emerald-500/10 border border-emerald-500/20 rounded-xl flex items-center gap-2 text-emerald-600 text-xs font-semibold"><Check className="w-4 h-4" />{success}</div>}

      {activeMainTab === "curriculum" && (
        <>
          {/* Semester rules */}
      <Card title="Semester Rules" icon={GraduationCap}>
        <p className="text-sm text-ink-soft mb-4">
          By default one academic year equals <b>2 semesters</b>. You can switch to an annual (1 semester per year) system — this is available from the <b>Basic plan</b> upward.
        </p>
        <div className="grid md:grid-cols-3 gap-4">
          <div>
            <p className="text-sm font-semibold text-ink mb-1.5">Semesters per year</p>
            <Select value={structure.semestersPerYear} onChange={(e) => setStructure((s) => ({ ...s, semestersPerYear: Number(e.target.value) }))}>
              <option value={2}>2 (half-yearly terms)</option>
              <option value={1}>1 (annual term)</option>
            </Select>
          </div>
          <div>
            <p className="text-sm font-semibold text-ink mb-1.5">Academic start month</p>
            <Select value={structure.academicStartMonth} onChange={(e) => setStructure((s) => ({ ...s, academicStartMonth: Number(e.target.value) }))}>
              {["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map((m, i) => (
                <option key={m} value={i}>{m}</option>
              ))}
            </Select>
          </div>
          <div>
            <p className="text-sm font-semibold text-ink mb-1.5">Auto promote</p>
            <label className="flex items-center gap-2 cursor-pointer mt-2.5">
              <input type="checkbox" checked={structure.autoPromote} onChange={(e) => setStructure((s) => ({ ...s, autoPromote: e.target.checked }))} className="w-4 h-4 accent-primary" />
              <span className="text-sm text-ink-soft">Automatically compute eligibility based on admission year</span>
            </label>
          </div>
        </div>
        <div className="mt-4 flex justify-end">
          <Button onClick={saveStructure} leftIcon={Save}>Save Rules</Button>
        </div>
        {Object.keys(summary.studentBySemester || {}).length > 0 && (
          <div className="mt-5 pt-4 border-t border-line">
            <p className="text-sm font-semibold text-ink mb-2">Students by semester</p>
            <div className="flex flex-wrap gap-2">
              {Object.entries(summary.studentBySemester).sort((a, b) => Number(a[0]) - Number(b[0])).map(([sem, count]) => (
                <Badge key={sem} tone="neutral">Sem {sem}: {count}</Badge>
              ))}
            </div>
          </div>
        )}
      </Card>

      {/* Semester Timeline Preview */}
      <Card title="Semester Timeline" icon={Calendar}>
        <p className="text-sm text-ink-soft mb-4">
          {structure.semestersPerYear === 2
            ? <>Odd semesters start in <b>{["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][structure.academicStartMonth]}</b>, even semesters start 6 months later.</>
            : <>One semester per year, starting in <b>{["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][structure.academicStartMonth]}</b>.</>
          }
        </p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {(() => {
            const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
            const semPerYear = structure.semestersPerYear;
            const startMonth = structure.academicStartMonth;
            const monthsPerSem = 12 / semPerYear;
            const now = new Date();
            const currentMonth = now.getMonth();
            const items = [];
            // Show first 8 semesters or however many the max course has
            const maxSems = Math.max(8, ...courses.map(c => (c.durationYears || 3) * (c.semestersPerYear || 2)));
            for (let sem = 1; sem <= maxSems; sem++) {
              const semIdx = sem - 1;
              const offsetInYear = semIdx % semPerYear;
              const yearOffset = Math.floor(semIdx / semPerYear);
              const semStartMonth = (startMonth + offsetInYear * monthsPerSem) % 12;
              const semStartYear = now.getFullYear() + Math.floor((startMonth + offsetInYear * monthsPerSem) / 12) + yearOffset;
              const semEndMonth = (semStartMonth + monthsPerSem - 1) % 12;
              const isCurrentSem = currentMonth >= semStartMonth && currentMonth <= semEndMonth && now.getFullYear() === semStartYear;
              items.push(
                <div key={sem} className={`p-3 rounded-xl border text-sm ${isCurrentSem ? 'border-primary bg-primary/5 ring-1 ring-primary/20' : 'border-line bg-background/40'}`}>
                  <p className={`font-semibold ${isCurrentSem ? 'text-primary' : 'text-ink'}`}>Sem {sem}</p>
                  <p className="text-xs text-ink-faint">{months[semStartMonth]} {semStartYear} – {months[semEndMonth]} {semEndMonth < semStartMonth ? semEndMonth + 12 === 11 && semStartMonth === 0 ? semStartYear : semStartYear + 1 : semStartYear}</p>
                </div>
              );
            }
            return items;
          })()}
        </div>
      </Card>

      {/* Courses */}
      <Card title="Courses & Branches" icon={Layers} titleRight={<Badge tone="primary">{courses.length} course(s)</Badge>}>
        {courses.length === 0 ? (
          <EmptyState
            title="No Courses Defined"
            description="Add programs like BTech, MBBS, BA, LLB — each with its branches and semester counts."
            icon={Network}
            action={<Button onClick={openCreate} leftIcon={Plus}>Add Course</Button>}
          />
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {courses.map((course) => {
              const totalBranches = (course.branches || []).filter((b) => b.isActive !== false).length;
              return (
                <div key={course._id} className="border border-line rounded-xl p-4 bg-background/40">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-ink">{course.name}</h3>
                        <Badge tone="neutral">{course.code}</Badge>
                      </div>
                      <p className="text-xs text-ink-faint mt-1">
                        {course.durationYears} yrs • {course.semestersPerYear} sem/yr{totalBranches > 0 ? ` • ${totalBranches} branch(es)` : ""}
                      </p>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <button onClick={() => openEdit(course)} className="p-2 text-ink-soft hover:text-primary hover:bg-primary-soft rounded-lg transition-colors" title="Edit">
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button onClick={() => deleteCourse(course)} className="p-2 text-ink-soft hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors" title="Delete Course">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  {totalBranches > 0 && (
                    <div className="mt-3 space-y-1.5">
                      {course.branches.filter((b) => b.isActive !== false).map((b) => (
                        <div key={b._id || b.name} className="flex items-center gap-2 text-sm text-ink-soft bg-surface border border-line rounded-lg px-3 py-2">
                          <ChevronRight className="w-3.5 h-3.5 text-ink-faint" />
                          <span className="font-medium text-ink">{b.name}</span>
                          {b.code && <Badge tone="neutral">{b.code}</Badge>}
                          <span className="ml-auto text-xs text-ink-faint">{b.durationYears} yrs = {b.totalSemesters} sem</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Promotion */}
      <Card
        title="Semester Promotion"
        icon={TrendingUp}
        titleRight={<Badge tone="info">Auto-increment</Badge>}
        actions={
          preview.eligibleCount > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" onClick={toggleSelectAll}>
                {selectedIds.size === preview.eligible.length ? "Deselect All" : "Select All"}
              </Button>
              <Button
                variant="subtle"
                size="sm"
                leftIcon={Play}
                loading={bgJob?.status === "active" || bgJob?.status === "queued"}
                onClick={promoteBackground}
                title="Process promotion via background worker queue"
              >
                Queue in Background
              </Button>
              <Button size="sm" leftIcon={UserCheck} loading={promoting} onClick={promote}>
                Promote {selectedIds.size > 0 ? `${selectedIds.size} selected` : "All"}
              </Button>
            </div>
          )
        }
      >
        <p className="text-sm text-ink-soft mb-4">
          Students advance one semester per term, computed from their admission year and your semester rules. Students at their program&apos;s final semester are automatically graduated instead.
        </p>

        {preview.missingAdmissionYearCount > 0 && (
          <div className="mb-4 p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200 flex items-start sm:items-center gap-3 text-sm">
            <AlertCircle className="w-5 h-5 flex-shrink-0 text-amber-600 dark:text-amber-400 mt-0.5 sm:mt-0" />
            <div className="flex-1">
              <span className="font-semibold">{preview.missingAdmissionYearCount} student(s) have no admission year recorded</span> — they are skipped during promotion runs. Add admission years in their student profile to enable automated semester progression.
            </div>
          </div>
        )}

        {preview.missingCourseCount > 0 && (
          <div className="mb-4 p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-950 dark:text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
            <div className="flex items-start sm:items-center gap-3">
              <AlertCircle className="w-5 h-5 flex-shrink-0 text-amber-600 dark:text-amber-400 mt-0.5 sm:mt-0" />
              <div>
                <span className="font-semibold">{preview.missingCourseCount} student(s) have no course assigned</span> — they are bypassed during semester promotion calculations. Assign them to a course to enable automated term progression.
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setAssignSelectedStudents(new Set((preview.missingCourseStudents || []).map((s) => s._id)));
                setShowBulkAssignCourse(true);
              }}
              className="shrink-0"
            >
              Assign Course
            </Button>
          </div>
        )}

        {bgJob && (
          <div className="mb-4 p-4 rounded-xl border border-primary/30 bg-primary/5 text-ink">
            <div className="flex items-center justify-between text-sm mb-2">
              <div className="flex items-center gap-2 font-medium">
                <RefreshCw className={`w-4 h-4 text-primary ${bgJob.status !== 'completed' && bgJob.status !== 'failed' ? 'animate-spin' : ''}`} />
                <span>
                  {bgJob.status === "completed"
                    ? "Batch Promotion Complete!"
                    : bgJob.status === "failed"
                    ? "Batch Promotion Failed"
                    : `Processing Promotion in Background (${bgJob.status})...`}
                </span>
              </div>
              <span className="text-xs font-semibold text-primary">{bgJob.progress}%</span>
            </div>
            <div className="w-full bg-line rounded-full h-2 overflow-hidden">
              <div
                className="bg-primary h-2 transition-all duration-300 rounded-full"
                style={{ width: `${Math.max(5, bgJob.progress)}%` }}
              />
            </div>
          </div>
        )}

        {previewLoading ? (
          <Skeleton rows={3} />
        ) : preview.eligibleCount === 0 && preview.skippedCount === 0 ? (
          <p className="text-sm text-ink-soft">No students yet — add students with an admission year to enable auto-increment.</p>
        ) : (
          <>
            {preview.eligibleCount > 0 && (
              <div className="mb-4 overflow-hidden border border-line rounded-xl">
                <table className="w-full text-sm">
                  <thead className="bg-background/70 text-left text-xs uppercase tracking-wider text-ink-faint">
                    <tr>
                      <th className="px-3 py-2 w-10"></th>
                      <th className="px-3 py-2">Student</th>
                      <th className="px-3 py-2">Roll No</th>
                      <th className="px-3 py-2">Section</th>
                      <th className="px-3 py-2">Course / Branch</th>
                      <th className="px-3 py-2">Semester</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {preview.eligible.map((s) => (
                      <tr key={s._id} className="bg-surface">
                        <td className="px-3 py-2">
                          <input
                            type="checkbox"
                            checked={selectedIds.has(s._id)}
                            onChange={() => toggleSelect(s._id)}
                            className="w-4 h-4 accent-primary"
                          />
                        </td>
                        <td className="px-3 py-2 font-medium text-ink">{s.name}</td>
                        <td className="px-3 py-2 text-ink-soft">{s.rollNo}</td>
                        <td className="px-3 py-2 text-ink-soft">Section {s.section}</td>
                        <td className="px-3 py-2 text-ink-soft">
                          {s.courseName || "—"}{s.branch ? ` / ${s.branch}` : ""}
                        </td>
                        <td className="px-3 py-2 text-ink-soft">
                          <span className="font-semibold text-ink">{s.semester}</span>
                          <ChevronRight className="inline w-3.5 h-3.5 mx-1 text-ink-faint" />
                          <span className="font-semibold text-primary">{s.nextSemester}</span>
                        </td>
                        <td className="px-3 py-2">
                          {s.willGraduate ? <Badge tone="success">Graduating</Badge> : <Badge tone="info">Promoting</Badge>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {preview.skippedCount > 0 && (
              <details className="text-sm">
                <summary className="cursor-pointer text-ink-soft font-medium">
                  {preview.skippedCount} student(s) not due ({preview.graduatingCount} graduating at cap)
                </summary>
                <div className="mt-2 max-h-48 overflow-y-auto space-y-1">
                  {preview.skipped.map((s) => (
                    <p key={s._id} className="text-xs text-ink-soft">
                      • <span className="text-ink font-medium">{s.name}</span> ({s.rollNo}) — Sem {s.semester} — {s.reason}
                    </p>
                  ))}
                </div>
              </details>
            )}
          </>
        )}
      </Card>

      {/* Promotion Audit History */}
      <Card
        title="Promotion Audit History"
        icon={History}
        titleRight={<Badge tone="neutral">{auditLogs.length} run(s) recorded</Badge>}
      >
        <p className="text-sm text-ink-soft mb-4">
          Complete historical ledger of semester promotion executions across manual runs, background worker batches, and automatic daily scanners.
        </p>

        {auditLogs.length === 0 ? (
          <p className="text-sm text-ink-soft py-4 text-center">No past promotion runs recorded yet.</p>
        ) : (
          <div className="overflow-x-auto border border-line rounded-xl">
            <table className="w-full text-sm">
              <thead className="bg-background/70 text-left text-xs uppercase tracking-wider text-ink-faint">
                <tr>
                  <th className="px-3 py-2.5">Date & Time</th>
                  <th className="px-3 py-2.5">Execution Type</th>
                  <th className="px-3 py-2.5">Promoted</th>
                  <th className="px-3 py-2.5">Graduated</th>
                  <th className="px-3 py-2.5">Eligible / Skipped</th>
                  <th className="px-3 py-2.5">Initiated By</th>
                  <th className="px-3 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {auditLogs.map((log) => (
                  <tr key={log._id} className="bg-surface hover:bg-background/40 transition-colors">
                    <td className="px-3 py-2.5 font-medium text-ink whitespace-nowrap">
                      {new Date(log.executedAt || log.createdAt).toLocaleString()}
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge
                        tone={
                          log.type === "auto_scanner"
                            ? "primary"
                            : log.type === "background_batch"
                            ? "info"
                            : "neutral"
                        }
                      >
                        {log.type === "auto_scanner"
                          ? "Auto Scanner"
                          : log.type === "background_batch"
                          ? "Background Job"
                          : "Manual Batch"}
                      </Badge>
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-emerald-600 dark:text-emerald-400">
                      {log.promotedCount || 0}
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-sky-600 dark:text-sky-400">
                      {log.graduatedCount || 0}
                    </td>
                    <td className="px-3 py-2.5 text-ink-soft">
                      {log.eligibleCount || 0} / {log.skippedCount || 0}
                    </td>
                    <td className="px-3 py-2.5 text-ink-soft whitespace-nowrap">
                      {log.runByName || "System"}
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge
                        tone={
                          log.status === "completed"
                            ? "success"
                            : log.status === "partial"
                            ? "warning"
                            : "danger"
                        }
                      >
                        {log.status || "completed"}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
        </>
      )}

      {/* Managed Sections Tab */}
      {activeMainTab === "sections" && (
        <div className="space-y-6">
          <Card
            title="Managed Academic Sections & Curriculum Tracks"
            icon={Layers}
            titleRight={
              <Badge tone="primary">
                {sections.length} Section{sections.length === 1 ? "" : "s"} Configured
              </Badge>
            }
          >
            <p className="text-sm text-ink-soft mb-4">
              Sections are institutional cohorts with defined curriculum specializations, maximum seat limits, physical classroom/hall allocations, and assigned faculty class advisors.
            </p>

            {/* Filter and Search Bar */}
            <div className="flex flex-col sm:flex-row gap-3 items-center justify-between mb-6 pb-4 border-b border-line">
              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 text-ink-faint absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Filter by section, title, track, or room..."
                  value={sectionSearchQuery}
                  onChange={(e) => setSectionSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 text-sm bg-surface border border-line rounded-xl text-ink focus:outline-none focus:border-primary transition"
                />
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <span className="text-xs text-ink-soft font-medium">Program:</span>
                <select
                  value={sectionFilterCourse}
                  onChange={(e) => setSectionFilterCourse(e.target.value)}
                  className="px-3 py-2 text-sm bg-surface border border-line rounded-xl text-ink focus:outline-none focus:border-primary transition"
                >
                  <option value="all">All Degree Programs</option>
                  {courses.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {sectionsLoading ? (
              <Skeleton rows={4} />
            ) : (() => {
              const filteredSections = sections.filter((s) => {
                if (sectionFilterCourse !== "all" && String(s.courseId?._id || s.courseId) !== String(sectionFilterCourse)) {
                  return false;
                }
                if (sectionSearchQuery.trim()) {
                  const q = sectionSearchQuery.toLowerCase();
                  const matchName = (s.name || "").toLowerCase().includes(q);
                  const matchTitle = (s.title || "").toLowerCase().includes(q);
                  const matchDesc = (s.description || "").toLowerCase().includes(q);
                  const matchRoom = (s.assignedRoom || "").toLowerCase().includes(q);
                  return matchName || matchTitle || matchDesc || matchRoom;
                }
                return true;
              });

              if (filteredSections.length === 0) {
                return (
                  <EmptyState
                    title="No Academic Sections Found"
                    description="Create managed sections with defined tracks (e.g. AI/ML, Cloud Computing) and room assignments, or click 'Discover Legacy' to import sections from past student enrollments."
                    icon={Layers}
                    action={
                      <div className="flex gap-2">
                        <Button variant="outline" size="sm" onClick={handleDiscoverLegacySections} leftIcon={Sparkles}>
                          Discover Legacy Sections
                        </Button>
                        <Button variant="primary" size="sm" onClick={openCreateSection} leftIcon={Plus}>
                          Create Section
                        </Button>
                      </div>
                    }
                  />
                );
              }

              return (
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredSections.map((sec) => {
                    const capacity = sec.maxCapacity || 60;
                    const enrolled = sec.currentEnrollmentCount || 0;
                    const pct = Math.min(100, Math.round((enrolled / capacity) * 100));
                    const isFull = enrolled >= capacity;

                    return (
                      <div
                        key={sec._id}
                        className="border border-line rounded-2xl p-4 bg-background/50 hover:border-primary/40 transition-all flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-base font-bold px-2.5 py-1 rounded-lg bg-primary-soft text-primary-dark border border-primary/20">
                                Section {sec.name}
                              </span>
                              <Badge tone={isFull ? "danger" : pct >= 80 ? "warning" : "success"}>
                                {isFull ? "Full" : `${capacity - enrolled} Seats Left`}
                              </Badge>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => openEditSection(sec)}
                                className="p-1.5 text-ink-soft hover:text-primary hover:bg-surface rounded-lg transition-colors"
                                title="Edit Section"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteSection(sec)}
                                className="p-1.5 text-ink-soft hover:text-rose-600 hover:bg-rose-500/10 rounded-lg transition-colors"
                                title="Delete Section"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <h4 className="font-bold text-ink mt-3 text-sm">
                            {sec.title || `Section ${sec.name}`}
                          </h4>

                          {sec.description && (
                            <p className="text-xs text-ink-soft mt-1 line-clamp-2 italic">
                              "{sec.description}"
                            </p>
                          )}

                          <div className="mt-3 space-y-1.5 text-xs text-ink-muted">
                            <div className="flex items-center gap-2">
                              <GraduationCap className="w-3.5 h-3.5 text-primary" />
                              <span className="font-medium text-ink">
                                {sec.courseId?.name || "Program"} ({sec.branch || "General"})
                              </span>
                              <span className="text-ink-faint">• Sem {sec.semester}</span>
                            </div>

                            {sec.assignedRoom && (
                              <div className="flex items-center gap-2">
                                <Building className="w-3.5 h-3.5 text-ink-faint" />
                                <span>Room: <strong>{sec.assignedRoom}</strong></span>
                              </div>
                            )}

                            {sec.classAdvisorId && (
                              <div className="flex items-center gap-2">
                                <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                                <span>
                                  Advisor: <strong>{sec.classAdvisorId?.name || "Faculty Member"}</strong>
                                </span>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Capacity Meter */}
                        <div className="mt-4 pt-3 border-t border-line">
                          <div className="flex items-center justify-between text-xs mb-1.5 font-medium">
                            <span className="text-ink-soft flex items-center gap-1">
                              <Users className="w-3 h-3" /> Live Roster
                            </span>
                            <span className={isFull ? "text-rose-600 font-bold" : "text-ink"}>
                              {enrolled} / {capacity} ({pct}%)
                            </span>
                          </div>
                          <div className="w-full bg-line rounded-full h-2 overflow-hidden">
                            <div
                              className={`h-2 rounded-full transition-all duration-300 ${
                                isFull ? "bg-rose-500" : pct >= 80 ? "bg-amber-500" : "bg-emerald-500"
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </Card>
        </div>
      )}

      {/* Course modal */}
      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={editingCourse ? "Edit Course" : "Add Course"}
        subtitle="Define the program and its branch term structures"
        size="lg"
        error={error}
      >
        <form onSubmit={saveCourse} className="space-y-4">
          <div className="grid md:grid-cols-2 gap-4">
            <Input label="Course Name *" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Bachelor of Technology" required />
            <Input label="Course Code *" value={form.code} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))} placeholder="BTECH" required />
            <Input label="Default Duration (years)" type="number" min="1" value={form.durationYears} onChange={(e) => setForm((f) => ({ ...f, durationYears: e.target.value }))} />
            <Input label="Semesters per Year" value="2 (Fixed per Academic Rules)" disabled readOnly className="bg-background cursor-not-allowed opacity-75" />
          </div>
          <Input label="Description" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="Optional program description" />

          <div className="border border-line rounded-xl p-4 bg-background/40">
            <div className="flex items-center justify-between mb-3">
              <div>
                <p className="text-sm font-semibold text-ink">Course Default Fee Structure</p>
                <p className="text-xs text-ink-faint">Base tuition fees for this program (can be overridden per branch below)</p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input type="checkbox" checked={form.feeStructure.enabled} onChange={(e) => setForm((f) => ({ ...f, feeStructure: { ...f.feeStructure, enabled: e.target.checked } }))} className="sr-only peer" />
                <div className="w-9 h-5 bg-line rounded-full peer peer-checked:bg-primary transition-colors after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-full" />
              </label>
            </div>
            {form.feeStructure.enabled && (
              <div className="grid md:grid-cols-2 gap-4">
                <Input label="Default Course Fee (INR)" type="number" min="0" step="0.01" value={form.feeStructure.totalFee} onChange={(e) => setForm((f) => ({ ...f, feeStructure: { ...f.feeStructure, totalFee: e.target.value } }))} placeholder="e.g. 120000" required />
                <div className="md:col-span-2">
                  <Input label="Fee Description" value={form.feeStructure.description} onChange={(e) => setForm((f) => ({ ...f, feeStructure: { ...f.feeStructure, description: e.target.value } }))} placeholder="e.g. Base tuition fee for program" />
                </div>
              </div>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm font-semibold text-ink">Branches & Branch-Specific Fees</p>
              <Button type="button" variant="outline" size="sm" onClick={addBranch} leftIcon={Plus}>Add Branch</Button>
            </div>
            {form.branches.map((b, idx) => (
              <div key={idx} className="grid grid-cols-2 md:grid-cols-12 gap-3 mb-3 items-end p-3 border border-line rounded-xl bg-background/40">
                <div className="md:col-span-3">
                  <Input label="Branch name" value={b.name} onChange={(e) => updateBranch(idx, "name", e.target.value)} placeholder="Computer Science" />
                </div>
                <div className="md:col-span-2">
                  <Input label="Code" value={b.code} onChange={(e) => updateBranch(idx, "code", e.target.value.toUpperCase())} placeholder="CSE" />
                </div>
                <div className="md:col-span-2">
                  <Input label="Years" type="number" min="1" value={b.durationYears} onChange={(e) => updateBranch(idx, "durationYears", e.target.value)} />
                </div>
                <div className="md:col-span-2">
                  <Input label="Total Sem" type="number" min="1" value={b.totalSemesters} onChange={(e) => updateBranch(idx, "totalSemesters", e.target.value)} />
                </div>
                <div className="md:col-span-2">
                  <Input label="Branch Fee (INR)" type="number" min="0" value={b.feeAmount || ""} onChange={(e) => updateBranch(idx, "feeAmount", e.target.value)} placeholder="Branch fee" hint="Overrides base fee" />
                </div>
                <div className="md:col-span-1 flex justify-end pb-1">
                  <button type="button" onClick={() => removeBranch(idx)} className="p-2 text-ink-faint hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors" title="Remove branch">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
            <p className="text-xs text-ink-faint">Example: BTech → CSE (4 yrs / 8 sem), ECE (4 yrs / 8 sem); MBBS → 5.5 yrs / 11 sem; BA → 3 yrs / 6 sem.</p>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="outline" onClick={() => setShowModal(false)}>Cancel</Button>
            <Button type="submit" loading={saving} leftIcon={Save}>{editingCourse ? "Update Course" : "Create Course"}</Button>
          </div>
        </form>
      </Modal>

      {/* Bulk Assign Course Modal */}
      <Modal
        isOpen={showBulkAssignCourse}
        onClose={() => setShowBulkAssignCourse(false)}
        title="Assign Course to Students"
        subtitle="Select a course and branch for unassigned students"
        size="md"
        error={error}
      >
        <form onSubmit={handleBulkAssignCourse} className="space-y-4">
          <p className="text-xs text-ink-soft">
            Assigning a course sets the academic foundation (branches, duration, and total semesters) needed for automated semester advancement.
          </p>

          <div>
            <Select
              label="Target Course *"
              value={assignTargetCourse}
              onChange={(e) => {
                setAssignTargetCourse(e.target.value);
                setAssignTargetBranch("");
              }}
              required
            >
              <option value="">Select course</option>
              {courses.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name} ({c.code})
                </option>
              ))}
            </Select>
          </div>

          {targetBranches.length > 0 && (
            <div>
              <Select
                label="Branch / Stream (Optional)"
                value={assignTargetBranch}
                onChange={(e) => setAssignTargetBranch(e.target.value)}
              >
                <option value="">Default (no specific branch)</option>
                {targetBranches.map((b, i) => (
                  <option key={b.name + i} value={b.name}>
                    {b.name} ({b.totalSemesters} semesters)
                  </option>
                ))}
              </Select>
            </div>
          )}

          <div className="pt-2 border-t border-line/60">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-ink">
                Target Students ({(preview.missingCourseStudents || []).length} unassigned)
              </span>
              <span className="text-xs text-ink-soft">
                {assignSelectedStudents.size} selected
              </span>
            </div>
            <div className="max-h-48 overflow-y-auto space-y-1.5 border border-line rounded-lg p-2 bg-background/50 text-xs">
              {(preview.missingCourseStudents || []).map((s) => (
                <label
                  key={s._id}
                  className="flex items-center gap-2 p-1 rounded hover:bg-surface cursor-pointer text-ink"
                >
                  <input
                    type="checkbox"
                    checked={assignSelectedStudents.has(s._id)}
                    onChange={() => {
                      setAssignSelectedStudents((prev) => {
                        const next = new Set(prev);
                        if (next.has(s._id)) next.delete(s._id);
                        else next.add(s._id);
                        return next;
                      });
                    }}
                    className="w-3.5 h-3.5 accent-primary"
                  />
                  <span className="font-medium">{s.name}</span>
                  <span className="text-ink-soft font-mono">({s.rollNo})</span>
                  <span className="text-ink-faint ml-auto">Sem {s.semester || 1}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-3 border-t border-line">
            <Button type="button" variant="outline" size="sm" onClick={() => setShowBulkAssignCourse(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" loading={assigning} leftIcon={Check}>
              Assign Course ({assignSelectedStudents.size})
            </Button>
          </div>
        </form>
      </Modal>

      {/* Section Create / Edit Modal */}
      <Modal
        isOpen={showSectionModal}
        onClose={() => setShowSectionModal(false)}
        title={editingSection ? "Edit Academic Section & Track" : "Create Managed Academic Section"}
        subtitle="Configure physical cohort, curriculum specialization, classroom allocation, and seat caps"
        size="md"
        error={error}
      >
        <form onSubmit={handleSaveSection} className="space-y-4">
          <DraftRestoredBanner
            hasDraft={hasSectionDraft && !editingSection}
            draftRestoredTime={sectionDraftTime}
            onDiscard={() => discardSectionDraft({
              name: "",
              title: "",
              description: "",
              courseId: courses[0]?._id || "",
              branch: courses[0]?.branches?.[0]?.name || "",
              academicYear: `${new Date().getFullYear()}-${new Date().getFullYear() + 1}`,
              semester: 1,
              maxCapacity: 60,
              assignedRoom: "",
              classAdvisorId: "",
            })}
          />
          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Section Code *"
              value={sectionForm.name}
              onChange={(e) => setSectionForm((f) => ({ ...f, name: e.target.value.toUpperCase() }))}
              placeholder="e.g. A, B, SA, AIML-1"
              required
            />
            <Input
              label="Max Student Capacity *"
              type="number"
              min="1"
              max="500"
              value={sectionForm.maxCapacity}
              onChange={(e) => setSectionForm((f) => ({ ...f, maxCapacity: e.target.value }))}
              required
            />
          </div>

          <Input
            label="Section Title *"
            value={sectionForm.title}
            onChange={(e) => setSectionForm((f) => ({ ...f, title: e.target.value }))}
            placeholder="e.g. Section SA: Specialized in AI & Machine Learning"
            required
          />

          <div>
            <label className="text-xs font-semibold text-ink mb-1.5 block">
              Curriculum Specialization / Track Description
            </label>
            <textarea
              value={sectionForm.description}
              onChange={(e) => setSectionForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Describe curriculum focus, lab schedule, or honors track (e.g., Advanced AI/ML cohort with GPU lab access)..."
              rows={3}
              className="w-full px-3.5 py-2.5 text-sm bg-surface border border-line rounded-xl text-ink focus:outline-none focus:border-primary transition"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-ink mb-1.5 block">Degree Program *</label>
              <select
                value={sectionForm.courseId}
                onChange={(e) => {
                  const selCourse = courses.find((c) => String(c._id) === String(e.target.value));
                  setSectionForm((f) => ({
                    ...f,
                    courseId: e.target.value,
                    branch: selCourse?.branches?.[0]?.name || "",
                  }));
                }}
                className="w-full px-3 py-2 text-sm bg-surface border border-line rounded-xl text-ink focus:outline-none focus:border-primary transition"
                required
              >
                <option value="">Select Degree Course</option>
                {courses.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-ink mb-1.5 block">Branch / Discipline *</label>
              <select
                value={sectionForm.branch}
                onChange={(e) => setSectionForm((f) => ({ ...f, branch: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-surface border border-line rounded-xl text-ink focus:outline-none focus:border-primary transition"
                required
              >
                <option value="">Select Branch</option>
                {(() => {
                  const currCourse = courses.find((c) => String(c._id) === String(sectionForm.courseId));
                  const bList = currCourse?.branches?.filter((b) => b.isActive !== false) || [];
                  return bList.map((b) => (
                    <option key={b._id || b.name} value={b.name}>
                      {b.name} ({b.code})
                    </option>
                  ));
                })()}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Assigned Classroom / Hall"
              value={sectionForm.assignedRoom}
              onChange={(e) => setSectionForm((f) => ({ ...f, assignedRoom: e.target.value }))}
              placeholder="e.g. Hall 302, Tech Block B"
            />

            <div>
              <label className="text-xs font-semibold text-ink mb-1.5 block">Faculty Class Advisor</label>
              <select
                value={sectionForm.classAdvisorId}
                onChange={(e) => setSectionForm((f) => ({ ...f, classAdvisorId: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-surface border border-line rounded-xl text-ink focus:outline-none focus:border-primary transition"
              >
                <option value="">No Advisor Assigned</option>
                {teachers.map((t) => (
                  <option key={t._id} value={t._id}>
                    {t.name} ({t.email})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Semester"
              type="number"
              min="1"
              max="16"
              value={sectionForm.semester}
              onChange={(e) => setSectionForm((f) => ({ ...f, semester: e.target.value }))}
            />
            <Input
              label="Academic Year"
              value={sectionForm.academicYear}
              onChange={(e) => setSectionForm((f) => ({ ...f, academicYear: e.target.value }))}
              placeholder="e.g. 2026-2027"
            />
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-line">
            <Button type="button" variant="outline" onClick={() => setShowSectionModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={savingSection} leftIcon={Save}>
              {editingSection ? "Update Section" : "Save Section"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Bulk import courses */}
      <BulkImportModal
        isOpen={showBulkImport}
        onClose={() => setShowBulkImport(false)}
        endpoint="/academic/courses/bulk"
        bodyKey="courses"
        itemLabel="courses"
        example={BULK_COURSES_EXAMPLE}
        columns={BULK_COURSES_COLUMNS}
        exportData={courses.map((c) => ({
          name: c.name,
          code: c.code,
          description: c.description || "",
          durationYears: c.durationYears,
          semestersPerYear: 2,
          totalFee: c.feeStructure?.totalFee || 0,
          branches: JSON.stringify((c.branches || []).filter((b) => b.isActive !== false).map((b) => ({
            name: b.name,
            code: b.code,
            durationYears: b.durationYears,
            totalSemesters: b.totalSemesters,
            feeAmount: b.feeStructure?.totalFee || b.feeAmount || 0,
          }))),
        }))}
        onImported={() => {
          setShowBulkImport(false);
          loadAll();
        }}
      />
    </div>
  );
};

export default AcademicStructure;
