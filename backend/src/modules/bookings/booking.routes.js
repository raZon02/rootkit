const express = require('express');
const { createBookingController } = require('./booking.controller');

function createBookingRouter({ bookingService, authenticate }) {
  const router = express.Router();
  const controller = createBookingController(bookingService);

  router.post('/', authenticate, controller.createBooking);
  router.get('/my-requests', authenticate, controller.listMyBookings);
  router.patch('/:id/cancel', authenticate, controller.cancelBooking);

  return router;
}

module.exports = {
  createBookingRouter,
};
