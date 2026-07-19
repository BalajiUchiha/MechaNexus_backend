import { advisorHomeService } from '../services/advisorHome.service.js';

export const advisorHomeController = {
  getAdvisorHome: async (req, res, next) => {
    try {
      // 1. Authenticate user access from request
      const userId = req.user?.user_id;
      if (!userId) {
        return res.status(401).json({
          success: false,
          message: 'Unauthorized'
        });
      }

      // 2. Fetch dashboard information from services
      const data = await advisorHomeService.getAdvisorHomeData(userId);

      // 3. Return successfully structured data response
      return res.status(200).json({
        success: true,
        data
      });
    } catch (error) {
      const status = error.message === 'Advisor profile not found' ? 404 : 500;
      const message = error.message || 'Internal Server Error';

      if (status === 500) {
        console.error('Advisor home controller error:', error);
      }

      return res.status(status).json({
        success: false,
        message
      });
    }
  },

  notifyTaskStudents: async (req, res, next) => {
    try {
      // 1. Authenticate user access from request
      const userId = req.user?.user_id;
      if (!userId) {
        return res.status(401).json({
          success: false,
          message: 'Unauthorized'
        });
      }

      // 2. Validate and parse parameters
      const { task_id } = req.params;
      if (!task_id) {
        return res.status(400).json({
          success: false,
          message: 'Task ID is required'
        });
      }

      const taskIdInt = parseInt(task_id, 10);
      if (isNaN(taskIdInt)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid Task ID format'
        });
      }

      // 3. Trigger student reminders notifications via service layer
      const result = await advisorHomeService.notifyStudentsForTask(userId, taskIdInt);

      // 4. Return success response
      return res.status(200).json(result);
    } catch (error) {
      const status = error.message === 'Task not found' ? 404
                   : error.message === 'Unauthorized task access' ? 403
                   : error.message === 'Advisor profile not found' ? 404
                   : 500;
      const message = error.message || 'Internal Server Error';

      if (status === 500) {
        console.error('Advisor notify controller error:', error);
      }

      return res.status(status).json({
        success: false,
        message
      });
    }
  }
};
