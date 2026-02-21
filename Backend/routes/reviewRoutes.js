const express = require('express');
const router = express.Router();
const { protect, admin } = require('../middleware/authMiddleware');
const {
  createReview,
  updateReview,
  deleteReview,
  getAllReviews,
  moderateReview,
} = require('../controllers/reviewController');

// Customer routes
router.post('/', protect, createReview);
router.put('/:id', protect, updateReview);
router.delete('/:id', protect, deleteReview);

// Admin routes
router.get('/admin', protect, admin, getAllReviews);
router.put('/:id/moderate', protect, admin, moderateReview);

module.exports = router;