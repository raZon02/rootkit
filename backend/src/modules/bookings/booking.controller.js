const ApiError = require('../../utils/ApiError');
const {
  validateCreateBookingInput,
  validateReviewBookingInput,
} = require('./booking.validation');

function createBookingController(bookingService) {
  async function createBooking(req, res, next) {
    try {
      const validation = validateCreateBookingInput(req.body);
      if (!validation.isValid) {
        throw new ApiError(400, 'Validation failed', validation.errors);
      }

      const result = await bookingService.createBooking(
        req.user.id,
        validation.data,
        req.user.role
      );
      return res.status(201).json({
        success: true,
        message:
          result.bookings.length > 1
            ? `Submitted ${result.bookings.length} weekly booking requests successfully`
            : 'Booking request submitted successfully',
        data: result,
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

  async function listAllBookings(req, res, next) {
    try {
      const bookings = await bookingService.listAllBookings(req.query);
      return res.status(200).json({
        success: true,
        data: { bookings },
      });
    } catch (err) {
      return next(err);
    }
  }

  async function getAlternatives(req, res, next) {
    try {
      const alternatives = await bookingService.getAlternatives(req.query);
      return res.status(200).json({
        success: true,
        data: { alternatives },
      });
    } catch (err) {
      return next(err);
    }
  }

  async function listSchedule(req, res, next) {
    try {
      const schedule = await bookingService.listSchedule(req.query);
      return res.status(200).json({
        success: true,
        data: schedule,
      });
    } catch (err) {
      return next(err);
    }
  }

  async function getAnalytics(_req, res, next) {
    try {
      const analytics = await bookingService.getAnalytics();
      return res.status(200).json({
        success: true,
        data: analytics,
      });
    } catch (err) {
      return next(err);
    }
  }

  async function exportCsv(req, res, next) {
    try {
      const csv = await bookingService.exportBookingsCsv(req.query);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="campusspace-bookings.csv"');
      return res.status(200).send(csv);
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

  async function reviewBooking(req, res, next) {
    try {
      const validation = validateReviewBookingInput(req.body);
      if (!validation.isValid) {
        throw new ApiError(400, 'Validation failed', validation.errors);
      }

      const booking = await bookingService.reviewBooking(
        req.params.id,
        req.user.id,
        validation.data
      );
      const verb = booking.status === 'APPROVED' ? 'approved' : 'rejected';
      return res.status(200).json({
        success: true,
        message: `Booking request ${verb} successfully`,
        data: { booking },
      });
    } catch (err) {
      return next(err);
    }
  }

  return {
    createBooking,
    listMyBookings,
    listAllBookings,
    listSchedule,
    getAlternatives,
    getAnalytics,
    exportCsv,
    cancelBooking,
    reviewBooking,
  };
}

module.exports = {
  createBookingController,
};
