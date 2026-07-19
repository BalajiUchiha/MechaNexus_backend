import { studentHomeService } from '../services/studentHome.service.js';

export const studentHomeController = {
  getStudentHome: async (req, res, next) => {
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
      const data = await studentHomeService.getStudentHomeData(userId);

      // 3. Return successfully structured data response
      return res.status(200).json({
        success: true,
        data
      });
    } catch (error) {
      const status = error.message === 'Student profile not found' ? 404 : 500;
      const message = error.message || 'Internal Server Error';

      if (status === 500) {
        console.error('Student home controller error:', error);
      }

      return res.status(status).json({
        success: false,
        message
      });
    }
  }
};
