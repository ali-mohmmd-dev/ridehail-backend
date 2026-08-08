const vehicleService = require('./vehicle.service');

async function getActive(req, res, next) {
  try {
    const result = await vehicleService.getActiveTypes(req.query);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

module.exports = { getActive };
