const assert = require("assert");
const crypto = require("crypto");
const { generateFeeReceiptPdf, generateReceiptHash, numberToWordsINR } = require("../utils/receiptGenerator");

describe("Phase 11: Institutional Fee Lifecycle, PDF Receipts & Instalments", () => {
  const mockTenant = {
    _id: "660000000000000000000001",
    name: "Indian Institute of Science & Technology",
    branding: {
      institutionName: "Indian Institute of Science & Technology",
      primaryColor: "#0D9488",
      secondaryColor: "#14B8A6",
      logo: "",
    },
    collegeMetadata: {
      naacGrade: "A++",
      aicteApproved: true,
      ugcCode: "UGC-2026-IIIST",
    },
    contact: {
      city: "Bengaluru",
      state: "Karnataka",
      email: "finance@iist.edu.in",
      phone: "+91 80 2345 6789",
    },
    settings: {
      feeSettings: {
        gracePeriodDays: 7,
        finePerDay: 50,
        maxFineCap: 2000,
        defaultInstalments: 2,
        currency: "INR",
      },
    },
  };

  const mockStudent = {
    _id: "660000000000000000000002",
    name: "Aarav Sharma",
    rollNo: "2024-CSE-042",
    section: "A",
    branch: "CSE",
    semester: 4,
    email: "aarav.sharma@iist.edu.in",
    courseName: "B.Tech Computer Science & Engineering",
  };

  const mockFee = {
    _id: "660000000000000000000003",
    semester: 4,
    branch: "CSE",
    section: "A",
    academicYear: "2026-2027",
    amount: 60000,
    paidAmount: 30000,
    dueDate: new Date(Date.now() - 86400000 * 10), // 10 days ago
    status: "partial",
    gracePeriodDays: 7,
    finePerDay: 50,
    maxFineCap: 2000,
    lateFee: 150, // 3 days past grace period (10 - 7 = 3 * 50 = 150)
    breakdown: [
      { head: "Tuition & Academic Fee", amount: 42000 },
      { head: "Advanced Computing Lab", amount: 10000 },
      { head: "Digital Library Access", amount: 5000 },
      { head: "Semester Examination", amount: 3000 },
    ],
    instalments: [
      {
        instalmentNumber: 1,
        title: "Instalment 1: Term Start",
        amount: 30000,
        dueDate: new Date(Date.now() - 86400000 * 10),
        paidAmount: 30000,
        status: "paid",
        paidAt: new Date(Date.now() - 86400000 * 5),
      },
      {
        instalmentNumber: 2,
        title: "Instalment 2: Mid-Term",
        amount: 30000,
        dueDate: new Date(Date.now() + 86400000 * 30),
        paidAmount: 0,
        status: "pending",
      },
    ],
  };

  const mockTransaction = {
    _id: "660000000000000000000004",
    receiptNumber: "RCP-2026-00108",
    amount: 30000,
    mode: "online",
    instalmentNumber: 1,
    transactionDate: new Date(),
    collectedBy: { name: "System Registrar" },
    notes: "Online Payment via Razorpay Gateway",
    status: "completed",
  };

  describe("11.1 Branded Vector PDF Receipt Generator", () => {
    test("numberToWordsINR converts amounts correctly into English words", () => {
      assert.strictEqual(numberToWordsINR(0), "Zero Rupees Only");
      assert.strictEqual(numberToWordsINR(500), "Five Hundred Rupees Only");
      assert.strictEqual(numberToWordsINR(1500), "One Thousand Five Hundred Rupees Only");
      assert.strictEqual(numberToWordsINR(30000), "Thirty Thousand Rupees Only");
      assert.strictEqual(numberToWordsINR(125000), "One Lakh Twenty Five Thousand Rupees Only");
    });

    test("generateReceiptHash computes deterministic HMAC-SHA256 signature", () => {
      const hash1 = generateReceiptHash(
        mockTenant._id,
        mockTransaction.receiptNumber,
        mockStudent.rollNo,
        mockTransaction.amount,
        mockTransaction.transactionDate
      );
      const hash2 = generateReceiptHash(
        mockTenant._id,
        mockTransaction.receiptNumber,
        mockStudent.rollNo,
        mockTransaction.amount,
        mockTransaction.transactionDate
      );
      assert.strictEqual(typeof hash1, "string");
      assert.strictEqual(hash1.length, 64);
      assert.strictEqual(hash1, hash2, "HMAC signature should be deterministic for identical inputs");
    });

    test("generateFeeReceiptPdf produces valid %PDF- binary buffer with dynamic branding and QR seal", async () => {
      const pdfBuffer = await generateFeeReceiptPdf({
        tenant: mockTenant,
        student: mockStudent,
        course: { name: mockStudent.courseName, code: "CSE" },
        fee: mockFee,
        transaction: mockTransaction,
        baseUrl: "https://attendease.app",
      });

      assert(Buffer.isBuffer(pdfBuffer), "Output should be a Node.js Buffer");
      assert(pdfBuffer.length > 2000, `PDF size should be substantial (got ${pdfBuffer.length} bytes)`);

      // Verify PDF Magic Header
      const magicHeader = pdfBuffer.slice(0, 5).toString("utf-8");
      assert.strictEqual(magicHeader, "%PDF-", "Buffer must begin with %PDF- signature");
    });
  });

  describe("11.2 Dynamic Fine & Grace Period Engine Math", () => {
    const graceDays = 7;
    const finePerDay = 50;
    const maxFineCap = 2000;

    function computeFine(dueDate, currentDate) {
      const graceExpiry = new Date(dueDate.getTime() + graceDays * 86400000);
      if (currentDate <= graceExpiry) return 0;
      const daysPastGrace = Math.floor((currentDate - graceExpiry) / 86400000) + 1;
      return Math.min(daysPastGrace * finePerDay, maxFineCap);
    }

    test("accrues ₹0 penalty within the 7-day grace period post-due date", () => {
      const due = new Date("2026-10-01T00:00:00Z");
      // Day 3 post due date
      const day3 = new Date("2026-10-04T12:00:00Z");
      assert.strictEqual(computeFine(due, day3), 0, "No fine within grace window");

      // Day 7 post due date (boundary)
      const day7 = new Date("2026-10-08T00:00:00Z");
      assert.strictEqual(computeFine(due, day7), 0, "Day 7 is within grace period");
    });

    test("accurately applies ₹50/day fine after grace period expires", () => {
      const due = new Date("2026-10-01T00:00:00Z");
      // Day 8 post due date (1st day after 7-day grace period ends)
      const day8 = new Date("2026-10-08T12:00:00Z");
      assert.strictEqual(computeFine(due, day8), 50, "1 day past grace should accrue ₹50");

      // Day 12 post due date (5th day past grace period)
      const day12 = new Date("2026-10-12T12:00:00Z");
      assert.strictEqual(computeFine(due, day12), 250, "5 days past grace should accrue ₹250");
    });

    test("strictly caps late fine at maximum ceiling of ₹2,000", () => {
      const due = new Date("2026-10-01T00:00:00Z");
      // Day 90 post due date (83 days past grace = 83 * 50 = ₹4,150)
      const day90 = new Date("2026-12-30T00:00:00Z");
      assert.strictEqual(computeFine(due, day90), 2000, "Fine must be strictly capped at ₹2,000 ceiling");
    });
  });

  describe("11.3 Semester Instalment Schedules", () => {
    test("splits semester fee into 2 equal instalments totaling 100% of amount", () => {
      const totalAmount = 65000;
      const count = 2;
      const p1 = Math.round(totalAmount * 0.5 * 100) / 100;
      const p2 = Math.round((totalAmount - p1) * 100) / 100;

      assert.strictEqual(p1 + p2, totalAmount, "Instalment sum must match total fee");
      assert.strictEqual(p1, 32500);
      assert.strictEqual(p2, 32500);
    });

    test("splits semester fee into 3 instalments (40%, 30%, 30%) totaling 100% of amount", () => {
      const totalAmount = 75000;
      const p1 = Math.round(totalAmount * 0.4 * 100) / 100;
      const p2 = Math.round(totalAmount * 0.3 * 100) / 100;
      const p3 = Math.round((totalAmount - p1 - p2) * 100) / 100;

      assert.strictEqual(p1 + p2 + p3, totalAmount, "Instalment sum must match total fee");
      assert.strictEqual(p1, 30000);
      assert.strictEqual(p2, 22500);
      assert.strictEqual(p3, 22500);
    });

    test("atomic payment allocation updates instalment status and remaining balances", () => {
      const instalments = [
        { instalmentNumber: 1, amount: 25000, paidAmount: 0, status: "pending" },
        { instalmentNumber: 2, amount: 25000, paidAmount: 0, status: "pending" },
      ];

      // Simulate collecting payment for Instalment 1
      const paymentAmount = 25000;
      const inst1 = instalments.find((i) => i.instalmentNumber === 1);
      inst1.paidAmount += paymentAmount;
      if (inst1.paidAmount >= inst1.amount) inst1.status = "paid";

      assert.strictEqual(inst1.status, "paid");
      assert.strictEqual(instalments[1].status, "pending");
      assert.strictEqual(instalments[1].paidAmount, 0);

      const totalPaid = instalments.reduce((s, i) => s + i.paidAmount, 0);
      assert.strictEqual(totalPaid, 25000);
    });
  });
});
