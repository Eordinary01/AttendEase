// src/component/Admin/UploadEnrollments.jsx
// Redesigned with Academic Precision System (redesign/DESIGN.md & redesign/code.html)
// Bulk Student Enrollment Intake, CSV Schema Validation, and Roster Ingestion
import React, { useState, useRef } from "react";
import { 
  Upload, 
  FileText, 
  CheckCircle, 
  AlertCircle,
  Download,
  X,
  Info,
  ChevronRight,
  Building2,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ShieldCheck,
  Layers,
  Users,
  CheckCheck,
  GraduationCap,
} from "lucide-react";
import PricingModal from "../common/PricingModal";
import { useUpgradeModal } from "../../utils/billing";
import api from "../../utils/api";
import { logError } from "../../utils/logger";
import { useTheme } from "../../contexts/ThemeContexts";

const UploadEnrollments = () => {
  const { colors } = useTheme();
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStatus, setUploadStatus] = useState(null);
  const [uploadSummary, setUploadSummary] = useState(null);
  const [dragActive, setDragActive] = useState(false);

  // Tab State: "csv" | "admissions"
  const [activeTab, setActiveTab] = useState("csv");

  // Admissions Pipeline State
  const [stagingBatches, setStagingBatches] = useState([]);
  const [selectedBatchId, setSelectedBatchId] = useState("");
  const [selectedBatch, setSelectedBatch] = useState(null);
  const [batchLoading, setBatchLoading] = useState(false);
  const [batchSections, setBatchSections] = useState([]);
  const [allocationStrategy, setAllocationStrategy] = useState("waterfill"); // "waterfill" | "balanced" | "custom"
  const [allocations, setAllocations] = useState({});
  const [enrolling, setEnrolling] = useState(false);
  const [enrollResult, setEnrollResult] = useState(null);
  const [tenantInfo, setTenantInfo] = useState(null);

  const { modalProps, openUpgradeForError, setPlanCode } = useUpgradeModal();
  const fileInputRef = useRef();

  const requiredColumns = [
    "enrollmentNumber",
    "email",
    "firstName",
    "lastName",
    "section",
  ];

  const optionalColumns = [
    "parentName",
    "parentPhone",
    "parentEmail",
    "course",
    "branch",
    "semester",
    "admissionYear",
  ];

  React.useEffect(() => {
    fetchTenantInfo();
    fetchStagingBatches();
  }, []);

  const fetchTenantInfo = async () => {
    try {
      const response = await api.get("/auth/tenant-info");
      if (response.data.success) {
        const tenant = response.data.data?.tenant;
        setTenantInfo(tenant);
        setPlanCode(tenant?.subscription?.plan || null);
      }
    } catch (error) {
      logError("Fetch Tenant Info", error);
    }
  };

  const fetchStagingBatches = async () => {
    try {
      const res = await api.get("/admissions/staging-batches?status=staged");
      if (res.data?.success) {
        setStagingBatches(res.data.data || []);
      }
    } catch (err) {
      logError("Fetch Staging Batches", err);
    }
  };

  const computeAllocations = (applicants, sectionsList, strategy) => {
    if (!applicants.length || !sectionsList.length) return;

    const newAllocations = {};
    const sectionCapacities = sectionsList.map((s) => ({
      name: s.name,
      remaining: Math.max(0, (s.maxCapacity || 60) - (s.currentEnrollmentCount || 0)),
      assignedCount: 0,
    }));

    if (strategy === "balanced") {
      let secIndex = 0;
      applicants.forEach((app) => {
        const sec = sectionCapacities[secIndex % sectionCapacities.length];
        newAllocations[app.applicantId] = sec.name;
        sec.assignedCount += 1;
        secIndex += 1;
      });
    } else {
      // Default: Water-fill strategy
      let currentSecIdx = 0;
      applicants.forEach((app) => {
        while (
          currentSecIdx < sectionCapacities.length - 1 &&
          sectionCapacities[currentSecIdx].remaining <= sectionCapacities[currentSecIdx].assignedCount
        ) {
          currentSecIdx += 1;
        }
        const activeSec = sectionCapacities[currentSecIdx];
        newAllocations[app.applicantId] = activeSec.name;
        activeSec.assignedCount += 1;
      });
    }

    setAllocations(newAllocations);
  };

  const handleSelectBatch = async (batchId) => {
    setSelectedBatchId(batchId);
    setEnrollResult(null);
    if (!batchId) {
      setSelectedBatch(null);
      setBatchSections([]);
      setAllocations({});
      return;
    }

    try {
      setBatchLoading(true);
      const [batchRes, secRes] = await Promise.all([
        api.get(`/admissions/staging-batches/${batchId}`),
        api.get("/academic/sections"),
      ]);

      if (batchRes.data?.success) {
        const batch = batchRes.data.data;
        setSelectedBatch(batch);

        let matchedSecs = secRes.data?.sections || [];
        if (batch.courseId?._id || batch.courseId) {
          const cId = String(batch.courseId?._id || batch.courseId);
          matchedSecs = matchedSecs.filter((s) => String(s.courseId?._id || s.courseId) === cId);
        }

        if (matchedSecs.length === 0) {
          matchedSecs = [
            { name: "A", title: "Section A (General)", maxCapacity: 60, currentEnrollmentCount: 0, availableSeats: 60 },
            { name: "B", title: "Section B (General)", maxCapacity: 60, currentEnrollmentCount: 0, availableSeats: 60 },
          ];
        }

        setBatchSections(matchedSecs);
        computeAllocations(batch.applicants || [], matchedSecs, allocationStrategy);
      }
    } catch (err) {
      logError("Load Batch Details", err);
      setUploadStatus({ type: "error", message: err.response?.data?.message || "Failed to load staging batch details." });
    } finally {
      setBatchLoading(false);
    }
  };

  const handleStrategyChange = (newStrategy) => {
    setAllocationStrategy(newStrategy);
    if (selectedBatch && batchSections.length) {
      computeAllocations(selectedBatch.applicants || [], batchSections, newStrategy);
    }
  };

  const handleManualSectionOverride = (applicantId, newSection) => {
    setAllocations((prev) => ({
      ...prev,
      [applicantId]: newSection,
    }));
  };

  const handleExecuteEnrollment = async () => {
    if (!selectedBatchId || !selectedBatch) return;

    const allocationList = Object.entries(allocations).map(([applicantId, section]) => ({
      applicantId,
      section,
    }));

    if (allocationList.length === 0) {
      setUploadStatus({ type: "error", message: "No applicant allocations found to enroll." });
      return;
    }

    try {
      setEnrolling(true);
      setUploadStatus(null);
      const res = await api.post(`/admissions/staging-batches/${selectedBatchId}/execute-enrollment`, {
        allocations: allocationList,
      });

      if (res.data?.success) {
        setEnrollResult(res.data.data);
        fetchStagingBatches();
      }
    } catch (err) {
      logError("Execute Staged Enrollment", err);
      setUploadStatus({
        type: "error",
        message: err.response?.data?.message || "Failed to execute staged enrollment.",
      });
    } finally {
      setEnrolling(false);
    }
  };

  const validateFile = (selectedFile) => {
    if (!selectedFile) return false;
    
    const isValidType =
      selectedFile.type === "text/csv" || 
      selectedFile.name.toLowerCase().endsWith(".csv");
    const isValidSize = selectedFile.size <= 5 * 1024 * 1024; // 5MB

    if (!isValidType) {
      setUploadStatus({ type: "error", message: "Please upload a valid .CSV file format." });
      return false;
    }

    if (!isValidSize) {
      setUploadStatus({ type: "error", message: "File size exceeds the statutory limit of 5MB." });
      return false;
    }

    return true;
  };

  const handleFileChange = (selectedFile) => {
    if (!validateFile(selectedFile)) {
      setFile(null);
      return;
    }

    setFile(selectedFile);
    setUploadStatus(null);
    setUploadSummary(null);
  };

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    
    const droppedFile = e.dataTransfer.files[0];
    handleFileChange(droppedFile);
  };

  const handleUpload = async (e) => {
    e.preventDefault();

    if (!file) {
      setUploadStatus({ type: "error", message: "Please select or drop a valid CSV file." });
      return;
    }

    const formData = new FormData();
    formData.append("file", file);

    try {
      setLoading(true);
      setUploadProgress(0);
      setUploadStatus(null);

      const response = await api.post("/admin/upload-enrollments", formData, {
        onUploadProgress: (progressEvent) => {
          const percentCompleted = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          setUploadProgress(percentCompleted);
        },
      });

      if (response.data.success) {
        setUploadStatus({ type: "success", message: response.data.message || "Roster batch ingested successfully!" });
        setUploadSummary({
          total: response.data.totalProcessed || 0,
          success: response.data.successCount || 0,
          failed: response.data.errorCount || 0,
          errors: response.data.errors || [],
        });
        
        setFile(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
      } else {
        setUploadStatus({ type: "error", message: response.data.message || "Upload ingestion failed." });
      }
    } catch (error) {
      logError("Upload Enrollments", error);
      if (!openUpgradeForError(error)) {
        setUploadStatus({ 
          type: "error", 
          message: error.response?.data?.message || "Unexpected server error during CSV intake.",
        });
      }
    } finally {
      setLoading(false);
      setUploadProgress(0);
    }
  };

  const downloadSample = () => {
    const headers = [...requiredColumns, ...optionalColumns].join(",");
    const sampleRow = "EN001245,student@example.com,John,Doe,A,Mary Doe,+919876543210,mary.doe@example.com,Bachelor of Technology,CSE,1,2026";
    const content = `\uFEFF${headers}\n${sampleRow}`;
    
    const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "sample_student_enrollments.csv";
    a.click();
    window.URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-4xl space-y-6 font-sans antialiased text-slate-800">
      {/* 1. Header Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-1">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Bulk Student Enrollment Intake
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Batch intake and roster provisioning for {tenantInfo?.name || "your institution"}
          </p>
        </div>

        <button
          onClick={downloadSample}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold shadow-xs transition-all self-start sm:self-auto"
        >
          <Download className="w-3.5 h-3.5 text-primary" />
          <span>Download Sample CSV</span>
        </button>
      </div>

      {activeTab === "csv" && (
        <>
          {/* 2. Schema Specification Card */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-primary-soft border border-primary/20 flex items-center justify-center text-primary">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">CSV Header Specification</h3>
              <p className="text-xs text-slate-500">Ensure column headers match exactly to enable automated schema parsing</p>
            </div>
          </div>
          <span className="text-[11px] font-mono font-bold text-primary-dark bg-primary-soft px-2.5 py-0.5 rounded border border-primary/20">
            UTF-8 Encoded
          </span>
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1.5 font-mono">
              Mandatory Fields:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {requiredColumns.map((col) => (
                <span
                  key={col}
                  className="font-mono text-xs font-semibold px-2.5 py-1 rounded-lg bg-primary-soft text-primary-dark border border-primary/20"
                >
                  {col} *
                </span>
              ))}
            </div>
          </div>

          <div>
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1.5 font-mono">
              Optional Metadata Fields:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {optionalColumns.map((col) => (
                <span
                  key={col}
                  className="font-mono text-xs font-medium px-2 py-1 rounded-lg bg-slate-100 text-slate-600 border border-slate-200"
                >
                  {col}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 3. Drag & Drop Upload Zone */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 space-y-4">
        <form onSubmit={handleUpload} className="space-y-4">
          <div
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-all ${
              dragActive
                ? "border-primary bg-primary-soft/40 scale-[1.01]"
                : file
                ? "border-emerald-500 bg-emerald-50/20"
                : "border-slate-300 hover:border-primary/40 hover:bg-slate-50/60"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => handleFileChange(e.target.files[0])}
              className="hidden"
            />

            <div className="flex flex-col items-center justify-center space-y-2">
              <div
                className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-colors ${
                  file ? "bg-emerald-100 text-emerald-700" : "bg-primary-soft text-primary"
                }`}
              >
                <Upload className="w-6 h-6" />
              </div>

              {file ? (
                <div>
                  <p className="text-sm font-bold text-slate-900">{file.name}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {(file.size / 1024).toFixed(1)} KB • Ready for intake processing
                  </p>
                </div>
              ) : (
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    Click to select CSV roster, or drag and drop file here
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Standard comma-separated format up to 5MB
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Upload Progress Bar */}
          {loading && uploadProgress > 0 && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-mono">
                <span className="text-slate-600 font-semibold">Streaming Records...</span>
                <span className="font-bold text-primary">{uploadProgress}%</span>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                <div
                  className="bg-primary h-full rounded-full transition-all duration-300"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-3 pt-2">
            {file && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setFile(null);
                  if (fileInputRef.current) fileInputRef.current.value = "";
                }}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition"
              >
                Clear Selection
              </button>
            )}

            <button
              type="submit"
              disabled={!file || loading}
              className="px-5 py-2.5 bg-primary hover:bg-primary-dark text-white rounded-xl text-xs font-semibold shadow-xs transition disabled:opacity-50 inline-flex items-center gap-2"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Processing Intake Batch...</span>
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4" />
                  <span>Start Roster Ingestion</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* 4. Status Notification */}
      {uploadStatus && (
        <div
          className={`p-4 rounded-2xl border text-xs flex items-start gap-3 ${
            uploadStatus.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {uploadStatus.type === "success" ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          )}
          <div className="flex-1">
            <h4 className="font-bold text-sm">
              {uploadStatus.type === "success" ? "Ingestion Completed" : "Intake Error"}
            </h4>
            <p className="mt-0.5 leading-relaxed">{uploadStatus.message}</p>
          </div>
        </div>
      )}

      {/* 5. Summary KPI Breakdown */}
      {uploadSummary && (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 space-y-4">
          <h3 className="text-base font-bold text-slate-900">Intake Audit Summary</h3>

          <div className="grid grid-cols-3 gap-3">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block font-mono">
                Total Rows
              </span>
              <span className="text-2xl font-black text-slate-900 font-sans mt-1 block">
                {uploadSummary.total}
              </span>
            </div>

            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200">
              <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider block font-mono">
                Ingested
              </span>
              <span className="text-2xl font-black text-emerald-700 font-sans mt-1 block">
                {uploadSummary.success}
              </span>
            </div>

            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200">
              <span className="text-[11px] font-bold text-rose-700 uppercase tracking-wider block font-mono">
                Errors / Skipped
              </span>
              <span className="text-2xl font-black text-rose-700 font-sans mt-1 block">
                {uploadSummary.failed}
              </span>
            </div>
          </div>

          {/* Errors list if any */}
          {uploadSummary.errors?.length > 0 && (
            <div className="space-y-2 pt-2">
              <span className="text-xs font-bold text-slate-700 block">Row-Level Ingestion Warnings:</span>
              <div className="max-h-48 overflow-y-auto space-y-1.5 p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs font-mono">
                {uploadSummary.errors.map((err, idx) => (
                  <div key={idx} className="text-rose-600 flex items-start gap-1.5">
                    <span>•</span>
                    <span>{typeof err === "string" ? err : JSON.stringify(err)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

              </>
      )}

      {/* Admissions Pipeline Ingestion Tab */}
      {activeTab === "admissions" && (
        <div className="space-y-6">
          {/* Batch Selector Card */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-primary-soft border border-primary/20 flex items-center justify-center text-primary">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Direct Admissions Ingestion Pipeline</h3>
                  <p className="text-xs text-slate-500">
                    Ingest verified applicant merit lists without Excel export or manual manipulation
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-mono font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded border border-emerald-200">
                Tamper-Proof Ingestion
              </span>
            </div>

            {stagingBatches.length === 0 ? (
              <div className="py-8 text-center text-slate-500 space-y-2">
                <Layers className="w-8 h-8 mx-auto text-slate-300" />
                <p className="text-sm font-semibold text-slate-800">No Staged Admissions Batches Waiting</p>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  When the Admissions committee approves a merit list and clicks <em>"Stage Batch for Enrollment"</em> in Admissions Intake, the batch appears here automatically for Registrar section allocation.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1.5 uppercase font-mono tracking-wider">
                    Select Staged Admissions Batch:
                  </label>
                  <select
                    value={selectedBatchId}
                    onChange={(e) => handleSelectBatch(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-primary transition font-medium"
                  >
                    <option value="">-- Choose a staged intake batch to review and allocate --</option>
                    {stagingBatches.map((b) => (
                      <option key={b._id} value={b._id}>
                        {b.batchNumber} • {b.title} ({b.applicantsCount} applicants) — {b.courseId?.name || "All Programs"}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* Staged Batch Details & Section Allocation */}
          {batchLoading && (
            <div className="p-8 bg-white rounded-2xl border border-slate-200 text-center text-slate-500 flex items-center justify-center gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-primary" />
              <span className="text-sm font-medium">Loading batch applicants and live section capacities...</span>
            </div>
          )}

          {selectedBatch && !batchLoading && !enrollResult && (
            <div className="space-y-6">
              {/* Batch Metadata & Allocation Strategy */}
              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-primary bg-primary-soft px-2.5 py-0.5 rounded border border-primary/20">
                        {selectedBatch.batchNumber}
                      </span>
                      <h4 className="text-base font-bold text-slate-900">{selectedBatch.title}</h4>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Program: <strong>{selectedBatch.courseId?.name || "All Degree Programs"}</strong> • Sem {selectedBatch.semester} • Term {selectedBatch.academicYear} • Staged by {selectedBatch.stagedBy?.name || "Admissions"}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-600">Allocation Strategy:</span>
                    <select
                      value={allocationStrategy}
                      onChange={(e) => handleStrategyChange(e.target.value)}
                      className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg font-semibold text-slate-800 focus:outline-none focus:border-primary"
                    >
                      <option value="waterfill">Water-Fill (Fill Section A, then B)</option>
                      <option value="balanced">Balanced (Even Distribution)</option>
                      <option value="custom">Custom (Manual Roster Assignment)</option>
                    </select>
                  </div>
                </div>

                {/* Section Seat Occupancy Preview */}
                <div>
                  <span className="text-xs font-bold text-slate-700 block mb-2 uppercase font-mono tracking-wider">
                    Target Section Capacity Meters:
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                    {batchSections.map((sec) => {
                      const capacity = sec.maxCapacity || 60;
                      const existing = sec.currentEnrollmentCount || 0;
                      const stagedForSec = Object.values(allocations).filter((s) => s === sec.name).length;
                      const totalAfterEnroll = existing + stagedForSec;
                      const pct = Math.min(100, Math.round((totalAfterEnroll / capacity) * 100));
                      const isOver = totalAfterEnroll > capacity;

                      return (
                        <div
                          key={sec.name}
                          className={`p-3.5 rounded-xl border transition ${
                            isOver
                              ? "bg-rose-50/50 border-rose-300"
                              : "bg-slate-50 border-slate-200"
                          }`}
                        >
                          <div className="flex items-center justify-between text-xs font-bold mb-1">
                            <span className="font-mono text-slate-900">Section {sec.name}</span>
                            <span className={isOver ? "text-rose-600" : "text-slate-600"}>
                              {totalAfterEnroll} / {capacity} Seats
                            </span>
                          </div>
                          <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden mb-1.5">
                            <div
                              className={`h-2 rounded-full transition-all ${
                                isOver ? "bg-rose-500" : pct >= 80 ? "bg-amber-500" : "bg-emerald-500"
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <div className="flex justify-between text-[11px] text-slate-500">
                            <span>+{stagedForSec} new from batch</span>
                            <span>{Math.max(0, capacity - totalAfterEnroll)} left</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

                {/* Applicants Manifest Table */}
                <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
                <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-primary" />
                    <span className="text-sm font-bold text-slate-900">
                      Applicants Manifest ({selectedBatch.applicants?.length || 0})
                    </span>
                  </div>
                  <span className="text-xs text-slate-500">
                    Dual email provisioning active: Institutional address + Personal activation delivery
                  </span>
                </div>

                <div className="overflow-x-auto max-h-80 overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 font-mono uppercase text-slate-500 sticky top-0">
                      <tr>
                        <th className="py-2.5 px-3">App #</th>
                        <th className="py-2.5 px-3">Student Name</th>
                        <th className="py-2.5 px-3">Personal Email</th>
                        <th className="py-2.5 px-3">Branch</th>
                        <th className="py-2.5 px-3">Merit Score</th>
                        <th className="py-2.5 px-3">Assigned Section</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedBatch.applicants?.map((app) => (
                        <tr key={app.applicantId} className="hover:bg-slate-50/60 transition">
                          <td className="py-2.5 px-3 font-mono font-bold text-primary">
                            {app.applicationNumber}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-slate-900">
                            {app.name}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600 font-mono text-[11px]">
                            {app.email}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">
                            {app.branch || "General"}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-bold text-slate-800">
                            {app.meritScore ? `${app.meritScore}%` : "—"}
                          </td>
                          <td className="py-2.5 px-3">
                            <select
                              value={allocations[app.applicantId] || "A"}
                              onChange={(e) => handleManualSectionOverride(app.applicantId, e.target.value)}
                              className="px-2 py-1 bg-white border border-slate-200 rounded font-mono font-bold text-slate-800 focus:outline-none focus:border-primary text-xs"
                            >
                              {batchSections.map((s) => (
                                <option key={s.name} value={s.name}>
                                  Section {s.name}
                                </option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="p-4 bg-slate-50/60 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
                  <div className="text-xs text-slate-500">
                    Executing enrollment locks the batch, generates official student profiles, and provisions institutional Google/M365 email accounts.
                  </div>
                  <button
                    type="button"
                    onClick={handleExecuteEnrollment}
                    disabled={enrolling}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {enrolling ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Enrolling & Provisioning...</span>
                      </>
                    ) : (
                      <>
                        <CheckCheck className="w-4 h-4" />
                        <span>Confirm Enrollment & Provision Campus Identities</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Enrollment Success Summary */}
          {enrollResult && (
            <div className="bg-white rounded-2xl border border-emerald-200 shadow-sm p-6 space-y-4">
              <div className="flex items-center gap-3 text-emerald-700">
                <div className="w-10 h-10 rounded-2xl bg-emerald-100 flex items-center justify-center">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    Staged Enrollment & Dual Identity Provisioning Completed!
                  </h3>
                  <p className="text-xs text-emerald-700 font-medium">
                    Batch {enrollResult.batchNumber} has been converted into active student rosters.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block font-mono">
                    Students Enrolled
                  </span>
                  <span className="text-2xl font-black text-slate-900 mt-1 block">
                    {enrollResult.enrolledCount}
                  </span>
                </div>

                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200">
                  <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider block font-mono">
                    Campus Accounts Provisioned
                  </span>
                  <span className="text-2xl font-black text-emerald-700 mt-1 block">
                    {enrollResult.enrolledCount}
                  </span>
                </div>

                <div className="p-4 rounded-xl bg-primary-soft border border-primary/20">
                  <span className="text-[11px] font-bold text-primary-dark uppercase tracking-wider block font-mono">
                    Directory Mode
                  </span>
                  <span className="text-lg font-bold text-primary-dark mt-1 block capitalize">
                    {tenantInfo?.identityProvider?.provider || "Simulated"}
                  </span>
                </div>
              </div>

              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-600 space-y-1">
                <p>
                  <strong>Dual Email Verification:</strong> Students can log in using their newly minted institutional email address (or roll number), while activation instructions and password setup links were dispatched to their registered personal email.
                </p>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setEnrollResult(null);
                    setSelectedBatch(null);
                    setSelectedBatchId("");
                  }}
                  className="px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold hover:bg-slate-800 transition"
                >
                  Process Another Batch
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Pricing Upgrade Modal */}
      <PricingModal {...modalProps} />
    </div>
  );
};

export default UploadEnrollments;
