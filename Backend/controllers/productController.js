const { Product, ProductImage, Category, Review, User } = require('../models');
const sequelize = require('../config/database');    // Sequelize instance for transactions
const { Op } = require('sequelize');
const AppError = require('../utils/AppError');
const fs = require('fs');                            // For deleting uploaded files on error

// ----------------------------------------------------------------------
// @desc    Get all products (with filtering, pagination, sorting)
// @route   GET /api/products
// ----------------------------------------------------------------------
exports.getProducts = async (req, res, next) => {
  const { page = 1, limit = 10, keyword, category, minPrice, maxPrice, sort } = req.query;
  const offset = (page - 1) * limit;

  let where = {};
  if (keyword) {
    where[Op.or] = [
      { name: { [Op.like]: `%${keyword}%` } },
      { description: { [Op.like]: `%${keyword}%` } },
    ];
  }
  if (category) where.category_id = category;
  if (minPrice || maxPrice) {
    where.price = {};
    if (minPrice) where.price[Op.gte] = minPrice;
    if (maxPrice) where.price[Op.lte] = maxPrice;
  }

  let order = [['created_at', 'DESC']];
  if (sort === 'price_asc') order = [['price', 'ASC']];
  if (sort === 'price_desc') order = [['price', 'DESC']];
  if (sort === 'name_asc') order = [['name', 'ASC']];

  try {
    const { count, rows } = await Product.findAndCountAll({
      where,
      include: [
        { model: Category, attributes: ['id', 'name'] },
        { model: ProductImage, limit: 1 }, // include only one image (primary)
      ],
      limit: parseInt(limit),
      offset: parseInt(offset),
      order,
      distinct: true,
    });

    // Add average rating using a subquery (more efficient than separate queries)
    const productsWithRating = await Promise.all(rows.map(async (product) => {
      const avgRating = await Review.findOne({
        where: { product_id: product.id, status: 'approved' },
        attributes: [[sequelize.fn('AVG', sequelize.col('rating')), 'avgRating']],
        raw: true,
      });
      product.dataValues.avgRating = avgRating && avgRating.avgRating
        ? parseFloat(avgRating.avgRating)
        : null;
      return product;
    }));

    res.json({
      success: true,
      data: productsWithRating,
      total: count,
      page: parseInt(page),
      pages: Math.ceil(count / limit),
    });
  } catch (error) {
    next(error);
  }
};

// ----------------------------------------------------------------------
// @desc    Get single product by ID (with images, category, approved reviews)
// @route   GET /api/products/:id
// ----------------------------------------------------------------------
exports.getProductById = async (req, res, next) => {
  try {
    const product = await Product.findByPk(req.params.id, {
      include: [
        { model: Category },
        { model: ProductImage },
        {
          model: Review,
          where: { status: 'approved' },
          required: false,
          include: [{ model: User, attributes: ['id', 'name'] }],
        },
      ],
    });
    if (!product) {
      return next(new AppError('Product not found', 404));
    }
    res.json({ success: true, data: product });
  } catch (error) {
    next(error);
  }
};

// ----------------------------------------------------------------------
// @desc    Create a new product (with image uploads)
// @route   POST /api/products
// ----------------------------------------------------------------------
exports.createProduct = async (req, res, next) => {
  const t = await sequelize.transaction();
  try {
    const { name, description, price, stock_quantity, category_id, specifications } = req.body;

    // Create product
    const product = await Product.create({
      name,
      description,
      price,
      stock_quantity,
      category_id,
      specifications: specifications ? JSON.parse(specifications) : null,
    }, { transaction: t });

    // Handle uploaded images (field name 'images' from multer)
    if (req.files && req.files.length > 0) {
      const imagePromises = req.files.map((file, index) => {
        const imageUrl = `/uploads/${file.filename}`;   // URL path for static serving
        return ProductImage.create({
          product_id: product.id,
          image_url: imageUrl,
          is_primary: index === 0,                       // first image is primary
        }, { transaction: t });
      });
      await Promise.all(imagePromises);
    }

    await t.commit();

    // Fetch the complete product with images to return
    const createdProduct = await Product.findByPk(product.id, {
      include: [{ model: ProductImage }],
    });

    res.status(201).json({ success: true, data: createdProduct });
  } catch (error) {
    await t.rollback();
    // If any files were uploaded, delete them to avoid orphaned files
    if (req.files) {
      req.files.forEach(file => {
        fs.unlink(file.path, (err) => {
          if (err) console.error('Failed to delete uploaded file:', err);
        });
      });
    }
    next(error);
  }
};

// ----------------------------------------------------------------------
// @desc    Update a product (text fields only – images handled separately)
// @route   PUT /api/products/:id
// ----------------------------------------------------------------------
exports.updateProduct = async (req, res, next) => {
  try {
    const product = await Product.findByPk(req.params.id);
    if (!product) {
      return next(new AppError('Product not found', 404));
    }
    await product.update(req.body);
    res.json({ success: true, data: product });
  } catch (error) {
    next(error);
  }
};

// ----------------------------------------------------------------------
// @desc    Delete a product (cascade will delete images automatically)
// @route   DELETE /api/products/:id
// ----------------------------------------------------------------------
exports.deleteProduct = async (req, res, next) => {
  try {
    const product = await Product.findByPk(req.params.id);
    if (!product) {
      return next(new AppError('Product not found', 404));
    }
    await product.destroy();
    res.json({ success: true, message: 'Product removed' });
  } catch (error) {
    next(error);
  }
};

// ----------------------------------------------------------------------
// @desc    Upload additional images for an existing product
// @route   POST /api/products/:id/images
// ----------------------------------------------------------------------
exports.uploadImages = async (req, res, next) => {
  const t = await sequelize.transaction();
  try {
    const product = await Product.findByPk(req.params.id);
    if (!product) {
      return next(new AppError('Product not found', 404));
    }

    if (!req.files || req.files.length === 0) {
      return next(new AppError('No images uploaded', 400));
    }

    // Determine if we need to set any of these as primary (if none exist)
    const existingImages = await ProductImage.findAll({
      where: { product_id: product.id },
      transaction: t,
    });
    const hasPrimary = existingImages.some(img => img.is_primary);

    const imagePromises = req.files.map((file, index) => {
      const imageUrl = `/uploads/${file.filename}`;
      return ProductImage.create({
        product_id: product.id,
        image_url: imageUrl,
        is_primary: !hasPrimary && index === 0,   // only set primary if none exist
      }, { transaction: t });
    });

    await Promise.all(imagePromises);
    await t.commit();

    const updatedProduct = await Product.findByPk(product.id, {
      include: [{ model: ProductImage }],
    });

    res.json({ success: true, data: updatedProduct });
  } catch (error) {
    await t.rollback();
    // Clean up uploaded files on error
    if (req.files) {
      req.files.forEach(file => {
        fs.unlink(file.path, (err) => {
          if (err) console.error('Failed to delete uploaded file:', err);
        });
      });
    }
    next(error);
  }
};