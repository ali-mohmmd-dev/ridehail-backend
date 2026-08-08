const { z } = require('zod');

const vehicleTypeEnum = z.enum(['ECONOMY', 'STANDARD', 'XL']);

const onboardSchema = z.object({
  licenseNumber: z.string().min(3).max(50),
  vehicle: z.object({
    type: vehicleTypeEnum,
    make: z.string().min(1).max(50),
    model: z.string().min(1).max(50),
    year: z.number().int().min(1990).max(new Date().getFullYear() + 1),
    plateNumber: z.string().min(2).max(20),
    color: z.string().min(2).max(30),
  }),
});

const statusSchema = z.object({
  status: z.enum(['ONLINE', 'OFFLINE']),
});

const locationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

module.exports = { onboardSchema, statusSchema, locationSchema, vehicleTypeEnum };
