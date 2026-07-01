'use strict';

const asyncHandler = require('../../utils/asyncHandler');
const reportService = require('./report.service');

const reportController = {

  products: asyncHandler(async (req, res) => {
    await reportService.streamProductReport(req.query, req, res);
  }),
};

module.exports = reportController;
