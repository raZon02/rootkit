const express = require('express');
const { authorize } = require('../../middlewares/roleMiddleware');
const { createBookingController } = require('./booking.controller');

function createBookingRouter({ bookingService, authenticate }) {
  const router = express.Router();
  const controller = createBookingController(bookingService);

  router.get('/', authenticate, authorize('STAFF', 'ADMIN'), controller.listAllBookings);
  router.get('/schedule', authenticate, controller.listSchedule);
  router.get('/analytics', authenticate, authorize('STAFF', 'ADMIN'), controller.getAnalytics);
  router.get('/export.csv', authenticate, authorize('STAFF', 'ADMIN'), controller.exportCsv);
  router.get('/alternatives', authenticate, controller.getAlternatives);
  router.get('/my-requests', authenticate, controller.listMyBookings);
  router.post('/', authenticate, controller.createBooking);
  router.patch('/:id/cancel', authenticate, controller.cancelBooking);
  router.patch(
    '/:id/review',
    authenticate,
    authorize('STAFF', 'ADMIN'),
    controller.reviewBooking
  );

  return router;
}

module.exports = {
  createBookingRouter,
};
