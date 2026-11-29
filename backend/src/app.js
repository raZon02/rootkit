const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const env = require('./config/env');
const { User } = require('./modules/users/user.model');
const { Room } = require('./modules/rooms/room.model');
const { Booking } = require('./modules/bookings/booking.model');
const { createAuthenticateMiddleware } = require('./middlewares/authMiddleware');
const { notFoundHandler, errorHandler } = require('./middlewares/errorMiddleware');
const { createAuthService } = require('./modules/auth/auth.service');
const { createAuthRouter } = require('./modules/auth/auth.routes');
const { createUserService } = require('./modules/users/user.service');
const { createUserRouter } = require('./modules/users/user.routes');
const { createRoomService } = require('./modules/rooms/room.service');
const { createRoomRouter } = require('./modules/rooms/room.routes');
const { createBookingService } = require('./modules/bookings/booking.service');
const { createBookingRouter } = require('./modules/bookings/booking.routes');

function createApp({ userModel = User, roomModel = Room, bookingModel = Booking } = {}) {
  const app = express();

  app.use(
    cors({
      origin: env.clientOrigin,
      credentials: true,
    })
  );
  app.use(express.json());
  app.use(cookieParser());

  const authenticate = createAuthenticateMiddleware(userModel);
  const authService = createAuthService(userModel);
  const userService = createUserService(userModel);
  const roomService = createRoomService(roomModel, bookingModel);
  const bookingService = createBookingService(bookingModel, roomModel, userModel);

  app.get('/api/health', (_req, res) => {
    res.status(200).json({
      success: true,
      message: 'Academic Room Booking API is running',
    });
  });

  app.use('/api/auth', createAuthRouter({ authService, authenticate }));
  app.use('/api/users', createUserRouter({ userService, authenticate }));
  app.use('/api/rooms', createRoomRouter({ roomService, authenticate }));
  app.use('/api/bookings', createBookingRouter({ bookingService, authenticate }));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

const app = createApp();

module.exports = {
  app,
  createApp,
};
