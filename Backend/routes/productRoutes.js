const express = require('express');
const router = express.Router();
const upload = require('../utils/multerConfig'); // <-- import multer config
const { protect, admin } = require('../middleware/authMiddleware');
const {
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
  uploadImages, // this might become redundant if we handle images in createProduct
} = require('../controllers/productController');

// Public routes
router.get('/', getProducts);
router.get('/:id', getProductById);

// Admin only
router.post('/', protect, admin, upload.array('images', 5), createProduct); // accept up to 5 images
router.put('/:id', protect, admin, updateProduct);
router.delete('/:id', protect, admin, deleteProduct);
// If you still want a separate endpoint for adding images later:
router.post('/:id/images', protect, admin, upload.array('images', 5), uploadImages);

module.exports = router;