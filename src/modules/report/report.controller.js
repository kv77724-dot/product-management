'use strict';

const asyncHandler = require('../../utils/asyncHandler');
const reportService = require('./report.service');

const reportController = {
  // Streams CSV; do NOT wrap in the standard JSON envelope.
  products: asyncHandler(async (req, res) => {
    await reportService.streamProductReport(req.query, req, res);
  }),
};

module.exports = reportController;
