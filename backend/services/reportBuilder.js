const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');

/**
 * ============================================================================
 * ATTENDANCE REPORTS (EXCEL, PDF, CSV)
 * ============================================================================
 */

/**
 * Generate stylized Excel workbook for Attendance Report
 * @param {object} params
 * @param {Array} params.rows - array of student attendance rows
 * @param {object} params.summary - summary KPI object
 * @param {object} params.filters - filter metadata
 * @param {string} params.tenantName - tenant institution name
 * @returns {Promise<Buffer>} Excel buffer
 */
async function generateAttendanceExcel({ rows = [], summary = {}, filters = {}, tenantName = 'AttendEase' }) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'AttendEase Reporting Engine';
  workbook.created = new Date();

  const worksheet = workbook.addWorksheet('Attendance Summary', {
    pageSetup: { paperSize: 9, orientation: 'landscape' },
  });

  // Title Banner
  worksheet.mergeCells('A1:J1');
  const titleCell = worksheet.getCell('A1');
  titleCell.value = `${tenantName} - Attendance Report`;
  titleCell.font = { name: 'Arial', size: 16, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF4F46E5' }, // Indigo-600
  };
  titleCell.alignment = { vertical: 'middle', horizontal: 'center' };
  worksheet.getRow(1).height = 36;

  // Metadata Row
  worksheet.mergeCells('A2:J2');
  const metaCell = worksheet.getCell('A2');
  const dateStr = new Date().toLocaleDateString('en-US', { dateStyle: 'long' });
  const filterDesc = [
    filters.section ? `Section: ${filters.section}` : null,
    filters.fromDate ? `From: ${filters.fromDate}` : null,
    filters.toDate ? `To: ${filters.toDate}` : null,
  ].filter(Boolean).join(' | ') || 'All Cohorts & Dates';
  metaCell.value = `Generated: ${dateStr}  |  Filters: ${filterDesc}`;
  metaCell.font = { name: 'Arial', size: 10, italic: true, color: { argb: 'FF64748B' } };
  metaCell.alignment = { vertical: 'middle', horizontal: 'center' };
  worksheet.getRow(2).height = 20;

  // KPI Row
  worksheet.addRow([]);
  worksheet.addRow([
    'Total Students', summary.totalStudents || rows.length,
    'Average Attendance', `${summary.averageAttendance || 0}%`,
    'Good (≥75%)', summary.goodCount || 0,
    'Warning (<75%)', summary.warningCount || 0,
    'Critical Risk', summary.criticalCount || 0,
  ]);
  const kpiRow = worksheet.getRow(4);
  kpiRow.font = { bold: true, size: 10 };
  for (let i = 1; i <= 10; i += 2) {
    kpiRow.getCell(i).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    kpiRow.getCell(i + 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } };
  }
  worksheet.addRow([]);

  // Table Headers
  const headers = [
    'Roll No',
    'Student Name',
    'Section',
    'Email',
    'Total Classes',
    'Present',
    'Absent',
    'Leave',
    'Attendance %',
    'Risk Status',
  ];
  const headerRow = worksheet.addRow(headers);
  headerRow.height = 26;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF312E81' } }; // Indigo-900
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      bottom: { style: 'medium', color: { argb: 'FF1E1B4B' } },
    };
  });

  // Data Rows
  rows.forEach((r) => {
    const row = worksheet.addRow([
      r.rollNo || 'N/A',
      r.name,
      r.section || 'N/A',
      r.email,
      r.totalClasses || 0,
      r.presentCount || 0,
      r.absentCount || 0,
      r.leaveCount || 0,
      Number(r.percentage || 0),
      (r.status || r.riskLevel || 'good').toUpperCase(),
    ]);

    row.height = 20;

    // Center-align stats
    [1, 3, 5, 6, 7, 8, 9, 10].forEach((colIdx) => {
      row.getCell(colIdx).alignment = { vertical: 'middle', horizontal: 'center' };
    });
    [2, 4].forEach((colIdx) => {
      row.getCell(colIdx).alignment = { vertical: 'middle', horizontal: 'left' };
    });

    // Formatting & Colors
    const status = (r.status || r.riskLevel || '').toLowerCase();
    if (status === 'critical') {
      row.getCell(9).font = { color: { argb: 'FFDC2626' }, bold: true };
      row.getCell(10).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
      row.getCell(10).font = { color: { argb: 'FF991B1B' }, bold: true };
    } else if (status === 'warning') {
      row.getCell(9).font = { color: { argb: 'FFD97706' }, bold: true };
      row.getCell(10).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
      row.getCell(10).font = { color: { argb: 'FF92400E' }, bold: true };
    } else {
      row.getCell(9).font = { color: { argb: 'FF16A34A' }, bold: true };
      row.getCell(10).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
      row.getCell(10).font = { color: { argb: 'FF166534' } };
    }

    row.eachCell((cell) => {
      cell.border = {
        bottom: { style: 'thin', color: { argb: 'FFF1F5F9' } },
        left: { style: 'thin', color: { argb: 'FFF1F5F9' } },
        right: { style: 'thin', color: { argb: 'FFF1F5F9' } },
      };
    });
  });

  // Set Column Widths
  worksheet.columns = [
    { width: 14 }, // Roll No
    { width: 24 }, // Name
    { width: 12 }, // Section
    { width: 28 }, // Email
    { width: 14 }, // Total Classes
    { width: 12 }, // Present
    { width: 12 }, // Absent
    { width: 12 }, // Leave
    { width: 16 }, // Percentage
    { width: 16 }, // Status
  ];

  return workbook.xlsx.writeBuffer();
}

/**
 * Generate stylized PDF for Attendance Report
 * @param {object} params
 * @returns {Promise<Buffer>} PDF buffer
 */
function generateAttendancePdf({ rows = [], summary = {}, filters = {}, tenantName = 'AttendEase' }) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ margin: 40, size: 'A4' });
      const buffers = [];

      doc.on('data', buffers.push.bind(buffers));
      doc.on('end', () => resolve(Buffer.concat(buffers)));

      // Header Banner
      doc.rect(0, 0, doc.page.width, 70).fill('#4F46E5');
      doc.fillColor('#FFFFFF').fontSize(20).text(tenantName, 40, 20, { align: 'left' });
      doc.fontSize(11).text('Official Attendance Report', 40, 44, { align: 'left' });

      const dateStr = new Date().toLocaleDateString('en-US', { dateStyle: 'medium' });
      doc.fontSize(10).text(`Generated: ${dateStr}`, 40, 32, { align: 'right' });

      doc.moveDown(3);
      doc.fillColor('#1E293B');

      // Summary Statistics Box
      const startY = 85;
      doc.rect(40, startY, doc.page.width - 80, 48).fillAndStroke('#F8FAFC', '#E2E8F0');
      doc.fillColor('#334155').fontSize(10);
      doc.text(`Total Students: ${summary.totalStudents || rows.length}`, 55, startY + 18);
      doc.text(`Average Attendance: ${summary.averageAttendance || 0}%`, 180, startY + 18);
      doc.text(`Good (≥75%): ${summary.goodCount || 0}`, 320, startY + 18);
      doc.text(`At Risk (<75%): ${(summary.warningCount || 0) + (summary.criticalCount || 0)}`, 440, startY + 18);

      // Table Headers
      let tableY = startY + 65;
      doc.rect(40, tableY, doc.page.width - 80, 24).fill('#312E81');
      doc.fillColor('#FFFFFF').fontSize(9).font('Helvetica-Bold');
      doc.text('Roll No', 48, tableY + 7);
      doc.text('Student Name', 125, tableY + 7);
      doc.text('Section', 260, tableY + 7);
      doc.text('Present', 320, tableY + 7);
      doc.text('Absent', 375, tableY + 7);
      doc.text('Percent', 430, tableY + 7);
      doc.text('Status', 485, tableY + 7);

      // Table Rows
      tableY += 24;
      doc.font('Helvetica').fontSize(9);

      rows.forEach((r, idx) => {
        // Page break if near bottom
        if (tableY > doc.page.height - 60) {
          doc.addPage();
          tableY = 40;
          doc.rect(40, tableY, doc.page.width - 80, 24).fill('#312E81');
          doc.fillColor('#FFFFFF').fontSize(9).font('Helvetica-Bold');
          doc.text('Roll No', 48, tableY + 7);
          doc.text('Student Name', 125, tableY + 7);
          doc.text('Section', 260, tableY + 7);
          doc.text('Present', 320, tableY + 7);
          doc.text('Absent', 375, tableY + 7);
          doc.text('Percent', 430, tableY + 7);
          doc.text('Status', 485, tableY + 7);
          tableY += 24;
          doc.font('Helvetica').fontSize(9);
        }

        const bg = idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
        doc.rect(40, tableY, doc.page.width - 80, 20).fill(bg);

        doc.fillColor('#334155');
        doc.text(String(r.rollNo || 'N/A').slice(0, 14), 48, tableY + 5);
        doc.text(String(r.name || '').slice(0, 22), 125, tableY + 5);
        doc.text(String(r.section || 'N/A'), 260, tableY + 5);
        doc.text(String(r.presentCount || 0), 320, tableY + 5);
        doc.text(String(r.absentCount || 0), 375, tableY + 5);

        const status = (r.status || r.riskLevel || '').toLowerCase();
        if (status === 'critical') {
          doc.fillColor('#DC2626').font('Helvetica-Bold');
        } else if (status === 'warning') {
          doc.fillColor('#D97706').font('Helvetica-Bold');
        } else {
          doc.fillColor('#16A34A');
        }
        doc.text(`${r.percentage || 0}%`, 430, tableY + 5);
        doc.text(status.toUpperCase(), 485, tableY + 5);

        doc.font('Helvetica').fillColor('#334155');
        tableY += 20;
      });

      // Footer
      const totalPages = doc.bufferedPageRange().count;
      for (let i = 0; i < totalPages; i++) {
        doc.switchToPage(i);
        doc.fontSize(8).fillColor('#94A3B8').text(
          `AttendEase Analytics Engine  •  Page ${i + 1} of ${totalPages}`,
          40,
          doc.page.height - 30,
          { align: 'center', width: doc.page.width - 80 }
        );
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * ============================================================================
 * FEE REPORTS (EXCEL & PDF)
 * ============================================================================
 */

/**
 * Generate Fee Collection & Dues Excel Workbook
 */
async function generateFeeExcel({ fees = [], summary = {}, tenantName = 'AttendEase' }) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'AttendEase Fee System';
  const worksheet = workbook.addWorksheet('Fee Report');

  // Title
  worksheet.mergeCells('A1:I1');
  const title = worksheet.getCell('A1');
  title.value = `${tenantName} - Fee Status Report`;
  title.font = { size: 16, bold: true, color: { argb: 'FFFFFFFF' } };
  title.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0D9488' } }; // Teal-600
  title.alignment = { vertical: 'middle', horizontal: 'center' };
  worksheet.getRow(1).height = 36;

  worksheet.addRow([]);
  const headers = [
    'Student Name',
    'Roll No',
    'Section',
    'Fee Type',
    'Total Amount (INR)',
    'Paid Amount (INR)',
    'Due Amount (INR)',
    'Status',
    'Due Date',
  ];
  const hRow = worksheet.addRow(headers);
  hRow.height = 24;
  hRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF134E4A' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  });

  let totalBilled = 0;
  let totalCollected = 0;
  let totalPending = 0;

  fees.forEach((f) => {
    const student = f.studentId || {};
    const amount = Number(f.amount || 0);
    const paid = Number(f.paidAmount || 0);
    const due = Math.max(0, amount - paid);

    totalBilled += amount;
    totalCollected += paid;
    totalPending += due;

    const row = worksheet.addRow([
      student.name || 'N/A',
      student.rollNo || 'N/A',
      f.section || student.section || 'N/A',
      (f.feeType || 'tuition').toUpperCase(),
      amount,
      paid,
      due,
      (f.status || 'pending').toUpperCase(),
      f.dueDate ? new Date(f.dueDate).toLocaleDateString() : 'N/A',
    ]);

    row.height = 20;
    [2, 3, 4, 8, 9].forEach((idx) => {
      row.getCell(idx).alignment = { vertical: 'middle', horizontal: 'center' };
    });
    [5, 6, 7].forEach((idx) => {
      row.getCell(idx).alignment = { vertical: 'middle', horizontal: 'right' };
      row.getCell(idx).numFmt = '#,##0.00';
    });
  });

  // Summary Row
  const sumRow = worksheet.addRow([
    'TOTALS', '', '', '', totalBilled, totalCollected, totalPending, '', ''
  ]);
  sumRow.font = { bold: true };
  sumRow.height = 24;
  [5, 6, 7].forEach((idx) => {
    sumRow.getCell(idx).numFmt = '#,##0.00';
    sumRow.getCell(idx).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF0FDFA' } };
  });

  worksheet.columns = [
    { width: 24 }, // Student Name
    { width: 14 }, // Roll No
    { width: 12 }, // Section
    { width: 14 }, // Fee Type
    { width: 18 }, // Total
    { width: 18 }, // Paid
    { width: 18 }, // Due
    { width: 14 }, // Status
    { width: 14 }, // Due Date
  ];

  return workbook.xlsx.writeBuffer();
}

/**
 * Generate Fee Collection & Dues PDF Document
 */
function generateFeePdf({ fees = [], summary = {}, tenantName = 'AttendEase' }) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ margin: 40, size: 'A4' });
      const buffers = [];

      doc.on('data', buffers.push.bind(buffers));
      doc.on('end', () => resolve(Buffer.concat(buffers)));

      // Banner
      doc.rect(0, 0, doc.page.width, 65).fill('#0D9488');
      doc.fillColor('#FFFFFF').fontSize(20).text(tenantName, 40, 18);
      doc.fontSize(11).text('Institutional Fee Collection & Dues Report', 40, 42);

      let tableY = 90;
      doc.rect(40, tableY, doc.page.width - 80, 22).fill('#134E4A');
      doc.fillColor('#FFFFFF').fontSize(9).font('Helvetica-Bold');
      doc.text('Student Name', 48, tableY + 6);
      doc.text('Roll No', 160, tableY + 6);
      doc.text('Type', 230, tableY + 6);
      doc.text('Amount (INR)', 300, tableY + 6);
      doc.text('Paid (INR)', 380, tableY + 6);
      doc.text('Status', 460, tableY + 6);

      tableY += 22;
      doc.font('Helvetica').fontSize(9);

      let totalAmount = 0;
      let totalPaid = 0;

      fees.forEach((f, idx) => {
        if (tableY > doc.page.height - 60) {
          doc.addPage();
          tableY = 40;
          doc.rect(40, tableY, doc.page.width - 80, 22).fill('#134E4A');
          doc.fillColor('#FFFFFF').fontSize(9).font('Helvetica-Bold');
          doc.text('Student Name', 48, tableY + 6);
          doc.text('Roll No', 160, tableY + 6);
          doc.text('Type', 230, tableY + 6);
          doc.text('Amount (INR)', 300, tableY + 6);
          doc.text('Paid (INR)', 380, tableY + 6);
          doc.text('Status', 460, tableY + 6);
          tableY += 22;
          doc.font('Helvetica').fontSize(9);
        }

        const bg = idx % 2 === 0 ? '#FFFFFF' : '#F0FDFA';
        doc.rect(40, tableY, doc.page.width - 80, 18).fill(bg);

        const student = f.studentId || {};
        const amount = Number(f.amount || 0);
        const paid = Number(f.paidAmount || 0);
        totalAmount += amount;
        totalPaid += paid;

        doc.fillColor('#334155');
        doc.text(String(student.name || 'N/A').slice(0, 20), 48, tableY + 4);
        doc.text(String(student.rollNo || 'N/A').slice(0, 12), 160, tableY + 4);
        doc.text(String(f.feeType || 'tuition').toUpperCase(), 230, tableY + 4);
        doc.text(amount.toLocaleString('en-IN'), 300, tableY + 4);
        doc.text(paid.toLocaleString('en-IN'), 380, tableY + 4);

        const status = (f.status || 'pending').toUpperCase();
        if (status === 'PAID') doc.fillColor('#16A34A');
        else if (status === 'OVERDUE') doc.fillColor('#DC2626');
        else doc.fillColor('#D97706');
        doc.text(status, 460, tableY + 4);

        tableY += 18;
      });

      // Totals
      doc.rect(40, tableY, doc.page.width - 80, 22).fill('#CCFBF1');
      doc.fillColor('#115E59').font('Helvetica-Bold');
      doc.text('TOTALS', 48, tableY + 6);
      doc.text(`Billed: Rs. ${totalAmount.toLocaleString('en-IN')}`, 260, tableY + 6);
      doc.text(`Collected: Rs. ${totalPaid.toLocaleString('en-IN')}`, 410, tableY + 6);

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * ============================================================================
 * STUDENT DIRECTORY (EXCEL & PDF)
 * ============================================================================
 */
async function generateStudentDirectoryExcel({ students = [], tenantName = 'AttendEase' }) {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Students Directory');

  worksheet.mergeCells('A1:G1');
  const title = worksheet.getCell('A1');
  title.value = `${tenantName} - Enrolled Students Directory`;
  title.font = { size: 16, bold: true, color: { argb: 'FFFFFFFF' } };
  title.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2563EB' } };
  title.alignment = { vertical: 'middle', horizontal: 'center' };
  worksheet.getRow(1).height = 36;

  worksheet.addRow([]);
  const headers = ['Roll No', 'Full Name', 'Email', 'Section', 'Course / Program', 'Semester', 'Status'];
  const hRow = worksheet.addRow(headers);
  hRow.height = 24;
  hRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E40AF' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  });

  students.forEach((s) => {
    const row = worksheet.addRow([
      s.rollNo || 'N/A',
      s.name,
      s.email,
      s.section || 'N/A',
      s.courseName || s.branch || 'N/A',
      s.semester || 1,
      (s.academicStatus || 'active').toUpperCase(),
    ]);
    row.height = 20;
    [1, 4, 6, 7].forEach((col) => {
      row.getCell(col).alignment = { vertical: 'middle', horizontal: 'center' };
    });
  });

  worksheet.columns = [
    { width: 14 },
    { width: 26 },
    { width: 28 },
    { width: 12 },
    { width: 24 },
    { width: 12 },
    { width: 14 },
  ];

  return workbook.xlsx.writeBuffer();
}

module.exports = {
  generateAttendanceExcel,
  generateAttendancePdf,
  generateFeeExcel,
  generateFeePdf,
  generateStudentDirectoryExcel,
};
