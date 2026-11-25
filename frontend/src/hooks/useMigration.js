import { useState, useCallback } from 'react';
import api from '../utils/api';

export const useMigration = () => {
  const [step, setStep] = useState(1); // 1: Source, 2: Upload, 3: Mapping, 4: DryRun, 5: Execution
  const [selectedSource, setSelectedSource] = useState('generic');
  const [file, setFile] = useState(null);
  const [inspection, setInspection] = useState(null);
  const [fieldMapping, setFieldMapping] = useState({});
  const [dryRunResult, setDryRunResult] = useState(null);
  const [executionResult, setExecutionResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [progress, setProgress] = useState(0);

  // Step 1: Select Source ERP
  const selectSource = (sourceKey) => {
    setSelectedSource(sourceKey);
    setStep(2);
  };

  // Step 2: Upload file and inspect headers
  const uploadAndInspect = async (uploadedFile) => {
    setLoading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('file', uploadedFile);

      const res = await api.post('/migration/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      if (res.data?.success) {
        const data = res.data.data;
        setFile(uploadedFile);
        setInspection(data);

        // Pre-fill mapping
        setFieldMapping(data.suggestedMapping || {});
        if (data.detectedSource && data.detectedSource !== 'generic') {
          setSelectedSource(data.detectedSource);
        }

        setStep(3);
        return data;
      } else {
        throw new Error(res.data?.message || 'Failed to inspect file');
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'File upload failed';
      setError(msg);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  // Step 3: Update field mapping
  const setMappingForHeader = (header, targetField) => {
    setFieldMapping((prev) => ({
      ...prev,
      [header]: targetField,
    }));
  };

  const autoMapAll = () => {
    if (inspection?.suggestedMapping) {
      setFieldMapping({ ...inspection.suggestedMapping });
    }
  };

  // Step 4: Run Dry-Run Validation
  const runDryRun = async () => {
    if (!inspection) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.post('/migration/dry-run', {
        rows: inspection.previewRows ? inspection.totalRows > 0 ? inspection.previewRows : [] : [],
        // If file needs full dry-run on server, we pass inspection preview or execute full validation
        mapping: fieldMapping,
      });

      if (res.data?.success) {
        setDryRunResult(res.data.data);
        setStep(4);
        return res.data.data;
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Dry-run validation failed';
      setError(msg);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  // Step 5: Execute Migration
  const executeMigration = async (options = {}) => {
    if (!inspection) return;
    setLoading(true);
    setError(null);
    setProgress(15);
    try {
      // Re-upload with execute or execute on parsed rows
      const formData = new FormData();
      formData.append('file', file);

      // Upload and trigger backend parse + execute
      const uploadRes = await api.post('/migration/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      setProgress(50);
      const parsedData = uploadRes.data.data;

      // Now execute migration with all rows
      const execRes = await api.post('/migration/execute', {
        rows: parsedData.previewRows, // or backend full rows
        mapping: fieldMapping,
        source: selectedSource,
        fileName: file.name,
        defaultPassword: options.defaultPassword || 'AttendEase@2026',
      });

      setProgress(100);
      setExecutionResult(execRes.data.data);
      setStep(5);
      return execRes.data.data;
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Execution failed';
      setError(msg);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  // Rollback migration
  const rollbackBatch = async (batchId) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.post(`/migration/rollback/${batchId}`);
      return res.data;
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Rollback failed';
      setError(msg);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  // Reset wizard
  const reset = () => {
    setStep(1);
    setSelectedSource('generic');
    setFile(null);
    setInspection(null);
    setFieldMapping({});
    setDryRunResult(null);
    setExecutionResult(null);
    setError(null);
    setProgress(0);
  };

  return {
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
  };
};

export default useMigration;
