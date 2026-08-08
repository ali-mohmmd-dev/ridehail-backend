const { Router } = require('express');
const { requireAuth, requireRole } = require('../../middleware/auth');
const { validate } = require('../../middleware/validate');
const { activeVehiclesQuerySchema } = require('./vehicle.schema');
const controller = require('./vehicle.controller');

const router = Router();

router.get(
  '/active',
  requireAuth,
  requireRole('RIDER', 'DRIVER'),
  validate(activeVehiclesQuerySchema, 'query'),
  controller.getActive
);

module.exports = router;
