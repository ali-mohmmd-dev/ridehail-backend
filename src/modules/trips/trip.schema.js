const { z } = require('zod');

const vehicleTypeEnum = z.enum(['ECONOMY', 'STANDARD', 'XL']);

const requestTripSchema = z.object({
  pickupLat: z.number().min(-90).max(90),
  pickupLng: z.number().min(-180).max(180),
  pickupAddr: z.string().max(300).optional(),
  dropoffLat: z.number().min(-90).max(90),
  dropoffLng: z.number().min(-180).max(180),
  dropoffAddr: z.string().max(300).optional(),
  vehicleType: vehicleTypeEnum,
  passengerCount: z.number().int().min(1).max(6),
});

const editTripSchema = z
  .object({
    pickupLat: z.number().min(-90).max(90).optional(),
    pickupLng: z.number().min(-180).max(180).optional(),
    pickupAddr: z.string().max(300).optional().nullable(),
    dropoffLat: z.number().min(-90).max(90).optional(),
    dropoffLng: z.number().min(-180).max(180).optional(),
    dropoffAddr: z.string().max(300).optional().nullable(),
  })
  .refine(
    (data) =>
      data.pickupLat != null ||
      data.pickupLng != null ||
      data.pickupAddr !== undefined ||
      data.dropoffLat != null ||
      data.dropoffLng != null ||
      data.dropoffAddr !== undefined,
    { message: 'At least one location field is required' }
  )
  .refine(
    (data) => (data.pickupLat == null) === (data.pickupLng == null),
    { message: 'pickupLat and pickupLng must be provided together' }
  )
  .refine(
    (data) => (data.dropoffLat == null) === (data.dropoffLng == null),
    { message: 'dropoffLat and dropoffLng must be provided together' }
  );

const startTripSchema = z.object({
  otp: z.string().regex(/^\d{4}$/, 'OTP must be a 4-digit code'),
});

const rateTripSchema = z.object({
  rating: z.number().int().min(1).max(5),
});

const nearbyQuerySchema = z.object({
  radiusMeters: z.coerce.number().int().min(500).max(50000).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});

module.exports = {
  requestTripSchema,
  editTripSchema,
  startTripSchema,
  rateTripSchema,
  nearbyQuerySchema,
  vehicleTypeEnum,
};
