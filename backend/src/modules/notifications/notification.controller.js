function createNotificationController(notificationService) {
  async function listNotifications(req, res, next) {
    try {
      const result = await notificationService.listForUser(req.user.id);
      return res.status(200).json({
        success: true,
        data: result,
      });
    } catch (err) {
      return next(err);
    }
  }

  async function markAsRead(req, res, next) {
    try {
      const notification = await notificationService.markAsRead(req.params.id, req.user.id);
      return res.status(200).json({
        success: true,
        data: { notification },
      });
    } catch (err) {
      return next(err);
    }
  }

  async function markAllAsRead(req, res, next) {
    try {
      const result = await notificationService.markAllAsRead(req.user.id);
      return res.status(200).json({
        success: true,
        message: 'All notifications marked as read',
        data: result,
      });
    } catch (err) {
      return next(err);
    }
  }

  return {
    listNotifications,
    markAsRead,
    markAllAsRead,
  };
}

module.exports = {
  createNotificationController,
};
