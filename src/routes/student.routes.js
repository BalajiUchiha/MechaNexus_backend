import { Router } from 'express';
import { studentHomeController } from '../controllers/studentHome.controller.js';
import { authenticateToken, authorizeRoles } from '../middleware/authenticate.js';

const router = Router();

// Retrieve all student dashboard metrics
router.get('/student/home', authenticateToken, authorizeRoles('STUDENT'), studentHomeController.getStudentHome);

export default router;
