import { Router } from 'express';
import { hodHomeController } from '../controllers/hodHome.controller.js';
import { authenticateToken, authorizeRoles } from '../middleware/authenticate.js';

const router = Router();

// Retrieve all HOD home dashboard metrics
router.get('/hod/home', authenticateToken, authorizeRoles('HOD'), hodHomeController.getHodHome);

export default router;
