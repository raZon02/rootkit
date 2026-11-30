const { DataTypes } = require('sequelize');
const { sequelize } = require('../../config/database');

const DEFAULT_POLICY = {
  key: 'global',
  max_pending_per_user: 5,
  max_duration_minutes: 240,
  max_advance_days: 60,
};

const BookingPolicy = sequelize.define(
  'BookingPolicy',
  {
    key: {
      type: DataTypes.STRING(40),
      primaryKey: true,
      defaultValue: 'global',
    },
    max_pending_per_user: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: DEFAULT_POLICY.max_pending_per_user,
    },
    max_duration_minutes: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: DEFAULT_POLICY.max_duration_minutes,
    },
    max_advance_days: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: DEFAULT_POLICY.max_advance_days,
    },
  },
  {
    tableName: 'booking_policies',
    underscored: true,
    timestamps: true,
  }
);

module.exports = {
  BookingPolicy,
  DEFAULT_POLICY,
};
