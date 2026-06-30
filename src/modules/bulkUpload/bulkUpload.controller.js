'use strict';

const asyncHandler = require('../../utils/asyncHandler');
const { sendSuccess } = require('../../utils/ApiResponse');
const bulkUploadService = require('./bulkUpload.service');

const bulkUploadController = {
  upload: asyncHandler(async (req, res) => {
    const result = await bulkUploadService.createUpload(req.file, req.user.id);
    sendSuccess(res, {
      statusCode: 202, // Accepted — processing continues in the background
      message: 'File accepted. Processing started. Poll the status endpoint with uploadId.',
      data: result,
    });
  }),

  status: asyncHandler(async (req, res) => {
    const status = await bulkUploadService.getStatus(req.params.id, req.user.id);
    sendSuccess(res, { message: 'Upload status', data: status });
  }),

  failedItems: asyncHandler(async (req, res) => {
    const { items, meta } = await bulkUploadService.listFailedItems(
      req.params.id,
      req.user.id,
      req.query
    );
    sendSuccess(res, { message: 'Failed rows', data: items, meta });
  }),
};

module.exports = bulkUploadController;
