/**
 * AttendEase Institutional Identity - Configurable Email Username Generator
 *
 * Supports patterns:
 * - {firstName}.{lastName}
 * - {firstName}{lastName}
 * - {firstInitial}{lastName}
 * - {firstName}.{lastInitial}
 * - {admissionNumber}
 * - {rollNo}
 * - {firstName}.{department}
 */

const RESERVED_USERNAMES = new Set([
  'admin', 'administrator', 'root', 'support', 'info', 'help', 'registrar',
  'dean', 'principal', 'security', 'contact', 'postmaster', 'mailer-daemon',
  'webmaster', 'it', 'admissions', 'academics', 'finance', 'billing', 'library',
  'events', 'attendance', 'system', 'null', 'undefined'
]);

/**
 * Normalizes an individual name token:
 * - Strips accents and diacritics (e.g., "José" -> "Jose")
 * - Removes non-alphanumeric characters
 * - Converts to lowercase
 */
function normalizeToken(token) {
  if (!token || typeof token !== 'string') return '';
  return token
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // remove accent marks
    .replace(/[^a-zA-Z0-9]/g, '')     // keep alphanumeric only
    .toLowerCase()
    .trim();
}

/**
 * Normalizes full email address domain
 */
function normalizeDomain(domain) {
  if (!domain || typeof domain !== 'string') return 'institution.edu';
  return domain.toLowerCase().trim().replace(/^@+/, '');
}

/**
 * Compiles a username template string from user context
 */
function compilePattern(pattern, context) {
  const {
    firstName = '',
    lastName = '',
    rollNo = '',
    admissionNumber = '',
    department = '',
    year = new Date().getFullYear().toString().slice(-2),
  } = context;

  const fName = normalizeToken(firstName);
  const lName = normalizeToken(lastName);
  const fInit = fName.slice(0, 1) || 's';
  const lInit = lName.slice(0, 1) || '';
  const roll = normalizeToken(rollNo || admissionNumber);
  const dept = normalizeToken(department);

  const effectivePattern = pattern && pattern.trim() ? pattern.trim() : '{firstName}.{lastName}';

  let username = effectivePattern
    .replace(/\{firstName\}/gi, fName)
    .replace(/\{lastName\}/gi, lName)
    .replace(/\{firstInitial\}/gi, fInit)
    .replace(/\{lastInitial\}/gi, lInit)
    .replace(/\{rollNo\}/gi, roll)
    .replace(/\{admissionNumber\}/gi, roll)
    .replace(/\{department\}/gi, dept)
    .replace(/\{year\}/gi, year);

  // Clean double dots, trailing dots, or leading dots if lastName is empty
  username = username
    .replace(/\.+/g, '.')
    .replace(/^\.+|\.+$/g, '')
    .toLowerCase();

  // If after compilation username is empty (e.g. no name tokens), fallback to roll or generic
  if (!username) {
    username = roll ? `user.${roll}` : `user.${Date.now().toString(36)}`;
  }

  return username;
}

/**
 * Applies a collision resolution strategy to generate an alternate username
 */
function applyCollisionStrategy(baseUsername, strategy, attemptIndex, context) {
  const roll = normalizeToken(context.rollNo || context.admissionNumber);
  const dept = normalizeToken(context.department);

  switch (strategy) {
    case 'append_admission_number':
      if (roll) {
        return `${baseUsername}.${roll}`;
      }
      return `${baseUsername}${attemptIndex + 1}`;

    case 'append_department':
      if (dept) {
        return `${baseUsername}.${dept}${attemptIndex > 0 ? attemptIndex + 1 : ''}`;
      }
      return `${baseUsername}${attemptIndex + 1}`;

    case 'append_numeric_suffix':
    default:
      return `${baseUsername}${attemptIndex + 1}`;
  }
}

/**
 * Generates an institutional email address, checking availability and resolving collisions.
 *
 * @param {object} params
 * @param {string} params.firstName
 * @param {string} params.lastName
 * @param {string} [params.rollNo]
 * @param {string} [params.admissionNumber]
 * @param {string} [params.department]
 * @param {string} [params.pattern] - Template string e.g. "{firstName}.{lastName}"
 * @param {string} params.domain - Institutional domain e.g. "jecrcu.edu.in"
 * @param {string} [params.collisionStrategy] - 'append_admission_number' | 'append_numeric_suffix' | 'append_department' | 'fail_and_alert'
 * @param {Function} [params.checkAvailabilityFn] - async (email) => boolean (true if available, false if taken)
 * @returns {Promise<{ email: string, username: string, domain: string, attempts: number, collided: boolean }>}
 */
async function generateInstitutionalEmail(params) {
  const {
    firstName = '',
    lastName = '',
    rollNo = '',
    admissionNumber = '',
    department = '',
    pattern = '{firstName}.{lastName}',
    domain = 'institution.edu',
    collisionStrategy = 'append_admission_number',
    checkAvailabilityFn = null,
  } = params;

  const targetDomain = normalizeDomain(domain);
  const context = { firstName, lastName, rollNo, admissionNumber, department };

  const baseUsername = compilePattern(pattern, context);
  let currentUsername = baseUsername;
  let attempts = 0;
  let collided = false;
  const maxAttempts = 25;

  while (attempts < maxAttempts) {
    // 1. Check reserved usernames
    const isReserved = RESERVED_USERNAMES.has(currentUsername);

    // 2. Check availability via provider callback if provided
    let isAvailable = !isReserved;
    if (isAvailable && typeof checkAvailabilityFn === 'function') {
      const candidateEmail = `${currentUsername}@${targetDomain}`;
      isAvailable = await checkAvailabilityFn(candidateEmail);
    }

    if (isAvailable) {
      return {
        email: `${currentUsername}@${targetDomain}`,
        username: currentUsername,
        domain: targetDomain,
        attempts: attempts + 1,
        collided,
      };
    }

    // Collision detected
    collided = true;
    attempts += 1;

    if (collisionStrategy === 'fail_and_alert') {
      const error = new Error(`Username collision detected for "${currentUsername}@${targetDomain}" and collisionStrategy is set to fail_and_alert`);
      error.code = 'COLLISION_FAIL_AND_ALERT';
      throw error;
    }

    currentUsername = applyCollisionStrategy(baseUsername, collisionStrategy, attempts, context);
  }

  // Fallback if all attempts exhausted
  const uniqueFallback = `${baseUsername}.${Date.now().toString(36).slice(-4)}`;
  return {
    email: `${uniqueFallback}@${targetDomain}`,
    username: uniqueFallback,
    domain: targetDomain,
    attempts: attempts + 1,
    collided: true,
  };
}

module.exports = {
  normalizeToken,
  normalizeDomain,
  compilePattern,
  generateInstitutionalEmail,
  RESERVED_USERNAMES,
};

