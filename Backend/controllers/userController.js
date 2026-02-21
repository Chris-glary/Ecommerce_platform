const { User, Address } = require('../models');
const AppError = require('../utils/AppError');

// @desc    Get user profile
// @route   GET /api/users/profile
exports.getProfile = async (req, res, next) => {
  try {
    const user = await User.findByPk(req.user.id, {
      attributes: { exclude: ['password_hash'] },
      include: [{ model: Address }],
    });
    res.json({ success: true, data: user });
  } catch (error) {
    next(error);
  }
};

// @desc    Update user profile
// @route   PUT /api/users/profile
exports.updateProfile = async (req, res, next) => {
  const { name, phone } = req.body;
  try {
    const user = await User.findByPk(req.user.id);
    if (!user) {
      return next(new AppError('User not found', 404));
    }
    user.name = name || user.name;
    user.phone = phone || user.phone;
    await user.save();

    res.json({ success: true, data: { id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role } });
  } catch (error) {
    next(error);
  }
};

// @desc    Add address
// @route   POST /api/users/address
exports.addAddress = async (req, res, next) => {
  const { address_line1, address_line2, city, state, postal_code, country, is_default } = req.body;
  try {
    if (is_default) {
      // Reset other default addresses for this user
      await Address.update({ is_default: false }, { where: { user_id: req.user.id } });
    }
    const address = await Address.create({
      user_id: req.user.id,
      address_line1,
      address_line2,
      city,
      state,
      postal_code,
      country,
      is_default: is_default || false,
    });
    res.status(201).json({ success: true, data: address });
  } catch (error) {
    next(error);
  }
};

// @desc    Update address
// @route   PUT /api/users/address/:id
exports.updateAddress = async (req, res, next) => {
  const { id } = req.params;
  const { address_line1, address_line2, city, state, postal_code, country, is_default } = req.body;
  try {
    const address = await Address.findOne({ where: { id, user_id: req.user.id } });
    if (!address) {
      return next(new AppError('Address not found', 404));
    }
    if (is_default) {
      await Address.update({ is_default: false }, { where: { user_id: req.user.id, id: { [Op.ne]: id } } });
    }
    await address.update({
      address_line1,
      address_line2,
      city,
      state,
      postal_code,
      country,
      is_default,
    });
    res.json({ success: true, data: address });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete address
// @route   DELETE /api/users/address/:id
exports.deleteAddress = async (req, res, next) => {
  const { id } = req.params;
  try {
    const address = await Address.findOne({ where: { id, user_id: req.user.id } });
    if (!address) {
      return next(new AppError('Address not found', 404));
    }
    await address.destroy();
    res.json({ success: true, message: 'Address deleted' });
  } catch (error) {
    next(error);
  }
};

// Admin: Get all users (with pagination)
exports.getAllUsers = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const offset = (page - 1) * limit;

    const { count, rows } = await User.findAndCountAll({
      attributes: { exclude: ['password_hash'] },
      limit,
      offset,
      order: [['created_at', 'DESC']],
    });

    res.json({
      success: true,
      data: rows,
      total: count,
      page,
      pages: Math.ceil(count / limit),
    });
  } catch (error) {
    next(error);
  }
};