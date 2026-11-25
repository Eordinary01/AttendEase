import React, { useState, useRef, useEffect } from 'react';
import { useConfirm } from '../../contexts/ConfirmContext';
import {
  MoveUp,
  MoveDown,
  Settings,
  Eye,
  EyeOff,
  Trash2,
  Plus,
  X,
  Upload,
  Image as ImageIcon,
  Check,
  Monitor,
  Tablet,
  Smartphone,
  Palette,
  Sparkles,
  Save,
  RotateCcw,
  Sliders,
  Award,
  BookOpen,
  Cpu,
  Users,
  ShieldCheck,
  Building2,
  CalendarDays,
  Clock,
  ArrowRight,
  ChevronDown,
  HelpCircle,
  Layers,
  FileText,
  MessageSquare,
  BarChart3,
  Quote,
} from 'lucide-react';
import api from '../../utils/api';

/**
 * Universal Asset URL Resolver: Ensures relative paths (e.g. /uploads/...)
 * resolve cleanly to the active backend instance (port 8011) across dev/prod/subdomains.
 */
export function resolveAssetUrl(url) {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }
  let base = '';
  if (typeof window !== 'undefined' && window.location) {
    const { protocol, hostname } = window.location;
    base = `${protocol}//${hostname}:8011`;
  } else {
    base = 'http://localhost:8011';
  }
  return `${base}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
}

/**
 * 6 High-Resolution Curated Collegiate Photography Presets
 */
export const CURATED_CAMPUS_PRESETS = [
  {
    id: 'quad',
    name: 'Historic Academic Quad & Cloisters',
    url: 'https://images.unsplash.com/photo-1541829070764-84a7d30dd3f3?auto=format&fit=crop&w=1600&q=80',
    category: 'Architecture',
  },
  {
    id: 'robotics',
    name: 'Advanced Quantum & Robotics Laboratory',
    url: 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?auto=format&fit=crop&w=1600&q=80',
    category: 'Research',
  },
  {
    id: 'library',
    name: 'Grand Central Digital Library',
    url: 'https://images.unsplash.com/photo-1521587760476-6c12a4b040da?auto=format&fit=crop&w=1600&q=80',
    category: 'Library',
  },
  {
    id: 'amphitheater',
    name: 'Sunlit Campus Amphitheater & Lawns',
    url: 'https://images.unsplash.com/photo-1562774053-701939374585?auto=format&fit=crop&w=1600&q=80',
    category: 'Campus Life',
  },
  {
    id: 'convocation',
    name: 'Graduation & Convocation Hall',
    url: 'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?auto=format&fit=crop&w=1600&q=80',
    category: 'Ceremony',
  },
  {
    id: 'atrium',
    name: 'Modern Glass Innovation Atrium',
    url: 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1600&q=80',
    category: 'Innovation',
  },
];

/**
 * Default Section Sequence Order
 */
export const DEFAULT_SECTION_ORDER = [
  'hero',
  'about',
  'programs',
  'highlights',
  'colloquiums',
  'admissions',
  'contact',
];

/**
 * Default Institutional Standing Dossier
 */
export const DEFAULT_INSTITUTIONAL_STANDING = {
  verifiedTag: 'OFFICIAL',
  title: 'Institutional Standing',
  subtitle: 'NAAC A++ • NIRF Band 100',
  metrics: [
    { id: 'placement', label: 'Placement Rate', value: '98.4%', subtext: '₹8.6L Avg / ₹42L Max' },
    { id: 'patents', label: 'Research Patents', value: '140+', subtext: 'Scopus & IEEE Citations' },
    { id: 'mentorship', label: 'Faculty Mentorship', value: '1:14', subtext: 'Scholar-Faculty Ratio' },
    { id: 'degrees', label: 'Active Degrees', value: '4+', subtext: 'Undergrad & Graduate' },
  ],
  quadImage: {
    url: 'https://images.unsplash.com/photo-1541829070764-84a7d30dd3f3?auto=format&fit=crop&w=800&q=80',
    caption: 'Central Quad & Advanced Research Hall',
    subCaption: '140-Acre Wi-Fi Smart Campus',
  },
  trustBadge: {
    text: 'Zero-Proxy Biometric Campus',
    subtext: 'Powered by AttendEase',
  },
};

/**
 * Pre-configured Block Templates for Instant No-Code Additions
 */
export const TEMPLATE_BLOCKS = [
  {
    id: 'bento',
    name: 'Feature Bento & Strength Grid',
    icon: Layers,
    description: '3 or 4 cards with customized icons, titles, and descriptions.',
    defaultData: {
      badge: 'Campus Distinction',
      title: 'State-of-the-Art Research Centers & Labs',
      subtitle: 'Interdisciplinary incubation facilities accelerating breakthroughs in deep tech, aerospace, and robotics.',
      cards: [
        { title: 'AI & Autonomous Robotics Core', description: 'NVIDIA DGX compute cluster and autonomous UAV flight corridors.', icon: 'Cpu' },
        { title: 'Clean Energy & Microgrid Center', description: 'Solar telemetry testbeds and smart energy battery storage benches.', icon: 'Sparkles' },
        { title: 'Global Incubation & Venture Hub', description: 'Seed capital, patent attorney advisory, and venture capitalist pitch days.', icon: 'Award' },
      ],
      styles: { bgMode: 'light', overlayOpacity: 0 },
    },
  },
  {
    id: 'split',
    name: 'Media + Narrative Split',
    icon: FileText,
    description: 'Full-bleed imagery on one side with editorial copy, checklist, and CTA.',
    defaultData: {
      badge: 'Faculty Excellence',
      title: 'Mentorship Under World-Class Researchers',
      subtitle: 'Our faculty members hold doctorates from premier global institutions and lead funded research labs.',
      paragraphs: [
        'Every student is paired with a dedicated faculty mentor from day one, guiding their coursework, thesis publications, and industrial placements.',
      ],
      checklist: [
        '1:14 Faculty-to-Student Mentorship Ratio',
        'Direct Undergraduate Participation in Funded Research Projects',
        'Sponsored Travel Grants for International IEEE/ACM Conferences',
      ],
      imageUrl: 'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?auto=format&fit=crop&w=1000&q=80',
      imagePosition: 'right',
      ctaText: 'Meet Our Faculty Chairs',
      ctaLink: '#contact',
      styles: { bgMode: 'light', overlayOpacity: 0 },
    },
  },
  {
    id: 'stat_strip',
    name: 'Statistics Counter Strip',
    icon: BarChart3,
    description: 'Prominent row of 4 institutional metrics and achievement numbers.',
    defaultData: {
      badge: 'Institutional Impact',
      title: 'Proven Academic & Career Trajectory',
      stats: [
        { value: '25,000+', label: 'Distinguished Global Alumni', subtext: 'In 48+ Countries' },
        { value: '98.4%', label: 'Placement Conversion', subtext: 'Top Tier Recruiters' },
        { value: '₹14.8 Cr', label: 'Funded Research Grants', subtext: 'ISRO, DST, AICTE' },
        { value: '140+', label: 'Patents Published & Granted', subtext: 'Intellectual Property' },
      ],
      styles: { bgMode: 'light', overlayOpacity: 0 },
    },
  },
  {
    id: 'banner',
    name: 'Call-to-Action / Notice Banner',
    icon: Sparkles,
    description: 'Full-width visual banner with atmospheric backdrop and action buttons.',
    defaultData: {
      badge: 'Admissions Fast-Track',
      title: 'Applications for 2026-27 Intake Are Closing Soon',
      subtitle: 'Reserve your examination slot or apply via national entrance ranks before the statutory deadline.',
      primaryCtaText: 'Begin Online Application',
      secondaryCtaText: 'Download Prospectus',
      styles: {
        backgroundImage: 'https://images.unsplash.com/photo-1562774053-701939374585?auto=format&fit=crop&w=1600&q=80',
        overlayOpacity: 70,
        textColor: 'white',
      },
    },
  },
  {
    id: 'testimonials',
    name: 'Alumni & Scholar Spotlight',
    icon: Quote,
    description: '3 quote cards featuring alumni, employer badges, and photos.',
    defaultData: {
      badge: 'Alumni Network',
      title: 'Voices of Our Alumni & Scholars',
      subtitle: 'Discover how our graduates are pioneering discoveries at top institutions and global tech giants.',
      testimonials: [
        { name: 'Aarav Sharma', role: 'Software Engineer @ Google', batch: 'B.Tech Batch 2024', quote: 'The rigorous curriculum and hands-on lab access gave me an undeniable edge during international engineering placements.' },
        { name: 'Dr. Priya Nambiar', role: 'Postdoctoral Fellow @ MIT', batch: 'M.Tech Batch 2022', quote: 'Mentorship from our department chairs opened doors to high-impact research collaborations and patent filings.' },
        { name: 'Rohan Mehra', role: 'Founder, AgroEdge AI', batch: 'B.Tech Batch 2023', quote: 'The campus incubation center provided seed funding and patent mentorship to take our prototype to commercial launch.' },
      ],
      styles: { bgMode: 'light', overlayOpacity: 0 },
    },
  },
  {
    id: 'faq',
    name: 'FAQ Accordion',
    icon: HelpCircle,
    description: 'Interactive expandable accordion for prospective student & parent questions.',
    defaultData: {
      badge: 'Admissions FAQ',
      title: 'Frequently Asked Questions',
      subtitle: 'Everything you need to know about eligibility, admissions, scholarships, and campus life.',
      faqs: [
        { question: 'What is the eligibility criteria for engineering and computing admissions?', answer: 'Candidates must have passed 10+2 with Physics, Mathematics, and Chemistry with a minimum aggregate of 60%, or a valid JEE/State rank.' },
        { question: 'Are merit-based scholarships and fee concessions available?', answer: 'Yes, the institution provides up to 100% tuition scholarships for national entrance rank holders and sports laureates.' },
        { question: 'Is hostel accommodation guaranteed for outstation scholars?', answer: 'Yes, separate high-security hostels with Wi-Fi, biometric entry, and recreation hubs are available for boys and girls.' },
      ],
      styles: { bgMode: 'light', overlayOpacity: 0 },
    },
  },
];

/**
 * In-Place WYSIWYG Editable Text Component
 */
export function InlineEditText({
  value = '',
  onChange,
  isEditing = false,
  as: Component = 'span',
  className = '',
  placeholder = 'Click to edit text...',
  multiline = false,
  style = {},
}) {
  const [isFocused, setIsFocused] = useState(false);
  const textareaRef = useRef(null);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
    }
  }, [value, isEditing, multiline]);

  if (!isEditing) {
    return <Component className={`break-words ${className}`} style={style}>{value || placeholder}</Component>;
  }

  const handleWrapperClick = (e) => {
    if (isEditing) {
      // Prevent parent <a>, <button>, or <Link> from triggering navigation/modals when clicking to edit
      e.stopPropagation();
      const tagName = e.target?.tagName?.toLowerCase();
      if (tagName !== 'input' && tagName !== 'textarea') {
        e.preventDefault();
      }
    }
  };

  return (
    <span
      onClick={handleWrapperClick}
      className={`relative ${multiline ? 'w-full block' : 'inline-block max-w-full'} align-middle transition-all group ${
        isFocused
          ? 'ring-2 ring-emerald-500/70 rounded-md bg-emerald-50/20'
          : 'hover:ring-1 hover:ring-dashed hover:ring-emerald-400/80 hover:bg-emerald-50/10 rounded-sm cursor-text'
      }`}
    >
      {multiline ? (
        <textarea
          ref={textareaRef}
          value={value ?? ''}
          onChange={(e) => {
            onChange(e.target.value);
            if (textareaRef.current) {
              textareaRef.current.style.height = 'auto';
              textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
            }
          }}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          onClick={(e) => e.stopPropagation()}
          placeholder={placeholder}
          rows={1}
          className={`w-full max-w-full bg-transparent border-none outline-none resize-none p-0 break-words ${className}`}
          style={{
            font: 'inherit',
            fontSize: 'inherit',
            fontFamily: 'inherit',
            fontWeight: 'inherit',
            lineHeight: 'inherit',
            letterSpacing: 'inherit',
            color: 'inherit',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            overflow: 'hidden',
            display: 'block',
            boxSizing: 'border-box',
            ...style,
          }}
        />
      ) : (
        <input
          type="text"
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          onClick={(e) => e.stopPropagation()}
          placeholder={placeholder}
          className={`max-w-full bg-transparent border-none outline-none p-0 ${className}`}
          style={{
            font: 'inherit',
            fontSize: 'inherit',
            fontFamily: 'inherit',
            fontWeight: 'inherit',
            letterSpacing: 'inherit',
            color: 'inherit',
            width: `${Math.min(100, Math.max(2, (value || placeholder).length + 2))}ch`,
            maxWidth: '100%',
            ...style,
          }}
        />
      )}
    </span>
  );
}

/**
 * Floating Section Action Bar (Shows on Hover in Edit Mode)
 */
export function CanvasSectionControls({
  id,
  title,
  canMoveUp = true,
  canMoveDown = true,
  onMoveUp,
  onMoveDown,
  onStyle,
  onToggleHide,
  onDelete,
  isHidden = false,
}) {
  return (
    <div className="absolute top-3 right-4 z-30 flex items-center gap-1.5 p-1 rounded-2xl bg-slate-900/90 text-white backdrop-blur-md shadow-xl border border-slate-700/80 animate-in fade-in zoom-in-95 duration-200">
      <div className="px-2.5 py-1 text-[10px] font-mono font-bold tracking-wider uppercase text-emerald-400 border-r border-slate-700/70 flex items-center gap-1">
        <Layers className="w-3 h-3 text-emerald-400" />
        <span>{title}</span>
      </div>

      <button
        onClick={onMoveUp}
        disabled={!canMoveUp}
        title="Move Section Up"
        className="w-7 h-7 rounded-xl flex items-center justify-center hover:bg-slate-800 disabled:opacity-30 disabled:hover:bg-transparent text-slate-300 hover:text-white transition-all"
      >
        <MoveUp className="w-3.5 h-3.5" />
      </button>

      <button
        onClick={onMoveDown}
        disabled={!canMoveDown}
        title="Move Section Down"
        className="w-7 h-7 rounded-xl flex items-center justify-center hover:bg-slate-800 disabled:opacity-30 disabled:hover:bg-transparent text-slate-300 hover:text-white transition-all"
      >
        <MoveDown className="w-3.5 h-3.5" />
      </button>

      <button
        onClick={onStyle}
        title="Section Background & Styling"
        className="w-7 h-7 rounded-xl flex items-center justify-center hover:bg-slate-800 text-amber-300 hover:text-amber-200 transition-all"
      >
        <Settings className="w-3.5 h-3.5" />
      </button>

      <button
        onClick={onToggleHide}
        title={isHidden ? 'Show Section' : 'Hide Section'}
        className={`w-7 h-7 rounded-xl flex items-center justify-center transition-all ${
          isHidden ? 'bg-amber-500/20 text-amber-300' : 'hover:bg-slate-800 text-slate-300 hover:text-white'
        }`}
      >
        {isHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
      </button>

      {onDelete && (
        <button
          onClick={onDelete}
          title="Delete Section"
          className="w-7 h-7 rounded-xl flex items-center justify-center hover:bg-rose-500/20 text-rose-400 hover:text-rose-200 transition-all"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}

/**
 * Interactive '+ Add Section Here' Divider
 */
export function CanvasInsertionDivider({ onAdd, index }) {
  return (
    <div className="relative group py-2 my-1 z-20 flex items-center justify-center">
      <div className="absolute inset-x-0 h-px bg-slate-300/40 group-hover:bg-emerald-500/60 transition-colors" />
      <button
        onClick={() => onAdd(index)}
        className="relative z-10 px-3.5 py-1.5 rounded-full bg-white text-slate-700 group-hover:text-white group-hover:bg-emerald-600 border border-slate-300 group-hover:border-emerald-600 shadow-sm text-[11px] font-bold flex items-center gap-1.5 transition-all transform group-hover:scale-105"
      >
        <Plus className="w-3.5 h-3.5" />
        <span>Add Section Here</span>
      </button>
    </div>
  );
}

/**
 * Section Background & Styling Modal
 */
export function SectionStyleModal({
  isOpen,
  onClose,
  sectionId,
  sectionTitle,
  currentStyles = {},
  onSaveStyles,
  tenantId,
}) {
  const confirm = useConfirm();
  const [bgMode, setBgMode] = useState(currentStyles.backgroundImage || currentStyles.bgImage ? 'image' : currentStyles.bgColor ? 'color' : 'wash');
  const [backgroundImage, setBackgroundImage] = useState(currentStyles.backgroundImage || currentStyles.bgImage || '');
  const [overlayOpacity, setOverlayOpacity] = useState(currentStyles.overlayOpacity ?? 40);
  const [bgColor, setBgColor] = useState(currentStyles.bgColor || '');
  const [textColor, setTextColor] = useState(currentStyles.textColor || '');
  const [activeImageTab, setActiveImageTab] = useState('library'); // 'library' | 'upload' | 'presets' | 'url'
  const [tenantAssets, setTenantAssets] = useState([]);
  const [loadingAssets, setLoadingAssets] = useState(false);
  const [storageStats, setStorageStats] = useState({ storageUsedMB: 0, maxStorageMB: 1024 });
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState(null);
  const fileInputRef = useRef(null);

  const fetchTenantAssets = async () => {
    try {
      setLoadingAssets(true);
      const res = await api.get('/tenant/cms/assets');
      if (res.data?.success) {
        setTenantAssets(res.data.assets || []);
        setStorageStats({
          storageUsedMB: res.data.storageUsedMB || 0,
          maxStorageMB: res.data.maxStorageMB || 1024,
        });
      }
    } catch (err) {
      console.warn('CMS assets library load error:', err.message);
    } finally {
      setLoadingAssets(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      const existingImg = currentStyles?.backgroundImage || currentStyles?.bgImage || '';
      setBackgroundImage(existingImg);
      setBgColor(currentStyles?.bgColor || '');
      setTextColor(currentStyles?.textColor || '');
      setBgMode(existingImg ? 'image' : currentStyles?.bgColor ? 'color' : 'wash');
      setOverlayOpacity(currentStyles?.overlayOpacity ?? 40);
      setUploadError(null);
      fetchTenantAssets();
    }
  }, [isOpen, sectionId, currentStyles]);

  if (!isOpen) return null;

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setUploading(true);
      setUploadError(null);
      const formData = new FormData();
      formData.append('asset', file);
      if (tenantId) formData.append('tenantId', tenantId);

      const res = await api.post('/tenant/cms/upload-asset', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      if (res.data?.url) {
        const resolved = resolveAssetUrl(res.data.url);
        setBackgroundImage(resolved);
        setBgMode('image');
        fetchTenantAssets();
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to upload photo to campus storage';
      setUploadError(msg);
      console.error('Failed to upload background asset:', err);
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteAsset = async (assetItem) => {
    const idToDelete = assetItem.assetId || assetItem._id;
    if (!idToDelete) return;
    try {
      const res = await api.delete(`/tenant/cms/assets/${idToDelete}`);
      if (res.data?.success) {
        setTenantAssets((prev) => prev.filter((a) => (a.assetId || a._id) !== idToDelete));
        setStorageStats((prev) => ({
          ...prev,
          storageUsedMB: res.data.storageUsedMB ?? prev.storageUsedMB,
        }));
        if (backgroundImage === assetItem.url) {
          setBackgroundImage('');
        }
      }
    } catch (err) {
      console.error('Failed to delete asset from institution storage:', err);
    }
  };

  const handleApply = () => {
    const finalImage = bgMode === 'image' ? backgroundImage : '';
    const stylesPayload = {
      ...currentStyles,
      bgMode,
      backgroundImage: finalImage,
      bgImage: finalImage,
      overlayOpacity: bgMode === 'image' ? overlayOpacity : 0,
      bgColor: bgMode === 'color' ? bgColor : (bgColor || ''),
      textColor: textColor || '',
    };
    if (typeof onSaveStyles === 'function') {
      onSaveStyles(stylesPayload);
    }
    onClose();
  };

  const storagePercentage = Math.min(100, Math.round(((storageStats.storageUsedMB || 0) / (storageStats.maxStorageMB || 1024)) * 100));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Modal Header */}
        <div className="p-5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <Settings className="w-4 h-4 text-emerald-600" />
              <span>Section Atmosphere & Style â€” {sectionTitle}</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">Customize imagery, colors, and live visual contrast filters</p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-xl hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-6 overflow-y-auto text-xs text-slate-700 flex-1">
          {/* Storage Quota Header Banner */}
          <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700">
              <span className="flex items-center gap-1.5">
                <BarChart3 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Institution CMS Asset Storage Quota</span>
              </span>
              <span className="font-mono text-slate-500 font-bold">
                {storageStats.storageUsedMB.toFixed(1)} MB / {storageStats.maxStorageMB} MB ({storagePercentage}%)
              </span>
            </div>
            <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-500 ${
                  storagePercentage > 90 ? 'bg-rose-500' : storagePercentage > 75 ? 'bg-amber-500' : 'bg-emerald-500'
                }`}
                style={{ width: `${storagePercentage}%` }}
              />
            </div>
          </div>

          {/* Surface Atmosphere Quick Presets */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="block font-bold text-slate-800 text-xs flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>Atmosphere & Surface Presets</span>
              </label>
              <span className="text-[10px] text-slate-400">1-Click Surface Switcher</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <button
                type="button"
                onClick={() => {
                  setBgMode('wash');
                  setBgColor('');
                  setTextColor('');
                  setBackgroundImage('');
                }}
                className="p-2 rounded-xl border border-slate-200 hover:border-slate-300 bg-white text-center text-xs font-semibold hover:bg-slate-50 transition-all shadow-2xs"
              >
                <div className="text-[11px] font-bold text-slate-800">Auto Adaptive</div>
                <div className="text-[9px] text-slate-500">Smart Glass / Wash</div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setBgMode('color');
                  setBgColor('rgba(255, 255, 255, 0.85)');
                  setTextColor('#0f172a');
                  setBackgroundImage('');
                }}
                className="p-2 rounded-xl border border-slate-200 hover:border-slate-300 bg-white/80 text-center text-xs font-semibold hover:bg-white transition-all shadow-xs backdrop-blur-md"
              >
                <div className="text-[11px] font-bold text-slate-800">Frosted Glass</div>
                <div className="text-[9px] text-slate-500">Translucent Light</div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setBgMode('color');
                  setBgColor('rgba(15, 23, 42, 0.88)');
                  setTextColor('#ffffff');
                  setBackgroundImage('');
                }}
                className="p-2 rounded-xl border border-slate-800 bg-slate-900 text-white text-center text-xs font-semibold hover:bg-slate-800 transition-all shadow-xs"
              >
                <div className="text-[11px] font-bold text-white">Dark Obsidian</div>
                <div className="text-[9px] text-slate-300">Deep Translucent</div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setBgMode('color');
                  setBgColor('#ffffff');
                  setTextColor('#0f172a');
                  setBackgroundImage('');
                }}
                className="p-2 rounded-xl border border-slate-200 hover:border-slate-300 bg-white text-center text-xs font-semibold hover:bg-slate-50 transition-all shadow-2xs"
              >
                <div className="text-[11px] font-bold text-slate-800">Solid White</div>
                <div className="text-[9px] text-slate-500">Pure Crisp</div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setBgMode('color');
                  setBgColor('transparent');
                  setBackgroundImage('');
                }}
                className="p-2 rounded-xl border border-dashed border-slate-300 hover:border-slate-400 bg-slate-50/50 text-center text-xs font-semibold hover:bg-slate-100 transition-all"
              >
                <div className="text-[11px] font-bold text-slate-800">Transparent</div>
                <div className="text-[9px] text-slate-500">Ghost / Seamless</div>
              </button>
            </div>
          </div>

          {/* Background Mode Selector */}
          <div>
            <label className="block font-bold text-slate-800 mb-2">Background Mode</label>
            <div className="grid grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => setBgMode('wash')}
                className={`p-3 rounded-2xl border text-left transition-all ${
                  bgMode === 'wash'
                    ? 'border-emerald-600 bg-emerald-50/50 text-emerald-950 font-bold shadow-2xs'
                    : 'border-slate-200 hover:border-slate-300 text-slate-600'
                }`}
              >
                <div className="flex items-center gap-2 mb-1">
                  <Palette className="w-4 h-4 text-emerald-600" />
                  <span>Daylight Wash</span>
                </div>
                <p className="text-[10px] text-slate-500 font-normal">Daylight soft gradient.</p>
              </button>

              <button
                type="button"
                onClick={() => setBgMode('image')}
                className={`p-3 rounded-2xl border text-left transition-all ${
                  bgMode === 'image'
                    ? 'border-emerald-600 bg-emerald-50/50 text-emerald-950 font-bold shadow-2xs'
                    : 'border-slate-200 hover:border-slate-300 text-slate-600'
                }`}
              >
                <div className="flex items-center gap-2 mb-1">
                  <ImageIcon className="w-4 h-4 text-emerald-600" />
                  <span>Photo Backdrop</span>
                </div>
                <p className="text-[10px] text-slate-500 font-normal">Custom or campus photo.</p>
              </button>

              <button
                type="button"
                onClick={() => setBgMode('color')}
                className={`p-3 rounded-2xl border text-left transition-all ${
                  bgMode === 'color'
                    ? 'border-emerald-600 bg-emerald-50/50 text-emerald-950 font-bold shadow-2xs'
                    : 'border-slate-200 hover:border-slate-300 text-slate-600'
                }`}
              >
                <div className="flex items-center gap-2 mb-1">
                  <Sliders className="w-4 h-4 text-emerald-600" />
                  <span>Solid Tone</span>
                </div>
                <p className="text-[10px] text-slate-500 font-normal">Custom solid tint.</p>
              </button>
            </div>
          </div>

          {/* Solid Color Customizer */}
          {bgMode === 'color' && (
            <div className="space-y-3 p-4 bg-slate-50 rounded-2xl border border-slate-200 animate-in fade-in">
              <label className="block font-bold text-slate-800">Choose Section Color</label>
              <div className="flex items-center gap-3">
                <input
                  type="color"
                  value={bgColor || '#f8fafc'}
                  onChange={(e) => setBgColor(e.target.value)}
                  className="w-10 h-10 rounded-xl cursor-pointer border border-slate-300 p-0.5 bg-white"
                />
                <input
                  type="text"
                  value={bgColor}
                  onChange={(e) => setBgColor(e.target.value)}
                  placeholder="#ffffff or rgb(...)"
                  className="px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500/40 outline-none font-mono"
                />
                {bgColor && (
                  <button
                    type="button"
                    onClick={() => setBgColor('')}
                    className="text-xs text-slate-500 hover:text-slate-800"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Photo Backdrop Customizer */}
          {bgMode === 'image' && (
            <div className="space-y-4 pt-2 border-t border-slate-100">
              {/* Image Source Sub-Tabs */}
              <div className="flex border-b border-slate-200 gap-1 pb-1">
                <button
                  type="button"
                  onClick={() => setActiveImageTab('library')}
                  className={`px-3 py-1.5 rounded-xl font-bold text-xs transition-all ${
                    activeImageTab === 'library'
                      ? 'bg-slate-900 text-white shadow-2xs'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  My Institution Library ({tenantAssets.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveImageTab('upload')}
                  className={`px-3 py-1.5 rounded-xl font-bold text-xs transition-all ${
                    activeImageTab === 'upload'
                      ? 'bg-slate-900 text-white shadow-2xs'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Upload New
                </button>
                <button
                  type="button"
                  onClick={() => setActiveImageTab('presets')}
                  className={`px-3 py-1.5 rounded-xl font-bold text-xs transition-all ${
                    activeImageTab === 'presets'
                      ? 'bg-slate-900 text-white shadow-2xs'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Curated Presets
                </button>
                <button
                  type="button"
                  onClick={() => setActiveImageTab('url')}
                  className={`px-3 py-1.5 rounded-xl font-bold text-xs transition-all ${
                    activeImageTab === 'url'
                      ? 'bg-slate-900 text-white shadow-2xs'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Web URL
                </button>
              </div>

              {/* 1. MY INSTITUTION ASSET LIBRARY */}
              {activeImageTab === 'library' && (
                <div className="space-y-3">
                  {loadingAssets ? (
                    <div className="p-8 text-center text-slate-400">Loading your institution assets...</div>
                  ) : tenantAssets.length === 0 ? (
                    <div className="p-6 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-300 space-y-2">
                      <ImageIcon className="w-8 h-8 text-slate-400 mx-auto" />
                      <p className="text-xs font-semibold text-slate-600">No assets uploaded yet</p>
                      <button
                        type="button"
                        onClick={() => setActiveImageTab('upload')}
                        className="px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                      >
                        Upload First Asset
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-3 max-h-60 overflow-y-auto p-1">
                      {tenantAssets.map((asset) => {
                        const resolvedUrl = resolveAssetUrl(asset.url);
                        const isSelected = backgroundImage === asset.url || backgroundImage === resolvedUrl;
                        const sizeKB = Math.round((asset.sizeBytes || 0) / 1024);
                        return (
                          <div
                            key={asset.assetId || asset._id}
                            className={`relative rounded-2xl overflow-hidden border-2 transition-all group ${
                              isSelected ? 'border-emerald-600 ring-2 ring-emerald-500/50 shadow-md' : 'border-slate-200 hover:border-slate-400'
                            }`}
                          >
                            <img
                              src={resolvedUrl}
                              alt={asset.filename}
                              onClick={() => setBackgroundImage(resolvedUrl)}
                              className="w-full h-24 object-cover cursor-pointer group-hover:scale-105 transition-transform"
                            />
                            <div className="absolute inset-x-0 bottom-0 bg-slate-950/80 p-1.5 flex items-center justify-between text-white">
                              <span className="text-[9px] truncate max-w-[90px]" title={asset.filename}>
                                {asset.filename} ({sizeKB} KB)
                              </span>
                              <button
                                type="button"
                                onClick={async (e) => {
                                  e.stopPropagation();
                                  if (await confirm({ title: "Delete Asset", description: `Delete ${asset.filename}? This will reclaim storage space.`, confirmLabel: "Delete" })) {
                                    handleDeleteAsset(asset);
                                  }
                                }}
                                title="Delete from institution storage"
                                className="w-5 h-5 rounded-md bg-rose-500/80 hover:bg-rose-600 flex items-center justify-center text-white"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                            {isSelected && (
                              <div className="absolute top-1 right-1 w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow">
                                <Check className="w-3 h-3" />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* 2. UPLOAD NEW ASSET */}
              {activeImageTab === 'upload' && (
                <div className="space-y-3">
                  {uploadError && (
                    <div className="p-3 bg-rose-50 text-rose-800 border border-rose-200 rounded-xl text-xs font-semibold">
                      {uploadError}
                    </div>
                  )}
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="border-2 border-dashed border-slate-300 hover:border-emerald-500 rounded-2xl p-7 text-center cursor-pointer transition-all bg-slate-50/60 hover:bg-emerald-50/20 group"
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                    <div className="w-12 h-12 rounded-2xl bg-white shadow-2xs border border-slate-200 flex items-center justify-center mx-auto mb-2 text-slate-600 group-hover:text-emerald-600">
                      <Upload className="w-6 h-6" />
                    </div>
                    <div className="font-bold text-slate-800 text-sm">
                      {uploading ? 'Uploading & Encrypting Asset...' : 'Click or Drag & Drop Photo Here'}
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Supports PNG, JPG, WebP up to 25MB â€¢ Encrypted and bounded strictly to your institution ID
                    </p>
                  </div>
                </div>
              )}

              {/* 3. CURATED PRESETS */}
              {activeImageTab === 'presets' && (
                <div className="grid grid-cols-3 gap-2.5 max-h-60 overflow-y-auto">
                  {CURATED_CAMPUS_PRESETS.map((p) => {
                    const isSelected = backgroundImage === p.url;
                    return (
                      <div
                        key={p.id}
                        onClick={() => setBackgroundImage(p.url)}
                        className={`relative rounded-xl overflow-hidden cursor-pointer border-2 transition-all group ${
                          isSelected ? 'border-emerald-600 ring-2 ring-emerald-500/40 shadow-md' : 'border-slate-200 hover:border-slate-400'
                        }`}
                      >
                        <img src={p.url} alt={p.name} className="w-full h-16 object-cover group-hover:scale-105 transition-transform" />
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-transparent flex items-end p-1.5">
                          <span className="text-[9px] text-white font-medium truncate">{p.name}</span>
                        </div>
                        {isSelected && (
                          <div className="absolute top-1 right-1 w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center">
                            <Check className="w-2.5 h-2.5" />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* 4. DIRECT URL */}
              {activeImageTab === 'url' && (
                <div className="space-y-2">
                  <label className="block font-bold text-slate-800">Paste Direct Image URL</label>
                  <div className="flex gap-2">
                    <input
                      type="url"
                      value={backgroundImage}
                      onChange={(e) => {
                        setBackgroundImage(e.target.value);
                        if (e.target.value) setBgMode('image');
                      }}
                      placeholder="https://images.unsplash.com/photo-..."
                      className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500/50 outline-none"
                    />
                    {backgroundImage && (
                      <button
                        type="button"
                        onClick={() => setBackgroundImage('')}
                        className="px-2.5 py-2 text-xs text-rose-600 hover:bg-rose-50 rounded-xl font-bold border border-rose-200"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Contrast Tint Overlay Slider */}
              {backgroundImage && (
                <div className="space-y-1.5 pt-3 border-t border-slate-100">
                  <div className="flex justify-between items-center text-xs">
                    <label className="font-bold text-slate-800">Contrast Tint Overlay</label>
                    <span className="font-mono text-slate-500 font-bold">{overlayOpacity}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="90"
                    value={overlayOpacity}
                    onChange={(e) => setOverlayOpacity(Number(e.target.value))}
                    className="w-full accent-emerald-600 cursor-pointer"
                  />
                  <p className="text-[10px] text-slate-500">Darkens image backdrop to ensure high text contrast.</p>
                </div>
              )}
            </div>
          )}

          {/* Typography Color & Contrast Controls */}
          <div className="space-y-3 pt-3 border-t border-slate-200">
            <div className="flex items-center justify-between">
              <label className="font-bold text-slate-800 text-xs sm:text-sm flex items-center gap-1.5">
                <Palette className="w-4 h-4 text-emerald-600" />
                <span>Text Contrast & Color Mode</span>
              </label>
              {textColor && (
                <button
                  type="button"
                  onClick={() => setTextColor('')}
                  className="text-[11px] text-slate-500 hover:text-slate-800 font-semibold"
                >
                  Reset to Auto
                </button>
              )}
            </div>

            <div className="grid grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => setTextColor('')}
                className={`px-3 py-2 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 transition-all ${
                  !textColor
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-950 font-bold ring-2 ring-emerald-500/20'
                    : 'border-slate-200 hover:border-slate-300 text-slate-700 bg-white'
                }`}
              >
                <span>Auto</span>
              </button>
              <button
                type="button"
                onClick={() => setTextColor('#ffffff')}
                className={`px-3 py-2 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 transition-all ${
                  textColor === '#ffffff'
                    ? 'border-emerald-600 bg-slate-900 text-white font-bold ring-2 ring-emerald-500/30'
                    : 'border-slate-200 hover:border-slate-300 bg-slate-900 text-white'
                }`}
              >
                <span className="w-2.5 h-2.5 rounded-full bg-white border border-slate-400" />
                <span>White Text</span>
              </button>
              <button
                type="button"
                onClick={() => setTextColor('#0f172a')}
                className={`px-3 py-2 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 transition-all ${
                  textColor === '#0f172a'
                    ? 'border-emerald-600 bg-slate-100 text-slate-950 font-bold ring-2 ring-emerald-500/30'
                    : 'border-slate-200 hover:border-slate-300 text-slate-800 bg-slate-50'
                }`}
              >
                <span className="w-2.5 h-2.5 rounded-full bg-slate-950" />
                <span>Dark Slate</span>
              </button>
              <button
                type="button"
                onClick={() => setTextColor('#f59e0b')}
                className={`px-3 py-2 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 transition-all ${
                  textColor === '#f59e0b'
                    ? 'border-amber-600 bg-amber-50 text-amber-950 font-bold ring-2 ring-amber-500/30'
                    : 'border-slate-200 hover:border-slate-300 text-amber-700 bg-white'
                }`}
              >
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                <span>Gold Accent</span>
              </button>
            </div>

            {/* Custom Color Input */}
            <div className="flex items-center gap-2.5 p-2.5 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[11px] font-bold text-slate-600">Custom:</span>
              <input
                type="color"
                value={textColor || '#0f172a'}
                onChange={(e) => setTextColor(e.target.value)}
                className="w-7 h-7 rounded-lg cursor-pointer border border-slate-300 p-0.5 bg-white"
              />
              <input
                type="text"
                value={textColor}
                onChange={(e) => setTextColor(e.target.value)}
                placeholder="Custom Hex (e.g. #ffffff)"
                className="flex-1 px-2.5 py-1 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500/40 outline-none font-mono"
              />
            </div>

            {/* Live Atmosphere Preview Card */}
            <div
              className="mt-2 p-3.5 rounded-2xl border border-slate-200 overflow-hidden relative"
              style={{
                backgroundColor:
                  bgMode === 'color' && bgColor
                    ? bgColor
                    : bgMode === 'image' && backgroundImage
                      ? '#0f172a'
                      : '#f8fafc',
                backgroundImage:
                  bgMode === 'image' && backgroundImage
                    ? `url("${resolveAssetUrl(backgroundImage)}")`
                    : undefined,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
              }}
            >
              {bgMode === 'image' && backgroundImage && (
                <div
                  className="absolute inset-0 bg-slate-950 pointer-events-none"
                  style={{ opacity: overlayOpacity / 100 }}
                />
              )}
              <div
                className="relative z-10 space-y-1"
                style={{
                  color:
                    textColor ||
                    (bgMode === 'image' ||
                    (bgMode === 'color' && bgColor && bgColor !== '#ffffff' && bgColor !== '#f8fafc')
                      ? '#ffffff'
                      : '#0f172a'),
                }}
              >
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-white/20 border border-white/20 inline-block font-mono">
                  Live Contrast Preview
                </span>
                <div className="font-bold text-sm leading-tight">Sample Section Heading Typography</div>
                <div className="text-[11px] opacity-80 leading-snug">
                  Paragraph and supporting editorial copy readability check against your active atmosphere backdrop.
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 px-6 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
          <div className="text-[11px] text-slate-500">
            {bgMode === 'image' && backgroundImage ? (
              <span className="text-emerald-700 font-semibold flex items-center gap-1">
                <Check className="w-3.5 h-3.5" /> Photo Selected
              </span>
            ) : bgMode === 'color' && bgColor ? (
              <span className="text-emerald-700 font-semibold">Custom Tint Selected</span>
            ) : (
              <span>Default Wash</span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleApply}
              className="px-5 py-2.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white shadow-md transition-all flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Apply Changes</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Block Template Gallery Modal (For Adding Brand New Sections)
 */
export function BlockTemplateModal({ isOpen, onClose, onSelectTemplate }) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="p-5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <Plus className="w-4 h-4 text-emerald-600" />
              <span>Insert New Section Block</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">Select an architectural block template to insert into your sovereign portal</p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-xl hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 grid sm:grid-cols-2 gap-3.5 overflow-y-auto">
          {TEMPLATE_BLOCKS.map((t) => {
            const Icon = t.icon;
            return (
              <div
                key={t.id}
                onClick={() => {
                  onSelectTemplate(t);
                  onClose();
                }}
                className="p-4 rounded-2xl border border-slate-200 hover:border-emerald-600 hover:bg-emerald-50/20 cursor-pointer transition-all flex flex-col justify-between group shadow-2xs"
              >
                <div className="space-y-2">
                  <div className="w-9 h-9 rounded-xl bg-slate-100 group-hover:bg-emerald-600 group-hover:text-white text-slate-700 flex items-center justify-center transition-colors shadow-2xs">
                    <Icon className="w-4 h-4" />
                  </div>
                  <h4 className="font-bold text-sm text-slate-900 group-hover:text-emerald-950 transition-colors">
                    {t.name}
                  </h4>
                  <p className="text-xs text-slate-500 leading-snug">{t.description}</p>
                </div>
                <div className="pt-3 border-t border-slate-100 mt-3 flex items-center justify-between text-[11px] font-semibold text-emerald-700">
                  <span>Insert Block</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/**
 * Sticky Canvas Builder Top Bar
 */
export function StickyCanvasToolbar({
  viewportMode,
  setViewportMode,
  onOpenTemplates,
  onOpenTheme,
  onSave,
  onExit,
  saveLoading,
  hasChanges = false,
}) {
  return (
    <div className="fixed top-0 inset-x-0 z-50 bg-slate-900/95 text-white backdrop-blur-md border-b border-slate-800 px-4 sm:px-6 py-2.5 flex items-center justify-between shadow-2xl transition-all">
      {/* Left: Mode Indicator */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
          <span className="font-bold text-xs tracking-wide">Live Visual Builder</span>
        </div>
        <span className="text-slate-600 hidden sm:inline">|</span>
        <span className="text-[11px] text-slate-400 font-mono hidden md:inline">Click any text or photo on canvas to edit</span>
      </div>

      {/* Center: Device Viewport Switcher */}
      <div className="flex items-center gap-1 bg-slate-800/90 p-1 rounded-full border border-slate-700">
        <button
          onClick={() => setViewportMode('desktop')}
          title="Desktop View (100%)"
          className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold transition-all ${
            viewportMode === 'desktop' ? 'bg-white text-slate-950 font-bold shadow-xs' : 'text-slate-400 hover:text-white'
          }`}
        >
          <Monitor className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Desktop</span>
        </button>
        <button
          onClick={() => setViewportMode('tablet')}
          title="Tablet View (768px)"
          className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold transition-all ${
            viewportMode === 'tablet' ? 'bg-white text-slate-950 font-bold shadow-xs' : 'text-slate-400 hover:text-white'
          }`}
        >
          <Tablet className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Tablet</span>
        </button>
        <button
          onClick={() => setViewportMode('mobile')}
          title="Mobile View (390px)"
          className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold transition-all ${
            viewportMode === 'mobile' ? 'bg-white text-slate-950 font-bold shadow-xs' : 'text-slate-400 hover:text-white'
          }`}
        >
          <Smartphone className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Mobile</span>
        </button>
      </div>

      {/* Right: Actions */}
      <div className="flex items-center gap-2.5">
        <button
          onClick={onOpenTemplates}
          className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1.5 border border-slate-700 transition-all"
        >
          <Plus className="w-3.5 h-3.5 text-emerald-400" />
          <span className="hidden sm:inline">Add Section</span>
        </button>

        <button
          onClick={onOpenTheme}
          className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1.5 border border-slate-700 transition-all"
        >
          <Palette className="w-3.5 h-3.5 text-purple-400" />
          <span className="hidden sm:inline">Theme</span>
        </button>

        <button
          onClick={onSave}
          disabled={saveLoading}
          className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white shadow-md flex items-center gap-1.5 transition-all hover:scale-105 active:scale-95 disabled:opacity-50"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{saveLoading ? 'Publishing...' : 'Publish Changes'}</span>
        </button>

        <button
          onClick={onExit}
          title="Exit Visual Builder"
          className="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

/**
 * Universal Custom Section Renderer (Renders Any Custom Added Block)
 */
export function CustomSectionRenderer({ section, isEditing, onUpdateSection, sectionSpacingClass, contentWidthClass }) {
  if (!section || section.isActive === false) return null;

  const styles = section.styles || {};
  const hasBgImage = !!(styles.backgroundImage || styles.bgImage);
  const bgImgUrl = resolveAssetUrl(styles.backgroundImage || styles.bgImage);

  const isDark =
    styles.textColor === '#ffffff' ||
    styles.textColor?.toLowerCase() === 'white' ||
    (hasBgImage && (!styles.textColor || styles.textColor === '#ffffff' || styles.textColor === 'white')) ||
    (styles.bgColor && (styles.bgColor === '#0f172a' || styles.bgColor.startsWith('#0') || styles.bgColor.startsWith('#1')));

  return (
    <div
      className={`relative ${sectionSpacingClass} transition-all`}
      style={{
        backgroundImage: hasBgImage ? `url(${bgImgUrl})` : undefined,
        backgroundColor: styles.bgColor || undefined,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        color: styles.textColor || undefined,
      }}
    >
      {hasBgImage && (
        <div
          className="absolute inset-0 bg-slate-950 pointer-events-none"
          style={{ opacity: (styles.overlayOpacity ?? 40) / 100 }}
        />
      )}

      <div className={`${contentWidthClass} mx-auto relative z-10`}>
        {/* Section Header */}
        <div className="space-y-2 mb-8 text-center max-w-2xl mx-auto">
          {section.badge && (
            <span className={`inline-block text-xs font-bold tracking-wider uppercase px-3.5 py-1 rounded-full ${isDark ? 'bg-white/10 text-white border-white/20' : 'bg-slate-100 text-slate-800 border-slate-200'} border font-mono shadow-2xs`}>
              <InlineEditText
                value={section.badge}
                onChange={(val) => onUpdateSection(section.id, { ...section, badge: val })}
                isEditing={isEditing}
              />
            </span>
          )}
          <h3
            style={{ color: styles.textColor || undefined }}
            className={`text-3xl sm:text-4xl font-editorial font-bold ${!styles.textColor ? (isDark ? 'text-white' : 'text-slate-900') : ''} tracking-tight`}
          >
            <InlineEditText
              value={section.title}
              onChange={(val) => onUpdateSection(section.id, { ...section, title: val })}
              isEditing={isEditing}
            />
          </h3>
          <p
            style={{ color: styles.textColor || undefined, opacity: styles.textColor ? 0.88 : undefined }}
            className={`text-xs sm:text-sm ${!styles.textColor ? (isDark ? 'text-slate-200' : 'text-slate-600') : ''} leading-relaxed`}
          >
            <InlineEditText
              value={section.subtitle}
              onChange={(val) => onUpdateSection(section.id, { ...section, subtitle: val })}
              isEditing={isEditing}
              multiline
            />
          </p>
        </div>

        {/* 1. Bento Type */}
        {section.type === 'bento' && (
          <div className="grid md:grid-cols-3 gap-6">
            {(section.cards || []).map((card, cIdx) => (
              <div
                key={cIdx}
                className={`p-6 rounded-3xl transition-all space-y-3 ${
                  isDark
                    ? 'bg-slate-900/80 backdrop-blur-xl border border-white/20 text-white shadow-2xl'
                    : 'bg-white border border-slate-200/90 text-slate-900 shadow-sm hover:shadow-md'
                }`}
              >
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold ${isDark ? 'bg-white/10 text-amber-300 border border-white/20' : 'bg-slate-900 text-white'}`}>
                  <Sparkles className="w-5 h-5 text-amber-300" />
                </div>
                <h4 className={`font-editorial font-bold text-base ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  <InlineEditText
                    value={card.title}
                    onChange={(val) => {
                      const newCards = [...section.cards];
                      newCards[cIdx].title = val;
                      onUpdateSection(section.id, { ...section, cards: newCards });
                    }}
                    isEditing={isEditing}
                  />
                </h4>
                <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                  <InlineEditText
                    value={card.description}
                    onChange={(val) => {
                      const newCards = [...section.cards];
                      newCards[cIdx].description = val;
                      onUpdateSection(section.id, { ...section, cards: newCards });
                    }}
                    isEditing={isEditing}
                    multiline
                  />
                </p>
              </div>
            ))}
          </div>
        )}

        {/* 2. Split Media Type */}
        {section.type === 'split' && (
          <div className="grid lg:grid-cols-2 gap-10 items-center">
            <div className="rounded-3xl overflow-hidden border border-slate-200 shadow-xl relative group">
              <img
                src={section.imageUrl || 'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?auto=format&fit=crop&w=1000&q=80'}
                alt={section.title}
                className="w-full h-80 object-cover"
              />
            </div>
            <div className="space-y-4 text-left">
              {(section.paragraphs || []).map((para, pIdx) => (
                <p key={pIdx} className="text-sm text-slate-600 leading-relaxed">
                  <InlineEditText
                    value={para}
                    onChange={(val) => {
                      const newParas = [...section.paragraphs];
                      newParas[pIdx] = val;
                      onUpdateSection(section.id, { ...section, paragraphs: newParas });
                    }}
                    isEditing={isEditing}
                    multiline
                  />
                </p>
              ))}
              <div className="space-y-2 pt-2">
                {(section.checklist || []).map((item, chkIdx) => (
                  <div key={chkIdx} className="flex items-center gap-2.5 p-2 rounded-xl bg-slate-50 border border-slate-200">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="text-xs font-semibold text-slate-800">
                      <InlineEditText
                        value={item}
                        onChange={(val) => {
                          const newCheck = [...section.checklist];
                          newCheck[chkIdx] = val;
                          onUpdateSection(section.id, { ...section, checklist: newCheck });
                        }}
                        isEditing={isEditing}
                      />
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 3. Stat Strip Type */}
        {section.type === 'stat_strip' && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {(section.stats || []).map((st, sIdx) => (
              <div key={sIdx} className="p-5 rounded-2xl bg-white border border-slate-200 text-left shadow-2xs">
                <div className="text-2xl sm:text-3xl font-editorial font-bold text-slate-900">
                  <InlineEditText
                    value={st.value}
                    onChange={(val) => {
                      const newStats = [...section.stats];
                      newStats[sIdx].value = val;
                      onUpdateSection(section.id, { ...section, stats: newStats });
                    }}
                    isEditing={isEditing}
                  />
                </div>
                <div className="text-xs font-bold text-slate-800 mt-1">
                  <InlineEditText
                    value={st.label}
                    onChange={(val) => {
                      const newStats = [...section.stats];
                      newStats[sIdx].label = val;
                      onUpdateSection(section.id, { ...section, stats: newStats });
                    }}
                    isEditing={isEditing}
                  />
                </div>
                <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                  <InlineEditText
                    value={st.subtext}
                    onChange={(val) => {
                      const newStats = [...section.stats];
                      newStats[sIdx].subtext = val;
                      onUpdateSection(section.id, { ...section, stats: newStats });
                    }}
                    isEditing={isEditing}
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 4. Testimonials Type */}
        {section.type === 'testimonials' && (
          <div className="grid md:grid-cols-3 gap-6">
            {(section.testimonials || []).map((t, tIdx) => (
              <div key={tIdx} className="p-6 rounded-3xl bg-white border border-slate-200 shadow-sm flex flex-col justify-between space-y-4">
                <p className="text-xs sm:text-sm text-slate-600 italic leading-relaxed">
                  "<InlineEditText
                    value={t.quote}
                    onChange={(val) => {
                      const newT = [...section.testimonials];
                      newT[tIdx].quote = val;
                      onUpdateSection(section.id, { ...section, testimonials: newT });
                    }}
                    isEditing={isEditing}
                    multiline
                  />"
                </p>
                <div className="pt-3 border-t border-slate-100 flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-slate-900 text-white font-bold flex items-center justify-center text-xs">
                    {t.name?.charAt(0) || 'A'}
                  </div>
                  <div>
                    <h5 className="font-bold text-xs text-slate-900">
                      <InlineEditText
                        value={t.name}
                        onChange={(val) => {
                          const newT = [...section.testimonials];
                          newT[tIdx].name = val;
                          onUpdateSection(section.id, { ...section, testimonials: newT });
                        }}
                        isEditing={isEditing}
                      />
                    </h5>
                    <div className="text-[10px] text-slate-500 font-mono">
                      <InlineEditText
                        value={t.role}
                        onChange={(val) => {
                          const newT = [...section.testimonials];
                          newT[tIdx].role = val;
                          onUpdateSection(section.id, { ...section, testimonials: newT });
                        }}
                        isEditing={isEditing}
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 5. FAQ Accordion Type */}
        {section.type === 'faq' && (
          <div className="max-w-3xl mx-auto space-y-3">
            {(section.faqs || []).map((faq, fIdx) => (
              <details key={fIdx} className="group p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs open:border-slate-300">
                <summary className="font-bold text-xs sm:text-sm text-slate-900 cursor-pointer list-none flex justify-between items-center">
                  <span>
                    <InlineEditText
                      value={faq.question}
                      onChange={(val) => {
                        const newF = [...section.faqs];
                        newF[fIdx].question = val;
                        onUpdateSection(section.id, { ...section, faqs: newF });
                      }}
                      isEditing={isEditing}
                    />
                  </span>
                  <ChevronDown className="w-4 h-4 text-slate-400 group-open:rotate-180 transition-transform" />
                </summary>
                <p className="text-xs text-slate-600 mt-3 pt-3 border-t border-slate-100 leading-relaxed">
                  <InlineEditText
                    value={faq.answer}
                    onChange={(val) => {
                      const newF = [...section.faqs];
                      newF[fIdx].answer = val;
                      onUpdateSection(section.id, { ...section, faqs: newF });
                    }}
                    isEditing={isEditing}
                    multiline
                  />
                </p>
              </details>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

