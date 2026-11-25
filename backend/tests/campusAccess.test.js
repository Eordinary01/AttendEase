/**
 * CAMPUS ACCESS & TURNSTILE PASS TEST SUITE
 * Tests dynamic rolling HMAC tokens, anti-spoofing, anti-passback,
 * role permissions ('campus_access:scan'), and tenant isolation.
 */
const request = require("supertest");
const crypto = require("crypto");
const mongoose = require("mongoose");
const app = require("../index");
const Tenant = require("../models/Tenant");
const User = require("../models/User");
const CustomRole = require("../models/CustomRole");
const CampusAccessLog = require("../models/CampusAccessLog");
const { startHarness, stopHarness, cleanCollections, generateToken } = require("./helpers/testHarness");

let h;
let guardRole, guardUser, guardToken;

beforeAll(async () => {
  h = await startHarness();

  const tenantEnt = h.tenants.enterprise;

  // Ensure campus access settings are configured on Enterprise tenant
  tenantEnt.settings = tenantEnt.settings || {};
  tenantEnt.settings.campusAccess = {
    enabled: true,
    antiPassback: true,
    passValiditySeconds: 30,
    cooldownMinutes: 2,
    allowedGates: ["Central Turnstile 1", "Main Campus Ingress Gate"],
  };
  await tenantEnt.save();

  // Ensure Free tenant has campus access disabled to test kill-switch
  const tenantFree = h.tenants.free;
  tenantFree.settings = tenantFree.settings || {};
  tenantFree.settings.campusAccess = {
    enabled: false,
  };
  await tenantFree.save();

  // Create Custom Role with 'campus_access:scan' permission for Enterprise tenant
  guardRole = await CustomRole.create({
    tenantId: tenantEnt._id,
    name: "Gate Marshal",
    permissions: ["campus_access:scan"],
    isActive: true,
  });

  // Create Guard User with custom role
  guardUser = await User.create({
    tenantId: tenantEnt._id,
    name: "Security Guard Ram",
    email: `guard-${Date.now()}@apex.edu`,
    role: "teacher",
    rollNo: "GUARD-001",
    password: "Password123!",
    customRoles: [{ roleId: guardRole._id }],
  });
  guardToken = generateToken(guardUser, tenantEnt);
});

afterAll(async () => {
  if (guardRole) await CustomRole.deleteMany({ _id: guardRole._id });
  if (guardUser) await User.deleteMany({ _id: guardUser._id });
  await stopHarness();
});

beforeEach(async () => {
  await cleanCollections(["Tenant", "User", "Course", "Subject", "Timetable", "Plan", "CustomRole"]);
});

describe("Campus Access & Turnstile Pass Engine", () => {
  test("1. Student generates dynamic rolling pass token with HMAC signature", async () => {
    const res = await request(app)
      .get("/api/campus-access/my-pass")
      .set("Authorization", `Bearer ${h.tokens.studentEnterprise}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.enabled).toBe(true);
    expect(typeof res.body.data.token).toBe("string");
    expect(res.body.data.token.split(".").length).toBe(2);
    expect(res.body.data.expiresIn).toBe(30);
    expect(res.body.data.todayStatus.isOnCampus).toBe(false);
  });

  test("2. Terminal scans valid pass: Grants entry, returns student avatar & details", async () => {
    const student = h.users.enterprise.student;
    const tenantId = h.tenants.enterprise._id;

    // Generate valid rolling token
    const payload = {
      sid: student._id.toString(),
      tid: tenantId.toString(),
      ts: Date.now(),
      nonce: "pass_001",
    };
    const payloadStr = Buffer.from(JSON.stringify(payload)).toString("base64url");
    const secret = process.env.JWT_SECRET || "attendease-campus-pass-hmac-secret";
    const hmac = crypto.createHmac("sha256", secret).update(`${payloadStr}.${tenantId}`).digest("base64url");
    const validToken = `${payloadStr}.${hmac}`;

    const res = await request(app)
      .post("/api/campus-access/scan")
      .set("Authorization", `Bearer ${guardToken}`)
      .send({
        token: validToken,
        gateId: "Central Turnstile 1",
        direction: "IN",
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.access).toBe("GRANTED");
    expect(res.body.direction).toBe("IN");
    expect(res.body.student.name).toBe(student.name);

    // Verify DB log created
    const log = await CampusAccessLog.findOne({ tenantId, studentId: student._id });
    expect(log).not.toBeNull();
    expect(log.status).toBe("granted");
    expect(log.direction).toBe("IN");
  });

  test("3. Anti-Spoofing: Tampered token signature is immediately rejected with 400", async () => {
    const student = h.users.enterprise.student;
    const tenantId = h.tenants.enterprise._id;

    const payload = {
      sid: student._id.toString(),
      tid: tenantId.toString(),
      ts: Date.now(),
      nonce: "fake_hack",
    };
    const payloadStr = Buffer.from(JSON.stringify(payload)).toString("base64url");
    const fakeToken = `${payloadStr}.forged_signature_xyz`;

    const res = await request(app)
      .post("/api/campus-access/scan")
      .set("Authorization", `Bearer ${guardToken}`)
      .send({
        token: fakeToken,
        direction: "IN",
      });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toContain("Cryptographic signature mismatch");
  });

  test("4. Anti-Spoofing: Expired rolling token (> 45s) is rejected with 400", async () => {
    const student = h.users.enterprise.student;
    const tenantId = h.tenants.enterprise._id;

    // 60-second-old token
    const oldTs = Date.now() - 60 * 1000;
    const payload = {
      sid: student._id.toString(),
      tid: tenantId.toString(),
      ts: oldTs,
      nonce: "expired01",
    };
    const payloadStr = Buffer.from(JSON.stringify(payload)).toString("base64url");
    const secret = process.env.JWT_SECRET || "attendease-campus-pass-hmac-secret";
    const hmac = crypto.createHmac("sha256", secret).update(`${payloadStr}.${tenantId}`).digest("base64url");
    const expiredToken = `${payloadStr}.${hmac}`;

    const res = await request(app)
      .post("/api/campus-access/scan")
      .set("Authorization", `Bearer ${guardToken}`)
      .send({
        token: expiredToken,
        direction: "IN",
      });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.expired).toBe(true);
    expect(res.body.message).toContain("expired");
  });

  test("5. Multi-Tenant Isolation: Tenant Free pass token cannot be scanned at Enterprise gate", async () => {
    const studentFree = h.users.free.student;
    const tenantFreeId = h.tenants.free._id;

    // Generate valid token for Free tenant student
    const payload = {
      sid: studentFree._id.toString(),
      tid: tenantFreeId.toString(),
      ts: Date.now(),
      nonce: "free_student",
    };
    const payloadStr = Buffer.from(JSON.stringify(payload)).toString("base64url");
    const secret = process.env.JWT_SECRET || "attendease-campus-pass-hmac-secret";
    const hmac = crypto.createHmac("sha256", secret).update(`${payloadStr}.${tenantFreeId}`).digest("base64url");
    const freeToken = `${payloadStr}.${hmac}`;

    // Scanned at Enterprise gate terminal
    const res = await request(app)
      .post("/api/campus-access/scan")
      .set("Authorization", `Bearer ${guardToken}`)
      .send({
        token: freeToken,
        direction: "IN",
      });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toContain("Token does not belong to this institution");
  });

  test("6. Rapid Double-Tap Cooldown & Anti-Passback Violation", async () => {
    const student = h.users.enterprise.student;
    const tenantId = h.tenants.enterprise._id;

    // Create a recent IN log
    await CampusAccessLog.create({
      tenantId,
      studentId: student._id,
      direction: "IN",
      gateId: "Main Campus Ingress Gate",
      timestamp: new Date(),
      verifiedBy: guardUser._id,
      status: "granted",
    });

    // Try scanning IN again immediately with a fresh token
    const payload = {
      sid: student._id.toString(),
      tid: tenantId.toString(),
      ts: Date.now(),
      nonce: "new_nonce",
    };
    const payloadStr = Buffer.from(JSON.stringify(payload)).toString("base64url");
    const secret = process.env.JWT_SECRET || "attendease-campus-pass-hmac-secret";
    const hmac = crypto.createHmac("sha256", secret).update(`${payloadStr}.${tenantId}`).digest("base64url");
    const freshToken = `${payloadStr}.${hmac}`;

    const res = await request(app)
      .post("/api/campus-access/scan")
      .set("Authorization", `Bearer ${guardToken}`)
      .send({
        token: freshToken,
        direction: "IN",
        overridePassback: false,
      });

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
    expect(res.body.code).toMatch(/COOLDOWN_ACTIVE|ANTI_PASSBACK_VIOLATION/);
  });

  test("7. Teacher Ingress Status Map: Returns accurate live status for attendance sheet", async () => {
    const student = h.users.enterprise.student;
    const tenantId = h.tenants.enterprise._id;

    // Seed IN log
    await CampusAccessLog.create({
      tenantId,
      studentId: student._id,
      direction: "IN",
      gateId: "Central Turnstile Gate 1",
      timestamp: new Date(),
      verifiedBy: guardUser._id,
      status: "granted",
    });

    const res = await request(app)
      .get(`/api/campus-access/today-status?studentIds=${student._id}`)
      .set("Authorization", `Bearer ${h.tokens.teacherEnterprise}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.enabled).toBe(true);

    const studentStatus = res.body.statusMap[student._id.toString()];
    expect(studentStatus).toBeDefined();
    expect(studentStatus.isOnCampus).toBe(true);
    expect(studentStatus.gateId).toBe("Central Turnstile Gate 1");
  });

  test("8. Tenant Admin Kill-switch: Disabled turnstile pass blocks scans and pass issuance", async () => {
    // Free tenant has campusAccess.enabled = false
    const res = await request(app)
      .get("/api/campus-access/my-pass")
      .set("Authorization", `Bearer ${h.tokens.studentFree}`);

    expect(res.status).toBe(200);
    expect(res.body.enabled).toBe(false);
    expect(res.body.message).toContain("disabled");
  });

  test("9. Security: Unauthorized user without 'campus_access:scan' permission is rejected with 403", async () => {
    const student = h.users.enterprise.student;
    const tenantId = h.tenants.enterprise._id;

    const payload = {
      sid: student._id.toString(),
      tid: tenantId.toString(),
      ts: Date.now(),
      nonce: "test_009",
    };
    const payloadStr = Buffer.from(JSON.stringify(payload)).toString("base64url");
    const secret = process.env.JWT_SECRET || "attendease-campus-pass-hmac-secret";
    const hmac = crypto.createHmac("sha256", secret).update(`${payloadStr}.${tenantId}`).digest("base64url");
    const token = `${payloadStr}.${hmac}`;

    // Regular teacher without 'campus_access:scan'
    const res = await request(app)
      .post("/api/campus-access/scan")
      .set("Authorization", `Bearer ${h.tokens.teacherEnterprise}`)
      .send({
        token,
        direction: "IN",
      });

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });
});
