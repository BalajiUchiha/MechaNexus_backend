import pool from '../config/db.js';

export const profileRepository = {
  /**
   * Finds a user by ID to check authentication and completion status.
   */
  findUserById: async (userId) => {
    const text = 'SELECT user_id, email, role, profile_completed FROM AppUser WHERE user_id = $1';
    const result = await pool.query(text, [userId]);
    return result.rows[0] || null;
  },

  /**
   * Invokes the stored procedure to complete student profile creation.
   */
  completeStudentProfile: async (client, userId, profile) => {
    const queryText = `
      CALL sp_complete_student_profile(
        $1::int, $2::varchar, $3::varchar, $4::varchar, $5::varchar, 
        $6::varchar, $7::text, $8::int, $9::int, $10::varchar, 
        $11::varchar, $12::int, $13::int
      )
    `;
    const params = [
      userId,
      profile.reg_no,
      profile.name,
      profile.gender,
      profile.mobile,
      profile.emergency_contact,
      profile.residential_address,
      Number(profile.batch_id),
      Number(profile.section_id),
      profile.student_type,
      profile.type_quota,
      Number(profile.advisor_id),
      Number(profile.department_id),
    ];
    await client.query(queryText, params);
  },

  /**
   * Inserts or updates an advisor profile record.
   */
  upsertAdvisorProfile: async (client, userId, profile) => {
    const queryText = `
      INSERT INTO Advisor (user_id, name, mobile, cabin)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (user_id) 
      DO UPDATE SET name = EXCLUDED.name, mobile = EXCLUDED.mobile, cabin = EXCLUDED.cabin
    `;
    const params = [userId, profile.name, profile.mobile, profile.office_room];
    await client.query(queryText, params);
  },

  /**
   * Inserts or updates an HOD profile record.
   */
  upsertHodProfile: async (client, userId, profile) => {
    const queryText = `
      INSERT INTO HOD (user_id, dept_id, name, mobile, cabin)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (user_id) 
      DO UPDATE SET dept_id = EXCLUDED.dept_id, name = EXCLUDED.name, mobile = EXCLUDED.mobile, cabin = EXCLUDED.cabin
    `;
    const params = [userId, Number(profile.department_id), profile.name, profile.mobile, profile.office_room];
    await client.query(queryText, params);
  },

  /**
   * Marks a user's profile as completed in the AppUser table.
   */
  markProfileCompleted: async (client, userId) => {
    const queryText = 'UPDATE AppUser SET profile_completed = TRUE WHERE user_id = $1';
    await client.query(queryText, [userId]);
  },

  /**
   * Fetches list of all academic batches.
   */
  getBatches: async () => {
    const text = 'SELECT batch_id, dept_id, start_year, end_year, batch_name, is_active FROM Batch ORDER BY start_year DESC';
    const result = await pool.query(text);
    return result.rows;
  },

  /**
   * Fetches academic sections, optionally filtered by batch_id.
   */
  getSections: async (batchId) => {
    let text = 'SELECT section_id, batch_id, section_name FROM Section';
    const params = [];
    if (batchId) {
      text += ' WHERE batch_id = $1';
      params.push(Number(batchId));
    }
    text += ' ORDER BY section_name';
    const result = await pool.query(text, params);
    return result.rows;
  },

  /**
   * Fetches advisors assigned to a specific section.
   */
  getAdvisors: async (sectionId) => {
    const text = `
      SELECT a.advisor_id, a.name, a.mobile
      FROM Advisor a
      JOIN AdvisorAssignment aa ON a.advisor_id = aa.advisor_id
      WHERE aa.section_id = $1
      ORDER BY a.name
    `;
    const result = await pool.query(text, [Number(sectionId)]);
    return result.rows;
  },

  /**
   * Fetches all departments.
   */
  getDepartments: async () => {
    const text = 'SELECT dept_id, dept_name FROM Department ORDER BY dept_name';
    const result = await pool.query(text);
    return result.rows;
  },
};
