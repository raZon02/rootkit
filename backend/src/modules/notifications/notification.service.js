const { Op } = require('sequelize');
const ApiError = require('../../utils/ApiError');
const { Notification } = require('./notification.model');
const { User } = require('../users/user.model');

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function serializeNotification(item) {
  if (!item) return null;
  return typeof item.toJSON === 'function' ? item.toJSON() : { ...item };
}

function createNotificationService(NotificationModel = Notification, UserModel = User) {
  async function createNotification({ user_id, type, title, message, booking_id = null }) {
    if (!NotificationModel || !user_id) return null;
    const created = await NotificationModel.create({
      user_id,
      type,
      title,
      message,
      booking_id,
      is_read: false,
    });
    return serializeNotification(created);
  }

  async function notifyReviewers({ type, title, message, booking_id = null, excludeUserId = null }) {
    if (!NotificationModel || !UserModel) return [];
    const reviewers = await UserModel.findAll({
      where: {
        role: { [Op.in]: ['STAFF', 'ADMIN'] },
        is_active: true,
      },
      attributes: ['id'],
    });

    const targets = reviewers
      .map((r) => (typeof r.toJSON === 'function' ? r.toJSON() : r))
      .filter((r) => r.id && r.id !== excludeUserId);

    return Promise.all(
      targets.map((reviewer) =>
        createNotification({
          user_id: reviewer.id,
          type,
          title,
          message,
          booking_id,
        })
      )
    );
  }

  async function listForUser(userId, limit = 25) {
    const items = await NotificationModel.findAll({
      where: { user_id: userId },
      order: [['created_at', 'DESC']],
      limit,
    });
    const notifications = items.map(serializeNotification);
    const unreadCount = notifications.filter((n) => !n.is_read).length;
    return { notifications, unreadCount };
  }

  async function markAsRead(notificationId, userId) {
    if (!UUID_REGEX.test(String(notificationId || ''))) {
      throw new ApiError(404, 'Notification not found');
    }

    const notification = await NotificationModel.findByPk(notificationId);
    if (!notification) {
      throw new ApiError(404, 'Notification not found');
    }
    if (notification.user_id !== userId) {
      throw new ApiError(403, 'Forbidden: cannot modify another user notification');
    }

    const updated =
      typeof notification.update === 'function'
        ? await notification.update({ is_read: true })
        : await NotificationModel.updateById(notificationId, { is_read: true });

    return serializeNotification(updated);
  }

  async function markAllAsRead(userId) {
    const unread = await NotificationModel.findAll({
      where: { user_id: userId, is_read: false },
    });

    await Promise.all(
      unread.map((item) =>
        typeof item.update === 'function'
          ? item.update({ is_read: true })
          : NotificationModel.updateById(item.id, { is_read: true })
      )
    );

    return { updatedCount: unread.length };
  }

  return {
    createNotification,
    notifyReviewers,
    listForUser,
    markAsRead,
    markAllAsRead,
  };
}

module.exports = {
  createNotificationService,
  notificationService: createNotificationService(Notification, User),
};
