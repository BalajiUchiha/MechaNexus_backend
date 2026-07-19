import { Router } from 'express';
import { advisorHomeController } from '../controllers/advisorHome.controller.js';
import { authenticateToken, authorizeRoles } from '../middleware/authenticate.js';

const router = Router();

// Retrieve all advisor dashboard metrics
router.get('/advisor/home', authenticateToken, authorizeRoles('ADVISOR'), advisorHomeController.getAdvisorHome);
router.post('/advisor/tasks/:task_id/notify', authenticateToken, authorizeRoles('ADVISOR'), advisorHomeController.notifyTaskStudents);

export default router;
