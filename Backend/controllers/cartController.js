const { Cart, CartItem, Product } = require('../models');
const AppError = require('../utils/AppError');

// @desc    Get user's cart
// @route   GET /api/cart
exports.getCart = async (req, res, next) => {
  try {
    const cart = await Cart.findOne({
      where: { user_id: req.user.id },
      include: [
        {
          model: CartItem,
          include: [
            {
              model: Product,
              include: [{ model: ProductImage, limit: 1 }],
            },
          ],
        },
      ],
    });
    if (!cart) {
      // Create cart if not exists (should exist from registration)
      const newCart = await Cart.create({ user_id: req.user.id });
      return res.json({ success: true, data: { ...newCart.toJSON(), CartItems: [] } });
    }
    res.json({ success: true, data: cart });
  } catch (error) {
    next(error);
  }
};

// @desc    Add item to cart
// @route   POST /api/cart/items
exports.addToCart = async (req, res, next) => {
  const { product_id, quantity } = req.body;
  try {
    const cart = await Cart.findOne({ where: { user_id: req.user.id } });
    if (!cart) {
      return next(new AppError('Cart not found', 404));
    }

    const product = await Product.findByPk(product_id);
    if (!product) {
      return next(new AppError('Product not found', 404));
    }

    const cartItem = await CartItem.findOne({
      where: { cart_id: cart.id, product_id },
    });

    if (cartItem) {
      // Update quantity
      cartItem.quantity += quantity;
      await cartItem.save();
    } else {
      await CartItem.create({
        cart_id: cart.id,
        product_id,
        quantity,
      });
    }

    res.json({ success: true, message: 'Item added to cart' });
  } catch (error) {
    next(error);
  }
};

// @desc    Update cart item quantity
// @route   PUT /api/cart/items/:id
exports.updateCartItem = async (req, res, next) => {
  const { id } = req.params;
  const { quantity } = req.body;
  try {
    const cartItem = await CartItem.findByPk(id, {
      include: [{ model: Cart, where: { user_id: req.user.id } }],
    });
    if (!cartItem) {
      return next(new AppError('Cart item not found', 404));
    }
    cartItem.quantity = quantity;
    await cartItem.save();
    res.json({ success: true, data: cartItem });
  } catch (error) {
    next(error);
  }
};

// @desc    Remove item from cart
// @route   DELETE /api/cart/items/:id
exports.removeCartItem = async (req, res, next) => {
  const { id } = req.params;
  try {
    const cartItem = await CartItem.findByPk(id, {
      include: [{ model: Cart, where: { user_id: req.user.id } }],
    });
    if (!cartItem) {
      return next(new AppError('Cart item not found', 404));
    }
    await cartItem.destroy();
    res.json({ success: true, message: 'Item removed from cart' });
  } catch (error) {
    next(error);
  }
};

// @desc    Clear cart
// @route   DELETE /api/cart
exports.clearCart = async (req, res, next) => {
  try {
    const cart = await Cart.findOne({ where: { user_id: req.user.id } });
    if (cart) {
      await CartItem.destroy({ where: { cart_id: cart.id } });
    }
    res.json({ success: true, message: 'Cart cleared' });
  } catch (error) {
    next(error);
  }
};