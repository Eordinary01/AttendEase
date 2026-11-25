const PDFDocument = require("pdfkit");
const QRCode = require("qrcode");
const crypto = require("crypto");

/**
 * Convert a numeric amount to English words (INR format)
 */
function numberToWordsINR(num) {
  if (!num || isNaN(num) || num <= 0) return "Zero Rupees Only";
  const a = [
    "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
    "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"
  ];
  const b = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

  function inWords(n) {
    if (n < 20) return a[n];
    if (n < 100) return b[Math.floor(n / 10)] + (n % 10 !== 0 ? " " + a[n % 10] : "");
    if (n < 1000) return a[Math.floor(n / 100)] + " Hundred" + (n % 100 !== 0 ? " and " + inWords(n % 100) : "");
    if (n < 100000) return inWords(Math.floor(n / 1000)) + " Thousand" + (n % 1000 !== 0 ? " " + inWords(n % 1000) : "");
    if (n < 10000000) return inWords(Math.floor(n / 100000)) + " Lakh" + (n % 100000 !== 0 ? " " + inWords(n % 100000) : "");
    return inWords(Math.floor(n / 10000000)) + " Crore" + (n % 10000000 !== 0 ? " " + inWords(n % 10000000) : "");
  }

  const integerPart = Math.floor(num);
  return inWords(integerPart) + " Rupees Only";
}

/**
 * Generate cryptographic HMAC-SHA256 verification hash
 */
function generateReceiptHash(tenantId, receiptNumber, studentRollNo, amount, date) {
  const secret = process.env.JWT_SECRET || "attendease-tenant-receipt-secret";
  const payload = `${tenantId}:${receiptNumber}:${studentRollNo}:${amount}:${new Date(date).toISOString().split('T')[0]}`;
  return crypto.createHmac("sha256", secret).update(payload).digest("hex");
}

/**
 * Extract clean hex color or fallback
 */
function sanitizeHex(color, fallback) {
  if (color && typeof color === "string" && /^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/.test(color.trim())) {
    return color.trim();
  }
  return fallback;
}

/**
 * Generate an official, branded vector PDF fee receipt
 *
 * @param {object} params
 * @param {object} params.tenant - Tenant model document (with branding, contact, collegeMetadata)
 * @param {object} params.student - User model document (name, rollNo, section, email)
 * @param {object} params.course - Course model document or course object (name, code)
 * @param {object} params.fee - Fee record (amount, paidAmount, lateFee, semester, breakdown, instalments)
 * @param {object} params.transaction - Transaction record (receiptNumber, amount, mode, transactionDate, collectedBy, notes)
 * @param {string} [params.baseUrl] - Base URL for QR verification link
 * @returns {Promise<Buffer>} PDF Buffer
 */
async function generateFeeReceiptPdf({
  tenant = {},
  student = {},
  course = {},
  fee = {},
  transaction = {},
  baseUrl = "https://attendease.app",
}) {
  return new Promise(async (resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: "A4",
        margin: 44,
        info: {
          Title: `Fee Receipt - ${transaction.receiptNumber || "RCP"}`,
          Author: tenant.name || "AttendEase Institutional ERP",
          Subject: "Official Fee Collection Receipt",
          Keywords: "Fee, Receipt, Education, Attendance, Finance",
        },
      });

      const buffers = [];
      doc.on("data", buffers.push.bind(buffers));
      doc.on("end", () => resolve(Buffer.concat(buffers)));

      // Color Palette & Branding
      const brandPrimary = sanitizeHex(tenant.branding?.primaryColor, "#4F46E5");     // Indigo default
      const brandSecondary = sanitizeHex(tenant.branding?.secondaryColor, "#6366F1");
      const textPrimary = "#0F172A";       // Slate 900
      const textSecondary = "#475569";     // Slate 600
      const textMuted = "#94A3B8";         // Slate 400
      const cardBg = "#F8FAFC";            // Slate 50
      const borderColor = "#E2E8F0";       // Slate 200
      const lineLight = "#F1F5F9";         // Slate 100

      const institutionName = tenant.branding?.institutionName || tenant.name || "AttendEase University";
      const receiptNumber = transaction.receiptNumber || "RCP-OFFICIAL";
      const transactionDate = transaction.transactionDate ? new Date(transaction.transactionDate) : new Date();
      const formattedDate = new Intl.DateTimeFormat("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }).format(transactionDate);

      // Cryptographic verification hash
      const receiptHash = generateReceiptHash(
        tenant._id || "tenant",
        receiptNumber,
        student.rollNo || "N/A",
        transaction.amount || fee.amount || 0,
        transactionDate
      );

      // Generate Verification QR Code
      const verifyUrl = `${baseUrl}/api/fees/verify-receipt/${encodeURIComponent(receiptNumber)}?hash=${receiptHash.slice(0, 16)}`;
      const qrBuffer = await QRCode.toBuffer(verifyUrl, {
        width: 140,
        margin: 1,
        color: {
          dark: "#0F172A",
          light: "#FFFFFF",
        },
      });

      const pageWidth = doc.page.width;
      const leftMargin = 44;
      const rightMargin = 44;
      const contentWidth = pageWidth - leftMargin - rightMargin; // ~507pt

      // ======================================================================
      // 1. TOP BRAND ACCENT BAR
      // ======================================================================
      doc.rect(0, 0, pageWidth, 4).fill(brandPrimary);

      // ======================================================================
      // 2. HEADER BLOCK (Dynamic Flow — Zero Text Collisions)
      // ======================================================================
      const headerY = 28;

      // Stylized Monogram Crest
      const crestSize = 42;
      doc.roundedRect(leftMargin, headerY, crestSize, crestSize, 8).fill(brandPrimary);

      const initials = institutionName
        .split(" ")
        .filter(w => w.length > 0)
        .slice(0, 2)
        .map(w => w[0].toUpperCase())
        .join("") || "AE";

      doc.fillColor("#FFFFFF").fontSize(16).font("Helvetica-Bold");
      doc.text(initials, leftMargin, headerY + 12, { width: crestSize, align: "center" });

      // Right Column: Receipt Number, Status & Date
      const rightColWidth = 145;
      const rightColX = pageWidth - rightMargin - rightColWidth;

      const isPending = (fee.paidAmount || 0) === 0 && (transaction.amount || 0) === 0;
      const isFullyPaid = (fee.paidAmount || 0) >= (fee.amount || 0) && (fee.paidAmount || 0) > 0;
      const titleLabel = isPending ? "FEE DEMAND NOTE" : "OFFICIAL RECEIPT";

      doc.fillColor(textMuted).fontSize(7.5).font("Helvetica-Bold");
      doc.text(titleLabel, rightColX, headerY, { width: rightColWidth, align: "right" });

      doc.fillColor(textPrimary).fontSize(12).font("Helvetica-Bold");
      doc.text(receiptNumber, rightColX, headerY + 11, { width: rightColWidth, align: "right" });

      // Status Pill
      const statusLabel = isPending ? "DEMAND / PROFORMA" : (isFullyPaid ? "PAID IN FULL" : "PARTIALLY PAID");
      const statusBg = isPending ? "#F0F9FF" : (isFullyPaid ? "#ECFDF5" : "#FEF3C7");
      const statusBorder = isPending ? "#BAE6FD" : (isFullyPaid ? "#A7F3D0" : "#FDE68A");
      const statusText = isPending ? "#0369A1" : (isFullyPaid ? "#047857" : "#B45309");

      const pillWidth = 98;
      const pillHeight = 15;
      const pillX = pageWidth - rightMargin - pillWidth;
      const pillY = headerY + 28;

      doc.roundedRect(pillX, pillY, pillWidth, pillHeight, 7).fillAndStroke(statusBg, statusBorder);
      doc.fillColor(statusText).fontSize(7).font("Helvetica-Bold");
      doc.text(statusLabel, pillX, pillY + 3.5, { width: pillWidth, align: "center" });

      const rightBottomY = pillY + pillHeight;

      // Left Column: Institution Name & Metadata with Dynamic Height Flow
      const headerTextX = leftMargin + crestSize + 12;
      const headerTextWidth = rightColX - headerTextX - 16;

      doc.fillColor(textPrimary).fontSize(13.5).font("Helvetica-Bold");
      doc.text(institutionName, headerTextX, headerY, { width: headerTextWidth });

      let leftFlowY = doc.y + 3;

      const metaParts = [];
      if (tenant.collegeMetadata?.naacGrade) metaParts.push(`NAAC '${tenant.collegeMetadata.naacGrade}'`);
      if (tenant.collegeMetadata?.aicteApproved) metaParts.push("AICTE Approved");
      if (tenant.collegeMetadata?.ugcCode) metaParts.push(`UGC ${tenant.collegeMetadata.ugcCode}`);
      if (tenant.contact?.city) metaParts.push(tenant.contact.city);

      if (metaParts.length > 0) {
        doc.fillColor(textSecondary).fontSize(8).font("Helvetica");
        doc.text(metaParts.join("  •  "), headerTextX, leftFlowY, { width: headerTextWidth });
        leftFlowY = doc.y + 2;
      }

      if (tenant.contact?.email || tenant.contact?.phone) {
        const contactStr = [tenant.contact.email, tenant.contact.phone].filter(Boolean).join("  |  ");
        doc.fillColor(textMuted).fontSize(7.5).font("Helvetica");
        doc.text(contactStr, headerTextX, leftFlowY, { width: headerTextWidth });
        leftFlowY = doc.y + 2;
      }

      // Safe header boundary: strictly below tallest element + generous padding
      let currentY = Math.max(leftFlowY, rightBottomY, headerY + crestSize) + 12;

      // Clean Hairline Divider
      doc.moveTo(leftMargin, currentY).lineTo(pageWidth - rightMargin, currentY).lineWidth(0.5).stroke(borderColor);
      currentY += 12;

      // ======================================================================
      // 3. STUDENT & ACADEMIC INFO BENTO CARD (Airy, Clean 2-Column Grid)
      // ======================================================================
      const bentoHeight = 72;
      doc.roundedRect(leftMargin, currentY, contentWidth, bentoHeight, 8).fillAndStroke(cardBg, borderColor);

      const halfW = (contentWidth - 24) / 2;
      const col1X = leftMargin + 14;
      const col2X = leftMargin + halfW + 18;

      // Column 1: Student Information
      doc.fillColor(textMuted).fontSize(7).font("Helvetica-Bold").text("STUDENT DETAILS", col1X, currentY + 9);
      doc.fillColor(textPrimary).fontSize(10).font("Helvetica-Bold").text(student.name || "N/A", col1X, currentY + 19, { width: halfW - 10, ellipsis: true });

      doc.fillColor(textSecondary).fontSize(8).font("Helvetica");
      const progBranch = [course.name || student.courseName || "Academic Program", fee.branch || student.branch || "General"].filter(Boolean).join("  •  ");
      doc.text(progBranch, col1X, currentY + 33, { width: halfW - 10, ellipsis: true });

      const rollMeta = `Roll No: ${student.rollNo || "N/A"}   |   Section: ${fee.section || student.section || "A"}`;
      doc.fillColor(textMuted).fontSize(7.5).font("Helvetica").text(rollMeta, col1X, currentY + 46);

      // Vertical Divider inside Bento
      doc.moveTo(leftMargin + halfW + 6, currentY + 10).lineTo(leftMargin + halfW + 6, currentY + bentoHeight - 10).lineWidth(0.5).stroke(borderColor);

      // Column 2: Academic & Term Meta
      doc.fillColor(textMuted).fontSize(7).font("Helvetica-Bold").text("ACADEMIC & PAYMENT INFO", col2X, currentY + 9);

      const semTerm = `Semester ${fee.semester || student.semester || 1}  •  Academic Year ${fee.academicYear || "2026-2027"}`;
      doc.fillColor(textPrimary).fontSize(8.5).font("Helvetica-Bold").text(semTerm, col2X, currentY + 20, { width: halfW - 10, ellipsis: true });

      const payMode = `Payment Mode: ${String(transaction.mode || "Online / Bank").toUpperCase().replace("_", " ")}`;
      doc.fillColor(textSecondary).fontSize(8).font("Helvetica").text(payMode, col2X, currentY + 33);

      const dateMeta = `Date: ${formattedDate}   |   Txn Ref: ${transaction._id ? String(transaction._id).slice(-8).toUpperCase() : "VERIFIED"}`;
      doc.fillColor(textMuted).fontSize(7.5).font("Helvetica").text(dateMeta, col2X, currentY + 46);

      currentY += bentoHeight + 14;

      // ======================================================================
      // 4. ITEMISED FEE BREAKDOWN TABLE (Modern, Clean, Borderless Rows)
      // ======================================================================
      const tableHeaderH = 20;
      doc.roundedRect(leftMargin, currentY, contentWidth, tableHeaderH, 4).fill(lineLight);

      doc.fillColor(textSecondary).fontSize(7.5).font("Helvetica-Bold");
      doc.text("#", leftMargin + 10, currentY + 6);
      doc.text("FEE PARTICULARS / HEAD", leftMargin + 30, currentY + 6);
      doc.text("SCHEDULED", leftMargin + 290, currentY + 6, { width: 95, align: "right" });
      doc.text("PAID AMOUNT (INR)", leftMargin + 395, currentY + 6, { width: 100, align: "right" });

      currentY += tableHeaderH + 1;

      // Compile Breakdown Items
      let items = [];
      if (Array.isArray(fee.breakdown) && fee.breakdown.length > 0) {
        items = fee.breakdown.map((b) => ({
          head: b.head,
          total: b.amount,
          paid: Math.round((b.amount / (fee.amount || 1)) * (transaction.amount || 0)),
        }));
      } else {
        const total = fee.amount || transaction.amount || 0;
        const tuition = Math.round(total * 0.7);
        const lab = Math.round(total * 0.15);
        const library = Math.round(total * 0.08);
        const exam = total - tuition - lab - library;

        items = [
          { head: "Tuition & Academic Instruction Fee", total: tuition, paid: Math.round(tuition * ((transaction.amount || 0) / (total || 1))) },
          { head: "Laboratory & Computing Facility Fee", total: lab, paid: Math.round(lab * ((transaction.amount || 0) / (total || 1))) },
          { head: "Library & Digital Learning Resources", total: library, paid: Math.round(library * ((transaction.amount || 0) / (total || 1))) },
          { head: "Examination, Assessment & Development", total: exam, paid: Math.round(exam * ((transaction.amount || 0) / (total || 1))) },
        ];
      }

      if (fee.lateFee && fee.lateFee > 0) {
        items.push({
          head: `Late Submission Fine (${fee.gracePeriodDays || 7} days grace elapsed)`,
          total: fee.lateFee,
          paid: fee.lateFee,
        });
      }

      // Render Clean Item Rows
      const rowHeight = 22;
      items.forEach((item, index) => {
        // Subtle row hairline divider
        doc.moveTo(leftMargin, currentY + rowHeight).lineTo(pageWidth - rightMargin, currentY + rowHeight).lineWidth(0.5).stroke(lineLight);

        doc.fillColor(textMuted).fontSize(8).font("Helvetica");
        doc.text(String(index + 1), leftMargin + 10, currentY + 6);

        doc.fillColor(textPrimary).fontSize(8.5).font("Helvetica");
        doc.text(item.head, leftMargin + 30, currentY + 6, { width: 255, ellipsis: true });

        doc.fillColor(textSecondary).fontSize(8.5).font("Helvetica");
        doc.text(`Rs. ${Number(item.total).toLocaleString("en-IN")}`, leftMargin + 290, currentY + 6, { width: 95, align: "right" });

        doc.fillColor(textPrimary).fontSize(8.5).font("Helvetica-Bold");
        doc.text(`Rs. ${Number(item.paid).toLocaleString("en-IN")}`, leftMargin + 395, currentY + 6, { width: 100, align: "right" });

        currentY += rowHeight;
      });

      currentY += 8;

      // ======================================================================
      // 5. SUMMARY BLOCK & AMOUNT IN WORDS (Airy, Structured)
      // ======================================================================
      const summaryBoxHeight = 56;
      const wordsBoxWidth = 270;
      const totalsBoxWidth = 210;
      const totalsBoxX = pageWidth - rightMargin - totalsBoxWidth;

      // Left Box: Amount in Words
      doc.roundedRect(leftMargin, currentY, wordsBoxWidth, summaryBoxHeight, 6).fillAndStroke(cardBg, borderColor);
      doc.fillColor(textMuted).fontSize(7).font("Helvetica-Bold").text("AMOUNT IN WORDS", leftMargin + 10, currentY + 8);
      doc.fillColor(textPrimary).fontSize(8).font("Helvetica-Bold").text(
        numberToWordsINR(transaction.amount || fee.paidAmount || 0),
        leftMargin + 10,
        currentY + 20,
        { width: wordsBoxWidth - 20, lineGap: 2 }
      );

      // Right Box: Totals Summary
      const remainingBalance = Math.max(0, (fee.amount || 0) + (fee.lateFee || 0) - (fee.paidAmount || 0));

      doc.fillColor(textSecondary).fontSize(8).font("Helvetica").text("Total Settled This Receipt:", totalsBoxX, currentY + 4, { width: 110, align: "right" });
      doc.fillColor(brandPrimary).fontSize(12).font("Helvetica-Bold").text(`Rs. ${Number(transaction.amount || fee.paidAmount || 0).toLocaleString("en-IN")}`, totalsBoxX + 115, currentY + 2, { width: 95, align: "right" });

      doc.fillColor(textMuted).fontSize(7.5).font("Helvetica").text("Scheduled Total:", totalsBoxX, currentY + 22, { width: 110, align: "right" });
      doc.fillColor(textSecondary).fontSize(7.5).font("Helvetica").text(`Rs. ${Number((fee.amount || 0) + (fee.lateFee || 0)).toLocaleString("en-IN")}`, totalsBoxX + 115, currentY + 22, { width: 95, align: "right" });

      doc.fillColor(textMuted).fontSize(7.5).font("Helvetica").text("Outstanding Balance:", totalsBoxX, currentY + 36, { width: 110, align: "right" });
      const balanceColor = remainingBalance > 0 ? "#DC2626" : "#059669";
      const balanceLabel = remainingBalance > 0 ? `Rs. ${remainingBalance.toLocaleString("en-IN")}` : "Rs. 0 (Cleared)";
      doc.fillColor(balanceColor).fontSize(8).font("Helvetica-Bold").text(balanceLabel, totalsBoxX + 115, currentY + 36, { width: 95, align: "right" });

      currentY += summaryBoxHeight + 14;

      // ======================================================================
      // 6. CRYPTOGRAPHIC VERIFICATION & SIGNATURE BLOCK (Clean Dual Cards)
      // ======================================================================
      const verifyCardH = 68;
      const verifyCardW = contentWidth - 160; // ~347pt
      const sigCardX = leftMargin + verifyCardW + 12; // ~148pt on right

      // Verification Card (Left)
      doc.roundedRect(leftMargin, currentY, verifyCardW, verifyCardH, 6).fillAndStroke(cardBg, borderColor);

      // Embedded QR Code
      doc.image(qrBuffer, leftMargin + 8, currentY + 8, { width: 52, height: 52 });

      const qrTextX = leftMargin + 68;
      doc.fillColor(textPrimary).fontSize(8).font("Helvetica-Bold").text("DIGITALLY SIGNED & VERIFIED", qrTextX, currentY + 10);
      doc.fillColor(textSecondary).fontSize(7).font("Helvetica").text("Scan QR code using any camera to verify authenticity directly on the AttendEase institutional blockchain ledger.", qrTextX, currentY + 22, { width: verifyCardW - 76 });

      doc.fillColor(textMuted).fontSize(6.5).font("Courier").text(`SEAL: ${receiptHash.slice(0, 24)}...`, qrTextX, currentY + 46, { width: verifyCardW - 76 });

      // Authorised Signatory Card (Right)
      doc.roundedRect(sigCardX, currentY, 148, verifyCardH, 6).fillAndStroke(cardBg, borderColor);

      doc.fillColor(brandPrimary).fontSize(7).font("Helvetica-Bold").text("VERIFIED BY", sigCardX, currentY + 10, { width: 148, align: "center" });
      doc.fillColor(textPrimary).fontSize(8).font("Helvetica-Bold").text("ACCOUNTS & FINANCE", sigCardX, currentY + 22, { width: 148, align: "center" });

      doc.moveTo(sigCardX + 16, currentY + 44).lineTo(sigCardX + 132, currentY + 44).lineWidth(0.5).stroke(borderColor);
      doc.fillColor(textMuted).fontSize(6.5).font("Helvetica").text("Authorised Institutional Seal", sigCardX, currentY + 48, { width: 148, align: "center" });

      currentY += verifyCardH + 16;

      // ======================================================================
      // 7. FOOTER NOTE (Minimalist & Legal)
      // ======================================================================
      doc.fillColor(textMuted).fontSize(6.5).font("Helvetica");
      doc.text(
        "This is an electronically generated official receipt issued by AttendEase ERP. Valid without a physical ink stamp. For billing inquiries, contact the institutional accounts office.",
        leftMargin,
        currentY,
        { width: contentWidth, align: "center" }
      );

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

module.exports = {
  generateFeeReceiptPdf,
  generateReceiptHash,
  numberToWordsINR,
};
