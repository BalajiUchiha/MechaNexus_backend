import { hodHomeService } from '../services/hodHome.service.js';

export const hodHomeController = {
  getHodHome: async (req, res, next) => {
    try {
      // 1. Authenticate user access from request
      const userId = req.user?.user_id;
      if (!userId) {
        return res.status(401).json({
          success: false,
          message: 'Unauthorized access'
        });
      }

      // 2. Retrieve aggregate dashboard data from the service layer
      const data = await hodHomeService.getHodHomeDashboard(userId);

      // 3. Return successfully structured data response
      return res.status(200).json({
        success: true,
        data
      });
    } catch (error) {
      const status = error.message === 'HOD profile not found' ? 404 : 500;
      const message = error.message || 'Internal Server Error';

      if (status === 500) {
        console.error('HOD home controller error:', error);
      }

      return res.status(status).json({
        success: false,
        message
      });
    }
  }
};
