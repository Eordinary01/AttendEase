/**
 * Billing PDF Generator
 * Uses PDFKit to generate crisp, institutional-grade invoice PDFs with line items,
 * tax calculation breakdowns, Razorpay transaction stamps, and payment receipts.
 */

const PDFDocument = require('pdfkit');

/**
 * Generate Invoice PDF as a Buffer
 *
 * @param {Object} invoice - Invoice Mongoose document or plain object
 * @param {Object} tenant - Tenant document or plain object
 * @returns {Promise<Buffer>}
 */
const generateInvoicePdf = (invoice, tenant = {}) => {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        margin: 50,
        size: 'A4',
        info: {
          Title: `Invoice ${invoice.invoiceNumber || 'INV'}`,
          Author: 'AttendEase ERP Billing',
        },
      });

      const buffers = [];
      doc.on('data', buffers.push.bind(buffers));
      doc.on('end', () => resolve(Buffer.concat(buffers)));
      doc.on('error', (err) => reject(err));

      // Color Palette
      const primaryColor = '#4f46e5';
      const secondaryColor = '#312e81';
      const textMuted = '#64748b';
      const textDark = '#0f172a';
      const borderColor = '#e2e8f0';

      // 1. Header Banner & Branding
      doc
        .rect(0, 0, 595.28, 8)
        .fill(primaryColor);

      doc
        .fontSize(22)
        .font('Helvetica-Bold')
        .fillColor(primaryColor)
        .text('ATTENDEASE', 50, 45);

      doc
        .fontSize(9)
        .font('Helvetica')
        .fillColor(textMuted)
        .text('Institutional ERP & Automated Attendance Cloud', 50, 70);

      // Invoice Title & Status
      doc
        .fontSize(20)
        .font('Helvetica-Bold')
        .fillColor(textDark)
        .text('TAX INVOICE', 400, 45, { align: 'right' });

      const isPaid = (invoice.status || '').toLowerCase() === 'paid';
      const statusColor = isPaid ? '#15803d' : '#b45309';
      const statusBg = isPaid ? '#dcfce7' : '#fef3c7';

      doc
        .roundedRect(495, 72, 50, 16, 4)
        .fill(statusBg);

      doc
        .fontSize(9)
        .font('Helvetica-Bold')
        .fillColor(statusColor)
        .text(isPaid ? 'PAID' : 'PENDING', 495, 76, { width: 50, align: 'center' });

      // Divider
      doc
        .moveTo(50, 100)
        .lineTo(545, 100)
        .strokeColor(borderColor)
        .lineWidth(1)
        .stroke();

      // 2. Tenant & Invoice Meta Columns
      const startMetaY = 115;

      // Left Column: Billed To
      doc
        .fontSize(10)
        .font('Helvetica-Bold')
        .fillColor(secondaryColor)
        .text('BILLED TO:', 50, startMetaY);

      doc
        .fontSize(11)
        .font('Helvetica-Bold')
        .fillColor(textDark)
        .text(tenant.name || tenant.branding?.institutionName || 'Educational Institution', 50, startMetaY + 15);

      doc
        .fontSize(9)
        .font('Helvetica')
        .fillColor(textMuted)
        .text(`Campus Code: ${tenant.code || tenant.subdomain?.toUpperCase() || 'CAMPUS'}`, 50, startMetaY + 30)
        .text(`Contact Email: ${tenant.contact?.email || 'admin@institution.edu'}`, 50, startMetaY + 43);

      if (tenant.contact?.phone) {
        doc.text(`Phone: ${tenant.contact.phone}`, 50, startMetaY + 56);
      }

      // Right Column: Invoice Attributes
      const rightColX = 350;
      doc
        .fontSize(10)
        .font('Helvetica-Bold')
        .fillColor(secondaryColor)
        .text('INVOICE DETAILS:', rightColX, startMetaY);

      const invNum = invoice.invoiceNumber || 'INV-2026-0001';
      const invDate = invoice.createdAt ? new Date(invoice.createdAt).toLocaleDateString('en-IN') : new Date().toLocaleDateString('en-IN');
      const paidDate = invoice.paidAt ? new Date(invoice.paidAt).toLocaleDateString('en-IN') : '—';

      doc
        .fontSize(9)
        .font('Helvetica')
        .fillColor(textMuted)
        .text('Invoice Number:', rightColX, startMetaY + 15)
        .text('Issue Date:', rightColX, startMetaY + 28)
        .text('Payment Date:', rightColX, startMetaY + 41)
        .text('Currency:', rightColX, startMetaY + 54);

      doc
        .font('Helvetica-Bold')
        .fillColor(textDark)
        .text(invNum, rightColX + 85, startMetaY + 15)
        .text(invDate, rightColX + 85, startMetaY + 28)
        .text(paidDate, rightColX + 85, startMetaY + 41)
        .text(invoice.currency || 'INR', rightColX + 85, startMetaY + 54);

      // 3. Line Items Table
      const tableTopY = 205;

      // Table Header Row
      doc
        .rect(50, tableTopY, 495, 24)
        .fill('#f8fafc');

      doc
        .fontSize(9)
        .font('Helvetica-Bold')
        .fillColor(secondaryColor)
        .text('DESCRIPTION', 60, tableTopY + 7)
        .text('QTY', 340, tableTopY + 7, { width: 30, align: 'center' })
        .text('UNIT PRICE', 380, tableTopY + 7, { width: 70, align: 'right' })
        .text('AMOUNT', 465, tableTopY + 7, { width: 70, align: 'right' });

      // Table Rows
      let currentY = tableTopY + 26;
      const items = Array.isArray(invoice.items) && invoice.items.length > 0
        ? invoice.items
        : [
            {
              description: `AttendEase Subscription (${invoice.plan || 'Standard'} Tier)`,
              quantity: 1,
              amount: invoice.amount || 0,
            },
          ];

      items.forEach((item, index) => {
        const qty = item.quantity || 1;
        const unitPrice = item.amount ? (item.amount / qty).toFixed(2) : '0.00';
        const total = (item.amount || 0).toFixed(2);

        doc
          .rect(50, currentY, 495, 24)
          .fill(index % 2 === 0 ? '#ffffff' : '#fcfcfd');

        doc
          .fontSize(9)
          .font('Helvetica')
          .fillColor(textDark)
          .text(item.description || 'Subscription charge', 60, currentY + 6, { width: 270 })
          .text(String(qty), 340, currentY + 6, { width: 30, align: 'center' })
          .text(`₹${unitPrice}`, 380, currentY + 6, { width: 70, align: 'right' })
          .font('Helvetica-Bold')
          .text(`₹${total}`, 465, currentY + 6, { width: 70, align: 'right' });

        currentY += 24;
      });

      // Table Bottom Border
      doc
        .moveTo(50, currentY)
        .lineTo(545, currentY)
        .strokeColor(borderColor)
        .lineWidth(1)
        .stroke();

      // 4. Financial Calculations Summary Box
      currentY += 15;
      const subtotal = Number(invoice.amount || 0);
      const taxRate = 0.18; // 18% GST standard
      const taxAmount = Number((subtotal * (taxRate / (1 + taxRate))).toFixed(2));
      const netAmount = Number((subtotal - taxAmount).toFixed(2));

      const summaryX = 350;
      doc
        .fontSize(9)
        .font('Helvetica')
        .fillColor(textMuted)
        .text('Taxable Amount:', summaryX, currentY)
        .text('IGST (18%):', summaryX, currentY + 16)
        .font('Helvetica-Bold')
        .fillColor(textDark)
        .text(`₹${netAmount.toFixed(2)}`, summaryX + 115, currentY, { width: 70, align: 'right' })
        .text(`₹${taxAmount.toFixed(2)}`, summaryX + 115, currentY + 16, { width: 70, align: 'right' });

      // Total Box
      currentY += 36;
      doc
        .rect(summaryX - 10, currentY - 5, 205, 30)
        .fill('#f1f5f9');

      doc
        .fontSize(11)
        .font('Helvetica-Bold')
        .fillColor(primaryColor)
        .text('TOTAL AMOUNT:', summaryX, currentY + 4)
        .text(`₹${subtotal.toFixed(2)}`, summaryX + 105, currentY + 4, { width: 80, align: 'right' });

      // 5. Payment Transaction Details
      const paymentBoxY = currentY + 50;
      doc
        .roundedRect(50, paymentBoxY, 495, 45, 6)
        .fill('#f8fafc');

      doc
        .fontSize(9)
        .font('Helvetica-Bold')
        .fillColor(secondaryColor)
        .text('PAYMENT RECEIPT RECORD', 65, paymentBoxY + 10);

      const razorpayId = invoice.razorpayPaymentIntentId || invoice.razorpayInvoiceId || 'N/A';
      doc
        .fontSize(8)
        .font('Helvetica')
        .fillColor(textMuted)
        .text(`Transaction Reference: ${razorpayId}`, 65, paymentBoxY + 25)
        .text(`Billing Mode: Razorpay Automated Subscription`, 320, paymentBoxY + 25);

      // 6. Footer Notes
      doc
        .fontSize(8)
        .font('Helvetica')
        .fillColor('#94a3b8')
        .text(
          'This is an electronically generated statutory invoice. No physical signature is required. For inquiries, contact support@attendease.com.',
          50,
          740,
          { align: 'center', width: 495 }
        );

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
};

module.exports = {
  generateInvoicePdf,
};
