import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useConfirm } from '../../contexts/ConfirmContext';
import {
  Calendar,
  Clock,
  MapPin,
  Users,
  Award,
  Shield,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  QrCode,
  Scan,
  UserCheck,
  ChevronRight,
  ExternalLink,
  Edit2,
  Trash2,
  Sparkles,
  RefreshCw,
  Lock,
  UserPlus,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api from '../../utils/api';
import Card from '../common/ui/Card';
import Button from '../common/ui/Button';
import Badge from '../common/ui/Badge';
import Modal from '../common/ui/Modal';
import Input, { Select, Textarea } from '../common/ui/Input';
import Table from '../common/ui/Table';
import EmptyState from '../common/ui/EmptyState';
import UniversalSpinner from '../common/ui/UniversalSpinner';
import Pagination from '../common/ui/Pagination';
import DraftRestoredBanner from '../common/ui/DraftRestoredBanner';
import { useToast } from '../../contexts/ToastContext';
import { saveDraft, getDraft, clearDraft } from '../../utils/indexedDBStorage';

const CATEGORIES = ['Academic', 'Cultural', 'Sports', 'Workshop', 'Seminar', 'Conference', 'Hackathon', 'Other'];

export default function EventManager() {
  const navigate = useNavigate();
  const { success: toastSuccess, error: toastError, info: toastInfo } = useToast();
  const confirm = useConfirm();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterCategory, setFilterCategory] = useState('all');
  const [timeframe, setTimeframe] = useState('all'); // all | upcoming | past
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  // Modals
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState(null);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [rolesModalOpen, setRolesModalOpen] = useState(false);
  const [rosterModalOpen, setRosterModalOpen] = useState(false);
  const [eventRoster, setEventRoster] = useState([]);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [eventRoles, setEventRoles] = useState([]);
  const [rolesLoading, setRolesLoading] = useState(false);

  // Dynamic Role Form
  const [newRoleForm, setNewRoleForm] = useState({
    userId: '',
    roleName: '',
    permissions: ['events:scan_entry', 'events:scan_exit', 'events:view_roster'],
  });
  const [selectedUserForRole, setSelectedUserForRole] = useState(null);

  // Paginated User Picker Modal State
  const [userPickerOpen, setUserPickerOpen] = useState(false);
  const [userPickerLoading, setUserPickerLoading] = useState(false);
  const [userPickerList, setUserPickerList] = useState([]);
  const [userPickerPagination, setUserPickerPagination] = useState({ page: 1, limit: 8, total: 0, pages: 1 });
  const [userPickerSearch, setUserPickerSearch] = useState('');
  const [userPickerRole, setUserPickerRole] = useState('all');

  // Create / Edit Form State
  const [formData, setFormData] = useState({
    title: '',
    heading: '',
    subHeading: '',
    description: '',
    category: 'Academic',
    venue: '',
    startDate: '',
    endDate: '',
    registrationDeadline: '',
    minStayMinutes: 45,
    lateEntryCutoffMinutes: 30,
    capacity: '',
    certificatesEnabled: false,
    certificateTemplate: 'standard_participation',
    status: 'Published',
  });
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [hasDraft, setHasDraft] = useState(false);
  const [draftRestoredTime, setDraftRestoredTime] = useState('');

  const toDateTimeLocal = (dateVal) => {
    if (!dateVal) return '';
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  // Debounced auto-save form draft to IndexedDB to prevent accidental loss
  useEffect(() => {
    if (!createModalOpen || editingEvent) return;

    const hasContent = Boolean(
      formData.title?.trim() ||
      formData.heading?.trim() ||
      formData.subHeading?.trim() ||
      formData.venue?.trim() ||
      formData.description?.trim()
    );

    if (!hasContent) return;

    const timer = setTimeout(() => {
      saveDraft('event_form_draft_create', formData);
    }, 600);

    return () => clearTimeout(timer);
  }, [formData, createModalOpen, editingEvent]);

  const fetchEvents = useCallback(async () => {
    try {
      setRefreshing(true);
      const res = await api.get('/events', {
        params: {
          category: filterCategory !== 'all' ? filterCategory : undefined,
          timeframe: timeframe !== 'all' ? timeframe : undefined,
          search: search.trim() || undefined,
        },
      });
      if (res.data?.success) {
        setEvents(res.data.data || []);
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to fetch events');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [filterCategory, timeframe, search]);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  // Fetch paginated institutional users for role assignment
  const fetchPickerUsers = useCallback(async (page = 1, role = userPickerRole, q = userPickerSearch) => {
    try {
      setUserPickerLoading(true);
      const res = await api.get('/events/users/paginated', {
        params: {
          page,
          limit: 8,
          role: role !== 'all' ? role : undefined,
          q: q.trim() || undefined,
        },
      });
      if (res.data?.success) {
        setUserPickerList(res.data.data || []);
        setUserPickerPagination(res.data.pagination || { page: 1, limit: 8, total: 0, pages: 1 });
      }
    } catch {
      // ignore
    } finally {
      setUserPickerLoading(false);
    }
  }, [userPickerRole, userPickerSearch]);

  const handleOpenUserPicker = () => {
    setUserPickerOpen(true);
    fetchPickerUsers(1, userPickerRole, userPickerSearch);
  };

  const handleSelectUser = (user) => {
    setSelectedUserForRole(user);
    setNewRoleForm((prev) => ({ ...prev, userId: user._id }));
    setUserPickerOpen(false);
  };

  const handleClearSelectedUser = () => {
    setSelectedUserForRole(null);
    setNewRoleForm((prev) => ({ ...prev, userId: '' }));
  };

  const handleOpenCreate = async () => {
    setEditingEvent(null);
    setErrorMsg('');

    // Check IndexedDB for unsaved form draft
    try {
      const savedDraft = await getDraft('event_form_draft_create');
      if (
        savedDraft &&
        savedDraft.data &&
        (savedDraft.data.title || savedDraft.data.venue || savedDraft.data.heading || savedDraft.data.description)
      ) {
        setFormData(savedDraft.data);
        setHasDraft(true);
        setDraftRestoredTime(
          savedDraft.updatedAt
            ? new Date(savedDraft.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : 'earlier'
        );
        setCreateModalOpen(true);
        toastInfo('Restored your unsaved event draft from IndexedDB.');
        return;
      }
    } catch {
      // ignore and proceed to clean slate
    }

    const startObj = new Date(Date.now() + 2 * 60 * 60 * 1000);
    const endObj = new Date(startObj.getTime() + 2 * 60 * 60 * 1000);
    const deadlineObj = new Date(startObj.getTime() - 30 * 60 * 1000);

    setFormData({
      title: '',
      heading: '',
      subHeading: '',
      description: '',
      category: 'Academic',
      venue: '',
      startDate: toDateTimeLocal(startObj),
      endDate: toDateTimeLocal(endObj),
      registrationDeadline: toDateTimeLocal(deadlineObj),
      minStayMinutes: 45,
      lateEntryCutoffMinutes: 30,
      capacity: '',
      certificatesEnabled: false,
      certificateTemplate: 'standard_participation',
      status: 'Published',
    });
    setHasDraft(false);
    setCreateModalOpen(true);
  };

  const handleDiscardDraft = async () => {
    await clearDraft('event_form_draft_create');
    setHasDraft(false);

    const startObj = new Date(Date.now() + 2 * 60 * 60 * 1000);
    const endObj = new Date(startObj.getTime() + 2 * 60 * 60 * 1000);
    const deadlineObj = new Date(startObj.getTime() - 30 * 60 * 1000);

    setFormData({
      title: '',
      heading: '',
      subHeading: '',
      description: '',
      category: 'Academic',
      venue: '',
      startDate: toDateTimeLocal(startObj),
      endDate: toDateTimeLocal(endObj),
      registrationDeadline: toDateTimeLocal(deadlineObj),
      minStayMinutes: 45,
      lateEntryCutoffMinutes: 30,
      capacity: '',
      certificatesEnabled: false,
      certificateTemplate: 'standard_participation',
      status: 'Published',
    });
    toastInfo('Draft discarded.');
  };

  const handleStartDateChange = (newStartStr) => {
    const updates = { startDate: newStartStr };
    if (newStartStr) {
      const newStart = new Date(newStartStr);
      // If endDate is before or equal to newStart, push endDate to newStart + 2 hours
      if (formData.endDate) {
        const currentEnd = new Date(formData.endDate);
        if (currentEnd <= newStart) {
          const autoEnd = new Date(newStart.getTime() + 2 * 60 * 60 * 1000);
          updates.endDate = toDateTimeLocal(autoEnd);
        }
      }
      // If registrationDeadline is after newStart, clamp to 30 mins before newStart
      if (formData.registrationDeadline) {
        const currentDeadline = new Date(formData.registrationDeadline);
        if (currentDeadline > newStart) {
          const autoDeadline = new Date(newStart.getTime() - 30 * 60 * 1000);
          updates.registrationDeadline = toDateTimeLocal(autoDeadline);
        }
      }
    }
    setFormData((prev) => ({ ...prev, ...updates }));
  };

  const handleEndDateChange = (newEndStr) => {
    if (formData.startDate && newEndStr) {
      const start = new Date(formData.startDate);
      const end = new Date(newEndStr);
      if (end <= start) {
        toastError('End date must be strictly after event start date');
      }
    }
    setFormData((prev) => ({ ...prev, endDate: newEndStr }));
  };

  const handleDeadlineChange = (newDeadlineStr) => {
    if (formData.startDate && newDeadlineStr) {
      const start = new Date(formData.startDate);
      const deadline = new Date(newDeadlineStr);
      if (deadline > start) {
        toastError('Registration deadline cannot be after the event start date');
        return;
      }
    }
    setFormData((prev) => ({ ...prev, registrationDeadline: newDeadlineStr }));
  };

  const handleOpenEdit = (event) => {
    const now = new Date();
    const isCancelled = event.status === 'Cancelled';
    const isCompleted = event.status === 'Completed' || now > new Date(event.endDate);
    const isLive = (event.status === 'Ongoing') || (now >= new Date(event.startDate) && now <= new Date(event.endDate));

    if (isCancelled) {
      toastError('Cancelled events cannot be edited.');
      return;
    }
    if (isCompleted) {
      toastError('Completed events cannot be edited.');
      return;
    }
    if (isLive) {
      toastError('Live in-progress events cannot be edited while in session.');
      return;
    }

    setEditingEvent(event);
    setHasDraft(false);
    setFormData({
      title: event.title || '',
      heading: event.heading || '',
      subHeading: event.subHeading || '',
      description: event.description || '',
      category: event.category || 'Academic',
      venue: event.venue || '',
      startDate: toDateTimeLocal(event.startDate),
      endDate: toDateTimeLocal(event.endDate),
      registrationDeadline: toDateTimeLocal(event.registrationDeadline),
      minStayMinutes: event.minStayMinutes ?? 45,
      lateEntryCutoffMinutes: event.lateEntryCutoffMinutes ?? 30,
      capacity: event.capacity ?? '',
      certificatesEnabled: Boolean(event.certificatesEnabled),
      certificateTemplate: event.certificateTemplate || 'standard_participation',
      status: event.status || 'Published',
    });
    setErrorMsg('');
    setCreateModalOpen(true);
  };

  const handleSubmitEvent = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    // Form & Date edge-case validation
    if (!formData.title?.trim() || !formData.venue?.trim() || !formData.startDate || !formData.endDate) {
      toastError('Title, venue, start date, and end date are required');
      return;
    }

    const now = new Date(Date.now() - 5 * 60 * 1000);
    const start = new Date(formData.startDate);
    const end = new Date(formData.endDate);

    if (!editingEvent && start < now) {
      toastError('Event start date cannot be in the past');
      return;
    }

    if (end <= start) {
      toastError('Event end date must be strictly after the start date');
      return;
    }

    if (formData.registrationDeadline) {
      const deadline = new Date(formData.registrationDeadline);
      if (!editingEvent && deadline < now) {
        toastError('Registration deadline cannot be in the past');
        return;
      }
      if (deadline > start) {
        toastError('Registration deadline cannot be after the event start date');
        return;
      }
    }

    setSubmitting(true);

    try {
      const payload = {
        ...formData,
        registrationDeadline: formData.registrationDeadline ? new Date(formData.registrationDeadline).toISOString() : null,
        capacity: formData.capacity !== '' && !isNaN(formData.capacity) ? parseInt(formData.capacity, 10) : null,
        minStayMinutes: parseInt(formData.minStayMinutes, 10) || 0,
        lateEntryCutoffMinutes: parseInt(formData.lateEntryCutoffMinutes, 10) || 0,
      };

      if (editingEvent) {
        const res = await api.put(`/events/${editingEvent._id}`, payload);
        if (res.data?.success) {
          if (payload.status === 'Cancelled') {
            toastSuccess(`Event "${payload.title}" has been cancelled. Urgent cancellation broadcast sent across campus.`);
          } else {
            toastSuccess(`Event "${payload.title}" updated successfully! Real-time notice updated.`);
          }
          setCreateModalOpen(false);
          setEditingEvent(null);
          fetchEvents();
        }
      } else {
        const res = await api.post('/events', payload);
        if (res.data?.success) {
          // Clear draft from IndexedDB
          await clearDraft('event_form_draft_create');
          setHasDraft(false);
          toastSuccess(`Event "${payload.title}" published! Automated notice alert broadcasted.`);
          setCreateModalOpen(false);
          fetchEvents();
        }
      }
    } catch (err) {
      const errMsg = err.response?.data?.message || (editingEvent ? 'Failed to update event' : 'Failed to create event');
      setErrorMsg(errMsg);
      toastError(errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  // Open Roles Management Modal
  const handleOpenRoles = async (event) => {
    setSelectedEvent(event);
    setRolesModalOpen(true);
    setRolesLoading(true);
    setSelectedUserForRole(null);
    setNewRoleForm({
      userId: '',
      roleName: '',
      permissions: ['events:scan_entry', 'events:scan_exit', 'events:view_roster'],
    });

    try {
      const res = await api.get(`/events/${event._id}/roles`);
      setEventRoles(res.data?.data || []);
    } catch {
      setErrorMsg('Failed to load event roles');
      toastError('Failed to load event roles');
    } finally {
      setRolesLoading(false);
    }
  };

  const handleAssignRole = async (e) => {
    e.preventDefault();
    if (!newRoleForm.userId || !newRoleForm.roleName) return;

    try {
      const res = await api.post(`/events/${selectedEvent._id}/roles`, newRoleForm);
      if (res.data?.success) {
        setEventRoles((prev) => [...prev.filter((r) => r.userId?._id !== newRoleForm.userId), res.data.data]);
        const assignedUserName = selectedUserForRole?.name || 'Member';
        setNewRoleForm({
          userId: '',
          roleName: '',
          permissions: ['events:scan_entry', 'events:scan_exit', 'events:view_roster'],
        });
        setSelectedUserForRole(null);
        toastSuccess(`Role "${newRoleForm.roleName}" assigned to ${assignedUserName}! Notification dispatched.`);
      }
    } catch (err) {
      const errMsg = err.response?.data?.message || 'Failed to assign role';
      setErrorMsg(errMsg);
      toastError(errMsg);
    }
  };

  const handleRemoveRole = async (userId) => {
    if (!(await confirm({ title: 'Revoke Role Assignment', description: 'Revoke this role assignment?', confirmLabel: 'Revoke' }))) return;
    try {
      await api.delete(`/events/${selectedEvent._id}/roles/${userId}`);
      setEventRoles((prev) => prev.filter((r) => r.userId?._id !== userId));
      toastInfo('Dynamic role assignment revoked.');
    } catch (err) {
      const errMsg = err.response?.data?.message || 'Failed to revoke role';
      setErrorMsg(errMsg);
      toastError(errMsg);
    }
  };

  // Open Roster Modal
  const handleOpenRoster = async (event) => {
    setSelectedEvent(event);
    setRosterModalOpen(true);
    setRosterLoading(true);
    try {
      const res = await api.get(`/events/${event._id}/roster`);
      setEventRoster(res.data?.data || []);
    } catch (err) {
      setErrorMsg('Failed to load roster');
      toastError('Failed to load roster');
    } finally {
      setRosterLoading(false);
    }
  };

  const handleWaiveStay = async (studentId, isLateCheckIn) => {
    const promptMsg = isLateCheckIn
      ? 'Enter waiver justification for late check-in (e.g. Authorized transit delay, administrative duty):'
      : 'Enter waiver justification for early departure/stay requirement (e.g. Authorized medical/sports departure):';
    const reason = prompt(promptMsg);
    if (!reason) return;

    try {
      const res = await api.post(`/events/${selectedEvent._id}/waive`, { studentId, reason });
      if (res.data?.success) {
        const updated = res.data.data;
        setEventRoster((prev) =>
          prev.map((r) =>
            (r.studentId?._id === studentId || r.studentId === studentId)
              ? { ...r, ...updated, studentId: r.studentId }
              : r
          )
        );
        toastSuccess(res.data.message || 'Waiver applied successfully.');
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to authorize waiver');
    }
  };

  const AVAILABLE_PERMISSIONS = [
    { key: 'events:manage', label: 'Edit Event Details' },
    { key: 'events:manage_roles', label: 'Delegate Sub-Roles' },
    { key: 'events:scan_entry', label: 'Entry Check-In Scanner' },
    { key: 'events:scan_exit', label: 'Exit Check-Out Scanner' },
    { key: 'events:view_roster', label: 'View Attendee Roster' },
    { key: 'events:waive', label: 'Authorize Early Departure Waiver' },
  ];

  return (
    <div className="space-y-6">
      {/* Header Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-2xl bg-surface border border-line/70 shadow-card">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-extrabold text-ink tracking-tight">Dynamic Event Management</h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary/10 text-primary border border-primary/20">
              Institutional Gatekeeper
            </span>
          </div>
          <p className="text-xs text-ink-muted mt-1">
            Publish campus symposiums, conferences, sports meets, and assign dynamic non-hardcoded sub-roles.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <Button variant="secondary" onClick={fetchEvents} disabled={refreshing}>
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </Button>
          {(localStorage.getItem('role') === 'admin' || localStorage.getItem('role') === 'super_admin') && (
            <Button variant="primary" onClick={handleOpenCreate}>
              <Plus className="w-4 h-4" />
              <span>Create Event</span>
            </Button>
          )}
        </div>
      </div>

      {/* Notifications */}
      {successMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          <span>{successMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-700 dark:text-rose-300 text-xs font-medium flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-500" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Filters Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 p-4 rounded-xl bg-surface-subtle/50 border border-line">
        <div className="sm:col-span-2 relative">
          <Search className="w-4 h-4 text-ink-muted absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search events by title or venue..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 h-9 text-xs rounded-lg border border-line bg-surface text-ink outline-none focus:border-primary"
          />
        </div>
        <div>
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="w-full h-9 px-3 text-xs rounded-lg border border-line bg-surface text-ink outline-none focus:border-primary"
          >
            <option value="all">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <div>
          <select
            value={timeframe}
            onChange={(e) => setTimeframe(e.target.value)}
            className="w-full h-9 px-3 text-xs rounded-lg border border-line bg-surface text-ink outline-none focus:border-primary"
          >
            <option value="all">All Dates</option>
            <option value="upcoming">Upcoming & Live</option>
            <option value="past">Completed History</option>
          </select>
        </div>
      </div>

      {/* Events Bento Grid */}
      {loading ? (
        <UniversalSpinner text="Loading events..." />
      ) : events.length === 0 ? (
        <EmptyState
          icon={Calendar}
          title="No events found"
          description="Create your first institutional event or adjust your search filters."
          actionLabel="Create Event"
          onAction={handleOpenCreate}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {events.map((event) => {
            const isCancelled = event.status === 'Cancelled';
            const isDraft = event.status === 'Draft';
            const isCompleted = event.status === 'Completed' || (!isCancelled && !isDraft && new Date() > new Date(event.endDate));
            const isLive = !isCancelled && !isDraft && !isCompleted && new Date() >= new Date(event.startDate) && new Date() <= new Date(event.endDate);
            const isUpcoming = !isCancelled && !isDraft && !isCompleted && new Date() < new Date(event.startDate);

            return (
              <Card key={event._id} className={`p-5 flex flex-col justify-between hover:border-primary/40 transition shadow-xs group ${isCancelled ? 'border-rose-300/60 bg-rose-500/[0.02]' : ''}`}>
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-primary/10 text-primary border border-primary/20">
                      {event.category}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        isCancelled
                          ? 'bg-rose-500/15 text-rose-600 border border-rose-500/30'
                          : isDraft
                          ? 'bg-amber-500/15 text-amber-600 border border-amber-500/30'
                          : isLive
                          ? 'bg-emerald-500/15 text-emerald-600 border border-emerald-500/30 animate-pulse'
                          : isUpcoming
                          ? 'bg-blue-500/15 text-blue-600 border border-blue-500/30'
                          : 'bg-surface-subtle text-ink-muted border border-line'
                      }`}
                    >
                      {isCancelled
                        ? '🚫 Cancelled'
                        : isDraft
                        ? '📝 Draft'
                        : isLive
                        ? '● Live Now'
                        : isUpcoming
                        ? 'Upcoming'
                        : 'Completed'}
                    </span>
                  </div>

                  <div>
                    <h3
                      onClick={() => navigate(`/events/${event._id}`)}
                      className={`font-bold text-base transition line-clamp-1 cursor-pointer hover:underline ${isCancelled ? 'text-rose-700 line-through' : 'text-ink hover:text-primary'}`}
                      title="Click to view full event page"
                    >
                      {event.heading || event.title}
                    </h3>
                    {event.subHeading && (
                      <p className="text-xs font-medium text-primary line-clamp-1 mt-0.5">
                        {event.subHeading}
                      </p>
                    )}
                    <p className="text-xs text-ink-muted line-clamp-2 mt-1">
                      {event.description || 'Institutional symposium with biometric check-in tracking.'}
                    </p>
                  </div>

                  {/* Badges: Seats left & Registration Deadline */}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {isCancelled ? (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/15 text-rose-600 border border-rose-500/30">
                        🚫 Event Cancelled by Administration
                      </span>
                    ) : (
                      <>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            event.capacity
                              ? event.registeredCount >= event.capacity
                                ? 'bg-rose-500/10 text-rose-600 border border-rose-500/20'
                                : 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20'
                              : 'bg-primary/10 text-primary border border-primary/20'
                          }`}
                        >
                          {event.capacity
                            ? `${Math.max(0, event.capacity - (event.registeredCount || 0))} seats left (${event.registeredCount || 0}/${event.capacity})`
                            : `${event.registeredCount || 0} registered • Unlimited`}
                        </span>

                        {event.registrationDeadline && (
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              new Date() > new Date(event.registrationDeadline)
                                ? 'bg-rose-500/10 text-rose-600 border border-rose-500/20'
                                : 'bg-amber-500/10 text-amber-600 border border-amber-500/20'
                            }`}
                          >
                            {new Date() > new Date(event.registrationDeadline)
                              ? '⏰ Reg. Closed'
                              : `⏳ Apply by ${new Date(event.registrationDeadline).toLocaleDateString([], { month: 'short', day: 'numeric' })} ${new Date(event.registrationDeadline).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
                          </span>
                        )}
                      </>
                    )}
                  </div>

                  <div className="space-y-1.5 text-xs text-ink-muted pt-2 border-t border-line/60">
                    <div className="flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-primary shrink-0" />
                      <span className="truncate">{event.venue}</span>
                    </div>
                    <div className="flex items-center gap-2 font-mono">
                      <Clock className="w-3.5 h-3.5 text-primary shrink-0" />
                      <span>{new Date(event.startDate).toLocaleDateString()} • {new Date(event.startDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                    <div className="flex items-center gap-2 font-mono text-[11px]">
                      <Shield className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      <span>Min Stay: {event.minStayMinutes} mins</span>
                      {event.certificatesEnabled && (
                        <span className="ml-auto inline-flex items-center gap-1 text-emerald-600 font-bold">
                          <Award className="w-3 h-3" /> Certificate
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {(() => {
                  const userRole = localStorage.getItem('role');
                  const isAdmin = userRole === 'admin' || userRole === 'super_admin';
                  const perms = event.myRole?.permissions || [];
                  const canManage = isAdmin || perms.includes('events:manage');
                  const canManageRoles = isAdmin || perms.includes('events:manage_roles');
                  const canViewRoster = isAdmin || perms.includes('events:view_roster');
                  const canScan = isAdmin || perms.includes('events:scan_entry') || perms.includes('events:scan_exit');

                  return (
                    <div className="pt-4 mt-3 border-t border-line flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {canViewRoster && (
                          <button
                            type="button"
                            onClick={() => handleOpenRoster(event)}
                            className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-surface hover:bg-surface-subtle border border-line text-ink transition shadow-2xs"
                          >
                            Roster ({event.registeredCount || 0})
                          </button>
                        )}
                        {canManageRoles && (
                          <button
                            type="button"
                            onClick={() => handleOpenRoles(event)}
                            className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 transition shadow-2xs"
                          >
                            Dynamic Roles
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 ml-auto">
                        <button
                          type="button"
                          onClick={() => navigate(`/events/${event._id}`)}
                          className="p-1.5 rounded-lg bg-surface hover:bg-surface-subtle text-ink hover:text-primary border border-line transition shadow-2xs"
                          title="View Full Event Page"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </button>
                        {canManage && (() => {
                          const now = new Date();
                          const isCancelled = event.status === 'Cancelled';
                          const isCompleted = event.status === 'Completed' || now > new Date(event.endDate);
                          const isLive = (event.status === 'Ongoing') || (now >= new Date(event.startDate) && now <= new Date(event.endDate));
                          const isNonEditable = isCancelled || isCompleted || isLive;

                          return (
                            <button
                              type="button"
                              disabled={isNonEditable}
                              onClick={() => !isNonEditable && handleOpenEdit(event)}
                              className={`p-1.5 rounded-lg border transition shadow-2xs ${
                                isNonEditable
                                  ? 'opacity-30 cursor-not-allowed bg-surface text-ink-muted border-line'
                                  : 'bg-surface hover:bg-surface-subtle text-ink hover:text-primary border-line cursor-pointer'
                              }`}
                              title={
                                isCancelled
                                  ? 'Cancelled event cannot be edited'
                                  : isCompleted
                                  ? 'Completed event cannot be edited'
                                  : isLive
                                  ? 'Live event cannot be edited while in session'
                                  : 'Edit Event'
                              }
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                          );
                        })()}
                        {canScan && (
                          <a
                            href={`/events/scanner?eventId=${event._id}`}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1.5 rounded-lg bg-surface text-ink hover:text-primary border border-line transition shadow-2xs"
                            title="Open Gate Scanner for this event"
                          >
                            <Scan className="w-4 h-4" />
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </Card>
            );
          })}
        </div>
      )}

      {/* Modal: Create / Edit Event */}
      <Modal
        isOpen={createModalOpen}
        onClose={() => {
          setCreateModalOpen(false);
          setEditingEvent(null);
        }}
        title={editingEvent ? `Edit Event: ${editingEvent.title}` : 'Create New Event'}
        size="lg"
      >
        <form onSubmit={handleSubmitEvent} className="space-y-4">
          <DraftRestoredBanner
            hasDraft={hasDraft && !editingEvent}
            draftRestoredTime={draftRestoredTime}
            onDiscard={handleDiscardDraft}
          />

          <div className="p-3 rounded-xl bg-primary/5 border border-primary/20 text-xs text-ink-muted">
            <p className="font-bold text-primary mb-0.5">
              {editingEvent ? 'Live Synchronization Enabled' : 'Automated Institutional Broadcasting'}
            </p>
            {editingEvent
              ? 'Saving updates will instantly synchronize the institutional announcement notice and seat counts across student and faculty dashboards.'
              : 'Publishing this event will instantly dispatch an automated broadcast notification alert & circular notice across student, teacher, and administrative portals with live remaining seats.'}
          </div>

          {/* Section 1: Event Identity */}
          <div className="space-y-3 p-3.5 rounded-xl bg-surface-subtle/50 border border-line">
            <p className="text-xs font-bold text-ink uppercase tracking-wider">1. Event Identity</p>
            <Input
              label="Event Name / Title (Internal Identifier)"
              required
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              placeholder="e.g., Annual National AI Symposium 2026"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Main Headline / Notice Heading"
                value={formData.heading}
                onChange={(e) => setFormData({ ...formData, heading: e.target.value })}
                placeholder="e.g., NextGen AI & Robotics Hackathon"
                helper="Primary title shown in banners & notices"
              />
              <Input
                label="Sub-Heading / Short Pitch"
                value={formData.subHeading}
                onChange={(e) => setFormData({ ...formData, subHeading: e.target.value })}
                placeholder="e.g., 48-Hour National Innovation Challenge"
                helper="Subtitle punchline below heading"
              />
            </div>
          </div>

          {/* Section 2: Venue & Category */}
          <div className="space-y-3 p-3.5 rounded-xl bg-surface-subtle/50 border border-line">
            <p className="text-xs font-bold text-ink uppercase tracking-wider">2. Venue & Category</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-ink mb-1">Category</label>
                <select
                  value={formData.category}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                  className="w-full h-9 px-3 text-xs rounded-xl border border-line bg-surface text-ink outline-none focus:border-primary"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <Input
                label="Venue / Hall"
                required
                value={formData.venue}
                onChange={(e) => setFormData({ ...formData, venue: e.target.value })}
                placeholder="e.g., Main Auditorium (Hall B)"
              />
            </div>
          </div>

          {/* Section 3: Event Timings & Registration Deadline */}
          <div className="space-y-3 p-3.5 rounded-xl bg-surface-subtle/50 border border-line">
            <p className="text-xs font-bold text-ink uppercase tracking-wider">3. Event Timings & Application Deadline</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Event Start Date & Time"
                type="datetime-local"
                required
                min={!editingEvent ? toDateTimeLocal(new Date()) : undefined}
                value={formData.startDate}
                onChange={(e) => handleStartDateChange(e.target.value)}
              />
              <Input
                label="Event End Date & Time"
                type="datetime-local"
                required
                min={formData.startDate || toDateTimeLocal(new Date())}
                value={formData.endDate}
                onChange={(e) => handleEndDateChange(e.target.value)}
              />
            </div>
            <Input
              label="Last Date to Apply (Registration Deadline & Timings)"
              type="datetime-local"
              min={!editingEvent ? toDateTimeLocal(new Date()) : undefined}
              max={formData.startDate || undefined}
              value={formData.registrationDeadline}
              onChange={(e) => handleDeadlineChange(e.target.value)}
              helper="Registrations will automatically close at this exact date & time (must precede event start)"
            />
          </div>

          {/* Section 4: Capacity & Attendance Rules */}
          <div className="space-y-3 p-3.5 rounded-xl bg-surface-subtle/50 border border-line">
            <p className="text-xs font-bold text-ink uppercase tracking-wider">4. Capacity & Check-In Rules</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input
                label="Max Participant Capacity"
                type="number"
                min="0"
                value={formData.capacity}
                onChange={(e) => setFormData({ ...formData, capacity: e.target.value })}
                placeholder="Unlimited"
                helper="Leave empty for unlimited seats"
              />
              <Input
                label="Min Stay Duration (Mins)"
                type="number"
                min="0"
                value={formData.minStayMinutes}
                onChange={(e) => setFormData({ ...formData, minStayMinutes: e.target.value })}
                helper="Required for 'Present' mark"
              />
              <Input
                label="Late Entry Cutoff (Mins)"
                type="number"
                min="0"
                value={formData.lateEntryCutoffMinutes}
                onChange={(e) => setFormData({ ...formData, lateEntryCutoffMinutes: e.target.value })}
                helper="Mins after start to lock entry"
              />
            </div>
          </div>

          {/* Section 5: Detailed Description & Agenda */}
          <div className="space-y-3 p-3.5 rounded-xl bg-surface-subtle/50 border border-line">
            <p className="text-xs font-bold text-ink uppercase tracking-wider">5. Agenda & Description</p>
            <Textarea
              label="Event Description / Agenda / Guidelines"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              rows={3}
              placeholder="Detailed schedule, keynote speakers, competition rules, or dress code..."
            />
          </div>

          {/* Section 6: Participation Certificates */}
          <div className="p-4 rounded-xl bg-surface-subtle/70 border border-line flex items-start gap-3">
            <input
              type="checkbox"
              id="certificatesEnabled"
              checked={formData.certificatesEnabled}
              onChange={(e) => setFormData({ ...formData, certificatesEnabled: e.target.checked })}
              className="mt-1 w-4 h-4 accent-primary rounded cursor-pointer"
            />
            <div>
              <label htmlFor="certificatesEnabled" className="text-xs font-bold text-ink cursor-pointer flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5 text-amber-500" />
                <span>Enable Participation Certificates (Strict Opt-in)</span>
              </label>
              <p className="text-[11px] text-ink-muted mt-0.5">
                When enabled, students satisfying the minimum duration can download verified certificates with QR seals.
                Permanent attendance logs and On-Duty (OD) proofs are always preserved regardless of this setting.
              </p>
            </div>
          </div>

          {/* Section 6: Lifecycle Status (Edit mode only) */}
          {editingEvent && (
            <div className="p-3.5 rounded-xl bg-surface-subtle/50 border border-line space-y-1.5">
              <label className="block text-xs font-bold text-ink">Event Lifecycle Status</label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                className="w-full h-9 px-3 text-xs rounded-xl border border-line bg-surface text-ink outline-none focus:border-primary"
              >
                <option value="Draft">Draft</option>
                <option value="Published">Published (Active & Visible)</option>
                <option value="Ongoing">Ongoing (Live Session)</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-line">
            <Button
              variant="secondary"
              onClick={() => {
                setCreateModalOpen(false);
                setEditingEvent(null);
              }}
            >
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={submitting}>
              {submitting
                ? (editingEvent ? 'Saving Changes...' : 'Publishing & Broadcasting...')
                : (editingEvent ? 'Save Changes' : 'Publish Event')}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Dynamic Role Delegation (Non-Hardcoded Roles) */}
      <Modal isOpen={rolesModalOpen} onClose={() => setRolesModalOpen(false)} title={`Dynamic Roles: ${selectedEvent?.title}`} size="lg">
        <div className="space-y-5">
          <div className="p-3.5 rounded-xl bg-primary/5 border border-primary/20 text-xs text-ink-muted">
            <p className="font-bold text-primary mb-1">Zero Hardcoded Roles</p>
            Define custom role titles (e.g. "Gate 1 Usher", "Tech Scanner", "Attendance Head") and delegate granular permissions.
          </div>

          {/* New Role Form */}
          <form onSubmit={handleAssignRole} className="p-4 rounded-xl bg-surface-subtle/50 border border-line space-y-3">
            <p className="text-xs font-bold text-ink">Delegate New Sub-Role</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
              <div>
                <label className="block text-xs font-bold text-ink mb-1">Select User</label>
                {selectedUserForRole ? (
                  <div className="flex items-center justify-between p-2 rounded-xl border border-primary/30 bg-primary/5">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-7 h-7 rounded-full bg-primary/20 text-primary font-bold flex items-center justify-center text-xs shrink-0">
                        {selectedUserForRole.name?.charAt(0)?.toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-ink truncate leading-tight">{selectedUserForRole.name}</p>
                        <p className="text-[10px] text-ink-muted truncate font-mono">
                          {selectedUserForRole.role?.toUpperCase()} {selectedUserForRole.rollNo ? `• ${selectedUserForRole.rollNo}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={handleOpenUserPicker}
                        className="px-2 py-0.5 text-[11px] font-semibold text-primary hover:underline"
                      >
                        Change
                      </button>
                      <button
                        type="button"
                        onClick={handleClearSelectedUser}
                        className="p-1 rounded text-ink-muted hover:text-rose-600"
                        title="Clear user"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <Button
                    variant="outline"
                    type="button"
                    onClick={handleOpenUserPicker}
                    className="w-full justify-center text-xs border-dashed border border-line hover:border-primary py-2"
                    leftIcon={UserPlus}
                  >
                    Choose User from Roster
                  </Button>
                )}
              </div>
              <Input
                label="Custom Role Title"
                required
                value={newRoleForm.roleName}
                onChange={(e) => setNewRoleForm({ ...newRoleForm, roleName: e.target.value })}
                placeholder="e.g. Auditorium Scanner, Stage Manager"
              />
            </div>

            <div>
              <p className="text-xs font-bold text-ink mb-1.5">Assigned Permissions</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {AVAILABLE_PERMISSIONS.map((perm) => (
                  <label key={perm.key} className="flex items-center gap-1.5 text-xs text-ink cursor-pointer p-1.5 rounded-lg hover:bg-surface border border-line/50">
                    <input
                      type="checkbox"
                      checked={newRoleForm.permissions.includes(perm.key)}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setNewRoleForm((prev) => ({
                          ...prev,
                          permissions: checked ? [...prev.permissions, perm.key] : prev.permissions.filter((p) => p !== perm.key),
                        }));
                      }}
                      className="accent-primary"
                    />
                    <span className="truncate">{perm.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <Button variant="primary" type="submit" size="sm" disabled={!newRoleForm.userId || !newRoleForm.roleName}>
                Assign Sub-Role
              </Button>
            </div>
          </form>

          {/* Assigned Roles Table */}
          <div>
            <p className="text-xs font-bold text-ink mb-2">Current Active Roles ({eventRoles.length})</p>
            {rolesLoading ? (
              <UniversalSpinner text="Loading roles..." />
            ) : eventRoles.length === 0 ? (
              <p className="text-xs text-ink-muted italic">No custom sub-roles assigned yet.</p>
            ) : (
              <div className="divide-y divide-line border border-line rounded-xl overflow-hidden text-xs">
                {eventRoles.map((role) => (
                  <div key={role._id} className="p-3 flex items-center justify-between gap-3 bg-surface hover:bg-surface-subtle/50 transition">
                    <div>
                      <p className="font-bold text-ink">{role.userId?.name || 'User'} <span className="text-ink-muted font-normal">({role.userId?.role})</span></p>
                      <p className="text-primary font-semibold mt-0.5">{role.roleName}</p>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {role.permissions?.map((p) => (
                          <span key={p} className="px-1.5 py-0.2 rounded bg-surface-subtle border border-line text-[10px] font-mono text-ink-muted">
                            {p.replace('events:', '')}
                          </span>
                        ))}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveRole(role.userId?._id)}
                      className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg transition"
                      title="Revoke role"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </Modal>

      {/* Modal: Attendee Roster & Proofs */}
      <Modal isOpen={rosterModalOpen} onClose={() => setRosterModalOpen(false)} title={`Attendance Roster: ${selectedEvent?.title}`} size="xl">
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>Total Registered: <strong className="text-ink">{eventRoster.length}</strong></span>
            <div className="flex items-center gap-3">
              <span>Present: <strong className="text-emerald-600">{eventRoster.filter((r) => r.status === 'Present').length}</strong></span>
              <span>Checked-In: <strong className="text-amber-600">{eventRoster.filter((r) => r.status === 'Checked-In').length}</strong></span>
              <span>Early Exit: <strong className="text-rose-600">{eventRoster.filter((r) => r.status === 'Early-Exit').length}</strong></span>
            </div>
          </div>

          {rosterLoading ? (
            <UniversalSpinner text="Loading roster..." />
          ) : eventRoster.length === 0 ? (
            <p className="text-xs text-ink-muted italic text-center py-6">No attendees registered yet.</p>
          ) : (
            <div className="border border-line rounded-xl overflow-hidden max-h-96 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-subtle border-b border-line text-ink-muted font-bold">
                  <tr>
                    <th className="p-3">Student</th>
                    <th className="p-3">Check-In</th>
                    <th className="p-3">Check-Out</th>
                    <th className="p-3">Duration</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line text-ink">
                  {eventRoster.map((r) => (
                    <tr key={r._id} className="hover:bg-surface-subtle/40 transition">
                      <td className="p-3 font-semibold">
                        <div>{r.studentId?.name || 'Student'}</div>
                        <div className="text-ink-muted font-mono text-[10px]">{r.studentId?.rollNo} • {r.studentId?.section}</div>
                      </td>
                      <td className="p-3 font-mono">
                        {r.checkIn ? new Date(r.checkIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
                      </td>
                      <td className="p-3 font-mono">
                        {r.checkOut ? new Date(r.checkOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
                      </td>
                      <td className="p-3 font-mono">{r.durationMinutes || 0}m</td>
                      <td className="p-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            r.status === 'Present'
                              ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20'
                              : r.status === 'Checked-In'
                              ? 'bg-amber-500/10 text-amber-600 border border-amber-500/20'
                              : r.status === 'Early-Exit'
                              ? 'bg-rose-500/10 text-rose-600 border border-rose-500/20'
                              : 'bg-surface-subtle text-ink-muted border border-line'
                          }`}
                        >
                          {r.status}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        {r.status !== 'Present' && (
                          <button
                            type="button"
                            onClick={() => handleWaiveStay(r.studentId?._id, !r.checkIn)}
                            className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                          >
                            {!r.checkIn ? 'Authorize Late Check-In' : 'Waive Stay'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Modal>

      {/* Modal: Paginated Institution User Picker */}
      <Modal
        isOpen={userPickerOpen}
        onClose={() => setUserPickerOpen(false)}
        title="Select Institution Member for Dynamic Role"
        size="lg"
      >
        <div className="space-y-4">
          <p className="text-xs text-ink-muted">
            Search students, faculty members, and administrative staff across your institution to delegate event permissions.
          </p>

          {/* Search & Filter Bar */}
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-ink-muted absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search by name, email, or roll no..."
                value={userPickerSearch}
                onChange={(e) => {
                  const val = e.target.value;
                  setUserPickerSearch(val);
                  fetchPickerUsers(1, userPickerRole, val);
                }}
                className="w-full pl-9 pr-3 h-9 text-xs rounded-xl border border-line bg-surface text-ink outline-none focus:border-primary"
              />
            </div>
            <div className="flex items-center gap-1 rounded-xl p-1 bg-surface-subtle border border-line shrink-0 overflow-x-auto">
              {[
                { key: 'all', label: 'All Members' },
                { key: 'teacher', label: 'Teachers' },
                { key: 'student', label: 'Students' },
                { key: 'admin', label: 'Staff/Admin' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setUserPickerRole(tab.key);
                    fetchPickerUsers(1, tab.key, userPickerSearch);
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer shrink-0 ${
                    userPickerRole === tab.key ? 'bg-primary text-white shadow-2xs' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* User List Table */}
          {userPickerLoading ? (
            <UniversalSpinner text="Loading roster members..." />
          ) : userPickerList.length === 0 ? (
            <div className="p-8 text-center text-xs text-ink-muted border border-line/60 rounded-xl">
              No institution members found matching your search.
            </div>
          ) : (
            <div className="divide-y divide-line border border-line rounded-xl overflow-hidden max-h-80 overflow-y-auto">
              {userPickerList.map((u) => {
                const isSelected = selectedUserForRole?._id === u._id;
                return (
                  <div
                    key={u._id}
                    className={`p-3 flex items-center justify-between gap-3 hover:bg-surface-subtle transition ${
                      isSelected ? 'bg-primary/5' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center text-xs shrink-0">
                        {u.name?.charAt(0)?.toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-ink truncate">{u.name}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                              u.role === 'teacher'
                                ? 'bg-blue-500/10 text-blue-600 border border-blue-500/20'
                                : u.role === 'student'
                                ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20'
                                : 'bg-purple-500/10 text-purple-600 border border-purple-500/20'
                            }`}
                          >
                            {u.role}
                          </span>
                        </div>
                        <div className="text-[11px] text-ink-muted font-mono flex items-center gap-2 mt-0.5 flex-wrap">
                          {u.rollNo && <span>{u.rollNo}</span>}
                          {u.department && <span>• {u.department}</span>}
                          {u.section && <span>• Sec {u.section}</span>}
                          <span className="text-ink-faint">• {u.email}</span>
                        </div>
                      </div>
                    </div>

                    <Button
                      size="sm"
                      variant={isSelected ? 'primary' : 'outline'}
                      type="button"
                      onClick={() => handleSelectUser(u)}
                      className="shrink-0 text-xs"
                    >
                      {isSelected ? 'Selected' : 'Select'}
                    </Button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Pagination */}
          <Pagination
            pagination={userPickerPagination}
            onPageChange={(page) => fetchPickerUsers(page, userPickerRole, userPickerSearch)}
          />
        </div>
      </Modal>
    </div>
  );
}

