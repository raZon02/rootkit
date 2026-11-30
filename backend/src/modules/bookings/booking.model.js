const { DataTypes } = require('sequelize');
const { sequelize } = require('../../config/database');
const { User } = require('../users/user.model');
const { Room } = require('../rooms/room.model');

const BOOKING_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'];

const Booking = sequelize.define(
  'Booking',
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id',
      },
    },
    room_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'rooms',
        key: 'id',
      },
    },
    title: {
      type: DataTypes.STRING(160),
      allowNull: false,
    },
    purpose: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    booking_date: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    start_time: {
      type: DataTypes.TIME,
      allowNull: false,
    },
    end_time: {
      type: DataTypes.TIME,
      allowNull: false,
    },
    requested_equipment: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: [],
    },
    recurrence_group_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    recurrence_index: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    recurrence_total: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    status: {
      type: DataTypes.ENUM(...BOOKING_STATUSES),
      allowNull: false,
      defaultValue: 'PENDING',
    },
    rejection_reason: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    reviewed_by: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'users',
        key: 'id',
      },
    },
    reviewed_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    tableName: 'bookings',
    underscored: true,
    timestamps: true,
  }
);

User.hasMany(Booking, { foreignKey: 'user_id', as: 'bookings' });
Booking.belongsTo(User, { foreignKey: 'user_id', as: 'requester' });

User.hasMany(Booking, { foreignKey: 'reviewed_by', as: 'reviewedBookings' });
Booking.belongsTo(User, { foreignKey: 'reviewed_by', as: 'reviewer' });

Room.hasMany(Booking, { foreignKey: 'room_id', as: 'bookings' });
Booking.belongsTo(Room, { foreignKey: 'room_id', as: 'room' });

module.exports = {
  Booking,
  BOOKING_STATUSES,
};
