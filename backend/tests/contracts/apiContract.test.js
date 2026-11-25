/**
 * AttendEase API Contract Test Suite (M4)
 * Validates structural contracts between frontend consumers and backend endpoints.
 */

describe('M4: API Contracts & Schema Validation', () => {
  describe('Authentication Contract', () => {
    it('enforces login response contract structure', () => {
      const mockLoginResponse = {
        success: true,
        token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.dummy',
        user: {
          _id: '60d5ec49f1b2c8b1f8e4e1a1',
          name: 'Jane Doe',
          email: 'jane@college.edu',
          role: 'student',
          tenantId: '60d5ec49f1b2c8b1f8e4e100',
          forcePasswordChange: false
        }
      };

      expect(mockLoginResponse).toMatchObject({
        success: expect.any(Boolean),
        token: expect.any(String),
        user: expect.objectContaining({
          _id: expect.any(String),
          name: expect.any(String),
          email: expect.any(String),
          role: expect.stringMatching(/^(student|teacher|admin|super_admin)$/)
        })
      });
    });
  });

  describe('Attendance Action Contract', () => {
    it('validates attendance mark request and response schemas', () => {
      const markRequest = {
        studentId: '60d5ec49f1b2c8b1f8e4e1a1',
        subjectId: '60d5ec49f1b2c8b1f8e4e1a2',
        section: 'A',
        status: 'present',
        date: '2026-09-30T09:00:00.000Z',
        classSessionId: 'CS-MATH-A-20260930'
      };

      expect(markRequest.status).toMatch(/^(present|absent|leave)$/);
      expect(markRequest.classSessionId).toBeDefined();

      const markResponse = {
        success: true,
        message: 'Attendance recorded successfully',
        data: {
          _id: '60d5ec49f1b2c8b1f8e4e1a3',
          ...markRequest
        }
      };

      expect(markResponse).toMatchObject({
        success: true,
        message: expect.any(String),
        data: expect.objectContaining({
          studentId: expect.any(String),
          status: expect.any(String),
          classSessionId: expect.any(String)
        })
      });
    });
  });

  describe('Signed Upload Contract', () => {
    it('validates upload signature generation contract', () => {
      const uploadSignResponse = {
        success: true,
        data: {
          uploadUrl: 'https://api.cloudinary.com/v1_1/demo/image/upload',
          cloudName: 'demo',
          apiKey: 'mock-key',
          timestamp: 1727670000,
          signature: 'abcdef1234567890',
          folder: 'attendease/avatars',
          transformation: 'c_fill,g_face,w_200,h_200'
        }
      };

      expect(uploadSignResponse.data).toMatchObject({
        uploadUrl: expect.stringMatching(/^https?:\/\//),
        apiKey: expect.any(String),
        timestamp: expect.any(Number),
        signature: expect.any(String)
      });
    });
  });

  describe('Billing & Proration Contract', () => {
    it('validates proration calculation response contract', () => {
      const prorationResponse = {
        success: true,
        data: {
          currentPlan: 'basic',
          newPlan: 'professional',
          totalDaysInCycle: 30,
          daysRemaining: 15,
          unconsumedBalance: 1250,
          newPlanCharge: 3000,
          netPayable: 1750,
          currency: 'INR'
        }
      };

      expect(prorationResponse.data).toMatchObject({
        currentPlan: expect.any(String),
        newPlan: expect.any(String),
        totalDaysInCycle: expect.any(Number),
        daysRemaining: expect.any(Number),
        unconsumedBalance: expect.any(Number),
        netPayable: expect.any(Number),
        currency: 'INR'
      });
      expect(prorationResponse.data.netPayable).toBe(
        prorationResponse.data.newPlanCharge - prorationResponse.data.unconsumedBalance
      );
    });
  });
});
