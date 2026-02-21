const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Order = sequelize.define('Order', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true,
  },
  user_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: { model: 'users', key: 'id' },
  },
  order_date: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
  },
  status: {
    type: DataTypes.ENUM('pending', 'processing', 'shipped', 'out_for_delivery', 'delivered', 'cancelled'),
    defaultValue: 'pending',
  },
  shipping_address_line1: {
    type: DataTypes.STRING(255),
    allowNull: false,
  },
  shipping_address_line2: DataTypes.STRING(255),
  shipping_city: {
    type: DataTypes.STRING(100),
    allowNull: false,
  },
  shipping_state: {
    type: DataTypes.STRING(100),
    allowNull: false,
  },
  shipping_postal_code: {
    type: DataTypes.STRING(20),
    allowNull: false,
  },
  shipping_country: {
    type: DataTypes.STRING(100),
    allowNull: false,
  },
  payment_method: {
    type: DataTypes.STRING(50),
    allowNull: false,
  },
  total_amount: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
  },
  created_at: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
  },
  updated_at: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
  },
}, {
  tableName: 'orders',
  timestamps: false,
  underscored: true,
});

module.exports = Order;