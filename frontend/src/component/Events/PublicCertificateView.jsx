import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { ShieldCheck, CheckCircle2, AlertTriangle, Building2, Calendar, Award } from 'lucide-react';
import axios from 'axios';
import { getApiBaseUrl } from '../../utils/api';
import UniversalSpinner from '../common/ui/UniversalSpinner';

export default function PublicCertificateView() {
  const { proofHash } = useParams();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    const apiBase = getApiBaseUrl();
    const API_URL = apiBase.endsWith('/api') ? apiBase : `${apiBase}/api`;

    axios
      .get(`${API_URL}/events/verify/${proofHash}`)
      .then((res) => {
        if (res.data?.success && res.data?.data) {
          setData(res.data.data);
        } else {
          setError('Record not found');
        }
      })
      .catch((err) => {
        setError(err.response?.data?.message || 'Certificate record could not be verified in institutional ledger.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, [proofHash]);

  return (
    <div className="min-h-screen bg-background text-ink flex flex-col items-center justify-center p-4">
      <div className="max-w-md w-full bg-surface rounded-2xl border border-line/80 shadow-pop p-6 space-y-5 text-center">
        {loading ? (
          <UniversalSpinner text="Verifying institutional certificate seal..." />
        ) : error ? (
          <div className="space-y-3">
            <div className="w-12 h-12 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-bold text-ink">Verification Failed</h2>
            <p className="text-xs text-ink-muted">{error}</p>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Institution Header */}
            {data.institutionLogo ? (
              <img src={data.institutionLogo} alt="Logo" className="h-12 w-auto mx-auto object-contain" />
            ) : (
              <Building2 className="w-10 h-10 text-primary mx-auto" />
            )}

            <div>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Authentic Record Verified</span>
              </span>
              <h2 className="text-lg font-extrabold text-ink mt-2">{data.institutionName}</h2>
              <p className="text-xs text-ink-muted">Official Academic Registry Seal</p>
            </div>

            <div className="p-4 rounded-xl bg-surface-subtle border border-line text-xs text-left space-y-2">
              <div>
                <span className="text-ink-muted text-[10px] uppercase font-bold block">Recipient</span>
                <strong className="text-ink text-sm">{data.studentName}</strong>
                <span className="text-ink-muted block font-mono text-[11px]">{data.studentRollNo} • {data.studentCourse}</span>
              </div>
              <div className="pt-2 border-t border-line/60">
                <span className="text-ink-muted text-[10px] uppercase font-bold block">Event</span>
                <strong className="text-ink">{data.eventTitle}</strong>
                <span className="text-ink-muted block">{data.eventVenue} • {data.dates}</span>
              </div>
              <div className="pt-2 border-t border-line/60 flex items-center justify-between font-mono text-[11px]">
                <span>Verified Stay:</span>
                <strong className="text-emerald-600">{data.durationMinutes} Minutes</strong>
              </div>
            </div>

            <div className="p-2.5 rounded-lg bg-surface-subtle font-mono text-[9px] text-ink-faint break-all text-left">
              Cryptographic Proof Seal:
              <span className="block text-ink font-semibold mt-0.5">{data.proofHash}</span>
            </div>

            <p className="text-[10px] text-ink-faint">
              Attested and signed by AttendEase Multi-Tenant Academic Engine.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

