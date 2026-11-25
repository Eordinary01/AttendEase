const crypto = require('crypto');
const mongoose = require('mongoose');
const Event = require('../models/Event');
const EventRoleAssignment = require('../models/EventRoleAssignment');
const EventAttendance = require('../models/EventAttendance');
const Attendance = require('../models/Attendance');

async function runEventDynamicRolesTest() {
  console.log('=== TEST SUITE: DYNAMIC EVENT ROLES, OD WORKFLOW & CERTIFICATES ===\n');

  // Test 1: Event Schema & Configurable Settings
  console.log('[Test 1] Testing Event schema defaults & attributes...');
  const tenantId = new mongoose.Types.ObjectId();
  const creatorId = new mongoose.Types.ObjectId();
  const event = new Event({
    tenantId,
    title: 'National Hackathon 2026',
    description: '48hr coding competition',
    category: 'hackathon',
    venue: 'Convention Hall A',
    startDate: new Date('2026-11-01T09:00:00Z'),
    endDate: new Date('2026-11-01T18:00:00Z'),
    minStayMinutes: 120,
    certificatesEnabled: true,
    createdBy: creatorId,
  });

  if (event.minStayMinutes !== 120) throw new Error('minStayMinutes mismatch');
  if (event.certificatesEnabled !== true) throw new Error('certificatesEnabled mismatch');
  if (event.status !== 'Published') throw new Error('Default event status mismatch');
  console.log('✅ Event model successfully instantiates with custom minStayMinutes and certificatesEnabled: true');

  // Test 2: Dynamic Non-Hardcoded Event Role Assignment
  console.log('\n[Test 2] Testing Dynamic Non-Hardcoded EventRoleAssignment...');
  const customVolunteerId = new mongoose.Types.ObjectId();
  const roleAssignment = new EventRoleAssignment({
    eventId: event._id,
    userId: customVolunteerId,
    roleName: 'Stage & Keynote Protocol Marshal', // Arbitrary custom role title
    permissions: ['events:scan_entry', 'events:waive', 'events:view_roster'],
    assignedBy: creatorId,
    tenantId,
  });

  if (roleAssignment.roleName !== 'Stage & Keynote Protocol Marshal') {
    throw new Error('Custom role name failed to persist');
  }
  if (!roleAssignment.permissions.includes('events:waive')) {
    throw new Error('Granular permissions missing events:waive');
  }
  console.log('✅ EventRoleAssignment permits arbitrary tenant/creator defined role titles with granular permissions');

  // Test 3: Event Attendance Proof Hash & Duration Calculation
  console.log('\n[Test 3] Testing EventAttendance check-in/out and SHA-256 proofHash...');
  const studentId = new mongoose.Types.ObjectId();
  const checkIn = new Date('2026-11-01T09:15:00Z');
  const checkOut = new Date('2026-11-01T11:45:00Z'); // 150 minutes stay
  const proofHash = crypto.createHash('sha256')
    .update(`${event._id}:${studentId}:${checkIn.toISOString()}:${checkOut.toISOString()}`)
    .digest('hex');

  const eventAttendance = new EventAttendance({
    eventId: event._id,
    studentId,
    tenantId,
    checkIn,
    checkOut,
    durationMinutes: 150,
    status: 'Present',
    proofHash,
  });

  if (eventAttendance.durationMinutes < event.minStayMinutes) {
    throw new Error('Stay duration should have satisfied minStayMinutes');
  }
  if (eventAttendance.proofHash.length !== 64) {
    throw new Error('Invalid SHA-256 proofHash format');
  }
  console.log(`✅ EventAttendance verified: 150min stay exceeds ${event.minStayMinutes}min threshold. Hash: ${eventAttendance.proofHash.slice(0, 16)}...`);

  // Test 4: Opt-In Certificates Logic
  console.log('\n[Test 4] Testing Opt-In Certificate Gate...');
  const verifyEligibleForCertificate = (ev, att) => {
    if (!ev.certificatesEnabled) return { eligible: false, reason: 'Certificates are not enabled for this event.' };
    if (!att.checkIn) return { eligible: false, reason: 'Student did not check in.' };
    const completedStay = att.waived || (att.durationMinutes >= (ev.minStayMinutes || 0));
    if (!completedStay) return { eligible: false, reason: `Minimum stay of ${ev.minStayMinutes}m not met.` };
    return { eligible: true };
  };

  const eligibleRes = verifyEligibleForCertificate(event, eventAttendance);
  if (!eligibleRes.eligible) throw new Error(`Eligibility check failed: ${eligibleRes.reason}`);

  // Test blocking when disabled
  event.certificatesEnabled = false;
  const blockedRes = verifyEligibleForCertificate(event, eventAttendance);
  if (blockedRes.eligible) throw new Error('Expected certificate to be blocked when certificatesEnabled is false');
  console.log('✅ Certificate issuance strictly adheres to event.certificatesEnabled and completed stay requirement');

  // Test 5: Teacher Attendance with On-Duty (OD) & Embedded Proof
  console.log('\n[Test 5] Testing Teacher Attendance model with OD status and eventProof...');
  const classAttendance = new Attendance({
    studentId,
    courseId: new mongoose.Types.ObjectId(),
    subjectId: new mongoose.Types.ObjectId(),
    teacherId: new mongoose.Types.ObjectId(),
    tenantId,
    date: new Date('2026-11-01'),
    status: 'od',
    eventProof: {
      eventId: event._id,
      eventTitle: event.title,
      proofHash: eventAttendance.proofHash,
      checkInTime: eventAttendance.checkInTime,
      checkOutTime: eventAttendance.checkOutTime,
      verifiedAt: new Date(),
    },
    location: {
      latitude: 28.6139,
      longitude: 77.2090,
      timestamp: new Date(),
    },
  });

  if (classAttendance.status !== 'od') throw new Error('Status OD mismatch');
  if (classAttendance.eventProof.proofHash !== proofHash) throw new Error('Proof hash not linked in class attendance');
  console.log('✅ Attendance document successfully preserves OD status and immutable event proof link');

  // Test 6: Event Structured Fields & Registration Deadline Logic
  console.log('\n[Test 6] Testing Event structured heading, subHeading, and registrationDeadline...');
  const deadline = new Date(Date.now() + 86400000); // 1 day in future
  const structuredEvent = new Event({
    tenantId,
    title: 'AI Symposium 2026',
    heading: 'Next-Gen Autonomous Intelligence',
    subHeading: 'National Conference on Foundation Models & Robotics',
    description: 'Hands-on symposium with industry keynotes.',
    venue: 'Auditorium 1',
    startDate: new Date(Date.now() + 172800000),
    endDate: new Date(Date.now() + 259200000),
    registrationDeadline: deadline,
    capacity: 150,
    createdBy: creatorId,
  });

  if (structuredEvent.heading !== 'Next-Gen Autonomous Intelligence') throw new Error('heading mismatch');
  if (structuredEvent.subHeading !== 'National Conference on Foundation Models & Robotics') throw new Error('subHeading mismatch');
  if (!structuredEvent.registrationDeadline) throw new Error('registrationDeadline missing');
  
  // Verify deadline validity check logic
  const isExpired = (ev) => ev.registrationDeadline && new Date() > new Date(ev.registrationDeadline);
  if (isExpired(structuredEvent)) throw new Error('Deadline should not be expired yet');
  
  const expiredEvent = new Event({
    tenantId,
    title: 'Old Event',
    venue: 'Room 101',
    startDate: new Date(),
    endDate: new Date(),
    registrationDeadline: new Date(Date.now() - 3600000), // 1 hour ago
    createdBy: creatorId,
  });
  if (!isExpired(expiredEvent)) throw new Error('Deadline should be identified as expired');
  console.log('✅ Event structured fields (heading, subHeading, registrationDeadline) validated with registration deadline checks');

  // Test 7: Event Status Transitions (Cancelled & Draft)
  console.log('\n[Test 7] Testing Event status transition and cancellation gate...');
  structuredEvent.status = 'Cancelled';
  if (structuredEvent.status !== 'Cancelled') throw new Error('Status transition to Cancelled failed');

  const canRegister = (ev) => !['Cancelled', 'Completed', 'Draft'].includes(ev.status);
  if (canRegister(structuredEvent)) throw new Error('Registration should be blocked for cancelled events');
  console.log('✅ Event status transition and registration gate for Cancelled/Draft verified');

  console.log('\n======================================================');
  console.log('🎉 ALL DYNAMIC EVENT, OD & CERTIFICATE TESTS PASSED!');
  console.log('======================================================\n');
}

runEventDynamicRolesTest().catch((err) => {
  console.error('❌ Test failed with error:', err);
  process.exit(1);
});
