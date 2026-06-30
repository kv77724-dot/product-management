'use strict';

const { z } = require('zod');

const credentials = {
  email: z.string().trim().toLowerCase().email('A valid email is required'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
};

const signupSchema = { body: z.object(credentials).strict() };
const loginSchema = { body: z.object(credentials).strict() };

module.exports = { signupSchema, loginSchema };
