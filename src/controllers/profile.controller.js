import { profileService } from '../services/profile.service.js';
import { validateProfileComplete } from '../validators/profile.validator.js';

export const profileController = {
  /**
   * Completes the user profile onboarding setup.
   */
  completeProfile: async (req, res, next) => {
    try {
      const { role, profile } = req.body;

      // 1. Payload validation
      const errors = validateProfileComplete(role, profile);
      if (errors.length > 0) {
        return res.status(400).json({
          success: false,
          message: 'Validation failed',
          errors,
        });
      }

      // 2. Extract authenticated user_id from req.user
      const userId = req.user?.user_id;
      if (!userId) {
        return res.status(401).json({
          success: false,
          message: 'Unauthorized',
        });
      }

      // 3. Delegate to service
      const result = await profileService.completeProfile(userId, role, profile);
      
      return res.status(200).json(result);
    } catch (error) {
      const status = error.status || 500;
      const message = error.message || 'Internal Server Error';
      
      if (status === 500) {
        console.error('Profile complete controller error:', error);
      }

      return res.status(status).json({
        success: false,
        message,
      });
    }
  },

  /**
   * Endpoint to retrieve academic batches list.
   */
  getBatches: async (req, res, next) => {
    try {
      const batches = await profileService.getBatches();
      return res.status(200).json(batches);
    } catch (error) {
      console.error('getBatches controller error:', error);
      return res.status(error.status || 500).json({
        error: error.message || 'Internal Server Error',
      });
    }
  },

  /**
   * Endpoint to retrieve sections list.
   */
  getSections: async (req, res, next) => {
    try {
      const { batch_id } = req.query;
      const sections = await profileService.getSections(batch_id);
      return res.status(200).json(sections);
    } catch (error) {
      console.error('getSections controller error:', error);
      return res.status(error.status || 500).json({
        error: error.message || 'Internal Server Error',
      });
    }
  },

  /**
   * Endpoint to retrieve advisors assigned to a specific section.
   */
  getAdvisors: async (req, res, next) => {
    try {
      const { section_id } = req.query;
      const advisors = await profileService.getAdvisors(section_id);
      return res.status(200).json(advisors);
    } catch (error) {
      return res.status(error.status || 500).json({
        error: error.message || 'Internal Server Error',
      });
    }
  },

  /**
   * Endpoint to retrieve departments list.
   */
  getDepartments: async (req, res, next) => {
    try {
      const departments = await profileService.getDepartments();
      return res.status(200).json(departments);
    } catch (error) {
      console.error('getDepartments controller error:', error);
      return res.status(error.status || 500).json({
        error: error.message || 'Internal Server Error',
      });
    }
  },
};
