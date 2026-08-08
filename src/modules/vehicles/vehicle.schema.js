const { z } = require('zod');

const activeVehiclesQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  radiusMeters: z.coerce.number().int().min(500).max(50000).optional(),
}).refine(
  (data) => (data.lat == null) === (data.lng == null),
  { message: 'lat and lng must be provided together' }
);

module.exports = { activeVehiclesQuerySchema };
