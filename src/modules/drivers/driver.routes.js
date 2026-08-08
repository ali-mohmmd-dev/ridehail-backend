const { Router } = require('express');
const { requireAuth, requireRole } = require('../../middleware/auth');
const { validate } = require('../../middleware/validate');
const { onboardSchema, statusSchema, locationSchema } = require('./driver.schema');
const controller = require('./driver.controller');

const router = Router();

// Every route here is for an authenticated driver acting on their own profile.
router.use(requireAuth, requireRole('DRIVER'));

router.get('/me', controller.getMe);
router.post('/onboard', validate(onboardSchema), controller.onboard);
router.patch('/status', validate(statusSchema), controller.setStatus);
router.post('/location', validate(locationSchema), controller.updateLocation);

module.exports = router;
