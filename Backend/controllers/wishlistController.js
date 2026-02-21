const { Wishlist, Product } = require('../models');
const AppError = require('../utils/AppError');

// @desc    Get user's wishlist
// @route   GET /api/wishlist
exports.getWishlist = async (req, res, next) => {
  try {
    const wishlist = await Wishlist.findAll({
      where: { user_id: req.user.id },
      include: [{ model: Product, include: [{ model: ProductImage, limit: 1 }] }],
    });
    res.json({ success: true, data: wishlist });
  } catch (error) {
    next(error);
  }
};

// @desc    Add item to wishlist
// @route   POST /api/wishlist
exports.addToWishlist = async (req, res, next) => {
  const { product_id } = req.body;
  try {
    const product = await Product.findByPk(product_id);
    if (!product) {
      return next(new AppError('Product not found', 404));
    }
    const item = await Wishlist.create({
      user_id: req.user.id,
      product_id,
    });
    res.status(201).json({ success: true, data: item });
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') {
      return next(new AppError('Item already in wishlist', 400));
    }
    next(error);
  }
};

// @desc    Remove item from wishlist
// @route   DELETE /api/wishlist/:productId
exports.removeFromWishlist = async (req, res, next) => {
  const { productId } = req.params;
  try {
    const item = await Wishlist.findOne({
      where: { user_id: req.user.id, product_id: productId },
    });
    if (!item) {
      return next(new AppError('Item not found in wishlist', 404));
    }
    await item.destroy();
    res.json({ success: true, message: 'Item removed from wishlist' });
  } catch (error) {
    next(error);
  }
};

// @desc    Move wishlist item to cart
// @route   POST /api/wishlist/:productId/move-to-cart
exports.moveToCart = async (req, res, next) => {
  const { productId } = req.params;
  // Reuse cart add logic (you can call cart controller or duplicate)
  // For simplicity, we'll directly add to cart and remove from wishlist
  try {
    const wishlistItem = await Wishlist.findOne({
      where: { user_id: req.user.id, product_id: productId },
    });
    if (!wishlistItem) {
      return next(new AppError('Item not found in wishlist', 404));
    }

    // Add to cart using cart controller logic
    const cart = await Cart.findOne({ where: { user_id: req.user.id } });
    if (!cart) {
      return next(new AppError('Cart not found', 404));
    }

    const cartItem = await CartItem.findOne({
      where: { cart_id: cart.id, product_id: productId },
    });
    if (cartItem) {
      cartItem.quantity += 1;
      await cartItem.save();
    } else {
      await CartItem.create({
        cart_id: cart.id,
        product_id: productId,
        quantity: 1,
      });
    }

    await wishlistItem.destroy();
    res.json({ success: true, message: 'Item moved to cart' });
  } catch (error) {
    next(error);
  }
};