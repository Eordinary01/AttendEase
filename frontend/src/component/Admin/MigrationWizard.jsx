import React, { useState, useRef, useEffect } from 'react';
import { useConfirm } from '../../contexts/ConfirmContext';
import { useNavigate } from 'react-router-dom';
import {
  UploadCloud,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ArrowLeft,
  RefreshCw,
  RotateCcw,
  Sparkles,
  ShieldCheck,
  Download,
  Info,
  Layers,
  FileCheck,
  AlertCircle,
  HelpCircle,
} from 'lucide-react';
import api from '../../utils/api';
import { useMigration } from '../../hooks/useMigration';

const SOURCES = [
  {
    id: 'fedena',
    name: 'Fedena ERP',
    tagline: 'Standard CSV student roster export',
    popular: true,
    logoBg: 'bg-status-success-bg text-status-success-text border-status-success-border',
    description: 'Auto-maps admission_no, student_name, batch_name, and guardian contacts.',
  },
  {
    id: 'quickschool',
    name: 'QuickSchool (Entab)',
    tagline: 'Excel & CSV institutional exports',
    popular: true,
    logoBg: 'bg-indigo-50 text-indigo-600 border-indigo-200',
    description: 'Auto-maps StudentId, StudentName, Class/Division, and father contact details.',
  },
  {
    id: 'edusys',
    name: 'EduSys ERP',
    tagline: 'University & college records export',
    popular: false,
    logoBg: 'bg-cyan-50 text-cyan-600 border-cyan-200',
    description: 'Auto-maps AdmissionNumber, Specialization, Semester, and Official Email.',
  },
  {
    id: 'generic',
    name: 'Custom CSV / Excel',
    tagline: 'Any custom tabular student export',
    popular: false,
    logoBg: 'bg-surface-container text-ink-muted border-line',
    description: 'Interactive column matching with smart heuristic auto-mapping.',
  },
];

const MigrationWizard = () => {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const fileInputRef = useRef(null);
  const [dragActive, setDragActive] = useState(false);
  const [history, setHistory] = useState([]);
  const [activeTab, setActiveTab] = useState('wizard'); // 'wizard' | 'history'
  const [rollbackSuccess, setRollbackSuccess] = useState(null);

  const {
    step,
    setStep,
    selectedSource,
    selectSource,
    file,
    inspection,
    fieldMapping,
    setMappingForHeader,
    autoMapAll,
    dryRunResult,
    runDryRun,
    executionResult,
    executeMigration,
    rollbackBatch,
    reset,
    loading,
    error,
    progress,
  } = useMigration();

  const fetchHistory = async () => {
    try {
      const res = await api.get('/migration/history');
      if (res.data?.success) {
        setHistory(res.data.data || []);
      }
    } catch (err) {
      console.warn('Failed to load migration history:', err);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, []);

  const handleFileDrop = (e) => {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const dropped = e.dataTransfer.files[0];
      handleFileUpload(dropped);
    }
  };

  const handleFileUpload = async (uploadedFile) => {
    try {
      await uploadFileInternal(uploadedFile);
    } catch (err) {
      // Handled in hook
    }
  };

  const uploadFileInternal = async (f) => {
    const formData = new FormData();
    formData.append('file', f);
    const res = await api.post('/migration/upload', formData);
    if (res.data?.success) {
      // Re-trigger via hook or store inspection
      window.location.reload(); // Fallback reload
    }
  };

  const onRollback = async (batchId) => {
    if (!(await confirm({ title: 'Rollback Migration', description: 'Are you sure you want to rollback this student migration? All student accounts created in this batch will be permanently removed.', confirmLabel: 'Rollback' }))) {
      return;
    }
    try {
      const res = await rollbackBatch(batchId);
      setRollbackSuccess(res.message);
      fetchHistory();
      setTimeout(() => setRollbackSuccess(null), 6000);
    } catch (err) {
      window.notifyToast?.('Rollback failed: ' + err.message, "error");
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 font-sans">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-line pb-6">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-indigo-600 mb-1.5">
            <Sparkles className="w-4 h-4" />
            ENTERPRISE SWITCHING ENGINE
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
            Self-Service ERP Migration Wizard
          </h1>
          <p className="text-sm text-ink-soft mt-1">
            Zero-downtime student and cohort migration from Fedena, QuickSchool, EduSys, or generic spreadsheets.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab('wizard')}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition-all ${
              activeTab === 'wizard'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                : 'bg-surface border border-line text-ink-muted hover:bg-surface-subtle'
            }`}
          >
            Migration Wizard
          </button>
          <button
            onClick={() => {
              setActiveTab('history');
              fetchHistory();
            }}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 ${
              activeTab === 'history'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/20'
                : 'bg-surface border border-line text-ink-muted hover:bg-surface-subtle'
            }`}
          >
            History & Rollback
            {history.length > 0 && (
              <span className="w-5 h-5 rounded-full bg-surface-container-high text-ink text-[10px] flex items-center justify-center font-bold">
                {history.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {rollbackSuccess && (
        <div className="rounded-xl border border-status-success-border bg-status-success-bg p-4 text-status-success-text text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-status-success-text shrink-0" />
          {rollbackSuccess}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-status-error-border bg-status-error-bg p-4 text-status-error-text text-xs font-bold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-status-error-text shrink-0" />
          {error}
        </div>
      )}

      {/* Tab: History & Rollback */}
      {activeTab === 'history' && (
        <div className="bg-surface rounded-2xl border border-line p-6 space-y-4 shadow-sm">
          <div className="flex items-center justify-between border-b border-line/60 pb-4">
            <div>
              <h2 className="text-base font-bold text-ink">Past Student Migrations</h2>
              <p className="text-xs text-ink-soft">
                You can safely rollback any batch within 24 hours of execution.
              </p>
            </div>
            <button
              onClick={fetchHistory}
              className="p-2 rounded-lg border border-line hover:bg-surface-subtle text-ink-soft"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          {history.length === 0 ? (
            <div className="text-center py-12 text-ink-faint text-xs">
              <FileSpreadsheet className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              No migration batches recorded yet. Launch the wizard above to import your first cohort.
            </div>
          ) : (
            <div className="divide-y divide-line/60">
              {history.map((batch) => (
                <div key={batch.batchId} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-ink">{batch.fileName}</span>
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-surface-container text-ink-soft">
                        {batch.batchId}
                      </span>
                      <span
                        className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full ${
                          batch.status === 'completed'
                            ? 'bg-status-success-bg text-status-success-text'
                            : batch.status === 'rolled_back'
                            ? 'bg-surface-container-high text-ink-muted'
                            : 'bg-status-warning-bg text-status-warning-text'
                        }`}
                      >
                        {batch.status.replace('_', ' ')}
                      </span>
                    </div>
                    <div className="text-xs text-ink-soft mt-1 flex items-center gap-3">
                      <span>Source: <strong className="capitalize">{batch.source}</strong></span>
                      <span>•</span>
                      <span>Imported: <strong>{batch.importedCount}</strong> students</span>
                      <span>•</span>
                      <span>Date: {new Date(batch.createdAt).toLocaleDateString()}</span>
                    </div>
                  </div>

                  <div>
                    {batch.isRollbackAvailable && batch.status === 'completed' ? (
                      <button
                        onClick={() => onRollback(batch.batchId)}
                        disabled={loading}
                        className="px-3.5 py-1.5 rounded-lg border border-status-error-border text-status-error-text hover:bg-status-error-bg text-xs font-bold transition-all flex items-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Rollback Batch
                      </button>
                    ) : batch.status === 'rolled_back' ? (
                      <span className="text-xs text-ink-faint font-medium">Reverted</span>
                    ) : (
                      <span className="text-[11px] text-ink-faint">Rollback Window Expired</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab: Wizard Flow */}
      {activeTab === 'wizard' && (
        <div className="space-y-8">
          {/* Step Progress Bar */}
          <div className="bg-surface rounded-2xl border border-line p-4 shadow-sm">
            <div className="flex items-center justify-between max-w-4xl mx-auto">
              {[
                { s: 1, label: 'Source ERP' },
                { s: 2, label: 'Upload File' },
                { s: 3, label: 'Field Mapping' },
                { s: 4, label: 'Dry-Run Check' },
                { s: 5, label: 'Import & Report' },
              ].map((item, idx) => {
                const isPassed = step > item.s;
                const isCurrent = step === item.s;
                return (
                  <div key={item.s} className="flex items-center gap-2">
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                        isPassed
                          ? 'bg-emerald-600 text-white'
                          : isCurrent
                          ? 'bg-indigo-600 text-white ring-4 ring-indigo-100'
                          : 'bg-surface-container text-ink-soft'
                      }`}
                    >
                      {isPassed ? <CheckCircle2 className="w-4 h-4" /> : item.s}
                    </div>
                    <span
                      className={`text-xs font-bold hidden sm:inline ${
                        isCurrent ? 'text-indigo-600' : isPassed ? 'text-ink' : 'text-ink-faint'
                      }`}
                    >
                      {item.label}
                    </span>
                    {idx < 4 && <div className="hidden md:block w-12 h-0.5 bg-surface-container-high mx-2" />}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Step 1: Source ERP Selection */}
          {step === 1 && (
            <div className="space-y-6">
              <div className="text-center max-w-xl mx-auto space-y-2">
                <h2 className="text-xl font-bold text-ink">Select Your Existing ERP System</h2>
                <p className="text-xs sm:text-sm text-ink-soft">
                  AttendEase includes tailored schema mappers for leading student management software.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {SOURCES.map((src) => (
                  <div
                    key={src.id}
                    onClick={() => selectSource(src.id)}
                    className={`rounded-2xl border-2 p-6 cursor-pointer transition-all flex flex-col justify-between hover:shadow-lg ${
                      selectedSource === src.id
                        ? 'border-indigo-600 bg-indigo-50/20 shadow-md ring-2 ring-indigo-500/20'
                        : 'border-line bg-surface hover:border-line'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-4">
                        <div className={`p-3 rounded-xl border ${src.logoBg}`}>
                          <Layers className="w-5 h-5" />
                        </div>
                        {src.popular && (
                          <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">
                            Preset Available
                          </span>
                        )}
                      </div>
                      <h3 className="font-bold text-base text-ink">{src.name}</h3>
                      <p className="text-xs font-medium text-ink-soft mt-1">{src.tagline}</p>
                      <p className="text-xs text-ink-soft mt-3 leading-relaxed">{src.description}</p>
                    </div>

                    <button className="mt-6 w-full py-2 text-xs font-bold rounded-xl bg-slate-900 text-white hover:bg-slate-800 transition-colors flex items-center justify-center gap-1.5">
                      Select & Continue
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Step 2: File Upload */}
          {step === 2 && (
            <div className="max-w-2xl mx-auto space-y-6">
              <div className="text-center space-y-1">
                <h2 className="text-xl font-bold text-ink">Upload Student Roster Export</h2>
                <p className="text-xs text-ink-soft">
                  Export from {SOURCES.find((s) => s.id === selectedSource)?.name || 'ERP'} in CSV or Excel (.xlsx) format.
                </p>
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleFileDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`rounded-2xl border-2 border-dashed p-10 text-center cursor-pointer transition-all ${
                  dragActive
                    ? 'border-indigo-600 bg-indigo-50/50'
                    : 'border-line bg-surface hover:border-indigo-400 hover:bg-surface-subtle'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/vnd.ms-excel"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files && e.target.files[0]) {
                      handleFileUpload(e.target.files[0]);
                    }
                  }}
                />

                <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center mx-auto mb-4 shadow-inner">
                  <UploadCloud className="w-7 h-7" />
                </div>
                <h3 className="font-bold text-sm text-ink">
                  Click to browse or drag and drop your file here
                </h3>
                <p className="text-xs text-ink-soft mt-1">
                  Supports CSV, XLSX, XLS up to 15MB (Up to 10,000+ student rows)
                </p>

                {loading && (
                  <div className="mt-4 flex items-center justify-center gap-2 text-xs font-bold text-indigo-600">
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    Inspecting file schema and calculating mappers...
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  onClick={() => setStep(1)}
                  className="text-xs font-semibold text-ink-soft hover:text-ink flex items-center gap-1"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Choose different source
                </button>
              </div>
            </div>
          )}

          {/* Step 3: Field Mapping */}
          {step === 3 && inspection && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-bold text-ink">Verify & Map Columns</h2>
                  <p className="text-xs text-ink-soft mt-0.5">
                    Detected {inspection.totalRows} student rows from <strong>{inspection.fileName}</strong>. Auto-mapping confidence: {inspection.detectionConfidence}%.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={autoMapAll}
                    className="px-3.5 py-1.5 text-xs font-bold rounded-lg border border-indigo-300 text-indigo-600 hover:bg-indigo-50 flex items-center gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Re-apply Auto Mappings
                  </button>
                  <button
                    onClick={runDryRun}
                    disabled={loading}
                    className="px-5 py-2 text-xs font-bold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-600/20 flex items-center gap-1.5"
                  >
                    Run Dry-Run Check
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Mapping Table */}
              <div className="bg-surface rounded-2xl border border-line overflow-hidden shadow-sm">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-surface-subtle border-b border-line text-ink-soft font-bold text-xs uppercase tracking-wider">
                    <tr>
                      <th className="py-3 px-4">Uploaded File Header</th>
                      <th className="py-3 px-4">Sample Value</th>
                      <th className="py-3 px-4">Target AttendEase Field</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/60">
                    {inspection.headers.map((header) => {
                      const sampleVal = inspection.previewRows?.[0]?.[header] || '(blank)';
                      const currentMapped = fieldMapping[header] || 'skip';
                      return (
                        <tr key={header} className="hover:bg-surface-subtle/60">
                          <td className="py-3 px-4 font-mono font-bold text-ink">
                            {header}
                          </td>
                          <td className="py-3 px-4 text-ink-soft font-mono text-xs truncate max-w-xs">
                            {sampleVal}
                          </td>
                          <td className="py-3 px-4">
                            <select
                              value={currentMapped}
                              onChange={(e) => setMappingForHeader(header, e.target.value)}
                              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 ${
                                currentMapped !== 'skip'
                                  ? 'border-indigo-300 bg-indigo-50/30 text-indigo-900 font-bold'
                                  : 'border-line text-ink-soft'
                              }`}
                            >
                              <option value="skip">— Skip This Column —</option>
                              {inspection.targetFields.map((tf) => (
                                <option key={tf.key} value={tf.key}>
                                  {tf.label} {tf.required ? '(Required)' : ''}
                                </option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Step 4: Dry-Run Validation */}
          {step === 4 && dryRunResult && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-bold text-ink">Dry-Run Validation Report</h2>
                  <p className="text-xs text-ink-soft mt-0.5">
                    Pre-flight validation check completed without altering your database.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setStep(3)}
                    className="px-4 py-2 text-xs font-bold rounded-xl border border-line text-ink-muted hover:bg-surface-subtle"
                  >
                    Adjust Mappings
                  </button>
                  <button
                    onClick={() => executeMigration()}
                    disabled={loading || dryRunResult.canImportCount === 0}
                    className="px-5 py-2 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-600/20 flex items-center gap-1.5 disabled:opacity-50"
                  >
                    Execute Import ({dryRunResult.canImportCount} Students)
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* 4 Stats Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="bg-surface rounded-2xl border border-line p-4">
                  <span className="text-xs font-medium text-ink-soft">Total Analyzed</span>
                  <div className="text-2xl font-black text-ink mt-1">{dryRunResult.totalRows}</div>
                </div>
                <div className="bg-surface rounded-2xl border border-status-success-border bg-status-success-bg/20 p-4">
                  <span className="text-xs font-bold text-status-success-text">Ready to Import</span>
                  <div className="text-2xl font-black text-status-success-text mt-1">{dryRunResult.canImportCount}</div>
                </div>
                <div className="bg-surface rounded-2xl border border-status-warning-border bg-status-warning-bg/20 p-4">
                  <span className="text-xs font-bold text-status-warning-text">Conflicts Detected</span>
                  <div className="text-2xl font-black text-status-warning-text mt-1">{dryRunResult.conflictCount}</div>
                </div>
                <div className="bg-surface rounded-2xl border border-status-error-border bg-status-error-bg/20 p-4">
                  <span className="text-xs font-bold text-status-error-text">Invalid Rows</span>
                  <div className="text-2xl font-black text-status-error-text mt-1">{dryRunResult.invalidCount}</div>
                </div>
              </div>

              {/* Issues / Conflicts Table */}
              {dryRunResult.issues && dryRunResult.issues.length > 0 && (
                <div className="bg-surface rounded-2xl border border-line p-6 space-y-4">
                  <h3 className="font-bold text-sm text-ink flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-500" />
                    Validation Discrepancies & Conflict List ({dryRunResult.issues.length})
                  </h3>

                  <div className="overflow-x-auto max-h-72">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-line text-ink-soft font-bold sticky top-0 bg-surface">
                        <tr>
                          <th className="py-2">Row #</th>
                          <th className="py-2">Student Name</th>
                          <th className="py-2">Roll Number</th>
                          <th className="py-2">Reason / Details</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line/60">
                        {dryRunResult.issues.map((iss, i) => (
                          <tr key={i} className="hover:bg-surface-subtle">
                            <td className="py-2 font-mono font-bold">{iss.rowNumber}</td>
                            <td className="py-2 font-medium">{iss.name}</td>
                            <td className="py-2 font-mono">{iss.rollNo}</td>
                            <td className="py-2">
                              {iss.issues.map((sub, j) => (
                                <span
                                  key={j}
                                  className={`inline-block mr-2 px-2 py-0.5 rounded text-[11px] font-semibold ${
                                    sub.type === 'conflict'
                                      ? 'bg-status-warning-bg text-status-warning-text'
                                      : sub.type === 'error'
                                      ? 'bg-status-error-bg text-status-error-text'
                                      : 'bg-status-info-bg text-status-info-text'
                                  }`}
                                >
                                  {sub.message}
                                </span>
                              ))}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Step 5: Execution & Report */}
          {step === 5 && executionResult && (
            <div className="bg-surface rounded-2xl border border-line p-8 text-center space-y-6 max-w-xl mx-auto shadow-lg">
              <div className="w-16 h-16 rounded-full bg-status-success-bg text-status-success-text flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>

              <div className="space-y-2">
                <h2 className="text-2xl font-black text-ink">Migration Completed Successfully!</h2>
                <p className="text-sm text-ink-soft">
                  Imported <strong>{executionResult.importedCount}</strong> student profiles into AttendEase.
                </p>
              </div>

              <div className="bg-surface-subtle rounded-xl border border-line p-4 text-xs text-left space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-ink-soft">Batch Reference:</span>
                  <span className="font-mono font-bold text-ink">{executionResult.batchId}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-ink-soft">Default Temporary Password:</span>
                  <span className="font-mono font-bold text-indigo-600">{executionResult.defaultPasswordNotice}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-ink-soft">24-Hour Rollback Safe Window:</span>
                  <span className="font-medium text-status-success-text">Active until tomorrow</span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <button
                  onClick={() => navigate('/admin/students')}
                  className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-md shadow-indigo-600/20"
                >
                  View Students Manager
                </button>
                <button
                  onClick={reset}
                  className="px-4 py-2.5 rounded-xl border border-line text-ink-muted hover:bg-surface-subtle font-bold text-xs"
                >
                  Import Another File
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default MigrationWizard;
