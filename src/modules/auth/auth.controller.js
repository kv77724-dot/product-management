'use strict';

const asyncHandler = require('../../utils/asyncHandler');
const { sendSuccess } = require('../../utils/ApiResponse');
const authService = require('./auth.service');

const authController = {
  signup: asyncHandler(async (req, res) => {
    const result = await authService.signup(req.body);
    sendSuccess(res, { statusCode: 201, message: 'Account created', data: result });
  }),

  login: asyncHandler(async (req, res) => {
    const result = await authService.login(req.body);
    sendSuccess(res, { message: 'Login successful', data: result });
  }),

  // JWT is stateless — logout is a client-side concern (drop the token).
  // We acknowledge it so clients can clear local state uniformly.
  logout: asyncHandler(async (_req, res) => {
    sendSuccess(res, { message: 'Logged out. Discard the access token on the client.' });
  }),

  me: asyncHandler(async (req, res) => {
    sendSuccess(res, { message: 'Current user', data: { user: req.user } });
  }),
};

module.exports = authController;
