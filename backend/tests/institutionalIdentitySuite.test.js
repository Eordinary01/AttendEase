const mongoose = require('mongoose');
const {
  normalizeToken,
  normalizeDomain,
  compilePattern,
  generateInstitutionalEmail,
  RESERVED_USERNAMES,
} = require('../services/identity/emailUsernameGenerator');
const { encryptCredentials, decryptCredentials } = require('../utils/cryptoVault');
const SimulatedIdentityProvider = require('../services/identity/providers/simulatedProvider');
const IdentityProvisioningService = require('../services/identity/identityProvisioningService');
const InstitutionalIdentity = require('../models/InstitutionalIdentity');
const User = require('../models/User');
const Tenant = require('../models/Tenant');

describe('Institutional Identity & Email Provisioning Suite', () => {
  beforeEach(() => {
    SimulatedIdentityProvider.resetStore();
  });

  describe('1. Email Username Generator & Normalization', () => {
    test('normalizes tokens removing accents, spaces and special characters', () => {
      expect(normalizeToken('José-Luis')).toBe('joseluis');
      expect(normalizeToken('Müller')).toBe('muller');
      expect(normalizeToken('  O\'Connor  ')).toBe('oconnor');
      expect(normalizeToken('Dr. Rajesh Kumar')).toBe('drrajeshkumar');
    });

    test('compiles pattern {firstName}.{lastName} correctly', () => {
      const username = compilePattern('{firstName}.{lastName}', {
        firstName: 'Rahul',
        lastName: 'Sharma',
      });
      expect(username).toBe('rahul.sharma');
    });

    test('compiles pattern {firstInitial}{lastName} and single-name applicants', () => {
      const user1 = compilePattern('{firstInitial}{lastName}', {
        firstName: 'Ananya',
        lastName: 'Pandey',
      });
      expect(user1).toBe('apandey');

      // Single name applicant
      const user2 = compilePattern('{firstName}.{lastName}', {
        firstName: 'Kabir',
        lastName: '',
      });
      expect(user2).toBe('kabir');
    });

    test('resolves collisions deterministically with collisionStrategy append_admission_number', async () => {
      const takenEmails = new Set(['rahul.sharma@jecrcu.edu.in']);

      const checkAvailability = async (email) => !takenEmails.has(email);

      const result = await generateInstitutionalEmail({
        firstName: 'Rahul',
        lastName: 'Sharma',
        rollNo: '2401',
        pattern: '{firstName}.{lastName}',
        domain: 'jecrcu.edu.in',
        collisionStrategy: 'append_admission_number',
        checkAvailabilityFn: checkAvailability,
      });

      expect(result.collided).toBe(true);
      expect(result.email).toBe('rahul.sharma.2401@jecrcu.edu.in');
    });

    test('avoids reserved usernames automatically', async () => {
      const result = await generateInstitutionalEmail({
        firstName: 'Admin',
        lastName: '',
        rollNo: 'ADM01',
        pattern: '{firstName}',
        domain: 'apex.edu.in',
        collisionStrategy: 'append_admission_number',
        checkAvailabilityFn: async () => true,
      });

      expect(result.collided).toBe(true);
      expect(result.email).toBe('admin.adm01@apex.edu.in');
    });
  });

  describe('2. Credential Encryption Vault (AES-256-GCM)', () => {
    test('encrypts and decrypts provider credentials payload accurately', () => {
      const secretPayload = {
        client_email: 'service-account@apex-university.iam.gserviceaccount.com',
        private_key: '-----BEGIN PRIVATE KEY-----\nMIIEvgIBADANBgk...\n-----END PRIVATE KEY-----',
        tenantDirectoryId: '01234567-89ab-cdef-0123-456789abcdef',
      };

      const ciphertext = encryptCredentials(secretPayload, 'test_master_key_123');
      expect(typeof ciphertext).toBe('string');
      expect(ciphertext.split(':').length).toBe(3); // iv:tag:encrypted

      const decrypted = decryptCredentials(ciphertext, 'test_master_key_123');
      expect(decrypted).toEqual(secretPayload);
    });
  });

  describe('3. Simulated Identity Provider (Development Mode)', () => {
    test('creates and retrieves simulated accounts with isSimulated: true', async () => {
      const provider = new SimulatedIdentityProvider({
        tenantId: 'tenant_test_1',
        domain: 'apex.edu.in',
      });

      const res = await provider.createUser({
        firstName: 'Deepak',
        lastName: 'Verma',
        email: 'deepak.verma@apex.edu.in',
        personalEmail: 'deepak.personal@gmail.com',
        role: 'student',
      });

      expect(res.isSimulated).toBe(true);
      expect(res.email).toBe('deepak.verma@apex.edu.in');
      expect(res.externalId).toMatch(/^sim_usr_/);

      const user = await provider.getUser(res.externalId);
      expect(user).toBeTruthy();
      expect(user.displayName).toBe('Deepak Verma');
    });

    test('rejects duplicate emails in simulated directory', async () => {
      const provider = new SimulatedIdentityProvider({
        tenantId: 'tenant_test_1',
        domain: 'apex.edu.in',
      });

      await provider.createUser({
        firstName: 'Pooja',
        lastName: 'Hegde',
        email: 'pooja.hegde@apex.edu.in',
      });

      await expect(
        provider.createUser({
          firstName: 'Pooja',
          lastName: 'Hegde',
          email: 'pooja.hegde@apex.edu.in',
        })
      ).rejects.toThrow('already exists in directory');
    });

    test('suspends and reactivates accounts cleanly', async () => {
      const provider = new SimulatedIdentityProvider({
        tenantId: 'tenant_test_1',
        domain: 'apex.edu.in',
      });

      const user = await provider.createUser({
        firstName: 'Amit',
        lastName: 'Shah',
        email: 'amit.shah@apex.edu.in',
      });

      const suspendRes = await provider.suspendUser(user.externalId);
      expect(suspendRes.status).toBe('suspended');

      const fetched = await provider.getUser(user.externalId);
      expect(fetched.status).toBe('suspended');

      const reactivateRes = await provider.reactivateUser(user.externalId);
      expect(reactivateRes.status).toBe('active');
    });
  });

  describe('4. Schema & Data Model Validation', () => {
    test('InstitutionalIdentity validates required fields and dual emails', () => {
      const identity = new InstitutionalIdentity({
        tenantId: new mongoose.Types.ObjectId(),
        userId: new mongoose.Types.ObjectId(),
        entityType: 'student',
        collegeEmail: 'rahul.sharma@jecrcu.edu.in',
        personalEmail: 'rahul.personal@gmail.com',
        provider: 'simulated',
        isSimulated: true,
      });

      const err = identity.validateSync();
      expect(err).toBeUndefined();
      expect(identity.provisioningStatus).toBe('pending');
      expect(identity.provisioningStep).toBe('generated');
    });

    test('User schema supports dual email fields personalEmail and collegeEmail', () => {
      const user = new User({
        tenantId: new mongoose.Types.ObjectId(),
        name: 'Suresh Raina',
        email: 'suresh.personal@gmail.com',
        personalEmail: 'suresh.personal@gmail.com',
        collegeEmail: 'suresh.raina@apex.edu.in',
        password: 'HashedPassword123',
        role: 'student',
        section: 'A',
        rollNo: 'ROLL24099',
      });

      const err = user.validateSync();
      expect(err).toBeUndefined();
      expect(user.collegeEmail).toBe('suresh.raina@apex.edu.in');
      expect(user.personalEmail).toBe('suresh.personal@gmail.com');
    });
  });
});

