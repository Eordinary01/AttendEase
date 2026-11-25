import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  GraduationCap,
  BookOpen,
  Award,
  Cpu,
  Users,
  MapPin,
  Phone,
  Mail,
  ArrowRight,
  CheckCircle2,
  Calendar,
  Building2,
  Sparkles,
  ShieldCheck,
  Send,
  Loader2,
  FileText,
  Clock,
  ExternalLink,
  Edit3,
  Sliders,
  Palette,
  Layout,
  Eye,
  Save,
  X,
  Plus,
  Trash2,
  Check,
  ChevronRight,
  RotateCcw,
  SlidersHorizontal,
  MoveHorizontal,
  Maximize2,
  Minimize2,
  Layers,
  Wand2,
  CheckSquare,
  ListPlus,
  AlignLeft,
  Tag,
  HelpCircle,
  Menu,
  Shield,
  Briefcase,
  Activity,
  Fingerprint,
  Globe,
  Compass,
  Search,
  Monitor,
  Tablet,
  Smartphone,
  CalendarDays,
  EyeOff,
  Megaphone,
} from 'lucide-react';
import api from '../../utils/api';
import {
  InlineEditText,
  CanvasSectionControls,
  CanvasInsertionDivider,
  SectionStyleModal,
  BlockTemplateModal,
  StickyCanvasToolbar,
  CustomSectionRenderer,
  CURATED_CAMPUS_PRESETS,
  DEFAULT_INSTITUTIONAL_STANDING,
  DEFAULT_SECTION_ORDER,
  TEMPLATE_BLOCKS,
  resolveAssetUrl,
} from './CanvasBuilderHelpers';
import Modal from '../common/ui/Modal';
import Button from '../common/ui/Button';
import Input from '../common/ui/Input';
import Card from '../common/ui/Card';
import Badge from '../common/ui/Badge';
import { useToast } from '../../contexts/ToastContext';

// 5 Classic Theme Presets
const THEME_PRESETS = [
  {
    name: 'Prestige Navy',
    primary: '#1e3a8a',
    secondary: '#3b82f6',
    accent: '#60a5fa',
    heroTheme: 'navy',
  },
  {
    name: 'Emerald Ivy',
    primary: '#065f46',
    secondary: '#059669',
    accent: '#10b981',
    heroTheme: 'emerald',
  },
  {
    name: 'Slate Minimal',
    primary: '#0f172a',
    secondary: '#334155',
    accent: '#64748b',
    heroTheme: 'slate',
  },
  {
    name: 'Royal Indigo',
    primary: '#3730a3',
    secondary: '#4f46e5',
    accent: '#818cf8',
    heroTheme: 'indigo',
  },
  {
    name: 'Sunset Crimson',
    primary: '#881337',
    secondary: '#b91c1c',
    accent: '#f43f5e',
    heroTheme: 'crimson',
  },
];

// 16 Non-Generic High-Contrast Curated Institutional Themes for "Surprise Me" Engine
const SURPRISE_PALETTES = [
  { name: 'Oxford Midnight & Champagne Gold', primary: '#0f172a', secondary: '#d97706', accent: '#f59e0b', heroTheme: 'navy' },
  { name: 'Tokyo Obsidian & Electric Cyan', primary: '#090d16', secondary: '#06b6d4', accent: '#22d3ee', heroTheme: 'slate' },
  { name: 'Cambridge Pine & Warm Amber', primary: '#064e3b', secondary: '#d97706', accent: '#10b981', heroTheme: 'emerald' },
  { name: 'Royal Byzantine & Rose Copper', primary: '#4c1d95', secondary: '#f43f5e', accent: '#c084fc', heroTheme: 'indigo' },
  { name: 'Nordic Glacial & Deep Azure', primary: '#0c4a6e', secondary: '#38bdf8', accent: '#7dd3fc', heroTheme: 'navy' },
  { name: 'Kyoto Blossom & Slate Stone', primary: '#1e293b', secondary: '#e11d48', accent: '#fb7185', heroTheme: 'slate' },
  { name: 'Imperial Velvet & Canary Gold', primary: '#701a75', secondary: '#eab308', accent: '#f472b6', heroTheme: 'crimson' },
  { name: 'Harvard Crimson & Antique Brass', primary: '#881337', secondary: '#ca8a04', accent: '#fbbf24', heroTheme: 'crimson' },
  { name: 'Deep Atlantic & Coral Glow', primary: '#134e4a', secondary: '#f97316', accent: '#fdba74', heroTheme: 'emerald' },
  { name: 'Vibrant Ultraviolet & Neon Mint', primary: '#312e81', secondary: '#10b981', accent: '#34d399', heroTheme: 'indigo' },
  { name: 'Onyx Monolith & Pure Emerald', primary: '#18181b', secondary: '#059669', accent: '#34d399', heroTheme: 'slate' },
  { name: 'Bordeaux Wine & Sunset Orange', primary: '#4c0519', secondary: '#ea580c', accent: '#fb923c', heroTheme: 'crimson' },
  { name: 'Aegean Cobalt & Sunburst Amber', primary: '#1d4ed8', secondary: '#eab308', accent: '#60a5fa', heroTheme: 'navy' },
  { name: 'Scottish Highlands & Wild Heather', primary: '#3b0764', secondary: '#15803d', accent: '#a855f7', heroTheme: 'indigo' },
  { name: 'Titanium Stealth & Aurora Lime', primary: '#09090b', secondary: '#84cc16', accent: '#a3e635', heroTheme: 'slate' },
  { name: 'Swiss Alpine Teal & Sunset Glow', primary: '#083344', secondary: '#ea580c', accent: '#38bdf8', heroTheme: 'navy' },
];

const HERO_GRADIENTS = {
  navy: 'from-blue-50/60 via-slate-50/40 to-white',
  emerald: 'from-emerald-50/60 via-teal-50/30 to-white',
  slate: 'from-slate-100/70 via-slate-50/40 to-white',
  indigo: 'from-indigo-50/60 via-purple-50/30 to-white',
  crimson: 'from-rose-50/60 via-stone-50/40 to-white',
};

// 4 Sovereign Institutional Design Archetypes
const DESIGN_ARCHETYPES = [
  {
    id: 'ivy-league',
    name: 'Ivy League Classic',
    tagline: 'Collegiate prestige, warm ivory, and oxblood heraldry',
    primary: '#881337',
    secondary: '#4C0519',
    accent: '#D97706',
    heroTheme: 'crimson',
    badge: 'COLLEGIATE HERITAGE',
  },
  {
    id: 'polytechnic',
    name: 'Polytechnic Precision',
    tagline: 'Advanced STEM, architectural cobalt, and crisp grids',
    primary: '#1E3A8A',
    secondary: '#0284C7',
    accent: '#0D9488',
    heroTheme: 'navy',
    badge: 'ADVANCED STEM',
  },
  {
    id: 'oxford-heritage',
    name: 'Oxford Heritage',
    tagline: 'Enduring historic dignity, racing emerald quads, and gold foils',
    primary: '#064E3B',
    secondary: '#065F46',
    accent: '#B45309',
    heroTheme: 'emerald',
    badge: 'HISTORIC RIGOR',
  },
  {
    id: 'nordic-modern',
    name: 'Nordic Modernist',
    tagline: 'Ultra-clean porcelain canvas and deep graphite charcoal',
    primary: '#1E293B',
    secondary: '#475569',
    accent: '#E11D48',
    heroTheme: 'slate',
    badge: 'MODERN MINIMAL',
  },
];

// Curated Institutional Colloquiums & Research Dispatches
const CURATED_COLLOQUIUMS = [
  {
    title: 'International Colloquium on Autonomous Neural Architectures',
    date: '18 Nov 2026',
    venue: 'Sir C.V. Raman Main Auditorium',
    category: 'International Symposium',
    keynote: 'Dr. Arvind Swaminathan (ISRO Quantum Computing Cell)',
    badgeColor: 'border-blue-200 bg-blue-50 text-blue-800',
    description: 'Global symposium of computer scientists and neuro-engineers examining cryogenic neural architectures and real-time edge tensor inference.',
  },
  {
    title: 'National Hackathon: Edge Intelligence for Sustainable Agro-Telemetry',
    date: '25 Nov 2026',
    venue: 'Alan Turing Center for Incubation',
    category: 'Innovation Challenge',
    keynote: '₹5,00,000 Incubation Grant & Patent Mentorship',
    badgeColor: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    description: 'Inter-university engineering challenge focused on deploying sub-watt neural networks on edge compute nodes for real-time agricultural telemetry.',
  },
  {
    title: '32nd Annual University Convocation & President Citations',
    date: '04 Dec 2026',
    venue: 'Open-Air Convocation Amphitheater',
    category: 'Statutory Ceremony',
    keynote: 'Hon’ble Secretary to Ministry of Higher Education',
    badgeColor: 'border-amber-200 bg-amber-50 text-amber-800',
    description: 'Conferment of doctoral degrees, university gold medals, and honors citations to the graduating cohort of undergraduate and graduate scholars.',
  },
];

// Institutional Highlights Bento Cards Default Architecture
const DEFAULT_HIGHLIGHT_BENTO = [
  {
    id: 'highlight_bento_1',
    badge: 'Advanced Neural Systems & Supercomputing Lab',
    tag: 'Smart Campus Node',
    title: 'NVIDIA DGX Supercomputing & Robotics Incubation Core',
    description:
      'Dedicated research clusters featuring enterprise GPU supercomputers, autonomous aerial drone testbeds, and cleanroom fabrication benches where undergraduate and doctoral scholars pioneer real-world AI, quantum simulators, and aerospace telemetry.',
    metrics: [
      { value: '3.2 Petaflops', label: 'Supercomputing Throughput' },
      { value: '18+ Labs', label: 'Industry Co-Sponsored Hubs' },
      { value: '₹14.8 Cr', label: 'Funded Research Grants' },
    ],
  },
  {
    id: 'highlight_bento_2',
    icon: 'BookOpen',
    title: 'Central Digital Library & Research Archive',
    description:
      'Over 120,000 print volumes, IEEE Xplore, Scopus, ScienceDirect subscriptions, and 24/7 automated RFID study carrels.',
    footer: '14,000+ Peer-Reviewed Journals',
  },
];

const AVAILABLE_ICONS = [
  'Award',
  'Cpu',
  'BookOpen',
  'Users',
  'ShieldCheck',
  'Sparkles',
  'Building2',
  'Clock',
  'GraduationCap',
  'CheckCircle2',
];

const renderHighlightIcon = (iconName, className = 'w-4 h-4') => {
  switch (iconName) {
    case 'Award': return <Award className={className} />;
    case 'Cpu': return <Cpu className={className} />;
    case 'BookOpen': return <BookOpen className={className} />;
    case 'Users': return <Users className={className} />;
    case 'ShieldCheck': return <ShieldCheck className={className} />;
    case 'Sparkles': return <Sparkles className={className} />;
    case 'Building2': return <Building2 className={className} />;
    case 'Clock': return <Clock className={className} />;
    case 'CheckCircle2': return <CheckCircle2 className={className} />;
    case 'GraduationCap':
    default:
      return <GraduationCap className={className} />;
  }
};

// Layout mapping helpers
const NAVBAR_HEIGHT_CLASSES = {
  compact: 'h-14',
  standard: 'h-16',
  spacious: 'h-20',
};

const HERO_PADDING_CLASSES = {
  tight: 'py-16 lg:py-20',
  standard: 'py-20 lg:py-28',
  spacious: 'py-28 lg:py-36',
};

const CONTENT_WIDTH_CLASSES = {
  narrow: 'max-w-5xl',
  standard: 'max-w-6xl',
  wide: 'max-w-7xl',
};

const SECTION_SPACING_CLASSES = {
  compact: 'py-14 px-6',
  standard: 'py-20 px-6',
  spacious: 'py-28 px-6',
};

export default function TenantPublicPortal() {
  const { subdomain } = useParams();
  const navigate = useNavigate();
  const { success: toastSuccess, error: toastError } = useToast();

  const [loading, setLoading] = useState(true);
  const [portal, setPortal] = useState(null);
  const [isApplyModalOpen, setIsApplyModalOpen] = useState(false);
  const [applySubmitting, setApplySubmitting] = useState(false);
  const [applySuccessData, setApplySuccessData] = useState(null);
  const [customFieldValues, setCustomFieldValues] = useState({});
  const [activeSurpriseThemeName, setActiveSurpriseThemeName] = useState(null);
  const [selectedDegreeCategory, setSelectedDegreeCategory] = useState('all');
  const [selectedFacultyTab, setSelectedFacultyTab] = useState('all');
  const [programSearchQuery, setProgramSearchQuery] = useState('');
  const [viewportMode, setViewportMode] = useState('desktop'); // 'desktop' | 'tablet' | 'mobile'

  // In-Place Visual Canvas Mode States
  const [isCanvasEditMode, setIsCanvasEditMode] = useState(() => {
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      return sp.get('canvas') === '1' || sp.get('edit') === '1';
    }
    return false;
  });
  const [activeStyleModal, setActiveStyleModal] = useState({ isOpen: false, sectionId: '', sectionTitle: '' });
  const [isBlockTemplateModalOpen, setIsBlockTemplateModalOpen] = useState(false);
  const [insertSectionIndex, setInsertSectionIndex] = useState(null);
  const [isThemeModalOpen, setIsThemeModalOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [saveLoading, setSaveLoading] = useState(false);
  const [editableConfig, setEditableConfig] = useState(null);

  // Track window width for responsive drawer shift
  const [windowWidth, setWindowWidth] = useState(
    typeof window !== 'undefined' ? window.innerWidth : 1200
  );

  useEffect(() => {
    const handleResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // New program modal state in editor
  const [newProgram, setNewProgram] = useState({
    title: '',
    degree: 'Undergraduate',
    duration: '4 Years',
    seats: 60,
    eligibility: '10+2 with Science stream or equivalent',
  });
  const [showAddProgramForm, setShowAddProgramForm] = useState(false);

  // New Highlight card state in editor
  const [newHighlight, setNewHighlight] = useState({
    title: '',
    description: '',
    icon: 'Award',
  });
  const [showAddHighlightForm, setShowAddHighlightForm] = useState(false);

  // New Checklist item in About editor
  const [newChecklistItem, setNewChecklistItem] = useState({
    text: '',
    icon: 'CheckCircle2',
  });

  // New Dynamic Custom Field state in editor
  const [newCustomField, setNewCustomField] = useState({
    fieldKey: '',
    label: '',
    fieldType: 'text',
    required: false,
    optionsStr: '',
    placeholder: '',
    helpText: '',
  });
  const [showAddCustomFieldForm, setShowAddCustomFieldForm] = useState(false);

  // Admission application state
  const [applicantForm, setApplicantForm] = useState({
    applicantName: '',
    email: '',
    phone: '',
    dateOfBirth: '',
    category: 'General',
    desiredCourseId: '',
    class10Percentage: '',
    class12Percentage: '',
    entranceExamScore: '',
    address: '',
  });

  // Check if current user is an admin authorized to edit this tenant's website
  const isTenantAdmin = useMemo(() => {
    try {
      const userRole = localStorage.getItem('role');
      const token = localStorage.getItem('token');
      if (!token) return false;
      if (userRole === 'super_admin') return true;
      if (userRole === 'admin') {
        const storedUser = JSON.parse(localStorage.getItem('user') || '{}');
        if (!portal) return true;
        return storedUser?.tenantId === portal.id || !storedUser?.tenantId;
      }
      return false;
    } catch {
      return false;
    }
  }, [portal]);

  const fetchPortalData = async (targetSubdomain) => {
    try {
      setLoading(true);
      const res = await api.get(`/tenant/public/portal/${targetSubdomain}`);
      if (res.data?.success) {
        const p = res.data.portal;
        setPortal(p);

        // Initialize editable CMS draft
        setEditableConfig({
          themeColors: {
            primary: p.cms?.themeColors?.primary || p.branding?.primaryColor || '#0f766e',
            secondary: p.cms?.themeColors?.secondary || '#047857',
            accent: p.cms?.themeColors?.accent || '#2563eb',
            heroTheme: p.cms?.themeColors?.heroTheme || 'navy',
          },
          layoutConfig: {
            navbarHeight: p.cms?.layoutConfig?.navbarHeight || 'standard',
            heroLayout: p.cms?.layoutConfig?.heroLayout || 'editorial',
            heroPadding: p.cms?.layoutConfig?.heroPadding || 'standard',
            contentWidth: p.cms?.layoutConfig?.contentWidth || 'standard',
            sectionSpacing: p.cms?.layoutConfig?.sectionSpacing || 'standard',
          },
          navbarConfig: {
            brandTitleOverride: p.cms?.navbarConfig?.brandTitleOverride || '',
            brandSubtitleOverride: p.cms?.navbarConfig?.brandSubtitleOverride || '',
            showNaacBadge: p.cms?.navbarConfig?.showNaacBadge !== false,
            ctaButtonText: p.cms?.navbarConfig?.ctaButtonText || 'Apply Online',
            loginButtonText: p.cms?.navbarConfig?.loginButtonText || 'Sign In',
          },
          aboutConfig: {
            badgeText: p.cms?.aboutConfig?.badgeText || 'About Our Institution',
            title: p.cms?.aboutConfig?.title || 'Inspiring Academic Excellence, Innovation & Character',
            paragraphs: p.cms?.aboutConfig?.paragraphs?.length
              ? p.cms.aboutConfig.paragraphs
              : [
                p.cms?.aboutHtml || `${p.name} is a premier educational institution committed to comprehensive student growth, cutting-edge pedagogy, and academic rigor.`,
                'Our campus integrates state-of-the-art laboratory infrastructure, dynamic industry partnerships, and forward-looking research hubs designed to nurture ethical leadership and high-impact scholarship.'
              ],
            checklist: p.cms?.aboutConfig?.checklist?.length
              ? p.cms.aboutConfig.checklist
              : [
                { text: 'UGC Recognized & AICTE Approved Curriculum Standards', icon: 'Award' },
                { text: 'Continuous Internal Assessment & Vector-Safe Biometric Integrity', icon: 'ShieldCheck' },
                { text: 'Automated Online Fee Collection & Transparent Scholarship Concessions', icon: 'CheckCircle2' }
              ],
            deanCard: p.cms?.aboutConfig?.deanCard || {
              title: 'Academic Leadership',
              subtitle: 'Office of the Provost & Dean',
              quote: 'Our educational philosophy marries uncompromising mathematical and engineering rigor with practical societal impact, cultivating graduates who lead with competence and conscience.',
              author: 'Board of Academic Governors',
              footnote: 'EST. 1994',
            },
          },
          customFieldsConfig: p.cms?.customFieldsConfig || [],
          sectionVisibility: {
            hero: p.cms?.sectionVisibility?.hero !== false,
            stats: p.cms?.sectionVisibility?.stats !== false,
            about: p.cms?.sectionVisibility?.about !== false,
            programs: p.cms?.sectionVisibility?.programs !== false,
            highlights: p.cms?.sectionVisibility?.highlights !== false,
            admissions: p.cms?.sectionVisibility?.admissions !== false,
            contact: p.cms?.sectionVisibility?.contact !== false,
          },
          customBadge: p.cms?.customBadge || 'Admissions Open for Academic Year 2026-27',
          heroTitle: p.cms?.heroTitle || `Welcome to ${p.name}`,
          heroSubtitle:
            p.cms?.heroSubtitle ||
            'Empowering the next generation of engineers, leaders, and innovators through world-class academic excellence.',
          aboutHtml:
            p.cms?.aboutHtml ||
            `${p.name} is a premier educational institution committed to comprehensive student growth, cutting-edge pedagogy, and academic rigor.`,
          admissionsOpen: p.cms?.admissionsOpen !== false,
          admissionsNotice:
            p.cms?.admissionsNotice ||
            'Applications for the upcoming academic session are now open. Apply online through our official intake portal.',
          programsOffered: p.cms?.programsOffered || [],
          highlights: p.cms?.highlights || [
            { icon: 'Award', title: 'Accredited Curriculum', description: 'Industry-mapped syllabus updated annually with autonomous board standards.' },
            { icon: 'ShieldCheck', title: 'Biometric Integrity', description: 'High-assurance face and QR identity verification across all campus facilities.' },
            { icon: 'Users', title: 'Distinguished Faculty', description: 'Learn directly from doctorates, seasoned researchers, and active corporate mentors.' },
            { icon: 'GraduationCap', title: 'Placement Leadership', description: 'Consistent top tier institutional recruitment with 200+ visiting enterprises.' },
          ],
          contactPhone: p.cms?.contactPhone || p.contact?.phone || '',
          contactEmail: p.cms?.contactEmail || p.contact?.email || '',
          campusAddress: p.cms?.campusAddress || p.contact?.address || '',
          sectionOrder: p.cms?.sectionOrder?.length ? p.cms.sectionOrder : DEFAULT_SECTION_ORDER,
          sectionStyles: p.cms?.sectionStyles || {},
          institutionalStanding: p.cms?.institutionalStanding || DEFAULT_INSTITUTIONAL_STANDING,
          complianceBadges: p.cms?.complianceBadges?.length
            ? p.cms.complianceBadges
            : ['UGC Autonomous 12(B)', 'AICTE Tier-1 Accreditations', '100% Outcome-Based CBCS'],
          highlightsBento: p.cms?.highlightsBento || DEFAULT_HIGHLIGHT_BENTO,
          colloquiums: p.cms?.colloquiums || CURATED_COLLOQUIUMS,
          customSections: p.cms?.customSections || [],
        });
      } else {
        toastError('Institution portal not found');
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to load institution portal');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let targetSubdomain = subdomain;
    if (!targetSubdomain) {
      const storedSubdomain = localStorage.getItem('tenantSubdomain');
      if (storedSubdomain && storedSubdomain !== 'demo') {
        targetSubdomain = storedSubdomain;
      } else {
        const hostname = window.location.hostname;
        const isIpAddress = /^(\d{1,3}\.){3}\d{1,3}$/.test(hostname);
        const hostParts = hostname.split('.');
        if (!isIpAddress && hostParts.length > 2 && hostParts[0] !== 'www' && hostParts[0] !== 'localhost') {
          targetSubdomain = hostParts[0];
        } else {
          targetSubdomain = storedSubdomain || 'apex';
        }
      }
    }
    fetchPortalData(targetSubdomain);
  }, [subdomain]);

  // Magic "Surprise Me" Theme Matchmaker
  const handleSurpriseMe = () => {
    const currentPrimary = editableConfig?.themeColors?.primary?.toLowerCase();
    const available = SURPRISE_PALETTES.filter(
      (p) => p.primary.toLowerCase() !== currentPrimary
    );
    const picked = available[Math.floor(Math.random() * available.length)] || SURPRISE_PALETTES[0];

    setEditableConfig((prev) => ({
      ...prev,
      themeColors: {
        primary: picked.primary,
        secondary: picked.secondary,
        accent: picked.accent,
        heroTheme: picked.heroTheme,
      },
    }));
    setActiveSurpriseThemeName(picked.name);
    toastSuccess(`✨ Applied Magic Theme: ${picked.name}`);
  };

  // Submit Admission Application
  const handleApplySubmit = async (e) => {
    e.preventDefault();
    if (!applicantForm.applicantName || !applicantForm.email || !applicantForm.phone) {
      toastError('Please fill in all required contact information.');
      return;
    }

    // Validate dynamic custom fields
    const dynamicFields = (portal?.cms?.customFieldsConfig) || (editableConfig?.customFieldsConfig) || [];
    for (const f of dynamicFields) {
      if (f.required) {
        const val = customFieldValues[f.fieldKey];
        if (val === undefined || val === null || val === '' || (f.fieldType === 'boolean' && !val)) {
          toastError(`"${f.label || f.fieldKey}" is required.`);
          return;
        }
      }
    }

    try {
      setApplySubmitting(true);
      const res = await api.post('/admissions/apply', {
        ...applicantForm,
        courseId: applicantForm.desiredCourseId,
        desiredCourseId: applicantForm.desiredCourseId,
        tenantId: portal?.id,
        class10Percentage: parseFloat(applicantForm.class10Percentage) || 0,
        class12Percentage: parseFloat(applicantForm.class12Percentage) || 0,
        entranceExamScore: parseFloat(applicantForm.entranceExamScore) || 0,
        customFields: customFieldValues,
      });

      if (res.data?.success) {
        setApplySuccessData(res.data.application);
        toastSuccess('Application submitted successfully!');
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to submit admission application');
    } finally {
      setApplySubmitting(false);
    }
  };

  // Save changes from layout editor & in-place visual canvas
  const handleSaveLayout = async () => {
    try {
      setSaveLoading(true);
      const resolvedTenantId = portal?._id || portal?.id || portal?.tenantId || '';
      const cleanAboutConfig = {
        ...(editableConfig?.aboutConfig || {}),
        deanCard: editableConfig?.aboutConfig?.deanCard || currentConfig?.aboutConfig?.deanCard || {
          title: 'Academic Leadership',
          subtitle: 'Office of the Provost & Dean',
          quote: 'Our educational philosophy marries uncompromising mathematical and engineering rigor with practical societal impact, cultivating graduates who lead with competence and conscience.',
          author: 'Board of Academic Governors',
          footnote: 'EST. 1994',
        },
      };

      const payload = {
        ...editableConfig,
        aboutConfig: cleanAboutConfig,
        tenantId: resolvedTenantId,
        _id: resolvedTenantId,
        subdomain: portal?.subdomain || subdomain || '',
        sectionOrder: activeSectionOrder,
        sectionVisibility: sections,
        sectionStyles: editableConfig?.sectionStyles || currentConfig?.sectionStyles || {},
        institutionalStanding: editableConfig?.institutionalStanding || currentConfig?.institutionalStanding || DEFAULT_INSTITUTIONAL_STANDING,
        customSections: editableConfig?.customSections || currentConfig?.customSections || [],
      };
      const res = await api.put('/tenant/landing-page-config', payload);
      if (res.data?.success) {
        toastSuccess('Website layout & visual canvas changes published successfully!');
        const updated = res.data.landingPageConfig || payload;
        setPortal((prev) => ({
          ...prev,
          cms: {
            ...prev.cms,
            ...updated,
          },
          landingPageConfig: {
            ...prev.landingPageConfig,
            ...updated,
          },
        }));
        setEditableConfig((prev) => ({
          ...prev,
          ...updated,
        }));
      }
    } catch (err) {
      toastError(err.response?.data?.message || 'Failed to save website layout changes');
    } finally {
      setSaveLoading(false);
    }
  };

  // Discard draft and reset to saved portal config
  const handleDiscardChanges = () => {
    if (!portal) return;
    setEditableConfig({
      themeColors: {
        primary: portal.cms?.themeColors?.primary || portal.branding?.primaryColor || '#0f766e',
        secondary: portal.cms?.themeColors?.secondary || '#047857',
        accent: portal.cms?.themeColors?.accent || '#2563eb',
        heroTheme: portal.cms?.themeColors?.heroTheme || 'navy',
      },
      layoutConfig: {
        navbarHeight: portal.cms?.layoutConfig?.navbarHeight || 'standard',
        heroLayout: portal.cms?.layoutConfig?.heroLayout || 'editorial',
        heroPadding: portal.cms?.layoutConfig?.heroPadding || 'standard',
        contentWidth: portal.cms?.layoutConfig?.contentWidth || 'standard',
        sectionSpacing: portal.cms?.layoutConfig?.sectionSpacing || 'standard',
      },
      navbarConfig: {
        brandTitleOverride: portal.cms?.navbarConfig?.brandTitleOverride || '',
        brandSubtitleOverride: portal.cms?.navbarConfig?.brandSubtitleOverride || '',
        showNaacBadge: portal.cms?.navbarConfig?.showNaacBadge !== false,
        ctaButtonText: portal.cms?.navbarConfig?.ctaButtonText || 'Apply Online',
        loginButtonText: portal.cms?.navbarConfig?.loginButtonText || 'Sign In',
      },
      aboutConfig: {
        badgeText: portal.cms?.aboutConfig?.badgeText || 'About Our Institution',
        title: portal.cms?.aboutConfig?.title || 'Inspiring Academic Excellence, Innovation & Character',
        paragraphs: portal.cms?.aboutConfig?.paragraphs?.length
          ? portal.cms.aboutConfig.paragraphs
          : [
            portal.cms?.aboutHtml || `${portal.name} is a premier educational institution committed to comprehensive student growth, cutting-edge pedagogy, and academic rigor.`,
            'Our campus integrates state-of-the-art laboratory infrastructure, dynamic industry partnerships, and forward-looking research hubs designed to nurture ethical leadership and high-impact scholarship.'
          ],
        checklist: portal.cms?.aboutConfig?.checklist?.length
          ? portal.cms.aboutConfig.checklist
          : [
            { text: 'UGC Recognized & AICTE Approved Curriculum Standards', icon: 'Award' },
            { text: 'Continuous Internal Assessment & Vector-Safe Biometric Integrity', icon: 'ShieldCheck' },
            { text: 'Automated Online Fee Collection & Transparent Scholarship Concessions', icon: 'CheckCircle2' }
          ],
        deanCard: portal.cms?.aboutConfig?.deanCard || {
          title: 'Academic Leadership',
          subtitle: 'Office of the Provost & Dean',
          quote: 'Our educational philosophy marries uncompromising mathematical and engineering rigor with practical societal impact, cultivating graduates who lead with competence and conscience.',
          author: 'Board of Academic Governors',
          footnote: 'EST. 1994',
        },
      },
      customFieldsConfig: portal.cms?.customFieldsConfig || [],
      sectionVisibility: {
        hero: portal.cms?.sectionVisibility?.hero !== false,
        stats: portal.cms?.sectionVisibility?.stats !== false,
        about: portal.cms?.sectionVisibility?.about !== false,
        programs: portal.cms?.sectionVisibility?.programs !== false,
        highlights: portal.cms?.sectionVisibility?.highlights !== false,
        admissions: portal.cms?.sectionVisibility?.admissions !== false,
        contact: portal.cms?.sectionVisibility?.contact !== false,
      },
      customBadge: portal.cms?.customBadge || 'Admissions Open for Academic Year 2026-27',
      heroTitle: portal.cms?.heroTitle || `Welcome to ${portal.name}`,
      heroSubtitle:
        portal.cms?.heroSubtitle ||
        'Empowering the next generation of engineers, leaders, and innovators through world-class academic excellence.',
      aboutHtml:
        portal.cms?.aboutHtml ||
        `${portal.name} is a premier educational institution committed to comprehensive student growth, cutting-edge pedagogy, and academic rigor.`,
      admissionsOpen: portal.cms?.admissionsOpen !== false,
      admissionsNotice:
        portal.cms?.admissionsNotice ||
        'Applications for the upcoming academic session are now open. Apply online through our official intake portal.',
      programsOffered: portal.cms?.programsOffered || [],
      highlights: portal.cms?.highlights || [],
      contactPhone: portal.cms?.contactPhone || portal.contact?.phone || '',
      contactEmail: portal.cms?.contactEmail || portal.contact?.email || '',
      campusAddress: portal.cms?.campusAddress || portal.contact?.address || '',
      sectionOrder: portal.cms?.sectionOrder?.length ? portal.cms.sectionOrder : DEFAULT_SECTION_ORDER,
      sectionStyles: portal.cms?.sectionStyles || {},
      institutionalStanding: portal.cms?.institutionalStanding || DEFAULT_INSTITUTIONAL_STANDING,
      complianceBadges: portal.cms?.complianceBadges?.length
        ? portal.cms.complianceBadges
        : ['UGC Autonomous 12(B)', 'AICTE Tier-1 Accreditations', '100% Outcome-Based CBCS'],
      highlightsBento: portal.cms?.highlightsBento || DEFAULT_HIGHLIGHT_BENTO,
      colloquiums: portal.cms?.colloquiums || CURATED_COLLOQUIUMS,
      customSections: portal.cms?.customSections || [],
    });
    setActiveSurpriseThemeName(null);
    toastSuccess('Draft changes reverted');
  };

  // Canvas Builder Handlers
  const handleMoveSection = (sectionId, direction) => {
    setEditableConfig((prev) => {
      const order = (prev?.sectionOrder?.length ? prev.sectionOrder : (activeSectionOrder || DEFAULT_SECTION_ORDER)).slice();
      const idx = order.indexOf(sectionId);
      if (idx === -1) return prev;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= order.length) return prev;
      const temp = order[idx];
      order[idx] = order[targetIdx];
      order[targetIdx] = temp;
      return { ...prev, sectionOrder: order };
    });
  };

  const handleToggleSectionVisibility = (sectionKey) => {
    setEditableConfig((prev) => {
      const currentVal = sections[sectionKey] !== false;
      const nextVal = !currentVal;
      return {
        ...prev,
        sections: {
          ...(prev?.sections || {}),
          [sectionKey]: nextVal,
        },
        sectionVisibility: {
          ...(prev?.sectionVisibility || {}),
          [sectionKey]: nextVal,
        },
      };
    });
  };

  const handleSaveSectionStyles = (sectionId, styles) => {
    const targetId = typeof sectionId === 'string' ? sectionId : activeStyleModal.sectionId;
    const targetStyles = typeof sectionId === 'object' && sectionId !== null ? sectionId : styles;

    setEditableConfig((prev) => {
      const nextStyles = {
        ...(prev?.sectionStyles || {}),
        [targetId]: targetStyles,
      };

      let nextStanding = prev?.institutionalStanding;
      if (targetId === 'quad_image') {
        nextStanding = {
          ...(prev?.institutionalStanding || {}),
          quadImage: {
            ...(prev?.institutionalStanding?.quadImage || {}),
            url: targetStyles?.backgroundImage || targetStyles?.bgImage || targetStyles?.url || '',
          },
        };
      }

      return {
        ...prev,
        sectionStyles: nextStyles,
        ...(nextStanding ? { institutionalStanding: nextStanding } : {}),
      };
    });
    toastSuccess('Section background style updated');
  };

  const handleAddCustomSection = (template, optionalIdx = null) => {
    const targetIdx =
      typeof optionalIdx === 'number'
        ? optionalIdx
        : typeof insertSectionIndex === 'number'
          ? insertSectionIndex
          : null;

    const newSectionId = `custom_${Date.now()}`;
    const newSection = {
      ...template.defaultData,
      id: newSectionId,
      type: template.id,
      isActive: true,
    };

    setEditableConfig((prev) => {
      const currentSections = [...(prev?.customSections || [])];
      currentSections.push(newSection);

      const currentOrder = (
        prev?.sectionOrder?.length
          ? prev.sectionOrder
          : (activeSectionOrder || DEFAULT_SECTION_ORDER)
      ).slice();

      if (typeof targetIdx === 'number' && targetIdx >= 0 && targetIdx <= currentOrder.length) {
        currentOrder.splice(targetIdx, 0, newSectionId);
      } else {
        currentOrder.push(newSectionId);
      }

      return {
        ...prev,
        customSections: currentSections,
        sectionOrder: currentOrder,
      };
    });
    setInsertSectionIndex(null);
    toastSuccess(`New ${template.name} block added to canvas!`);
  };

  const handleDeleteCustomSection = (sectionId) => {
    setEditableConfig((prev) => ({
      ...prev,
      customSections: (prev?.customSections || []).filter((s) => s.id !== sectionId),
      sectionOrder: (prev?.sectionOrder || []).filter((id) => id !== sectionId),
    }));
    toastSuccess('Section removed from canvas');
  };

  const handleUpdateCustomSection = (sectionId, updatedData) => {
    setEditableConfig((prev) => ({
      ...prev,
      customSections: (prev?.customSections || []).map((s) => (s.id === sectionId ? updatedData : s)),
    }));
  };

  // Add program helper
  const handleAddProgram = (e) => {
    e.preventDefault();
    if (!newProgram.title) {
      toastError('Program title is required');
      return;
    }
    setEditableConfig((prev) => ({
      ...prev,
      programsOffered: [...(prev.programsOffered || []), { ...newProgram, isActive: true }],
    }));
    setNewProgram({
      title: '',
      degree: 'Undergraduate',
      duration: '4 Years',
      seats: 60,
      eligibility: '10+2 with Science stream or equivalent',
    });
    setShowAddProgramForm(false);
    toastSuccess('New program added to list');
  };

  // Remove program helper
  const handleRemoveProgram = (index) => {
    setEditableConfig((prev) => ({
      ...prev,
      programsOffered: prev.programsOffered.filter((_, i) => i !== index),
    }));
  };

  // Add Highlight Card helper
  const handleAddHighlight = (e) => {
    e.preventDefault();
    if (!newHighlight.title) {
      toastError('Highlight title is required');
      return;
    }
    setEditableConfig((prev) => ({
      ...prev,
      highlights: [...(prev.highlights || []), { ...newHighlight }],
    }));
    setNewHighlight({ title: '', description: '', icon: 'Award' });
    setShowAddHighlightForm(false);
    toastSuccess('New highlight card added');
  };

  const handleRemoveHighlight = (index) => {
    setEditableConfig((prev) => ({
      ...prev,
      highlights: prev.highlights.filter((_, i) => i !== index),
    }));
  };

  // Add Checklist item in About helper
  const handleAddChecklistItem = (e) => {
    e.preventDefault();
    if (!newChecklistItem.text) {
      toastError('Checklist item text is required');
      return;
    }
    setEditableConfig((prev) => ({
      ...prev,
      aboutConfig: {
        ...prev.aboutConfig,
        checklist: [...(prev.aboutConfig?.checklist || []), { ...newChecklistItem }],
      },
    }));
    setNewChecklistItem({ text: '', icon: 'CheckCircle2' });
    toastSuccess('Checklist item added');
  };

  const handleRemoveChecklistItem = (index) => {
    setEditableConfig((prev) => ({
      ...prev,
      aboutConfig: {
        ...prev.aboutConfig,
        checklist: prev.aboutConfig?.checklist?.filter((_, i) => i !== index) || [],
      },
    }));
  };

  // Dynamic Custom Field helper
  const handleAddCustomField = (e) => {
    e.preventDefault();
    if (!newCustomField.label || !newCustomField.fieldKey) {
      toastError('Field label and key are required');
      return;
    }
    const cleanKey = newCustomField.fieldKey.trim().replace(/[^a-zA-Z0-9_]/g, '_');
    const options = newCustomField.fieldType === 'select'
      ? newCustomField.optionsStr.split(',').map((s) => s.trim()).filter(Boolean)
      : [];

    const fieldObj = {
      fieldKey: cleanKey,
      label: newCustomField.label.trim(),
      fieldType: newCustomField.fieldType,
      required: Boolean(newCustomField.required),
      options,
      placeholder: newCustomField.placeholder.trim(),
      helpText: newCustomField.helpText.trim(),
    };

    setEditableConfig((prev) => ({
      ...prev,
      customFieldsConfig: [...(prev.customFieldsConfig || []), fieldObj],
    }));
    setNewCustomField({
      fieldKey: '',
      label: '',
      fieldType: 'text',
      required: false,
      optionsStr: '',
      placeholder: '',
      helpText: '',
    });
    setShowAddCustomFieldForm(false);
    toastSuccess('New custom field added for prospective admissions');
  };

  const handleRemoveCustomField = (index) => {
    setEditableConfig((prev) => ({
      ...prev,
      customFieldsConfig: prev.customFieldsConfig.filter((_, i) => i !== index),
    }));
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900 text-white">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-10 h-10 text-emerald-400 animate-spin" />
          <p className="text-sm font-semibold text-slate-300">Loading campus website...</p>
        </div>
      </div>
    );
  }

  if (!portal) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <Card className="max-w-md p-8 text-center space-y-4">
          <Building2 className="w-12 h-12 text-slate-400 mx-auto" />
          <h2 className="text-xl font-bold text-slate-800">Institution Portal Not Found</h2>
          <p className="text-sm text-slate-600">
            The requested institution website is either inactive or does not exist.
          </p>
          <Button onClick={() => navigate('/')} variant="outline" className="w-full">
            Return to AttendEase Home
          </Button>
        </Card>
      </div>
    );
  }

  // Active theme and layout parameters (use editableConfig if in edit mode for live reactive preview)
  const currentConfig = isCanvasEditMode && editableConfig ? editableConfig : (portal.cms || portal.landingPageConfig || {});
  const activeThemeColors = currentConfig?.themeColors || {
    primary: '#0f766e',
    secondary: '#047857',
    accent: '#2563eb',
    heroTheme: 'navy',
  };

  const activeLayout = currentConfig?.layoutConfig || {
    navbarHeight: 'standard',
    heroLayout: 'editorial',
    heroPadding: 'standard',
    contentWidth: 'standard',
    sectionSpacing: 'standard',
  };

  const activeHeroGradient = HERO_GRADIENTS[activeThemeColors.heroTheme] || HERO_GRADIENTS.navy;
  const navbarHeightClass = NAVBAR_HEIGHT_CLASSES[activeLayout.navbarHeight] || NAVBAR_HEIGHT_CLASSES.standard;
  const heroPaddingClass = HERO_PADDING_CLASSES[activeLayout.heroPadding] || HERO_PADDING_CLASSES.standard;
  const contentWidthClass = CONTENT_WIDTH_CLASSES[activeLayout.contentWidth] || CONTENT_WIDTH_CLASSES.standard;
  const sectionSpacingClass = SECTION_SPACING_CLASSES[activeLayout.sectionSpacing] || SECTION_SPACING_CLASSES.standard;

  const sections = {
    hero: true,
    stats: true,
    about: true,
    programs: true,
    highlights: true,
    events: true,
    colloquiums: true,
    admissions: true,
    contact: true,
    navbar: true,
    ...(portal.cms?.sectionVisibility || portal.landingPageConfig?.sectionVisibility || {}),
    ...(currentConfig?.sectionVisibility || currentConfig?.sections || {}),
    ...(editableConfig?.sectionVisibility || editableConfig?.sections || {}),
  };

  const branding = portal.branding || {};
  const collegeMetadata = portal.collegeMetadata || {};
  const contact = portal.contact || {};
  const name = portal.name || 'AttendEase Partner Institution';
  const logo = branding?.logo;

  // Resolved Navbar Config
  const navbarBrandTitle = currentConfig?.navbarConfig?.brandTitleOverride || portal.branding?.institutionName || name;
  const navbarBrandSubtitle = currentConfig?.navbarConfig?.brandSubtitleOverride || 'Official Campus Website';
  const showNaacBadge = currentConfig?.navbarConfig?.showNaacBadge !== false;
  const navbarCtaText = currentConfig?.navbarConfig?.ctaButtonText || 'Apply Online';
  const navbarLoginText = currentConfig?.navbarConfig?.loginButtonText || 'Sign In';

  // In-Place Visual Canvas States & Configurations
  const institutionalStanding =
    editableConfig?.institutionalStanding ||
    currentConfig?.institutionalStanding ||
    DEFAULT_INSTITUTIONAL_STANDING;
  const sectionStyles = editableConfig?.sectionStyles || currentConfig?.sectionStyles || {};

  // Color darkness analyzer for high contrast text adaptation
  const isColorDark = (hex) => {
    if (!hex || typeof hex !== 'string') return false;
    if (hex.startsWith('rgb')) {
      const parts = hex.match(/\d+/g);
      if (parts && parts.length >= 3) {
        const r = parseInt(parts[0], 10);
        const g = parseInt(parts[1], 10);
        const b = parseInt(parts[2], 10);
        return (r * 299 + g * 587 + b * 114) / 1000 < 140;
      }
    }
    const clean = hex.replace('#', '').trim();
    if (clean.length === 3) {
      const r = parseInt(clean[0] + clean[0], 16);
      const g = parseInt(clean[1] + clean[1], 16);
      const b = parseInt(clean[2] + clean[2], 16);
      return (r * 299 + g * 587 + b * 114) / 1000 < 140;
    }
    if (clean.length === 6) {
      const r = parseInt(clean.substring(0, 2), 16);
      const g = parseInt(clean.substring(2, 4), 16);
      const b = parseInt(clean.substring(4, 6), 16);
      return (r * 299 + g * 587 + b * 114) / 1000 < 140;
    }
    return false;
  };

  // Unified section atmosphere and background styling engine
  const getSectionBg = (secId) => {
    const styles = editableConfig?.sectionStyles?.[secId] || currentConfig?.sectionStyles?.[secId] || {};
    const rawImg = styles.backgroundImage || styles.bgImage;
    const img = resolveAssetUrl(rawImg);
    const isImg = (styles.bgMode === 'image' || Boolean(rawImg)) && Boolean(img);
    const hasExplicitTextColor = Boolean(styles.textColor);
    const isDark =
      styles.textColor === '#ffffff' ||
      styles.textColor?.toLowerCase() === 'white' ||
      (isImg && (!styles.textColor || styles.textColor === '#ffffff' || styles.textColor === 'white')) ||
      (styles.bgColor && isColorDark(styles.bgColor));

    return {
      hasImage: isImg,
      imageUrl: img,
      isDark,
      hasExplicitBg: Boolean(isImg || styles.bgColor),
      hasExplicitTextColor,
      style: isImg
        ? {
            backgroundImage: `url("${img}")`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            backgroundColor: styles.bgColor || undefined,
            color: styles.textColor || undefined,
          }
        : {
            backgroundColor: styles.bgColor || undefined,
            color: styles.textColor || undefined,
          },
      overlayOpacity: (styles.overlayOpacity ?? 40) / 100,
      textColor: styles.textColor || undefined,
      bgColor: styles.bgColor || undefined,
    };
  };
  const customSections = editableConfig?.customSections || currentConfig?.customSections || [];
  const standardSectionKeys = ['hero', 'about', 'programs', 'highlights', 'colloquiums', 'admissions', 'contact'];
  const customSectionList = editableConfig?.customSections || currentConfig?.customSections || [];
  const customSectionKeys = customSectionList.map((cs) => cs.id);

  const rawOrder = (editableConfig?.sectionOrder?.length > 0
    ? editableConfig.sectionOrder
    : currentConfig?.sectionOrder?.length > 0
      ? currentConfig.sectionOrder
      : DEFAULT_SECTION_ORDER
  ).filter(Boolean);

  const validKeys = new Set([...standardSectionKeys, ...customSectionKeys]);
  const deduped = [];
  rawOrder.forEach((k) => {
    if (validKeys.has(k) && !deduped.includes(k)) {
      deduped.push(k);
    }
  });
  standardSectionKeys.forEach((k) => {
    if (!deduped.includes(k)) deduped.push(k);
  });
  customSectionKeys.forEach((k) => {
    if (!deduped.includes(k)) deduped.push(k);
  });
  const activeSectionOrder = deduped;

  // Viewport mode responsiveness helpers (Simulated mobile/tablet or real small screens)
  const isSimulatedMobile = viewportMode === 'mobile';
  const isSimulatedTablet = viewportMode === 'tablet';
  const isCompact = isSimulatedMobile || isSimulatedTablet || windowWidth < 1024;


  // In-Place Canvas Builder: Dynamic Section Renderers
  const renderHeroSection = (sIdx) => {
    const heroBg = getSectionBg('hero');
    const standingCardBg = getSectionBg('standing_card');
    const hasCardExplicitBg = standingCardBg.hasExplicitBg || standingCardBg.hasExplicitTextColor;
    const isCardDark = hasCardExplicitBg ? standingCardBg.isDark : heroBg.isDark;
    return (
      <section
        id="hero"
        className={`relative ${heroPaddingClass} px-6 overflow-hidden ${
          heroBg.hasImage ? '' : `bg-gradient-to-b ${activeHeroGradient}`
        } text-slate-900 border-b border-slate-200/80 transition-colors duration-500`}
        style={heroBg.style}
      >
        {/* Custom Background Darkness Overlay if configured */}
        {heroBg.hasImage && (
          <div
            className="absolute inset-0 bg-slate-950 pointer-events-none"
            style={{ opacity: heroBg.overlayOpacity }}
          />
        )}

        {/* Subtle architectural dot-matrix coordinate pattern */}
        {!heroBg.hasImage && !heroBg.bgColor && (
          <div className="absolute inset-0 bg-[radial-gradient(#0f172a08_1px,transparent_1px)] [background-size:24px_24px] pointer-events-none opacity-60" />
        )}

        {/* Section Controls in Canvas Edit Mode */}
        {isCanvasEditMode && (
          <CanvasSectionControls
            id="hero"
            title="Hero Banner"
            canMoveUp={sIdx > 0}
            canMoveDown={sIdx < activeSectionOrder.length - 1}
            onMoveUp={() => handleMoveSection('hero', 'up')}
            onMoveDown={() => handleMoveSection('hero', 'down')}
            onStyle={() =>
              setActiveStyleModal({
                isOpen: true,
                sectionId: 'hero',
                sectionTitle: 'Hero Banner Atmosphere',
              })
            }
            onToggleHide={() => handleToggleSectionVisibility('hero')}
            isHidden={sections.hero === false}
          />
        )}

        {/* 1. ASYMMETRIC EDITORIAL LAYOUT */}
        {activeLayout.heroLayout === 'editorial' && (
          <div className={`w-full ${contentWidthClass} mx-auto relative z-10`}>
            <div className={`grid ${isCompact ? 'grid-cols-1 gap-8' : 'grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_400px] gap-8 lg:gap-12'} items-start`}>
              <div className="space-y-6 text-left min-w-0 w-full overflow-hidden">
                {/* Prestigious Editorial Metadata Tag */}
                <div
                  style={{ color: heroBg.textColor || undefined }}
                  className={`inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-1.5 rounded-full text-[10px] sm:text-xs font-semibold ${heroBg.isDark ? 'bg-white/10 text-white border-white/20' : 'bg-white text-slate-800 border-slate-200'} border shadow-2xs font-mono max-w-full whitespace-nowrap overflow-hidden`}
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                  <span className="truncate">
                    <InlineEditText
                      value={editableConfig?.customBadge ?? currentConfig?.customBadge ?? `[ ESTD. 1994 // ACCREDITED GRADE A++ // AISHE ${portal.code || 'C-12849'} ]`}
                      onChange={(val) => setEditableConfig((prev) => ({ ...prev, customBadge: val }))}
                      isEditing={isCanvasEditMode}
                    />
                  </span>
                </div>

                <h2
                  style={{ color: heroBg.textColor || undefined }}
                  className={`text-2xl sm:text-3xl md:text-4xl ${isCompact ? 'text-3xl' : 'lg:text-5xl'} font-editorial font-bold tracking-tight leading-[1.18] ${!heroBg.textColor ? (heroBg.isDark ? 'text-white' : 'text-slate-950') : ''} w-full break-words`}
                >
                  <InlineEditText
                    value={editableConfig?.heroTitle ?? currentConfig?.heroTitle}
                    onChange={(val) => setEditableConfig((prev) => ({ ...prev, heroTitle: val }))}
                    isEditing={isCanvasEditMode}
                    multiline
                  />
                </h2>

                <p
                  style={{ color: heroBg.textColor || undefined, opacity: heroBg.textColor ? 0.88 : undefined }}
                  className={`text-sm sm:text-base lg:text-lg ${!heroBg.textColor ? (heroBg.isDark ? 'text-slate-200' : 'text-slate-600') : ''} max-w-xl font-normal leading-relaxed break-words`}
                >
                  <InlineEditText
                    value={editableConfig?.heroSubtitle ?? currentConfig?.heroSubtitle}
                    onChange={(val) => setEditableConfig((prev) => ({ ...prev, heroSubtitle: val }))}
                    isEditing={isCanvasEditMode}
                    multiline
                  />
                </p>

                {/* Dual Action Gateway */}
                <div className="pt-2 flex flex-wrap items-center gap-3.5">
                  <button
                    onClick={() => setIsApplyModalOpen(true)}
                    className="text-xs sm:text-sm font-bold px-6 py-3.5 rounded-xl shadow-md flex items-center gap-2 hover:scale-[1.02] active:scale-[0.98] transition-all text-white"
                    style={{ backgroundColor: activeThemeColors.primary }}
                  >
                    <Sparkles className="w-4 h-4 text-amber-300" />
                    <span>Apply for Admission 2026-27</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  {sections.programs && (
                    <a
                      href="#programs"
                      className="inline-flex items-center justify-center px-5 py-3.5 rounded-xl font-bold text-xs sm:text-sm bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 transition-all hover:border-slate-400 shadow-2xs"
                    >
                      <BookOpen className="w-4 h-4 mr-2 text-slate-500" />
                      <span>Explore Degree Tracks</span>
                    </a>
                  )}
                </div>

                {/* Quick Access Portal Badges */}
                <div
                  style={{ color: heroBg.textColor || undefined }}
                  className={`pt-3 flex flex-wrap items-center gap-4 text-xs ${!heroBg.textColor ? (heroBg.isDark ? 'text-slate-200' : 'text-slate-600') : ''} font-mono`}
                >
                  {(
                    editableConfig?.complianceBadges ||
                    currentConfig?.complianceBadges ||
                    ['UGC Autonomous 12(B)', 'AICTE Tier-1 Accreditations', '100% Outcome-Based CBCS']
                  ).map((bText, bIdx) => (
                    <span key={bIdx} className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                      <InlineEditText
                        value={bText}
                        onChange={(val) => {
                          const list = [
                            ...(editableConfig?.complianceBadges ||
                              currentConfig?.complianceBadges ||
                              ['UGC Autonomous 12(B)', 'AICTE Tier-1 Accreditations', '100% Outcome-Based CBCS']),
                          ];
                          list[bIdx] = val;
                          setEditableConfig((prev) => ({ ...prev, complianceBadges: list }));
                        }}
                        isEditing={isCanvasEditMode}
                      />
                    </span>
                  ))}
                </div>
              </div>

              {/* Right Column: Institutional Command Card & Live Campus Pulse */}
              {sections.stats && (
                <div className={`space-y-3.5 w-full ${isCompact ? 'max-w-md mx-auto mt-4' : 'shrink-0 min-w-[300px] max-w-[400px]'}`}>
                  {/* Master Credential Card */}
                  <div
                    className={`p-6 rounded-3xl transition-all space-y-4 relative group/standingCard ${
                      standingCardBg.hasImage
                        ? 'border border-white/20 text-white shadow-2xl overflow-hidden'
                        : standingCardBg.bgColor
                          ? 'border shadow-xl'
                          : isCardDark
                            ? 'bg-slate-900/80 backdrop-blur-xl border border-white/20 text-white shadow-2xl'
                            : 'bg-white border border-slate-200 text-slate-800 shadow-xl'
                    }`}
                    style={standingCardBg.style}
                  >
                    {/* If standing card has image background, darkness overlay */}
                    {standingCardBg.hasImage && (
                      <div
                        className="absolute inset-0 bg-slate-950 pointer-events-none rounded-3xl"
                        style={{ opacity: standingCardBg.overlayOpacity }}
                      />
                    )}

                    {/* In Canvas Edit Mode: Style Card Button */}
                    {isCanvasEditMode && (
                      <button
                        type="button"
                        onClick={() =>
                          setActiveStyleModal({
                            isOpen: true,
                            sectionId: 'standing_card',
                            sectionTitle: 'Institutional Standing Card Atmosphere',
                          })
                        }
                        className="absolute top-3 right-3 bg-slate-900/90 hover:bg-slate-900 text-white text-[11px] font-bold px-3 py-1.5 rounded-xl border border-slate-700 shadow-lg flex items-center gap-1.5 opacity-90 hover:opacity-100 group-hover/standingCard:opacity-100 transition-all z-20 backdrop-blur-md"
                      >
                        <Palette className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Style Card</span>
                      </button>
                    )}

                    <div className={`flex items-center justify-between pb-3 border-b ${isCardDark ? 'border-white/10' : 'border-slate-100'} relative z-10`}>
                      <div className="flex items-center gap-2.5">
                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${isCardDark ? 'bg-amber-400/20 text-amber-300 border border-amber-400/30' : 'bg-amber-50 border border-amber-200 text-amber-700'}`}>
                          <Award className="w-5 h-5" />
                        </div>
                        <div>
                          <div
                            className={`text-xs font-bold tracking-wide font-sans ${!standingCardBg.textColor ? (isCardDark ? 'text-white' : 'text-slate-900') : ''}`}
                            style={{ color: standingCardBg.textColor || undefined }}
                          >
                            <InlineEditText
                              value={institutionalStanding?.title || 'Institutional Standing'}
                              onChange={(val) =>
                                setEditableConfig((prev) => ({
                                  ...prev,
                                  institutionalStanding: { ...(prev?.institutionalStanding || {}), title: val },
                                }))
                              }
                              isEditing={isCanvasEditMode}
                            />
                          </div>
                          <div className={`text-[10px] font-mono ${isCardDark ? 'text-slate-300' : 'text-slate-500'}`}>
                            <InlineEditText
                              value={institutionalStanding?.subtitle || 'NAAC A++ • NIRF Band 100'}
                              onChange={(val) =>
                                setEditableConfig((prev) => ({
                                  ...prev,
                                  institutionalStanding: { ...(prev?.institutionalStanding || {}), subtitle: val },
                                }))
                              }
                              isEditing={isCanvasEditMode}
                            />
                          </div>
                        </div>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold font-mono border ${isCardDark ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30' : 'bg-emerald-50 text-emerald-800 border-emerald-200'}`}>
                        <InlineEditText
                          value={institutionalStanding?.verifiedTag || 'OFFICIAL'}
                          onChange={(val) =>
                            setEditableConfig((prev) => ({
                              ...prev,
                              institutionalStanding: { ...(prev?.institutionalStanding || {}), verifiedTag: val },
                            }))
                          }
                          isEditing={isCanvasEditMode}
                        />
                      </span>
                    </div>

                    {/* Telemetry Stack: Authentic Institutional Rigor */}
                    <div className="grid grid-cols-2 gap-2.5 relative z-10">
                      {(institutionalStanding?.metrics || DEFAULT_INSTITUTIONAL_STANDING.metrics).map((m, mIdx) => (
                        <div
                          key={m.id || mIdx}
                          className={`p-3 rounded-2xl border transition-all ${
                            isCardDark
                              ? 'bg-white/10 backdrop-blur-md border-white/15 text-white shadow-xs'
                              : 'bg-slate-50 border-slate-200/80 text-slate-900'
                          }`}
                        >
                          <span className={`text-[10px] uppercase font-bold tracking-wider block font-mono ${isCardDark ? 'text-slate-300' : 'text-slate-500'}`}>
                            <InlineEditText
                              value={m.label}
                              onChange={(val) => {
                                const newMetrics = [
                                  ...(institutionalStanding?.metrics || DEFAULT_INSTITUTIONAL_STANDING.metrics),
                                ];
                                newMetrics[mIdx] = { ...newMetrics[mIdx], label: val };
                                setEditableConfig((prev) => ({
                                  ...prev,
                                  institutionalStanding: { ...(prev?.institutionalStanding || {}), metrics: newMetrics },
                                }));
                              }}
                              isEditing={isCanvasEditMode}
                            />
                          </span>
                          <div
                            className={`text-xl font-bold font-editorial mt-0.5 ${!standingCardBg.textColor ? (isCardDark ? 'text-white' : 'text-slate-950') : ''}`}
                            style={{ color: standingCardBg.textColor || undefined }}
                          >
                            <InlineEditText
                              value={m.value}
                              onChange={(val) => {
                                const newMetrics = [
                                  ...(institutionalStanding?.metrics || DEFAULT_INSTITUTIONAL_STANDING.metrics),
                                ];
                                newMetrics[mIdx] = { ...newMetrics[mIdx], value: val };
                                setEditableConfig((prev) => ({
                                  ...prev,
                                  institutionalStanding: { ...(prev?.institutionalStanding || {}), metrics: newMetrics },
                                }));
                              }}
                              isEditing={isCanvasEditMode}
                            />
                          </div>
                          <p className={`text-[10px] mt-0.5 ${isCardDark ? 'text-slate-300' : 'text-slate-500'}`}>
                            <InlineEditText
                              value={m.subtext}
                              onChange={(val) => {
                                const newMetrics = [
                                  ...(institutionalStanding?.metrics || DEFAULT_INSTITUTIONAL_STANDING.metrics),
                                ];
                                newMetrics[mIdx] = { ...newMetrics[mIdx], subtext: val };
                                setEditableConfig((prev) => ({
                                  ...prev,
                                  institutionalStanding: { ...(prev?.institutionalStanding || {}), metrics: newMetrics },
                                }));
                              }}
                              isEditing={isCanvasEditMode}
                            />
                          </p>
                        </div>
                      ))}
                    </div>

                    {/* Atmospheric Architectural Campus Quad Preview (Click to change photo in Edit Mode) */}
                    <div
                      onClick={() => {
                        if (isCanvasEditMode) {
                          setActiveStyleModal({
                            isOpen: true,
                            sectionId: 'quad_image',
                            sectionTitle: 'Campus Feature Photo',
                          });
                        }
                      }}
                      className={`relative rounded-2xl overflow-hidden border ${isCardDark ? 'border-white/20' : 'border-slate-200/90'} shadow-2xs group relative z-10 ${
                        isCanvasEditMode ? 'cursor-pointer ring-2 ring-emerald-500/50 hover:ring-emerald-500' : ''
                      }`}
                    >
                      <img
                        src={resolveAssetUrl(
                          editableConfig?.sectionStyles?.quad_image?.backgroundImage ||
                            editableConfig?.sectionStyles?.quad_image?.bgImage ||
                            sectionStyles?.quad_image?.backgroundImage ||
                            sectionStyles?.quad_image?.bgImage ||
                            institutionalStanding?.quadImage?.url ||
                            DEFAULT_INSTITUTIONAL_STANDING.quadImage.url
                        )}
                        alt="Central Academic Quad"
                        className="w-full h-28 object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-transparent flex items-end p-2.5">
                        <div className="text-white text-xs w-full">
                          <div className="font-bold flex items-center justify-between text-[11px]">
                            <div className="flex items-center gap-1.5">
                              <Building2 className="w-3.5 h-3.5 text-amber-300" />
                              <span>
                                <InlineEditText
                                  value={
                                    institutionalStanding?.quadImage?.caption ||
                                    DEFAULT_INSTITUTIONAL_STANDING.quadImage.caption
                                  }
                                  onChange={(val) =>
                                    setEditableConfig((prev) => ({
                                      ...prev,
                                      institutionalStanding: {
                                        ...(prev?.institutionalStanding || {}),
                                        quadImage: { ...(prev?.institutionalStanding?.quadImage || {}), caption: val },
                                      },
                                    }))
                                  }
                                  isEditing={isCanvasEditMode}
                                />
                              </span>
                            </div>
                            {isCanvasEditMode && (
                              <span className="text-[9px] bg-emerald-600/90 text-white px-2 py-0.5 rounded-full font-sans font-bold">
                                Change Photo
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-300 font-mono">
                            <InlineEditText
                              value={
                                institutionalStanding?.quadImage?.subCaption ||
                                DEFAULT_INSTITUTIONAL_STANDING.quadImage.subCaption
                              }
                              onChange={(val) =>
                                setEditableConfig((prev) => ({
                                  ...prev,
                                  institutionalStanding: {
                                    ...(prev?.institutionalStanding || {}),
                                    quadImage: { ...(prev?.institutionalStanding?.quadImage || {}), subCaption: val },
                                  },
                                }))
                              }
                              isEditing={isCanvasEditMode}
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Live Campus Notice Ticker */}
                    <div className={`p-2.5 rounded-xl border flex items-start gap-2.5 relative z-10 ${
                      isCardDark
                        ? 'bg-white/10 backdrop-blur-md border-white/15 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-800'
                    }`}>
                      <div className={`w-2 h-2 rounded-full mt-1.5 animate-ping shrink-0 ${isCardDark ? 'bg-emerald-400' : 'bg-emerald-500'}`} />
                      <div className="text-xs flex-1 min-w-0">
                        <div className={`font-bold ${isCardDark ? 'text-white' : 'text-slate-800'}`}>
                          <InlineEditText
                            value={institutionalStanding?.noticeTitle || 'Admissions Desk Notice'}
                            onChange={(val) =>
                              setEditableConfig((prev) => ({
                                ...prev,
                                institutionalStanding: { ...(prev?.institutionalStanding || {}), noticeTitle: val },
                              }))
                            }
                            isEditing={isCanvasEditMode}
                          />
                        </div>
                        <div className={`text-[11px] mt-0.5 ${isCardDark ? 'text-slate-300' : 'text-slate-600'}`}>
                          <InlineEditText
                            value={
                              editableConfig?.admissionsNotice ||
                              currentConfig?.admissionsNotice ||
                              'Online registration open for odd semester engineering & computing tracks.'
                            }
                            onChange={(val) =>
                              setEditableConfig((prev) => ({ ...prev, admissionsNotice: val }))
                            }
                            isEditing={isCanvasEditMode}
                            multiline
                          />
                        </div>
                      </div>
                    </div>

                    {/* Quick Direct Link to Student / Faculty Sign In */}
                    <Link
                      to={`/login/${portal.subdomain}`}
                      className={`w-full py-2.5 px-3 rounded-xl text-xs font-bold text-center block transition-all font-sans relative z-10 ${
                        isCardDark
                          ? 'bg-white/15 hover:bg-white/25 text-white border border-white/25 shadow-xs'
                          : 'text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-200'
                      }`}
                    >
                      <InlineEditText
                        value={institutionalStanding?.loginButtonText || 'Enrolled Scholar & Faculty Portal Login \u2192'}
                        onChange={(val) =>
                          setEditableConfig((prev) => ({
                            ...prev,
                            institutionalStanding: { ...(prev?.institutionalStanding || {}), loginButtonText: val },
                          }))
                        }
                        isEditing={isCanvasEditMode}
                      />
                    </Link>

                    {/* Discrete Smart Campus Trust Anchor */}
                    <div className={`flex items-center justify-between pt-1 text-[10px] font-mono border-t relative z-10 ${
                      isCardDark ? 'border-white/10 text-slate-300' : 'border-slate-100 text-slate-500'
                    }`}>
                      <span className={`flex items-center gap-1 font-semibold ${isCardDark ? 'text-emerald-300' : 'text-emerald-700'}`}>
                        <ShieldCheck className="w-3 h-3 shrink-0" />
                        <InlineEditText
                          value={institutionalStanding?.trustBadge?.text || 'Zero-Proxy Biometric Campus'}
                          onChange={(val) =>
                            setEditableConfig((prev) => ({
                              ...prev,
                              institutionalStanding: {
                                ...(prev?.institutionalStanding || {}),
                                trustBadge: { ...(prev?.institutionalStanding?.trustBadge || {}), text: val },
                              },
                            }))
                          }
                          isEditing={isCanvasEditMode}
                        />
                      </span>
                      <span className={isCardDark ? 'text-slate-400' : 'text-slate-400'}>
                        <InlineEditText
                          value={institutionalStanding?.trustBadge?.subtext || 'Powered by AttendEase'}
                          onChange={(val) =>
                            setEditableConfig((prev) => ({
                              ...prev,
                              institutionalStanding: {
                                ...(prev?.institutionalStanding || {}),
                                trustBadge: { ...(prev?.institutionalStanding?.trustBadge || {}), subtext: val },
                              },
                            }))
                          }
                          isEditing={isCanvasEditMode}
                        />
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

      {/* 2. CLASSIC CENTERED LAYOUT */}
      {activeLayout.heroLayout === 'centered' && (
        <div className={`w-full ${contentWidthClass} mx-auto relative z-10 text-center`}>
          <div className="max-w-3xl mx-auto space-y-6">
            {currentConfig?.customBadge && (
              <div className="inline-flex items-center gap-1.5 sm:gap-2 bg-white px-2.5 sm:px-4 py-1.5 rounded-full text-[10px] sm:text-xs font-semibold text-slate-800 border border-slate-200 font-mono shadow-2xs max-w-full whitespace-nowrap overflow-hidden">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                <span className="truncate">{currentConfig.customBadge}</span>
              </div>
            )}

            <h2
              style={{ color: heroBg.textColor || undefined }}
              className={`text-4xl sm:text-5xl lg:text-6xl font-editorial font-bold tracking-tight ${!heroBg.textColor ? (heroBg.isDark ? 'text-white' : 'text-slate-950') : ''} leading-tight`}
            >
              {currentConfig?.heroTitle}
            </h2>

            <p
              style={{ color: heroBg.textColor || undefined, opacity: heroBg.textColor ? 0.88 : undefined }}
              className={`text-base sm:text-lg ${!heroBg.textColor ? (heroBg.isDark ? 'text-slate-200' : 'text-slate-600') : ''} max-w-2xl mx-auto leading-relaxed`}
            >
              {currentConfig?.heroSubtitle}
            </p>

            <div className="pt-2 flex flex-wrap justify-center gap-3.5">
              <button
                onClick={() => setIsApplyModalOpen(true)}
                className="text-xs sm:text-sm font-bold px-6 py-3.5 rounded-xl shadow-md flex items-center gap-2 hover:scale-[1.02] active:scale-[0.98] transition-all text-white"
                style={{ backgroundColor: activeThemeColors.primary }}
              >
                <Sparkles className="w-4 h-4 text-amber-300" />
                <span>Apply for Admission 2026-27</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              {sections.programs && (
                <a
                  href="#programs"
                  className="inline-flex items-center justify-center px-5 py-3.5 rounded-xl font-bold text-xs sm:text-sm bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 transition-all shadow-2xs"
                >
                  Explore Academic Programs
                </a>
              )}
            </div>
          </div>

          {sections.stats && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-12 pt-8 border-t border-slate-200 max-w-4xl mx-auto">
              <div className="bg-white p-4 rounded-2xl border border-slate-200 text-left shadow-2xs">
                <div className="text-2xl font-black text-slate-900">100%</div>
                <div className="text-[11px] text-slate-600 font-medium mt-1">Digital Campus Operations</div>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-slate-200 text-left shadow-2xs">
                <div className="text-2xl font-black text-slate-900">
                  {collegeMetadata?.naacGrade || 'A++'}
                </div>
                <div className="text-[11px] text-slate-600 font-medium mt-1">NAAC Rating (CGPA 3.82)</div>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-slate-200 text-left shadow-2xs">
                <div className="text-2xl font-black text-slate-900">
                  {currentConfig?.programsOffered?.length || 4}+
                </div>
                <div className="text-[11px] text-slate-600 font-medium mt-1">Accredited Degrees</div>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-slate-200 text-left shadow-2xs">
                <div className="text-2xl font-black text-slate-900">Smart QR</div>
                <div className="text-[11px] text-slate-600 font-medium mt-1">Biometrics & Library</div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3. MODERN 50/50 SPLIT LAYOUT */}
      {activeLayout.heroLayout === 'split' && (
        <div className={`w-full ${contentWidthClass} mx-auto relative z-10`}>
          <div className="grid md:grid-cols-2 gap-10 items-center">
            <div className="space-y-5 text-left">
              {currentConfig?.customBadge && (
                <span className="inline-block text-[10px] sm:text-xs font-semibold px-2.5 sm:px-3 py-1 rounded-full bg-white text-slate-800 border border-slate-200 font-mono shadow-2xs max-w-full whitespace-nowrap truncate">
                  {currentConfig.customBadge}
                </span>
              )}
              <h2
                style={{ color: heroBg.textColor || undefined }}
                className={`text-3xl sm:text-5xl font-editorial font-bold leading-tight ${!heroBg.textColor ? (heroBg.isDark ? 'text-white' : 'text-slate-950') : ''}`}
              >
                {currentConfig?.heroTitle}
              </h2>
              <p
                style={{ color: heroBg.textColor || undefined, opacity: heroBg.textColor ? 0.88 : undefined }}
                className={`text-sm sm:text-base ${!heroBg.textColor ? (heroBg.isDark ? 'text-slate-200' : 'text-slate-600') : ''} leading-relaxed`}
              >
                {currentConfig?.heroSubtitle}
              </p>
              <div className="pt-2 flex gap-3">
                <button
                  onClick={() => setIsApplyModalOpen(true)}
                  className="text-xs font-bold px-5 py-3 rounded-xl text-white shadow-md flex items-center gap-1.5"
                  style={{ backgroundColor: activeThemeColors.primary }}
                >
                  <span>Apply Now</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <a
                  href="#programs"
                  className="text-xs font-bold px-5 py-3 rounded-xl bg-white border border-slate-300 text-slate-800 shadow-2xs"
                >
                  Programs
                </a>
              </div>
            </div>
            {sections.stats && (
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
                  <div className="text-2xl font-black text-slate-900">100%</div>
                  <div className="text-xs text-slate-600 mt-1">Digital Campus</div>
                </div>
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
                  <div className="text-2xl font-black text-slate-900">
                    {collegeMetadata?.naacGrade || 'A++'}
                  </div>
                  <div className="text-xs text-slate-600 mt-1">NAAC Grade</div>
                </div>
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
                  <div className="text-2xl font-black text-slate-900">
                    {currentConfig?.programsOffered?.length || 4}+
                  </div>
                  <div className="text-xs text-slate-600 mt-1">Degree Programs</div>
                </div>
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
                  <div className="text-2xl font-black text-slate-900">Smart</div>
                  <div className="text-xs text-slate-600 mt-1">QR Infrastructure</div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};

  const renderAboutSection = (sIdx) => {
    const aboutBg = getSectionBg('about');
    return (
      <section
        id="about"
        className={`relative ${sectionSpacingClass} ${contentWidthClass} mx-auto w-full group/about transition-all ${
          isCanvasEditMode ? 'hover:ring-2 hover:ring-indigo-500/40 rounded-3xl p-6 sm:p-10 my-4' : ''
        }`}
        style={aboutBg.style}
      >
        {aboutBg.hasImage && (
          <div
            className="absolute inset-0 pointer-events-none rounded-3xl"
            style={{
              backgroundColor: `rgba(0, 0, 0, ${aboutBg.overlayOpacity})`,
            }}
          />
        )}

      {isCanvasEditMode && (
        <CanvasSectionControls
          id="about"
          title="About Institution"
          canMoveUp={sIdx > 0}
          canMoveDown={sIdx < activeSectionOrder.length - 1}
          onMoveUp={() => handleMoveSection('about', 'up')}
          onMoveDown={() => handleMoveSection('about', 'down')}
          onStyle={() =>
            setActiveStyleModal({
              isOpen: true,
              sectionId: 'about',
              sectionTitle: 'About Institution',
            })
          }
          onToggleHide={() => handleToggleSectionVisibility('about')}
          isHidden={sections.about === false}
        />
      )}

      <div className={`${isCompact ? 'grid grid-cols-1 gap-8' : 'grid lg:grid-cols-12 gap-10 lg:gap-14'} items-center relative z-10`}>
        {/* Left Column: Narrative & Checklists */}
        <div className={`${isCompact ? 'w-full' : 'lg:col-span-7'} space-y-6`}>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider text-white"
            style={{ backgroundColor: activeThemeColors.primary }}
          >
            <Building2 className="w-3.5 h-3.5" />
            <InlineEditText
              value={editableConfig?.aboutConfig?.badgeText || currentConfig?.aboutConfig?.badgeText || 'About Our Institution'}
              onChange={(val) =>
                setEditableConfig((prev) => ({
                  ...prev,
                  aboutConfig: { ...(prev?.aboutConfig || {}), badgeText: val },
                }))
              }
              isEditing={isCanvasEditMode}
            />
          </div>

          <h3
            style={{ color: aboutBg.textColor || undefined }}
            className={`text-3xl sm:text-4xl lg:text-5xl font-black ${!aboutBg.textColor ? (aboutBg.isDark ? 'text-white' : 'text-slate-950') : ''} tracking-tight leading-[1.12]`}
          >
            <InlineEditText
              value={editableConfig?.aboutConfig?.title || currentConfig?.aboutConfig?.title || 'Inspiring Academic Excellence, Innovation & Character'}
              onChange={(val) =>
                setEditableConfig((prev) => ({
                  ...prev,
                  aboutConfig: { ...(prev?.aboutConfig || {}), title: val },
                }))
              }
              isEditing={isCanvasEditMode}
            />
          </h3>

          <div
            style={{ color: aboutBg.textColor || undefined }}
            className={`prose ${!aboutBg.textColor ? (aboutBg.isDark ? 'text-slate-200' : 'text-slate-600') : ''} leading-relaxed text-sm sm:text-base space-y-3`}
          >
            {(editableConfig?.aboutConfig?.paragraphs || currentConfig?.aboutConfig?.paragraphs || [currentConfig?.aboutHtml || 'Founded on the principles of scholarly rigor and relentless pursuit of knowledge, we are committed to nurturing global innovators, ethical leaders, and critical thinkers equipped to solve modern challenges.']).map((para, pIdx) => (
              <div key={pIdx} className={aboutBg.isDark ? 'first:text-white first:font-medium' : 'first:text-slate-800 first:font-medium'}>
                <InlineEditText
                  value={para}
                  onChange={(val) => {
                    const currentParas = (editableConfig?.aboutConfig?.paragraphs || currentConfig?.aboutConfig?.paragraphs || [currentConfig?.aboutHtml || '']).slice();
                    currentParas[pIdx] = val;
                    setEditableConfig((prev) => ({
                      ...prev,
                      aboutConfig: { ...(prev?.aboutConfig || {}), paragraphs: currentParas },
                    }));
                  }}
                  isEditing={isCanvasEditMode}
                  multiline
                />
              </div>
            ))}
          </div>

          {/* Statutory Institutional Checklist */}
          <div className="space-y-3 pt-2">
            {(editableConfig?.aboutConfig?.checklist || currentConfig?.aboutConfig?.checklist || []).map((item, cIdx) => (
              <div
                key={cIdx}
                className={`flex items-start gap-3 p-2.5 rounded-xl border transition-all ${
                  aboutBg.isDark
                    ? 'bg-white/10 backdrop-blur-md border-white/15 text-white'
                    : 'bg-slate-50 border-slate-200/80 text-slate-800'
                }`}
              >
                <div className="text-emerald-500 shrink-0 mt-0.5">
                  {renderHighlightIcon(item.icon, "w-4 h-4")}
                </div>
                <span className={`text-xs sm:text-sm font-semibold flex-1 ${aboutBg.isDark ? 'text-white' : 'text-slate-800'}`}>
                  <InlineEditText
                    value={item.text}
                    onChange={(val) => {
                      const list = (editableConfig?.aboutConfig?.checklist || currentConfig?.aboutConfig?.checklist || []).slice();
                      list[cIdx] = { ...list[cIdx], text: val };
                      setEditableConfig((prev) => ({
                        ...prev,
                        aboutConfig: { ...(prev?.aboutConfig || {}), checklist: list },
                      }));
                    }}
                    isEditing={isCanvasEditMode}
                  />
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Right Column: Institutional Pillars & Dean's Vision Card */}
        <div className={`${isCompact ? 'w-full' : 'lg:col-span-5'} space-y-4`}>
          {/* Dean's Welcome Card */}
          <div
            className={`p-6 rounded-3xl transition-all space-y-4 ${
              aboutBg.isDark
                ? 'bg-slate-900/80 backdrop-blur-xl border border-white/20 text-white shadow-2xl'
                : 'bg-white text-slate-900 border border-slate-200 shadow-sm'
            }`}
          >
            <div className="flex items-center gap-3">
              <div
                className="w-10 h-10 rounded-xl text-white flex items-center justify-center font-bold shadow-2xs"
                style={{ backgroundColor: activeThemeColors.primary }}
              >
                <GraduationCap className="w-5 h-5" />
              </div>
              <div>
                <div className={`text-xs font-bold uppercase tracking-wider font-mono ${aboutBg.isDark ? 'text-white' : 'text-slate-900'}`}>
                  <InlineEditText
                    value={
                      editableConfig?.aboutConfig?.deanCard?.title ??
                      currentConfig?.aboutConfig?.deanCard?.title ??
                      'Academic Leadership'
                    }
                    onChange={(val) =>
                      setEditableConfig((prev) => ({
                        ...prev,
                        aboutConfig: {
                          ...(prev?.aboutConfig || {}),
                          deanCard: { ...(prev?.aboutConfig?.deanCard || {}), title: val },
                        },
                      }))
                    }
                    isEditing={isCanvasEditMode}
                  />
                </div>
                <div className={`text-xs ${aboutBg.isDark ? 'text-slate-300' : 'text-slate-500'}`}>
                  <InlineEditText
                    value={
                      editableConfig?.aboutConfig?.deanCard?.subtitle ??
                      currentConfig?.aboutConfig?.deanCard?.subtitle ??
                      'Office of the Provost & Dean'
                    }
                    onChange={(val) =>
                      setEditableConfig((prev) => ({
                        ...prev,
                        aboutConfig: {
                          ...(prev?.aboutConfig || {}),
                          deanCard: { ...(prev?.aboutConfig?.deanCard || {}), subtitle: val },
                        },
                      }))
                    }
                    isEditing={isCanvasEditMode}
                  />
                </div>
              </div>
            </div>
            <p className={`text-xs sm:text-sm leading-relaxed italic border-l-2 pl-3 ${aboutBg.isDark ? 'text-slate-200 border-white/30' : 'text-slate-600 border-slate-300'}`}>
              <InlineEditText
                value={
                  editableConfig?.aboutConfig?.deanCard?.quote ??
                  currentConfig?.aboutConfig?.deanCard?.quote ??
                  'Our educational philosophy marries uncompromising mathematical and engineering rigor with practical societal impact, cultivating graduates who lead with competence and conscience.'
                }
                onChange={(val) =>
                  setEditableConfig((prev) => ({
                    ...prev,
                    aboutConfig: {
                      ...(prev?.aboutConfig || {}),
                      deanCard: { ...(prev?.aboutConfig?.deanCard || {}), quote: val },
                    },
                  }))
                }
                isEditing={isCanvasEditMode}
                multiline
              />
            </p>
            <div className={`pt-2 flex items-center justify-between text-xs border-t ${aboutBg.isDark ? 'text-slate-300 border-white/10' : 'text-slate-500 border-slate-100'}`}>
              <span className={`font-semibold ${aboutBg.isDark ? 'text-white' : 'text-slate-700'}`}>
                <InlineEditText
                  value={
                    editableConfig?.aboutConfig?.deanCard?.author ??
                    currentConfig?.aboutConfig?.deanCard?.author ??
                    'Board of Academic Governors'
                  }
                  onChange={(val) =>
                    setEditableConfig((prev) => ({
                      ...prev,
                      aboutConfig: {
                        ...(prev?.aboutConfig || {}),
                        deanCard: { ...(prev?.aboutConfig?.deanCard || {}), author: val },
                      },
                    }))
                  }
                  isEditing={isCanvasEditMode}
                />
              </span>
              <span className={`font-mono ${aboutBg.isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                <InlineEditText
                  value={
                    editableConfig?.aboutConfig?.deanCard?.footnote ??
                    currentConfig?.aboutConfig?.deanCard?.footnote ??
                    'EST. 1994'
                  }
                  onChange={(val) =>
                    setEditableConfig((prev) => ({
                      ...prev,
                      aboutConfig: {
                        ...(prev?.aboutConfig || {}),
                        deanCard: { ...(prev?.aboutConfig?.deanCard || {}), footnote: val },
                      },
                    }))
                  }
                  isEditing={isCanvasEditMode}
                />
              </span>
            </div>
          </div>

          {/* Highlights cards preview in About section */}
          <div className="grid grid-cols-2 gap-3.5">
            {(editableConfig?.highlights || currentConfig?.highlights || []).slice(0, 4).map((h, idx) => (
              <div
                key={idx}
                className={`p-4 rounded-2xl border transition-all group ${
                  aboutBg.isDark
                    ? 'bg-white/10 backdrop-blur-md border-white/15 text-white shadow-xs'
                    : 'border-slate-200 bg-white text-slate-900 shadow-2xs hover:shadow-md'
                }`}
              >
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-white mb-2.5 shadow-2xs group-hover:scale-105 transition-transform"
                  style={{ backgroundColor: activeThemeColors.primary }}
                >
                  {renderHighlightIcon(h.icon, "w-4 h-4")}
                </div>
                <h4 className={`font-bold text-xs sm:text-sm mb-1 leading-snug ${aboutBg.isDark ? 'text-white' : 'text-slate-900'}`}>
                  <InlineEditText
                    value={h.title}
                    onChange={(val) => {
                      const list = [...(editableConfig?.highlights || currentConfig?.highlights || [])];
                      list[idx] = { ...list[idx], title: val };
                      setEditableConfig((prev) => ({ ...prev, highlights: list }));
                    }}
                    isEditing={isCanvasEditMode}
                  />
                </h4>
                <p className={`text-[11px] leading-snug line-clamp-3 ${aboutBg.isDark ? 'text-slate-300' : 'text-slate-500'}`}>
                  <InlineEditText
                    value={h.description}
                    onChange={(val) => {
                      const list = [...(editableConfig?.highlights || currentConfig?.highlights || [])];
                      list[idx] = { ...list[idx], description: val };
                      setEditableConfig((prev) => ({ ...prev, highlights: list }));
                    }}
                    isEditing={isCanvasEditMode}
                    multiline
                  />
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

  const renderProgramsSection = (sIdx) => {
    const programsBg = getSectionBg('programs');
    return (
      <section
        id="programs"
        className={`relative ${sectionSpacingClass} bg-slate-50/70 border-y border-slate-200/80 w-full group/programs transition-all ${
          isCanvasEditMode ? 'hover:ring-2 hover:ring-indigo-500/40 p-6 sm:p-10 my-4' : ''
        }`}
        style={programsBg.style}
      >
        {programsBg.hasImage && (
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              backgroundColor: `rgba(0, 0, 0, ${programsBg.overlayOpacity})`,
            }}
          />
        )}

      {isCanvasEditMode && (
        <CanvasSectionControls
          id="programs"
          title="Academic Programs"
          canMoveUp={sIdx > 0}
          canMoveDown={sIdx < activeSectionOrder.length - 1}
          onMoveUp={() => handleMoveSection('programs', 'up')}
          onMoveDown={() => handleMoveSection('programs', 'down')}
          onStyle={() =>
            setActiveStyleModal({
              isOpen: true,
              sectionId: 'programs',
              sectionTitle: 'Academic Programs',
            })
          }
          onToggleHide={() => handleToggleSectionVisibility('programs')}
          isHidden={sections.programs === false}
        />
      )}

      <div className={`${contentWidthClass} mx-auto relative z-10`}>
        <div className="text-center max-w-2xl mx-auto space-y-2.5 mb-8">
          <span
            className="text-xs font-bold tracking-wider uppercase px-3 py-1 rounded-full text-white inline-flex items-center gap-1.5 shadow-2xs"
            style={{ backgroundColor: activeThemeColors.primary }}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Academic Pathways</span>
          </span>
          <h3
            style={{ color: programsBg.textColor || undefined }}
            className={`text-3xl sm:text-4xl font-editorial font-bold ${!programsBg.textColor ? (programsBg.isDark ? 'text-white' : 'text-slate-950') : ''} tracking-tight`}
          >
            <InlineEditText
              value={editableConfig?.programsTitle ?? currentConfig?.programsTitle ?? 'Accredited Degree Programs & Faculty Pathways'}
              onChange={(val) =>
                setEditableConfig((prev) => ({ ...prev, programsTitle: val }))
              }
              isEditing={isCanvasEditMode}
            />
          </h3>
          <p
            style={{ color: programsBg.textColor || undefined, opacity: programsBg.textColor ? 0.88 : undefined }}
            className={`text-xs sm:text-sm ${!programsBg.textColor ? (programsBg.isDark ? 'text-slate-200' : 'text-slate-600') : ''}`}
          >
            <InlineEditText
              value={editableConfig?.programsSubtitle ?? currentConfig?.programsSubtitle ?? 'Rigorous, industry-aligned curricula designed for practical mastery, research leadership, and high-impact career progression.'}
              onChange={(val) =>
                setEditableConfig((prev) => ({ ...prev, programsSubtitle: val }))
              }
              isEditing={isCanvasEditMode}
              multiline
            />
          </p>

          {/* Faculty Department Filter Tabs */}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-3">
            {[
              { id: 'all', label: 'All Faculties' },
              { id: 'computing', label: 'School of Computing & AI' },
              { id: 'engineering', label: 'School of Engineering' },
              { id: 'management', label: 'School of Management' },
              { id: 'sciences', label: 'School of Applied Sciences' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setSelectedFacultyTab(tab.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${selectedFacultyTab === tab.id
                  ? 'bg-slate-900 text-white shadow-xs font-bold'
                  : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                  }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Degree Level Filter Tabs & Search Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 max-w-4xl mx-auto">
            <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs">
              {[
                { id: 'all', label: 'All Levels' },
                { id: 'undergraduate', label: 'Undergraduate' },
                { id: 'postgraduate', label: 'Postgraduate' },
                { id: 'diploma', label: 'Doctoral / Diploma' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setSelectedDegreeCategory(tab.id)}
                  className={`px-3 py-1 rounded-lg font-medium transition-all ${selectedDegreeCategory === tab.id
                    ? 'bg-white text-slate-900 shadow-2xs font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                    }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search courses, e.g. 'AI', 'MBA'..."
                value={programSearchQuery}
                onChange={(e) => setProgramSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 bg-white text-xs text-slate-800 placeholder-slate-400 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>
          </div>
        </div>

        {/* Programs Grid */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {(currentConfig?.programsOffered || [])
            .filter((prog) => {
              // Search query filter
              if (programSearchQuery.trim()) {
                const q = programSearchQuery.toLowerCase();
                const matchTitle = (prog.title || '').toLowerCase().includes(q);
                const matchDegree = (prog.degree || '').toLowerCase().includes(q);
                const matchElig = (prog.eligibility || '').toLowerCase().includes(q);
                if (!matchTitle && !matchDegree && !matchElig) return false;
              }

              // Faculty department filter
              if (selectedFacultyTab !== 'all') {
                const text = `${prog.title} ${prog.degree}`.toLowerCase();
                if (selectedFacultyTab === 'computing' && !text.includes('comput') && !text.includes('ai') && !text.includes('data') && !text.includes('software')) return false;
                if (selectedFacultyTab === 'engineering' && !text.includes('eng') && !text.includes('tech') && !text.includes('civil') && !text.includes('mech') && !text.includes('elect')) return false;
                if (selectedFacultyTab === 'management' && !text.includes('mba') && !text.includes('bba') && !text.includes('manage') && !text.includes('finan') && !text.includes('market')) return false;
                if (selectedFacultyTab === 'sciences' && !text.includes('sc') && !text.includes('phys') && !text.includes('chem') && !text.includes('math')) return false;
              }

              // Degree level filter
              if (selectedDegreeCategory === 'all') return true;
              const degreeLower = (prog.degree || '').toLowerCase();
              if (selectedDegreeCategory === 'undergraduate') {
                return degreeLower.includes('undergrad') || degreeLower.includes('bachelor') || degreeLower.includes('b.');
              }
              if (selectedDegreeCategory === 'postgraduate') {
                return degreeLower.includes('postgrad') || degreeLower.includes('master') || degreeLower.includes('m.');
              }
              if (selectedDegreeCategory === 'diploma') {
                return degreeLower.includes('doc') || degreeLower.includes('ph') || degreeLower.includes('diploma');
              }
              return true;
            })
            .map((prog, idx) => (
              <div
                key={idx}
                className="p-6 rounded-3xl flex flex-col justify-between border border-slate-200/90 bg-white shadow-xs hover:shadow-xl hover:border-slate-300 transition-all group"
              >
                <div className="space-y-4">
                  <div className="flex justify-between items-start gap-2">
                    <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-mono">
                      {prog.degree || 'Degree Program'}
                    </span>
                    <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 flex items-center gap-1 font-mono">
                      <Clock className="w-3 h-3" /> {prog.duration || '4 Years'}
                    </span>
                  </div>

                  <div>
                    <h4 className="text-lg font-editorial font-bold text-slate-900 leading-snug group-hover:text-primary transition-colors">
                      {prog.title}
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-1">Full-Time Autonomous Campus Degree</p>
                  </div>

                  <div className="space-y-2 text-xs text-slate-600 pt-3 border-t border-slate-100">
                    <div className="flex justify-between items-center">
                      <span className="text-slate-500 font-medium">Intake Capacity:</span>
                      <span className="font-bold text-slate-900 font-mono bg-slate-50 px-2 py-0.5 rounded border border-slate-200">
                        {prog.seats || 60} Approved Seats
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 font-medium">Minimum Eligibility:</span>
                      <p className="font-semibold text-slate-800 mt-0.5 text-[11px] leading-relaxed">
                        {prog.eligibility || '10+2 with Science stream or equivalent examination'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="pt-6">
                  <button
                    onClick={() => {
                      setApplicantForm((prev) => ({ ...prev, desiredCourseId: prog.title }));
                      setIsApplyModalOpen(true);
                    }}
                    className="w-full py-2.5 px-4 rounded-xl text-xs font-bold border border-slate-300 text-slate-800 hover:text-white transition-all flex items-center justify-center gap-2 group-hover:shadow-md"
                    onMouseEnter={(e) => {
                      e.currentTarget.style.backgroundColor = activeThemeColors.primary;
                      e.currentTarget.style.borderColor = activeThemeColors.primary;
                      e.currentTarget.style.color = '#ffffff';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.backgroundColor = 'transparent';
                      e.currentTarget.style.borderColor = '#cbd5e1';
                      e.currentTarget.style.color = '#1e293b';
                    }}
                  >
                    <span>Apply for this Course</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
        </div>
      </div>
    </section>
  );
};

  const renderHighlightsSection = (sIdx) => {
    const highlightsBg = getSectionBg('highlights');
    const bento1Bg = getSectionBg('highlight_card_0');
    const bento2Bg = getSectionBg('highlight_card_1');
    const bento1Dark = (bento1Bg.hasImage || bento1Bg.bgColor) ? bento1Bg.isDark : highlightsBg.isDark;
    const bento2Dark = (bento2Bg.hasImage || bento2Bg.bgColor) ? bento2Bg.isDark : highlightsBg.isDark;
    const bentoData = editableConfig?.highlightsBento || DEFAULT_HIGHLIGHT_BENTO;
    const card1 = bentoData[0] || DEFAULT_HIGHLIGHT_BENTO[0];
    const card2 = bentoData[1] || DEFAULT_HIGHLIGHT_BENTO[1];
    const userHighlights = editableConfig?.highlights || currentConfig?.highlights || [];

    const handleUpdateBentoCard = (cardIdx, key, val) => {
      const list = [...(editableConfig?.highlightsBento || DEFAULT_HIGHLIGHT_BENTO)];
      list[cardIdx] = { ...list[cardIdx], [key]: val };
      setEditableConfig((prev) => ({ ...prev, highlightsBento: list }));
    };

    const handleUpdateBentoMetric = (cardIdx, mIdx, field, val) => {
      const list = [...(editableConfig?.highlightsBento || DEFAULT_HIGHLIGHT_BENTO)];
      const currentMetrics = [...(list[cardIdx]?.metrics || [])];
      currentMetrics[mIdx] = { ...currentMetrics[mIdx], [field]: val };
      list[cardIdx] = { ...list[cardIdx], metrics: currentMetrics };
      setEditableConfig((prev) => ({ ...prev, highlightsBento: list }));
    };

    return (
      <section
        id="highlights"
        className={`relative ${sectionSpacingClass} ${contentWidthClass} mx-auto w-full group/highlights transition-all ${
          isCanvasEditMode ? 'hover:ring-2 hover:ring-indigo-500/40 rounded-3xl p-6 sm:p-10 my-4' : ''
        }`}
        style={highlightsBg.style}
      >
        {highlightsBg.hasImage && (
          <div
            className="absolute inset-0 pointer-events-none rounded-3xl"
            style={{
              backgroundColor: `rgba(0, 0, 0, ${highlightsBg.overlayOpacity})`,
            }}
          />
        )}

        {isCanvasEditMode && (
          <CanvasSectionControls
            id="highlights"
            title="Institutional Highlights"
            canMoveUp={sIdx > 0}
            canMoveDown={sIdx < activeSectionOrder.length - 1}
            onMoveUp={() => handleMoveSection('highlights', 'up')}
            onMoveDown={() => handleMoveSection('highlights', 'down')}
            onStyle={() =>
              setActiveStyleModal({
                isOpen: true,
                sectionId: 'highlights',
                sectionTitle: 'Institutional Highlights',
              })
            }
            onToggleHide={() => handleToggleSectionVisibility('highlights')}
            isHidden={sections.highlights === false}
          />
        )}

        <div className="text-center max-w-2xl mx-auto space-y-2.5 mb-12 relative z-10">
          <span
            className="text-xs font-bold tracking-wider uppercase px-3 py-1 rounded-full text-white inline-flex items-center gap-1.5 shadow-2xs"
            style={{ backgroundColor: activeThemeColors.primary }}
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>Campus Infrastructure & Rigor</span>
          </span>
          <h3
            style={{ color: highlightsBg.textColor || undefined }}
            className={`text-3xl sm:text-4xl font-editorial font-bold ${!highlightsBg.textColor ? (highlightsBg.isDark ? 'text-white' : 'text-slate-950') : ''} tracking-tight`}
          >
            <InlineEditText
              value={editableConfig?.highlightsTitle ?? currentConfig?.highlightsTitle ?? 'Architected for High-Impact Discovery & Global Research'}
              onChange={(val) =>
                setEditableConfig((prev) => ({ ...prev, highlightsTitle: val }))
              }
              isEditing={isCanvasEditMode}
            />
          </h3>
          <p
            style={{ color: highlightsBg.textColor || undefined, opacity: highlightsBg.textColor ? 0.88 : undefined }}
            className={`text-xs sm:text-sm ${!highlightsBg.textColor ? (highlightsBg.isDark ? 'text-slate-200' : 'text-slate-600') : ''}`}
          >
            <InlineEditText
              value={
                editableConfig?.highlightsSubtitle ??
                currentConfig?.highlightsSubtitle ??
                'Supercomputing GPU clusters, cleanroom micro-fabrication, and comprehensive career incubation facilities.'
              }
              onChange={(val) =>
                setEditableConfig((prev) => ({ ...prev, highlightsSubtitle: val }))
              }
              isEditing={isCanvasEditMode}
              multiline
            />
          </p>
        </div>

        {/* Dynamic Daylight Bento Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 relative z-10">
          {/* Bento Card 1: Autonomous Systems & Advanced AI Research Lab */}
          <div
            className={`p-5 sm:p-7 rounded-3xl transition-all border flex flex-col justify-between md:col-span-2 relative group/card1 ${
              bento1Bg.hasImage
                ? 'border-white/20 text-white shadow-2xl overflow-hidden'
                : bento1Bg.bgColor
                  ? 'shadow-sm'
                  : bento1Dark
                    ? 'bg-slate-900/80 backdrop-blur-xl border-white/20 text-white shadow-2xl'
                    : 'bg-white text-slate-900 border-slate-200/90 shadow-sm'
            }`}
            style={bento1Bg.style}
          >
            {bento1Bg.hasImage && (
              <div
                className="absolute inset-0 bg-slate-950 pointer-events-none rounded-3xl"
                style={{ opacity: bento1Bg.overlayOpacity }}
              />
            )}
            {isCanvasEditMode && (
              <button
                type="button"
                onClick={() =>
                  setActiveStyleModal({
                    isOpen: true,
                    sectionId: 'highlight_card_0',
                    sectionTitle: 'AI Supercomputing Card Background',
                  })
                }
                className="absolute top-3 right-3 bg-slate-900/80 hover:bg-slate-900 text-white text-[10px] font-bold px-2.5 py-1 rounded-lg border border-slate-700 shadow-xs flex items-center gap-1 opacity-0 group-hover/card1:opacity-100 transition-opacity z-20"
              >
                <Palette className="w-3 h-3 text-emerald-400" />
                <span>Style Card</span>
              </button>
            )}
            <div className="space-y-4 relative z-10">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] sm:text-xs font-mono border max-w-full ${bento1Dark ? 'bg-white/10 text-blue-300 border-white/20' : 'bg-blue-50 text-blue-700 border-blue-200'}`}>
                  <Cpu className="w-3.5 h-3.5 shrink-0" />
                  <InlineEditText
                    value={card1.badge}
                    onChange={(val) => handleUpdateBentoCard(0, 'badge', val)}
                    isEditing={isCanvasEditMode}
                  />
                </div>
                <span className={`text-[10px] font-mono font-semibold px-2.5 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${bento1Dark ? 'bg-white/10 text-slate-300 border-white/20' : 'bg-slate-100 text-slate-500 border-slate-200'}`}>
                  <InlineEditText
                    value={card1.tag}
                    onChange={(val) => handleUpdateBentoCard(0, 'tag', val)}
                    isEditing={isCanvasEditMode}
                  />
                </span>
              </div>
              <h4
                style={{ color: bento1Bg.textColor || undefined }}
                className={`text-2xl sm:text-3xl font-editorial font-bold leading-tight ${!bento1Bg.textColor ? (bento1Dark ? 'text-white' : 'text-slate-950') : ''}`}
              >
                <InlineEditText
                  value={card1.title}
                  onChange={(val) => handleUpdateBentoCard(0, 'title', val)}
                  isEditing={isCanvasEditMode}
                />
              </h4>
              <p
                style={{ color: bento1Bg.textColor || undefined, opacity: bento1Bg.textColor ? 0.88 : undefined }}
                className={`text-xs sm:text-sm leading-relaxed max-w-2xl ${!bento1Bg.textColor ? (bento1Dark ? 'text-slate-200' : 'text-slate-600') : ''}`}
              >
                <InlineEditText
                  value={card1.description}
                  onChange={(val) => handleUpdateBentoCard(0, 'description', val)}
                  isEditing={isCanvasEditMode}
                  multiline
                />
              </p>
            </div>
            <div className={`pt-6 grid grid-cols-1 sm:grid-cols-3 gap-3 border-t mt-6 font-mono relative z-10 ${bento1Dark ? 'border-white/10' : 'border-slate-100'}`}>
              {(card1.metrics || []).map((m, mIdx) => (
                <div
                  key={mIdx}
                  className={`p-3 rounded-2xl border transition-all ${
                    bento1Dark
                      ? 'bg-white/10 backdrop-blur-md border-white/15 text-white'
                      : 'bg-slate-50/90 border-slate-200/80 text-slate-900'
                  }`}
                >
                  <div className={`text-xl font-bold font-editorial ${bento1Dark ? 'text-white' : 'text-slate-900'}`}>
                    <InlineEditText
                      value={m.value}
                      onChange={(val) => handleUpdateBentoMetric(0, mIdx, 'value', val)}
                      isEditing={isCanvasEditMode}
                    />
                  </div>
                  <div className={`text-[10px] mt-0.5 ${bento1Dark ? 'text-slate-300' : 'text-slate-500'}`}>
                    <InlineEditText
                      value={m.label}
                      onChange={(val) => handleUpdateBentoMetric(0, mIdx, 'label', val)}
                      isEditing={isCanvasEditMode}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Bento Card 2: Central Research Library */}
          <div
            className={`p-7 rounded-3xl transition-all border flex flex-col justify-between relative group/card2 ${
              bento2Bg.hasImage
                ? 'border-white/20 text-white shadow-2xl overflow-hidden'
                : bento2Bg.bgColor
                  ? 'shadow-sm'
                  : bento2Dark
                    ? 'bg-slate-900/80 backdrop-blur-xl border-white/20 text-white shadow-2xl'
                    : 'bg-white text-slate-900 border-slate-200/90 shadow-sm hover:shadow-md'
            }`}
            style={bento2Bg.style}
          >
            {bento2Bg.hasImage && (
              <div
                className="absolute inset-0 bg-slate-950 pointer-events-none rounded-3xl"
                style={{ opacity: bento2Bg.overlayOpacity }}
              />
            )}
            {isCanvasEditMode && (
              <button
                type="button"
                onClick={() =>
                  setActiveStyleModal({
                    isOpen: true,
                    sectionId: 'highlight_card_1',
                    sectionTitle: 'Library Card Background',
                  })
                }
                className="absolute top-3 right-3 bg-slate-900/80 hover:bg-slate-900 text-white text-[10px] font-bold px-2.5 py-1 rounded-lg border border-slate-700 shadow-xs flex items-center gap-1 opacity-0 group-hover/card2:opacity-100 transition-opacity z-20"
              >
                <Palette className="w-3 h-3 text-emerald-400" />
                <span>Style Card</span>
              </button>
            )}
            <div className="space-y-3 relative z-10">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center text-white shadow-2xs"
                style={{ backgroundColor: activeThemeColors.primary }}
              >
                <BookOpen className="w-5 h-5" />
              </div>
              <h4
                style={{ color: bento2Bg.textColor || undefined }}
                className={`font-editorial font-bold text-base sm:text-lg ${!bento2Bg.textColor ? (bento2Dark ? 'text-white' : 'text-slate-900') : ''}`}
              >
                <InlineEditText
                  value={card2.title}
                  onChange={(val) => handleUpdateBentoCard(1, 'title', val)}
                  isEditing={isCanvasEditMode}
                />
              </h4>
              <p
                style={{ color: bento2Bg.textColor || undefined, opacity: bento2Bg.textColor ? 0.88 : undefined }}
                className={`text-xs leading-relaxed ${!bento2Bg.textColor ? (bento2Dark ? 'text-slate-300' : 'text-slate-600') : ''}`}
              >
                <InlineEditText
                  value={card2.description}
                  onChange={(val) => handleUpdateBentoCard(1, 'description', val)}
                  isEditing={isCanvasEditMode}
                  multiline
                />
              </p>
            </div>
            <div className={`pt-4 border-t mt-4 text-[11px] font-mono relative z-10 ${bento2Dark ? 'border-white/10 text-slate-300' : 'border-slate-100 text-slate-500'}`}>
              <InlineEditText
                value={card2.footer || '14,000+ Peer-Reviewed Journals'}
                onChange={(val) => handleUpdateBentoCard(1, 'footer', val)}
                isEditing={isCanvasEditMode}
              />
            </div>
          </div>

          {/* Dynamic highlights configured by tenant admin */}
          {userHighlights.map((h, idx) => {
            const cardBg = getSectionBg(`highlight_card_${idx + 2}`);
            const isDynDark = (cardBg.hasImage || cardBg.bgColor) ? cardBg.isDark : highlightsBg.isDark;
            return (
              <div
                key={idx}
                className={`p-6 rounded-3xl transition-all space-y-3 flex flex-col justify-between relative group/dynCard ${
                  cardBg.hasImage
                    ? 'border-white/20 text-white shadow-2xl overflow-hidden'
                    : cardBg.bgColor
                      ? 'shadow-sm'
                      : isDynDark
                        ? 'bg-slate-900/80 backdrop-blur-xl border-white/20 text-white shadow-2xl'
                        : 'border border-slate-200/90 bg-white text-slate-900 shadow-sm hover:shadow-md'
                }`}
                style={cardBg.style}
              >
                {cardBg.hasImage && (
                  <div
                    className="absolute inset-0 bg-slate-950 pointer-events-none rounded-3xl"
                    style={{ opacity: cardBg.overlayOpacity }}
                  />
                )}
                {isCanvasEditMode && (
                  <div className="absolute top-3 right-3 flex items-center gap-1 opacity-0 group-hover/dynCard:opacity-100 transition-opacity z-20">
                    <button
                      type="button"
                      onClick={() =>
                        setActiveStyleModal({
                          isOpen: true,
                          sectionId: `highlight_card_${idx + 2}`,
                          sectionTitle: `${h.title} Style`,
                        })
                      }
                      className="bg-slate-900/80 hover:bg-slate-900 text-white text-[10px] font-bold p-1 rounded-lg border border-slate-700 shadow-xs"
                      title="Style background"
                    >
                      <Palette className="w-3 h-3 text-emerald-400" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = userHighlights.filter((_, i) => i !== idx);
                        setEditableConfig((prev) => ({ ...prev, highlights: next }));
                      }}
                      className="bg-slate-900/80 hover:bg-rose-600 text-white text-[10px] font-bold p-1 rounded-lg border border-slate-700 shadow-xs"
                      title="Remove highlight"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                )}
                <div className="space-y-3 relative z-10">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-white shadow-2xs"
                    style={{ backgroundColor: activeThemeColors.primary }}
                  >
                    {renderHighlightIcon(h.icon, 'w-5 h-5')}
                  </div>
                  <h4
                    style={{ color: cardBg.textColor || undefined }}
                    className={`font-editorial font-bold text-base leading-snug ${!cardBg.textColor ? (isDynDark ? 'text-white' : 'text-slate-900') : ''}`}
                  >
                    <InlineEditText
                      value={h.title}
                      onChange={(val) => {
                        const list = [...userHighlights];
                        list[idx] = { ...list[idx], title: val };
                        setEditableConfig((prev) => ({ ...prev, highlights: list }));
                      }}
                      isEditing={isCanvasEditMode}
                    />
                  </h4>
                  <p
                    style={{ color: cardBg.textColor || undefined, opacity: cardBg.textColor ? 0.88 : undefined }}
                    className={`text-xs leading-relaxed ${!cardBg.textColor ? (isDynDark ? 'text-slate-300' : 'text-slate-600') : ''}`}
                  >
                    <InlineEditText
                      value={h.description}
                      onChange={(val) => {
                        const list = [...userHighlights];
                        list[idx] = { ...list[idx], description: val };
                        setEditableConfig((prev) => ({ ...prev, highlights: list }));
                      }}
                      isEditing={isCanvasEditMode}
                      multiline
                    />
                  </p>
                </div>
                <div className={`pt-3 border-t text-[10px] uppercase font-bold font-mono tracking-wider relative z-10 ${isDynDark ? 'border-white/10 text-slate-400' : 'border-slate-100 text-slate-400'}`}>
                  Institutional Benchmark
                </div>
              </div>
            );
          })}

          {/* Admin Add Highlight Card Action Tile */}
          {isCanvasEditMode && (
            <button
              type="button"
              onClick={() => {
                const list = [...userHighlights];
                list.push({
                  icon: 'Award',
                  title: 'New Institutional Distinction',
                  description: 'Add specific details about your laboratory, research output, or student achievement.',
                });
                setEditableConfig((prev) => ({ ...prev, highlights: list }));
              }}
              className="p-6 rounded-3xl border-2 border-dashed border-emerald-300 hover:border-emerald-500 bg-emerald-50/20 hover:bg-emerald-50/40 text-emerald-800 transition-all flex flex-col items-center justify-center gap-2 min-h-[220px]"
            >
              <Plus className="w-6 h-6 text-emerald-600" />
              <span className="text-xs font-bold font-mono">+ Add Highlight Card</span>
            </button>
          )}
        </div>
      </section>
    );
  };

  const renderColloquiumsSection = (sIdx) => {
    const colloquiumsBg = getSectionBg('colloquiums');
    const eventList = editableConfig?.colloquiums || currentConfig?.colloquiums || CURATED_COLLOQUIUMS;

    const handleUpdateColloquium = (cIdx, field, val) => {
      const list = [...eventList];
      list[cIdx] = { ...list[cIdx], [field]: val };
      setEditableConfig((prev) => ({ ...prev, colloquiums: list }));
    };

    return (
      <section
        id="colloquiums"
        className={`relative ${sectionSpacingClass} ${contentWidthClass} mx-auto w-full group/colloquiums transition-all ${
          isCanvasEditMode ? 'hover:ring-2 hover:ring-indigo-500/40 rounded-3xl p-6 sm:p-10 my-4' : ''
        }`}
        style={colloquiumsBg.style}
      >
        {colloquiumsBg.hasImage && (
          <div
            className="absolute inset-0 pointer-events-none rounded-3xl"
            style={{
              backgroundColor: `rgba(0, 0, 0, ${colloquiumsBg.overlayOpacity})`,
            }}
          />
        )}

        {isCanvasEditMode && (
          <CanvasSectionControls
            id="colloquiums"
            title="Academic Colloquiums"
            canMoveUp={sIdx > 0}
            canMoveDown={sIdx < activeSectionOrder.length - 1}
            onMoveUp={() => handleMoveSection('colloquiums', 'up')}
            onMoveDown={() => handleMoveSection('colloquiums', 'down')}
            onStyle={() =>
              setActiveStyleModal({
                isOpen: true,
                sectionId: 'colloquiums',
                sectionTitle: 'Academic Colloquiums',
              })
            }
            onToggleHide={() => handleToggleSectionVisibility('colloquiums')}
            isHidden={sections.colloquiums === false}
          />
        )}

        <div className="space-y-8 relative z-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <span
                className="text-xs font-bold tracking-wider uppercase px-3 py-1 rounded-full text-white inline-flex items-center gap-1.5 shadow-2xs"
                style={{ backgroundColor: activeThemeColors.primary }}
              >
                <CalendarDays className="w-3.5 h-3.5" />
                <span>Academic Newsroom & Colloquiums</span>
              </span>
              <h3
                style={{ color: colloquiumsBg.textColor || undefined }}
                className={`text-3xl sm:text-4xl font-editorial font-bold ${!colloquiumsBg.textColor ? (colloquiumsBg.isDark ? 'text-white' : 'text-slate-950') : ''} tracking-tight`}
              >
                <InlineEditText
                  value={editableConfig?.colloquiumsTitle ?? currentConfig?.colloquiumsTitle ?? 'Dispatches from the Frontier of Discovery'}
                  onChange={(val) =>
                    setEditableConfig((prev) => ({ ...prev, colloquiumsTitle: val }))
                  }
                  isEditing={isCanvasEditMode}
                />
              </h3>
              <p
                style={{ color: colloquiumsBg.textColor || undefined, opacity: colloquiumsBg.textColor ? 0.88 : undefined }}
                className={`text-xs sm:text-sm ${!colloquiumsBg.textColor ? (colloquiumsBg.isDark ? 'text-slate-200' : 'text-slate-600') : ''} leading-relaxed`}
              >
                <InlineEditText
                  value={
                    editableConfig?.colloquiumsSubtitle ??
                    currentConfig?.colloquiumsSubtitle ??
                    'Distinguished faculty keynote series, international research conferences, and inter-collegiate innovation hackathons hosted on our university campus.'
                  }
                  onChange={(val) =>
                    setEditableConfig((prev) => ({ ...prev, colloquiumsSubtitle: val }))
                  }
                  isEditing={isCanvasEditMode}
                  multiline
                />
              </p>
            </div>
            <div className="shrink-0 flex items-center gap-2">
              <span className={`text-xs font-mono px-3 py-1.5 rounded-xl border ${colloquiumsBg.isDark ? 'bg-white/10 text-slate-300 border-white/20' : 'text-slate-500 bg-slate-100 border-slate-200'}`}>
                Odd Semester 2026-27 Colloquium Series
              </span>
            </div>
          </div>

          {/* 3-Column Colloquium Cards Grid */}
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {eventList.map((item, cIdx) => {
              const cardBg = getSectionBg(`colloquium_card_${cIdx}`);
              const isEventDark = (cardBg.hasImage || cardBg.bgColor) ? cardBg.isDark : colloquiumsBg.isDark;
              return (
                <div
                  key={cIdx}
                  className={`p-6 rounded-3xl transition-all flex flex-col justify-between group relative ${
                    cardBg.hasImage
                      ? 'border-white/20 text-white shadow-2xl overflow-hidden'
                      : cardBg.bgColor
                        ? 'shadow-xs hover:shadow-xl'
                        : isEventDark
                          ? 'bg-slate-900/80 backdrop-blur-xl border border-white/20 text-white shadow-2xl'
                          : 'bg-white border border-slate-200/90 shadow-xs hover:shadow-xl hover:border-slate-300'
                  }`}
                  style={cardBg.style}
                >
                  {cardBg.hasImage && (
                    <div
                      className="absolute inset-0 bg-slate-950 pointer-events-none rounded-3xl"
                      style={{ opacity: cardBg.overlayOpacity }}
                    />
                  )}
                  {isCanvasEditMode && (
                    <div className="absolute top-3 right-3 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity z-20">
                      <button
                        type="button"
                        onClick={() =>
                          setActiveStyleModal({
                            isOpen: true,
                            sectionId: `colloquium_card_${cIdx}`,
                            sectionTitle: `${item.title} Style`,
                          })
                        }
                        className="bg-slate-900/80 hover:bg-slate-900 text-white text-[10px] font-bold p-1 rounded-lg border border-slate-700 shadow-xs"
                        title="Style card background"
                      >
                        <Palette className="w-3 h-3 text-emerald-400" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = eventList.filter((_, i) => i !== cIdx);
                          setEditableConfig((prev) => ({ ...prev, colloquiums: next }));
                        }}
                        className="bg-slate-900/80 hover:bg-rose-600 text-white text-[10px] font-bold p-1 rounded-lg border border-slate-700 shadow-xs"
                        title="Remove event"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                  <div className="space-y-4 relative z-10">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border font-mono ${isEventDark ? 'bg-white/10 text-blue-300 border-white/20' : 'bg-blue-50 text-blue-800 border-blue-200'}`}>
                        <InlineEditText
                          value={item.category}
                          onChange={(val) => handleUpdateColloquium(cIdx, 'category', val)}
                          isEditing={isCanvasEditMode}
                        />
                      </span>
                      <span className={`text-xs font-bold font-mono flex items-center gap-1 ${isEventDark ? 'text-slate-300' : 'text-slate-500'}`}>
                        <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <InlineEditText
                          value={item.date}
                          onChange={(val) => handleUpdateColloquium(cIdx, 'date', val)}
                          isEditing={isCanvasEditMode}
                        />
                      </span>
                    </div>

                    <div>
                      <h4
                        style={{ color: cardBg.textColor || undefined }}
                        className={`font-editorial font-bold text-lg leading-snug group-hover:text-primary transition-colors ${!cardBg.textColor ? (isEventDark ? 'text-white' : 'text-slate-900') : ''}`}
                      >
                        <InlineEditText
                          value={item.title}
                          onChange={(val) => handleUpdateColloquium(cIdx, 'title', val)}
                          isEditing={isCanvasEditMode}
                        />
                      </h4>
                      <p
                        style={{ color: cardBg.textColor || undefined, opacity: cardBg.textColor ? 0.88 : undefined }}
                        className={`text-xs mt-2 leading-relaxed line-clamp-3 ${!cardBg.textColor ? (isEventDark ? 'text-slate-300' : 'text-slate-600') : ''}`}
                      >
                        <InlineEditText
                          value={item.description}
                          onChange={(val) => handleUpdateColloquium(cIdx, 'description', val)}
                          isEditing={isCanvasEditMode}
                          multiline
                        />
                      </p>
                    </div>

                    <div className={`space-y-1.5 pt-3 border-t text-xs ${isEventDark ? 'border-white/10 text-slate-300' : 'border-slate-100 text-slate-600'}`}>
                      <div className="flex items-center gap-2 text-[11px]">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate flex-1">
                          <InlineEditText
                            value={item.venue}
                            onChange={(val) => handleUpdateColloquium(cIdx, 'venue', val)}
                            isEditing={isCanvasEditMode}
                          />
                        </span>
                      </div>
                      <div className={`flex items-center gap-2 text-[11px] font-medium ${isEventDark ? 'text-white' : 'text-slate-800'}`}>
                        <Users className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <span className="truncate flex-1">
                          <InlineEditText
                            value={item.keynote}
                            onChange={(val) => handleUpdateColloquium(cIdx, 'keynote', val)}
                            isEditing={isCanvasEditMode}
                          />
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className={`pt-5 mt-4 border-t relative z-10 ${isEventDark ? 'border-white/10' : 'border-slate-100'}`}>
                    <button
                      onClick={() => {
                        setApplicantForm((prev) => ({
                          ...prev,
                          notes: `Inquiry / RSVP regarding: ${item.title}`,
                        }));
                        setIsApplyModalOpen(true);
                      }}
                      className={`w-full py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all font-sans ${
                        isEventDark
                          ? 'bg-white/15 hover:bg-white/25 text-white border border-white/25'
                          : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border border-slate-200 group-hover:border-slate-300'
                      }`}
                    >
                      <span>Colloquium Information & RSVP</span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
                    </button>
                  </div>
                </div>
              );
            })}

            {/* Admin Add Colloquium Event Button */}
            {isCanvasEditMode && (
              <button
                type="button"
                onClick={() => {
                  const next = [...eventList];
                  next.push({
                    title: 'New Campus Colloquium & Symposium',
                    date: 'Upcoming Academic Session',
                    venue: 'Institutional Research Amphitheater',
                    category: 'Keynote Colloquium',
                    keynote: 'Invited Industry Expert & Academic Chair',
                    description: 'Brief abstract describing the lecture agenda, keynote speakers, and symposium schedule.',
                  });
                  setEditableConfig((prev) => ({ ...prev, colloquiums: next }));
                }}
                className="p-6 rounded-3xl border-2 border-dashed border-emerald-300 hover:border-emerald-500 bg-emerald-50/20 hover:bg-emerald-50/40 text-emerald-800 transition-all flex flex-col items-center justify-center gap-2 min-h-[220px]"
              >
                <Plus className="w-6 h-6 text-emerald-600" />
                <span className="text-xs font-bold font-mono">+ Add News / Colloquium Event</span>
              </button>
            )}
          </div>
        </div>
      </section>
    );
  };

  const renderAdmissionsSection = (sIdx) => {
    const admissionsBg = getSectionBg('admissions');
    const defaultSteps = [
      { step: '01', title: 'Digital Dossier', desc: 'Fill application and upload certified transcripts.' },
      { step: '02', title: 'Merit Scrutiny', desc: 'Automated eligibility and entrance rank verification.' },
      { step: '03', title: 'Seat Confirmation', desc: 'Provisional allotment letter & fee concession.' },
      { step: '04', title: 'Biometric Enrollment', desc: 'Face vector enrollment & instant student ERP access.' },
    ];
    const steps = editableConfig?.admissionsSteps || defaultSteps;

    const handleUpdateStep = (idx, field, val) => {
      const list = [...steps];
      list[idx] = { ...list[idx], [field]: val };
      setEditableConfig((prev) => ({ ...prev, admissionsSteps: list }));
    };

    return (
      <section
        id="admissions"
        className={`relative ${sectionSpacingClass} bg-slate-50/80 border-y border-slate-200/90 text-slate-900 w-full overflow-hidden group/admissions transition-all ${
          isCanvasEditMode ? 'hover:ring-2 hover:ring-indigo-500/40 p-6 sm:p-10 my-4' : ''
        }`}
        style={admissionsBg.style}
      >
        {admissionsBg.hasImage && (
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              backgroundColor: `rgba(0, 0, 0, ${admissionsBg.overlayOpacity})`,
            }}
          />
        )}

        {isCanvasEditMode && (
          <CanvasSectionControls
            id="admissions"
            title="Admissions Window"
            canMoveUp={sIdx > 0}
            canMoveDown={sIdx < activeSectionOrder.length - 1}
            onMoveUp={() => handleMoveSection('admissions', 'up')}
            onMoveDown={() => handleMoveSection('admissions', 'down')}
            onStyle={() =>
              setActiveStyleModal({
                isOpen: true,
                sectionId: 'admissions',
                sectionTitle: 'Admissions Window',
              })
            }
            onToggleHide={() => handleToggleSectionVisibility('admissions')}
            isHidden={sections.admissions === false}
          />
        )}

        <div className={`${contentWidthClass} mx-auto relative z-10 space-y-10`}>
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-white text-emerald-800 text-xs font-bold border border-slate-200 font-mono shadow-2xs">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>Admissions Window 2026-27</span>
            </div>
            <h3
              style={{ color: admissionsBg.textColor || undefined }}
              className={`text-3xl sm:text-5xl font-editorial font-bold ${!admissionsBg.textColor ? (admissionsBg.isDark ? 'text-white' : 'text-slate-950') : ''} tracking-tight`}
            >
              <InlineEditText
                value={editableConfig?.admissionsTitle ?? currentConfig?.admissionsTitle ?? 'Ready to Shape Your Future?'}
                onChange={(val) =>
                  setEditableConfig((prev) => ({ ...prev, admissionsTitle: val }))
                }
                isEditing={isCanvasEditMode}
              />
            </h3>
            <p
              style={{ color: admissionsBg.textColor || undefined, opacity: admissionsBg.textColor ? 0.88 : undefined }}
              className={`text-xs sm:text-base ${!admissionsBg.textColor ? (admissionsBg.isDark ? 'text-slate-200' : 'text-slate-600') : ''} max-w-xl mx-auto leading-relaxed`}
            >
              <InlineEditText
                value={
                  editableConfig?.admissionsNotice ??
                  currentConfig?.admissionsNotice ??
                  'Applications for the upcoming academic session are now open. Apply online through our official intake portal.'
                }
                onChange={(val) =>
                  setEditableConfig((prev) => ({ ...prev, admissionsNotice: val }))
                }
                isEditing={isCanvasEditMode}
                multiline
              />
            </p>
          </div>

          {/* 4-Step Intake Timeline */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 max-w-5xl mx-auto">
            {steps.map((item, idx) => (
              <div
                key={idx}
                className={`p-5 rounded-2xl border transition-all space-y-1.5 text-left ${
                  admissionsBg.isDark
                    ? 'bg-white/10 backdrop-blur-md border-white/15 text-white shadow-xs'
                    : 'bg-white border-slate-200/90 text-slate-900 shadow-2xs'
                }`}
              >
                <span className={`text-xs font-bold font-mono ${admissionsBg.isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>STEP {item.step}</span>
                <h5 className={`font-bold text-sm ${admissionsBg.isDark ? 'text-white' : 'text-slate-900'}`}>
                  <InlineEditText
                    value={item.title}
                    onChange={(val) => handleUpdateStep(idx, 'title', val)}
                    isEditing={isCanvasEditMode}
                  />
                </h5>
                <p className={`text-xs leading-snug ${admissionsBg.isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                  <InlineEditText
                    value={item.desc}
                    onChange={(val) => handleUpdateStep(idx, 'desc', val)}
                    isEditing={isCanvasEditMode}
                    multiline
                  />
                </p>
              </div>
            ))}
          </div>

          <div className="pt-2 flex flex-wrap justify-center gap-3.5">
            <button
              onClick={() => setIsApplyModalOpen(true)}
              className="px-7 py-3.5 rounded-xl font-bold text-xs sm:text-sm text-white shadow-md hover:scale-105 active:scale-95 transition-all flex items-center justify-center gap-2"
              style={{ backgroundColor: activeThemeColors.primary }}
            >
              <Sparkles className="w-4 h-4 text-amber-300" />
              <span>
                <InlineEditText
                  value={editableConfig?.admissionsApplyButtonText ?? currentConfig?.admissionsApplyButtonText ?? 'Start Online Application'}
                  onChange={(val) =>
                    setEditableConfig((prev) => ({ ...prev, admissionsApplyButtonText: val }))
                  }
                  isEditing={isCanvasEditMode}
                />
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
            {sections.programs && (
              <a
                href="#programs"
                className="px-6 py-3.5 rounded-xl font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-300 shadow-2xs transition-all flex items-center justify-center gap-1.5 text-xs sm:text-sm"
              >
                <BookOpen className="w-4 h-4 mr-1 text-slate-500" />
                <span>
                  <InlineEditText
                    value={editableConfig?.admissionsReviewTracksText ?? currentConfig?.admissionsReviewTracksText ?? 'Review Academic Tracks'}
                    onChange={(val) =>
                      setEditableConfig((prev) => ({ ...prev, admissionsReviewTracksText: val }))
                    }
                    isEditing={isCanvasEditMode}
                  />
                </span>
              </a>
            )}
          </div>
        </div>
      </section>
    );
  };

  const renderContactSection = (sIdx) => {
    const contactBg = getSectionBg('contact');
    return (
      <section
        id="contact"
        className={`relative ${sectionSpacingClass} ${contentWidthClass} mx-auto w-full group/contact transition-all ${
          isCanvasEditMode ? 'hover:ring-2 hover:ring-indigo-500/40 rounded-3xl p-6 sm:p-10 my-4' : ''
        }`}
        style={contactBg.style}
      >
        {contactBg.hasImage && (
          <div
            className="absolute inset-0 pointer-events-none rounded-3xl"
            style={{
              backgroundColor: `rgba(0, 0, 0, ${contactBg.overlayOpacity})`,
            }}
          />
        )}

      {isCanvasEditMode && (
        <CanvasSectionControls
          id="contact"
          title="Campus Directory & Contact"
          canMoveUp={sIdx > 0}
          canMoveDown={sIdx < activeSectionOrder.length - 1}
          onMoveUp={() => handleMoveSection('contact', 'up')}
          onMoveDown={() => handleMoveSection('contact', 'down')}
          onStyle={() =>
            setActiveStyleModal({
              isOpen: true,
              sectionId: 'contact',
              sectionTitle: 'Campus Directory & Contact',
            })
          }
          onToggleHide={() => handleToggleSectionVisibility('contact')}
          isHidden={sections.contact === false}
        />
      )}

      <div className={`${isCompact ? 'grid grid-cols-1 gap-8' : 'grid lg:grid-cols-12 gap-10'} items-center relative z-10`}>
        <div className={`${isCompact ? 'w-full' : 'lg:col-span-7'} space-y-6`}>
          <span
            className="text-xs font-bold tracking-wider uppercase px-3 py-1 rounded-full text-white inline-block shadow-2xs"
            style={{ backgroundColor: activeThemeColors.primary }}
          >
            Campus Directory
          </span>
          <h3
            style={{ color: contactBg.textColor || undefined }}
            className={`text-3xl sm:text-4xl font-editorial font-bold ${!contactBg.textColor ? (contactBg.isDark ? 'text-white' : 'text-slate-950') : ''} tracking-tight`}
          >
            <InlineEditText
              value={editableConfig?.contactTitle ?? currentConfig?.contactTitle ?? 'Location & Institutional Secretariat'}
              onChange={(val) =>
                setEditableConfig((prev) => ({ ...prev, contactTitle: val }))
              }
              isEditing={isCanvasEditMode}
            />
          </h3>
          <p
            style={{ color: contactBg.textColor || undefined, opacity: contactBg.textColor ? 0.88 : undefined }}
            className={`text-xs sm:text-sm ${!contactBg.textColor ? (contactBg.isDark ? 'text-slate-200' : 'text-slate-600') : ''} leading-relaxed max-w-xl`}
          >
            <InlineEditText
              value={editableConfig?.contactSubtitle ?? currentConfig?.contactSubtitle ?? 'Visit our administrative campus or connect with our admissions counselors and department chairs for program consultations.'}
              onChange={(val) =>
                setEditableConfig((prev) => ({ ...prev, contactSubtitle: val }))
              }
              isEditing={isCanvasEditMode}
              multiline
            />
          </p>

          <div className="space-y-4 pt-1">
            <div className={`flex items-start gap-3.5 p-3.5 rounded-2xl border transition-all ${contactBg.isDark ? 'bg-white/10 backdrop-blur-md border-white/15 text-white' : 'bg-white border-slate-200'}`}>
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0 shadow-2xs"
                style={{ backgroundColor: activeThemeColors.primary }}
              >
                <MapPin className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <h5 className={`font-bold text-xs sm:text-sm ${contactBg.isDark ? 'text-white' : 'text-slate-950'}`}>Campus Coordinates & Address</h5>
                <div className={`text-xs mt-0.5 leading-relaxed ${contactBg.isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                  <InlineEditText
                    value={editableConfig?.campusAddress || currentConfig?.campusAddress || contact?.address || 'Main Institutional University Campus, Tech Park Boulevard'}
                    onChange={(val) =>
                      setEditableConfig((prev) => ({ ...prev, campusAddress: val }))
                    }
                    isEditing={isCanvasEditMode}
                  />
                </div>
              </div>
            </div>

            <div className={`flex items-start gap-3.5 p-3.5 rounded-2xl border transition-all ${contactBg.isDark ? 'bg-white/10 backdrop-blur-md border-white/15 text-white' : 'bg-white border-slate-200'}`}>
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0 shadow-2xs"
                style={{ backgroundColor: activeThemeColors.primary }}
              >
                <Phone className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <h5 className={`font-bold text-xs sm:text-sm ${contactBg.isDark ? 'text-white' : 'text-slate-950'}`}>Admissions & Registrar Helpline</h5>
                <div className={`text-xs mt-0.5 font-mono ${contactBg.isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                  <InlineEditText
                    value={editableConfig?.contactPhone || currentConfig?.contactPhone || contact?.phone || '+91 (0) 11 2345 6789'}
                    onChange={(val) =>
                      setEditableConfig((prev) => ({ ...prev, contactPhone: val }))
                    }
                    isEditing={isCanvasEditMode}
                  />
                </div>
              </div>
            </div>

            <div className={`flex items-start gap-3.5 p-3.5 rounded-2xl border transition-all ${contactBg.isDark ? 'bg-white/10 backdrop-blur-md border-white/15 text-white' : 'bg-white border-slate-200'}`}>
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0 shadow-2xs"
                style={{ backgroundColor: activeThemeColors.primary }}
              >
                <Mail className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <h5 className={`font-bold text-xs sm:text-sm ${contactBg.isDark ? 'text-white' : 'text-slate-950'}`}>Official Communication Desk</h5>
                <div className={`text-xs mt-0.5 font-mono ${contactBg.isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                  <InlineEditText
                    value={editableConfig?.contactEmail || currentConfig?.contactEmail || contact?.email || 'admissions@institution.edu'}
                    onChange={(val) =>
                      setEditableConfig((prev) => ({ ...prev, contactEmail: val }))
                    }
                    isEditing={isCanvasEditMode}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Dedicated ERP & Online Services Card */}
        <div className={`${isCompact ? 'w-full' : 'lg:col-span-5'} p-7 rounded-3xl transition-all space-y-4 ${contactBg.isDark ? 'bg-slate-900/80 backdrop-blur-xl border border-white/20 text-white shadow-2xl' : 'bg-white text-slate-900 border border-slate-200 shadow-sm'}`}>
          <div
            className="w-10 h-10 rounded-xl text-white flex items-center justify-center shadow-2xs"
            style={{ backgroundColor: activeThemeColors.primary }}
          >
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h4 className={`font-extrabold text-lg ${contactBg.isDark ? 'text-white' : 'text-slate-900'}`}>
            <InlineEditText
              value={editableConfig?.contactErpTitle ?? currentConfig?.contactErpTitle ?? 'Online Student & Faculty Services'}
              onChange={(val) => setEditableConfig((prev) => ({ ...prev, contactErpTitle: val }))}
              isEditing={isCanvasEditMode}
            />
          </h4>
          <p className={`text-xs leading-relaxed ${contactBg.isDark ? 'text-slate-300' : 'text-slate-600'}`}>
            <InlineEditText
              value={
                editableConfig?.contactErpSubtitle ??
                currentConfig?.contactErpSubtitle ??
                'Enrolled students, faculty members, and institutional administrators can securely authenticate into AttendEase ERP to access attendance history, lecture schedules, LMS course notes, leave requests, and statutory grade registries.'
              }
              onChange={(val) => setEditableConfig((prev) => ({ ...prev, contactErpSubtitle: val }))}
              isEditing={isCanvasEditMode}
              multiline
            />
          </p>
          <div className="pt-2">
            <Link
              to={`/login/${portal.subdomain}`}
              className="inline-flex items-center justify-center w-full px-5 py-3 rounded-xl font-bold text-xs sm:text-sm text-white shadow-md hover:scale-[1.02] active:scale-[0.98] transition-all"
              style={{ backgroundColor: activeThemeColors.primary }}
            >
              <span>
                <InlineEditText
                  value={editableConfig?.contactErpButtonText ?? currentConfig?.contactErpButtonText ?? 'Launch Institutional ERP Console'}
                  onChange={(val) => setEditableConfig((prev) => ({ ...prev, contactErpButtonText: val }))}
                  isEditing={isCanvasEditMode}
                />
              </span>
              <ArrowRight className="w-4 h-4 ml-2" />
            </Link>
          </div>
          <div className={`text-[11px] font-mono text-center pt-1 ${contactBg.isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            <InlineEditText
              value={editableConfig?.contactErpTrustText ?? currentConfig?.contactErpTrustText ?? 'Protected by 256-Bit SSL/TLS & Face Vector Encryption'}
              onChange={(val) => setEditableConfig((prev) => ({ ...prev, contactErpTrustText: val }))}
              isEditing={isCanvasEditMode}
            />
          </div>
        </div>
      </div>
    </section>
  );
};

  const renderCustomSection = (sectionKey, sIdx) => {
    const cSec = (editableConfig?.customSections || currentConfig?.customSections || []).find((c) => c.id === sectionKey);
    if (!cSec) return null;
    return (
      <div className="relative group/custom">
        {isCanvasEditMode && (
          <CanvasSectionControls
            id={cSec.id}
            title={cSec.title || 'Custom Section'}
            canMoveUp={sIdx > 0}
            canMoveDown={sIdx < activeSectionOrder.length - 1}
            onMoveUp={() => handleMoveSection(cSec.id, 'up')}
            onMoveDown={() => handleMoveSection(cSec.id, 'down')}
            onStyle={() =>
              setActiveStyleModal({
                isOpen: true,
                sectionId: cSec.id,
                sectionTitle: cSec.title || 'Custom Section',
              })
            }
            onToggleHide={() => handleToggleSectionVisibility(cSec.id)}
            isHidden={cSec.isActive === false}
            onDelete={() => handleDeleteCustomSection(cSec.id)}
          />
        )}
        <CustomSectionRenderer
          section={cSec}
          isEditing={isCanvasEditMode}
          onUpdateSection={handleUpdateCustomSection}
          sectionSpacingClass={sectionSpacingClass}
          contentWidthClass={contentWidthClass}
        />
      </div>
    );
  };
  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 overflow-x-hidden relative selection:bg-slate-800 selection:text-white">
      {/* 
        ========================================================================
        FLOATING CANVAS VIEWPORT DEVICE SWITCHER (For Admin Visual Live Previews)
        ========================================================================
      */}
      {/* 
        ========================================================================
        STICKY CANVAS BUILDER TOP BAR (When Canvas Edit Mode is active)
        ========================================================================
      */}
      {isTenantAdmin && isCanvasEditMode && (
        <StickyCanvasToolbar
          viewportMode={viewportMode}
          setViewportMode={setViewportMode}
          onOpenTemplates={() => {
            setInsertSectionIndex(null);
            setIsBlockTemplateModalOpen(true);
          }}
          onOpenTheme={() => {
            setIsThemeModalOpen(true);
          }}
          onSave={handleSaveLayout}
          onExit={() => setIsCanvasEditMode(false)}
          saveLoading={saveLoading}
        />
      )}

      {/* 
        ========================================================================
        MAIN PAGE CONTENT CONTAINER (Full-width & responsive)
        ========================================================================
      */}
      <div
        className={`min-h-screen bg-white text-slate-800 flex flex-col font-sans transition-all duration-300 ease-in-out ${isCanvasEditMode ? 'pt-14' : ''
          } ${viewportMode === 'tablet'
            ? 'max-w-[768px] mx-auto my-8 rounded-3xl border border-slate-300 shadow-2xl overflow-hidden'
            : viewportMode === 'mobile'
              ? 'max-w-[390px] mx-auto my-8 rounded-[40px] border-[8px] border-slate-800 shadow-2xl overflow-hidden'
              : 'w-full'
          }`}
      >
        {/* 
          ========================================================================
          MAIN NAVBAR (Customizable Atmosphere, Background & High Contrast)
          ========================================================================
        */}
        {(() => {
          const navbarBg = getSectionBg('navbar');
          const isNavbarDark = navbarBg.isDark;
          return (
            <header
              className={`sticky top-0 z-40 transition-all ${navbarHeightClass} flex items-center shadow-2xs relative ${
                navbarBg.hasImage ? '' : navbarBg.bgColor ? '' : 'bg-white/95 backdrop-blur-md'
              } ${isNavbarDark ? 'text-white border-white/10' : 'text-slate-800 border-slate-200/80'} border-b`}
              style={navbarBg.style}
            >
              {navbarBg.hasImage && (
                <div
                  className="absolute inset-0 bg-slate-950 pointer-events-none"
                  style={{ opacity: navbarBg.overlayOpacity }}
                />
              )}

              <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 relative z-10">
                {/* Institution Brand Monogram & Name */}
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 sm:flex-initial sm:max-w-sm xl:max-w-md">
                  {logo ? (
                    <img
                      src={logo}
                      alt={name}
                      className="h-10 sm:h-11 w-auto object-contain rounded-xl shadow-xs ring-1 ring-slate-900/10 shrink-0"
                    />
                  ) : (
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-serif font-black text-lg shadow-sm shrink-0 border border-white/20"
                      style={{ backgroundColor: activeThemeColors.primary }}
                    >
                      {name.charAt(0)}
                    </div>
                  )}
                  <div className="min-w-0">
                    <h1
                      className={`font-extrabold text-xs sm:text-sm ${isNavbarDark ? 'text-white' : 'text-slate-950'} leading-tight tracking-tight truncate font-sans`}
                      title={navbarBrandTitle}
                    >
                      <InlineEditText
                        value={editableConfig?.navbarConfig?.brandTitleOverride ?? currentConfig?.navbarConfig?.brandTitleOverride ?? navbarBrandTitle}
                        onChange={(val) =>
                          setEditableConfig((prev) => ({
                            ...prev,
                            navbarConfig: { ...(prev?.navbarConfig || {}), brandTitleOverride: val },
                          }))
                        }
                        isEditing={isCanvasEditMode}
                        placeholder="Institution Name..."
                      />
                    </h1>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className={`text-[10px] sm:text-[11px] ${isNavbarDark ? 'text-slate-300' : 'text-slate-500'} font-medium truncate font-sans`}>
                        <InlineEditText
                          value={editableConfig?.navbarConfig?.brandSubtitleOverride ?? currentConfig?.navbarConfig?.brandSubtitleOverride ?? navbarBrandSubtitle}
                          onChange={(val) =>
                            setEditableConfig((prev) => ({
                              ...prev,
                              navbarConfig: { ...(prev?.navbarConfig || {}), brandSubtitleOverride: val },
                            }))
                          }
                          isEditing={isCanvasEditMode}
                          placeholder="Official Campus Website..."
                        />
                      </span>
                      {showNaacBadge && collegeMetadata?.naacGrade && (
                        <span className="hidden sm:inline-flex items-center gap-0.5 bg-amber-50 text-amber-800 px-1.5 py-0.2 rounded-full text-[9px] font-bold border border-amber-300 shrink-0 font-mono">
                          <Award className="w-2.5 h-2.5 text-amber-600" /> NAAC {collegeMetadata.naacGrade}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Desktop Navigation Links */}
                <nav className={`${isCompact ? 'hidden' : 'hidden lg:flex'} items-center gap-5 xl:gap-8 text-xs sm:text-[13px] font-semibold ${isNavbarDark ? 'text-slate-200' : 'text-slate-600'}`}>
                  {sections.about && (
                    <a href="#about" className={`${isNavbarDark ? 'hover:text-white' : 'hover:text-slate-950'} transition-colors flex items-center gap-1`}>
                      <InlineEditText
                        value={editableConfig?.navbarConfig?.links?.about ?? currentConfig?.navbarConfig?.links?.about ?? 'Overview'}
                        onChange={(val) =>
                          setEditableConfig((prev) => ({
                            ...prev,
                            navbarConfig: {
                              ...(prev?.navbarConfig || {}),
                              links: { ...(prev?.navbarConfig?.links || {}), about: val },
                            },
                          }))
                        }
                        isEditing={isCanvasEditMode}
                      />
                    </a>
                  )}
                  {sections.programs && (
                    <a href="#programs" className={`${isNavbarDark ? 'hover:text-white' : 'hover:text-slate-950'} transition-colors flex items-center gap-1`}>
                      <InlineEditText
                        value={editableConfig?.navbarConfig?.links?.programs ?? currentConfig?.navbarConfig?.links?.programs ?? 'Programs & Curricula'}
                        onChange={(val) =>
                          setEditableConfig((prev) => ({
                            ...prev,
                            navbarConfig: {
                              ...(prev?.navbarConfig || {}),
                              links: { ...(prev?.navbarConfig?.links || {}), programs: val },
                            },
                          }))
                        }
                        isEditing={isCanvasEditMode}
                      />
                    </a>
                  )}
                  {sections.highlights && (
                    <a href="#highlights" className={`${isNavbarDark ? 'hover:text-white' : 'hover:text-slate-950'} transition-colors flex items-center gap-1`}>
                      <InlineEditText
                        value={editableConfig?.navbarConfig?.links?.highlights ?? currentConfig?.navbarConfig?.links?.highlights ?? 'Campus & Research'}
                        onChange={(val) =>
                          setEditableConfig((prev) => ({
                            ...prev,
                            navbarConfig: {
                              ...(prev?.navbarConfig || {}),
                              links: { ...(prev?.navbarConfig?.links || {}), highlights: val },
                            },
                          }))
                        }
                        isEditing={isCanvasEditMode}
                      />
                    </a>
                  )}
                  {sections.events !== false && (
                    <a href="#colloquiums" className={`${isNavbarDark ? 'hover:text-white' : 'hover:text-slate-950'} transition-colors flex items-center gap-1`}>
                      <InlineEditText
                        value={editableConfig?.navbarConfig?.links?.events ?? currentConfig?.navbarConfig?.links?.events ?? 'Colloquiums & News'}
                        onChange={(val) =>
                          setEditableConfig((prev) => ({
                            ...prev,
                            navbarConfig: {
                              ...(prev?.navbarConfig || {}),
                              links: { ...(prev?.navbarConfig?.links || {}), events: val },
                            },
                          }))
                        }
                        isEditing={isCanvasEditMode}
                      />
                    </a>
                  )}
                  {sections.admissions && (
                    <a href="#admissions" className={`${isNavbarDark ? 'hover:text-white' : 'hover:text-slate-950'} transition-colors flex items-center gap-1`}>
                      <InlineEditText
                        value={editableConfig?.navbarConfig?.links?.admissions ?? currentConfig?.navbarConfig?.links?.admissions ?? 'Admissions'}
                        onChange={(val) =>
                          setEditableConfig((prev) => ({
                            ...prev,
                            navbarConfig: {
                              ...(prev?.navbarConfig || {}),
                              links: { ...(prev?.navbarConfig?.links || {}), admissions: val },
                            },
                          }))
                        }
                        isEditing={isCanvasEditMode}
                      />
                    </a>
                  )}
                  {sections.contact && (
                    <a href="#contact" className={`${isNavbarDark ? 'hover:text-white' : 'hover:text-slate-950'} transition-colors flex items-center gap-1`}>
                      <InlineEditText
                        value={editableConfig?.navbarConfig?.links?.contact ?? currentConfig?.navbarConfig?.links?.contact ?? 'Campus Directory'}
                        onChange={(val) =>
                          setEditableConfig((prev) => ({
                            ...prev,
                            navbarConfig: {
                              ...(prev?.navbarConfig || {}),
                              links: { ...(prev?.navbarConfig?.links || {}), contact: val },
                            },
                          }))
                        }
                        isEditing={isCanvasEditMode}
                      />
                    </a>
                  )}
                </nav>

                {/* Action Buttons & Mobile Hamburger */}
                <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
                  {currentConfig?.admissionsOpen && (
                    <button
                      onClick={() => setIsApplyModalOpen(true)}
                      className="hidden sm:inline-flex px-3 sm:px-4 py-2 text-xs font-bold text-white rounded-xl shadow-xs hover:shadow-md hover:scale-[1.02] active:scale-[0.98] transition-all items-center gap-1.5 whitespace-nowrap"
                      style={{ backgroundColor: activeThemeColors.primary }}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span className={isCompact ? 'hidden sm:inline' : 'inline'}>
                        <InlineEditText
                          value={editableConfig?.navbarConfig?.ctaButtonText ?? currentConfig?.navbarConfig?.ctaButtonText ?? navbarCtaText}
                          onChange={(val) =>
                            setEditableConfig((prev) => ({
                              ...prev,
                              navbarConfig: { ...(prev?.navbarConfig || {}), ctaButtonText: val },
                            }))
                          }
                          isEditing={isCanvasEditMode}
                        />
                      </span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <Link
                    to={`/login/${portal.subdomain}`}
                    className={`inline-flex items-center px-3 sm:px-3.5 py-2 text-xs font-bold rounded-xl border ${
                      isNavbarDark
                        ? 'border-white/20 text-white bg-white/10 hover:bg-white/20'
                        : 'border-slate-300 text-slate-800 bg-white hover:bg-slate-50 shadow-2xs hover:border-slate-400'
                    } transition-all`}
                  >
                    <span>
                      <InlineEditText
                        value={editableConfig?.navbarConfig?.loginButtonText ?? currentConfig?.navbarConfig?.loginButtonText ?? navbarLoginText}
                        onChange={(val) =>
                          setEditableConfig((prev) => ({
                            ...prev,
                            navbarConfig: { ...(prev?.navbarConfig || {}), loginButtonText: val },
                          }))
                        }
                        isEditing={isCanvasEditMode}
                      />
                    </span>
                  </Link>

                  {/* Mobile Menu Hamburger Button */}
                  <button
                    onClick={() => setIsMobileMenuOpen((prev) => !prev)}
                    className={`${isCompact ? 'flex' : 'flex lg:hidden'} w-9 h-9 rounded-xl items-center justify-center ${
                      isNavbarDark
                        ? 'bg-white/10 text-white hover:bg-white/20'
                        : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                    } transition-colors`}
                    title="Toggle Navigation Menu"
                  >
                    {isMobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
                  </button>
                </div>

                {/* Section Controls for Navbar in Canvas Edit Mode */}
                {isCanvasEditMode && (
                  <CanvasSectionControls
                    id="navbar"
                    title="Navigation Bar"
                    canMoveUp={false}
                    canMoveDown={false}
                    onStyle={() =>
                      setActiveStyleModal({
                        isOpen: true,
                        sectionId: 'navbar',
                        sectionTitle: 'Navigation Header Bar',
                      })
                    }
                    onToggleHide={() => handleToggleSectionVisibility('navbar')}
                    isHidden={sections.navbar === false}
                  />
                )}
              </div>

              {/* Mobile Navigation Dropdown Menu */}
              {isMobileMenuOpen && (
                <div className={`absolute top-full inset-x-0 border-b shadow-xl py-4 px-6 space-y-3 z-50 ${
                  isNavbarDark ? 'bg-slate-900 border-white/10 text-white' : 'bg-white border-slate-200 text-slate-800'
                } animate-in slide-in-from-top-2 duration-200`}>
                  <div className="flex flex-col space-y-2.5 text-xs font-semibold">
                    {sections.about && (
                      <a href="#about" onClick={() => setIsMobileMenuOpen(false)} className="py-1.5 hover:text-emerald-500 transition-colors">
                        {editableConfig?.navbarConfig?.links?.about || currentConfig?.navbarConfig?.links?.about || 'Overview'}
                      </a>
                    )}
                    {sections.programs && (
                      <a href="#programs" onClick={() => setIsMobileMenuOpen(false)} className="py-1.5 hover:text-emerald-500 transition-colors">
                        {editableConfig?.navbarConfig?.links?.programs || currentConfig?.navbarConfig?.links?.programs || 'Programs & Curricula'}
                      </a>
                    )}
                    {sections.highlights && (
                      <a href="#highlights" onClick={() => setIsMobileMenuOpen(false)} className="py-1.5 hover:text-emerald-500 transition-colors">
                        {editableConfig?.navbarConfig?.links?.highlights || currentConfig?.navbarConfig?.links?.highlights || 'Campus & Research'}
                      </a>
                    )}
                    {sections.events !== false && (
                      <a href="#colloquiums" onClick={() => setIsMobileMenuOpen(false)} className="py-1.5 hover:text-emerald-500 transition-colors">
                        {editableConfig?.navbarConfig?.links?.events || currentConfig?.navbarConfig?.links?.events || 'Colloquiums & News'}
                      </a>
                    )}
                    {sections.admissions && (
                      <a href="#admissions" onClick={() => setIsMobileMenuOpen(false)} className="py-1.5 hover:text-emerald-500 transition-colors">
                        {editableConfig?.navbarConfig?.links?.admissions || currentConfig?.navbarConfig?.links?.admissions || 'Admissions'}
                      </a>
                    )}
                    {sections.contact && (
                      <a href="#contact" onClick={() => setIsMobileMenuOpen(false)} className="py-1.5 hover:text-emerald-500 transition-colors">
                        {editableConfig?.navbarConfig?.links?.contact || currentConfig?.navbarConfig?.links?.contact || 'Campus Directory'}
                      </a>
                    )}
                  </div>
                </div>
              )}
            </header>
          );
        })()}

        {/* 
          ========================================================================
          DYNAMIC NO-CODE CANVAS BUILDER: REORDERABLE SECTION SEQUENCE
          ========================================================================
        */}
        {activeSectionOrder.map((sectionKey, sIdx) => {
          const isHidden = sections[sectionKey] === false;
          if (isHidden && !isCanvasEditMode) return null;

          return (
            <div
              key={sectionKey}
              className={`relative transition-all duration-300 ${isHidden && isCanvasEditMode
                ? 'opacity-40 grayscale-[25%] border-2 border-dashed border-amber-400/80 rounded-3xl my-6'
                : ''
                }`}
            >
              {isHidden && isCanvasEditMode && (
                <div className="absolute top-4 left-6 z-30 bg-amber-500/95 text-amber-950 font-bold text-xs px-3.5 py-1.5 rounded-full shadow-md flex items-center gap-1.5 backdrop-blur-sm pointer-events-none font-mono">
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>Section Hidden from Public View</span>
                </div>
              )}

              {sectionKey === 'hero' && renderHeroSection(sIdx)}
              {sectionKey === 'about' && renderAboutSection(sIdx)}
              {sectionKey === 'programs' && renderProgramsSection(sIdx)}
              {sectionKey === 'highlights' && renderHighlightsSection(sIdx)}
              {sectionKey === 'colloquiums' && renderColloquiumsSection(sIdx)}
              {sectionKey === 'admissions' && renderAdmissionsSection(sIdx)}
              {sectionKey === 'contact' && renderContactSection(sIdx)}
              {sectionKey.startsWith('custom_') && renderCustomSection(sectionKey, sIdx)}

              {isCanvasEditMode && (
                <CanvasInsertionDivider
                  index={sIdx}
                  onAdd={(idx) => {
                    setInsertSectionIndex(idx + 1);
                    setIsBlockTemplateModalOpen(true);
                  }}
                />
              )}
            </div>
          );
        })}

        {(() => {
          const footerBg = getSectionBg('footer');
          return (
            <footer
              className={`relative bg-slate-900 text-slate-400 py-12 px-6 border-t border-slate-800 text-xs transition-all ${
                isCanvasEditMode ? 'hover:ring-2 hover:ring-indigo-500/40' : ''
              }`}
              style={footerBg.style}
            >
              {footerBg.hasImage && (
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    backgroundColor: `rgba(0, 0, 0, ${footerBg.overlayOpacity})`,
                  }}
                />
              )}

              {isCanvasEditMode && (
                <CanvasSectionControls
                  id="footer"
                  title="Portal Footer"
                  canMoveUp={false}
                  canMoveDown={false}
                  onStyle={() =>
                    setActiveStyleModal({
                      isOpen: true,
                      sectionId: 'footer',
                      sectionTitle: 'Portal Footer Atmosphere',
                    })
                  }
                />
              )}

              <div className="max-w-7xl mx-auto space-y-8 relative z-10">
                <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 pb-8 border-b border-slate-800/80">
                  <div className="space-y-1">
                    <div
                      style={{ color: footerBg.textColor || undefined }}
                      className={`flex items-center gap-2 font-extrabold text-base ${!footerBg.textColor ? 'text-white' : ''}`}
                    >
                      <Building2 className="w-5 h-5 text-emerald-400" />
                      <span>{navbarBrandTitle}</span>
                    </div>
                    <p
                      style={{ color: footerBg.textColor || undefined, opacity: footerBg.textColor ? 0.85 : undefined }}
                      className={`text-xs ${!footerBg.textColor ? 'text-slate-400' : ''}`}
                    >
                      <InlineEditText
                        value={
                          editableConfig?.footerAccreditation ??
                          currentConfig?.footerAccreditation ??
                          "UGC Autonomous Institution • Approved by AICTE • Accredited by NAAC with 'A++' Grade"
                        }
                        onChange={(val) => setEditableConfig((prev) => ({ ...prev, footerAccreditation: val }))}
                        isEditing={isCanvasEditMode}
                      />
                    </p>
                  </div>

              <div className="flex flex-wrap items-center gap-5 text-xs font-semibold">
                <Link to={`/login/${portal.subdomain}`} className="text-emerald-400 hover:text-emerald-300">
                  <InlineEditText
                    value={editableConfig?.footerFacultyLinkText ?? currentConfig?.footerFacultyLinkText ?? 'Faculty & Staff Sign In'}
                    onChange={(val) => setEditableConfig((prev) => ({ ...prev, footerFacultyLinkText: val }))}
                    isEditing={isCanvasEditMode}
                  />
                </Link>
                <span className="text-slate-700">•</span>
                <Link to={`/login/${portal.subdomain}`} className="text-slate-300 hover:text-white">
                  <InlineEditText
                    value={editableConfig?.footerStudentLinkText ?? currentConfig?.footerStudentLinkText ?? 'Student ERP Portal'}
                    onChange={(val) => setEditableConfig((prev) => ({ ...prev, footerStudentLinkText: val }))}
                    isEditing={isCanvasEditMode}
                  />
                </Link>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px] text-slate-400">
              <div>
                &copy; {new Date().getFullYear()} {navbarBrandTitle}.{' '}
                <InlineEditText
                  value={editableConfig?.footerRightsText ?? currentConfig?.footerRightsText ?? 'All Statutory Rights Reserved.'}
                  onChange={(val) => setEditableConfig((prev) => ({ ...prev, footerRightsText: val }))}
                  isEditing={isCanvasEditMode}
                />
              </div>
              <div className="flex items-center gap-2">
                <span>
                  <InlineEditText
                    value={editableConfig?.footerPoweredText ?? currentConfig?.footerPoweredText ?? 'Enterprise Multi-Tenant Cloud Architecture powered by'}
                    onChange={(val) => setEditableConfig((prev) => ({ ...prev, footerPoweredText: val }))}
                    isEditing={isCanvasEditMode}
                  />
                </span>
                <span className="font-bold text-slate-300">AttendEase</span>
              </div>
            </div>
          </div>
        </footer>
      );
    })()}
      </div>

      {/* 
        ========================================================================
        ADMIN-ONLY FLOATING LAYOUT & CANVAS BUILDER TRIGGERS
        ========================================================================
      */}
      {isTenantAdmin && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5">
          {/* Main Visual Canvas Builder Trigger */}
          <button
            onClick={() => setIsCanvasEditMode((prev) => !prev)}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-full shadow-2xl border transition-all font-semibold hover:scale-105 active:scale-95 ${isCanvasEditMode
              ? 'bg-slate-900 text-white border-slate-700 ring-2 ring-emerald-500/50'
              : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
              }`}
            title="Toggle Visual No-Code Canvas Builder"
          >
            <div className={`w-5 h-5 rounded-full flex items-center justify-center ${isCanvasEditMode ? 'bg-emerald-500/20 text-emerald-400' : 'bg-emerald-50 text-emerald-600'}`}>
              <Sparkles className="w-3 h-3" />
            </div>
            <span className="text-xs font-bold tracking-wide">
              {isCanvasEditMode ? 'Exit Canvas Mode' : 'Visual Canvas Builder'}
            </span>
            <span className={`w-2 h-2 rounded-full ${isCanvasEditMode ? 'bg-emerald-400 animate-pulse' : 'bg-emerald-500'}`} />
          </button>
        </div>
      )}

      {/* 
        ========================================================================
        INSTITUTION PALETTE AND THEME MODAL (Canvas Builder)
        ========================================================================
      */}
      <Modal
        isOpen={isThemeModalOpen}
        onClose={() => setIsThemeModalOpen(false)}
        title="Institution Theme and Color Palette"
        size="md"
      >
        <div className="space-y-5 p-2">
          <p className="text-xs text-slate-600">
            Customize your institution brand identity, button accents, and hero gradient atmosphere.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5 p-3 rounded-2xl bg-slate-50 border border-slate-200">
              <label className="text-xs font-bold text-slate-800 block">Primary Brand Color</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={activeThemeColors.primary || "#0f766e"}
                  onChange={(e) =>
                    setEditableConfig((prev) => ({
                      ...prev,
                      themeColors: { ...(prev?.themeColors || activeThemeColors), primary: e.target.value },
                    }))
                  }
                  className="w-8 h-8 rounded-lg cursor-pointer border border-slate-300 p-0 bg-transparent"
                />
                <input
                  type="text"
                  value={activeThemeColors.primary || "#0f766e"}
                  onChange={(e) =>
                    setEditableConfig((prev) => ({
                      ...prev,
                      themeColors: { ...(prev?.themeColors || activeThemeColors), primary: e.target.value },
                    }))
                  }
                  className="text-xs px-2.5 py-1.5 border border-slate-300 rounded-lg flex-1 font-mono"
                />
              </div>
            </div>

            <div className="space-y-1.5 p-3 rounded-2xl bg-slate-50 border border-slate-200">
              <label className="text-xs font-bold text-slate-800 block">Secondary Accent Color</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={activeThemeColors.secondary || "#047857"}
                  onChange={(e) =>
                    setEditableConfig((prev) => ({
                      ...prev,
                      themeColors: { ...(prev?.themeColors || activeThemeColors), secondary: e.target.value },
                    }))
                  }
                  className="w-8 h-8 rounded-lg cursor-pointer border border-slate-300 p-0 bg-transparent"
                />
                <input
                  type="text"
                  value={activeThemeColors.secondary || "#047857"}
                  onChange={(e) =>
                    setEditableConfig((prev) => ({
                      ...prev,
                      themeColors: { ...(prev?.themeColors || activeThemeColors), secondary: e.target.value },
                    }))
                  }
                  className="text-xs px-2.5 py-1.5 border border-slate-300 rounded-lg flex-1 font-mono"
                />
              </div>
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-200">
            <label className="text-xs font-bold text-slate-800 block">Default Hero Banner Atmosphere</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {[
                { id: "navy", label: "Classic Navy" },
                { id: "emerald", label: "Emerald Trust" },
                { id: "burgundy", label: "Imperial Maroon" },
                { id: "charcoal", label: "Carbon Minimal" },
                { id: "royal", label: "Royal Sapphire" },
                { id: "slate", label: "Nordic Slate" },
              ].map((theme) => (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() =>
                    setEditableConfig((prev) => ({
                      ...prev,
                      themeColors: { ...(prev?.themeColors || activeThemeColors), heroTheme: theme.id },
                    }))
                  }
                  className={`p-2.5 rounded-xl border text-xs font-semibold text-left transition-all ${
                    activeThemeColors.heroTheme === theme.id
                      ? "border-emerald-600 bg-emerald-50 text-emerald-950 font-bold ring-2 ring-emerald-500/20"
                      : "border-slate-200 hover:border-slate-300 bg-white text-slate-700"
                  }`}
                >
                  {theme.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-end pt-3">
            <Button variant="primary" onClick={() => setIsThemeModalOpen(false)}>
              Done
            </Button>
          </div>
        </div>
      </Modal>

      {/* 
        ========================================================================
        ONLINE ADMISSION APPLICATION MODAL (With Dynamic Custom Fields)
        ========================================================================
      */}
      <Modal
        isOpen={isApplyModalOpen}
        onClose={() => {
          setIsApplyModalOpen(false);
          setApplySuccessData(null);
        }}
        title={`Apply for Admission — ${name}`}
        size="lg"
      >
        {applySuccessData ? (
          <div className="py-6 text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h3 className="text-xl font-bold text-slate-900">Application Submitted Successfully!</h3>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              Thank you for applying. Your application has been logged into the admissions review ledger.
            </p>
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 max-w-sm mx-auto text-left space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-slate-500">Application Number:</span>
                <span className="font-bold text-slate-900">{applySuccessData.applicationNumber}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-500">Applicant:</span>
                <span className="font-bold text-slate-900">{applySuccessData.applicantName}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-500">Calculated Merit Score:</span>
                <span className="font-bold text-emerald-600">{applySuccessData.qualifyingMarks?.compositeMeritScore || applySuccessData.meritScore}%</span>
              </div>
            </div>
            <Button
              onClick={() => {
                setIsApplyModalOpen(false);
                setApplySuccessData(null);
              }}
              className="mt-4"
              style={{ backgroundColor: activeThemeColors.primary }}
            >
              Done
            </Button>
          </div>
        ) : (
          <form onSubmit={handleApplySubmit} className="space-y-4 py-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Full Name *"
                placeholder="e.g. Aarav Patel"
                value={applicantForm.applicantName}
                onChange={(e) => setApplicantForm({ ...applicantForm, applicantName: e.target.value })}
                required
              />
              <Input
                label="Email Address *"
                type="email"
                placeholder="aarav.patel@gmail.com"
                value={applicantForm.email}
                onChange={(e) => setApplicantForm({ ...applicantForm, email: e.target.value })}
                required
              />
              <Input
                label="Phone Number *"
                placeholder="9876543210"
                value={applicantForm.phone}
                onChange={(e) => setApplicantForm({ ...applicantForm, phone: e.target.value })}
                required
              />
              <Input
                label="Date of Birth"
                type="date"
                value={applicantForm.dateOfBirth}
                onChange={(e) => setApplicantForm({ ...applicantForm, dateOfBirth: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Input
                label="Class 10th Score (%) *"
                type="number"
                placeholder="e.g. 88.5"
                step="0.1"
                min="0"
                max="100"
                value={applicantForm.class10Percentage}
                onChange={(e) =>
                  setApplicantForm({ ...applicantForm, class10Percentage: e.target.value })
                }
                required
              />
              <Input
                label="Class 12th Score (%) *"
                type="number"
                placeholder="e.g. 84.0"
                step="0.1"
                min="0"
                max="100"
                value={applicantForm.class12Percentage}
                onChange={(e) =>
                  setApplicantForm({ ...applicantForm, class12Percentage: e.target.value })
                }
                required
              />
              <Input
                label="Entrance Exam Score (%)"
                type="number"
                placeholder="e.g. 91.2"
                step="0.1"
                min="0"
                max="100"
                value={applicantForm.entranceExamScore}
                onChange={(e) =>
                  setApplicantForm({ ...applicantForm, entranceExamScore: e.target.value })
                }
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Preferred Academic Program *
              </label>
              <select
                className="w-full text-sm border border-slate-300 rounded-lg p-2.5 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                value={applicantForm.desiredCourseId}
                onChange={(e) =>
                  setApplicantForm({ ...applicantForm, desiredCourseId: e.target.value })
                }
                required
              >
                <option value="">-- Select a Degree Program --</option>
                {(currentConfig?.programsOffered || []).map((prog, idx) => (
                  <option key={idx} value={prog.title}>
                    {prog.title} ({prog.duration})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Residential Address
              </label>
              <textarea
                className="w-full text-sm border border-slate-300 rounded-lg p-2.5 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                rows="2"
                placeholder="House No, Street, City, State, PIN"
                value={applicantForm.address}
                onChange={(e) => setApplicantForm({ ...applicantForm, address: e.target.value })}
              />
            </div>

            {/* DYNAMIC INSTITUTION-SPECIFIC FIELDS */}
            {(currentConfig?.customFieldsConfig?.length > 0) && (
              <div className="pt-3 border-t border-slate-200 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <Tag className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Institution-Specific Requirements</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {currentConfig.customFieldsConfig.map((field) => {
                    const val = customFieldValues[field.fieldKey] ?? '';

                    if (field.fieldType === 'select') {
                      return (
                        <div key={field.fieldKey}>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            {field.label} {field.required && <span className="text-rose-500">*</span>}
                          </label>
                          <select
                            value={val}
                            onChange={(e) =>
                              setCustomFieldValues({
                                ...customFieldValues,
                                [field.fieldKey]: e.target.value,
                              })
                            }
                            required={field.required}
                            className="w-full text-sm border border-slate-300 rounded-lg p-2 bg-white"
                          >
                            <option value="">-- Select {field.label} --</option>
                            {(field.options || []).map((opt, oIdx) => (
                              <option key={oIdx} value={opt}>{opt}</option>
                            ))}
                          </select>
                          {field.helpText && (
                            <p className="text-[10px] text-slate-400 mt-0.5">{field.helpText}</p>
                          )}
                        </div>
                      );
                    }

                    if (field.fieldType === 'boolean') {
                      return (
                        <div key={field.fieldKey} className="sm:col-span-2">
                          <label className="flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(val)}
                              onChange={(e) =>
                                setCustomFieldValues({
                                  ...customFieldValues,
                                  [field.fieldKey]: e.target.checked,
                                })
                              }
                              required={field.required}
                              className="w-4 h-4 text-emerald-600 rounded"
                            />
                            <div>
                              <span className="text-xs font-semibold text-slate-800">
                                {field.label} {field.required && <span className="text-rose-500">*</span>}
                              </span>
                              {field.helpText && (
                                <p className="text-[10px] text-slate-500">{field.helpText}</p>
                              )}
                            </div>
                          </label>
                        </div>
                      );
                    }

                    if (field.fieldType === 'textarea') {
                      return (
                        <div key={field.fieldKey} className="sm:col-span-2">
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            {field.label} {field.required && <span className="text-rose-500">*</span>}
                          </label>
                          <textarea
                            rows="2"
                            placeholder={field.placeholder || ''}
                            value={val}
                            onChange={(e) =>
                              setCustomFieldValues({
                                ...customFieldValues,
                                [field.fieldKey]: e.target.value,
                              })
                            }
                            required={field.required}
                            className="w-full text-sm border border-slate-300 rounded-lg p-2 bg-white"
                          />
                          {field.helpText && (
                            <p className="text-[10px] text-slate-400 mt-0.5">{field.helpText}</p>
                          )}
                        </div>
                      );
                    }

                    return (
                      <div key={field.fieldKey}>
                        <Input
                          label={`${field.label} ${field.required ? '*' : ''}`}
                          type={field.fieldType === 'number' ? 'number' : field.fieldType === 'date' ? 'date' : 'text'}
                          placeholder={field.placeholder || ''}
                          value={val}
                          onChange={(e) =>
                            setCustomFieldValues({
                              ...customFieldValues,
                              [field.fieldKey]: e.target.value,
                            })
                          }
                          required={field.required}
                        />
                        {field.helpText && (
                          <p className="text-[10px] text-slate-400 mt-0.5">{field.helpText}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="bg-amber-50 p-3 rounded-lg border border-amber-200 text-xs text-amber-800 flex items-start gap-2">
              <Sparkles className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                Your composite merit score will be automatically computed based on Class 10 (20%), Class 12 (40%), and Entrance Exam (40%).
              </span>
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsApplyModalOpen(false)}
                disabled={applySubmitting}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={applySubmitting}
                className="font-bold flex items-center gap-2"
                style={{ backgroundColor: activeThemeColors.primary }}
              >
                {applySubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>Submit Application</span>
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Visual Canvas Builder: Section Atmosphere & Background Styling Modal */}
      <SectionStyleModal
        isOpen={activeStyleModal.isOpen}
        onClose={() => setActiveStyleModal({ isOpen: false, sectionId: '', sectionTitle: '' })}
        sectionId={activeStyleModal.sectionId}
        sectionTitle={activeStyleModal.sectionTitle}
        currentStyles={editableConfig?.sectionStyles?.[activeStyleModal.sectionId] || currentConfig?.sectionStyles?.[activeStyleModal.sectionId] || {}}
        onSaveStyles={(styles) => handleSaveSectionStyles(activeStyleModal.sectionId, styles)}
        tenantId={portal?.subdomain || portal?._id || subdomain || ''}
      />

      {/* Visual Canvas Builder: Block Template Gallery Modal */}
      <BlockTemplateModal
        isOpen={isBlockTemplateModalOpen}
        onClose={() => setIsBlockTemplateModalOpen(false)}
        onSelectTemplate={handleAddCustomSection}
      />
    </div>
  );
}
