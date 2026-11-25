import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Calendar,
  Clock,
  MapPin,
  QrCode,
  Award,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  Users,
  Sparkles,
  ExternalLink,
  Scan,
  UserCheck,
  Lock,
  ArrowRight,
  Share2,
  Copy,
  Printer,
  Download,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import api from '../../utils/api';
import Card from '../common/ui/Card';
import Button from '../common/ui/Button';
import Badge from '../common/ui/Badge';
import Modal from '../common/ui/Modal';
import UniversalSpinner from '../common/ui/UniversalSpinner';
import EmptyState from '../common/ui/EmptyState';
import { useToast } from '../../contexts/ToastContext';

export default function EventDetailView() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { success: toastSuccess, error: toastError, info: toastInfo } = useToast();

  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [registering, setRegistering] = useState(false);
  const [passModalOpen, setPassModalOpen] = useState(false);
  const [dynamicQrToken, setDynamicQrToken] = useState('');
  const [countdown, setCountdown] = useState(15);
  const [certModalOpen, setCertModalOpen] = useState(false);
  const [selectedCertificate, setSelectedCertificate] = useState(null);
  const [certLoading, setCertLoading] = useState(false);

  const fetchEventDetails = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get(`/events/${id}`);
      if (res.data?.success) {
        setEvent(res.data.data);
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to load event details');
    } finally {
      setLoading(false);
    }
  }, [id, toastError]);

  useEffect(() => {
    fetchEventDetails();
  }, [fetchEventDetails]);

  // Rolling dynamic QR token for entry pass
  useEffect(() => {
    if (!passModalOpen || !event) return;

    const generateToken = () => {
      const now = Date.now();
      const payload = JSON.stringify({
        studentId: 'me',
        eventId: event._id,
        timestamp: now,
        nonce: Math.random().toString(36).substring(2, 8),
      });
      setDynamicQrToken(payload);
      setCountdown(15);
    };

    generateToken();
    const interval = setInterval(generateToken, 15000);
    const ticker = setInterval(() => {
      setCountdown((prev) => (prev > 1 ? prev - 1 : 15));
    }, 1000);

    return () => {
      clearInterval(interval);
      clearInterval(ticker);
    };
  }, [passModalOpen, event]);

  const handleRegister = async () => {
    try {
      setRegistering(true);
      const res = await api.post(`/events/${id}/register`);
      if (res.data?.success) {
        toastSuccess(`Successfully registered for "${event.heading || event.title}"! Entry pass is now ready.`);
        fetchEventDetails();
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Registration failed');
    } finally {
      setRegistering(false);
    }
  };

  const handleDownloadCertificate = async () => {
    try {
      setCertLoading(true);
      const res = await api.get(`/events/${id}/certificate`);
      if (res.data?.success) {
        setSelectedCertificate(res.data.data);
        setCertModalOpen(true);
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Certificate unavailable.');
    } finally {
      setCertLoading(false);
    }
  };

  const handleShare = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      toastInfo('Event link copied to clipboard!');
    }
  };

  if (loading) {
    return (
      <div className="py-24">
        <UniversalSpinner text="Loading event details and real-time pass status..." />
      </div>
    );
  }

  if (!event) {
    return (
      <div className="max-w-4xl mx-auto py-12">
        <EmptyState
          icon={Calendar}
          title="Event not found"
          description="The event you are looking for may have been removed or does not exist."
          actionLabel="Back to Events"
          onAction={() => navigate('/events')}
        />
      </div>
    );
  }

  const isCancelled = event.status === 'Cancelled';
  const isCompleted = event.status === 'Completed' || (!isCancelled && new Date() > new Date(event.endDate));
  const isLive = !isCancelled && !isCompleted && new Date() >= new Date(event.startDate) && new Date() <= new Date(event.endDate);
  const isRegistered = Boolean(event.myAttendance);
  const isDeadlinePassed = event.registrationDeadline && new Date() > new Date(event.registrationDeadline);
  const isFull = event.capacity && (event.registeredCount || 0) >= event.capacity;
  const seatsLeft = event.capacity ? Math.max(0, event.capacity - (event.registeredCount || 0)) : null;
  const userRole = localStorage.getItem('role');
  const isAdmin = userRole === 'admin' || userRole === 'super_admin';
  const perms = event.myRole?.permissions || [];
  const canScan = isAdmin || perms.includes('events:scan_entry') || perms.includes('events:scan_exit');
  const canManage = isAdmin || perms.includes('events:manage');
  const isLeadOrAdmin = Boolean(event.myRole?.permissions?.length);

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-16">
      {/* Back Button & Top Navigation */}
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-ink-muted hover:text-ink transition cursor-pointer px-3 py-1.5 rounded-xl bg-surface border border-line"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back</span>
        </button>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleShare}
            className="text-xs flex items-center gap-1.5"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>Share</span>
          </Button>

          {canScan && (
            <a
              href={`/events/scanner?eventId=${event._id}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-primary text-white hover:bg-primary-dark transition shadow-xs"
            >
              <Scan className="w-3.5 h-3.5" />
              <span>Open Scanner Station</span>
            </a>
          )}
        </div>
      </div>

      {/* Cancellation Notice Banner */}
      {isCancelled && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <h4 className="text-sm font-bold text-rose-700">Official Notice: Event Cancelled by Administration</h4>
            <p className="text-xs text-rose-600/90 leading-relaxed">
              This event has been officially cancelled. All registrations, automated check-ins, and On-Duty attendance records for this session have been suspended.
            </p>
          </div>
        </div>
      )}

      {/* Hero Header Card */}
      <Card className={`p-6 sm:p-8 space-y-5 ${isCancelled ? 'border-rose-300/60 bg-rose-500/[0.02]' : ''}`}>
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-primary/10 text-primary border border-primary/20">
              {event.category}
            </span>
            <span
              className={`px-3 py-1 rounded-full text-xs font-bold ${
                isCancelled
                  ? 'bg-rose-500/15 text-rose-600 border border-rose-500/30'
                  : isLive
                  ? 'bg-emerald-500/15 text-emerald-600 border border-emerald-500/30 animate-pulse'
                  : isCompleted
                  ? 'bg-surface-subtle text-ink-muted border border-line'
                  : 'bg-blue-500/15 text-blue-600 border border-blue-500/30'
              }`}
            >
              {isCancelled
                ? '🚫 Cancelled'
                : isLive
                ? '● Live Session Ongoing'
                : isCompleted
                ? 'Completed'
                : 'Upcoming Event'}
            </span>
            {isRegistered && (
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-600 border border-emerald-500/30 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Registered
              </span>
            )}
          </div>

          {event.createdBy && (
            <span className="text-xs text-ink-faint">
              Organized by <strong className="text-ink">{event.createdBy.name || 'Campus Administrator'}</strong>
            </span>
          )}
        </div>

        <div>
          <h1 className={`text-2xl sm:text-3xl font-black tracking-tight ${isCancelled ? 'text-rose-700 line-through' : 'text-ink'}`}>
            {event.heading || event.title}
          </h1>
          {event.subHeading && (
            <p className="text-base sm:text-lg font-bold text-primary mt-1">
              {event.subHeading}
            </p>
          )}
          {event.heading && event.heading !== event.title && (
            <p className="text-xs text-ink-muted font-mono mt-1">
              Internal Identifier: {event.title}
            </p>
          )}
        </div>

        {/* Primary Action Row */}
        <div className="pt-2 flex flex-wrap items-center gap-3">
          {isCancelled ? (
            <Button variant="outline" className="bg-rose-500/5 text-rose-600 border-rose-300 cursor-not-allowed opacity-80" disabled>
              <span>Event Cancelled</span>
            </Button>
          ) : isCompleted ? (
            <Button variant="outline" className="opacity-60 cursor-not-allowed" disabled>
              <span>Event Concluded</span>
            </Button>
          ) : isRegistered ? (
            <Button variant="primary" className="flex items-center gap-2 shadow-md" onClick={() => setPassModalOpen(true)}>
              <QrCode className="w-4 h-4" />
              <span>Open Dynamic Entry Pass</span>
            </Button>
          ) : isDeadlinePassed ? (
            <Button variant="outline" className="opacity-60 cursor-not-allowed" disabled>
              <span>Registration Closed</span>
            </Button>
          ) : isFull ? (
            <Button variant="outline" className="opacity-60 cursor-not-allowed" disabled>
              <span>Event Full (0 Seats Left)</span>
            </Button>
          ) : (
            <Button
              variant="primary"
              className="flex items-center gap-2 shadow-md px-6 py-2.5 text-sm font-bold"
              onClick={handleRegister}
              disabled={registering}
            >
              <span>{registering ? 'Registering...' : 'Register for this Event'}</span>
              <ArrowRight className="w-4 h-4" />
            </Button>
          )}

          {event.certificatesEnabled && event.myAttendance?.status === 'Present' && (
            <Button variant="secondary" onClick={handleDownloadCertificate} disabled={certLoading} className="flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-500" />
              <span>Download Participation Certificate</span>
            </Button>
          )}
        </div>
      </Card>

      {/* Bento Grid: Logistics & Parameters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Schedule & Timings */}
        <Card className="p-4 space-y-2">
          <div className="flex items-center gap-2 text-ink-muted text-xs font-bold uppercase tracking-wider">
            <Calendar className="w-4 h-4 text-primary" />
            <span>Schedule & Timings</span>
          </div>
          <div className="space-y-1.5 text-xs">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-primary">Starts</span>
              <p className="text-xs font-bold text-ink">
                {new Date(event.startDate).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })} at {new Date(event.startDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </p>
            </div>
            <div className="pt-1 border-t border-line/60">
              <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">Ends</span>
              <p className="text-xs font-bold text-ink">
                {new Date(event.endDate).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })} at {new Date(event.endDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </p>
            </div>
          </div>
        </Card>

        {/* Venue */}
        <Card className="p-4 space-y-2">
          <div className="flex items-center gap-2 text-ink-muted text-xs font-bold uppercase tracking-wider">
            <MapPin className="w-4 h-4 text-primary" />
            <span>Venue</span>
          </div>
          <div>
            <p className="text-sm font-bold text-ink leading-snug">
              {event.venue}
            </p>
            <p className="text-xs text-ink-muted mt-0.5">Institutional Facility</p>
          </div>
        </Card>

        {/* Registration Deadline */}
        <Card className="p-4 space-y-2">
          <div className="flex items-center gap-2 text-ink-muted text-xs font-bold uppercase tracking-wider">
            <Clock className="w-4 h-4 text-amber-500" />
            <span>Registration Deadline</span>
          </div>
          <div>
            {event.registrationDeadline ? (
              <>
                <p className={`text-sm font-bold ${isDeadlinePassed ? 'text-rose-600' : 'text-ink'}`}>
                  {new Date(event.registrationDeadline).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} at{' '}
                  {new Date(event.registrationDeadline).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </p>
                <p className={`text-xs mt-0.5 font-semibold ${isDeadlinePassed ? 'text-rose-600' : 'text-amber-600'}`}>
                  {isDeadlinePassed ? 'Registration closed' : 'Applications open'}
                </p>
              </>
            ) : (
              <>
                <p className="text-sm font-bold text-ink">Open until event start</p>
                <p className="text-xs text-ink-muted mt-0.5">No early cutoff</p>
              </>
            )}
          </div>
        </Card>

        {/* Capacity & Live Availability */}
        <Card className="p-4 space-y-2">
          <div className="flex items-center gap-2 text-ink-muted text-xs font-bold uppercase tracking-wider">
            <Users className="w-4 h-4 text-emerald-500" />
            <span>Capacity & Availability</span>
          </div>
          <div>
            {event.capacity ? (
              <>
                <p className="text-sm font-bold text-ink">
                  {seatsLeft} / {event.capacity} seats left
                </p>
                <div className="w-full bg-surface-subtle h-1.5 rounded-full mt-2 overflow-hidden border border-line">
                  <div
                    className={`h-full rounded-full ${isFull ? 'bg-rose-500' : 'bg-primary'}`}
                    style={{
                      width: `${Math.min(100, Math.round(((event.registeredCount || 0) / event.capacity) * 100))}%`,
                    }}
                  />
                </div>
              </>
            ) : (
              <>
                <p className="text-sm font-bold text-ink">Unlimited Capacity</p>
                <p className="text-xs text-ink-muted mt-0.5">{event.registeredCount || 0} registered participants</p>
              </>
            )}
          </div>
        </Card>
      </div>

      {/* Rules & Check-in Verification Bento */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-600">
            <ShieldCheck className="w-4 h-4" />
            <span>Minimum Stay Duration</span>
          </div>
          <p className="text-lg font-extrabold text-ink font-mono">{event.minStayMinutes} Minutes</p>
          <p className="text-[11px] text-ink-muted leading-tight">
            Participants must remain on site for at least this duration to receive valid attendance credits and certificate clearance.
          </p>
        </Card>

        <Card className="p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-bold text-blue-600">
            <Clock className="w-4 h-4" />
            <span>Late Entry Gate Cutoff</span>
          </div>
          <p className="text-lg font-extrabold text-ink font-mono">{event.lateEntryCutoffMinutes} Minutes</p>
          <p className="text-[11px] text-ink-muted leading-tight">
            Scanner stations will automatically reject check-in attempts past this window from the scheduled start.
          </p>
        </Card>

        <Card className="p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-600">
            <Award className="w-4 h-4" />
            <span>Official Certificates</span>
          </div>
          <p className="text-lg font-extrabold text-ink">
            {event.certificatesEnabled ? 'Issued (Opt-in)' : 'Not Enabled'}
          </p>
          <p className="text-[11px] text-ink-muted leading-tight">
            {event.certificatesEnabled
              ? 'Verifiable PDF credentials with tamper-proof cryptographic QR hashes issued to qualifying attendees.'
              : 'Permanent transcripts and OD proofs recorded without formal certificate issuance.'}
          </p>
        </Card>
      </div>

      {/* Full Description & Detailed Agenda */}
      <Card className="p-6 sm:p-8 space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-line">
          <Sparkles className="w-5 h-5 text-primary" />
          <h2 className="text-lg font-extrabold text-ink tracking-tight">Event Overview, Agenda & Guidelines</h2>
        </div>

        {event.description ? (
          <div className="text-sm text-ink leading-relaxed whitespace-pre-wrap font-normal">
            {event.description}
          </div>
        ) : (
          <p className="text-xs text-ink-muted italic">
            No additional instructions provided for this event. Please refer to standard institutional code of conduct.
          </p>
        )}
      </Card>

      {/* Dynamic Entry Pass Modal */}
      {passModalOpen && (
        <Modal
          isOpen={passModalOpen}
          onClose={() => setPassModalOpen(false)}
          title="Campus Dynamic Entry Pass"
          size="sm"
        >
          <div className="flex flex-col items-center text-center space-y-4 py-2">
            <div className="p-4 bg-white rounded-2xl shadow-inner border border-line">
              <QRCodeSVG
                value={dynamicQrToken || 'token-placeholder'}
                size={220}
                level="H"
                includeMargin={false}
              />
            </div>

            <div className="space-y-1">
              <p className="text-xs font-bold text-ink">
                Hold before scanner station at {event.venue}
              </p>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-mono font-bold">
                <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                <span>Rolling Token Refresh: {countdown}s</span>
              </div>
            </div>

            <p className="text-[11px] text-ink-faint max-w-xs leading-normal">
              Tokens continuously refresh every 15 seconds with cryptographic salt to prevent proxy screenshot sharing.
            </p>
          </div>
        </Modal>
      )}

      {/* Certificate Inspection Modal */}
      {certModalOpen && selectedCertificate && (
        <Modal
          isOpen={certModalOpen}
          onClose={() => setCertModalOpen(false)}
          title="Verifiable Certificate of Participation"
          size="md"
        >
          <div className="space-y-4 text-center py-4">
            <div className="p-6 bg-gradient-to-b from-amber-500/5 to-primary/5 rounded-2xl border border-amber-500/20 space-y-3">
              <Award className="w-12 h-12 text-amber-500 mx-auto" />
              <h3 className="text-base font-extrabold text-ink">
                Certificate of Academic & Technical Participation
              </h3>
              <p className="text-xs text-ink-muted leading-relaxed">
                Presented to <strong>{selectedCertificate.student?.name}</strong> for completing{' '}
                <strong>{selectedCertificate.durationMinutes} minutes</strong> of active attendance at{' '}
                <strong>{selectedCertificate.event?.title}</strong>.
              </p>
              <div className="p-2.5 bg-background rounded-xl border border-line text-[11px] font-mono text-ink-faint truncate">
                Hash: {selectedCertificate.proofHash}
              </div>
            </div>

            <div className="flex items-center justify-center gap-3">
              <Button
                variant="primary"
                onClick={() => window.print()}
                className="flex items-center gap-2 text-xs"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print / Save PDF</span>
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  navigator.clipboard.writeText(selectedCertificate.verificationUrl || window.location.href);
                  toastInfo('Verification link copied');
                }}
                className="flex items-center gap-2 text-xs"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Verification URL</span>
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

