/**
 * Certificate Generation Service
 * Generates official graduation and course completion certificates in vector PDF format
 * using PDFKit with ornamental framing, institutional typography, and cryptographic verification hash.
 */

const PDFDocument = require('pdfkit');
const crypto = require('crypto');

/**
 * Generate Certificate PDF as a Buffer
 *
 * @param {Object} student - Student User document or object
 * @param {Object} [options]
 * @param {string} [options.institutionName]
 * @param {string} [options.courseName]
 * @param {Date|string} [options.completionDate]
 * @param {string} [options.signerTitle='Registrar & Dean of Academic Affairs']
 * @returns {Promise<Buffer>}
 */
const generateCertificatePdf = (student, options = {}) => {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        layout: 'landscape',
        size: 'A4',
        margin: 40,
        info: {
          Title: `Certificate - ${student.name || 'Student'}`,
          Author: 'AttendEase Academic System',
        },
      });

      const buffers = [];
      doc.on('data', buffers.push.bind(buffers));
      doc.on('end', () => resolve(Buffer.concat(buffers)));
      doc.on('error', (err) => reject(err));

      const width = 841.89;
      const height = 595.28;

      const primaryNavy = '#1e3a8a';
      const goldAccent = '#b45309';
      const textMuted = '#475569';
      const textDark = '#0f172a';

      // 1. Double Ornamental Borders
      doc
        .lineWidth(3)
        .strokeColor(primaryNavy)
        .rect(30, 30, width - 60, height - 60)
        .stroke();

      doc
        .lineWidth(1)
        .strokeColor(goldAccent)
        .rect(36, 36, width - 72, height - 72)
        .stroke();

      // Corner Cornerstones
      const cornerSize = 14;
      const drawCorner = (x, y) => {
        doc.rect(x, y, cornerSize, cornerSize).fill(primaryNavy);
        doc.rect(x + 2, y + 2, cornerSize - 4, cornerSize - 4).strokeColor(goldAccent).stroke();
      };
      drawCorner(32, 32);
      drawCorner(width - 32 - cornerSize, 32);
      drawCorner(32, height - 32 - cornerSize);
      drawCorner(width - 32 - cornerSize, height - 32 - cornerSize);

      // 2. Institution Header
      const instName = options.institutionName || 'INSTITUTE OF HIGHER EDUCATION & TECHNOLOGY';
      doc
        .fontSize(16)
        .font('Helvetica-Bold')
        .fillColor(primaryNavy)
        .text(instName.toUpperCase(), 0, 75, { align: 'center', width });

      doc
        .fontSize(9)
        .font('Helvetica')
        .fillColor(goldAccent)
        .text('ACCREDITED INSTITUTIONAL ERP VERIFIED RECORD', 0, 100, { align: 'center', width });

      // 3. Certificate Title
      doc
        .fontSize(28)
        .font('Helvetica-Bold')
        .fillColor(textDark)
        .text('CERTIFICATE OF COMPLETION', 0, 140, { align: 'center', width });

      doc
        .fontSize(12)
        .font('Helvetica')
        .fillColor(textMuted)
        .text('This is to certify that', 0, 190, { align: 'center', width });

      // 4. Recipient Name
      const studentName = (student.name || 'Graduating Student').toUpperCase();
      doc
        .fontSize(26)
        .font('Helvetica-Bold')
        .fillColor(primaryNavy)
        .text(studentName, 0, 220, { align: 'center', width });

      // Name underline
      doc
        .moveTo(width / 2 - 180, 255)
        .lineTo(width / 2 + 180, 255)
        .strokeColor(goldAccent)
        .lineWidth(1.5)
        .stroke();

      // Roll Number / Academic Details
      const rollNo = student.rollNo || student.enrollmentNumber || 'N/A';
      const course = options.courseName || student.courseName || 'Bachelor of Technology';
      const compDate = options.completionDate ? new Date(options.completionDate) : new Date();
      const dateFormatted = compDate.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

      doc
        .fontSize(12)
        .font('Helvetica')
        .fillColor(textDark)
        .text(
          `bearing Roll No. ${rollNo}, has satisfactorily fulfilled all prescribed academic curriculum and statutory attendance requirements for the degree program of`,
          100,
          275,
          { align: 'center', width: width - 200, lineGap: 4 }
        );

      doc
        .fontSize(16)
        .font('Helvetica-Bold')
        .fillColor(goldAccent)
        .text(course, 0, 325, { align: 'center', width });

      doc
        .fontSize(11)
        .font('Helvetica')
        .fillColor(textMuted)
        .text(`Awarded on this day, ${dateFormatted}`, 0, 360, { align: 'center', width });

      // 5. Verification Hash & Seal
      const verificationPayload = `${student._id}_${rollNo}_${compDate.getTime()}`;
      const certHash = crypto.createHash('sha256').update(verificationPayload).digest('hex').substring(0, 24).toUpperCase();

      doc
        .roundedRect(width / 2 - 120, 400, 240, 26, 4)
        .fill('#f1f5f9');

      doc
        .fontSize(9)
        .font('Helvetica-Bold')
        .fillColor(primaryNavy)
        .text(`VERIFICATION HASH: ${certHash}`, 0, 408, { align: 'center', width });

      // 6. Signature Blocks
      const sigY = 475;

      // Left Signature: Academic Dean
      doc
        .moveTo(120, sigY)
        .lineTo(280, sigY)
        .strokeColor(textMuted)
        .lineWidth(1)
        .stroke();

      doc
        .fontSize(10)
        .font('Helvetica-Bold')
        .fillColor(textDark)
        .text(options.signerTitle || 'Dean of Academic Affairs', 100, sigY + 8, { width: 200, align: 'center' });

      // Right Signature: Chancellor / Vice-Chancellor
      doc
        .moveTo(width - 280, sigY)
        .lineTo(width - 120, sigY)
        .strokeColor(textMuted)
        .lineWidth(1)
        .stroke();

      doc
        .fontSize(10)
        .font('Helvetica-Bold')
        .fillColor(textDark)
        .text('Controller of Examinations', width - 300, sigY + 8, { width: 200, align: 'center' });

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
};

module.exports = {
  generateCertificatePdf,
};
