// src/component/Dashboard/index.jsx (Revamped Student Workspace — Modular Bento Grid)
import React, { useEffect, useState, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, RefreshCw, Download } from "lucide-react";

import api from "../../utils/api";
import { logError } from "../../utils/logger";
import { useTheme } from "../../contexts/ThemeContexts";
import DashboardHeader from "../common/ui/DashboardHeader";
import Button from "../common/ui/Button";
import Modal from "../common/ui/Modal";
import StudentTurnstilePass from "../CampusAccess/StudentTurnstilePass";
import { Input, Select, Textarea } from "../common/ui/Input";
import UniversalSpinner from "../common/ui/UniversalSpinner";
import { formatDateTime, getLocalTodayStr } from "../../utils/dateUtils";
import { useNotifications } from "../../contexts/NotificationContext";

import DigitalPassportCard from "./DigitalPassportCard";
import UGCComplianceGauge from "./UGCComplianceGauge";
import TodayScheduleGrid from "./TodayScheduleGrid";
import SubjectBreakdown from "./SubjectBreakdown";
import EventRolesPanel from "./EventRolesPanel";
import CalendarStrip from "./CalendarStrip";
import AlertsFeed from "./AlertsFeed";
import TicketsList from "./TicketsList";

function hexToRgbStr(hex = "#6366f1") {
  const h = hex.replace("#", "");
  const r = parseInt(h.substring(0, 2), 16);
  const g = parseInt(h.substring(2, 4), 16);
  const b = parseInt(h.substring(4, 6), 16);
  return `${r} ${g} ${b}`;
}

export default function StudentDashboard({ userId, userName, userEmail }) {
  const { colors } = useTheme();
  const primary = colors?.primary || "#1d4ed8";
  const secondary = colors?.secondary || "#4f46e5";

  const cssVars = {
    "--theme-primary": primary,
    "--theme-secondary": secondary,
    "--theme-primary-rgb": hexToRgbStr(primary),
  };

  const navigate = useNavigate();
  const currentUserId = localStorage.getItem("userId") || localStorage.getItem("token");

  // ── States ─────────────────────────────────────────────────────────────────
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Data states
  const { alerts = [] } = useNotifications();
  const [profile, setProfile] = useState(null);
  const [attendance, setAttendance] = useState(null);
  const [subjectStats, setSubjectStats] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [timetable, setTimetable] = useState([]);
  const [eventAssignments, setEventAssignments] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [enrolledSubjects, setEnrolledSubjects] = useState([]);

  // Modals
  const [isProofModalOpen, setIsProofModalOpen] = useState(false);
  const [showFastPassModal, setShowFastPassModal] = useState(false);
  const [selectedNotice, setSelectedNotice] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [fileContent, setFileContent] = useState(null);

  // Ticket creation form
  const [ticketForm, setTicketForm] = useState({
    subjectId: "",
    reasonDescription: "",
    absenceDate: getLocalTodayStr(),
    files: [],
  });
  const [submittingTicket, setSubmittingTicket] = useState(false);

  // ── Fetch All Data ─────────────────────────────────────────────────────────
  const fetchData = useCallback(async (isSilent = false) => {
    if (!currentUserId) return;
    try {
      if (!isSilent) setLoading(true);
      else setRefreshing(true);

      const [profRes, attRes, tickRes, calRes, subRes] =
        await Promise.allSettled([
          api.get("/users/profile"),
          api.get("/attendance/student/stats").catch(() => api.get("/attendance/stats")),
          api.get("/tickets/student").catch(() => api.get("/tickets/my-tickets")),
          api.get("/calendar").catch(() => ({ data: { data: [] } })),
          api.get("/subjects/student/enrolled").catch(() => api.get("/subjects/all")),
        ]);

      let userSec = "A";
      if (profRes.status === "fulfilled") {
        const u = profRes.value.data?.user || profRes.value.data?.data || profRes.value.data;
        setProfile(u);
        if (u?.section) userSec = u.section;
      }

      if (attRes.status === "fulfilled") {
        const d = attRes.value.data?.data || attRes.value.data || {};
        setAttendance(d.overall || d.overallStats || d);
        const statsList =
          d.subjectWiseStats ||
          d.bySubject ||
          d.subjectStats ||
          [];
        setSubjectStats(Array.isArray(statsList) ? statsList : []);
      }

      if (tickRes.status === "fulfilled") {
        const tData = tickRes.value.data;
        setTickets(
          Array.isArray(tData?.tickets)
            ? tData.tickets
            : Array.isArray(tData?.data)
            ? tData.data
            : Array.isArray(tData)
            ? tData
            : []
        );
      }

      if (calRes.status === "fulfilled") {
        const cList = calRes.value.data?.data || calRes.value.data || [];
        setHolidays(Array.isArray(cList) ? cList : []);
      }

      if (subRes.status === "fulfilled") {
        const sList =
          subRes.value.data?.subjects ||
          subRes.value.data?.data?.subjects ||
          subRes.value.data?.data ||
          subRes.value.data ||
          [];
        setEnrolledSubjects(Array.isArray(sList) ? sList : []);
      }

      // Fetch timetable for today's schedule
      try {
        const ttRes = await api.get(`/timetable/section/${userSec}`);
        const ttList = ttRes.data?.data || ttRes.data?.timetable || ttRes.data || [];
        setTimetable(Array.isArray(ttList) ? ttList : []);
      } catch {
        setTimetable([]);
      }

      // Fetch dynamic event role assignments for this student
      try {
        const assignRes = await api.get('/events/my-assignments');
        if (assignRes.data?.success) {
          setEventAssignments(assignRes.data.data || []);
        }
      } catch {
        setEventAssignments([]);
      }
    } catch (err) {
      logError("Student Dashboard fetch", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [currentUserId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // ── Derived Data ───────────────────────────────────────────────────────────
  const activeEventAssignments = useMemo(() => {
    return eventAssignments.filter((assignment) => {
      const ev = assignment.eventId;
      if (!ev) return false;
      const isPast = new Date() > new Date(ev.endDate);
      const isConcluded = ev.status === 'Completed' || ev.status === 'Cancelled' || isPast;
      return !isConcluded;
    });
  }, [eventAssignments]);

  const concludedEventAssignments = useMemo(() => {
    return eventAssignments.filter((assignment) => {
      const ev = assignment.eventId;
      if (!ev) return false;
      const isPast = new Date() > new Date(ev.endDate);
      const isConcluded = ev.status === 'Completed' || ev.status === 'Cancelled' || isPast;
      return isConcluded;
    });
  }, [eventAssignments]);

  const currentDayName = useMemo(() => {
    const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    return days[new Date().getDay()];
  }, []);

  const timeOfDay = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return "morning";
    if (hour < 17) return "afternoon";
    return "evening";
  }, []);

  const todaySchedule = useMemo(() => {
    return timetable.filter((item) => {
      const d = item.day || item.dayOfWeek || "";
      return d.toLowerCase() === currentDayName.toLowerCase();
    });
  }, [timetable, currentDayName]);

  const totalClasses = attendance?.totalClasses ?? attendance?.total ?? 0;
  const attendedClasses = attendance?.attendedClasses ?? attendance?.presentCount ?? attendance?.present ?? attendance?.attendedCount ?? 0;
  const absentClasses = attendance?.absentClasses ?? attendance?.absentCount ?? attendance?.absent ?? Math.max(0, totalClasses - attendedClasses);

  const overallPercent = useMemo(() => {
    if (totalClasses > 0) {
      return Math.round((attendedClasses / totalClasses) * 1000) / 10;
    }
    const p =
      attendance?.overallPercentage ??
      attendance?.percentage ??
      attendance?.compliancePercentage ??
      attendance?.attendancePercentage;
    if (typeof p === "number" && p > 0) return Math.round(p * 10) / 10;
    return null;
  }, [attendance, totalClasses, attendedClasses]);

  const ugcSafetyMargin = useMemo(() => {
    if (totalClasses === 0 || overallPercent === null) {
      return {
        status: "new",
        canMissCount: 0,
        mustAttendCount: 0,
        message: "Attendance tracking commences with your first conducted lecture.",
      };
    }

    if (overallPercent >= 75) {
      const buffer = Math.max(0, Math.floor((4 * attendedClasses) / 3 - totalClasses));
      return {
        status: "safe",
        canMissCount: buffer,
        mustAttendCount: 0,
        message:
          buffer === 0
            ? "On the borderline: Missing even 1 class will drop you below statutory 75%."
            : `Safe buffer: You can miss up to ${buffer} ${buffer === 1 ? "class" : "classes"} and remain >= 75%.`,
      };
    } else {
      const deficit = Math.max(1, Math.ceil(3 * totalClasses - 4 * attendedClasses));
      return {
        status: "deficit",
        canMissCount: 0,
        mustAttendCount: deficit,
        message: `Recovery required: Attend next ${deficit} consecutive ${deficit === 1 ? "class" : "classes"} to cross 75%.`,
      };
    }
  }, [totalClasses, attendedClasses, overallPercent]);

  const displaySubjects = useMemo(() => {
    if (enrolledSubjects && enrolledSubjects.length > 0) {
      return enrolledSubjects.map((sub) => {
        const subId = String(sub._id || sub.id || "");
        const subCode = String(sub.subjectCode || "").toUpperCase();

        const stat = subjectStats.find(
          (s) =>
            (s.subjectId && String(s.subjectId) === subId) ||
            (s._id && String(s._id) === subId) ||
            (s.subjectCode && String(s.subjectCode).toUpperCase() === subCode)
        );

        const present = stat ? (stat.presentClasses ?? stat.presentCount ?? stat.attendedClasses ?? 0) : 0;
        const total = stat ? (stat.totalClasses ?? stat.total ?? 0) : 0;
        const absent = stat ? (stat.absentClasses ?? stat.absentCount ?? Math.max(0, total - present)) : 0;
        const hasAttendance = total > 0;

        const pct = hasAttendance
          ? (typeof stat?.percentage === "number"
              ? Math.round(stat.percentage * 10) / 10
              : Math.round((present / total) * 1000) / 10)
          : null;

        return {
          id: subId || subCode,
          subjectCode: sub.subjectCode || stat?.subjectCode || "SUB",
          subjectName: sub.subjectName || stat?.subjectName || "Course Subject",
          percentage: pct,
          present,
          total,
          absent,
          hasAttendance,
        };
      });
    }

    if (subjectStats && subjectStats.length > 0) {
      return subjectStats.map((sub, idx) => {
        const present = sub.presentClasses ?? sub.presentCount ?? sub.attendedClasses ?? 0;
        const total = sub.totalClasses ?? sub.total ?? 0;
        const absent = sub.absentClasses ?? sub.absentCount ?? Math.max(0, total - present);
        const hasAttendance = total > 0;
        const pct = hasAttendance
          ? (typeof sub.percentage === "number"
              ? Math.round(sub.percentage * 10) / 10
              : Math.round((present / total) * 1000) / 10)
          : null;

        return {
          id: sub.subjectId || sub._id || idx,
          subjectCode: sub.subjectCode || "SUB",
          subjectName: sub.subjectName || "Subject Name",
          percentage: pct,
          present,
          total,
          absent,
          hasAttendance,
        };
      });
    }

    return [];
  }, [enrolledSubjects, subjectStats]);

  const activeSubjectsCount = useMemo(() => {
    return displaySubjects.filter((s) => s.hasAttendance).length;
  }, [displaySubjects]);

  const safeSubjectsCount = useMemo(() => {
    return displaySubjects.filter((s) => s.hasAttendance && s.percentage >= 75).length;
  }, [displaySubjects]);

  const pendingTicketsCount = useMemo(() => {
    return tickets.filter((t) => (t.verificationStatus || t.status) === "pending").length;
  }, [tickets]);

  // ── Actions ────────────────────────────────────────────────────────────────
  const handleFileClick = async (ticketId, file) => {
    try {
      const fileId = file.id || file._id;
      const res = await api.get(`/tickets/${ticketId}/files/${fileId}`, {
        responseType: "blob",
      });
      const fileType = res.headers["content-type"] || "";
      const url = URL.createObjectURL(res.data);
      if (fileType.startsWith("image/")) {
        setFileContent({ type: "image", content: url });
      } else if (fileType === "application/pdf") {
        setFileContent({ type: "pdf", content: url });
      } else {
        setFileContent({
          type: "download",
          content: url,
          fileName: file.originalName || file.filename || "document",
        });
      }
      setSelectedFile({ ticketId, file });
    } catch {
      setFileContent({ type: "error", content: "Error loading proof preview." });
    }
  };

  const handleCreateTicket = async (e) => {
    e.preventDefault();
    if (!ticketForm.subjectId || !ticketForm.reasonDescription.trim()) {
      window.notifyToast?.("Please select a subject and describe the reason.", "error");
      return;
    }

    try {
      setSubmittingTicket(true);
      const formData = new FormData();
      formData.append("subjectId", ticketForm.subjectId);
      formData.append("reasonDescription", ticketForm.reasonDescription);
      formData.append("absenceDate", ticketForm.absenceDate);
      if (ticketForm.files && ticketForm.files.length > 0) {
        for (let i = 0; i < ticketForm.files.length; i++) {
          formData.append("files", ticketForm.files[i]);
        }
      }

      await api.post("/tickets", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      setIsProofModalOpen(false);
      setTicketForm({
        subjectId: "",
        reasonDescription: "",
        absenceDate: getLocalTodayStr(),
        files: [],
      });
      fetchData(true);
    } catch (err) {
      window.notifyToast?.(err.response?.data?.message || "Error submitting absence proof.", "error");
    } finally {
      setSubmittingTicket(false);
    }
  };

  // ── Render ─────────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center">
        <UniversalSpinner size="lg" label="Loading Workspace..." />
      </div>
    );
  }

  const studentName = profile?.name || userName || localStorage.getItem("userName") || "Student";
  const firstName = studentName.split(" ")[0];
  const branch = profile?.branch || profile?.course || "CSE";

  const now = new Date();
  const currentMonthIdx = now.getMonth();
  const currentYear = now.getFullYear();
  const currentMonthName = now.toLocaleString("default", { month: "long" });
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const sortedHolidays = [...holidays].sort((a, b) => {
    const da = new Date(a.date || a.startDate || 0);
    const db = new Date(b.date || b.startDate || 0);
    return da - db;
  });

  const currentMonthEvents = sortedHolidays.filter((e) => {
    const d = new Date(e.date || e.startDate);
    return d.getMonth() === currentMonthIdx && d.getFullYear() === currentYear;
  });

  const upcomingEvents = sortedHolidays.filter((e) => {
    const d = new Date(e.date || e.startDate);
    return d >= todayStart;
  });

  const displayedCalendarEvents =
    currentMonthEvents.length > 0
      ? currentMonthEvents
      : (upcomingEvents.length > 0 ? upcomingEvents.slice(0, 5) : sortedHolidays.slice(0, 5));
  const section = profile?.section || "A";
  const semester = profile?.semester || 1;
  const rollNo = profile?.rollNo || "N/A";

  return (
    <div style={cssVars} className="space-y-6 font-sans antialiased text-ink">
      {/* Shared Dashboard Header Strip */}
      <DashboardHeader
        greeting={`Good ${timeOfDay}, ${firstName}`}
        badge={overallPercent !== null ? `${overallPercent}% Overall Attendance` : "Enrolled Student"}
        meta={`${branch} • Section ${section} • Semester ${semester} • Roll: ${rollNo}`}
        highlightAction={
          <Button
            variant="primary"
            size="sm"
            onClick={() => setIsProofModalOpen(true)}
            leftIcon={Plus}
          >
            Submit Leave Proof
          </Button>
        }
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => fetchData(true)}
            loading={refreshing}
            leftIcon={RefreshCw}
          >
            Sync
          </Button>
        }
      />

      {/* Main Content Space */}
      <div className="space-y-6">
        {/* Dedicated Active Event Assigned Roles & Duties Section */}
        <EventRolesPanel
          activeEventAssignments={activeEventAssignments}
          concludedEventAssignments={concludedEventAssignments}
          onNavigateEvent={(eventId) => navigate(`/events/${eventId}`)}
        />

        {/* Top Dual Bento: Digital ID [5 cols] + Attendance Buffer Gauge [7 cols] */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <DigitalPassportCard
            profile={profile}
            studentName={studentName}
            firstName={firstName}
            rollNo={rollNo}
            branch={branch}
            section={section}
            semester={semester}
            onShowPass={() => setShowFastPassModal(true)}
          />

          <UGCComplianceGauge
            attendance={attendance}
            overallPercent={overallPercent}
            totalClasses={totalClasses}
            attendedClasses={attendedClasses}
            absentClasses={absentClasses}
            ugcSafetyMargin={ugcSafetyMargin}
            subjectPercentages={displaySubjects.map((s) => Number(s.percentage ?? s.attendancePercentage ?? 0)).filter((n) => !Number.isNaN(n))}
          />
        </div>

        {/* Today's Schedule & Academic Agenda Strip */}
        <TodayScheduleGrid
          todaySchedule={todaySchedule}
          currentDayName={currentDayName}
          onViewTimetable={() => navigate("/timetable")}
        />

        {/* Subject Breakdown */}
        <SubjectBreakdown
          displaySubjects={displaySubjects}
          activeSubjectsCount={activeSubjectsCount}
          safeSubjectsCount={safeSubjectsCount}
          onViewAll={() => navigate("/student/subjects")}
          onViewAttendanceHistory={() => navigate("/attendance-history")}
        />

        {/* 3-Card Row (Calendar + Notices + Leave Proofs) */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
          <CalendarStrip
            displayedCalendarEvents={displayedCalendarEvents}
            currentMonthEvents={currentMonthEvents}
            upcomingEvents={upcomingEvents}
            currentMonthName={currentMonthName}
            totalHolidays={holidays.length}
            onViewCalendar={() => navigate("/calendar")}
          />

          <AlertsFeed
            alerts={alerts}
            onSelectNotice={(notice) => setSelectedNotice(notice)}
            onViewAllAlerts={() => navigate("/student/alerts")}
          />

          <TicketsList
            tickets={tickets}
            pendingTicketsCount={pendingTicketsCount}
            onCreateProof={() => setIsProofModalOpen(true)}
            onFileClick={handleFileClick}
          />
        </div>
      </div>

      {/* Proof Request Submission Modal */}
      <Modal
        isOpen={isProofModalOpen}
        onClose={() => setIsProofModalOpen(false)}
        title="Submit Absence / Medical Proof"
        size="lg"
      >
        <form onSubmit={handleCreateTicket} className="space-y-4">
          <Select
            label="Subject / Course"
            value={ticketForm.subjectId}
            onChange={(e) => setTicketForm((f) => ({ ...f, subjectId: e.target.value }))}
            required
          >
            <option value="">-- Choose Subject --</option>
            {enrolledSubjects.map((s) => (
              <option key={s.id || s._id} value={s.id || s._id}>
                {s.subjectName} ({s.subjectCode})
              </option>
            ))}
          </Select>

          <Input
            label="Absence Date"
            type="date"
            value={ticketForm.absenceDate}
            onChange={(e) => setTicketForm((f) => ({ ...f, absenceDate: e.target.value }))}
            required
          />

          <Textarea
            label="Reason for Absence"
            value={ticketForm.reasonDescription}
            onChange={(e) => setTicketForm((f) => ({ ...f, reasonDescription: e.target.value }))}
            placeholder="Explain the reason (e.g. Medical emergency, University sports event, etc.)"
            rows={3}
            required
          />

          <div>
            <label className="text-xs font-semibold text-ink-soft block mb-1.5">
              Attach Supporting Documents (Doctor's Note, Certificates)
            </label>
            <input
              type="file"
              multiple
              onChange={(e) => setTicketForm((f) => ({ ...f, files: Array.from(e.target.files) }))}
              className="w-full text-xs text-ink file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-primary/10 file:text-primary hover:file:bg-primary/20 cursor-pointer"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setIsProofModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" type="submit" loading={submittingTicket}>
              Submit to Faculty
            </Button>
          </div>
        </form>
      </Modal>

      {/* Notice Inspection Modal */}
      <Modal
        isOpen={!!selectedNotice}
        onClose={() => setSelectedNotice(null)}
        title={selectedNotice?.title || "Notice Details"}
      >
        <div className="space-y-3">
          <p className="text-xs text-ink-faint">
            Published on {formatDateTime(selectedNotice?.createdAt, "")}
          </p>
          <div className="p-4 bg-background rounded-2xl border border-line text-xs text-ink leading-relaxed whitespace-pre-wrap">
            {selectedNotice?.message}
          </div>
        </div>
      </Modal>

      {/* Document Preview Modal */}
      <Modal
        isOpen={!!selectedFile}
        onClose={() => {
          setSelectedFile(null);
          setFileContent(null);
        }}
        title="Document Preview"
        size="xl"
      >
        {fileContent?.type === "image" && (
          <div className="flex justify-center p-2 bg-background rounded-2xl border border-line">
            <img
              src={fileContent.content}
              alt="Preview"
              className="max-w-full max-h-[70vh] object-contain rounded-xl"
            />
          </div>
        )}
        {fileContent?.type === "pdf" && (
          <iframe
            src={fileContent.content}
            title="PDF Viewer"
            className="w-full h-[70vh] rounded-2xl border border-line"
          />
        )}
        {fileContent?.type === "download" && (
          <div className="text-center py-10">
            <Download className="w-8 h-8 text-primary mx-auto mb-3" />
            <p className="text-xs font-semibold text-ink mb-4">
              Preview not supported directly in browser.
            </p>
            <a
              href={fileContent.content}
              download={fileContent.fileName}
              className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-on-primary text-xs font-semibold rounded-xl hover:opacity-90 transition"
            >
              <Download className="w-3.5 h-3.5" />
              Download Document
            </a>
          </div>
        )}
        {fileContent?.type === "error" && (
          <div className="p-6 text-center text-status-error-text text-xs">
            <p>{fileContent.content}</p>
          </div>
        )}
      </Modal>

      {/* Turnstile Fast-Pass Modal */}
      <Modal
        isOpen={showFastPassModal}
        onClose={() => setShowFastPassModal(false)}
        title="Campus Turnstile Fast-Pass"
        size="md"
      >
        <div className="space-y-4 py-1">
          <StudentTurnstilePass />
          <div className="pt-2 text-center">
            <Button
              variant="outline"
              size="sm"
              className="w-full justify-center"
              onClick={() => setShowFastPassModal(false)}
            >
              Done / Close
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
