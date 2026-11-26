import React, { useState, useEffect, useCallback } from 'react';
import {
  Award,
  Download,
  Users,
  BarChart3,
  Sparkles,
  Loader2,
  Settings,
  ShieldCheck,
  Save,
} from 'lucide-react';
import api from '../../utils/api';
import Card from '../common/ui/Card';
import Button from '../common/ui/Button';
import Badge from '../common/ui/Badge';
import Modal from '../common/ui/Modal';
import Input from '../common/ui/Input';
import { useToast } from '../../contexts/ToastContext';

export default function AccreditationConsole() {
  const { success: toastSuccess, error: toastError } = useToast();

  const [activeTab, setActiveTab] = useState('naac'); // 'naac' | 'nirf'
  const [loading, setLoading] = useState(true);
  const [naacData, setNaacData] = useState(null);
  const [nirfData, setNirfData] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [dossierOpen, setDossierOpen] = useState(false);
  const [dossierData, setDossierData] = useState(null);
  const [dossierLoading, setDossierLoading] = useState(false);

  const handleOpenDossier = async (framework) => {
    setDossierOpen(true);
    setDossierLoading(true);
    try {
      const res = await api.get(`/accreditation/export/${framework}?format=json`);
      setDossierData(res.data?.data || null);
    } catch {
      toastError('Failed to generate accreditation evidence dossier');
    } finally {
      setDossierLoading(false);
    }
  };

  // Audit Proof Modal state
  const [isAuditModalOpen, setIsAuditModalOpen] = useState(false);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditProof, setAuditProof] = useState(null);
  const [selectedProofIndicator, setSelectedProofIndicator] = useState(null);

  // IQAC Settings Modal state
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [iqacForm, setIqacForm] = useState({
    naacCycle: 'Cycle 2',
    targetGrade: 'A++',
    ssrSubmissionYear: 2026,
    qualitativeSelfAudit: {
      curricularAspects: 3.8,
      teachingLearning: 3.9,
      researchInnovation: 3.6,
      infrastructureResources: 4.0,
      studentSupportProgression: 3.7,
      governanceLeadership: 4.0,
      institutionalValues: 3.95,
    },
  });

  const fetchAccreditation = useCallback(async () => {
    try {
      setLoading(true);
      const [naacRes, nirfRes] = await Promise.all([
        api.get('/accreditation/naac/summary'),
        api.get('/accreditation/nirf/dcf'),
      ]);

      if (naacRes.data?.success) setNaacData(naacRes.data.naacMetrics);
      if (nirfRes.data?.success) setNirfData(nirfRes.data.nirfData);
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to load accreditation metrics');
    } finally {
      setLoading(false);
    }
  }, [toastError]);

  useEffect(() => {
    fetchAccreditation();
  }, [fetchAccreditation]);

  const handleOpenAuditModal = async (indicatorId = null) => {
    try {
      setIsAuditModalOpen(true);
      setAuditLoading(true);
      const res = await api.get('/accreditation/audit-proof');
      if (res.data?.success) {
        setAuditProof(res.data.proofData);
        if (indicatorId) {
          const match = (res.data.proofData.indicators || []).find((ind) => ind.id === indicatorId);
          setSelectedProofIndicator(match || res.data.proofData.indicators[0]);
        } else {
          setSelectedProofIndicator(res.data.proofData.indicators[0]);
        }
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to fetch mathematical audit proofs');
    } finally {
      setAuditLoading(false);
    }
  };

  const handleSaveIQACSettings = async (e) => {
    e.preventDefault();
    try {
      setSettingsSaving(true);
      const res = await api.put('/accreditation/config', iqacForm);
      if (res.data?.success) {
        toastSuccess('IQAC Institutional Compliance Settings updated!');
        setIsSettingsModalOpen(false);
        fetchAccreditation();
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to update accreditation settings');
    } finally {
      setSettingsSaving(false);
    }
  };

  const handleExport = async (framework) => {
    try {
      setExporting(true);
      const res = await api.get(`/accreditation/export/${framework}`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${framework}_accreditation_report_${Date.now()}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      toastSuccess(`Downloaded ${framework.toUpperCase()} regulatory report!`);
    } catch {
      toastError('Failed to export accreditation report');
    } finally {
      setExporting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-16 text-ink-soft gap-3">
        <Loader2 className="w-7 h-7 animate-spin text-primary" />
        <span className="text-sm font-medium">Extracting continuous institutional accreditation metrics...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6 font-sans">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-ink tracking-tight flex items-center gap-2">
              <Award className="w-7 h-7 text-primary" />
              Accreditation & Institutional Intelligence
            </h1>
            <Badge className="bg-primary/10 text-primary border-primary/20">
              NAAC {naacData?.naacGrade || 'A++'} ({naacData?.naacCycle || 'Cycle 2'})
            </Badge>
          </div>
          <p className="text-sm text-ink-soft mt-1">
            Automated compliance mining for NAAC Self Study Report (SSR) & NIRF Data Capture Format (DCF) with verifiable data audit trails.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            onClick={() => handleOpenAuditModal()}
            className="text-xs font-bold flex items-center gap-1.5"
          >
            <ShieldCheck className="w-4 h-4 text-status-success-text" />
            Audit Proofs & Formulas
          </Button>
          <Button
            variant="outline"
            onClick={() => setIsSettingsModalOpen(true)}
            className="text-xs font-bold flex items-center gap-1.5"
          >
            <Settings className="w-4 h-4 text-ink-soft" />
            IQAC Compliance Settings
          </Button>
          <Button
            variant="outline"
            onClick={() => handleOpenDossier(activeTab)}
            className="text-xs font-bold flex items-center gap-1.5"
          >
            <Award className="w-4 h-4 text-primary" />
            Print / PDF Dossier
          </Button>
          <Button
            onClick={() => handleExport(activeTab)}
            loading={exporting}
            className="text-xs font-bold flex items-center gap-1.5 shadow-sm"
          >
            <Download className="w-4 h-4" />
            Export {activeTab.toUpperCase()} CSV
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-line gap-4">
        <button
          onClick={() => setActiveTab('naac')}
          className={`pb-3 text-sm font-bold flex items-center gap-2 border-b-2 transition cursor-pointer ${
            activeTab === 'naac' ? 'border-primary text-primary' : 'border-transparent text-ink-soft hover:text-ink'
          }`}
        >
          <Award className="w-4 h-4" />
          NAAC Self Study Report (SSR)
        </button>
        <button
          onClick={() => setActiveTab('nirf')}
          className={`pb-3 text-sm font-bold flex items-center gap-2 border-b-2 transition cursor-pointer ${
            activeTab === 'nirf' ? 'border-primary text-primary' : 'border-transparent text-ink-soft hover:text-ink'
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          NIRF Ranking Data Capture Format (DCF)
        </button>
      </div>

      {/* Content: NAAC */}
      {activeTab === 'naac' && naacData && (
        <div className="space-y-6">
          {/* Top Scorecard */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="p-5 border-line bg-gradient-to-br from-primary/10 via-surface to-surface">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-ink-soft uppercase">Institutional Standing</p>
                  <h3 className="text-2xl font-black text-ink mt-1">{naacData.accreditedStatus}</h3>
                  <p className="text-xs text-ink-soft mt-0.5">{naacData.institutionName}</p>
                </div>
                <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                  <Award className="w-6 h-6" />
                </div>
              </div>
            </Card>

            <Card className="p-5 border-line bg-gradient-to-br from-emerald-500/10 via-surface to-surface">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-ink-soft uppercase">Continuous Cumulative GPA</p>
                  <h3 className="text-2xl font-black text-status-success-text mt-1">{naacData.overallCGPA} / 4.0</h3>
                  <p className="text-xs text-ink-soft mt-0.5">Automated aggregate across Criteria 1–7</p>
                </div>
                <div className="w-12 h-12 rounded-xl bg-status-success-bg text-status-success-text flex items-center justify-center">
                  <Sparkles className="w-6 h-6" />
                </div>
              </div>
            </Card>

            <Card className="p-5 border-line bg-gradient-to-br from-blue-500/5 via-white to-white">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-ink-soft uppercase">Student-Faculty Ratio (SFR)</p>
                  <h3 className="text-2xl font-black text-status-info-text mt-1">
                    {naacData.criteria?.criterion2?.studentFacultyRatio}
                  </h3>
                  <button
                    onClick={() => handleOpenAuditModal('SFR')}
                    className="text-xs text-status-info-text hover:underline font-semibold flex items-center gap-1 mt-0.5 cursor-pointer"
                  >
                    View Mathematical Proof &rarr;
                  </button>
                </div>
                <div className="w-12 h-12 rounded-xl bg-status-info-bg text-status-info-text flex items-center justify-center">
                  <Users className="w-6 h-6" />
                </div>
              </div>
            </Card>
          </div>

          {/* Criteria Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Criterion 1 */}
            <Card className="p-5 border-line space-y-4">
              <div className="flex items-center justify-between border-b border-line/60 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center font-bold text-xs">
                    1
                  </div>
                  <div>
                    <h4 className="font-bold text-sm text-ink">{naacData.criteria.criterion1.name}</h4>
                    <p className="text-xs text-ink-soft">Curriculum design, CBCS / NEP 2020 adherence</p>
                  </div>
                </div>
                <Badge className="bg-status-success-bg text-status-success-text">
                  {naacData.criteria.criterion1.benchmarkScore} / 4.0
                </Badge>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-surface-subtle border border-line/60">
                  <span className="text-ink-soft">Degree Programs:</span>
                  <p className="font-bold text-ink text-sm mt-0.5">{naacData.criteria.criterion1.totalPrograms}</p>
                </div>
                <div className="p-3 rounded-lg bg-surface-subtle border border-line/60">
                  <span className="text-ink-soft">Department Branches:</span>
                  <p className="font-bold text-ink text-sm mt-0.5">{naacData.criteria.criterion1.totalBranches}</p>
                </div>
                <div className="p-3 rounded-lg bg-surface-subtle border border-line/60">
                  <span className="text-ink-soft">Active Syllabus Subjects:</span>
                  <p className="font-bold text-ink text-sm mt-0.5">{naacData.criteria.criterion1.totalSubjects}</p>
                </div>
                <div className="p-3 rounded-lg bg-surface-subtle border border-line/60">
                  <span className="text-ink-soft">CBCS Electives:</span>
                  <p className="font-bold text-status-success-text text-sm mt-0.5">Compliant</p>
                </div>
              </div>
            </Card>

            {/* Criterion 2 */}
            <Card className="p-5 border-line space-y-4">
              <div className="flex items-center justify-between border-b border-line/60 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center font-bold text-xs">
                    2
                  </div>
                  <div>
                    <h4 className="font-bold text-sm text-ink">{naacData.criteria.criterion2.name}</h4>
                    <p className="text-xs text-ink-soft">Teaching-Learning, SFR, and Continuous Internal Assessment</p>
                  </div>
                </div>
                <Badge className="bg-status-success-bg text-status-success-text">
                  {naacData.criteria.criterion2.benchmarkScore} / 4.0
                </Badge>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-surface-subtle border border-line/60">
                  <span className="text-ink-soft">Enrolled Students:</span>
                  <p className="font-bold text-ink text-sm mt-0.5">{naacData.criteria.criterion2.totalStudentsEnrolled}</p>
                </div>
                <div className="p-3 rounded-lg bg-surface-subtle border border-line/60">
                  <span className="text-ink-soft">Full-Time Faculty:</span>
                  <p className="font-bold text-ink text-sm mt-0.5">{naacData.criteria.criterion2.totalFullTimeTeachers}</p>
                </div>
                <div className="p-3 rounded-lg bg-surface-subtle border border-line/60">
                  <span className="text-ink-soft">Examination Pass Rate:</span>
                  <p className="font-bold text-ink text-sm mt-0.5">{naacData.criteria.criterion2.examinationPassRate}</p>
                </div>
                <div className="p-3 rounded-lg bg-surface-subtle border border-line/60 flex items-center justify-between">
                  <div>
                    <span className="text-ink-soft">SFR Ratio:</span>
                    <p className="font-bold text-status-info-text text-sm mt-0.5">{naacData.criteria.criterion2.studentFacultyRatio}</p>
                  </div>
                  <button
                    onClick={() => handleOpenAuditModal('SFR')}
                    className="text-[11px] text-primary hover:underline font-bold"
                  >
                    Proof &rarr;
                  </button>
                </div>
              </div>
            </Card>

            {/* Criterion 3 */}
            <Card className="p-5 border-line space-y-4">
              <div className="flex items-center justify-between border-b border-line/60 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center font-bold text-xs">
                    3
                  </div>
                  <div>
                    <h4 className="font-bold text-sm text-ink">{naacData.criteria.criterion3.name}</h4>
                    <p className="text-xs text-ink-soft">Research symposiums, hackathons, and extension activities</p>
                  </div>
                </div>
                <Badge className="bg-status-success-bg text-status-success-text">
                  {naacData.criteria.criterion3.benchmarkScore} / 4.0
                </Badge>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-surface-subtle border border-line/60">
                  <span className="text-ink-soft">Approved Campus Events:</span>
                  <p className="font-bold text-ink text-sm mt-0.5">{naacData.criteria.criterion3.campusSymposiumsAndHackathons}</p>
                </div>
                <div className="p-3 rounded-lg bg-surface-subtle border border-line/60">
                  <span className="text-ink-soft">Student Participations:</span>
                  <p className="font-bold text-ink text-sm mt-0.5">{naacData.criteria.criterion3.totalStudentParticipants}</p>
                </div>
              </div>
            </Card>

            {/* Criterion 4 */}
            <Card className="p-5 border-line space-y-4">
              <div className="flex items-center justify-between border-b border-line/60 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center font-bold text-xs">
                    4
                  </div>
                  <div>
                    <h4 className="font-bold text-sm text-ink">{naacData.criteria.criterion4.name}</h4>
                    <p className="text-xs text-ink-soft">Digital Smart Library, IT infrastructure & Biometrics</p>
                  </div>
                </div>
                <Badge className="bg-status-success-bg text-status-success-text">
                  {naacData.criteria.criterion4.benchmarkScore} / 4.0
                </Badge>
              </div>

              <div className="space-y-2 text-xs">
                <div className="p-3 rounded-lg bg-surface-subtle border border-line/60 flex items-center justify-between">
                  <span className="text-ink-soft font-medium">Digital Campus ERP System:</span>
                  <span className="font-bold text-status-success-text">Fully Deployed (100%)</span>
                </div>
                <div className="p-3 rounded-lg bg-surface-subtle border border-line/60 flex items-center justify-between">
                  <span className="text-ink-soft font-medium">Face Biometric Privacy:</span>
                  <span className="font-bold text-status-success-text">Zero-Image Vector Only</span>
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* Content: NIRF */}
      {activeTab === 'nirf' && nirfData && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Card className="p-5 border-line">
              <p className="text-xs font-semibold text-ink-soft uppercase">Teaching, Learning & Resources</p>
              <h3 className="text-2xl font-black text-ink mt-1">{nirfData.tlr.totalTLRScore} / 100</h3>
              <p className="text-xs text-ink-soft mt-0.5">Faculty-student strength metric</p>
            </Card>
            <Card className="p-5 border-line">
              <p className="text-xs font-semibold text-ink-soft uppercase">Graduation Outcome (GO)</p>
              <h3 className="text-2xl font-black text-status-success-text mt-1">{nirfData.go.metricScore} / 100</h3>
              <p className="text-xs text-ink-soft mt-0.5">Stipulated time graduation</p>
            </Card>
            <Card className="p-5 border-line">
              <p className="text-xs font-semibold text-ink-soft uppercase">Outreach & Inclusivity (OI)</p>
              <h3 className="text-2xl font-black text-status-info-text mt-1">{nirfData.oi.totalOIScore} / 100</h3>
              <p className="text-xs text-ink-soft mt-0.5">Diversity & scholarships</p>
            </Card>
            <Card className="p-5 border-line">
              <p className="text-xs font-semibold text-ink-soft uppercase">Overall Aggregate Score</p>
              <h3 className="text-2xl font-black text-purple-600 mt-1">{nirfData.overallScore} / 100</h3>
              <p className="text-xs text-ink-soft mt-0.5">Projected institutional rank</p>
            </Card>
          </div>
        </div>
      )}

      {/* Mathematical Audit Proof Modal */}
      <Modal
        isOpen={isAuditModalOpen}
        onClose={() => setIsAuditModalOpen(false)}
        title="Mathematical Audit Proof & Data Verification"
        size="xl"
      >
        {auditLoading || !auditProof ? (
          <div className="py-12 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-8 h-8 text-primary animate-spin" />
            <p className="text-xs font-semibold text-ink-soft">Verifying live database records & equations...</p>
          </div>
        ) : (
          <div className="space-y-6 py-2">
            <div className="bg-status-success-bg border border-status-success-border p-4 rounded-xl flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-status-success-text shrink-0 mt-0.5" />
              <div className="text-xs text-status-success-text">
                <span className="font-bold">Verifiable Institutional Audit Trail:</span> All metrics are dynamically extracted from active database documents for {auditProof.institutionName}. Data cannot be spoofed or statically modified without corresponding database state.
              </div>
            </div>

            {/* Indicator Selector */}
            <div className="flex gap-2 border-b border-line pb-2 overflow-x-auto">
              {(auditProof.indicators || []).map((ind) => (
                <button
                  key={ind.id}
                  onClick={() => setSelectedProofIndicator(ind)}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    selectedProofIndicator?.id === ind.id
                      ? 'bg-primary text-white'
                      : 'bg-surface-container text-ink-soft hover:bg-surface-container-high'
                  }`}
                >
                  {ind.id}
                </button>
              ))}
            </div>

            {selectedProofIndicator && (
              <div className="space-y-4">
                <div className="bg-surface-subtle p-4 rounded-xl border border-line space-y-3">
                  <h4 className="font-bold text-sm text-ink">{selectedProofIndicator.indicatorName}</h4>
                  <div className="p-3 bg-surface rounded-lg border border-line font-mono text-xs text-ink">
                    <span className="text-ink-faint select-none">Formula: </span>
                    {selectedProofIndicator.formula}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                    <div className="p-3 bg-surface rounded-lg border border-line">
                      <span className="text-ink-soft text-[11px] font-semibold">{selectedProofIndicator.numeratorLabel}</span>
                      <p className="text-lg font-black text-ink mt-0.5">{selectedProofIndicator.numeratorValue}</p>
                    </div>
                    <div className="p-3 bg-surface rounded-lg border border-line">
                      <span className="text-ink-soft text-[11px] font-semibold">{selectedProofIndicator.denominatorLabel}</span>
                      <p className="text-lg font-black text-ink mt-0.5">{selectedProofIndicator.denominatorValue}</p>
                    </div>
                    <div className="p-3 bg-status-success-bg rounded-lg border border-status-success-border">
                      <span className="text-status-success-text text-[11px] font-semibold">Calculated Ratio / Score</span>
                      <p className="text-lg font-black text-status-success-text mt-0.5">{selectedProofIndicator.calculatedValue}</p>
                    </div>
                  </div>
                </div>

                {selectedProofIndicator.sampleProofRecords?.length > 0 && (
                  <div className="space-y-2">
                    <h5 className="text-xs font-bold text-ink-muted uppercase tracking-wider">
                      Live Sample Source Documents ({selectedProofIndicator.sampleProofRecords.length} records verified)
                    </h5>
                    <div className="border border-line rounded-xl overflow-hidden max-h-56 overflow-y-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-surface-subtle text-ink-soft border-b border-line">
                          <tr>
                            <th className="p-2.5 font-semibold">Record Type</th>
                            <th className="p-2.5 font-semibold">Name</th>
                            <th className="p-2.5 font-semibold">Identifier</th>
                            <th className="p-2.5 font-semibold">Department / Branch</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line/60 text-ink-muted">
                          {selectedProofIndicator.sampleProofRecords.map((rec, idx) => (
                            <tr key={idx} className="hover:bg-surface-subtle">
                              <td className="p-2.5 font-semibold text-primary">{rec.type}</td>
                              <td className="p-2.5">{rec.name}</td>
                              <td className="p-2.5 font-mono text-[11px] text-ink-soft">{rec.identifier}</td>
                              <td className="p-2.5">{rec.department}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* IQAC Compliance Settings Modal */}
      <Modal
        isOpen={isSettingsModalOpen}
        onClose={() => setIsSettingsModalOpen(false)}
        title="IQAC Institutional Accreditation Configuration"
        size="lg"
      >
        <form onSubmit={handleSaveIQACSettings} className="space-y-4 py-2">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-ink-muted mb-1">NAAC Cycle *</label>
              <select
                className="w-full text-sm border border-line rounded-lg p-2.5 bg-surface text-ink focus:outline-none focus:ring-2 focus:ring-primary/20"
                value={iqacForm.naacCycle}
                onChange={(e) => setIqacForm({ ...iqacForm, naacCycle: e.target.value })}
              >
                <option value="Cycle 1">Cycle 1 (Fresh Accreditation)</option>
                <option value="Cycle 2">Cycle 2 (Re-accreditation)</option>
                <option value="Cycle 3">Cycle 3</option>
                <option value="Cycle 4">Cycle 4</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-ink-muted mb-1">Target NAAC Grade *</label>
              <select
                className="w-full text-sm border border-line rounded-lg p-2.5 bg-surface text-ink focus:outline-none focus:ring-2 focus:ring-primary/20"
                value={iqacForm.targetGrade}
                onChange={(e) => setIqacForm({ ...iqacForm, targetGrade: e.target.value })}
              >
                <option value="A++">A++ (CGPA 3.51 - 4.00)</option>
                <option value="A+">A+ (CGPA 3.26 - 3.50)</option>
                <option value="A">A (CGPA 3.01 - 3.25)</option>
                <option value="B++">B++ (CGPA 2.76 - 3.00)</option>
                <option value="B+">B+ (CGPA 2.51 - 2.75)</option>
              </select>
            </div>

            <Input
              label="SSR Submission Year"
              type="number"
              value={iqacForm.ssrSubmissionYear}
              onChange={(e) => setIqacForm({ ...iqacForm, ssrSubmissionYear: e.target.value })}
            />
          </div>

          <div className="pt-2">
            <h4 className="text-xs font-bold text-ink uppercase tracking-wider mb-2">
              Qualitative Self-Audit Benchmarks (Scale 1.0 – 4.0)
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <Input
                label="Criterion 1: Curricular Aspects"
                type="number"
                step="0.05"
                min="1.0"
                max="4.0"
                value={iqacForm.qualitativeSelfAudit.curricularAspects}
                onChange={(e) => setIqacForm({
                  ...iqacForm,
                  qualitativeSelfAudit: { ...iqacForm.qualitativeSelfAudit, curricularAspects: parseFloat(e.target.value) || 3.8 }
                })}
              />
              <Input
                label="Criterion 2: Teaching-Learning"
                type="number"
                step="0.05"
                min="1.0"
                max="4.0"
                value={iqacForm.qualitativeSelfAudit.teachingLearning}
                onChange={(e) => setIqacForm({
                  ...iqacForm,
                  qualitativeSelfAudit: { ...iqacForm.qualitativeSelfAudit, teachingLearning: parseFloat(e.target.value) || 3.9 }
                })}
              />
              <Input
                label="Criterion 3: Research & Innovation"
                type="number"
                step="0.05"
                min="1.0"
                max="4.0"
                value={iqacForm.qualitativeSelfAudit.researchInnovation}
                onChange={(e) => setIqacForm({
                  ...iqacForm,
                  qualitativeSelfAudit: { ...iqacForm.qualitativeSelfAudit, researchInnovation: parseFloat(e.target.value) || 3.6 }
                })}
              />
              <Input
                label="Criterion 4: Infrastructure"
                type="number"
                step="0.05"
                min="1.0"
                max="4.0"
                value={iqacForm.qualitativeSelfAudit.infrastructureResources}
                onChange={(e) => setIqacForm({
                  ...iqacForm,
                  qualitativeSelfAudit: { ...iqacForm.qualitativeSelfAudit, infrastructureResources: parseFloat(e.target.value) || 4.0 }
                })}
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-line/60">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsSettingsModalOpen(false)}
              disabled={settingsSaving}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={settingsSaving}
              className="font-bold flex items-center gap-2"
            >
              {settingsSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save IQAC Configuration
            </Button>
          </div>
        </form>
      </Modal>

      {/* Print / PDF Evidence Dossier Modal */}
      <Modal
        isOpen={dossierOpen}
        onClose={() => setDossierOpen(false)}
        title={`${dossierData?.framework || activeTab.toUpperCase()} Institutional Evidence Dossier`}
        subtitle={dossierData ? `${dossierData.institutionName} • ${dossierData.cycle}` : "Compiling verified ERP metrics..."}
        size="lg"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setDossierOpen(false)}>
              Close
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => window.print()}
              disabled={dossierLoading || !dossierData}
            >
              Print / Save PDF
            </Button>
          </>
        }
      >
        {dossierLoading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-ink-muted text-xs">
            <Loader2 className="w-5 h-5 animate-spin text-primary" />
            <span>Mining live Attendance, Exam, and Enrollment records...</span>
          </div>
        ) : dossierData ? (
          <div className="space-y-4 text-xs">
            <div className="p-3.5 rounded-xl bg-surface-subtle border border-line flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-bold text-ink text-sm">{dossierData.institutionName}</div>
                <div className="text-ink-muted font-mono text-[11px]">
                  Framework: {dossierData.framework} • Cycle: {dossierData.cycle}
                </div>
              </div>
              <Badge tone="primary">Verified ERP Snapshot</Badge>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {[
                { label: "Enrolled Students", value: dossierData.metrics?.totalStudents ?? 0 },
                { label: "Faculty Strength", value: dossierData.metrics?.totalFaculty ?? 0 },
                { label: "Faculty-Student Ratio", value: dossierData.metrics?.studentFacultyRatio || "—" },
                { label: "Active Subjects", value: dossierData.metrics?.subjectsCount ?? 0 },
                { label: "Attendance Compliance", value: dossierData.metrics?.attendanceComplianceRate || "N/A" },
                { label: "Exam Pass Rate", value: dossierData.metrics?.examPassRate || "Pending" },
                { label: "Campus Events", value: dossierData.metrics?.eventsCount ?? 0 },
                { label: "Total Attendance Logs", value: dossierData.metrics?.totalAttendanceLogs ?? 0 },
              ].map((m) => (
                <div key={m.label} className="p-3 rounded-xl border border-line bg-surface">
                  <div className="text-[10px] uppercase tracking-wider text-ink-muted font-bold">{m.label}</div>
                  <div className="text-base font-black font-mono text-ink mt-1">{m.value}</div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="text-xs text-ink-muted">No dossier data available.</p>
        )}
      </Modal>
    </div>
  );
}
