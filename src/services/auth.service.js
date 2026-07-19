import bcrypt from 'bcryptjs';
import { authRepository } from '../repositories/auth.repository.js';
import { signToken } from '../utils/jwt.js';

// Central mapping of roles to permission grants
const ROLE_PERMISSIONS = {
  STUDENT: [
    'VIEW_PROFILE',
    'VIEW_GREEN_BOOK',
    'VIEW_SEMESTER',
    'APPLY_TRANSPARENCY',
    'APPLY_REVALUATION',
    'SUBMIT_PLACEMENT',
  ],
  ADVISOR: [
    'VIEW_PROFILE',
    'VIEW_SEMESTER',
    'VIEW_WARDS',
    'MANAGE_TASKS',
    'APPROVE_REVALUATION',
  ],
  HOD: [
    'VIEW_PROFILE',
    'VIEW_SEMESTER',
    'MANAGE_BATCHES',
    'MANAGE_SUBJECTS',
    'MANAGE_EXAMS',
    'PUBLISH_RESULTS',
  ],
  TUTOR: [
    'VIEW_PROFILE',
    'VIEW_SEMESTER',
    'SUBMIT_MARKS',
  ],
};

export const authService = {
  login: async (email, password) => {
    // 1. Find user by email
    const user = await authRepository.findUserByEmail(email);
    if (!user) {
      throw new Error('Invalid email or password');
    }

    // 2. Verify password with bcrypt
    const isPasswordCorrect = await bcrypt.compare(password, user.password_hash);
    if (!isPasswordCorrect) {
      throw new Error('Invalid email or password');
    }
    console.log("Password:", password);
console.log("User:", user);
console.log("Hash:", user.password_hash);
console.log("Hash length:", user.password_hash?.length);

    // 3. Verify account status
    if (!user.status) {
      throw new Error('Account disabled');
    }

    // 4. Update last login audit trail
    try {
      await authRepository.updateLastLogin(user.user_id);
    } catch (auditError) {
      console.error('Failed to log last login audit timestamp:', auditError);
    }

    // 5. Build JWT token payload
    const tokenPayload = {
      user_id: user.user_id,
      role: user.role,
      email: user.email,
    };

    const token = signToken(tokenPayload, { expiresIn: '1h' });

    // 6. Resolve permissions for the specific role
    const permissions = ROLE_PERMISSIONS[user.role] || [];

    // 7. Format success return payload according to API contract
    return {
      token,
      user: {
        user_id: user.user_id,
        name: user.name,
        role: user.role,
        profile_completed: user.profile_completed,
      },
      permissions,
    };
  }
};
