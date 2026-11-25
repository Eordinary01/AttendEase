const reportBuilder = require('../services/reportBuilder');

describe('H3: Consolidated Reporting Engine', () => {
  const mockStudents = [
    {
      rollNo: 'CS001',
      name: 'Ada Lovelace',
      section: 'A',
      email: 'ada@example.com',
      totalClasses: 40,
      presentCount: 38,
      absentCount: 2,
      leaveCount: 0,
      percentage: 95.0,
      status: 'good',
    },
    {
      rollNo: 'CS002',
      name: 'Alan Turing',
      section: 'A',
      email: 'alan@example.com',
      totalClasses: 40,
      presentCount: 24,
      absentCount: 16,
      leaveCount: 0,
      percentage: 60.0,
      status: 'critical',
    },
  ];

  const mockSummary = {
    totalStudents: 2,
    totalClasses: 80,
    totalPresent: 62,
    goodCount: 1,
    warningCount: 0,
    criticalCount: 1,
    averageAttendance: 77.5,
  };

  test('1. generateAttendanceExcel generates a valid XLSX buffer', async () => {
    const buffer = await reportBuilder.generateAttendanceExcel({
      rows: mockStudents,
      summary: mockSummary,
      tenantName: 'University of Science',
    });

    expect(Buffer.isBuffer(buffer)).toBe(true);
    expect(buffer.length).toBeGreaterThan(1000);
    // XLSX files are zip archives starting with 'PK' (0x50, 0x4B)
    expect(buffer[0]).toBe(0x50);
    expect(buffer[1]).toBe(0x4b);
  });

  test('2. generateAttendancePdf generates a valid PDF buffer', async () => {
    const buffer = await reportBuilder.generateAttendancePdf({
      rows: mockStudents,
      summary: mockSummary,
      tenantName: 'University of Science',
    });

    expect(Buffer.isBuffer(buffer)).toBe(true);
    expect(buffer.length).toBeGreaterThan(1000);
    // PDF files start with '%PDF-'
    const pdfHeader = buffer.slice(0, 5).toString('ascii');
    expect(pdfHeader).toBe('%PDF-');
  });

  test('3. generateFeeExcel and generateFeePdf generate valid fee export buffers', async () => {
    const mockFees = [
      {
        studentId: { name: 'Ada Lovelace', rollNo: 'CS001', section: 'A' },
        feeType: 'tuition',
        amount: 50000,
        paidAmount: 50000,
        status: 'paid',
        dueDate: new Date(),
      },
      {
        studentId: { name: 'Alan Turing', rollNo: 'CS002', section: 'A' },
        feeType: 'tuition',
        amount: 50000,
        paidAmount: 20000,
        status: 'partial',
        dueDate: new Date(),
      },
    ];

    const xlsxBuffer = await reportBuilder.generateFeeExcel({
      fees: mockFees,
      tenantName: 'University of Science',
    });
    expect(Buffer.isBuffer(xlsxBuffer)).toBe(true);
    expect(xlsxBuffer[0]).toBe(0x50);
    expect(xlsxBuffer[1]).toBe(0x4b);

    const pdfBuffer = await reportBuilder.generateFeePdf({
      fees: mockFees,
      tenantName: 'University of Science',
    });
    expect(Buffer.isBuffer(pdfBuffer)).toBe(true);
    expect(pdfBuffer.slice(0, 5).toString('ascii')).toBe('%PDF-');
  });

  test('4. generateStudentDirectoryExcel generates a valid student directory buffer', async () => {
    const students = [
      {
        rollNo: 'ST01',
        name: 'Grace Hopper',
        email: 'grace@example.com',
        section: 'B',
        courseName: 'B.Tech CS',
        semester: 3,
        academicStatus: 'active',
      },
    ];

    const buffer = await reportBuilder.generateStudentDirectoryExcel({
      students,
      tenantName: 'University of Science',
    });

    expect(Buffer.isBuffer(buffer)).toBe(true);
    expect(buffer[0]).toBe(0x50);
    expect(buffer[1]).toBe(0x4b);
  });
});
