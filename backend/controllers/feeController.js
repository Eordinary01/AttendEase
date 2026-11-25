const mongoose = require("mongoose");
const Fee = require("../models/Fee");
const Transaction = require("../models/Transaction");
const User = require("../models/User");
const Course = require("../models/Course");
const Enrollment = require("../models/Enrollment");
const Tenant = require("../models/Tenant");
const logger = require("../utils/logger");
const { getCurrentAcademicYearSemesters, buildSemesterTimeline, getSemesterDeadline } = require("../utils/semesterUtils");
const { getNextSequence } = require("../utils/counter");
const { generateFeeReceiptPdf, generateReceiptHash } = require("../utils/receiptGenerator");

const BRANCH_ALIASES = {
  "CSE": ["CSE", "CS", "COMPUTER SCIENCE", "COMPUTER SCIENCE & ENGINEERING", "COMPUTER SCIENCE AND ENGINEERING"],
  "CS": ["CSE", "CS", "COMPUTER SCIENCE", "COMPUTER SCIENCE & ENGINEERING", "COMPUTER SCIENCE AND ENGINEERING"],
  "COMPUTER SCIENCE": ["CSE", "CS", "COMPUTER SCIENCE", "COMPUTER SCIENCE & ENGINEERING", "COMPUTER SCIENCE AND ENGINEERING"],
  "COMPUTER SCIENCE & ENGINEERING": ["CSE", "CS", "COMPUTER SCIENCE", "COMPUTER SCIENCE & ENGINEERING", "COMPUTER SCIENCE AND ENGINEERING"],
  "COMPUTER SCIENCE AND ENGINEERING": ["CSE", "CS", "COMPUTER SCIENCE", "COMPUTER SCIENCE & ENGINEERING", "COMPUTER SCIENCE AND ENGINEERING"],
  "IT": ["IT", "INFORMATION TECHNOLOGY"],
  "INFORMATION TECHNOLOGY": ["IT", "INFORMATION TECHNOLOGY"],
  "ECE": ["ECE", "ELECTRONICS", "ELECTRONICS & COMMUNICATION", "ELECTRONICS & COMMUNICATION ENGINEERING", "ELECTRONICS AND COMMUNICATION ENGINEERING"],
  "ELECTRONICS": ["ECE", "ELECTRONICS", "ELECTRONICS & COMMUNICATION", "ELECTRONICS & COMMUNICATION ENGINEERING", "ELECTRONICS AND COMMUNICATION ENGINEERING"],
  "EEE": ["EEE", "ELECTRICAL", "ELECTRICAL & ELECTRONICS", "ELECTRICAL & ELECTRONICS ENGINEERING"],
  "ELECTRICAL": ["EEE", "ELECTRICAL", "ELECTRICAL & ELECTRONICS", "ELECTRICAL & ELECTRONICS ENGINEERING"],
  "ME": ["ME", "MECHANICAL", "MECHANICAL ENGINEERING"],
  "MECHANICAL": ["ME", "MECHANICAL", "MECHANICAL ENGINEERING"],
  "MECHANICAL ENGINEERING": ["ME", "MECHANICAL", "MECHANICAL ENGINEERING"],
  "CIVIL": ["CIVIL", "CIVIL ENGINEERING", "CE"],
  "CE": ["CIVIL", "CIVIL ENGINEERING", "CE"],
  "CIVIL ENGINEERING": ["CIVIL", "CIVIL ENGINEERING", "CE"],
  "CHEM": ["CHEM", "CHEMISTRY", "CHEMICAL", "CHEMICAL ENGINEERING"],
  "CHEMISTRY": ["CHEM", "CHEMISTRY", "CHEMICAL", "CHEMICAL ENGINEERING"],
  "CHEMICAL": ["CHEM", "CHEMISTRY", "CHEMICAL", "CHEMICAL ENGINEERING"],
  "CHEMICAL ENGINEERING": ["CHEM", "CHEMISTRY", "CHEMICAL", "CHEMICAL ENGINEERING"],
  "AIML": ["AIML", "AI & ML", "AI/ML", "ARTIFICIAL INTELLIGENCE & MACHINE LEARNING", "ARTIFICIAL INTELLIGENCE AND MACHINE LEARNING"],
  "AI & ML": ["AIML", "AI & ML", "AI/ML", "ARTIFICIAL INTELLIGENCE & MACHINE LEARNING", "ARTIFICIAL INTELLIGENCE AND MACHINE LEARNING"],
  "AI/ML": ["AIML", "AI & ML", "AI/ML", "ARTIFICIAL INTELLIGENCE & MACHINE LEARNING", "ARTIFICIAL INTELLIGENCE AND MACHINE LEARNING"],
  "AIDS": ["AIDS", "AI & DS", "AI/DS", "ARTIFICIAL INTELLIGENCE & DATA SCIENCE", "ARTIFICIAL INTELLIGENCE AND DATA SCIENCE"],
  "DS": ["DS", "DATA SCIENCE"],
  "DATA SCIENCE": ["DS", "DATA SCIENCE"],
};

const isBranchMatch = (b1, b2) => {
  if (!b1 || !b2) return true;
  const u1 = String(b1).trim().toUpperCase();
  const u2 = String(b2).trim().toUpperCase();
  if (u1 === u2) return true;
  const list1 = BRANCH_ALIASES[u1] || [u1];
  const list2 = BRANCH_ALIASES[u2] || [u2];
  return list1.includes(u2) || list2.includes(u1) || list1.some(a => list2.includes(a));
};

const generateReceiptNumber = async (tenantId) => {
  return getNextSequence(tenantId, 'RCP');
};

const createFee = async (req, res) => {
  try {
    const { fees } = req.body;

    if (!Array.isArray(fees) || fees.length === 0) {
      return res.status(400).json({ success: false, message: "Fees array is required" });
    }

    // Collect unique studentIds needing resolution
    const needResolve = fees.filter(f => f.studentId && (!f.courseId || !f.branch || !f.semester));
    const studentIds = [...new Set(needResolve.map(f => String(f.studentId)))];
    let studentMap = new Map();
    if (studentIds.length > 0) {
      const students = await User.find({ _id: { $in: studentIds.map(id => new mongoose.Types.ObjectId(id)) } })
        .select("courseId courseName branch semester section").lean();
      students.forEach(s => studentMap.set(String(s._id), s));
    }

    // Collect unique courseIds needing fee structure lookup
    const needCourseFee = fees.filter(f => f.courseId && (!f.amount || f.amount <= 0) && f.feeType === "tuition");
    const courseIds = [...new Set([
      ...needCourseFee.map(f => String(f.courseId)),
      ...[...studentMap.values()].filter(s => s.courseId).map(s => String(s.courseId)),
    ])];
    let courseMap = new Map();
    if (courseIds.length > 0) {
      const courses = await Course.find({ _id: { $in: courseIds.map(id => new mongoose.Types.ObjectId(id)) } })
        .select("branches.feeStructure feeStructure semestersPerYear durationYears").lean();
      courses.forEach(c => courseMap.set(String(c._id), c));
    }

    const enriched = fees.map(f => {
      const student = studentMap.get(String(f.studentId));
      const courseId = f.courseId || student?.courseId || null;
      const branch = (f.branch || student?.branch || "").toUpperCase().trim();
      const semester = f.semester || student?.semester || undefined;
      const section = (f.section || student?.section || "").toUpperCase().trim();

      // Auto-derive amount from course fee structure if tuition and amount missing
      let amount = f.amount;
      if (courseId && (!amount || amount <= 0) && f.feeType === "tuition") {
        const course = courseMap.get(String(courseId));
        if (course) {
          const semestersPerYear = course.semestersPerYear || 2;
          const totalSemesters = (course.durationYears || 4) * semestersPerYear;
          // Branch-level fee takes priority
          if (branch && course.branches) {
            const branchObj = course.branches.find(b =>
              String(b.code || "").toUpperCase() === branch ||
              String(b.name || "").toUpperCase() === branch
            );
            if (branchObj?.feeStructure?.enabled && branchObj.feeStructure.totalFee > 0) {
              amount = branchObj.feeStructure.totalFee / totalSemesters;
            }
          }
          // Fall back to course-level fee
          if ((!amount || amount <= 0) && course.feeStructure?.enabled && course.feeStructure.totalFee > 0) {
            amount = course.feeStructure.totalFee / totalSemesters;
          }
        }
      }

      const finalAmount = amount ? parseFloat(Number(amount).toFixed(2)) : f.amount;
      const parsedDueDate = new Date(f.dueDate);

      let instalments = [];
      const instCount = parseInt(f.instalmentsCount, 10);
      if (instCount === 2) {
        const half = parseFloat((finalAmount / 2).toFixed(2));
        const midTermDate = new Date(parsedDueDate.getTime() + 60 * 24 * 60 * 60 * 1000);
        instalments = [
          { instalmentNumber: 1, dueDate: parsedDueDate, amount: half, paidAmount: 0, status: "pending" },
          { instalmentNumber: 2, dueDate: midTermDate, amount: parseFloat((finalAmount - half).toFixed(2)), paidAmount: 0, status: "pending" },
        ];
      } else if (instCount === 3) {
        const p1 = parseFloat((finalAmount * 0.4).toFixed(2));
        const p2 = parseFloat((finalAmount * 0.3).toFixed(2));
        const p3 = parseFloat((finalAmount - p1 - p2).toFixed(2));
        const midTermDate = new Date(parsedDueDate.getTime() + 45 * 24 * 60 * 60 * 1000);
        const preExamDate = new Date(parsedDueDate.getTime() + 90 * 24 * 60 * 60 * 1000);
        instalments = [
          { instalmentNumber: 1, dueDate: parsedDueDate, amount: p1, paidAmount: 0, status: "pending" },
          { instalmentNumber: 2, dueDate: midTermDate, amount: p2, paidAmount: 0, status: "pending" },
          { instalmentNumber: 3, dueDate: preExamDate, amount: p3, paidAmount: 0, status: "pending" },
        ];
      }

      return {
        ...f,
        tenantId: req.user.tenantId,
        createdBy: req.user._id,
        dueDate: parsedDueDate,
        courseId: courseId || undefined,
        branch: branch || undefined,
        section: section || undefined,
        semester: semester || undefined,
        amount: finalAmount,
        ...(instalments.length > 0 ? { instalments } : {}),
      };
    });

    const created = await Fee.insertMany(enriched);
    return res.status(201).json({ success: true, data: created, count: created.length });
  } catch (error) {
    logger.error("Error creating fees", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to create fees" });
  }
};

const getFees = async (req, res) => {
  try {
    const { studentId, status, feeType, section, courseId, branch, dueBefore, dueAfter } = req.query;
    const filter = { tenantId: req.user.tenantId, isActive: true };

    if (studentId) filter.studentId = studentId;
    if (status) filter.status = status;
    if (feeType) filter.feeType = feeType;
    if (courseId) filter.courseId = courseId;
    if (branch) {
      const bUpper = String(branch).trim().toUpperCase();
      const validBranches = BRANCH_ALIASES[bUpper] || [bUpper];
      const branchRegexes = validBranches.map(b => new RegExp(`^${b}$`, "i"));
      filter.$or = [
        { branch: { $in: branchRegexes } },
        { section: { $in: branchRegexes } },
      ];
    }
    if (dueBefore) filter.dueDate = { ...filter.dueDate, $lte: new Date(dueBefore) };
    if (dueAfter) filter.dueDate = { ...filter.dueDate, $gte: new Date(dueAfter) };

    let fees = await Fee.find(filter)
      .populate("studentId", "name email rollNo section branch courseId courseName")
      .populate("courseId", "name code durationYears semestersPerYear")
      .sort({ dueDate: -1 })
      .lean();

    // Auto-apply late fees for overdue unpaid records
    const tenant = await Tenant.findOne({ _id: req.user.tenantId }).select("lateFeePerDay").lean();
    const lateFeePerDay = tenant?.lateFeePerDay ?? 1000;
    const now = new Date();
    const bulkUpdates = [];

    for (const fee of fees) {
      if (fee.status === "paid" || fee.status === "waived") continue;
      const dueDate = new Date(fee.dueDate);
      if (now > dueDate) {
        const daysOverdue = Math.floor((now - dueDate) / (1000 * 60 * 60 * 24));
        const expectedLateFee = daysOverdue * lateFeePerDay;
        if (fee.lateFee !== expectedLateFee) {
          bulkUpdates.push({
            updateOne: { filter: { _id: fee._id }, update: { $set: { lateFee: expectedLateFee } } }
          });
          fee.lateFee = expectedLateFee;
        }
        if (fee.status !== "overdue" && fee.status !== "partial") {
          bulkUpdates.push({
            updateOne: { filter: { _id: fee._id }, update: { $set: { status: "overdue" } } }
          });
          fee.status = "overdue";
        }
      }
    }

    if (bulkUpdates.length > 0) {
      Fee.bulkWrite(bulkUpdates).catch(err => logger.error("Error updating late fees", { error: err.message }));
    }

    if (section && !branch) {
      fees = fees.filter(f => f.studentId?.section === section.toUpperCase());
    }

    return res.status(200).json({ success: true, data: fees });
  } catch (error) {
    logger.error("Error fetching fees", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to fetch fees" });
  }
};

const getFeeById = async (req, res) => {
  try {
    const fee = await Fee.findOne({ _id: req.params.id, tenantId: req.user.tenantId })
      .populate("studentId", "name email rollNo section")
      .lean();

    if (!fee) return res.status(404).json({ success: false, message: "Fee record not found" });

    const transactions = await Transaction.find({ feeId: fee._id, tenantId: req.user.tenantId })
      .populate("collectedBy", "name")
      .sort({ transactionDate: -1 })
      .lean();

    return res.status(200).json({ success: true, data: { fee, transactions } });
  } catch (error) {
    logger.error("Error fetching fee", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to fetch fee record" });
  }
};

const updateFee = async (req, res) => {
  try {
    const fee = await Fee.findOne({ _id: req.params.id, tenantId: req.user.tenantId });
    if (!fee) return res.status(404).json({ success: false, message: "Fee record not found" });

    const { amount, feeType, dueDate, description, lateFee, academicYear, term } = req.body;
    if (amount !== undefined) fee.amount = amount;
    if (feeType !== undefined) fee.feeType = feeType;
    if (dueDate !== undefined) fee.dueDate = dueDate;
    if (description !== undefined) fee.description = description;
    if (lateFee !== undefined) fee.lateFee = lateFee;
    if (academicYear !== undefined) fee.academicYear = academicYear;
    if (term !== undefined) fee.term = term;

    await fee.save();
    return res.status(200).json({ success: true, data: fee });
  } catch (error) {
    logger.error("Error updating fee", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to update fee" });
  }
};

const deleteFee = async (req, res) => {
  try {
    const fee = await Fee.findOne({ _id: req.params.id, tenantId: req.user.tenantId });
    if (!fee) return res.status(404).json({ success: false, message: "Fee record not found" });

    fee.isActive = false;
    await fee.save();

    return res.status(200).json({ success: true, message: "Fee record deleted" });
  } catch (error) {
    logger.error("Error deleting fee", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to delete fee" });
  }
};

const waiveFee = async (req, res) => {
  try {
    const fee = await Fee.findOne({ _id: req.params.id, tenantId: req.user.tenantId });
    if (!fee) return res.status(404).json({ success: false, message: "Fee record not found" });

    fee.status = "waived";
    fee.paidAmount = fee.amount;
    await fee.save();

    return res.status(200).json({ success: true, data: fee, message: "Fee waived successfully" });
  } catch (error) {
    logger.error("Error waiving fee", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to waive fee" });
  }
};

const collectPayment = async (req, res) => {
  try {
    const { id } = req.params;
    const { amount, mode, notes, instalmentNumber } = req.body;

    if (!amount || amount <= 0) {
      return res.status(400).json({ success: false, message: "Valid amount is required" });
    }

    if (!mode) {
      return res.status(400).json({ success: false, message: "Payment mode is required" });
    }

    const fee = await Fee.findOne({ _id: id, tenantId: req.user.tenantId });
    if (!fee) return res.status(404).json({ success: false, message: "Fee record not found" });

    if (fee.status === "paid" || fee.status === "waived") {
      return res.status(400).json({ success: false, message: "Fee is already paid/waived" });
    }

    const student = await User.findById(fee.studentId).select("name rollNo section").lean();
    const receiptNumber = await generateReceiptNumber(req.user.tenantId);
    const txnDate = new Date();
    const receiptHash = generateReceiptHash(
      req.user.tenantId,
      receiptNumber,
      student?.rollNo || "N/A",
      amount,
      txnDate
    );

    const targetInstalmentNum = instalmentNumber ? parseInt(instalmentNumber, 10) : null;

    const transaction = await Transaction.create({
      tenantId: req.user.tenantId,
      feeId: fee._id,
      studentId: fee.studentId,
      amount,
      mode,
      receiptNumber,
      receiptHash,
      instalmentNumber: targetInstalmentNum,
      transactionDate: txnDate,
      collectedBy: req.user._id,
      notes: notes || "",
      status: "completed",
    });

    // Update overall fee balances
    const newPaid = (fee.paidAmount || 0) + amount;
    const overpaid = newPaid > fee.amount;
    fee.paidAmount = overpaid ? fee.amount : newPaid;

    if (fee.paidAmount >= fee.amount) {
      fee.status = "paid";
    } else if (fee.paidAmount > 0) {
      fee.status = "partial";
    }

    // Allocate payment across instalments if defined
    if (Array.isArray(fee.instalments) && fee.instalments.length > 0) {
      if (targetInstalmentNum) {
        const targetInst = fee.instalments.find(i => i.instalmentNumber === targetInstalmentNum);
        if (targetInst) {
          const instNewPaid = (targetInst.paidAmount || 0) + amount;
          targetInst.paidAmount = instNewPaid;
          if (instNewPaid >= targetInst.amount) {
            targetInst.status = "paid";
            targetInst.paidAt = txnDate;
          } else {
            targetInst.status = "partial";
          }
          targetInst.transactionId = transaction._id;
        }
      } else {
        // Auto-cascade payment across pending/partial instalments in chronological order
        let remainingToAllocate = amount;
        for (const inst of fee.instalments) {
          if (remainingToAllocate <= 0) break;
          const instPending = Math.max(0, inst.amount - (inst.paidAmount || 0));
          if (instPending > 0) {
            const allocate = Math.min(remainingToAllocate, instPending);
            inst.paidAmount = (inst.paidAmount || 0) + allocate;
            if (inst.paidAmount >= inst.amount) {
              inst.status = "paid";
              inst.paidAt = txnDate;
            } else {
              inst.status = "partial";
            }
            inst.transactionId = transaction._id;
            remainingToAllocate -= allocate;
          }
        }
      }
    }

    await fee.save();

    if (overpaid) {
      const excess = newPaid - fee.amount;
      return res.status(200).json({
        success: true,
        data: { transaction, fee },
        message: `Payment collected. Note: ₹${excess} excess amount recorded as overpayment.`,
      });
    }

    return res.status(201).json({
      success: true,
      data: {
        transaction,
        fee,
        receiptUrl: `/api/fees/receipts/${receiptNumber}/pdf`,
      },
    });
  } catch (error) {
    logger.error("Error collecting payment", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to collect payment" });
  }
};

const getTransactions = async (req, res) => {
  try {
    const { studentId, mode, feeId, from, to } = req.query;
    const filter = { tenantId: req.user.tenantId };

    if (studentId) filter.studentId = studentId;
    if (mode) filter.mode = mode;
    if (feeId) filter.feeId = feeId;
    if (from || to) {
      filter.transactionDate = {};
      if (from) filter.transactionDate.$gte = new Date(from);
      if (to) filter.transactionDate.$lte = new Date(to);
    }

    const transactions = await Transaction.find(filter)
      .populate("studentId", "name email rollNo section")
      .populate("collectedBy", "name")
      .populate("feeId", "amount feeType dueDate")
      .sort({ transactionDate: -1 })
      .lean();

    return res.status(200).json({ success: true, data: transactions });
  } catch (error) {
    logger.error("Error fetching transactions", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to fetch transactions" });
  }
};

const getDefaulters = async (req, res) => {
  try {
    const { section } = req.query;
    const now = new Date();

    const filter = {
      tenantId: req.user.tenantId,
      isActive: true,
      status: { $in: ["pending", "partial", "overdue"] },
      dueDate: { $lt: now },
    };

    let fees = await Fee.find(filter)
      .populate("studentId", "name email rollNo section")
      .sort({ dueDate: 1 })
      .lean();

    if (section) {
      fees = fees.filter(f => f.studentId?.section === section.toUpperCase());
    }

    const grouped = {};
    fees.forEach(f => {
      const sid = f.studentId?._id?.toString() || "unknown";
      if (!grouped[sid]) {
        grouped[sid] = {
          student: f.studentId,
          totalDue: 0,
          totalPaid: 0,
          overdueCount: 0,
          fees: [],
        };
      }
      grouped[sid].totalDue += f.amount;
      grouped[sid].totalPaid += f.paidAmount;
      grouped[sid].overdueCount += 1;
      grouped[sid].fees.push(f);
    });

    return res.status(200).json({ success: true, data: Object.values(grouped) });
  } catch (error) {
    logger.error("Error fetching defaulters", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to fetch defaulters" });
  }
};

const getFeeSummary = async (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const now = new Date();

    const [summary] = await Fee.aggregate([
      { $match: { tenantId: new mongoose.Types.ObjectId(tenantId), isActive: true } },
      {
        $group: {
          _id: null,
          totalFees: { $sum: "$amount" },
          totalCollected: { $sum: "$paidAmount" },
          totalPending: {
            $sum: {
              $cond: [
                { $in: ["$status", ["paid", "waived"]] },
                0,
                { $subtract: ["$amount", "$paidAmount"] }
              ]
            }
          },
          totalWaived: {
            $sum: { $cond: [{ $eq: ["$status", "waived"] }, "$amount", 0] }
          },
          paidCount: {
            $sum: { $cond: [{ $eq: ["$status", "paid"] }, 1, 0] }
          },
          pendingCount: {
            $sum: { $cond: [{ $eq: ["$status", "pending"] }, 1, 0] }
          },
          partialCount: {
            $sum: { $cond: [{ $eq: ["$status", "partial"] }, 1, 0] }
          },
          overdueCount: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $in: ["$status", ["pending", "partial"]] },
                    { $lt: ["$dueDate", now] }
                  ]
                },
                1,
                0
              ]
            }
          }
        }
      }
    ]);

    return res.status(200).json({
      success: true,
      data: {
        totalFees: summary?.totalFees || 0,
        totalCollected: summary?.totalCollected || 0,
        totalPending: summary?.totalPending || 0,
        totalWaived: summary?.totalWaived || 0,
        overdueCount: summary?.overdueCount || 0,
        paidCount: summary?.paidCount || 0,
        pendingCount: summary?.pendingCount || 0,
        partialCount: summary?.partialCount || 0,
      },
    });
  } catch (error) {
    logger.error("Error fetching fee summary", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to fetch fee summary" });
  }
};

const getMyFees = async (req, res) => {
  try {
    const { semester } = req.query;
    const tenantId = req.user.tenantId;

    // Resolve student IDs (User._id and linked Enrollment._id)
    const studentIds = [req.user._id];
    let courseId = req.user.courseId || null;
    let branch = req.user.branch || "";

    const enrollment = await Enrollment.findOne({
      $or: [
        { userId: req.user._id },
        ...(req.user.email ? [{ email: req.user.email.toLowerCase() }] : []),
      ],
      tenantId,
    }).lean();

    if (enrollment) {
      if (enrollment._id && !studentIds.some((id) => id.toString() === enrollment._id.toString())) {
        studentIds.push(enrollment._id);
      }
      courseId = courseId || enrollment.courseId || null;
      branch = branch || enrollment.branch || "";
    }

    const filter = { tenantId, studentId: { $in: studentIds }, isActive: true };
    if (semester) filter.semester = parseInt(semester, 10);

    const fees = await Fee.find(filter)
      .populate("courseId", "name code durationYears semestersPerYear branches")
      .sort({ semester: 1, dueDate: -1 })
      .lean();

    // Auto-apply dynamic late fees with grace period & max cap
    const tenant = await Tenant.findOne({ _id: tenantId }).select("lateFeePerDay settings.semesterStructure settings.feeSettings").lean();
    const defaultGraceDays = tenant?.settings?.feeSettings?.gracePeriodDays ?? 7;
    const defaultFinePerDay = tenant?.settings?.feeSettings?.finePerDay ?? (tenant?.lateFeePerDay ?? 50);
    const defaultMaxCap = tenant?.settings?.feeSettings?.maxFineCap ?? 2000;
    const now = new Date();
    const bulkUpdates = [];

    for (const fee of fees) {
      if (fee.status === "paid" || fee.status === "waived") continue;
      const dueDate = new Date(fee.dueDate);
      const graceDays = fee.gracePeriodDays ?? defaultGraceDays;
      const finePerDay = fee.finePerDay ?? defaultFinePerDay;
      const maxCap = fee.maxFineCap ?? defaultMaxCap;
      const graceEnd = new Date(dueDate.getTime() + graceDays * 86400000);

      if (now > graceEnd) {
        const daysPastGrace = Math.floor((now - graceEnd) / 86400000) + 1;
        const expectedLateFee = Math.min(daysPastGrace * finePerDay, maxCap);
        if (fee.lateFee !== expectedLateFee) {
          bulkUpdates.push({ updateOne: { filter: { _id: fee._id }, update: { $set: { lateFee: expectedLateFee } } } });
          fee.lateFee = expectedLateFee;
        }
        if (fee.status !== "overdue" && fee.status !== "partial") {
          bulkUpdates.push({ updateOne: { filter: { _id: fee._id }, update: { $set: { status: "overdue" } } } });
          fee.status = "overdue";
        }
      } else {
        // Within due window or grace period: late fee is 0
        if (fee.lateFee > 0) {
          bulkUpdates.push({ updateOne: { filter: { _id: fee._id }, update: { $set: { lateFee: 0 } } } });
          fee.lateFee = 0;
        }
      }

      // Check instalment overdue statuses if defined
      if (Array.isArray(fee.instalments) && fee.instalments.length > 0) {
        let instalmentsModified = false;
        for (const inst of fee.instalments) {
          if (inst.status === "paid") continue;
          const instDueDate = new Date(inst.dueDate);
          const instGraceEnd = new Date(instDueDate.getTime() + graceDays * 86400000);
          if (now > instGraceEnd) {
            const instDays = Math.floor((now - instGraceEnd) / 86400000) + 1;
            const instExpectedFine = Math.min(instDays * Math.round(finePerDay / fee.instalments.length), Math.round(maxCap / fee.instalments.length));
            if (inst.lateFee !== instExpectedFine || inst.status !== "overdue") {
              inst.lateFee = instExpectedFine;
              if (inst.status !== "partial") inst.status = "overdue";
              instalmentsModified = true;
            }
          }
        }
        if (instalmentsModified) {
          bulkUpdates.push({ updateOne: { filter: { _id: fee._id }, update: { $set: { instalments: fee.instalments } } } });
        }
      }
    }
    if (bulkUpdates.length > 0) Fee.bulkWrite(bulkUpdates).catch(() => {});

    const feeIds = fees.map(f => f._id);
    let transactions = await Transaction.find({ feeId: { $in: feeIds }, tenantId })
      .populate("collectedBy", "name")
      .populate("feeId", "semester feeType description amount")
      .sort({ transactionDate: -1 })
      .lean();

    // Auto-reconcile completed transactions for paid/partial fee records that lack a transaction document
    for (const f of fees) {
      if ((f.paidAmount || 0) > 0) {
        const hasTx = transactions.some(
          t => String(t.feeId?._id || t.feeId) === String(f._id)
        );
        if (!hasTx) {
          const receiptNumber = await generateReceiptNumber(tenantId);
          const studentRoll = req.user.rollNo || "N/A";
          const receiptHash = generateReceiptHash(
            tenantId,
            receiptNumber,
            studentRoll,
            f.paidAmount,
            f.updatedAt || new Date()
          );
          const newTx = await Transaction.create({
            tenantId,
            studentId: f.studentId,
            feeId: f._id,
            amount: f.paidAmount,
            paymentMethod: "bank_transfer",
            mode: "bank_transfer",
            status: "completed",
            receiptNumber,
            receiptHash,
            transactionDate: f.updatedAt || new Date(),
            notes: "Institutional Fee Settlement Receipt",
          });
          const populatedTx = await Transaction.findById(newTx._id)
            .populate("collectedBy", "name")
            .populate("feeId", "semester feeType description amount")
            .lean();
          if (populatedTx) transactions.unshift(populatedTx);
        }
      }
    }

    // Resolve student course & totalSemesters
    let studentCourse = fees[0]?.courseId || null;
    if (!studentCourse && courseId) {
      studentCourse = await Course.findOne({ _id: courseId, tenantId }).lean();
    }

    const semestersPerYear = tenant?.settings?.semesterStructure?.semestersPerYear || studentCourse?.semestersPerYear || 2;
    
    let totalSemesters = 6;
    if (studentCourse) {
      const branchUpper = (branch || "").trim().toUpperCase();
      const branchDef = Array.isArray(studentCourse.branches)
        ? studentCourse.branches.find(
            (b) =>
              (b.name || "").trim().toUpperCase() === branchUpper ||
              (b.code || "").trim().toUpperCase() === branchUpper
          )
        : null;

      totalSemesters = branchDef?.totalSemesters || ((studentCourse.durationYears || 3) * semestersPerYear);
    }

    const currentSemester = parseInt(String(req.user.semester || enrollment?.semester || "1").replace(/\D/g, ""), 10) || 1;

    const enrichedFees = fees.map(f => {
      const sem = f.semester || 1;
      const isOdd = sem % 2 !== 0;
      const isCurrentSemester = sem === currentSemester;
      const isUpcomingSemester = sem > currentSemester;
      const isPastSemester = sem < currentSemester;
      const windowLabel = isOdd ? "July – December" : "January – June";
      const deadlineLabel = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(new Date(f.dueDate));

      const dDate = new Date(f.dueDate);
      const gDays = f.gracePeriodDays ?? defaultGraceDays;
      const gEnd = new Date(dDate.getTime() + gDays * 86400000);
      const inGracePeriod = now > dDate && now <= gEnd && f.status !== "paid";
      const graceDaysLeft = inGracePeriod ? Math.max(0, Math.ceil((gEnd.getTime() - now.getTime()) / 86400000)) : 0;
      const maxFineCap = f.maxFineCap ?? defaultMaxCap;
      const maxCapReached = (f.lateFee || 0) >= maxFineCap;

      const matchingTx = transactions.find(t => String(t.feeId?._id || t.feeId) === String(f._id));
      const receiptNumber = matchingTx?.receiptNumber || null;
      const transactionId = matchingTx?._id || null;

      return {
        ...f,
        receiptNumber,
        transactionId,
        isCurrentSemester,
        isUpcomingSemester,
        isPastSemester,
        windowLabel,
        deadlineLabel,
        inGracePeriod,
        graceDaysLeft,
        gracePeriodDays: gDays,
        finePerDay: f.finePerDay ?? defaultFinePerDay,
        maxFineCap,
        maxCapReached,
      };
    });

    return res.status(200).json({
      success: true,
      data: {
        fees: enrichedFees,
        transactions,
        currentSemester,
        totalSemesters,
        semestersPerYear,
        courseName: studentCourse?.name || "",
        branch: branch || "",
      },
    });
  } catch (error) {
    logger.error("Error fetching my fees", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to fetch fees" });
  }
};

const generateCourseFees = async (req, res) => {
  try {
    const { courseId, section, dueDate, academicYear } = req.body;

    if (!courseId || !section) {
      return res.status(400).json({ success: false, message: "courseId and section are required" });
    }

    const course = await Course.findOne({ _id: courseId, tenantId: req.user.tenantId, isActive: true }).lean();
    if (!course) return res.status(404).json({ success: false, message: "Course not found" });

    // Resolve branch definition from course
    const sectionUpper = String(section).trim().toUpperCase();
    const branchDef = (course.branches || []).find(
      b => String(b.code || "").toUpperCase() === sectionUpper || String(b.name || "").toUpperCase() === sectionUpper
    );
    const branchCode = branchDef?.code || sectionUpper;
    const branchName = branchDef ? branchDef.name : section;

    // Branch specific fee overrides general course fee structure
    const branchFee = (branchDef?.feeStructure?.enabled && Number(branchDef?.feeStructure?.totalFee) > 0)
      ? Number(branchDef.feeStructure.totalFee)
      : (Number(branchDef?.totalFee) > 0 ? Number(branchDef.totalFee) : null);

    const effectiveTotalFee = branchFee !== null
      ? branchFee
      : (course.feeStructure?.enabled ? Number(course.feeStructure.totalFee) || 0 : 0);

    if (!effectiveTotalFee || effectiveTotalFee <= 0) {
      return res.status(400).json({ success: false, message: "Fee structure not enabled or configured for this course/branch" });
    }

    // Fetch tenant fee settings and semester structure
    const tenant = await Tenant.findOne({ _id: req.user.tenantId }).select("settings.semesterStructure settings.feeSettings lateFeePerDay").lean();
    const semestersPerYear = tenant?.settings?.semesterStructure?.semestersPerYear || 2;
    const academicStartMonth = tenant?.settings?.semesterStructure?.academicStartMonth ?? 6;
    const totalSemesters = branchDef?.totalSemesters || (course.durationYears * semestersPerYear);
    const amountPerSemester = Math.round((effectiveTotalFee / totalSemesters) * 100) / 100;

    // Determine instalment count (1, 2, or 3)
    const instalmentsCount = Number(req.body.instalmentsCount) ||
      branchDef?.feeStructure?.defaultInstalments ||
      course.feeStructure?.defaultInstalments ||
      tenant?.settings?.feeSettings?.defaultInstalments || 1;

    const gracePeriodDays = tenant?.settings?.feeSettings?.gracePeriodDays ?? 7;
    const finePerDay = tenant?.settings?.feeSettings?.finePerDay ?? (tenant?.lateFeePerDay ?? 50);
    const maxFineCap = tenant?.settings?.feeSettings?.maxFineCap ?? 2000;

    // Build head breakdown
    const configuredBreakdown = branchDef?.feeStructure?.breakdown || course.feeStructure?.breakdown;
    let feeBreakdown = [];
    if (configuredBreakdown && (configuredBreakdown.tuitionFee || configuredBreakdown.labFee)) {
      const bTotal = (configuredBreakdown.tuitionFee || 0) + (configuredBreakdown.labFee || 0) + (configuredBreakdown.libraryFee || 0) + (configuredBreakdown.examFee || 0) + (configuredBreakdown.otherFee || 0);
      const ratio = bTotal > 0 ? (amountPerSemester / bTotal) : 1;
      feeBreakdown = [
        { head: "Tuition Fee", amount: Math.round((configuredBreakdown.tuitionFee || 0) * ratio) },
        { head: "Laboratory Fee", amount: Math.round((configuredBreakdown.labFee || 0) * ratio) },
        { head: "Library & Digital Resources", amount: Math.round((configuredBreakdown.libraryFee || 0) * ratio) },
        { head: "Examination Fee", amount: Math.round((configuredBreakdown.examFee || 0) * ratio) },
      ].filter(h => h.amount > 0);
    } else {
      feeBreakdown = [
        { head: "Tuition & Instruction", amount: Math.round(amountPerSemester * 0.7) },
        { head: "Laboratory & Technology", amount: Math.round(amountPerSemester * 0.15) },
        { head: "Library & Resources", amount: Math.round(amountPerSemester * 0.08) },
        { head: "Examination & Assessment", amount: amountPerSemester - Math.round(amountPerSemester * 0.7) - Math.round(amountPerSemester * 0.15) - Math.round(amountPerSemester * 0.08) },
      ];
    }

    // Get current academic year semesters using shared utility
    const { currentYearNumber, semesters: currentYearSemesters } = getCurrentAcademicYearSemesters({
      semestersPerYear,
      durationYears: course.durationYears,
      academicStartMonth,
    });
    const semNumbers = currentYearSemesters.map(s => s.semester);

    // Bi-directional branch alias matching for students
    const validBranches = BRANCH_ALIASES[branchCode] || BRANCH_ALIASES[branchName.toUpperCase()] || [branchCode, branchName.toUpperCase()];
    const branchRegexes = validBranches.map(b => new RegExp(`^${b}$`, "i"));

    // Find students via Enrollment AND direct User collection
    const [enrollments, directUsers] = await Promise.all([
      Enrollment.find({
        tenantId: req.user.tenantId,
        courseId,
        branch: { $in: branchRegexes },
        enrollmentStatus: "active",
      }).select("userId").lean(),
      User.find({
        tenantId: req.user.tenantId,
        role: "student",
        courseId,
        branch: { $in: branchRegexes },
        isActive: true,
      }).select("_id").lean(),
    ]);

    const studentIdSet = new Set([
      ...enrollments.map(e => e.userId ? String(e.userId) : null).filter(id => id && id !== "undefined" && id !== "null"),
      ...directUsers.map(u => String(u._id)),
    ]);
    const studentIds = Array.from(studentIdSet);

    if (studentIds.length === 0) {
      return res.status(400).json({ success: false, message: `No active students found in course "${course.name}" for branch "${branchCode}"` });
    }

    // Build full timeline to get semester start/end dates for due dates
    const fullTimeline = buildSemesterTimeline({
      semestersPerYear,
      durationYears: course.durationYears,
      academicStartMonth,
    });
    const dueDateOverride = dueDate ? new Date(dueDate) : null;
    const now = new Date();
    const currentCalendarYear = now.getFullYear();

    // Build fee records ONLY for current academic year semesters
    const feeRecords = [];
    let skipped = 0;
    for (const sem of semNumbers) {
      const semInfo = fullTimeline.find(t => t.semester === sem) || null;
      // Academic deadline calculated directly from tenant's configured academic structure
      const standardDeadline = getSemesterDeadline(sem, {
        semestersPerYear,
        academicStartMonth,
        durationYears: course.durationYears,
        anchorYear: currentCalendarYear,
      });
      const feeDueDate = dueDateOverride || (semInfo ? semInfo.endDate : standardDeadline);
      const semStart = semInfo ? new Date(semInfo.startDate) : new Date(feeDueDate.getTime() - 86400000 * 180);
      const termDuration = Math.max(86400000 * 30, feeDueDate.getTime() - semStart.getTime());

      // Build instalment schedule if instalmentsCount > 1
      let instalments = [];
      if (instalmentsCount === 2) {
        const p1 = Math.round(amountPerSemester * 0.5 * 100) / 100;
        const p2 = Math.round((amountPerSemester - p1) * 100) / 100;
        instalments = [
          {
            instalmentNumber: 1,
            title: "Instalment 1: Term Start & Enrollment",
            amount: p1,
            dueDate: new Date(Math.max(now.getTime(), semStart.getTime())),
            paidAmount: 0,
            status: "pending",
          },
          {
            instalmentNumber: 2,
            title: "Instalment 2: Mid-Term Assessment",
            amount: p2,
            dueDate: new Date(semStart.getTime() + termDuration * 0.5),
            paidAmount: 0,
            status: "pending",
          },
        ];
      } else if (instalmentsCount === 3) {
        const p1 = Math.round(amountPerSemester * 0.4 * 100) / 100;
        const p2 = Math.round(amountPerSemester * 0.3 * 100) / 100;
        const p3 = Math.round((amountPerSemester - p1 - p2) * 100) / 100;
        instalments = [
          {
            instalmentNumber: 1,
            title: "Instalment 1: Term Start & Enrollment",
            amount: p1,
            dueDate: new Date(Math.max(now.getTime(), semStart.getTime())),
            paidAmount: 0,
            status: "pending",
          },
          {
            instalmentNumber: 2,
            title: "Instalment 2: Mid-Term",
            amount: p2,
            dueDate: new Date(semStart.getTime() + termDuration * 0.45),
            paidAmount: 0,
            status: "pending",
          },
          {
            instalmentNumber: 3,
            title: "Instalment 3: Pre-Examination",
            amount: p3,
            dueDate: new Date(semStart.getTime() + termDuration * 0.8),
            paidAmount: 0,
            status: "pending",
          },
        ];
      }

      // Check per-student duplicates
      const existing = await Fee.find({
        tenantId: req.user.tenantId,
        courseId,
        $or: [
          { section: sectionUpper },
          { branch: branchCode },
          { branch: { $in: branchRegexes } },
        ],
        semester: sem,
        feeType: "tuition",
        isActive: true,
      }).select("studentId").lean();
      const existingIds = new Set(existing.map(f => String(f.studentId)));

      for (const studentId of studentIds) {
        if (existingIds.has(String(studentId))) { skipped++; continue; }
        feeRecords.push({
          tenantId: req.user.tenantId,
          studentId,
          courseId,
          section: sectionUpper,
          branch: branchCode,
          semester: sem,
          feeType: "tuition",
          amount: amountPerSemester,
          paidAmount: 0,
          dueDate: feeDueDate,
          description: `${course.name} (${branchCode}) - Semester ${sem} Tuition Fee`,
          status: "pending",
          academicYear: semInfo?.academicYear || academicYear || "",
          gracePeriodDays,
          finePerDay,
          maxFineCap,
          breakdown: feeBreakdown,
          instalments,
          createdBy: req.user._id,
        });
      }
    }

    if (feeRecords.length === 0) {
      return res.status(400).json({ success: false, message: `Fee records already exist for Academic Year ${currentYearNumber} (semesters ${semNumbers.join(", ")})` });
    }

    const created = await Fee.insertMany(feeRecords);
    return res.status(201).json({
      success: true,
      message: `Generated ${created.length} fee(s) for ${course.name} - Branch ${branchCode} — Academic Year ${currentYearNumber} (Semesters ${semNumbers.join(", ")}) with ${instalmentsCount} instalment(s)`,
      count: created.length,
      skipped,
      amountPerSemester,
      instalmentsCount,
    });
  } catch (error) {
    logger.error("Error generating course fees", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to generate course fees" });
  }
};

const downloadReceiptPdf = async (req, res) => {
  try {
    const { receiptNumber, id } = req.params;
    const filter = { tenantId: req.user.tenantId };
    if (receiptNumber) filter.receiptNumber = receiptNumber;
    else if (id) filter._id = id;

    let transaction = await Transaction.findOne(filter)
      .populate("collectedBy", "name email")
      .lean();

    let fee = null;
    let student = null;

    if (!transaction && id) {
      // Check if id corresponds directly to a Fee._id
      fee = await Fee.findOne({ _id: id, tenantId: req.user.tenantId })
        .populate("courseId", "name code")
        .lean();

      if (fee) {
        // Restrict student access to their own fees
        if (req.user.role === "student" && String(fee.studentId) !== String(req.user._id)) {
          return res.status(403).json({ success: false, message: "Not authorized to download this receipt" });
        }

        // Check if there is an existing transaction for this fee
        transaction = await Transaction.findOne({ feeId: fee._id, tenantId: req.user.tenantId })
          .populate("collectedBy", "name email")
          .sort({ transactionDate: -1 })
          .lean();

        if (!transaction) {
          student = await User.findOne({ _id: fee.studentId, tenantId: req.user.tenantId })
            .select("name rollNo section branch semester email courseName")
            .lean();

          if ((fee.paidAmount || 0) > 0) {
            const receiptNum = await generateReceiptNumber(req.user.tenantId);
            const receiptHash = generateReceiptHash(
              req.user.tenantId,
              receiptNum,
              student?.rollNo || "N/A",
              fee.paidAmount,
              fee.updatedAt || new Date()
            );
            const createdTx = await Transaction.create({
              tenantId: req.user.tenantId,
              studentId: fee.studentId,
              feeId: fee._id,
              amount: fee.paidAmount,
              paymentMethod: "bank_transfer",
              mode: "bank_transfer",
              status: "completed",
              receiptNumber: receiptNum,
              receiptHash,
              transactionDate: fee.updatedAt || new Date(),
              notes: "Institutional Fee Settlement Receipt",
            });
            transaction = createdTx.toObject();
          } else {
            // Fee demand note / proforma receipt for pending fees
            const receiptNum = `DEMAND-${new Date().getFullYear()}-${fee._id.toString().slice(-6).toUpperCase()}`;
            transaction = {
              receiptNumber: receiptNum,
              amount: 0,
              mode: "bank_transfer",
              status: "pending",
              transactionDate: new Date(),
              notes: "Official Fee Demand Note & Proforma Invoice",
            };
          }
        }
      }
    }

    if (!transaction) return res.status(404).json({ success: false, message: "Receipt record not found" });

    // Restrict student access to their own receipts
    if (req.user.role === "student" && transaction.studentId && String(transaction.studentId) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: "Not authorized to download this receipt" });
    }

    const [resolvedFee, resolvedStudent, tenant] = await Promise.all([
      fee || Fee.findOne({ _id: transaction.feeId, tenantId: req.user.tenantId }).populate("courseId", "name code").lean(),
      student || User.findOne({ _id: transaction.studentId, tenantId: req.user.tenantId }).select("name rollNo section branch semester email courseName").lean(),
      Tenant.findById(req.user.tenantId).select("name subdomain contact branding collegeMetadata settings").lean(),
    ]);

    if (!resolvedFee || !resolvedStudent) {
      return res.status(404).json({ success: false, message: "Fee or student record associated with receipt not found" });
    }

    const host = req.get("host") || "localhost:8011";
    const protocol = req.protocol || "http";
    const baseUrl = `${protocol}://${host}`;

    const pdfBuffer = await generateFeeReceiptPdf({
      tenant: tenant || {},
      student: resolvedStudent,
      course: resolvedFee.courseId || {},
      fee: resolvedFee,
      transaction,
      baseUrl,
    });

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="receipt-${transaction.receiptNumber}.pdf"`);
    res.setHeader("Content-Length", pdfBuffer.length);
    return res.end(pdfBuffer);
  } catch (error) {
    logger.error("Error generating receipt PDF", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to generate receipt PDF" });
  }
};

const verifyReceipt = async (req, res) => {
  try {
    const { receiptNumber } = req.params;
    const { hash } = req.query;

    const transaction = await Transaction.findOne({ receiptNumber })
      .populate("studentId", "name rollNo section branch")
      .populate("feeId", "description semester amount")
      .lean();

    if (!transaction) {
      return res.status(404).json({ success: false, verified: false, message: "Invalid receipt sequence number" });
    }

    const tenant = await Tenant.findById(transaction.tenantId).select("name branding").lean();
    const student = transaction.studentId || {};

    const computedHash = generateReceiptHash(
      transaction.tenantId,
      receiptNumber,
      student.rollNo || "N/A",
      transaction.amount,
      transaction.transactionDate
    );

    const isAuthentic = !hash || hash === computedHash.slice(0, 16) || hash === computedHash;

    return res.status(200).json({
      success: true,
      verified: isAuthentic,
      data: {
        receiptNumber: transaction.receiptNumber,
        studentName: student.name,
        rollNo: student.rollNo,
        amount: transaction.amount,
        mode: transaction.mode,
        transactionDate: transaction.transactionDate,
        status: transaction.status,
        institutionName: tenant?.branding?.institutionName || tenant?.name,
        feeDescription: transaction.feeId?.description,
      },
    });
  } catch (error) {
    logger.error("Error verifying receipt", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to verify receipt" });
  }
};

const splitInstalments = async (req, res) => {
  try {
    const { id } = req.params;
    const { instalmentsCount, customDates } = req.body;

    const fee = await Fee.findOne({ _id: id, tenantId: req.user.tenantId });
    if (!fee) return res.status(404).json({ success: false, message: "Fee record not found" });

    if (fee.status === "paid") {
      return res.status(400).json({ success: false, message: "Cannot re-split a fully settled fee" });
    }

    const count = parseInt(instalmentsCount, 10);
    if (![2, 3].includes(count)) {
      return res.status(400).json({ success: false, message: "Instalments count must be 2 or 3" });
    }

    const totalAmount = fee.amount;
    const now = new Date();
    const dueDate = new Date(fee.dueDate);
    const duration = Math.max(86400000 * 30, dueDate.getTime() - now.getTime());

    let instalments = [];
    if (count === 2) {
      const p1 = Math.round(totalAmount * 0.5 * 100) / 100;
      const p2 = Math.round((totalAmount - p1) * 100) / 100;
      instalments = [
        {
          instalmentNumber: 1,
          title: "Instalment 1: Term Start",
          amount: p1,
          dueDate: customDates?.[0] ? new Date(customDates[0]) : new Date(now.getTime() + 86400000 * 7),
          paidAmount: Math.min(fee.paidAmount || 0, p1),
          status: (fee.paidAmount || 0) >= p1 ? "paid" : ((fee.paidAmount || 0) > 0 ? "partial" : "pending"),
        },
        {
          instalmentNumber: 2,
          title: "Instalment 2: Mid-Term",
          amount: p2,
          dueDate: customDates?.[1] ? new Date(customDates[1]) : dueDate,
          paidAmount: Math.max(0, (fee.paidAmount || 0) - p1),
          status: (fee.paidAmount || 0) >= totalAmount ? "paid" : ((fee.paidAmount || 0) > p1 ? "partial" : "pending"),
        },
      ];
    } else if (count === 3) {
      const p1 = Math.round(totalAmount * 0.4 * 100) / 100;
      const p2 = Math.round(totalAmount * 0.3 * 100) / 100;
      const p3 = Math.round((totalAmount - p1 - p2) * 100) / 100;
      instalments = [
        {
          instalmentNumber: 1,
          title: "Instalment 1: Enrollment",
          amount: p1,
          dueDate: customDates?.[0] ? new Date(customDates[0]) : new Date(now.getTime() + 86400000 * 7),
          paidAmount: Math.min(fee.paidAmount || 0, p1),
          status: (fee.paidAmount || 0) >= p1 ? "paid" : ((fee.paidAmount || 0) > 0 ? "partial" : "pending"),
        },
        {
          instalmentNumber: 2,
          title: "Instalment 2: Mid-Term",
          amount: p2,
          dueDate: customDates?.[1] ? new Date(customDates[1]) : new Date(now.getTime() + duration * 0.5),
          paidAmount: Math.max(0, Math.min((fee.paidAmount || 0) - p1, p2)),
          status: (fee.paidAmount || 0) >= (p1 + p2) ? "paid" : ((fee.paidAmount || 0) > p1 ? "partial" : "pending"),
        },
        {
          instalmentNumber: 3,
          title: "Instalment 3: Pre-Examination",
          amount: p3,
          dueDate: customDates?.[2] ? new Date(customDates[2]) : dueDate,
          paidAmount: Math.max(0, (fee.paidAmount || 0) - p1 - p2),
          status: (fee.paidAmount || 0) >= totalAmount ? "paid" : ((fee.paidAmount || 0) > (p1 + p2) ? "partial" : "pending"),
        },
      ];
    }

    fee.instalments = instalments;
    await fee.save();

    return res.status(200).json({
      success: true,
      message: `Fee successfully split into ${count} instalments`,
      data: fee,
    });
  } catch (error) {
    logger.error("Error splitting instalments", { error: error.message });
    return res.status(500).json({ success: false, message: "Failed to split instalments" });
  }
};

module.exports = {
  createFee, getFees, getFeeById, updateFee, deleteFee,
  waiveFee, collectPayment, getTransactions, getDefaulters,
  getFeeSummary, getMyFees, generateCourseFees,
  downloadReceiptPdf, verifyReceipt, splitInstalments,
};
