import React, { useState, useEffect, useCallback } from 'react';
import { BookOpen, Clock, AlertTriangle, CheckCircle2, MapPin, Loader2, QrCode } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import Modal from '../common/ui/Modal';
import Button from '../common/ui/Button';
import api from '../../utils/api';
import Card from '../common/ui/Card';
import Badge from '../common/ui/Badge';
import { useToast } from '../../contexts/ToastContext';

export default function StudentLibraryView() {
  const { error: toastError } = useToast();
  const [borrowedBooks, setBorrowedBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedPass, setSelectedPass] = useState(null);

  const fetchMyBooks = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get('/library/my-borrowed');
      if (res.data?.success) {
        setBorrowedBooks(res.data.borrowedBooks || []);
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to load your borrowed books');
    } finally {
      setLoading(false);
    }
  }, [toastError]);

  useEffect(() => {
    fetchMyBooks();
  }, [fetchMyBooks]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-ink tracking-tight flex items-center gap-2">
          <BookOpen className="w-7 h-7 text-primary" />
          My Borrowed Books
        </h1>
        <p className="text-sm text-ink-muted mt-1">
          Monitor your active book loans, return countdowns, and campus library shelf locations.
        </p>
      </div>

      {loading ? (
        <div className="flex items-center justify-center p-12 text-ink-muted gap-3">
          <Loader2 className="w-6 h-6 animate-spin text-primary" />
          <span>Loading borrowed books...</span>
        </div>
      ) : borrowedBooks.length === 0 ? (
        <Card className="p-12 text-center border-dashed border-2 border-line/70">
          <CheckCircle2 className="w-12 h-12 text-emerald-500/40 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-ink">No active borrowed books</h3>
          <p className="text-sm text-ink-muted mt-1 max-w-sm mx-auto">
            You currently hold zero borrowed titles from the campus library. Visit the central library or self-checkout kiosk to borrow books using your student QR pass.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {borrowedBooks.map((t) => (
            <Card key={t._id} className="p-4 border-line/60 flex gap-4">
              {t.bookId?.coverImageUrl ? (
                <img
                  src={t.bookId.coverImageUrl}
                  alt={t.bookId.title}
                  className="w-20 h-28 object-cover rounded-lg border border-line shrink-0"
                />
              ) : (
                <div className="w-20 h-28 bg-primary/10 rounded-lg flex items-center justify-center border border-primary/20 shrink-0">
                  <BookOpen className="w-8 h-8 text-primary" />
                </div>
              )}
              <div className="flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant={t.isOverdue ? 'danger' : 'neutral'} className="text-[10px]">
                      {t.isOverdue ? 'Overdue' : 'Active Loan'}
                    </Badge>
                    <span className="text-[11px] font-mono text-ink-muted">Copy #{t.copyNumber}</span>
                  </div>
                  <h3 className="text-sm font-bold text-ink mt-1 line-clamp-1">{t.bookId?.title || 'Unknown Title'}</h3>
                  <p className="text-xs text-ink-muted">by {t.bookId?.author || 'Unknown'}</p>
                </div>

                <div className="mt-3 pt-2 border-t border-line/50 space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-ink-muted flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      Due on: {new Date(t.dueDate).toLocaleDateString()}
                    </span>
                    {t.isOverdue ? (
                      <span className="text-rose-600 font-bold flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        {t.daysOverdue}d late (₹{t.estimatedFine} fine)
                      </span>
                    ) : (
                      <span className="text-emerald-600 font-medium">
                        {t.daysRemaining} days left
                      </span>
                    )}
                  </div>
                  {t.bookId?.shelfLocation && (
                    <div className="text-[11px] text-ink-muted flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-primary" />
                      Return at Shelf {t.bookId.shelfLocation.rack}-{t.bookId.shelfLocation.shelf}
                    </div>
                  )}

                  <div className="pt-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setSelectedPass(t)}
                      leftIcon={QrCode}
                      className="w-full text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      Show Return QR Pass
                    </Button>
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Modal: Student Digital Return QR Pass */}
      <Modal
        isOpen={Boolean(selectedPass)}
        onClose={() => setSelectedPass(null)}
        title="Digital Library Return Pass"
      >
        {selectedPass && (
          <div className="space-y-4 py-2 text-center">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl inline-block shadow-xs mx-auto">
              <QRCodeSVG
                value={selectedPass.qrCodeToken || `AE-LIB-${selectedPass.copyNumber}`}
                size={180}
                level="H"
                includeMargin={true}
              />
            </div>

            <div>
              <span className="font-mono text-xs font-bold px-3 py-1 rounded-lg bg-primary-soft text-primary-dark border border-primary/20">
                {selectedPass.qrCodeToken || `AE-LIB-${selectedPass.copyNumber}`}
              </span>
              <p className="text-xs text-slate-500 mt-1.5">Copy #{selectedPass.copyNumber}</p>
            </div>

            <div className="p-3 bg-surface border border-line rounded-xl text-left space-y-1 text-xs">
              <p className="font-bold text-ink text-sm">{selectedPass.bookId?.title || 'Library Title'}</p>
              <p className="text-ink-muted">by {selectedPass.bookId?.author || 'Author'}</p>
              <div className="flex justify-between pt-1 border-t border-line text-ink-muted">
                <span>Return Shelf:</span>
                <span className="font-medium text-ink">
                  Rack {selectedPass.bookId?.shelfLocation?.rack || 'A'} - Shelf {selectedPass.bookId?.shelfLocation?.shelf || '1'}
                </span>
              </div>
              <div className="flex justify-between text-ink-muted">
                <span>Due Date:</span>
                <span className={selectedPass.isOverdue ? 'font-bold text-rose-600' : 'font-medium text-ink'}>
                  {new Date(selectedPass.dueDate).toLocaleDateString()}
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-400">
              Hold up this QR pass to the library circulation camera or desk scanner for 1-click return.
            </p>

            <div className="flex justify-end pt-2">
              <Button variant="outline" size="sm" onClick={() => setSelectedPass(null)}>
                Close Pass
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

