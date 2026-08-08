const { Router } = require('express');
const { requireAuth, requireRole } = require('../../middleware/auth');
const { validate } = require('../../middleware/validate');
const {
  requestTripSchema,
  editTripSchema,
  startTripSchema,
  rateTripSchema,
  nearbyQuerySchema,
} = require('./trip.schema');
const controller = require('./trip.controller');

const router = Router();

router.use(requireAuth);

router.post('/', requireRole('RIDER'), validate(requestTripSchema), controller.requestTrip);
router.get('/active', requireRole('RIDER', 'DRIVER'), controller.getActive);
router.get(
  '/nearby',
  requireRole('DRIVER'),
  validate(nearbyQuerySchema, 'query'),
  controller.listNearby
);
router.get('/', requireRole('RIDER', 'DRIVER'), controller.listMyTrips);
router.get('/:id', requireRole('RIDER', 'DRIVER'), controller.getTrip);

router.patch('/:id', requireRole('RIDER'), validate(editTripSchema), controller.edit);

router.post('/:id/accept', requireRole('DRIVER'), controller.accept);
router.post('/:id/start', requireRole('DRIVER'), validate(startTripSchema), controller.start);
router.post('/:id/complete', requireRole('DRIVER'), controller.complete);

router.post('/:id/cancel', requireRole('RIDER', 'DRIVER'), controller.cancel);
router.post('/:id/rate', requireRole('RIDER'), validate(rateTripSchema), controller.rate);

module.exports = router;
