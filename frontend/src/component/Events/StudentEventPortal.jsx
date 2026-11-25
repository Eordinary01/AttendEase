import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Calendar,
  Clock,
  MapPin,
  QrCode,
  Award,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  ExternalLink,
  Download,
  Printer,
  Sparkles,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import api from '../../utils/api';
import Card from '../common/ui/Card';
import Button from '../common/ui/Button';
import Modal from '../common/ui/Modal';
import UniversalSpinner from '../common/ui/UniversalSpinner';
import EmptyState from '../common/ui/EmptyState';
import { useToast } from '../../contexts/ToastContext';

export default function StudentEventPortal() {
  const navigate = useNavigate();
  const { success: toastSuccess, error: toastError } = useToast();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('browse'); // 'browse' | 'my-events'
  const [selectedPassEvent, setSelectedPassEvent] = useState(null);
  const [dynamicQrToken, setDynamicQrToken] = useState('');
  const [countdown, setCountdown] = useState(15);
  const [selectedCertificate, setSelectedCertificate] = useState(null);
  const [certLoading, setCertLoading] = useState(false);
  const [actionMsg, setActionMsg] = useState(null);

  const fetchEvents = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get('/events');
      if (res.data?.success) {
        setEvents(res.data.data || []);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  // Rolling dynamic QR code generator (refreshes every 15s to block screenshot proxies)
  useEffect(() => {
    if (!selectedPassEvent) return;

    const generateToken = () => {
      const now = Date.now();
      const payload = JSON.stringify({
        studentId: 'me',
        eventId: selectedPassEvent._id,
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
  }, [selectedPassEvent]);

  // Handle Event Registration
  const handleRegister = async (eventId, eventTitle = 'event') => {
    try {
      const res = await api.post(`/events/${eventId}/register`);
      if (res.data?.success) {
        toastSuccess(`Successfully registered for "${eventTitle}"! Entry pass generated.`);
        setActionMsg({ type: 'success', text: 'Successfully registered for event!' });
        fetchEvents();
        setTimeout(() => setActionMsg(null), 3500);
      }
    } catch (err) {
      const errMsg = err.response?.data?.message || 'Registration failed';
      toastError(errMsg);
      setActionMsg({ type: 'error', text: errMsg });
      setTimeout(() => setActionMsg(null), 3500);
    }
  };

  // Handle Certificate Fetch (Conditional per User Decision #3)
  const handleDownloadCertificate = async (eventId) => {
    setCertLoading(true);
    try {
      const res = await api.get(`/events/${eventId}/certificate`);
      if (res.data?.success) {
        setSelectedCertificate(res.data.data);
      }
    } catch (err) {
      window.notifyToast?.(err.response?.data?.message || 'Certificate unavailable.', "error");
    } finally {
      setCertLoading(false);
    }
  };

  const myRegisteredEvents = events.filter((e) => Boolean(e.myAttendance));

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-2xl bg-surface border border-line/70 shadow-card">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-primary" />
            <h1 className="text-2xl font-extrabold text-ink tracking-tight">Campus Events & Symposiums</h1>
          </div>
          <p className="text-xs text-ink-muted mt-1">
            Explore academic hackathons, technical conferences, and generate tamper-resistant dynamic entry passes.
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="flex items-center rounded-xl p-1 bg-surface-subtle border border-line">
          <button
            type="button"
            onClick={() => setActiveTab('browse')}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              activeTab === 'browse' ? 'bg-primary text-white shadow-xs' : 'text-ink-muted hover:text-ink'
            }`}
          >
            Explore Events ({events.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('my-events')}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              activeTab === 'my-events' ? 'bg-primary text-white shadow-xs' : 'text-ink-muted hover:text-ink'
            }`}
          >
            My Registrations ({myRegisteredEvents.length})
          </button>
        </div>
      </div>

      {actionMsg && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-medium flex items-center gap-2 ${
            actionMsg.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700'
              : 'bg-rose-500/10 border-rose-500/25 text-rose-700'
          }`}
        >
          {actionMsg.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          <span>{actionMsg.text}</span>
        </div>
      )}

      {/* Content */}
      {loading ? (
        <UniversalSpinner text="Loading events..." />
      ) : activeTab === 'browse' ? (
        events.length === 0 ? (
          <EmptyState icon={Calendar} title="No campus events scheduled" description="Check back soon for upcoming symposiums and workshops." />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {events.map((event) => {
              const isCancelled = event.status === 'Cancelled';
              const isCompleted = event.status === 'Completed';
              const isRegistered = Boolean(event.myAttendance);
              const isDeadlinePassed = event.registrationDeadline && new Date() > new Date(event.registrationDeadline);
              const isFull = event.capacity && (event.registeredCount || 0) >= event.capacity;
              const seatsLeft = event.capacity ? Math.max(0, event.capacity - (event.registeredCount || 0)) : null;

              return (
                <Card
                  key={event._id}
                  onClick={() => navigate(`/events/${event._id}`)}
                  className={`p-5 flex flex-col justify-between hover:border-primary/60 hover:shadow-md transition shadow-xs group cursor-pointer ${isCancelled ? 'border-rose-300/60 bg-rose-500/[0.02]' : ''}`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-primary/10 text-primary border border-primary/20">
                        {event.category}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {isCancelled && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-600 border border-rose-500/30">
                            Cancelled
                          </span>
                        )}
                        {isCompleted && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-surface-subtle text-ink-muted border border-line">
                            Completed
                          </span>
                        )}
                        {isRegistered && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                            Registered
                          </span>
                        )}
                      </div>
                    </div>

                    <div>
                      <h3 className={`font-bold text-base transition line-clamp-1 ${isCancelled ? 'text-rose-700 line-through' : 'text-ink group-hover:text-primary'}`}>
                        {event.heading || event.title}
                      </h3>
                      {event.subHeading && (
                        <p className="text-xs font-semibold text-primary line-clamp-1 mt-0.5">
                          {event.subHeading}
                        </p>
                      )}
                      <p className="text-xs text-ink-muted line-clamp-2 mt-1">
                        {event.description || 'Verified campus attendance program.'}
                      </p>
                    </div>

                    {/* Live Seats Remaining & Registration Deadline Badges */}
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
                                ? isFull
                                  ? 'bg-rose-500/10 text-rose-600 border border-rose-500/20'
                                  : 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20'
                                : 'bg-primary/10 text-primary border border-primary/20'
                            }`}
                          >
                            {event.capacity
                              ? isFull
                                ? '🚫 Event Full (0 seats left)'
                                : `🔥 ${seatsLeft} seats left (${event.registeredCount || 0}/${event.capacity})`
                              : `👥 Unlimited Seats (${event.registeredCount || 0} registered)`}
                          </span>

                          {event.registrationDeadline && (
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                isDeadlinePassed
                                  ? 'bg-rose-500/10 text-rose-600 border border-rose-500/20'
                                  : 'bg-amber-500/10 text-amber-600 border border-amber-500/20'
                              }`}
                            >
                              {isDeadlinePassed
                                ? '⏰ Registration Closed'
                                : `⏳ Apply by ${new Date(event.registrationDeadline).toLocaleDateString([], { month: 'short', day: 'numeric' })} at ${new Date(event.registrationDeadline).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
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
                        <ShieldCheck className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <span>Min Stay: {event.minStayMinutes}m</span>
                        {event.certificatesEnabled && (
                          <span className="ml-auto inline-flex items-center gap-1 text-emerald-600 font-bold">
                            <Award className="w-3 h-3" /> Certificate
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="pt-4 mt-3 border-t border-line space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      {isCancelled ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="w-full bg-rose-500/5 text-rose-600 border-rose-200 cursor-not-allowed opacity-80"
                          disabled
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span>Event Cancelled</span>
                        </Button>
                      ) : isCompleted ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="w-full opacity-60 cursor-not-allowed"
                          disabled
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span>Event Completed</span>
                        </Button>
                      ) : isRegistered ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          className="w-full"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedPassEvent(event);
                          }}
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          <span>Open Dynamic Pass</span>
                        </Button>
                      ) : isDeadlinePassed ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="w-full opacity-60 cursor-not-allowed"
                          disabled
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span>Registration Closed</span>
                        </Button>
                      ) : isFull ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="w-full opacity-60 cursor-not-allowed"
                          disabled
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span>Event Full</span>
                        </Button>
                      ) : (
                        <Button
                          variant="primary"
                          size="sm"
                          className="w-full"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRegister(event._id, event.heading || event.title);
                          }}
                        >
                          <span>Register Now</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </div>
                    <div className="flex items-center justify-center text-[11px] font-semibold text-primary/80 group-hover:text-primary transition pt-0.5">
                      <span>Click to view detailed agenda & guidelines →</span>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )
      ) : (
        /* My Registrations & History */
        myRegisteredEvents.length === 0 ? (
          <EmptyState icon={Calendar} title="No event registrations yet" description="Explore upcoming events and register to participate." />
        ) : (
          <div className="space-y-4">
            {myRegisteredEvents.map((event) => {
              const att = event.myAttendance;
              const isPresent = att.status === 'Present';

              return (
                <Card
                  key={event._id}
                  onClick={() => navigate(`/events/${event._id}`)}
                  className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:border-primary/60 hover:shadow-md transition cursor-pointer"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-primary/10 text-primary border border-primary/20">
                        {event.category}
                      </span>
                      <h3 className="font-bold text-ink text-base truncate">{event.title}</h3>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          att.status === 'Present'
                            ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20'
                            : att.status === 'Checked-In'
                            ? 'bg-amber-500/10 text-amber-600 border border-amber-500/20'
                            : att.status === 'Early-Exit'
                            ? 'bg-rose-500/10 text-rose-600 border border-rose-500/20'
                            : 'bg-surface-subtle text-ink-muted border border-line'
                        }`}
                      >
                        {att.status}
                      </span>
                    </div>

                    <div className="flex items-center gap-4 text-xs font-mono text-ink-muted flex-wrap">
                      <span>Venue: {event.venue}</span>
                      <span>•</span>
                      <span>Check-In: {att.checkIn ? new Date(att.checkIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</span>
                      <span>•</span>
                      <span>Check-Out: {att.checkOut ? new Date(att.checkOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</span>
                      <span>•</span>
                      <span>Duration: {att.durationMinutes || 0}m</span>
                    </div>

                    {att.proofHash && (
                      <p className="font-mono text-[10px] text-ink-faint truncate max-w-lg">
                        Seal: {att.proofHash}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <Button variant="secondary" size="sm" onClick={() => setSelectedPassEvent(event)}>
                      <QrCode className="w-3.5 h-3.5" />
                      <span>Gate Pass</span>
                    </Button>

                    {/* Conditional Certificate Download Button (User Decision #3) */}
                    {event.certificatesEnabled ? (
                      isPresent ? (
                        <Button variant="primary" size="sm" onClick={() => handleDownloadCertificate(event._id)} disabled={certLoading}>
                          <Award className="w-3.5 h-3.5" />
                          <span>Get Certificate</span>
                        </Button>
                      ) : (
                        <span className="text-[11px] font-medium text-ink-muted italic">
                          Needs {event.minStayMinutes}m stay for certificate
                        </span>
                      )
                    ) : (
                      <span className="text-[10px] text-ink-faint italic max-w-[140px] text-right">
                        Transcript verified. Certificates not issued for this event.
                      </span>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )
      )}

      {/* Dynamic Rotating QR Gate Pass Modal */}
      <Modal isOpen={Boolean(selectedPassEvent)} onClose={() => setSelectedPassEvent(null)} title="Live Dynamic Gate Pass" size="sm">
        {selectedPassEvent && (
          <div className="text-center space-y-4 py-2">
            <div>
              <p className="font-bold text-ink text-sm">{selectedPassEvent.title}</p>
              <p className="text-xs text-ink-muted">{selectedPassEvent.venue}</p>
            </div>

            <div className="relative mx-auto w-52 h-52 bg-white p-4 rounded-2xl border border-line shadow-pop flex items-center justify-center">
              {dynamicQrToken ? (
                <QRCodeSVG value={dynamicQrToken} size={176} level="H" includeMargin={false} />
              ) : (
                <UniversalSpinner />
              )}
            </div>

            {/* Anti-Screenshot Rotation Timer */}
            <div className="flex items-center justify-center gap-1.5 text-xs text-ink-muted font-mono">
              <Clock className="w-3.5 h-3.5 text-primary animate-pulse" />
              <span>Pass auto-refreshes in: <strong className="text-primary">{countdown}s</strong></span>
            </div>

            {selectedPassEvent && new Date(selectedPassEvent.startDate).getTime() - 15 * 60000 > Date.now() && (
              <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-200 text-xs flex items-center gap-2 text-left">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
                <span>Event begins on {new Date(selectedPassEvent.startDate).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}. Gate entry opens 15m prior.</span>
              </div>
            )}

            <div className="p-3 rounded-xl bg-surface-subtle text-[11px] text-ink-muted border border-line text-left">
              <p className="font-bold text-ink mb-0.5">Two-Way Gate Scanning</p>
              Present this pass at <strong>Entry Check-In</strong>, and scan again upon <strong>Exit Check-Out</strong> to verify your {selectedPassEvent.minStayMinutes}m stay duration.
            </div>
          </div>
        )}
      </Modal>

      {/* Printable Institutional Certificate Modal */}
      <Modal isOpen={Boolean(selectedCertificate)} onClose={() => setSelectedCertificate(null)} title="Official Certificate of Participation" size="lg">
        {selectedCertificate && (
          <div className="space-y-4">
            <div className="p-8 rounded-2xl bg-gradient-to-b from-white to-slate-50 border-4 border-double border-amber-600/30 text-center space-y-4 text-slate-800 shadow-level2 relative overflow-hidden font-serif">
              {/* Institutional Crest */}
              {selectedCertificate.institutionLogo ? (
                <img src={selectedCertificate.institutionLogo} alt="Institution Logo" className="mx-auto h-16 w-auto object-contain" />
              ) : (
                <div className="w-12 h-12 rounded-full bg-amber-600/10 border border-amber-600/30 text-amber-700 flex items-center justify-center mx-auto text-xl font-bold font-sans">
                  AE
                </div>
              )}

              <div>
                <h2 className="text-xl font-bold uppercase tracking-widest text-slate-900 font-sans">
                  {selectedCertificate.institutionName}
                </h2>
                <p className="text-xs uppercase tracking-wider text-slate-500 font-sans mt-0.5">Certificate of Verified Participation</p>
              </div>

              <p className="text-xs italic text-slate-600">This is to officially certify that</p>
              <h3 className="text-2xl font-bold text-slate-900 border-b border-amber-600/40 pb-1.5 inline-block px-8">
                {selectedCertificate.studentName}
              </h3>
              <p className="text-xs text-slate-600 font-sans">
                Roll Number: <strong>{selectedCertificate.studentRollNo}</strong> • Course: <strong>{selectedCertificate.studentCourse}</strong>
              </p>

              <p className="text-xs leading-relaxed max-w-lg mx-auto text-slate-700 font-sans">
                has successfully attended and satisfied the verified stay requirement for the institutional symposium
                <strong className="block text-sm text-slate-900 mt-1 font-serif">"{selectedCertificate.eventTitle}"</strong>
                conducted at {selectedCertificate.eventVenue} on {new Date(selectedCertificate.startDate).toLocaleDateString()}.
              </p>

              {/* Seal & QR Verification */}
              <div className="pt-4 border-t border-slate-200 flex items-center justify-between text-left font-sans text-[11px] text-slate-500">
                <div className="space-y-0.5">
                  <p>Verified Duration: <strong className="text-slate-800">{selectedCertificate.durationMinutes} Minutes</strong></p>
                  <p>Issue Date: <strong>{new Date(selectedCertificate.issuedAt).toLocaleDateString()}</strong></p>
                  <p className="font-mono text-[9px] text-slate-400">Seal: {selectedCertificate.proofHash?.substring(0, 24)}...</p>
                </div>
                {selectedCertificate.verificationQr && (
                  <div className="text-center">
                    <img src={selectedCertificate.verificationQr} alt="Verification QR" className="w-16 h-16 border border-slate-300 p-0.5 rounded bg-white shadow-2xs" />
                    <span className="text-[9px] text-slate-400 block mt-0.5 font-mono">Scan to Verify</span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setSelectedCertificate(null)}>
                Close
              </Button>
              <Button variant="primary" onClick={() => window.print()}>
                <Printer className="w-4 h-4" />
                <span>Print Certificate</span>
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
