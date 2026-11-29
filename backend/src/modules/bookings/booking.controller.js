const ApiError = require('../../utils/ApiError');
const { validateCreateBookingInput } = require('./booking.validation');

function createBookingController(bookingService) {
  async function createBooking(req, res, next) {
    try {
      const validation = validateCreateBookingInput(req.body);
      if (!validation.isValid) {
        throw new ApiError(400, 'Validation failed', validation.errors);
      }

      const booking = await bookingService.createBooking(req.user.id, validation.data);
      return res.status(201).json({
        success: true,
        message: 'Booking request submitted successfully',
        data: { booking },
      });
    } catch (err) {
      return next(err);
    }
  }

  async function listMyBookings(req, res, next) {
    try {
      const bookings = await bookingService.listMyBookings(req.user.id, req.query);
      return res.status(200).json({
        success: true,
        data: { bookings },
      });
    } catch (err) {
      return next(err);
    }
  }

  async function cancelBooking(req, res, next) {
    try {
      const booking = await bookingService.cancelBooking(req.params.id, req.user.id);
      return res.status(200).json({
        success: true,
        message: 'Booking request cancelled successfully',
        data: { booking },
      });
    } catch (err) {
      return next(err);
    }
  }

  return {
    createBooking,
    listMyBookings,
    cancelBooking,
  };
}

module.exports = {
  createBookingController,
};
