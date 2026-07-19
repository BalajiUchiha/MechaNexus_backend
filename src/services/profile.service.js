import pool from '../config/db.js';
import { profileRepository } from '../repositories/profile.repository.js';

export const profileService = {
  /**
   * Complete the profile setup for a user based on their role within a transaction.
   */
  completeProfile: async (userId, requestedRole, profileData) => {
    // 1. Fetch user authorization details
    const user = await profileRepository.findUserById(userId);
    if (!user) {
      const err = new Error('User not found');
      err.status = 404;
      throw err;
    }

    // 2. Validate roles match
    if (user.role.toUpperCase() !== requestedRole.toUpperCase()) {
      const err = new Error(`Role mismatch. Your account is registered as ${user.role}`);
      err.status = 400;
      throw err;
    }

    // 3. Check if already completed
    if (user.profile_completed) {
      const err = new Error('Profile already completed');
      err.status = 409;
      throw err;
    }

    // 4. Connect to pool to handle transaction
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const role = user.role.toUpperCase();
      if (role === 'STUDENT') {
        // Normalize values to match DB check constraints (e.g. 'Day Scholar' -> 'DAYSCHOLAR')
        if (profileData.student_type) {
          profileData.student_type = profileData.student_type.toUpperCase().replace(/\s+/g, '');
        }
        if (profileData.type_quota) {
          profileData.type_quota = profileData.type_quota.toUpperCase();
        }
        await profileRepository.completeStudentProfile(client, userId, profileData);
      } else if (role === 'ADVISOR') {
        await profileRepository.upsertAdvisorProfile(client, userId, profileData);
      } else if (role === 'HOD') {
        await profileRepository.upsertHodProfile(client, userId, profileData);
      } else {
        const err = new Error(`Unsupported role for profile completion: ${role}`);
        err.status = 400;
        throw err;
      }

      // Mark the central authorization table as profile completed
      await profileRepository.markProfileCompleted(client, userId);

      await client.query('COMMIT');
      return { success: true, message: 'Profile completed successfully' };
    } catch (error) {
      await client.query('ROLLBACK');
      
      // Parse specific database constraints or exceptions to user-friendly errors
      if (error.message && error.message.includes('Selected advisor is not assigned to your section')) {
        error.status = 400;
      } else if (error.code === '23505') {
        // Unique constraint violation (e.g., duplicate reg_no or user_id)
        error.status = 400;
        error.message = 'Registration number is already registered to another student profile.';
      } else if (error.code === '23503') {
        // Foreign key violation
        error.status = 400;
        error.message = 'Invalid batch, section, advisor, or department assignment.';
      }

      throw error;
    } finally {
      client.release();
    }
  },

  /**
   * Fetches list of all batches.
   */
  getBatches: async () => {
    return await profileRepository.getBatches();
  },

  /**
   * Fetches academic sections.
   */
  getSections: async (batchId) => {
    return await profileRepository.getSections(batchId);
  },

  /**
   * Fetches advisors assigned to a specific section.
   */
  getAdvisors: async (sectionId) => {
    if (!sectionId) {
      const err = new Error('section_id query parameter is required');
      err.status = 400;
      throw err;
    }
    return await profileRepository.getAdvisors(sectionId);
  },

  /**
   * Fetches all departments.
   */
  getDepartments: async () => {
    return await profileRepository.getDepartments();
  },
};
