const { Review, Order, OrderItem } = require('../models');
const AppError = require('../utils/AppError');

// @desc    Create a review (only for purchased products)
// @route   POST /api/reviews
exports.createReview = async (req, res, next) => {
  const { product_id, rating, comment } = req.body;

  // Check if user has purchased this product
  const orderItems = await OrderItem.findAll({
    include: [{
      model: Order,
      where: { user_id: req.user.id, status: 'delivered' },
    }],
    where: { product_id },
  });

  if (orderItems.length === 0) {
    return next(new AppError('You can only review products you have purchased and received', 403));
  }

  try {
    const review = await Review.create({
      product_id,
      user_id: req.user.id,
      rating,
      comment,
      status: 'pending', // requires admin approval
    });
    res.status(201).json({ success: true, data: review });
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') {
      return next(new AppError('You have already reviewed this product', 400));
    }
    next(error);
  }
};

// @desc    Update own review
// @route   PUT /api/reviews/:id
exports.updateReview = async (req, res, next) => {
  const { id } = req.params;
  const { rating, comment } = req.body;
  try {
    const review = await Review.findOne({ where: { id, user_id: req.user.id } });
    if (!review) {
      return next(new AppError('Review not found', 404));
    }
    review.rating = rating || review.rating;
    review.comment = comment || review.comment;
    review.status = 'pending'; // reset to pending for moderation
    await review.save();
    res.json({ success: true, data: review });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete own review
// @route   DELETE /api/reviews/:id
exports.deleteReview = async (req, res, next) => {
  const { id } = req.params;
  try {
    const review = await Review.findOne({ where: { id, user_id: req.user.id } });
    if (!review) {
      return next(new AppError('Review not found', 404));
    }
    await review.destroy();
    res.json({ success: true, message: 'Review deleted' });
  } catch (error) {
    next(error);
  }
};

// Admin: Get all reviews (with optional filters)
// @route   GET /api/reviews/admin
exports.getAllReviews = async (req, res, next) => {
  const { status } = req.query;
  const where = {};
  if (status) where.status = status;

  try {
    const reviews = await Review.findAll({
      where,
      include: [
        { model: User, attributes: ['id', 'name'] },
        { model: Product, attributes: ['id', 'name'] },
      ],
      order: [['created_at', 'DESC']],
    });
    res.json({ success: true, data: reviews });
  } catch (error) {
    next(error);
  }
};

// Admin: Moderate review (approve/reject)
// @route   PUT /api/reviews/:id/moderate
exports.moderateReview = async (req, res, next) => {
  const { id } = req.params;
  const { status } = req.body; // 'approved' or 'rejected'
  try {
    const review = await Review.findByPk(id);
    if (!review) {
      return next(new AppError('Review not found', 404));
    }
    review.status = status;
    await review.save();
    res.json({ success: true, data: review });
  } catch (error) {
    next(error);
  }
};