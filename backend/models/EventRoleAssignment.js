const mongoose = require('mongoose');

const eventRoleAssignmentSchema = new mongoose.Schema(
  {
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tenant',
      required: true,
      index: true,
    },
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    // Dynamic non-hardcoded role name
    roleName: {
      type: String,
      required: true,
      trim: true,
    },
    permissions: [
      {
        type: String,
        enum: [
          'events:manage',         // Edit/cancel event metadata
          'events:manage_roles',   // Delegate further sub-roles to users for this event
          'events:scan_entry',     // Perform entry check-in
          'events:scan_exit',      // Perform exit check-out
          'events:view_roster',    // View live registrations and attendance list
          'events:waive',          // Manual override / early departure authorization
        ],
      },
    ],
    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

// A user can have one role assignment document per event (with multiple permissions)
eventRoleAssignmentSchema.index({ eventId: 1, userId: 1 }, { unique: true });
eventRoleAssignmentSchema.index({ tenantId: 1, userId: 1 });

module.exports = mongoose.model('EventRoleAssignment', eventRoleAssignmentSchema);

