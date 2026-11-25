import React, { useState, useEffect } from 'react';
import {
  Globe,
  Save,
  Plus,
  Trash2,
  ExternalLink,
  Loader2,
  CheckCircle2,
  Sparkles,
  GraduationCap,
  Building2,
  Phone,
  Mail,
  MapPin,
} from 'lucide-react';
import api from '../../utils/api';
import Card from '../common/ui/Card';
import Button from '../common/ui/Button';
import Input from '../common/ui/Input';
import Badge from '../common/ui/Badge';
import { useToast } from '../../contexts/ToastContext';

export default function TenantLandingPageBuilder() {
  const { success: toastSuccess, error: toastError } = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [subdomain, setSubdomain] = useState('');

  const [form, setForm] = useState({
    enabled: true,
    heroTitle: '',
    heroSubtitle: '',
    aboutHtml: '',
    admissionsOpen: true,
    admissionsNotice: '',
    contactPhone: '',
    contactEmail: '',
    campusAddress: '',
    programsOffered: [],
    highlights: [],
  });

  const [newProgram, setNewProgram] = useState({
    title: '',
    degree: 'Undergraduate',
    duration: '4 Years',
    seats: 60,
    eligibility: '',
  });

  const [newHighlight, setNewHighlight] = useState({
    title: '',
    description: '',
  });

  useEffect(() => {
    const fetchConfig = async () => {
      try {
        setLoading(true);
        const res = await api.get('/tenant/info');
        if (res.data?.success) {
          const tenant = res.data.data;
          setSubdomain(tenant.subdomain || '');
          const cfg = tenant.landingPageConfig || {};
          setForm({
            enabled: cfg.enabled !== false,
            heroTitle: cfg.heroTitle || `Welcome to ${tenant.branding?.institutionName || tenant.name}`,
            heroSubtitle: cfg.heroSubtitle || 'Empowering students through academic innovation, research, and character.',
            aboutHtml: cfg.aboutHtml || `${tenant.name} is a premier educational institution committed to comprehensive student growth.`,
            admissionsOpen: cfg.admissionsOpen !== false,
            admissionsNotice: cfg.admissionsNotice || 'Applications for the upcoming Academic Year are now open. Apply online.',
            contactPhone: cfg.contactPhone || tenant.contact?.phone || '',
            contactEmail: cfg.contactEmail || tenant.contact?.email || '',
            campusAddress: cfg.campusAddress || tenant.contact?.address || '',
            programsOffered: cfg.programsOffered || [
              { title: 'B.Tech in Computer Science', degree: 'Undergraduate', duration: '4 Years', seats: 120, eligibility: '10+2 with Physics & Math' },
              { title: 'Master of Business Administration', degree: 'Postgraduate', duration: '2 Years', seats: 60, eligibility: 'Graduation with 50%+' },
            ],
            highlights: cfg.highlights || [
              { title: 'NAAC Accredited', description: 'Recognized for teaching-learning and research compliance' },
              { title: 'Digital Smart Library', description: 'Instant QR copy checkout and e-journal subscriptions' },
            ],
          });
        }
      } catch (err) {
        toastError(err.response?.data?.message || 'Failed to load landing page settings');
      } finally {
        setLoading(false);
      }
    };

    fetchConfig();
  }, [toastError]);

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      const res = await api.put('/tenant/landing-page-config', { ...form, subdomain });
      if (res.data?.success) {
        toastSuccess('Public website configuration updated successfully!');
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to save configuration');
    } finally {
      setSaving(false);
    }
  };

  const addProgram = () => {
    if (!newProgram.title) {
      toastError('Program title is required');
      return;
    }
    setForm((prev) => ({
      ...prev,
      programsOffered: [...prev.programsOffered, { ...newProgram }],
    }));
    setNewProgram({
      title: '',
      degree: 'Undergraduate',
      duration: '4 Years',
      seats: 60,
      eligibility: '',
    });
  };

  const removeProgram = (index) => {
    setForm((prev) => ({
      ...prev,
      programsOffered: prev.programsOffered.filter((_, i) => i !== index),
    }));
  };

  const addHighlight = () => {
    if (!newHighlight.title) {
      toastError('Highlight title is required');
      return;
    }
    setForm((prev) => ({
      ...prev,
      highlights: [...prev.highlights, { ...newHighlight }],
    }));
    setNewHighlight({ title: '', description: '' });
  };

  const removeHighlight = (index) => {
    setForm((prev) => ({
      ...prev,
      highlights: prev.highlights.filter((_, i) => i !== index),
    }));
  };

  if (loading) {
    return (
      <div className="p-8 flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-primary animate-spin" />
      </div>
    );
  }

  const previewUrl = `/portal/${subdomain}`;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-r from-slate-900 to-slate-800 p-6 rounded-2xl text-white">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Globe className="w-5 h-5 text-emerald-400" />
            <h2 className="text-xl font-bold">Public Institution Website & Admissions CMS</h2>
          </div>
          <p className="text-xs text-slate-300">
            Customize the public landing page prospective students and visitors see when accessing your institution.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <a
            href={`${previewUrl}?canvas=1`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-md transition-all hover:scale-105 active:scale-95"
            title="Launch Visual No-Code Canvas Studio"
          >
            <Sparkles className="w-3.5 h-3.5" /> Launch In-Place Visual Studio
          </a>
          <a
            href={previewUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white transition-all"
          >
            <ExternalLink className="w-3.5 h-3.5" /> Preview Public Portal
          </a>
          <Button
            onClick={handleSave}
            disabled={saving}
            className="bg-slate-700 hover:bg-slate-600 text-white font-bold text-xs flex items-center gap-1.5"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Save Changes
          </Button>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Basic CMS Settings */}
        <Card className="p-6 space-y-4">
          <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-600" /> Hero & Institutional Overview
          </h3>

          <div className="flex items-center gap-3 pb-2">
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                className="sr-only peer"
                checked={form.enabled}
                onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
              />
              <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
            </label>
            <span className="text-xs font-bold text-slate-700">
              Enable Custom Public Website for this Institution
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label="Hero Headline *"
              value={form.heroTitle}
              onChange={(e) => setForm({ ...form, heroTitle: e.target.value })}
              placeholder="e.g. Welcome to Apex Institute of Technology"
              required
            />
            <Input
              label="Hero Tagline / Subtitle"
              value={form.heroSubtitle}
              onChange={(e) => setForm({ ...form, heroSubtitle: e.target.value })}
              placeholder="e.g. Nurturing future engineering leaders..."
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              About Our Institution Narrative
            </label>
            <textarea
              className="w-full text-sm border border-slate-300 rounded-lg p-3 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
              rows="3"
              value={form.aboutHtml}
              onChange={(e) => setForm({ ...form, aboutHtml: e.target.value })}
              placeholder="Detail your institution history, mission, accreditation, and ethos..."
            />
          </div>
        </Card>

        {/* Admissions Intake Settings */}
        <Card className="p-6 space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-blue-600" /> Admissions Intake Banner & Status
            </h3>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                className="sr-only peer"
                checked={form.admissionsOpen}
                onChange={(e) => setForm({ ...form, admissionsOpen: e.target.checked })}
              />
              <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
              <span className="ml-2 text-xs font-bold text-slate-700">Admissions Currently Open</span>
            </label>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Admission Notice Announcement Text
            </label>
            <textarea
              className="w-full text-sm border border-slate-300 rounded-lg p-3 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
              rows="2"
              value={form.admissionsNotice}
              onChange={(e) => setForm({ ...form, admissionsNotice: e.target.value })}
              placeholder="e.g. Applications for Academic Year 2026-27 are now open. Apply online through our official intake portal."
            />
          </div>
        </Card>

        {/* Academic Programs Manager */}
        <Card className="p-6 space-y-4">
          <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
            <GraduationCap className="w-4 h-4 text-purple-600" /> Academic Programs Offered
          </h3>

          <div className="space-y-3">
            {form.programsOffered.map((prog, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between p-3.5 bg-slate-50 border border-slate-200 rounded-xl"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-slate-900">{prog.title}</span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-200 text-slate-700">
                      {prog.degree} &bull; {prog.duration}
                    </span>
                    <span className="text-[11px] font-semibold text-emerald-700">
                      {prog.seats} Seats
                    </span>
                  </div>
                  {prog.eligibility && (
                    <p className="text-xs text-slate-500">Eligibility: {prog.eligibility}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => removeProgram(idx)}
                  className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          {/* Add Program Form */}
          <div className="p-4 bg-slate-100/60 rounded-xl border border-slate-200 space-y-3">
            <h4 className="text-xs font-bold text-slate-700">Add Academic Program</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              <Input
                label="Program Title"
                placeholder="e.g. B.Tech in CSE"
                value={newProgram.title}
                onChange={(e) => setNewProgram({ ...newProgram, title: e.target.value })}
              />
              <Input
                label="Degree Level"
                placeholder="Undergraduate"
                value={newProgram.degree}
                onChange={(e) => setNewProgram({ ...newProgram, degree: e.target.value })}
              />
              <Input
                label="Duration"
                placeholder="4 Years"
                value={newProgram.duration}
                onChange={(e) => setNewProgram({ ...newProgram, duration: e.target.value })}
              />
              <Input
                label="Total Seats"
                type="number"
                placeholder="60"
                value={newProgram.seats}
                onChange={(e) => setNewProgram({ ...newProgram, seats: parseInt(e.target.value, 10) || 60 })}
              />
            </div>
            <Input
              label="Eligibility Criteria"
              placeholder="10+2 with Physics and Mathematics"
              value={newProgram.eligibility}
              onChange={(e) => setNewProgram({ ...newProgram, eligibility: e.target.value })}
            />
            <Button
              type="button"
              onClick={addProgram}
              variant="outline"
              size="sm"
              className="text-xs font-bold flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Add Program
            </Button>
          </div>
        </Card>

        {/* Campus Contact Information */}
        <Card className="p-6 space-y-4">
          <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
            <MapPin className="w-4 h-4 text-red-500" /> Public Contact & Campus Location
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              label="Admissions Phone"
              placeholder="+91 (0) 11 2345 6789"
              value={form.contactPhone}
              onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
            />
            <Input
              label="Admissions Email"
              placeholder="admissions@apex.edu"
              value={form.contactEmail}
              onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
            />
            <Input
              label="Campus Address"
              placeholder="Sector 62, Institutional Area, Noida"
              value={form.campusAddress}
              onChange={(e) => setForm({ ...form, campusAddress: e.target.value })}
            />
          </div>
        </Card>

        <div className="flex justify-end pt-2">
          <Button
            type="submit"
            disabled={saving}
            className="font-bold flex items-center gap-2 px-6"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Save & Publish Website
          </Button>
        </div>
      </form>
    </div>
  );
}

