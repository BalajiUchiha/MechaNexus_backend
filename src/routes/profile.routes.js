import { Router } from 'express';
import { profileController } from '../controllers/profile.controller.js';
import { authenticateToken } from '../middleware/authenticate.js';

const router = Router();

// Apply authentication middleware to all profile routes
router.use(authenticateToken);

// Complete user profile setup
router.post('/profile/complete', profileController.completeProfile);

// Academic and advisor dropdown mappings
router.get('/academic/batches', profileController.getBatches);
router.get('/academic/sections', profileController.getSections);
router.get('/advisors', profileController.getAdvisors);
router.get('/departments', profileController.getDepartments);

export default router;
