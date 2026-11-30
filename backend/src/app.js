const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const env = require('./config/env');
const { User } = require('./modules/users/user.model');
const { Room } = require('./modules/rooms/room.model');
const { Booking } = require('./modules/bookings/booking.model');
const { Notification } = require('./modules/notifications/notification.model');
const { BookingPolicy } = require('./modules/policies/policy.model');
const { createAuthenticateMiddleware } = require('./middlewares/authMiddleware');
const { notFoundHandler, errorHandler } = require('./middlewares/errorMiddleware');
const { createAuthService } = require('./modules/auth/auth.service');
const { createAuthRouter } = require('./modules/auth/auth.routes');
const { createUserService } = require('./modules/users/user.service');
const { createUserRouter } = require('./modules/users/user.routes');
const { createRoomService } = require('./modules/rooms/room.service');
const { createRoomRouter } = require('./modules/rooms/room.routes');
const { createNotificationService } = require('./modules/notifications/notification.service');
const { createNotificationRouter } = require('./modules/notifications/notification.routes');
const { createPolicyService } = require('./modules/policies/policy.service');
const { createPolicyRouter } = require('./modules/policies/policy.routes');
const { createBookingService } = require('./modules/bookings/booking.service');
const { createBookingRouter } = require('./modules/bookings/booking.routes');

function createApp({
  userModel = User,
  roomModel = Room,
  bookingModel = Booking,
  notificationModel = Notification,
  policyModel = BookingPolicy,
} = {}) {
  const app = express();

  app.use(
    cors({
      origin: env.clientOrigin,
      credentials: true,
    })
  );
  app.use(express.json());
  app.use(cookieParser());

  const effectiveNotificationModel =
    notificationModel === Notification && userModel !== User ? null : notificationModel;
  const effectivePolicyModel =
    policyModel === BookingPolicy && userModel !== User ? null : policyModel;

  const authenticate = createAuthenticateMiddleware(userModel);
  const authService = createAuthService(userModel);
  const userService = createUserService(userModel);
  const roomService = createRoomService(roomModel, bookingModel);
  const notificationService = effectiveNotificationModel
    ? createNotificationService(effectiveNotificationModel, userModel)
    : null;
  const policyService = effectivePolicyModel ? createPolicyService(effectivePolicyModel) : null;
  const bookingService = createBookingService(bookingModel, roomModel, userModel, {
    notificationService,
    policyService,
  });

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

  if (notificationService) {
    app.use(
      '/api/notifications',
      createNotificationRouter({ notificationService, authenticate })
    );
  }

  if (policyService) {
    app.use('/api/policies', createPolicyRouter({ policyService, authenticate }));
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

const app = createApp();

module.exports = {
  app,
  createApp,
};
