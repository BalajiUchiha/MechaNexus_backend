import pool from '../config/db.js';

export const authRepository = {
  // Queries AppUser and role tables to aggregate all login fields in a single query
  findUserByEmail: async (email) => {
    const text = `
      SELECT 
        u.user_id,
        COALESCE(s.name, a.name, h.name, t.name) AS name,
        u.email,
        u.password_hash,
        u.role,
        u.profile_completed AS profile_completed,
        u.is_active AS status
      FROM AppUser u
      LEFT JOIN Student s ON u.user_id = s.user_id
      LEFT JOIN Advisor a ON u.user_id = a.user_id
      LEFT JOIN HOD h ON u.user_id = h.user_id
      LEFT JOIN Tutor t ON u.user_id = t.user_id
      WHERE u.email = $1
    `;
    const result = await pool.query(text, [email]);
    return result.rows[0] || null;
  },

  // Calls the existing database stored procedure for auditing last login timestamps
  updateLastLogin: async (userId) => {
    const text = 'CALL sp_update_last_login($1)';
    await pool.query(text, [userId]);
  }
};
