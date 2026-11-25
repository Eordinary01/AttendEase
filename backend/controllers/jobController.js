const JobTracker = require('../utils/jobTracker');
const logger = require('../utils/logger');

exports.getActiveJobs = async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    const userId = req.user?._id;

    if (!tenantId) {
      return res.status(200).json({ success: true, count: 0, data: [] });
    }

    const jobs = await JobTracker.getActiveJobs(tenantId, userId);
    return res.status(200).json({
      success: true,
      count: jobs.length,
      data: jobs,
    });
  } catch (err) {
    logger.error('Error in getActiveJobs', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to retrieve active jobs' });
  }
};

exports.getJobById = async (req, res) => {
  try {
    const tenantId = req.tenantId || req.user?.tenantId;
    const { jobId } = req.params;

    const job = await JobTracker.getJob(jobId, tenantId);
    if (!job) {
      return res.status(404).json({ success: false, message: 'Job not found' });
    }

    return res.status(200).json({
      success: true,
      data: job,
    });
  } catch (err) {
    logger.error('Error in getJobById', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to retrieve job details' });
  }
};

exports.cancelJob = async (req, res) => {
  try {
    const { jobId } = req.params;
    await JobTracker.failJob(jobId, { error: 'Cancelled by user', message: 'Job cancelled by user' });
    return res.status(200).json({ success: true, message: 'Job cancelled successfully' });
  } catch (err) {
    logger.error('Error in cancelJob', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to cancel job' });
  }
};
