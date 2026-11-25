import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useConfirm } from '../../contexts/ConfirmContext';
import {
  FolderGit2,
  FileText,
  Upload,
  Calendar,
  CheckCircle2,
  Clock,
  Plus,
  BookOpen,
  Send,
  Loader2,
  Trash2,
  AlertCircle,
  Sparkles,
  Paperclip,
  Check,
  FileCode,
  Users,
  Eye,
  Award,
  Search,
  MessageSquare,
  CheckCircle,
  ExternalLink,
  RotateCcw,
  Pencil,
  ArrowLeft,
  Save,
} from 'lucide-react';
import api from '../../utils/api';
import Card from '../common/ui/Card';
import Button from '../common/ui/Button';
import Badge from '../common/ui/Badge';
import Modal from '../common/ui/Modal';
import Input from '../common/ui/Input';
import DraftRestoredBanner from '../common/ui/DraftRestoredBanner';
import { useToast } from '../../contexts/ToastContext';
import { saveDraft, loadDraft, clearDraft } from '../../utils/indexedDBStorage';
import { getApiBaseUrl } from '../../utils/api';

const ASSIGNMENT_DRAFT_KEY = 'lms_assignment_draft';
const MATERIAL_DRAFT_KEY = 'lms_material_draft';

const resolveFileUrl = (url) => {
  if (!url) return '#';
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  const apiBase = getApiBaseUrl();
  const origin = apiBase.replace(/\/api\/?$/, '');
  return `${origin}${url.startsWith('/') ? '' : '/'}${url}`;
};

export default function CourseHub() {
  const { success: toastSuccess, error: toastError } = useToast();

  const [activeTab, setActiveTab] = useState('materials'); // 'materials' | 'assignments'
  const confirm = useConfirm();
  const [materials, setMaterials] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [courses, setCourses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [teacherAssignments, setTeacherAssignments] = useState([]);
  const [managedSections, setManagedSections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [userRole, setUserRole] = useState('');

  // Modals & Editing State
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [isSubmitModalOpen, setIsSubmitModalOpen] = useState(false);
  const [selectedAssignment, setSelectedAssignment] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [editingMaterial, setEditingMaterial] = useState(null);
  const [editingAssignment, setEditingAssignment] = useState(null);

  // Full Screen Detailed View & Grading State
  const [detailAssignment, setDetailAssignment] = useState(null);
  const [gradingState, setGradingState] = useState({}); // { [submissionId]: { marks: '', feedback: '', saving: false } }
  const [submissionSearch, setSubmissionSearch] = useState('');
  const [submissionStatusFilter, setSubmissionStatusFilter] = useState('all'); // 'all' | 'graded' | 'pending'

  // Draft restoration indicators
  const [hasAssignmentDraft, setHasAssignmentDraft] = useState(false);
  const [hasMaterialDraft, setHasMaterialDraft] = useState(false);

  // File upload state
  const [materialFile, setMaterialFile] = useState(null);
  const [assignmentRefFile, setAssignmentRefFile] = useState(null);
  const [submissionFile, setSubmissionFile] = useState(null);

  // Forms
  const [materialForm, setMaterialForm] = useState({
    courseId: '',
    subjectId: '',
    semester: 1,
    title: '',
    description: '',
    fileUrl: '',
    fileType: 'pdf',
  });

  const [assignForm, setAssignForm] = useState({
    courseId: '',
    subjectId: '',
    semester: 1,
    section: 'ALL',
    title: '',
    description: '',
    instructions: '',
    dueDate: '',
    dueTime: '23:59',
    maxMarks: 20,
    passingMarks: 8,
    minFileSizeMB: 0,
    maxFileSizeMB: 25,
    allowedFormats: ['.pdf', '.docx', '.zip'],
    attachmentUrl: '',
  });

  const [submissionUrl, setSubmissionUrl] = useState('');

  useEffect(() => {
    setUserRole(localStorage.getItem('role') || 'student');
  }, []);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const [matRes, assRes, courseRes, subRes, secRes] = await Promise.all([
        api.get('/lms/materials'),
        api.get('/lms/assignments'),
        api.get('/academic/courses').catch(() => ({ data: { data: [] } })),
        api.get('/subjects/all').catch(() => ({ data: { subjects: [] } })),
        api.get('/academic/sections').catch(() => ({ data: { sections: [] } })),
      ]);

      if (matRes.data?.success) setMaterials(matRes.data.materials || []);
      if (assRes.data?.success) setAssignments(assRes.data.assignments || []);

      // Properly resolve courses (data is in courseRes.data.data)
      const courseList = courseRes.data?.data || courseRes.data?.courses || [];
      setCourses(courseList);

      const sectionList = secRes.data?.sections || [];
      setManagedSections(sectionList);

      // Properly resolve subjects and teacher section assignments
      let subjectList = [];
      let rawTeacherAssignments = [];
      if (Array.isArray(subRes.data?.assignedSubjects?.subjects) && subRes.data.assignedSubjects.subjects.length > 0) {
        rawTeacherAssignments = subRes.data.assignedSubjects.subjects;
        subjectList = rawTeacherAssignments.map((item) => item.subject || item);
      } else if (Array.isArray(subRes.data?.subjects) && subRes.data.subjects.length > 0) {
        subjectList = subRes.data.subjects;
      } else if (Array.isArray(subRes.data?.allActiveSubjects) && subRes.data.allActiveSubjects.length > 0) {
        subjectList = subRes.data.allActiveSubjects;
      }
      setTeacherAssignments(rawTeacherAssignments);
      setSubjects(subjectList);
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to load course hub data');
    } finally {
      setLoading(false);
    }
  }, [toastError]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Unique subjects assigned to this teacher
  const teacherUniqueSubjects = useMemo(() => {
    if (userRole !== 'teacher' || !teacherAssignments.length) return [];
    const map = new Map();
    teacherAssignments.forEach((item) => {
      const subj = item.subject || item;
      const sId = String(subj._id || subj.id || '');
      if (sId && !map.has(sId)) {
        map.set(sId, subj);
      }
    });
    return Array.from(map.values());
  }, [userRole, teacherAssignments]);

  // Available sections for the currently selected assignment subject
  const availableSectionsForSelectedSubject = useMemo(() => {
    if (userRole !== 'teacher') return [];
    if (!assignForm.subjectId) return [];
    const sections = new Set();
    teacherAssignments.forEach((item) => {
      const subj = item.subject || item;
      const sId = String(subj._id || subj.id || '');
      if (sId === String(assignForm.subjectId) && item.section) {
        sections.add(item.section.trim());
      }
    });
    const list = Array.from(sections);
    if (list.length > 0) {
      return ['ALL', ...list];
    }
    return list;
  }, [userRole, assignForm.subjectId, teacherAssignments]);

  // Restore Assignment Draft from IndexedDB on modal open
  const handleOpenAssignModal = async () => {
    setEditingAssignment(null);
    setAssignmentRefFile(null);
    setHasAssignmentDraft(false);
    setIsAssignModalOpen(true);
    let draftRestored = false;
    try {
      const draft = await loadDraft(ASSIGNMENT_DRAFT_KEY);
      if (draft && (draft.title || draft.description || draft.subjectId)) {
        setAssignForm((prev) => ({ ...prev, ...draft }));
        setHasAssignmentDraft(true);
        draftRestored = true;
      }
    } catch {
      // Ignore draft read failure
    }

    if (!draftRestored && userRole === 'teacher' && teacherAssignments.length > 0) {
      const first = teacherAssignments[0];
      const subj = first.subject || first;
      setAssignForm((prev) => ({
        ...prev,
        subjectId: String(subj._id || subj.id || ''),
        courseId: subj.courseId ? String(subj.courseId) : prev.courseId,
        semester: subj.semester || prev.semester || 1,
        section: first.section || '',
      }));
    }
  };

  const handleOpenEditAssignment = (a) => {
    setEditingAssignment(a);
    setAssignmentRefFile(null);
    setHasAssignmentDraft(false);
    const due = a.dueDate ? new Date(a.dueDate) : null;
    const dateStr = due ? due.toISOString().split('T')[0] : '';
    const timeStr = due ? due.toTimeString().slice(0, 5) : '23:59';
    setAssignForm({
      courseId: a.courseId?._id || a.courseId || '',
      subjectId: a.subjectId?._id || a.subjectId || '',
      semester: a.semester || 1,
      section: a.section || 'ALL',
      title: a.title || '',
      description: a.description || '',
      instructions: a.instructions || '',
      dueDate: dateStr,
      dueTime: timeStr,
      maxMarks: a.maxMarks || 20,
      passingMarks: a.passingMarks || 8,
      minFileSizeMB: a.minFileSizeMB !== undefined ? a.minFileSizeMB : 0,
      maxFileSizeMB: a.maxFileSizeMB !== undefined ? a.maxFileSizeMB : 25,
      allowedFormats: a.allowedFormats || ['.pdf', '.docx', '.zip'],
      attachmentUrl: a.attachmentUrl || '',
    });
    setIsAssignModalOpen(true);
  };

  const handleDeleteAssignment = async (aId) => {
    if (!(await confirm({ title: 'Delete Assignment', description: 'Are you sure you want to delete this assignment? All associated student submissions will be permanently deleted.', confirmLabel: 'Delete' }))) return;
    try {
      setActionLoading(true);
      const res = await api.delete(`/lms/assignments/${aId}`);
      if (res.data?.success) {
        toastSuccess('Assignment deleted successfully');
        if (detailAssignment?._id === aId) {
          setDetailAssignment(null);
        }
        fetchData();
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to delete assignment');
    } finally {
      setActionLoading(false);
    }
  };

  const handleClearAssignDraft = async () => {
    await clearDraft(ASSIGNMENT_DRAFT_KEY);
    setHasAssignmentDraft(false);

    let defaultSubjId = '';
    let defaultCourseId = '';
    let defaultSemester = 1;
    let defaultSection = userRole === 'teacher' ? '' : 'ALL';

    if (userRole === 'teacher' && teacherAssignments.length > 0) {
      const first = teacherAssignments[0];
      const subj = first.subject || first;
      defaultSubjId = String(subj._id || subj.id || '');
      defaultCourseId = subj.courseId ? String(subj.courseId) : '';
      defaultSemester = subj.semester || 1;
      defaultSection = first.section || '';
    }

    setAssignForm({
      courseId: defaultCourseId,
      subjectId: defaultSubjId,
      semester: defaultSemester,
      section: defaultSection,
      title: '',
      description: '',
      instructions: '',
      dueDate: '',
      dueTime: '23:59',
      maxMarks: 20,
      passingMarks: 8,
      minFileSizeMB: 0,
      maxFileSizeMB: 25,
      allowedFormats: ['.pdf', '.docx', '.zip'],
      attachmentUrl: '',
    });
    setAssignmentRefFile(null);
    toastSuccess('Draft cleared');
  };

  // Restore Material Draft from IndexedDB on modal open
  const handleOpenUploadModal = async () => {
    setEditingMaterial(null);
    setMaterialFile(null);
    setHasMaterialDraft(false);
    setIsUploadModalOpen(true);
    let draftRestored = false;
    try {
      const draft = await loadDraft(MATERIAL_DRAFT_KEY);
      if (draft && (draft.title || draft.description)) {
        setMaterialForm((prev) => ({ ...prev, ...draft }));
        setHasMaterialDraft(true);
        draftRestored = true;
      }
    } catch {
      // Ignore draft read failure
    }

    if (!draftRestored && userRole === 'teacher' && teacherAssignments.length > 0) {
      const first = teacherAssignments[0];
      const subj = first.subject || first;
      setMaterialForm((prev) => ({
        ...prev,
        subjectId: String(subj._id || subj.id || ''),
        courseId: subj.courseId ? String(subj.courseId) : prev.courseId,
        semester: subj.semester || prev.semester || 1,
      }));
    }
  };

  const handleOpenEditMaterial = (m) => {
    setEditingMaterial(m);
    setMaterialFile(null);
    setHasMaterialDraft(false);
    setMaterialForm({
      courseId: m.courseId?._id || m.courseId || '',
      subjectId: m.subjectId?._id || m.subjectId || '',
      semester: m.semester || 1,
      title: m.title || '',
      description: m.description || '',
      fileUrl: m.fileUrl || '',
      fileType: m.fileType || 'pdf',
    });
    setIsUploadModalOpen(true);
  };

  const handleDeleteMaterial = async (mId) => {
    if (!(await confirm({ title: 'Delete Course Material', description: 'Are you sure you want to delete this course material?', confirmLabel: 'Delete' }))) return;
    try {
      setActionLoading(true);
      const res = await api.delete(`/lms/materials/${mId}`);
      if (res.data?.success) {
        toastSuccess('Course material deleted successfully');
        fetchData();
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to delete material');
    } finally {
      setActionLoading(false);
    }
  };

  const handleClearMaterialDraft = async () => {
    await clearDraft(MATERIAL_DRAFT_KEY);
    setHasMaterialDraft(false);

    let defaultSubjId = '';
    let defaultCourseId = '';
    let defaultSemester = 1;

    if (userRole === 'teacher' && teacherAssignments.length > 0) {
      const first = teacherAssignments[0];
      const subj = first.subject || first;
      defaultSubjId = String(subj._id || subj.id || '');
      defaultCourseId = subj.courseId ? String(subj.courseId) : '';
      defaultSemester = subj.semester || 1;
    }

    setMaterialForm({
      courseId: defaultCourseId,
      subjectId: defaultSubjId,
      semester: defaultSemester,
      title: '',
      description: '',
      fileUrl: '',
      fileType: 'pdf',
    });
    setMaterialFile(null);
    toastSuccess('Draft cleared');
  };

  // Update assign form and persist draft to IndexedDB
  const handleAssignFormChange = (field, value) => {
    setAssignForm((prev) => {
      const updated = { ...prev, [field]: value };
      saveDraft(ASSIGNMENT_DRAFT_KEY, updated).catch(() => {});
      return updated;
    });
  };

  // Handle subject selection in Assignment form: auto-sync courseId, semester, and valid section
  const handleAssignSubjectSelect = (selectedSubjId) => {
    if (userRole === 'teacher') {
      const matched = teacherAssignments.filter((a) => {
        const s = a.subject || a;
        return String(s._id || s.id) === String(selectedSubjId);
      });
      const firstMatch = matched[0];
      const subjObj = firstMatch?.subject || firstMatch;
      const validSections = Array.from(new Set(matched.map((a) => a.section).filter(Boolean)));
      const chosenSection = validSections.length > 0 ? validSections[0] : '';

      setAssignForm((prev) => {
        const updated = {
          ...prev,
          subjectId: selectedSubjId,
          courseId: subjObj?.courseId ? String(subjObj.courseId) : prev.courseId,
          semester: subjObj?.semester || prev.semester || 1,
          section: chosenSection,
        };
        saveDraft(ASSIGNMENT_DRAFT_KEY, updated).catch(() => {});
        return updated;
      });
    } else {
      handleAssignFormChange('subjectId', selectedSubjId);
    }
  };

  // Update material form and persist draft to IndexedDB
  const handleMaterialFormChange = (field, value) => {
    setMaterialForm((prev) => {
      const updated = { ...prev, [field]: value };
      saveDraft(MATERIAL_DRAFT_KEY, updated).catch(() => {});
      return updated;
    });
  };

  // Handle subject selection in Material form: auto-sync courseId and semester
  const handleMaterialSubjectSelect = (selectedSubjId) => {
    if (userRole === 'teacher') {
      const matched = teacherAssignments.find((a) => {
        const s = a.subject || a;
        return String(s._id || s.id) === String(selectedSubjId);
      });
      const subjObj = matched?.subject || matched;
      setMaterialForm((prev) => {
        const updated = {
          ...prev,
          subjectId: selectedSubjId,
          courseId: subjObj?.courseId ? String(subjObj.courseId) : prev.courseId,
          semester: subjObj?.semester || prev.semester || 1,
        };
        saveDraft(MATERIAL_DRAFT_KEY, updated).catch(() => {});
        return updated;
      });
    } else {
      handleMaterialFormChange('subjectId', selectedSubjId);
    }
  };

  const handleUploadMaterial = async (e) => {
    e.preventDefault();
    if (!materialForm.courseId || !materialForm.subjectId || !materialForm.title) {
      toastError('Please fill in Course, Subject, and Title.');
      return;
    }

    try {
      setActionLoading(true);
      const formData = new FormData();
      formData.append('courseId', materialForm.courseId);
      formData.append('subjectId', materialForm.subjectId);
      formData.append('semester', materialForm.semester);
      formData.append('title', materialForm.title);
      formData.append('description', materialForm.description || '');
      formData.append('fileType', materialForm.fileType);

      if (materialFile) {
        formData.append('file', materialFile);
      } else if (materialForm.fileUrl) {
        formData.append('fileUrl', materialForm.fileUrl);
      } else if (!editingMaterial) {
        toastError('Please upload a document file or provide a valid link.');
        setActionLoading(false);
        return;
      }

      const res = editingMaterial
        ? await api.put(`/lms/materials/${editingMaterial._id}`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
          })
        : await api.post('/lms/materials', formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
          });

      if (res.data?.success) {
        toastSuccess(editingMaterial ? 'Course material updated successfully!' : 'Course material published successfully!');
        if (!editingMaterial) {
          await clearDraft(MATERIAL_DRAFT_KEY);
          setHasMaterialDraft(false);
        }
        setEditingMaterial(null);
        setIsUploadModalOpen(false);
        setMaterialFile(null);
        setMaterialForm({
          courseId: '',
          subjectId: '',
          semester: 1,
          title: '',
          description: '',
          fileUrl: '',
          fileType: 'pdf',
        });
        fetchData();
      }
    } catch (err) {
      toastError(err.response?.data?.message || (editingMaterial ? 'Failed to update material' : 'Failed to upload material'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleCreateAssignment = async (e) => {
    e.preventDefault();
    if (!assignForm.courseId || !assignForm.subjectId || !assignForm.title || !assignForm.dueDate) {
      toastError('Please fill in Course, Subject, Title, and Due Date.');
      return;
    }

    if (userRole === 'teacher' && (!assignForm.section || assignForm.section === 'ALL')) {
      toastError('Please select one of your assigned sections.');
      return;
    }

    try {
      setActionLoading(true);
      const combinedDueDate = assignForm.dueTime
        ? `${assignForm.dueDate}T${assignForm.dueTime}:00`
        : assignForm.dueDate;

      const formData = new FormData();
      formData.append('courseId', assignForm.courseId);
      formData.append('subjectId', assignForm.subjectId);
      formData.append('semester', assignForm.semester);
      formData.append('section', assignForm.section || 'ALL');
      formData.append('title', assignForm.title);
      formData.append('description', assignForm.description || '');
      formData.append('instructions', assignForm.instructions || '');
      formData.append('dueDate', combinedDueDate);
      formData.append('maxMarks', assignForm.maxMarks);
      formData.append('passingMarks', assignForm.passingMarks);
      formData.append('minFileSizeMB', assignForm.minFileSizeMB !== undefined ? assignForm.minFileSizeMB : 0);
      formData.append('maxFileSizeMB', assignForm.maxFileSizeMB !== undefined ? assignForm.maxFileSizeMB : 25);
      formData.append('allowedFormats', JSON.stringify(assignForm.allowedFormats || ['.pdf', '.docx', '.zip']));

      if (assignmentRefFile) {
        formData.append('file', assignmentRefFile);
      } else if (assignForm.attachmentUrl) {
        formData.append('attachmentUrl', assignForm.attachmentUrl);
      }

      const res = editingAssignment
        ? await api.put(`/lms/assignments/${editingAssignment._id}`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
          })
        : await api.post('/lms/assignments', formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
          });

      if (res.data?.success) {
        toastSuccess(editingAssignment ? 'Assignment updated successfully!' : 'Assignment created successfully!');
        if (!editingAssignment) {
          await clearDraft(ASSIGNMENT_DRAFT_KEY);
          setHasAssignmentDraft(false);
        }
        if (detailAssignment && editingAssignment && detailAssignment._id === editingAssignment._id) {
          setDetailAssignment(res.data.assignment || { ...detailAssignment, ...assignForm, dueDate: combinedDueDate });
        }
        setEditingAssignment(null);
        setIsAssignModalOpen(false);
        setAssignmentRefFile(null);
        setAssignForm({
          courseId: '',
          subjectId: '',
          semester: 1,
          section: 'ALL',
          title: '',
          description: '',
          instructions: '',
          dueDate: '',
          dueTime: '23:59',
          maxMarks: 20,
          passingMarks: 8,
          minFileSizeMB: 0,
          maxFileSizeMB: 25,
          allowedFormats: ['.pdf', '.docx', '.zip'],
          attachmentUrl: '',
        });
        fetchData();
      }
    } catch (err) {
      toastError(err.response?.data?.message || (editingAssignment ? 'Failed to update assignment' : 'Failed to create assignment'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleSubmitAssignment = async (e) => {
    e.preventDefault();
    if (!selectedAssignment) return;

    try {
      setActionLoading(true);
      const formData = new FormData();
      if (submissionFile) {
        // 1. Format validation
        const ext = '.' + (submissionFile.name.split('.').pop() || '').toLowerCase();
        const allowed = (selectedAssignment.allowedFormats || ['.pdf', '.docx', '.zip']).map((f) =>
          f.startsWith('.') ? f.toLowerCase() : `.${f.toLowerCase()}`
        );
        if (!allowed.includes(ext)) {
          toastError(`Invalid format "${ext}". Allowed format(s) for this assignment: ${allowed.join(', ')}`);
          setActionLoading(false);
          return;
        }

        // 2. Document size validation
        const sizeMB = parseFloat((submissionFile.size / (1024 * 1024)).toFixed(2));
        const minSize = selectedAssignment.minFileSizeMB || 0;
        const maxSize = selectedAssignment.maxFileSizeMB || 25;

        if (minSize > 0 && sizeMB < minSize) {
          toastError(`File size (${sizeMB} MB) is below the minimum required limit of ${minSize} MB.`);
          setActionLoading(false);
          return;
        }

        if (maxSize > 0 && sizeMB > maxSize) {
          toastError(`File size (${sizeMB} MB) exceeds the maximum allowed limit of ${maxSize} MB.`);
          setActionLoading(false);
          return;
        }

        formData.append('file', submissionFile);
      } else if (submissionUrl) {
        formData.append('fileUrl', submissionUrl);
      } else {
        toastError('Please select a file to upload or enter a submission URL.');
        setActionLoading(false);
        return;
      }

      const res = await api.post(`/lms/assignments/${selectedAssignment._id}/submit`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      if (res.data?.success) {
        toastSuccess(res.data.message || 'Assignment submitted successfully!');
        setIsSubmitModalOpen(false);
        const updatedAssignment = res.data.assignment;
        if (detailAssignment && selectedAssignment && String(detailAssignment._id) === String(selectedAssignment._id)) {
          if (updatedAssignment) {
            setDetailAssignment(updatedAssignment);
          }
        }
        setSelectedAssignment(null);
        setSubmissionFile(null);
        setSubmissionUrl('');
        fetchData();
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to submit assignment');
    } finally {
      setActionLoading(false);
    }
  };

  // Open detailed assignment view (full screen view for submissions & grading for faculty, evaluation summary for students)
  const handleOpenDetailsModal = (assignment) => {
    setDetailAssignment(assignment);
    setSubmissionSearch('');
    setSubmissionStatusFilter('all');

    const initialGrading = {};
    (assignment.submissions || []).forEach((s) => {
      initialGrading[s._id] = {
        marks: s.marksObtained !== null && s.marksObtained !== undefined ? String(s.marksObtained) : '',
        feedback: s.feedback || '',
        saving: false,
      };
    });
    setGradingState(initialGrading);
  };

  const handleGradeInputChange = (submissionId, field, value) => {
    setGradingState((prev) => ({
      ...prev,
      [submissionId]: {
        ...(prev[submissionId] || { marks: '', feedback: '' }),
        [field]: value,
      },
    }));
  };

  const handleSaveGrade = async (assignmentId, submissionId) => {
    const gradeData = gradingState[submissionId];
    if (!gradeData) return;

    if (gradeData.marks !== '' && (isNaN(Number(gradeData.marks)) || Number(gradeData.marks) < 0)) {
      toastError('Please enter a valid non-negative number for marks.');
      return;
    }
    if (detailAssignment?.maxMarks && Number(gradeData.marks) > detailAssignment.maxMarks) {
      toastError(`Marks cannot exceed maximum marks (${detailAssignment.maxMarks}).`);
      return;
    }

    try {
      setGradingState((prev) => ({
        ...prev,
        [submissionId]: { ...prev[submissionId], saving: true },
      }));

      const res = await api.put(`/lms/assignments/${assignmentId}/submissions/${submissionId}/grade`, {
        marksObtained: gradeData.marks !== '' ? Number(gradeData.marks) : undefined,
        feedback: gradeData.feedback,
      });

      if (res.data?.success) {
        toastSuccess('Grade and remarks recorded successfully!');
        const updatedSub = res.data.submission;

        // Update detailAssignment state
        setDetailAssignment((prev) => {
          if (!prev) return prev;
          const updatedSubs = (prev.submissions || []).map((s) => {
            if (String(s._id) === String(submissionId)) {
              return {
                ...s,
                marksObtained: updatedSub.marksObtained,
                feedback: updatedSub.feedback,
                gradedBy: updatedSub.gradedBy,
                gradedAt: updatedSub.gradedAt,
              };
            }
            return s;
          });
          return { ...prev, submissions: updatedSubs };
        });

        // Update main assignments list
        setAssignments((prev) =>
          prev.map((a) => {
            if (String(a._id) === String(assignmentId)) {
              const updatedSubs = (a.submissions || []).map((s) => {
                if (String(s._id) === String(submissionId)) {
                  return {
                    ...s,
                    marksObtained: updatedSub.marksObtained,
                    feedback: updatedSub.feedback,
                    gradedBy: updatedSub.gradedBy,
                    gradedAt: updatedSub.gradedAt,
                  };
                }
                return s;
              });
              return { ...a, submissions: updatedSubs };
            }
            return a;
          })
        );
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to record grade');
    } finally {
      setGradingState((prev) => ({
        ...prev,
        [submissionId]: { ...prev[submissionId], saving: false },
      }));
    }
  };

  // Filtered submissions in details modal
  const filteredModalSubmissions = useMemo(() => {
    if (!detailAssignment) return [];
    let list = detailAssignment.submissions || [];

    if (submissionStatusFilter === 'graded') {
      list = list.filter((s) => s.marksObtained !== null && s.marksObtained !== undefined);
    } else if (submissionStatusFilter === 'pending') {
      list = list.filter((s) => s.marksObtained === null || s.marksObtained === undefined);
    }

    if (submissionSearch.trim()) {
      const q = submissionSearch.trim().toLowerCase();
      list = list.filter((s) => {
        const name = (s.studentId?.name || '').toLowerCase();
        const roll = (s.studentId?.rollNo || '').toLowerCase();
        const email = (s.studentId?.email || '').toLowerCase();
        return name.includes(q) || roll.includes(q) || email.includes(q);
      });
    }

    return list;
  }, [detailAssignment, submissionStatusFilter, submissionSearch]);

  // Filter subjects based on selected course if available
  const filteredSubjects = (courseId) => {
    if (!courseId) return subjects;
    const filtered = subjects.filter((s) => {
      const sCourseId = s.courseId?._id || s.courseId;
      return !sCourseId || sCourseId.toString() === courseId.toString();
    });
    return filtered.length > 0 ? filtered : subjects;
  };

  return (
    <div className="space-y-6 font-sans">
      {detailAssignment ? (
        <div className="space-y-6">
          {/* Top Fullscreen Header & Action Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-line">
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setDetailAssignment(null)}
                className="text-xs font-bold flex items-center gap-1.5 cursor-pointer bg-surface hover:bg-surface-container shadow-xs border-line"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Course Hub
              </Button>
              <div className="h-6 w-px bg-surface-container-high hidden sm:block" />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-primary/10 text-primary uppercase tracking-wide">
                    {userRole === 'student' ? 'Assignment Details & Performance' : 'Submissions & Assessment Gradebook'}
                  </span>
                  <span className="text-xs text-ink-faint font-mono">&bull;</span>
                  <span className="text-xs font-bold text-ink-soft">
                    {detailAssignment.subjectId?.subjectName || detailAssignment.subjectId?.name || 'Subject'}
                  </span>
                </div>
                <h1 className="text-xl sm:text-2xl font-bold text-ink tracking-tight mt-0.5">
                  {detailAssignment.title}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-center">
              {(userRole === 'admin' || userRole === 'teacher' || userRole === 'super_admin') && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleOpenEditAssignment(detailAssignment)}
                    className="text-xs font-bold flex items-center gap-1.5 cursor-pointer bg-surface hover:bg-surface-subtle border-line"
                  >
                    <Pencil className="w-3.5 h-3.5 text-ink-soft" />
                    Edit Assignment
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleDeleteAssignment(detailAssignment._id)}
                    className="text-xs font-bold flex items-center gap-1.5 cursor-pointer bg-surface hover:bg-status-error-bg text-status-error-text border-status-error-border"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-status-error-text" />
                    Delete
                  </Button>
                </>
              )}
            </div>
          </div>

          {/* Assignment Summary Banner */}
          <div className="p-4 bg-surface-subtle border border-line rounded-xl space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="primary" size="sm">
                  {detailAssignment.subjectId?.subjectCode || detailAssignment.subjectId?.code || 'Subject'}
                </Badge>
                <span className="text-xs font-bold text-ink-muted">
                  {detailAssignment.subjectId?.subjectName || detailAssignment.subjectId?.name}
                </span>
                <span className="text-xs text-ink-faint">&bull;</span>
                <span className="text-xs text-ink-soft">Sem {detailAssignment.semester}</span>
                <span className="text-xs text-ink-faint">&bull;</span>
                <span className="text-xs text-ink-soft">
                  Target Sec: <strong className="text-ink">{detailAssignment.section || 'ALL'}</strong>
                </span>
              </div>
              <div className="flex items-center gap-3 text-xs">
                <span className="font-semibold text-ink-soft flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-ink-faint" />
                  Due: {new Date(detailAssignment.dueDate).toLocaleString()}
                </span>
                <span className="px-2.5 py-1 bg-primary/10 text-primary font-bold rounded-lg">
                  Max Marks: {detailAssignment.maxMarks} (Pass: {detailAssignment.passingMarks || 8})
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-surface-container text-ink-muted text-xs font-semibold rounded-lg border border-line">
                <FileText className="w-3.5 h-3.5 text-ink-soft" />
                Formats: {detailAssignment.allowedFormats?.join(', ') || '.pdf, .docx, .zip'}
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-surface-container text-ink-muted text-xs font-semibold rounded-lg border border-line">
                Size: {detailAssignment.minFileSizeMB > 0 ? `Min ${detailAssignment.minFileSizeMB} MB • ` : ''}Max {detailAssignment.maxFileSizeMB || 25} MB
              </span>
            </div>

            {detailAssignment.description && (
              <p className="text-xs text-ink-soft pt-1">{detailAssignment.description}</p>
            )}

            {detailAssignment.instructions && (
              <div className="p-2.5 bg-surface border border-line/80 rounded-lg text-xs text-ink-soft">
                <strong className="text-ink-muted">Rubric / Instructions: </strong>
                {detailAssignment.instructions}
              </div>
            )}

            {detailAssignment.attachmentUrl && (
              <div className="pt-1">
                <a
                  href={resolveFileUrl(detailAssignment.attachmentUrl)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs text-primary font-bold hover:underline"
                >
                  <Paperclip className="w-3.5 h-3.5" />
                  <span>Download Reference Material / Question Sheet</span>
                </a>
              </div>
            )}
          </div>

          {/* View A: Admin / Faculty View (Submissions Table & Marks / Remark Input) */}
          {userRole !== 'student' ? (
            <div className="space-y-4">
              {/* Stats Row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 bg-surface rounded-xl border border-line shadow-xs">
                  <div className="text-[11px] font-semibold text-ink-soft">Total Submissions</div>
                  <div className="text-lg font-bold text-ink mt-0.5">
                    {detailAssignment.submissions?.length || 0}
                  </div>
                </div>
                <div className="p-3 bg-status-success-bg/50 rounded-xl border border-status-success-border shadow-xs">
                  <div className="text-[11px] font-semibold text-status-success-text">Evaluated</div>
                  <div className="text-lg font-bold text-status-success-text mt-0.5">
                    {(detailAssignment.submissions || []).filter(
                      (s) => s.marksObtained !== null && s.marksObtained !== undefined
                    ).length}
                  </div>
                </div>
                <div className="p-3 bg-status-warning-bg/50 rounded-xl border border-status-warning-border shadow-xs">
                  <div className="text-[11px] font-semibold text-status-warning-text">Pending Evaluation</div>
                  <div className="text-lg font-bold text-status-warning-text mt-0.5">
                    {(detailAssignment.submissions || []).filter(
                      (s) => s.marksObtained === null || s.marksObtained === undefined
                    ).length}
                  </div>
                </div>
                <div className="p-3 bg-indigo-50/50 rounded-xl border border-indigo-200/70 shadow-xs">
                  <div className="text-[11px] font-semibold text-indigo-700">Average Score</div>
                  <div className="text-lg font-bold text-indigo-700 mt-0.5">
                    {(() => {
                      const graded = (detailAssignment.submissions || []).filter(
                        (s) => s.marksObtained !== null && s.marksObtained !== undefined
                      );
                      if (!graded.length) return '—';
                      const total = graded.reduce((sum, s) => sum + Number(s.marksObtained || 0), 0);
                      return `${(total / graded.length).toFixed(1)} / ${detailAssignment.maxMarks}`;
                    })()}
                  </div>
                </div>
              </div>

              {/* Submissions Filter Toolbar */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-2.5 w-full sm:w-auto flex-1">
                  <div className="relative flex-1 sm:w-64">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-ink-faint" />
                    <input
                      type="text"
                      placeholder="Search student or roll no..."
                      value={submissionSearch}
                      onChange={(e) => setSubmissionSearch(e.target.value)}
                      className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-line bg-surface-subtle text-ink outline-none focus:bg-surface focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                  <select
                    value={submissionStatusFilter}
                    onChange={(e) => setSubmissionStatusFilter(e.target.value)}
                    className="px-3 py-1.5 text-xs rounded-xl border border-line bg-surface-subtle text-ink outline-none focus:bg-surface focus:ring-2 focus:ring-primary/20 font-semibold cursor-pointer"
                  >
                    <option value="all">All Submissions</option>
                    <option value="pending">Pending Evaluation</option>
                    <option value="graded">Graded</option>
                  </select>
                </div>
                <span className="text-xs text-ink-faint self-end sm:self-center">
                  Showing {filteredModalSubmissions.length} of {detailAssignment.submissions?.length || 0} student submissions
                </span>
              </div>

              {/* Table of Submissions */}
              <div className="overflow-x-auto border border-line rounded-xl bg-surface shadow-xs max-h-[520px]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-surface-subtle/90 border-b border-line text-ink-soft font-bold sticky top-0 z-10">
                      <th className="py-2.5 px-3">Student Details</th>
                      <th className="py-2.5 px-2">Sec</th>
                      <th className="py-2.5 px-3">Submitted Asset</th>
                      <th className="py-2.5 px-3">Submitted At</th>
                      <th className="py-2.5 px-2">Status</th>
                      <th className="py-2.5 px-3 w-32">Marks (Max: {detailAssignment.maxMarks})</th>
                      <th className="py-2.5 px-3 min-w-[200px]">Faculty Remark</th>
                      <th className="py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/60">
                    {filteredModalSubmissions.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-ink-faint italic">
                          No student submissions found matching your filters.
                        </td>
                      </tr>
                    ) : (
                      filteredModalSubmissions.map((sub) => {
                        const student = sub.studentId || {};
                        const sName = student.name || 'Student';
                        const sRoll = student.rollNo || student.enrollmentNumber || '—';
                        const sEmail = student.email || '';
                        const sSection = student.section || detailAssignment.section || '—';
                        const isGraded = sub.marksObtained !== null && sub.marksObtained !== undefined;
                        const currentGrade = gradingState[sub._id] || {
                          marks: isGraded ? String(sub.marksObtained) : '',
                          feedback: sub.feedback || '',
                          saving: false,
                        };

                        return (
                          <tr key={sub._id} className="hover:bg-surface-subtle/60 transition-colors">
                            <td className="py-2.5 px-3">
                              <div className="font-bold text-ink">{sName}</div>
                              <div className="text-[11px] font-mono text-ink-soft">
                                {sRoll} {sEmail ? `• ${sEmail}` : ''}
                              </div>
                            </td>
                            <td className="py-2.5 px-2">
                              <span className="px-1.5 py-0.5 rounded bg-surface-container font-bold text-[11px] text-ink-muted">
                                {sSection}
                              </span>
                            </td>
                            <td className="py-2.5 px-3">
                              {sub.fileUrl ? (
                                <a
                                  href={resolveFileUrl(sub.fileUrl)}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1.5 text-primary font-bold hover:underline"
                                  title="View / Download submitted document"
                                >
                                  <Paperclip className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate max-w-[140px] block">
                                    {sub.fileName || 'Submitted Document'}
                                  </span>
                                  {sub.fileSizeMB ? (
                                    <span className="text-[10px] text-ink-faint shrink-0 font-normal">
                                      ({sub.fileSizeMB}MB)
                                    </span>
                                  ) : null}
                                </a>
                              ) : (
                                <span className="text-ink-faint italic">No file attached</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <div className="text-ink-muted">
                                {new Date(sub.submittedAt).toLocaleDateString()}{' '}
                                {new Date(sub.submittedAt).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </div>
                              {sub.isLate ? (
                                <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded text-[10px] font-bold bg-status-warning-bg text-status-warning-text border border-status-warning-border">
                                  Late Submission
                                </span>
                              ) : (
                                <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded text-[10px] font-bold bg-status-success-bg text-status-success-text border border-status-success-border">
                                  On Time
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-2">
                              {isGraded ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-status-success-bg text-status-success-text">
                                  Graded
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-status-warning-bg text-status-warning-text">
                                  Pending
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-1">
                                <input
                                  type="number"
                                  min="0"
                                  max={detailAssignment.maxMarks}
                                  step="0.5"
                                  placeholder="0"
                                  value={currentGrade.marks}
                                  onChange={(e) => handleGradeInputChange(sub._id, 'marks', e.target.value)}
                                  className="w-16 px-2 py-1 text-xs font-bold text-ink border border-line rounded-lg outline-none focus:ring-2 focus:ring-primary/20 bg-surface-subtle focus:bg-surface"
                                />
                                <span className="text-[11px] text-ink-faint font-semibold">
                                  /{detailAssignment.maxMarks}
                                </span>
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              <input
                                type="text"
                                placeholder="Enter evaluation remarks..."
                                value={currentGrade.feedback}
                                onChange={(e) => handleGradeInputChange(sub._id, 'feedback', e.target.value)}
                                className="w-full px-2.5 py-1 text-xs text-ink border border-line rounded-lg outline-none focus:ring-2 focus:ring-primary/20 bg-surface-subtle focus:bg-surface"
                              />
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              <Button
                                size="sm"
                                onClick={() => handleSaveGrade(detailAssignment._id, sub._id)}
                                loading={currentGrade.saving}
                                className="text-xs font-bold px-3 py-1 cursor-pointer"
                              >
                                Save Grade
                              </Button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            /* View B: Student Table View */
            <div className="space-y-4">
              {(() => {
                const currentUserId = localStorage.getItem('userId');
                const myStudentSub = (detailAssignment.submissions || []).find(
                  (s) => String(s.studentId?._id || s.studentId) === String(currentUserId)
                );

                if (!myStudentSub) {
                  return (
                    <div className="p-6 bg-surface-subtle border border-dashed border-line rounded-xl text-center space-y-3">
                      <FileText className="w-8 h-8 mx-auto text-ink-faint" />
                      <div>
                        <p className="text-sm font-bold text-ink">You haven't submitted this assignment yet</p>
                        <p className="text-xs text-ink-soft mt-0.5">
                          Please upload your assignment solution before the deadline:{' '}
                          {new Date(detailAssignment.dueDate).toLocaleString()}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        onClick={() => {
                          setSelectedAssignment(detailAssignment);
                          setIsSubmitModalOpen(true);
                        }}
                        className="font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" /> Submit Work Now
                      </Button>
                    </div>
                  );
                }

                const isGraded = myStudentSub.marksObtained !== null && myStudentSub.marksObtained !== undefined;
                const isPassed = isGraded && myStudentSub.marksObtained >= (detailAssignment.passingMarks || 8);

                return (
                  <div className="space-y-4">
                    {/* Performance Highlight Banner */}
                    <div
                      className={`p-4 rounded-xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
                        isGraded
                          ? isPassed
                            ? 'bg-status-success-bg/80 border-status-success-border text-status-success-text'
                            : 'bg-status-warning-bg/80 border-status-warning-border text-status-warning-text'
                          : 'bg-status-info-bg/80 border-status-info-border text-status-info-text'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        {isGraded ? (
                          <Award className={`w-6 h-6 ${isPassed ? 'text-status-success-text' : 'text-status-warning-text'}`} />
                        ) : (
                          <Clock className="w-6 h-6 text-status-info-text" />
                        )}
                        <div>
                          <div className="text-sm font-bold">
                            {isGraded
                              ? `Evaluation Score: ${myStudentSub.marksObtained} / ${detailAssignment.maxMarks}`
                              : 'Submission Received — Evaluation Pending'}
                          </div>
                          <div className="text-xs opacity-80">
                            {isGraded
                              ? isPassed
                                ? 'Congratulations, you have successfully satisfied the passing threshold for this assignment.'
                                : 'Passing criteria was not met. Review the feedback and consult your faculty if needed.'
                              : 'Your instructor is currently reviewing submissions. Marks and remarks will appear below once released.'}
                          </div>
                        </div>
                      </div>

                      {isGraded && (
                        <Badge tone={isPassed ? 'success' : 'warning'} size="md">
                          {isPassed ? 'PASSED' : 'NEEDS REVISION'}
                        </Badge>
                      )}
                    </div>

                    {/* Structured Student Evaluation Table */}
                    <div className="border border-line rounded-xl overflow-hidden bg-surface shadow-xs">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-surface-subtle border-b border-line text-ink-muted font-bold">
                            <th className="py-2.5 px-4 w-1/3">Evaluation Metric / Item</th>
                            <th className="py-2.5 px-4 w-2/3">Status & Faculty Feedback</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line/60">
                          <tr>
                            <td className="py-3 px-4 font-semibold text-ink-soft">Submission Status</td>
                            <td className="py-3 px-4 font-bold text-ink flex items-center gap-2">
                              <span className="inline-flex items-center gap-1 text-status-success-text">
                                <Check className="w-4 h-4" /> Submitted
                              </span>
                              {myStudentSub.isLate ? (
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-status-warning-bg text-status-warning-text border border-status-warning-border">
                                  Late Submission
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-status-success-bg text-status-success-text border border-status-success-border">
                                  On Time
                                </span>
                              )}
                            </td>
                          </tr>
                          <tr>
                            <td className="py-3 px-4 font-semibold text-ink-soft">Uploaded Document</td>
                            <td className="py-3 px-4">
                              {myStudentSub.fileUrl ? (
                                <a
                                  href={resolveFileUrl(myStudentSub.fileUrl)}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1.5 text-primary font-bold hover:underline"
                                >
                                  <Paperclip className="w-4 h-4" />
                                  <span>{myStudentSub.fileName || 'View Your Submitted Work'}</span>
                                  {myStudentSub.fileSizeMB ? (
                                    <span className="text-ink-faint font-normal">
                                      ({myStudentSub.fileSizeMB} MB)
                                    </span>
                                  ) : null}
                                </a>
                              ) : (
                                <span className="text-ink-faint italic">No document link</span>
                              )}
                            </td>
                          </tr>
                          <tr>
                            <td className="py-3 px-4 font-semibold text-ink-soft">Submission Timestamp</td>
                            <td className="py-3 px-4 text-ink">
                              {new Date(myStudentSub.submittedAt).toLocaleString()}
                            </td>
                          </tr>
                          <tr>
                            <td className="py-3 px-4 font-semibold text-ink-soft">Marks Awarded</td>
                            <td className="py-3 px-4 font-bold text-ink">
                              {isGraded ? (
                                <span className="text-sm text-primary font-bold">
                                  {myStudentSub.marksObtained} / {detailAssignment.maxMarks} Marks
                                </span>
                              ) : (
                                <span className="text-status-warning-text font-semibold">Evaluation in Progress</span>
                              )}
                            </td>
                          </tr>
                          <tr>
                            <td className="py-3 px-4 font-semibold text-ink-soft">Passing Threshold</td>
                            <td className="py-3 px-4 text-ink-muted">
                              {detailAssignment.passingMarks || 8} Marks (out of {detailAssignment.maxMarks})
                            </td>
                          </tr>
                          <tr>
                            <td className="py-3 px-4 font-semibold text-ink-soft">Faculty Remarks & Notes</td>
                            <td className="py-3 px-4">
                              {myStudentSub.feedback ? (
                                <div className="p-3 bg-surface-subtle border border-line rounded-lg text-ink font-medium">
                                  "{myStudentSub.feedback}"
                                </div>
                              ) : (
                                <span className="text-ink-faint italic">
                                  {isGraded
                                    ? 'No written feedback was provided.'
                                    : 'Feedback pending evaluation.'}
                                </span>
                              )}
                            </td>
                          </tr>
                          {myStudentSub.gradedAt && (
                            <tr>
                              <td className="py-3 px-4 font-semibold text-ink-soft">
                                Evaluation Date & Faculty
                              </td>
                              <td className="py-3 px-4 text-ink-muted">
                                {new Date(myStudentSub.gradedAt).toLocaleDateString()} &bull;{' '}
                                {myStudentSub.gradedBy?.name || 'Assigned Instructor'}
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-ink tracking-tight flex items-center gap-2">
                <FolderGit2 className="w-7 h-7 text-primary" />
                Smart LMS Course Hub
              </h1>
              <p className="text-sm text-ink-soft mt-1">
                Centralized digital syllabus repository, lecture notes, assignments, and submission dropboxes.
              </p>
            </div>
        <div className="flex items-center gap-3">
          {(userRole === 'admin' || userRole === 'teacher' || userRole === 'super_admin') && (
            <>
              <Button
                variant="outline"
                onClick={handleOpenUploadModal}
                className="text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                Upload Material
              </Button>
              <Button
                onClick={handleOpenAssignModal}
                className="text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <Plus className="w-4 h-4" />
                New Assignment
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-line gap-4">
        <button
          onClick={() => setActiveTab('materials')}
          className={`pb-3 text-sm font-bold flex items-center gap-2 border-b-2 transition cursor-pointer ${
            activeTab === 'materials' ? 'border-primary text-primary' : 'border-transparent text-ink-soft hover:text-ink'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          Course Materials ({materials.length})
        </button>
        <button
          onClick={() => setActiveTab('assignments')}
          className={`pb-3 text-sm font-bold flex items-center gap-2 border-b-2 transition cursor-pointer ${
            activeTab === 'assignments' ? 'border-primary text-primary' : 'border-transparent text-ink-soft hover:text-ink'
          }`}
        >
          <FileText className="w-4 h-4" />
          Assignments & Submissions ({assignments.length})
        </button>
      </div>

      {/* Tab 1: Course Materials */}
      {activeTab === 'materials' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {loading ? (
            <div className="col-span-full py-12 text-center text-ink-soft">
              <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-primary" />
              <span>Loading syllabus materials...</span>
            </div>
          ) : materials.length === 0 ? (
            <Card className="col-span-full p-12 text-center border-dashed border-2 border-line">
              <FolderGit2 className="w-10 h-10 mx-auto mb-2 text-slate-300" />
              <p className="font-semibold text-ink">No course materials uploaded yet</p>
              <p className="text-xs text-ink-soft mt-1">Upload lecture slides, syllabus sheets, and reference notes.</p>
            </Card>
          ) : (
            materials.map((m) => (
              <Card key={m._id} className="p-4 border-line flex flex-col justify-between hover:shadow-md transition">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <Badge className="text-[10px] bg-primary/10 text-primary">
                      {m.subjectId?.subjectCode || m.subjectId?.code || 'Subject'}
                    </Badge>
                    <span className="text-[10px] font-mono text-ink-faint uppercase">{m.fileType}</span>
                  </div>
                  <h3 className="text-sm font-bold text-ink mt-2">{m.title}</h3>
                  <p className="text-xs text-ink-soft mt-1 line-clamp-2">{m.description || 'No description provided.'}</p>
                </div>

                <div className="mt-4 pt-3 border-t border-line/60 flex items-center justify-between">
                  <span className="text-[11px] text-ink-faint">by {m.uploadedBy?.name || 'Instructor'}</span>
                  <div className="flex items-center gap-2">
                    {userRole !== 'student' && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleOpenEditMaterial(m)}
                          className="p-1.5 rounded-lg text-ink-faint hover:text-primary hover:bg-surface-container transition cursor-pointer"
                          title="Edit Material"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteMaterial(m._id)}
                          className="p-1.5 rounded-lg text-ink-faint hover:text-status-error-text hover:bg-status-error-bg transition cursor-pointer"
                          title="Delete Material"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                    <a
                      href={resolveFileUrl(m.fileUrl)}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-bold text-primary hover:underline flex items-center gap-1"
                    >
                      View Document &rarr;
                    </a>
                  </div>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {/* Tab 2: Assignments */}
      {activeTab === 'assignments' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {loading ? (
            <div className="col-span-full py-12 text-center text-ink-soft">
              <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-primary" />
              <span>Loading assignments...</span>
            </div>
          ) : assignments.length === 0 ? (
            <Card className="col-span-full p-12 text-center border-dashed border-2 border-line">
              <FileText className="w-10 h-10 mx-auto mb-2 text-slate-300" />
              <p className="font-semibold text-ink">No assignments posted</p>
              <p className="text-xs text-ink-soft mt-1">Assignments scheduled for students will appear here.</p>
            </Card>
          ) : (
            assignments.map((a) => {
              const currentUserId = localStorage.getItem('userId');
              const mySubmission = (a.submissions || []).find((s) => s.studentId?.toString() === currentUserId || s.studentId?._id?.toString() === currentUserId);

              return (
                <Card key={a._id} className="p-5 border-line flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Badge className="text-[10px] bg-surface-container text-ink-muted">
                          {a.subjectId?.subjectName || a.subjectId?.name || 'Subject'}
                        </Badge>
                        <span className="text-[10px] font-semibold text-ink-soft">
                          Sec: {a.section || 'ALL'}
                        </span>
                      </div>
                      <span className="text-xs font-bold text-ink">
                        Max: {a.maxMarks} Marks (Pass: {a.passingMarks || 8})
                      </span>
                    </div>

                    <h3 className="text-base font-bold text-ink mt-2">{a.title}</h3>
                    <p className="text-xs text-ink-soft mt-1">{a.description || 'Complete the assignment instructions.'}</p>

                    {a.instructions && (
                      <div className="mt-2.5 p-2.5 bg-surface-subtle rounded-lg border border-line/60 text-xs text-ink-soft">
                        <span className="font-bold text-ink-muted">Rubric / Instructions: </span>
                        {a.instructions}
                      </div>
                    )}

                    {a.attachmentUrl && (
                      <div className="mt-2 text-xs">
                        <a
                          href={resolveFileUrl(a.attachmentUrl)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-primary font-bold hover:underline"
                        >
                          <Paperclip className="w-3.5 h-3.5" /> Reference Material
                        </a>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 pt-3 border-t border-line/60 flex items-center justify-between text-xs">
                    <span className="text-ink-soft flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      Due: {new Date(a.dueDate).toLocaleDateString()} {new Date(a.dueDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>

                    {userRole === 'student' ? (
                      <div className="flex flex-wrap items-center gap-2">
                        {mySubmission ? (
                          <>
                            <span className="inline-flex items-center gap-1 text-status-success-text font-bold text-xs">
                              <Check className="w-3.5 h-3.5" /> Submitted
                            </span>
                            {mySubmission.marksObtained !== null && (
                              <span className="font-bold text-ink">
                                Score: {mySubmission.marksObtained}/{a.maxMarks}
                              </span>
                            )}
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenDetailsModal(a)}
                              className="text-xs font-semibold flex items-center gap-1 cursor-pointer bg-surface hover:bg-surface-subtle"
                            >
                              <Eye className="w-3.5 h-3.5 text-primary" /> View Details & Marks
                            </Button>
                          </>
                        ) : (
                          <>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenDetailsModal(a)}
                              className="text-xs font-semibold flex items-center gap-1 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" /> Details
                            </Button>
                            <Button
                              size="sm"
                              onClick={() => {
                                setSelectedAssignment(a);
                                setIsSubmitModalOpen(true);
                              }}
                              className="text-xs font-bold flex items-center gap-1 shadow-sm cursor-pointer"
                            >
                              <Send className="w-3.5 h-3.5" /> Submit Work
                            </Button>
                          </>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className="text-ink-soft font-semibold text-xs">
                          Submissions: {a.submissions?.length || 0}
                        </span>
                        {userRole !== 'student' && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleOpenEditAssignment(a)}
                              className="p-1.5 rounded-lg text-ink-faint hover:text-primary hover:bg-surface-container transition cursor-pointer"
                              title="Edit Assignment"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteAssignment(a._id)}
                              className="p-1.5 rounded-lg text-ink-faint hover:text-status-error-text hover:bg-status-error-bg transition cursor-pointer"
                              title="Delete Assignment"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleOpenDetailsModal(a)}
                          className="text-xs font-semibold flex items-center gap-1.5 cursor-pointer bg-surface hover:bg-surface-subtle shadow-xs border-line"
                        >
                          <Users className="w-3.5 h-3.5 text-primary" />
                          <span>View Submissions & Grade</span>
                        </Button>
                      </div>
                    )}
                  </div>
                </Card>
              );
            })
          )}
        </div>
      )}
        </>
      )}

      {/* Modal: Upload / Edit Material */}
      <Modal
        isOpen={isUploadModalOpen}
        onClose={() => {
          setIsUploadModalOpen(false);
          setEditingMaterial(null);
        }}
        title={editingMaterial ? "Edit Course Syllabus / Lecture Material" : "Upload Course Syllabus / Lecture Material"}
      >
        <form onSubmit={handleUploadMaterial} className="space-y-4 py-1">
          <DraftRestoredBanner
            hasDraft={hasMaterialDraft}
            onDiscard={handleClearMaterialDraft}
          />

          <div>
            <label className="text-xs font-bold text-ink-muted mb-1 block">Course Program *</label>
            <select
              required
              value={materialForm.courseId}
              onChange={(e) => handleMaterialFormChange('courseId', e.target.value)}
              className="w-full px-3 py-2 text-sm bg-surface border border-line rounded-lg text-ink focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="">Select Course</option>
              {courses.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name} {c.code ? `(${c.code})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-bold text-ink-muted mb-1 flex items-center justify-between">
              <span>Subject *</span>
              {userRole === 'teacher' && (
                <span className="text-[11px] font-medium text-primary">Your Teaching Subjects</span>
              )}
            </label>
            <select
              required
              value={materialForm.subjectId}
              onChange={(e) => handleMaterialSubjectSelect(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-surface border border-line rounded-lg text-ink focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="">Select Subject</option>
              {userRole === 'teacher' ? (
                teacherUniqueSubjects.length === 0 ? (
                  <option value="" disabled>No teaching subjects assigned to you</option>
                ) : (
                  teacherUniqueSubjects.map((s) => (
                    <option key={s._id || s.id} value={s._id || s.id}>
                      {s.subjectName || s.name} ({s.subjectCode || s.code || 'CODE'})
                    </option>
                  ))
                )
              ) : (
                filteredSubjects(materialForm.courseId).map((s) => (
                  <option key={s._id || s.id} value={s._id || s.id}>
                    {s.subjectName || s.name} ({s.subjectCode || s.code || 'CODE'})
                  </option>
                ))
              )}
            </select>
          </div>

          <Input
            label="Material Title *"
            required
            placeholder="e.g. Unit 3 - Microcontroller Bus Architectures"
            value={materialForm.title}
            onChange={(e) => handleMaterialFormChange('title', e.target.value)}
          />

          <div>
            <label className="text-xs font-bold text-ink-muted mb-1 block">Description</label>
            <textarea
              className="w-full text-sm border border-line rounded-lg p-2.5 bg-surface text-ink focus:outline-none focus:ring-2 focus:ring-primary/20"
              rows="2"
              placeholder="Summary of topics covered, reference textbooks, etc."
              value={materialForm.description}
              onChange={(e) => handleMaterialFormChange('description', e.target.value)}
            />
          </div>

          {/* File Picker or URL */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-ink-muted block">Upload Document (PDF, Word, ZIP)</label>
            <input
              type="file"
              accept=".pdf,.doc,.docx,.zip,image/*"
              onChange={(e) => setMaterialFile(e.target.files[0])}
              className="w-full text-xs text-ink-soft file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-primary/10 file:text-primary hover:file:bg-primary/20 cursor-pointer"
            />
            <div className="text-center text-xs text-ink-faint py-0.5">— OR ENTER EXTERNAL URL —</div>
            <Input
              placeholder="https://... (Cloud link)"
              value={materialForm.fileUrl}
              onChange={(e) => handleMaterialFormChange('fileUrl', e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-line/60">
            <Button
              variant="outline"
              type="button"
              onClick={() => {
                setIsUploadModalOpen(false);
                setEditingMaterial(null);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" loading={actionLoading} className="font-bold">
              {editingMaterial ? "Update Course Material" : "Publish Material"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: New / Edit Assignment */}
      <Modal
        isOpen={isAssignModalOpen}
        onClose={() => {
          setIsAssignModalOpen(false);
          setEditingAssignment(null);
        }}
        title={editingAssignment ? "Edit Assignment Details & Schedule" : "Create New Assignment"}
        size="lg"
      >
        <form onSubmit={handleCreateAssignment} className="space-y-4 py-1">
          <DraftRestoredBanner
            hasDraft={hasAssignmentDraft}
            onDiscard={handleClearAssignDraft}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-ink-muted mb-1 block">Course Program *</label>
              <select
                required
                value={assignForm.courseId}
                onChange={(e) => {
                  const val = e.target.value;
                  handleAssignFormChange('courseId', val);
                  if (userRole === 'teacher') {
                    const matching = teacherAssignments.filter((a) => {
                      const s = a.subject || a;
                      const sCid = String(s.courseId?._id || s.courseId || '');
                      return !val || sCid === String(val);
                    });
                    if (matching.length > 0) {
                      const first = matching[0];
                      const s = first.subject || first;
                      handleAssignSubjectSelect(String(s._id || s.id));
                    } else {
                      setAssignForm((prev) => ({ ...prev, subjectId: '', section: '' }));
                    }
                  }
                }}
                className="w-full px-3 py-2 text-sm bg-surface border border-line rounded-lg text-ink focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="">Select Course</option>
                {courses.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name} {c.code ? `(${c.code})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-bold text-ink-muted mb-1 flex items-center justify-between">
                <span>Subject *</span>
                {userRole === 'teacher' && (
                  <span className="text-[11px] font-medium text-primary">Your Teaching Subjects</span>
                )}
              </label>
              <select
                required
                value={assignForm.subjectId}
                onChange={(e) => handleAssignSubjectSelect(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-surface border border-line rounded-lg text-ink focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="">Select Subject</option>
                {userRole === 'teacher' ? (
                  teacherUniqueSubjects.length === 0 ? (
                    <option value="" disabled>No teaching subjects assigned to you</option>
                  ) : (
                    teacherUniqueSubjects.map((s) => (
                      <option key={s._id || s.id} value={s._id || s.id}>
                        {s.subjectName || s.name} ({s.subjectCode || s.code || 'CODE'})
                      </option>
                    ))
                  )
                ) : (
                  filteredSubjects(assignForm.courseId).map((s) => (
                    <option key={s._id || s.id} value={s._id || s.id}>
                      {s.subjectName || s.name} ({s.subjectCode || s.code || 'CODE'})
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Assignment Title *"
              required
              placeholder="e.g. Lab Exercise 4 - GPIO Interfacing"
              value={assignForm.title}
              onChange={(e) => handleAssignFormChange('title', e.target.value)}
            />
            <div>
              <label className="text-xs font-bold text-ink-muted mb-1 flex items-center justify-between">
                <span>Target Section *</span>
                {userRole === 'teacher' && (
                  <span className="text-[11px] font-medium text-status-success-text">Assigned Sections Only</span>
                )}
              </label>
              {userRole === 'teacher' ? (
                teacherAssignments.length === 0 ? (
                  <div className="p-2.5 bg-status-warning-bg border border-status-warning-border rounded-lg text-status-warning-text text-xs flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0 text-amber-500" />
                    <span>No teaching section assigned to your profile.</span>
                  </div>
                ) : !assignForm.subjectId ? (
                  <select
                    disabled
                    className="w-full px-3 py-2 text-sm bg-surface-container border border-line rounded-lg text-ink-faint cursor-not-allowed"
                  >
                    <option>Select a subject first...</option>
                  </select>
                ) : availableSectionsForSelectedSubject.length === 0 ? (
                  <div className="p-2.5 bg-status-error-bg border border-status-error-border rounded-lg text-status-error-text text-xs flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                    <span>You are not assigned to any section for this subject.</span>
                  </div>
                ) : (
                  <select
                    required
                    value={assignForm.section}
                    onChange={(e) => handleAssignFormChange('section', e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-surface border border-line rounded-lg text-ink focus:outline-none focus:ring-2 focus:ring-primary/20"
                  >
                    {availableSectionsForSelectedSubject.map((sec) => (
                      <option key={sec} value={sec}>
                        Section {sec} (Your Assigned Section)
                      </option>
                    ))}
                  </select>
                )
              ) : (
                <select
                  value={assignForm.section}
                  onChange={(e) => handleAssignFormChange('section', e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-surface border border-line rounded-lg text-ink focus:outline-none focus:ring-2 focus:ring-primary/20"
                >
                  <option value="ALL">All Sections (Entire Cohort)</option>
                  {managedSections.length > 0 ? (
                    managedSections.map((sec) => (
                      <option key={sec._id || sec.name} value={sec.name}>
                        Section {sec.name}
                      </option>
                    ))
                  ) : (
                    ['A', 'B', 'C', 'D'].map((sec) => (
                      <option key={sec} value={sec}>
                        Section {sec}
                      </option>
                    ))
                  )}
                </select>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <Input
              label="Submission Due Date *"
              type="date"
              required
              value={assignForm.dueDate}
              onChange={(e) => handleAssignFormChange('dueDate', e.target.value)}
            />
            <Input
              label="Due Time"
              type="time"
              value={assignForm.dueTime}
              onChange={(e) => handleAssignFormChange('dueTime', e.target.value)}
            />
            <Input
              label="Maximum Marks"
              type="number"
              min="5"
              max="100"
              value={assignForm.maxMarks}
              onChange={(e) => handleAssignFormChange('maxMarks', e.target.value)}
            />
            <Input
              label="Passing Marks"
              type="number"
              min="1"
              max="100"
              value={assignForm.passingMarks}
              onChange={(e) => handleAssignFormChange('passingMarks', e.target.value)}
            />
          </div>

          <div>
            <label className="text-xs font-bold text-ink-muted mb-1 block">Evaluation Rubric & Instructions</label>
            <textarea
              className="w-full text-sm border border-line rounded-lg p-2.5 bg-surface text-ink focus:outline-none focus:ring-2 focus:ring-primary/20"
              rows="3"
              placeholder="Detail formatting requirements, deliverables, grading criteria, and late penalties..."
              value={assignForm.instructions}
              onChange={(e) => handleAssignFormChange('instructions', e.target.value)}
            />
          </div>

          {/* Student Submission Constraints: Formats & File Size Limits */}
          <div className="p-3.5 bg-surface-subtle border border-line rounded-xl space-y-3">
            <h4 className="text-xs font-bold text-ink uppercase tracking-wider">
              Student Submission Constraints
            </h4>

            {/* Allowed Formats */}
            <div>
              <label className="text-xs font-bold text-ink-muted mb-1.5 block">
                Allowed Document Formats
              </label>
              <div className="flex flex-wrap gap-2">
                {[
                  { label: "PDF (.pdf)", ext: ".pdf" },
                  { label: "Word (.docx)", ext: ".docx" },
                  { label: "ZIP Archive (.zip)", ext: ".zip" },
                  { label: "PowerPoint (.pptx)", ext: ".pptx" },
                  { label: "Images (.png, .jpg)", ext: ".png,.jpg" },
                ].map((item) => {
                  const currentFormats = assignForm.allowedFormats || ['.pdf', '.docx', '.zip'];
                  const exts = item.ext.split(',');
                  const isSelected = exts.every((e) => currentFormats.includes(e));
                  return (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => {
                        let updated;
                        if (isSelected) {
                          updated = currentFormats.filter((f) => !exts.includes(f));
                          if (updated.length === 0) updated = ['.pdf']; // keep at least one format
                        } else {
                          updated = Array.from(new Set([...currentFormats, ...exts]));
                        }
                        handleAssignFormChange('allowedFormats', updated);
                      }}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-lg border transition cursor-pointer ${
                        isSelected
                          ? "bg-primary text-white border-primary shadow-xs"
                          : "bg-surface text-ink-muted border-line hover:bg-surface-container"
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-ink-soft mt-1">
                Active permitted formats: <strong className="text-ink-muted">{assignForm.allowedFormats?.join(', ') || '.pdf'}</strong>
              </p>
            </div>

            {/* Min and Max File Size */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Minimum Document Size (MB)"
                type="number"
                min="0"
                step="0.5"
                placeholder="0 (no minimum)"
                value={assignForm.minFileSizeMB ?? 0}
                onChange={(e) => handleAssignFormChange('minFileSizeMB', e.target.value)}
                helperText="Uploads below this size will be rejected."
              />
              <Input
                label="Maximum Document Size (MB)"
                type="number"
                min="0.5"
                step="1"
                placeholder="25"
                value={assignForm.maxFileSizeMB ?? 25}
                onChange={(e) => handleAssignFormChange('maxFileSizeMB', e.target.value)}
                helperText="Uploads exceeding this size will be rejected."
              />
            </div>
          </div>

          {/* Reference Document Attachment */}
          <div>
            <label className="text-xs font-bold text-ink-muted mb-1 block">Attach Reference Problem Sheet / Question Paper</label>
            <input
              type="file"
              accept=".pdf,.doc,.docx,.zip"
              onChange={(e) => setAssignmentRefFile(e.target.files[0])}
              className="w-full text-xs text-ink-soft file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-primary/10 file:text-primary hover:file:bg-primary/20 cursor-pointer"
            />
          </div>

          {userRole === 'teacher' && teacherAssignments.length === 0 && (
            <div className="p-3 bg-status-warning-bg border border-status-warning-border rounded-lg text-status-warning-text text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-status-warning-text" />
              <span>You cannot post assignments because you are not assigned to any teaching section. Please contact your department administrator to allocate sections to your faculty profile.</span>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-4 border-t border-line/60">
            <Button
              variant="outline"
              type="button"
              onClick={() => {
                setIsAssignModalOpen(false);
                setEditingAssignment(null);
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              loading={actionLoading}
              disabled={userRole === 'teacher' && (!assignForm.subjectId || availableSectionsForSelectedSubject.length === 0)}
              className="font-bold"
            >
              {editingAssignment ? "Update Assignment" : "Create Assignment"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Submit Assignment */}
      <Modal isOpen={isSubmitModalOpen} onClose={() => setIsSubmitModalOpen(false)} title="Submit Assignment Work">
        {selectedAssignment && (
          <form onSubmit={handleSubmitAssignment} className="space-y-4 py-1">
            <div className="p-3 bg-primary/5 border border-primary/20 rounded-xl space-y-1.5">
              <p className="text-sm font-bold text-ink">{selectedAssignment.title}</p>
              <p className="text-xs text-ink-soft">
                Deadline: {new Date(selectedAssignment.dueDate).toLocaleString()} &bull; Max: {selectedAssignment.maxMarks} Marks
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                <span className="px-2 py-0.5 rounded bg-primary/10 text-primary font-bold">
                  Accepted Formats: {selectedAssignment.allowedFormats?.join(', ') || '.pdf, .docx, .zip'}
                </span>
                <span className="px-2 py-0.5 rounded bg-surface-container-high/80 text-ink-muted font-bold">
                  Document Size: {selectedAssignment.minFileSizeMB > 0 ? `Min ${selectedAssignment.minFileSizeMB} MB • ` : ''}Max {selectedAssignment.maxFileSizeMB || 25} MB
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-ink-muted block">
                Upload Submission File ({selectedAssignment.allowedFormats?.join(', ') || 'PDF, DOCX, ZIP'})
              </label>
              <input
                type="file"
                accept={selectedAssignment.allowedFormats?.join(',') || '.pdf,.doc,.docx,.zip'}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    const ext = '.' + (file.name.split('.').pop() || '').toLowerCase();
                    const allowed = (selectedAssignment.allowedFormats || ['.pdf', '.docx', '.zip']).map((f) =>
                      f.startsWith('.') ? f.toLowerCase() : `.${f.toLowerCase()}`
                    );
                    if (!allowed.includes(ext)) {
                      toastError(`Invalid format "${ext}". This assignment only accepts: ${allowed.join(', ')}`);
                      e.target.value = '';
                      setSubmissionFile(null);
                      return;
                    }
                    const sizeMB = parseFloat((file.size / (1024 * 1024)).toFixed(2));
                    const minSize = selectedAssignment.minFileSizeMB || 0;
                    const maxSize = selectedAssignment.maxFileSizeMB || 25;
                    if (minSize > 0 && sizeMB < minSize) {
                      toastError(`File size (${sizeMB} MB) is below the minimum required limit of ${minSize} MB.`);
                      e.target.value = '';
                      setSubmissionFile(null);
                      return;
                    }
                    if (maxSize > 0 && sizeMB > maxSize) {
                      toastError(`File size (${sizeMB} MB) exceeds the maximum allowed limit of ${maxSize} MB.`);
                      e.target.value = '';
                      setSubmissionFile(null);
                      return;
                    }
                  }
                  setSubmissionFile(file || null);
                }}
                className="w-full text-xs text-ink-soft file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-primary/10 file:text-primary hover:file:bg-primary/20 cursor-pointer"
              />
              <div className="text-center text-xs text-ink-faint py-0.5">— OR SUBMIT DRIVE / EXTERNAL LINK —</div>
              <Input
                placeholder="https://drive.google.com/... or cloud link"
                value={submissionUrl}
                onChange={(e) => setSubmissionUrl(e.target.value)}
              />
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-line/60">
              <Button variant="outline" type="button" onClick={() => setIsSubmitModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={actionLoading} className="font-bold flex items-center gap-2">
                <Send className="w-4 h-4" /> Submit Work
              </Button>
            </div>
          </form>
        )}
      </Modal>


    </div>
  );
}
