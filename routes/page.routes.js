const express = require('express');
const pageController = require('../controllers/page.controller');

const router = express.Router();

// Standard server health check endpoint
router.get('/health', pageController.getHealth);

// Application pages (EJS shell; persistence runs in browser localStorage)
router.get('/', pageController.getDashboard);
router.get('/applications', pageController.getApplications);
router.get('/applications/:id', pageController.getApplicationDetails);
router.get('/apis', pageController.getApiEndpoints);
router.get('/apis/:id', pageController.getApiDetails);
router.get('/analytics', pageController.getAnalytics);
router.get('/history', pageController.getHistory);
router.get('/settings', pageController.getSettings);

module.exports = router;
