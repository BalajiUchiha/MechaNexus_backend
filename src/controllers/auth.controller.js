import { authService } from '../services/auth.service.js';

export const authController = {
  login: async (req, res) => {
    try {
      const { email, password } = req.body;

      // 1. Production-ready request payload validation
      if (!email) {
        return res.status(400).json({
          success: false,
          message: 'Email is required',
        });
      }

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        return res.status(400).json({
          success: false,
          message: 'Please enter a valid email address',
        });
      }

      if (!password) {
        return res.status(400).json({
          success: false,
          message: 'Password is required',
        });
      }

      // 2. Invoke Auth business service layer
      const authData = await authService.login(email, password);

      // 3. Format and dispatch success response structure
      return res.status(200).json({
        success: true,
        message: 'Login successful',
        data: authData,
      });
    } catch (error) {
      console.error('Login controller execution encountered error:', error.message);

      // 4. Align error triggers with API contract specifications
      if (error.message === 'Invalid email or password') {
        return res.status(401).json({
          success: false,
          message: 'Invalid email or password',
        });
      }

      if (error.message === 'Account disabled') {
        return res.status(403).json({
          success: false,
          message: 'Account disabled',
        });
      }

      // Default fallback for unhandled server issues
      return res.status(500).json({
        success: false,
        message: 'Internal Server Error',
      });
    }
  }
};
