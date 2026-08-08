const driverService = require('./driver.service');

async function getMe(req, res, next) {
  try {
    const driver = await driverService.getDriverByUserId(req.user.sub);
    res.json(driver);
  } catch (err) {
    next(err);
  }
}

async function onboard(req, res, next) {
  try {
    const driver = await driverService.completeOnboarding(req.user.sub, req.body);
    res.json(driver);
  } catch (err) {
    next(err);
  }
}

async function setStatus(req, res, next) {
  try {
    const driver = await driverService.setStatus(req.user.sub, req.body.status);
    res.json(driver);
  } catch (err) {
    next(err);
  }
}

async function updateLocation(req, res, next) {
  try {
    const result = await driverService.updateLocation(req.user.sub, req.body.lat, req.body.lng);

    // Fan out to anyone subscribed to this driver's location (e.g. a rider
    // tracking an active trip). Room naming matches the placeholder in server.js.
    const io = req.app.get('io');
    io?.to(`driver:${req.user.sub}`).emit('driver:location', result);

    res.json(result);
  } catch (err) {
    next(err);
  }
}

module.exports = { getMe, onboard, setStatus, updateLocation };
