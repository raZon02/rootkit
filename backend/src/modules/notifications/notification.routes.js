const express = require('express');
const { createNotificationController } = require('./notification.controller');

function createNotificationRouter({ notificationService, authenticate }) {
  const router = express.Router();
  const controller = createNotificationController(notificationService);

  router.get('/', authenticate, controller.listNotifications);
  router.patch('/read-all', authenticate, controller.markAllAsRead);
  router.patch('/:id/read', authenticate, controller.markAsRead);

  return router;
}

module.exports = {
  createNotificationRouter,
};
