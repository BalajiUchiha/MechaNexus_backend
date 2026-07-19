import pool from '../config/db.js';

export const studentHomeRepository = {
  getStudentProfile: async (userId) => {
    const text = `
      SELECT student_id, name, current_semester_no AS current_semester 
      FROM Student 
      WHERE user_id = $1
    `;
    const result = await pool.query(text, [userId]);
    return result.rows[0] || null;
  },

  getAcademicSummary: async (studentId, currentSemester) => {
    const text = `
      SELECT 
        COALESCE(curr_sgpa.sgpa, 0.0) AS current_sgpa,
        COALESCE(prev_sgpa.sgpa, 0.0) AS previous_sgpa,
        COALESCE(latest_cgpa.cgpa, 0.0) AS cgpa,
        COALESCE(ROUND(curr_sgpa.sgpa - prev_sgpa.sgpa, 2), 0.0) AS improvement
      FROM Student s
      LEFT JOIN Semester curr_sem ON curr_sem.batch_id = s.batch_id AND curr_sem.sem_number = $2 - 1
      LEFT JOIN SGPA_Record curr_sgpa ON curr_sgpa.student_id = s.student_id AND curr_sgpa.semester_id = curr_sem.semester_id
      LEFT JOIN Semester prev_sem ON prev_sem.batch_id = s.batch_id AND prev_sem.sem_number = $2 - 2
      LEFT JOIN SGPA_Record prev_sgpa ON prev_sgpa.student_id = s.student_id AND prev_sgpa.semester_id = prev_sem.semester_id
      LEFT JOIN LATERAL (
        SELECT cgpa 
        FROM CGPA_Record c 
        WHERE c.student_id = s.student_id 
        ORDER BY calculated_at DESC LIMIT 1
      ) latest_cgpa ON TRUE
      WHERE s.student_id = $1
    `;
    const result = await pool.query(text, [studentId, currentSemester]);
    return result.rows[0];
  },

  getPlacementStreak: async (studentId) => {
    const text = `
      WITH latest_test AS (
         SELECT COALESCE(MAX(test_date), CURRENT_DATE) AS latest_date FROM PlacementCourse
      ),
      completions AS (
         SELECT pc.student_id, pcs.test_date,
             pcs.test_date - (ROW_NUMBER() OVER (PARTITION BY pc.student_id ORDER BY pcs.test_date))::int AS grp
         FROM PlacementCompletion pc
         JOIN PlacementCourse pcs ON pc.course_id = pcs.course_id
         WHERE pc.is_completed = TRUE AND pc.student_id = $1
      ),
      streaks AS (
         SELECT student_id, grp, COUNT(*) AS streak_length, MAX(test_date) AS streak_end
         FROM completions
         GROUP BY student_id, grp
      )
      SELECT 
        COALESCE((SELECT MAX(streak_length) FROM streaks), 0) AS best_streak,
        COALESCE((SELECT streak_length FROM streaks s CROSS JOIN latest_test lt WHERE s.streak_end = lt.latest_date LIMIT 1), 0) AS current_streak
    `;
    const result = await pool.query(text, [studentId]);
    return result.rows[0];
  },

  getPlacementWeeklyCompletion: async (studentId) => {
    const text = `
      SELECT 
        COUNT(pc.course_id)::int AS assigned_this_week,
        COALESCE(SUM(CASE WHEN pcomp.is_completed = TRUE THEN 1 ELSE 0 END), 0)::int AS completed_this_week
      FROM PlacementCourse pc
      JOIN PlacementCourseTarget pct ON pc.course_id = pct.course_id
      JOIN Student s ON s.batch_id = pct.batch_id
      LEFT JOIN PlacementCompletion pcomp ON pcomp.course_id = pc.course_id AND pcomp.student_id = s.student_id
      WHERE s.student_id = $1
        AND pc.test_date >= DATE_TRUNC('week', CURRENT_DATE)::date
        AND pc.test_date < (DATE_TRUNC('week', CURRENT_DATE) + INTERVAL '1 week')::date
    `;
    const result = await pool.query(text, [studentId]);
    return result.rows[0];
  },

  getTodayTasks: async (studentId) => {
    const text = `
      SELECT 
        t.task_id,
        t.title AS task_name,
        t.description AS task_description,
        CASE WHEN t.task_type IN ('DOCUMENT_SUBMISSION', 'ACADEMIC') THEN TRUE ELSE FALSE END AS attachment_required,
        COALESCE(tc.submission_file IS NOT NULL, FALSE) AS attachment_uploaded,
        t.deadline,
        CASE WHEN t.deadline < NOW() THEN TRUE ELSE FALSE END AS deadline_missed,
        CASE WHEN t.deadline < NOW() AND COALESCE(tc.is_completed, FALSE) = FALSE THEN TRUE ELSE FALSE END AS reason_required
      FROM Task t
      JOIN vw_task_target_students vts ON t.task_id = vts.task_id
      LEFT JOIN TaskCompletion tc ON tc.task_id = t.task_id AND tc.student_id = vts.student_id
      WHERE vts.student_id = $1
      ORDER BY t.deadline ASC
    `;
    const result = await pool.query(text, [studentId]);
    return result.rows;
  },

  getRankTrend: async (studentId) => {
    const text = `
      SELECT 
        sem.sem_number AS semester,
        cr.class_rank,
        sr.section_rank
      FROM Semester sem
      JOIN Student s ON s.student_id = $1
      LEFT JOIN vw_sgpa_class_rank cr ON cr.semester_id = sem.semester_id AND cr.student_id = s.student_id
      LEFT JOIN vw_sgpa_section_rank sr ON sr.semester_id = sem.semester_id AND sr.student_id = s.student_id
      WHERE sem.batch_id = s.batch_id AND sem.sem_number <= s.current_semester_no - 1
      ORDER BY sem.sem_number
    `;
    const result = await pool.query(text, [studentId]);
    return result.rows;
  },

  getAchievementSnapshot: async (studentId) => {
    const text = `
      SELECT 
        COALESCE(COUNT(*), 0)::int AS total_approvals,
        COALESCE(SUM(CASE WHEN LOWER(category) = 'technical' THEN 1 ELSE 0 END), 0)::int AS technical,
        COALESCE(SUM(CASE WHEN LOWER(category) = 'cultural' THEN 1 ELSE 0 END), 0)::int AS cultural,
        COALESCE(SUM(CASE WHEN LOWER(category) = 'sports' THEN 1 ELSE 0 END), 0)::int AS sports,
        COALESCE(SUM(CASE WHEN LOWER(category) IN ('leadership', 'other') THEN 1 ELSE 0 END), 0)::int AS other
      FROM Achievement
      WHERE student_id = $1
    `;
    const result = await pool.query(text, [studentId]);
    return result.rows[0];
  }
};
