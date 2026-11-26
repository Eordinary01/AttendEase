// src/components/MarkAttendance.jsx
import React, { useEffect, useState, Fragment, useRef, useMemo } from "react";
import { Listbox, Transition } from "@headlessui/react";
import {
  Calendar,
  Book,
  Check,
  ChevronDown,
  Users,
  AlertCircle,
  Search,
  RefreshCw,
  Clock,
  Loader2,
  UserCheck,
  UserX,
  CheckCircle,
  XCircle,
  Wifi,
  WifiOff,
  Lock,
  Award,
  ShieldCheck,
} from "lucide-react";
import api from "../../utils/api";
import { formatDateReadable, getLocalTodayStr } from "../../utils/dateUtils";
import { useTheme } from "../../contexts/ThemeContexts";
import { motion, AnimatePresence } from "framer-motion";
import {
  initOfflineSync,
  saveToOfflineQueue,
  getPendingSyncCount,
  triggerOfflineSync,
  onSyncEvent,
} from "../../utils/offlineSync";
import DashboardHeader from "../common/ui/DashboardHeader";
import Card from "../common/ui/Card";
import StatTile from "../common/ui/StatTile";
import Button from "../common/ui/Button";
import EmptyState from "../common/ui/EmptyState";

function hexToRgbStr(hex = "#6366f1") {
  const h = hex.replace("#", "");
  const r = parseInt(h.substring(0, 2), 16);
  const g = parseInt(h.substring(2, 4), 16);
  const b = parseInt(h.substring(4, 6), 16);
  return `${r} ${g} ${b}`;
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
// Parse calendar date parts directly so day-of-week is identical across all timezones without UTC offset shift
const getDayOfWeek = (dateStr) => {
  if (!dateStr) return "Monday";
  const parts = String(dateStr).split("T")[0].split("-").map(Number);
  if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
    return WEEKDAYS[new Date(parts[0], parts[1] - 1, parts[2]).getDay()];
  }
  const d = new Date(dateStr);
  return isNaN(d.getTime()) ? "Monday" : WEEKDAYS[d.getDay()];
};

export default function MarkAttendance() {
  const { colors } = useTheme();
  const primary = colors?.primary || "#7c3aed";
  const secondary = colors?.secondary || primary;

  const cssVars = {
    "--theme-primary": primary,
    "--theme-secondary": secondary,
    "--theme-primary-rgb": hexToRgbStr(primary),
  };

  const [teacherSubjects, setTeacherSubjects] = useState([]);
  const [selectedAssignment, setSelectedAssignment] = useState(null);
  const [selectedSubject, setSelectedSubject] = useState("");
  const [selectedSection, setSelectedSection] = useState("");
  const [selectedDate, setSelectedDate] = useState(getLocalTodayStr());
  const [students, setStudents] = useState([]);
  const [attendanceData, setAttendanceData] = useState({});
  const [filterRollNo, setFilterRollNo] = useState("");
  const [responseMessage, setResponseMessage] = useState("");
  const [isSuccessToast, setIsSuccessToast] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [fetchingStudents, setFetchingStudents] = useState(false);
  const [existingAttendance, setExistingAttendance] = useState(false);
  const [classSessionInfo, setClassSessionInfo] = useState(null);
  const [sectionEntries, setSectionEntries] = useState([]);
  const [classSlots, setClassSlots] = useState([]);
  const [selectedSlotId, setSelectedSlotId] = useState("");
  const [eventProofs, setEventProofs] = useState({});
  const [selectedProofModal, setSelectedProofModal] = useState(null);
  const [ingressStatusMap, setIngressStatusMap] = useState({});
  const [turnstileActive, setTurnstileActive] = useState(false);
  const [slotLoading, setSlotLoading] = useState(false);
  const [stats, setStats] = useState({
    totalStudents: 0,
    presentCount: 0,
    absentCount: 0,
  });

  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);

  const hasFetchedSubjects = useRef(false);
  const abortControllerRef = useRef(null);

  const teacherId = localStorage.getItem("userId");
  const isAuthenticated = Boolean(teacherId || localStorage.getItem("role") || localStorage.getItem("token"));
  const token = localStorage.getItem("token") || "";

  const triggerSync = async () => {
    const currentPending = await getPendingSyncCount();
    if (currentPending === 0) return;
    setIsSyncing(true);
    try {
      await triggerOfflineSync(token, process.env.REACT_APP_API_URL);
    } catch (err) {
      showToast("⚠️ Offline sync encountered errors. Will retry when online.", false);
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    // 1. Initialize IndexedDB, run migration, and spin up background sync worker
    initOfflineSync().then(async () => {
      const count = await getPendingSyncCount();
      setPendingSyncCount(count);
    });

    // 2. Subscribe to background worker sync events
    const unsubscribe = onSyncEvent(async (event) => {
      const count = await getPendingSyncCount();
      setPendingSyncCount(count);

      if (event.type === 'SYNC_COMPLETE') {
        setIsSyncing(false);
        if (event.syncedCount > 0) {
          showToast(`✅ Synced ${event.syncedCount} offline attendance payload(s) successfully!`, true);
          checkExistingAttendance();
        }
        if (event.failedCount > 0) {
          showToast(`⚠️ ${event.failedCount} payload(s) failed to sync. Will retry automatically with backoff.`, false);
        }
      } else if (event.type === 'SYNC_ERROR') {
        setIsSyncing(false);
        showToast("⚠️ Sync error: " + (event.error || 'Failed to sync'), false);
      }
    });

    const handleOnline = async () => {
      setIsOnline(true);
      showToast("🌐 Network connection restored. Auto-syncing pending attendance...", true);
      await triggerSync();
    };
    const handleOffline = () => {
      setIsOnline(false);
      showToast("📶 Offline mode active. Attendance will be saved locally in IndexedDB.", false);
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      unsubscribe();
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  // Fetch teacher subjects - only once on mount
  useEffect(() => {
    if (isAuthenticated && !hasFetchedSubjects.current) {
      hasFetchedSubjects.current = true;
      fetchTeacherSubjects();
    }

    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  // Update selected subject and section when assignment changes
  useEffect(() => {
    if (selectedAssignment) {
      setSelectedSubject(selectedAssignment.subjectId);
      setSelectedSection(selectedAssignment.section);
      setResponseMessage("");
      setExistingAttendance(false);
      setClassSessionInfo(null);
      setAttendanceData({});
    }
  }, [selectedAssignment]);

  // Fetch students when section or subject changes
  useEffect(() => {
    if (selectedSection && selectedSubject) {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }

      abortControllerRef.current = new AbortController();
      fetchStudents(abortControllerRef.current.signal);
      fetchSectionTimetable();

      setExistingAttendance(false);
      setClassSessionInfo(null);
      setClassSlots([]);
      setSelectedSlotId("");
      setAttendanceData({});
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSection, selectedSubject]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  // Compute the scheduled slots for the selected subject on the selected date's weekday
  useEffect(() => {
    if (!selectedDate || !selectedSubject) {
      setClassSlots([]);
      return;
    }
    const day = getDayOfWeek(selectedDate);
    const slots = sectionEntries.filter(
      (e) => e.day === day && String(e.subjectId) === String(selectedSubject) && !e.isNoClass && e.subjectName !== "No Class"
    );
    setClassSlots(slots);
    setSelectedSlotId((prev) =>
      slots.some((s) => s._id === prev) ? prev : slots[0]?._id || ""
    );
  }, [selectedDate, selectedSubject, sectionEntries]);

  // Check existing attendance when date, subject, section changes
  useEffect(() => {
    if (students.length > 0 && selectedDate && selectedSubject && selectedSection) {
      checkExistingAttendance();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDate, selectedSubject, selectedSection, students.length]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  // Calculate stats
  useEffect(() => {
    const filtered = students.filter((student) => {
      const fullName = student.name || "";
      const rollNo = student.rollNo || "";
      const term = filterRollNo.toLowerCase();
      return fullName.toLowerCase().includes(term) || rollNo.toLowerCase().includes(term);
    });

    const total = filtered.length;
    const present = Object.values(attendanceData).filter(
      (value) => value === true
    ).length;

    setStats({
      totalStudents: total,
      presentCount: present,
      absentCount: total - present,
    });
  }, [attendanceData, students, filterRollNo]);

  const fetchTeacherSubjects = async () => {
    try {
      if (!teacherId) {
        showToast("Teacher ID not found. Please log in again.", false);
        return;
      }

      const [response, ttRes] = await Promise.all([
        api.get(`/subjects/teacher/${teacherId}/assignments`, {
          signal: abortControllerRef.current?.signal,
        }),
        api.get(`/timetable/teacher/${teacherId}`, {
          signal: abortControllerRef.current?.signal,
        }).catch(() => null),
      ]);

      const subjectsData = response.data.subjects || [];

      // Transform each assignment into a selectable option
      const transformed = subjectsData.map((item) => ({
        assignmentId: item.assignmentId,
        subjectId: item.subject.id,
        subjectName: item.subject.subjectName,
        subjectCode: item.subject.subjectCode,
        semester: item.subject.semester,
        section: item.section,
        displayName: `${item.subject.subjectName} (${item.subject.subjectCode}) - Section ${item.section}`,
        totalStudents: item.stats?.totalStudents || 0,
        registeredStudents: item.stats?.registeredStudents || 0,
      }));

      // Include today's active substitute classes so substitute teachers can mark roll call directly
      const ttEntries = Array.isArray(ttRes?.data?.data) ? ttRes.data.data : [];
      ttEntries
        .filter((e) => e.isSubstitute && e.subjectId && e.section)
        .forEach((e) => {
          const exists = transformed.some(
            (t) =>
              String(t.subjectId) === String(e.subjectId) &&
              String(t.section).toUpperCase() === String(e.section).toUpperCase()
          );
          if (!exists) {
            transformed.push({
              assignmentId: `sub_${e.subjectId}_${e.section}`,
              subjectId: e.subjectId,
              subjectName: e.subjectName || "Subject",
              subjectCode: e.subjectCode || "",
              semester: e.semester,
              section: e.section,
              isSubstitute: true,
              coveringForName: e.coveringForName || "Faculty",
              displayName: `${e.subjectName || "Subject"}${e.subjectCode ? ` (${e.subjectCode})` : ""} - Section ${e.section} [Substitute]`,
              totalStudents: 0,
              registeredStudents: 0,
            });
          }
        });

      setTeacherSubjects(transformed);

      if (transformed.length === 0) {
        showToast("No subjects assigned to you yet.", false);
      } else {
        const params = new URLSearchParams(window.location.search);
        const qSubj = params.get("subjectId");
        const qSec = params.get("section");
        const matched = qSubj
          ? transformed.find(
              (t) =>
                String(t.subjectId) === String(qSubj) &&
                (!qSec || String(t.section).toUpperCase() === String(qSec).toUpperCase())
            )
          : null;
        setSelectedAssignment(matched || transformed[0]);
      }
    } catch (error) {
      if (error.name !== 'CanceledError' && error.name !== 'AbortError') {
        showToast(error.response?.data?.message || "Failed to load your subjects.", false);
      }
    }
  };

  const fetchStudents = async (signal) => {
    setFetchingStudents(true);
    try {
      const params = {
        section: selectedSection,
        subjectId: selectedSubject,
      };
      if (selectedAssignment?.subject?.courseId) {
        params.courseId = selectedAssignment.subject.courseId;
      }
      if (selectedAssignment?.subject?.branch) {
        params.branch = selectedAssignment.subject.branch;
      }

      const response = await api.get('/users/students', {
        params,
        signal,
      });

      const studentsData = response.data?.data?.students || response.data?.data || response.data || [];
      setStudents(studentsData);

      // Phase 4: Fetch verified event attendance proofs for this date & section
      try {
        const proofsRes = await api.get('/attendance/event-proofs', {
          params: { date: selectedDate, section: selectedSection },
          signal,
        });
        if (proofsRes.data?.success && proofsRes.data?.data) {
          setEventProofs(proofsRes.data.data);
        }
      } catch (err) {
        // Non-fatal - continue without proofs
      }

      // Fetch Campus Ingress & Turnstile Status for Roster
      try {
        const studentIds = studentsData.map((s) => s._id).join(',');
        if (studentIds) {
          const ingressRes = await api.get('/campus-access/today-status', {
            params: { studentIds },
            signal,
          });
          if (ingressRes.data?.success && ingressRes.data.enabled !== false) {
            setIngressStatusMap(ingressRes.data.statusMap || {});
            setTurnstileActive(true);
          } else {
            setIngressStatusMap({});
            setTurnstileActive(false);
          }
        }
      } catch (ingErr) {
        setIngressStatusMap({});
        setTurnstileActive(false);
      }

      if (studentsData.length === 0) {
        showToast(`No students found in section ${selectedSection}`, false);
        setAttendanceData({});
      } else {
        const initialAttendance = {};
        studentsData.forEach((student) => {
          initialAttendance[student._id] = false;
        });
        setAttendanceData(initialAttendance);
        setExistingAttendance(false);
        setClassSessionInfo(null);
      }
    } catch (error) {
      if (error.name !== 'CanceledError' && error.name !== 'AbortError') {
        showToast("Failed to load students.", false);
      }
    } finally {
      setFetchingStudents(false);
    }
  };

  const fetchSectionTimetable = async () => {
    try {
      setSlotLoading(true);
      const res = await api.get(`/timetable/section/${selectedSection}`);
      const data = res.data.data;
      setSectionEntries(Array.isArray(data) ? data : data ? Object.values(data).flat() : []);
    } catch (err) {
      if (err.name !== 'CanceledError' && err.name !== 'AbortError') {
        setSectionEntries([]);
      }
    } finally {
      setSlotLoading(false);
    }
  };

  const checkExistingAttendance = async () => {
    if (students.length === 0) return;

    try {
      const response = await api.get('/attendance/by-date', {
        params: {
          date: selectedDate,
          subjectId: selectedSubject,
          section: selectedSection,
        },
        signal: abortControllerRef.current?.signal,
      });

      if (response.data.attendance && response.data.attendance.length > 0) {
        const existingAttendanceMap = {};
        const validStudentIds = new Set(students.map(s => s._id));

        response.data.attendance.forEach((record) => {
          if (validStudentIds.has(record.studentId._id)) {
            existingAttendanceMap[record.studentId._id] = record.status === "od" ? "od" : record.status === "present";
          }
        });

        if (Object.keys(existingAttendanceMap).length > 0) {
          setAttendanceData(existingAttendanceMap);
          setExistingAttendance(true);

          setClassSessionInfo({
            totalRecords: response.data.totalRecords,
            classSlots: response.data.classSlots || []
          });

          showToast(`📋 Existing attendance loaded for ${formatDateReadable(selectedDate, false)}`);
        } else {
          resetAttendanceDefault();
        }
      } else {
        resetAttendanceDefault();
      }
    } catch (error) {
      if (error.name !== 'CanceledError' && error.name !== 'AbortError') {
        resetAttendanceDefault();
      }
    }
  };

  const resetAttendanceDefault = () => {
    const defaultAttendance = {};
    students.forEach((student) => {
      defaultAttendance[student._id] = false;
    });
    setAttendanceData(defaultAttendance);
    setExistingAttendance(false);
    setClassSessionInfo(null);
  };

  const handleAttendanceChange = (studentId, isPresent) => {
    setAttendanceData((prev) => ({
      ...prev,
      [studentId]: isPresent,
    }));
  };

  const markAllPresent = () => {
    const allPresent = {};
    students.forEach((student) => {
      allPresent[student._id] = true;
    });
    setAttendanceData(allPresent);
    showToast("All students marked present.");
  };

  const markAllAbsent = () => {
    const allAbsent = {};
    students.forEach((student) => {
      allAbsent[student._id] = false;
    });
    setAttendanceData(allAbsent);
    showToast("All students marked absent.");
  };

  const showToast = (msg, success = true) => {
    setResponseMessage(msg);
    setIsSuccessToast(success);
    setTimeout(() => setResponseMessage(""), 5000);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!selectedDate || !selectedSubject || !selectedSection) {
      showToast("Please select date, subject, and section.", false);
      return;
    }

    if (classSlots.length === 0) {
      showToast(`No class is scheduled for this subject on ${getDayOfWeek(selectedDate)}. Please add a timetable slot first.`, false);
      return;
    }

    if (!selectedSlotId) {
      showToast("Please select the class time slot.", false);
      return;
    }

    const validStudentIds = new Set(students.map(s => s._id));
    const attendanceEntries = Object.entries(attendanceData);
    const validEntries = attendanceEntries.filter(([studentId]) =>
      validStudentIds.has(studentId)
    );

    if (validEntries.length === 0) {
      showToast("No valid students to mark attendance for.", false);
      return;
    }

    setIsLoading(true);
    const formattedAttendance = validEntries.map(([studentId, val]) => {
      const isOD = val === "od";
      const isPresent = val === true || val === "present";
      return {
        studentId,
        status: isOD ? "od" : isPresent ? "present" : "absent",
        eventProof: isOD ? eventProofs[studentId] : undefined,
      };
    });

    const payload = {
      date: selectedDate,
      subjectId: selectedSubject,
      section: selectedSection,
      timetableId: selectedSlotId,
      attendanceData: formattedAttendance,
    };

    if (!navigator.onLine) {
      try {
        await saveToOfflineQueue(payload);
        const count = await getPendingSyncCount();
        setPendingSyncCount(count);
        showToast("📶 Saved offline in IndexedDB! Attendance queued for auto-sync when online.", true);
      } catch (queueErr) {
        showToast(queueErr.message || "Failed to save offline attendance", false);
      }
      setIsLoading(false);
      return;
    }

    try {
      const response = await api.post('/attendance/mark', payload);

      if (response.status === 200 || response.status === 201) {
        showToast(
          `✅ Attendance marked successfully! (${response.data.recordsCreated || 0} records created)`
        );
        await checkExistingAttendance();
      }
    } catch (error) {
      if (!error.response || error.code === 'ERR_NETWORK') {
        try {
          await saveToOfflineQueue(payload);
          const count = await getPendingSyncCount();
          setPendingSyncCount(count);
          showToast("📶 Network error. Attendance saved offline in IndexedDB and queued for auto-sync.", true);
        } catch (queueErr) {
          showToast(queueErr.message || "Failed to save offline attendance", false);
        }
      } else if (error.response?.data?.message?.includes("already exists")) {
        showToast("⚠️ Attendance for this class session already exists.", false);
        setExistingAttendance(true);
      } else {
        showToast(error.response?.data?.message || "Failed to mark attendance.", false);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const filteredStudents = useMemo(() => {
    return students.filter((student) => {
      const fullName = student.name || "";
      const rollNo = student.rollNo || "";
      const term = filterRollNo.toLowerCase();
      return fullName.toLowerCase().includes(term) || rollNo.toLowerCase().includes(term);
    });
  }, [students, filterRollNo]);

  if (!isAuthenticated) {
    return (
      <div className="flex items-center justify-center p-6">
        <Card padding="lg" className="max-w-md w-full text-center">
          <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="h-8 w-8 text-red-500" />
          </div>
          <h2 className="text-xl font-bold text-ink mb-2">Authentication Required</h2>
          <p className="text-ink-faint">Please log in to access attendance lists.</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6" style={cssVars}>
      <DashboardHeader
        greeting="Classroom Attendance Register"
        meta={`Record live roll states for scheduled timetable slots (${formatDateReadable(new Date(), true)})`}
        actions={
          <div className="flex items-center gap-2 bg-surface px-3 py-1.5 rounded-xl border border-line/60 shadow-sm text-xs font-semibold text-ink-soft">
            <Calendar className="w-3.5 h-3.5 text-primary" />
            {formatDateReadable(new Date(), false)}
          </div>
        }
      />

      {/* Offline & Sync Status Banner */}
      {(!isOnline || pendingSyncCount > 0) && (
        <div className={`p-4 rounded-2xl border flex items-center justify-between shadow-card transition-all ${
          !isOnline 
            ? 'bg-amber-500/10 border-amber-500/30 text-amber-900 dark:text-amber-200' 
            : 'bg-primary-soft border-primary-surface text-primary-dark'
        }`}>
          <div className="flex items-center gap-3">
            {!isOnline ? (
              <WifiOff className="w-5 h-5 text-amber-600 dark:text-amber-400 flex-shrink-0 animate-pulse" />
            ) : (
              <Wifi className="w-5 h-5 text-primary flex-shrink-0" />
            )}
            <div>
              <p className="text-sm font-bold">
                {!isOnline ? "Offline Mode Active" : "Pending Attendance Sync"}
              </p>
              <p className="text-xs opacity-90">
                {!isOnline 
                  ? `Internet connection unavailable. ${pendingSyncCount} attendance payload(s) queued locally.`
                  : `${pendingSyncCount} offline attendance payload(s) waiting to be synced to server.`}
              </p>
            </div>
          </div>
          {isOnline && pendingSyncCount > 0 && (
            <Button
              size="sm"
              variant="outline"
              onClick={triggerSync}
              disabled={isSyncing}
              className="flex items-center gap-1.5"
            >
              {isSyncing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              {isSyncing ? "Syncing..." : "Sync Now"}
            </Button>
          )}
        </div>
      )}

      {/* Scheduled Class Slot */}
      <div className="bg-surface p-6 rounded-2xl border border-line shadow-card">
        <div className="flex items-center justify-between mb-4">
          <label className="block text-xs font-bold text-ink-faint uppercase tracking-wider flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-ink-faint" />
            Scheduled Class Slot {selectedDate ? `(${getDayOfWeek(selectedDate)})` : ""}
          </label>
          {slotLoading && <Loader2 className="w-4 h-4 animate-spin text-ink-faint" />}
        </div>

        {!selectedSubject || !selectedSection ? (
          <p className="text-sm text-ink-faint">Select a subject & section to see its scheduled slots.</p>
        ) : slotLoading ? null : classSlots.length === 0 ? (
          <div className="flex gap-3 bg-amber-50 border border-amber-200 rounded-xl p-4">
            <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-amber-800 text-sm">No class scheduled on {selectedDate ? getDayOfWeek(selectedDate) : ""}</p>
              <p className="text-xs text-amber-700 mt-0.5">
                Attendance can only be marked against a scheduled class. Add a timetable slot for this subject in the Timetable Manager first.
              </p>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {classSlots.map((slot) => {
              const active = slot._id === selectedSlotId;
              return (
                <button
                  key={slot._id}
                  type="button"
                  onClick={() => setSelectedSlotId(slot._id)}
                  className={`px-3.5 py-2 rounded-xl border text-xs font-bold transition flex items-center gap-2 ${active
                      ? "bg-primary text-white border-primary shadow-sm"
                      : "bg-surface border-line text-ink-soft hover:border-primary/40"
                    }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  {slot.startTime}-{slot.endTime}
                  {slot.room ? ` · ${slot.room}` : ""}
                  {active && <Check className="w-3.5 h-3.5" />}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Existing Session Warning */}
      {existingAttendance && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex gap-3">
          <Clock className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-amber-800 text-sm">Attendance already logged for this date</p>
            <p className="text-xs text-amber-700 mt-0.5">
              Modifying checkmarks and clicking update below will dynamically adjust existing record registers.
            </p>
            {classSessionInfo && (
              <div className="flex flex-wrap gap-4 mt-2 text-xs font-semibold text-amber-700 bg-surface/60 py-1.5 px-3 rounded-lg border border-line">
                <span>Synced Records: {classSessionInfo.totalRecords}</span>
                {classSessionInfo.classSlots?.length > 0 && (
                  <span>Sessions: {classSessionInfo.classSlots.map(s => `Period ${s.slot}`).join(', ')}</span>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Configuration select grid */}
      <div className="bg-surface p-6 rounded-2xl border border-line shadow-card grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Date Picker */}
        <div>
          <label className="block text-xs font-bold text-ink-faint uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-ink-faint" />
            Attendance Date
          </label>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            max={getLocalTodayStr()}
            className="w-full px-3 py-2 border border-line rounded-xl text-sm focus:ring-2 focus:ring-primary/20 outline-none transition bg-surface text-ink"
            required
          />
        </div>

        {/* Subject Assignment Listbox */}
        <div className="md:col-span-2">
          <label className="block text-xs font-bold text-ink-faint uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <Book className="w-4 h-4 text-ink-faint" />
            Subject & Section Assignment
          </label>
          <Listbox value={selectedAssignment} onChange={setSelectedAssignment}>
            <div className="relative">
              <Listbox.Button className="w-full rounded-xl bg-surface py-2 pl-3.5 pr-10 text-left border border-line text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 flex items-center justify-between min-h-[38px] transition-all">
                <span className="block truncate font-semibold text-ink">
                  {selectedAssignment?.displayName || "Select subject and section"}
                </span>
                <ChevronDown className="h-4 w-4 text-ink-faint" />
              </Listbox.Button>
              <Transition
                as={Fragment}
                leave="transition ease-in duration-100"
                leaveFrom="opacity-100"
                leaveTo="opacity-0"
              >
                <Listbox.Options className="absolute z-10 mt-1.5 max-h-60 w-full overflow-auto rounded-xl bg-surface py-1 shadow-pop focus:outline-none text-sm border border-line">
                  {teacherSubjects.map((item) => (
                    <Listbox.Option
                      key={item.assignmentId}
                      value={item}
                      className={({ active }) =>
                        `relative cursor-pointer select-none py-2 pl-10 pr-4 transition ${active ? "bg-background text-ink" : "text-ink-soft"
                        }`
                      }
                    >
                      {({ selected }) => (
                        <>
                          <span className={`block truncate ${selected ? "font-bold text-primary" : "font-normal"}`}>
                            {item.displayName}
                          </span>
                          {selected && (
                            <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-primary">
                              <Check className="h-4 w-4" />
                            </span>
                          )}
                        </>
                      )}
                    </Listbox.Option>
                  ))}
                </Listbox.Options>
              </Transition>
            </div>
          </Listbox>
        </div>
      </div>

      {/* Selected Section Indicator & Stats Row */}
      {selectedSection && students.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <StatTile
            label="Active Target"
            value={`Section ${selectedSection}`}
            subtitle={`${students.length} students enrolled`}
            tone="primary"
            icon={Book}
          />
          <StatTile
            label="Filtered list"
            value={stats.totalStudents}
            tone="neutral"
            icon={Users}
          />
          <StatTile
            label="Present Count"
            value={stats.presentCount}
            tone="success"
            icon={CheckCircle}
          />
          <StatTile
            label="Absent Count"
            value={stats.absentCount}
            tone="danger"
            icon={XCircle}
          />
        </div>
      )}

      {/* Roll List Container */}
      {selectedSection && (
        <Card padding="none" className="overflow-hidden">
          {/* Attendance Already Marked & Locked Banner */}
          {existingAttendance && (
            <div className="p-4 bg-amber-500/10 border-b border-amber-500/30 flex items-center gap-3 text-amber-600 dark:text-amber-400 text-sm font-medium">
              <Lock className="w-5 h-5 flex-shrink-0" />
              <div>
                <p className="font-semibold">Attendance Already Marked & Locked</p>
                <p className="text-xs opacity-90 mt-0.5">
                  Attendance for this class session has already been recorded via manual or face biometric scan. Modifying or re-submitting attendance for this session is locked.
                </p>
              </div>
            </div>
          )}

          {/* Toolbar */}
          {students.length > 0 && (
            <div className="p-4 border-b border-line bg-background/50 flex flex-col sm:flex-row gap-4 items-center justify-between">
              {/* Search */}
              <div className="relative w-full sm:w-80">
                <input
                  type="text"
                  placeholder="Search by student name or roll..."
                  value={filterRollNo}
                  onChange={(e) => setFilterRollNo(e.target.value)}
                  className="w-full pl-9 pr-4 py-1.5 border border-line rounded-xl text-xs outline-none focus:ring-2 focus:ring-primary/20 bg-surface transition text-ink placeholder:text-ink-faint"
                />
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-ink-faint" />
              </div>

              {/* Bulk tools */}
              <div className="flex gap-2 w-full sm:w-auto justify-end">
                <Button
                  onClick={markAllPresent}
                  variant="subtle"
                  size="sm"
                  disabled={existingAttendance}
                  leftIcon={UserCheck}
                >
                  Mark All Present
                </Button>
                <Button
                  onClick={markAllAbsent}
                  variant="dangerSubtle"
                  size="sm"
                  disabled={existingAttendance}
                  leftIcon={UserX}
                >
                  Mark All Absent
                </Button>
              </div>
            </div>
          )}

          {/* List Panels */}
          {fetchingStudents ? (
            <div className="text-center py-20">
              <Loader2 className="h-8 w-8 animate-spin text-ink-faint mx-auto mb-3" />
              <p className="text-ink-faint text-sm font-semibold">Loading student roster...</p>
            </div>
          ) : students.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No students enrolled"
              description={`There are no student registries for section ${selectedSection}.`}
            />
          ) : filteredStudents.length === 0 ? (
            <EmptyState
              icon={Search}
              title="No matches found"
              description="Adjust your search keywords."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-line text-xs font-bold text-ink-faint uppercase tracking-wider bg-background/50">
                    <th className="py-3 pl-6">Student Name</th>
                    <th className="py-3">Roll Number</th>
                    <th className="py-3 pr-6 text-center w-40">Status Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line text-sm">
                  {filteredStudents.map((student) => {
                    const isChecked = attendanceData[student._id] === true || attendanceData[student._id] === "present";
                    const isOD = attendanceData[student._id] === "od";
                    const proof = eventProofs[student._id];
                    const ingress = ingressStatusMap[student._id];

                    return (
                      <motion.tr
                        key={student._id}
                        layout
                        className="hover:bg-background/70 transition-colors"
                      >
                        <td className="py-3.5 pl-6 font-semibold text-ink flex items-center gap-3 flex-wrap">
                          <div className="h-8 w-8 rounded-xl bg-background flex items-center justify-center text-xs font-bold text-ink-faint border border-line flex-shrink-0">
                            {student.name?.charAt(0) || "?"}
                          </div>
                          <span className="truncate">{student.name}</span>
                          {turnstileActive && (
                            ingress ? (
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${
                                  ingress.isOnCampus
                                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                                    : ingress.lastDirection === "OUT"
                                    ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
                                    : "bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700"
                                }`}
                                title={
                                  ingress.isOnCampus
                                    ? `Entered campus at ${new Date(ingress.firstInTime || ingress.lastLogTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} via ${ingress.gateId}`
                                    : ingress.lastDirection === "OUT"
                                    ? `Exited campus at ${new Date(ingress.lastLogTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                                    : "No turnstile entry recorded today"
                                }
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${ingress.isOnCampus ? "bg-emerald-500 animate-pulse" : ingress.lastDirection === "OUT" ? "bg-amber-500" : "bg-slate-400"}`} />
                                <span>
                                  {ingress.isOnCampus
                                    ? `On Campus (${new Date(ingress.firstInTime || ingress.lastLogTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`
                                    : ingress.lastDirection === "OUT"
                                    ? `Exited (${new Date(ingress.lastLogTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`
                                    : "No Gate Entry"}
                                </span>
                              </span>
                            ) : (
                              <span
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 dark:bg-slate-800/60 text-slate-400 border border-slate-200/80 dark:border-slate-700 shrink-0"
                                title="No campus ingress recorded at turnstiles today"
                              >
                                <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                                <span>No Gate Entry</span>
                              </span>
                            )
                          )}
                          {proof && (
                            <button
                              type="button"
                              onClick={() => setSelectedProofModal({ student, proof })}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 hover:bg-amber-500/20 transition cursor-pointer shrink-0"
                              title="Verified event attendance recorded. Click to view proof."
                            >
                              <Award className="w-3 h-3" />
                              <span>OD Proof: {proof.eventTitle} ({proof.durationMinutes}m)</span>
                            </button>
                          )}
                        </td>
                        <td className="py-3.5 text-ink-soft font-mono text-xs">{student.rollNo || "N/A"}</td>
                        <td className="py-3.5 pr-6 text-center">
                          <div className="inline-flex rounded-xl p-0.5 bg-background border border-line shadow-inner">
                            <button
                              type="button"
                              onClick={() => !existingAttendance && handleAttendanceChange(student._id, true)}
                              disabled={existingAttendance}
                              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${isChecked
                                  ? "bg-primary text-white shadow-sm"
                                  : "text-ink-soft hover:text-ink"
                                } ${existingAttendance ? "cursor-not-allowed opacity-80" : ""}`}
                            >
                              Present
                            </button>
                            <button
                              type="button"
                              onClick={() => !existingAttendance && handleAttendanceChange(student._id, false)}
                              disabled={existingAttendance}
                              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${!isChecked && !isOD
                                  ? "bg-rose-500 text-white shadow-sm"
                                  : "text-ink-soft hover:text-ink"
                                } ${existingAttendance ? "cursor-not-allowed opacity-80" : ""}`}
                            >
                              Absent
                            </button>
                            {proof && (
                              <button
                                type="button"
                                onClick={() => !existingAttendance && handleAttendanceChange(student._id, "od")}
                                disabled={existingAttendance}
                                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${isOD
                                    ? "bg-amber-500 text-white shadow-sm"
                                    : "text-amber-600 dark:text-amber-400 hover:bg-amber-500/10"
                                  } ${existingAttendance ? "cursor-not-allowed opacity-80" : ""}`}
                                title="Approve On-Duty for verified event attendance"
                              >
                                <ShieldCheck className="w-3 h-3" />
                                <span>OD</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </motion.tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Footer submit action */}
          {students.length > 0 && (
            <div className="p-4 bg-background border-t border-line flex justify-end">
              <Button
                type="button"
                onClick={handleSubmit}
                disabled={isLoading || existingAttendance || !selectedSection || classSlots.length === 0}
                loading={isLoading}
                leftIcon={existingAttendance ? Lock : RefreshCw}
                variant={existingAttendance ? "secondary" : "primary"}
                style={existingAttendance ? undefined : { background: `linear-gradient(135deg, ${primary}, ${secondary})` }}
              >
                {isLoading ? "Submitting..." : existingAttendance ? "Attendance Locked (Already Marked)" : "Submit Attendance"}
              </Button>
            </div>
          )}
        </Card>
      )}

      {/* Success Toast banner */}
      <AnimatePresence>
        {responseMessage && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 50, scale: 0.9 }}
            className={`fixed bottom-6 right-6 px-5 py-3 rounded-xl shadow-pop border-l-4 max-w-sm z-50 flex items-center gap-3 bg-surface ${isSuccessToast ? "border-emerald-500 text-emerald-700" : "border-amber-500 text-amber-700"
              }`}
          >
            {isSuccessToast ? <CheckCircle className="w-5 h-5 text-emerald-500" /> : <AlertCircle className="w-5 h-5 text-amber-500" />}
            <p className="text-xs font-semibold">{responseMessage}</p>
          </motion.div>
        )}
      </AnimatePresence>
    
      {/* Verified Event Proof Inspection Modal (User Decision #2) */}
      {selectedProofModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface rounded-2xl max-w-md w-full border border-line shadow-pop p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <div className="flex items-center gap-2">
                <Award className="w-5 h-5 text-amber-500" />
                <h3 className="font-bold text-ink text-base">Verified Event Proof</h3>
              </div>
              <button
                onClick={() => setSelectedProofModal(null)}
                className="p-1 rounded-lg hover:bg-surface-subtle text-ink-muted hover:text-ink transition cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <p className="text-ink-muted">Student</p>
                <p className="font-bold text-ink text-sm">{selectedProofModal.student.name} ({selectedProofModal.student.rollNo})</p>
              </div>
              <div className="grid grid-cols-2 gap-2 p-3 rounded-xl bg-surface-subtle border border-line">
                <div>
                  <p className="text-ink-muted">Event</p>
                  <p className="font-bold text-ink">{selectedProofModal.proof.eventTitle}</p>
                </div>
                <div>
                  <p className="text-ink-muted">Venue</p>
                  <p className="font-bold text-ink">{selectedProofModal.proof.venue || 'Campus'}</p>
                </div>
                <div>
                  <p className="text-ink-muted">Check-In</p>
                  <p className="font-mono text-ink font-semibold">
                    {selectedProofModal.proof.checkIn ? new Date(selectedProofModal.proof.checkIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'N/A'}
                  </p>
                </div>
                <div>
                  <p className="text-ink-muted">Check-Out</p>
                  <p className="font-mono text-ink font-semibold">
                    {selectedProofModal.proof.checkOut ? new Date(selectedProofModal.proof.checkOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Ongoing / Timed'}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span className="font-semibold">Duration Satisfied ({selectedProofModal.proof.durationMinutes}m attended)</span>
                </div>
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider">{selectedProofModal.proof.status}</span>
              </div>

              {selectedProofModal.proof.proofHash && (
                <div className="p-2 rounded-lg bg-surface-subtle font-mono text-[10px] text-ink-muted truncate">
                  Seal: {selectedProofModal.proof.proofHash}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-line">
              <button
                type="button"
                onClick={() => setSelectedProofModal(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-ink-muted hover:text-ink hover:bg-surface-subtle transition cursor-pointer"
              >
                Close
              </button>
              {!existingAttendance && (
                <button
                  type="button"
                  onClick={() => {
                    handleAttendanceChange(selectedProofModal.student._id, 'od');
                    setSelectedProofModal(null);
                    showToast(`Marked ${selectedProofModal.student.name} as OD based on verified proof`, true);
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white shadow-xs transition cursor-pointer"
                >
                  Approve OD for this Slot
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}