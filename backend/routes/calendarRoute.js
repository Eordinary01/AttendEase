const express = require("express");
const calendarRoute = express.Router();
const { authenticateToken, adminAuth } = require("../middleware/auth");
const { featureGuard } = require("../middleware/featureGuard");
const calendarController = require("../controllers/calendarController");
const Calendar = require("../models/Calendar");
const { generateIcalFeed } = require("../services/icalService");

// Public within tenant (Students, Teachers, Parents, Admins can view)
calendarRoute.get("/", authenticateToken, featureGuard("calendar"), calendarController.getCalendar);

// iCalendar RFC 5545 export feed
calendarRoute.get("/ical", authenticateToken, featureGuard("calendar"), async (req, res) => {
  try {
    const tenantId = req.user?.tenantId || req.tenantId;
    const events = await Calendar.find({ tenantId }).lean();
    const icalData = generateIcalFeed(events, {
      calendarName: `${req.tenant?.name || 'AttendEase'} Academic Calendar`,
    });
    res.setHeader("Content-Type", "text/calendar; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="academic-calendar.ics"');
    return res.send(icalData);
  } catch (err) {
    return res.status(500).json({ success: false, message: "Failed to generate iCal feed" });
  }
});

// Admin-only management endpoints
calendarRoute.post("/", authenticateToken, adminAuth, featureGuard("calendar"), calendarController.createCalendar);
calendarRoute.post("/bulk", authenticateToken, adminAuth, featureGuard("calendar"), calendarController.bulkCreateCalendar);
calendarRoute.put("/:id", authenticateToken, adminAuth, featureGuard("calendar"), calendarController.updateCalendar);
calendarRoute.delete("/:id", authenticateToken, adminAuth, featureGuard("calendar"), calendarController.deleteCalendar);

module.exports = calendarRoute;