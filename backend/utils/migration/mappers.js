/**
 * Migration Mappers for AttendEase
 * Standardizes imports from legacy ERP systems:
 * - Fedena
 * - QuickSchool
 * - EduSys
 * - Generic CSV / Excel
 */

const TARGET_FIELDS = [
  { key: 'name', label: 'Student Full Name', required: true, example: 'Aarav Sharma' },
  { key: 'email', label: 'Student Email', required: true, example: 'aarav.sharma@institution.edu' },
  { key: 'rollNo', label: 'Roll Number / Admission No', required: true, example: 'CS-2026-042' },
  { key: 'section', label: 'Section / Cohort', required: true, example: 'A' },
  { key: 'department', label: 'Department / Branch', required: false, example: 'Computer Science' },
  { key: 'year', label: 'Academic Year', required: false, example: '2' },
  { key: 'semester', label: 'Semester', required: false, example: '4' },
  { key: 'phone', label: 'Student Phone', required: false, example: '+91 98765 43210' },
  { key: 'parentName', label: 'Parent / Guardian Name', required: false, example: 'Rajesh Sharma' },
  { key: 'parentPhone', label: 'Parent Phone', required: false, example: '+91 98765 12345' },
  { key: 'parentEmail', label: 'Parent Email', required: false, example: 'rajesh.sharma@example.com' },
  { key: 'gender', label: 'Gender', required: false, example: 'Male' },
];

const PRESETS = {
  fedena: {
    name: 'Fedena ERP',
    idMarkers: ['admission_no', 'first_name', 'batch_name', 'immediate_contact_name', 'student_id'],
    mapping: {
      admission_no: 'rollNo',
      student_id: 'rollNo',
      first_name: 'name',
      full_name: 'name',
      student_name: 'name',
      email: 'email',
      student_email: 'email',
      batch_name: 'section',
      class_name: 'section',
      course_name: 'department',
      department: 'department',
      phone_number: 'phone',
      mobile_phone: 'phone',
      immediate_contact_name: 'parentName',
      guardian_name: 'parentName',
      guardian_phone: 'parentPhone',
      guardian_email: 'parentEmail',
      gender: 'gender',
    },
  },
  quickschool: {
    name: 'QuickSchool (Entab)',
    idMarkers: ['StudentId', 'AdmissionNo', 'StudentName', 'FatherName', 'Class', 'RegNo'],
    mapping: {
      StudentId: 'rollNo',
      AdmissionNo: 'rollNo',
      RegNo: 'rollNo',
      StudentName: 'name',
      Name: 'name',
      FullName: 'name',
      EmailId: 'email',
      StudentEmail: 'email',
      Email: 'email',
      Section: 'section',
      Class: 'section',
      Division: 'section',
      Department: 'department',
      Stream: 'department',
      ContactNo: 'phone',
      MobileNo: 'phone',
      FatherName: 'parentName',
      GuardianName: 'parentName',
      GuardianMobile: 'parentPhone',
      GuardianEmail: 'parentEmail',
      Gender: 'gender',
    },
  },
  edusys: {
    name: 'EduSys ERP',
    idMarkers: ['AdmissionNumber', 'FullName', 'Branch', 'ClassSection', 'EnrollmentId'],
    mapping: {
      AdmissionNumber: 'rollNo',
      EnrollmentId: 'rollNo',
      FullName: 'name',
      Student_Name: 'name',
      EmailAddress: 'email',
      OfficialEmail: 'email',
      ClassSection: 'section',
      Section: 'section',
      Branch: 'department',
      Department: 'department',
      Semester: 'semester',
      Year: 'year',
      MobileNumber: 'phone',
      ParentName: 'parentName',
      ParentContact: 'parentPhone',
      ParentEmail: 'parentEmail',
      Gender: 'gender',
    },
  },
};

/**
 * Clean and normalize a column header string
 */
function cleanHeader(h) {
  return String(h || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '_')
    .replace(/^_+|_+$/g, '');
}

/**
 * Detect ERP source system from column headers
 */
function detectFormat(headers = []) {
  const normalizedHeaders = headers.map(cleanHeader);

  let bestMatch = 'generic';
  let bestScore = 0;

  for (const [key, preset] of Object.entries(PRESETS)) {
    let matchCount = 0;
    for (const marker of preset.idMarkers) {
      const cleanMarker = cleanHeader(marker);
      if (normalizedHeaders.some((h) => h === cleanMarker || h.includes(cleanMarker))) {
        matchCount++;
      }
    }
    const score = matchCount / preset.idMarkers.length;
    if (score > 0.3 && score > bestScore) {
      bestScore = score;
      bestMatch = key;
    }
  }

  return {
    source: bestMatch,
    confidence: Math.round(bestScore * 100),
    displayName: PRESETS[bestMatch]?.name || 'Generic CSV/Excel',
  };
}

/**
 * Auto-suggest mappings for headers based on detected source or fuzzy heuristics
 */
function autoMapHeaders(headers = [], detectedSource = 'generic') {
  const mapping = {};
  const presetMapping = PRESETS[detectedSource]?.mapping || {};

  const targetAssigned = new Set();

  headers.forEach((header) => {
    const raw = String(header || '').trim();
    const clean = cleanHeader(raw);

    // 1. Direct preset lookup
    if (presetMapping[raw]) {
      const target = presetMapping[raw];
      if (!targetAssigned.has(target)) {
        mapping[raw] = target;
        targetAssigned.add(target);
        return;
      }
    }

    // 2. Fallback fuzzy heuristics
    for (const target of TARGET_FIELDS) {
      if (targetAssigned.has(target.key)) continue;

      const tKey = target.key.toLowerCase();
      if (
        clean === tKey ||
        clean.includes(tKey) ||
        (tKey === 'rollno' && (clean.includes('roll') || clean.includes('admission') || clean.includes('enroll') || clean.includes('reg_no'))) ||
        (tKey === 'name' && (clean.includes('name') && !clean.includes('parent') && !clean.includes('guardian') && !clean.includes('father'))) ||
        (tKey === 'email' && (clean.includes('email') || clean.includes('mail')) && !clean.includes('parent') && !clean.includes('guardian')) ||
        (tKey === 'section' && (clean.includes('section') || clean.includes('class') || clean.includes('cohort') || clean.includes('batch'))) ||
        (tKey === 'department' && (clean.includes('dept') || clean.includes('branch') || clean.includes('stream') || clean.includes('course'))) ||
        (tKey === 'phone' && (clean.includes('phone') || clean.includes('mobile') || clean.includes('contact')) && !clean.includes('parent') && !clean.includes('guardian'))
      ) {
        mapping[raw] = target.key;
        targetAssigned.add(target.key);
        break;
      }
    }
  });

  return mapping;
}

/**
 * Normalize raw input row using user field mapping
 */
function normalizeRow(rawRow, mapping, options = {}) {
  const normalized = {
    name: '',
    email: '',
    rollNo: '',
    section: 'A',
    department: '',
    year: 1,
    semester: 1,
    phone: '',
    parentName: '',
    parentPhone: '',
    parentEmail: '',
    gender: '',
  };

  for (const [sourceHeader, targetField] of Object.entries(mapping)) {
    if (!targetField || targetField === 'skip') continue;
    const value = rawRow[sourceHeader];
    if (value !== undefined && value !== null) {
      normalized[targetField] = String(value).trim();
    }
  }

  // Formatting cleanup
  normalized.name = normalized.name.replace(/\s+/g, ' ');
  normalized.rollNo = normalized.rollNo.toUpperCase().replace(/\s+/g, '');
  normalized.section = (normalized.section || 'A').toUpperCase().replace(/\s+/g, '');
  normalized.email = normalized.email.toLowerCase().replace(/\s+/g, '');

  // Year & semester parsing
  if (normalized.year) {
    const yr = parseInt(normalized.year, 10);
    normalized.year = !isNaN(yr) && yr > 0 && yr <= 5 ? yr : 1;
  }
  if (normalized.semester) {
    const sem = parseInt(normalized.semester, 10);
    normalized.semester = !isNaN(sem) && sem > 0 && sem <= 10 ? sem : 1;
  }

  // Fallback email generation if empty and tenantDomain provided
  if (!normalized.email && normalized.rollNo && options.tenantDomain) {
    const safeRoll = normalized.rollNo.toLowerCase().replace(/[^a-z0-9]/g, '');
    normalized.email = `student.${safeRoll}@${options.tenantDomain}`;
    normalized._generatedEmail = true;
  }

  return normalized;
}

module.exports = {
  TARGET_FIELDS,
  PRESETS,
  cleanHeader,
  detectFormat,
  autoMapHeaders,
  normalizeRow,
};
