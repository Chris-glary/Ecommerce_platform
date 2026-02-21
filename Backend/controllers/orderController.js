const { Order, OrderItem, Cart, CartItem, Product, Address } = require('../models');
const AppError = require('../utils/AppError');
const sequelize = require('../config/database');
const sendEmail = require('../utils/sendEmail');

// @desc    Create new order from cart
// @route   POST /api/orders
exports.createOrder = async (req, res, next) => {
  const { address_id, payment_method } = req.body;

  const t = await sequelize.transaction();
  try {
    // Get user's cart
    const cart = await Cart.findOne({
      where: { user_id: req.user.id },
      include: [{ model: CartItem, include: [Product] }],
      transaction: t,
    });

    if (!cart || cart.CartItems.length === 0) {
      await t.rollback();
      return next(new AppError('Cart is empty', 400));
    }

    // Validate stock and calculate total
    let total = 0;
    for (const item of cart.CartItems) {
      if (item.quantity > item.Product.stock_quantity) {
        await t.rollback();
        return next(new AppError(`Insufficient stock for ${item.Product.name}`, 400));
      }
      total += item.quantity * parseFloat(item.Product.price);
    }

    // Get shipping address
    const address = await Address.findOne({
      where: { id: address_id, user_id: req.user.id },
      transaction: t,
    });
    if (!address) {
      await t.rollback();
      return next(new AppError('Address not found', 404));
    }

    // Create order
    const order = await Order.create({
      user_id: req.user.id,
      shipping_address_line1: address.address_line1,
      shipping_address_line2: address.address_line2,
      shipping_city: address.city,
      shipping_state: address.state,
      shipping_postal_code: address.postal_code,
      shipping_country: address.country,
      payment_method,
      total_amount: total,
      status: 'pending',
    }, { transaction: t });

    // Create order items and reduce stock
    for (const item of cart.CartItems) {
      await OrderItem.create({
        order_id: order.id,
        product_id: item.product_id,
        quantity: item.quantity,
        price_at_time: item.Product.price,
      }, { transaction: t });

      await Product.decrement('stock_quantity', {
        by: item.quantity,
        where: { id: item.product_id },
        transaction: t,
      });
    }

    // Clear cart
    await CartItem.destroy({ where: { cart_id: cart.id }, transaction: t });

    await t.commit();

    // Send confirmation email (async, don't await)
    sendEmail({
      email: req.user.email,
      subject: 'Order Confirmation',
      message: `Your order #${order.id} has been placed successfully.`,
    });

    res.status(201).json({ success: true, data: order });
  } catch (error) {
    await t.rollback();
    next(error);
  }
};

// @desc    Get user's orders
// @route   GET /api/orders/my-orders
exports.getMyOrders = async (req, res, next) => {
  try {
    const orders = await Order.findAll({
      where: { user_id: req.user.id },
      include: [{ model: OrderItem, include: [Product] }],
      order: [['created_at', 'DESC']],
    });
    res.json({ success: true, data: orders });
  } catch (error) {
    next(error);
  }
};

// @desc    Get order by ID
// @route   GET /api/orders/:id
exports.getOrderById = async (req, res, next) => {
  try {
    const order = await Order.findOne({
      where: { id: req.params.id, user_id: req.user.id },
      include: [{ model: OrderItem, include: [Product] }],
    });
    if (!order) {
      return next(new AppError('Order not found', 404));
    }
    res.json({ success: true, data: order });
  } catch (error) {
    next(error);
  }
};

// @desc    Cancel order (customer only if pending)
// @route   PUT /api/orders/:id/cancel
exports.cancelOrder = async (req, res, next) => {
  const t = await sequelize.transaction();
  try {
    const order = await Order.findOne({
      where: { id: req.params.id, user_id: req.user.id },
      transaction: t,
    });
    if (!order) {
      await t.rollback();
      return next(new AppError('Order not found', 404));
    }
    if (order.status !== 'pending') {
      await t.rollback();
      return next(new AppError('Order cannot be cancelled at this stage', 400));
    }

    // Restore stock
    const orderItems = await OrderItem.findAll({ where: { order_id: order.id }, transaction: t });
    for (const item of orderItems) {
      await Product.increment('stock_quantity', {
        by: item.quantity,
        where: { id: item.product_id },
        transaction: t,
      });
    }

    order.status = 'cancelled';
    await order.save({ transaction: t });

    await t.commit();
    res.json({ success: true, message: 'Order cancelled' });
  } catch (error) {
    await t.rollback();
    next(error);
  }
};

// Admin: Get all orders
// @route   GET /api/orders
exports.getAllOrders = async (req, res, next) => {
  const { status, page = 1, limit = 10 } = req.query;
  const where = {};
  if (status) where.status = status;

  try {
    const { count, rows } = await Order.findAndCountAll({
      where,
      include: [{ model: User, attributes: ['id', 'name', 'email'] }],
      limit: parseInt(limit),
      offset: (page - 1) * limit,
      order: [['created_at', 'DESC']],
    });
    res.json({
      success: true,
      data: rows,
      total: count,
      page: parseInt(page),
      pages: Math.ceil(count / limit),
    });
  } catch (error) {
    next(error);
  }
};

// Admin: Update order status
// @route   PUT /api/orders/:id/status
exports.updateOrderStatus = async (req, res, next) => {
  const { status } = req.body;
  try {
    const order = await Order.findByPk(req.params.id);
    if (!order) {
      return next(new AppError('Order not found', 404));
    }
    order.status = status;
    await order.save();
    res.json({ success: true, data: order });
  } catch (error) {
    next(error);
  }
};