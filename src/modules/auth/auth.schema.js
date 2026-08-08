const { z } = require('zod');

const registerSchema = z.object({
  phone: z.string().min(8).max(20),
  email: z.string().email().optional(),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  fullName: z.string().min(2).max(100),
  role: z.enum(['RIDER', 'DRIVER']).default('RIDER'),
});

const loginSchema = z.object({
  phone: z.string().min(8).max(20),
  password: z.string().min(1),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(10),
});

module.exports = { registerSchema, loginSchema, refreshSchema };
