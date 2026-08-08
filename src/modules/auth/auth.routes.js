const { Router } = require('express');
const rateLimit = require('express-rate-limit');
const { validate } = require('../../middleware/validate');
const { registerSchema, loginSchema, refreshSchema } = require('./auth.schema');
const controller = require('./auth.controller');

const router = Router();

// Stricter limiter on login to slow down credential-stuffing attempts.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many login attempts, try again later' } },
});

router.post('/register', validate(registerSchema), controller.register);
router.post('/login', loginLimiter, validate(loginSchema), controller.login);
router.post('/refresh', validate(refreshSchema), controller.refresh);
router.post('/logout', validate(refreshSchema), controller.logout);

module.exports = router;
