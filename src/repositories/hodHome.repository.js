import pool from '../config/db.js';

export const hodHomeRepository = {
  getHodProfile: async (userId) => {
    const query = `
      SELECT h.hod_id, h.name AS hod_name, h.dept_id, d.dept_name
      FROM HOD h
      JOIN Department d ON h.dept_id = d.dept_id
      WHERE h.user_id = $1
    `;
    const result = await pool.query(query, [userId]);
    return result.rows[0] || null;
  },

  getYearSummaryStats: async (deptId) => {
    const query = `
      WITH active_batches AS (
        SELECT 
          b.batch_id, 
          b.batch_name,
          (ceil(sem.sem_number::numeric / 2.0))::integer AS year_of_study,
          sem.sem_number AS current_semester_no,
          sem.semester_id AS current_semester_id,
          (SELECT semester_id FROM Semester prev_sem 
           WHERE prev_sem.batch_id = b.batch_id AND prev_sem.sem_number = sem.sem_number - 1) AS previous_semester_id,
          sem.start_date
        FROM Batch b
        JOIN Semester sem ON sem.batch_id = b.batch_id AND sem.is_current = TRUE
        WHERE b.dept_id = $1 AND b.is_active = TRUE
      ),
      batch_top_cgpa AS (
        SELECT 
          st.batch_id,
          COALESCE(MAX(cr.cgpa), 0.0) AS top_cgpa
        FROM Student st
        LEFT JOIN LATERAL (
          SELECT cgpa FROM CGPA_Record c 
          WHERE c.student_id = st.student_id 
          ORDER BY c.calculated_at DESC LIMIT 1
        ) cr ON TRUE
        GROUP BY st.batch_id
      ),
      batch_top_sgpa AS (
        SELECT 
          ab.batch_id,
          COALESCE((SELECT MAX(sgpa) FROM SGPA_Record WHERE semester_id = ab.current_semester_id), 0.0) AS top_sgpa_current_sem,
          COALESCE((SELECT MAX(sgpa) FROM SGPA_Record WHERE semester_id = ab.previous_semester_id), 0.0) AS top_sgpa_prev_sem
        FROM active_batches ab
      ),
      batch_arrear_students AS (
        SELECT 
          st.batch_id,
          COUNT(DISTINCT st.student_id) AS arrear_students
        FROM Student st
        JOIN Grade g ON st.student_id = g.student_id
        WHERE g.is_arrear = TRUE
        GROUP BY st.batch_id
      ),
      batch_arrear_trend AS (
        SELECT 
          ab.batch_id,
          COALESCE((
            SELECT COUNT(*) 
            FROM Grade g 
            JOIN SemesterSubject ss ON g.sem_subject_id = ss.sem_subject_id
            WHERE ss.semester_id = ab.current_semester_id AND g.is_arrear = TRUE
          ), 0) AS new_arrears,
          COALESCE((
            SELECT COUNT(*) 
            FROM Grade g
            JOIN SemesterSubject ss ON g.sem_subject_id = ss.sem_subject_id
            JOIN Semester sem ON ss.semester_id = sem.semester_id
            WHERE sem.batch_id = ab.batch_id AND sem.sem_number < ab.current_semester_no 
              AND g.cleared_at >= COALESCE(ab.start_date, NOW() - INTERVAL '6 months')
          ), 0) AS cleared_old_arrears
        FROM active_batches ab
      )
      SELECT 
        ab.year_of_study AS year,
        ab.current_semester_no AS current_semester,
        COALESCE(btc.top_cgpa, 0.0)::numeric AS top_cgpa,
        COALESCE(bts.top_sgpa_prev_sem, 0.0)::numeric AS previous_sem_top_sgpa,
        (CASE 
          WHEN bts.top_sgpa_current_sem IS NULL OR bts.top_sgpa_current_sem = 0.0 THEN 0.0
          ELSE (bts.top_sgpa_current_sem - COALESCE(bts.top_sgpa_prev_sem, 0.0))
        END)::numeric AS improvement,
        COALESCE(bas.arrear_students, 0)::integer AS arrear_students,
        (COALESCE(bat.new_arrears, 0) - COALESCE(bat.cleared_old_arrears, 0))::integer AS arrear_trend
      FROM active_batches ab
      LEFT JOIN batch_top_cgpa btc ON ab.batch_id = btc.batch_id
      LEFT JOIN batch_top_sgpa bts ON ab.batch_id = bts.batch_id
      LEFT JOIN batch_arrear_students bas ON ab.batch_id = bas.batch_id
      LEFT JOIN batch_arrear_trend bat ON ab.batch_id = bat.batch_id;
    `;
    const result = await pool.query(query, [deptId]);
    return result.rows;
  },

  getAcademicTrend: async (deptId) => {
    const query = `
      SELECT 
        (ceil(sem.sem_number::numeric / 2.0))::integer AS year_of_study,
        sem.sem_number AS semester,
        ROUND(AVG(sr.sgpa), 2) AS sgpa_value,
        ROUND(AVG(cr.cgpa), 2) AS cgpa_value
      FROM Batch b
      JOIN Semester sem ON sem.batch_id = b.batch_id
      LEFT JOIN SGPA_Record sr ON sr.semester_id = sem.semester_id
      LEFT JOIN CGPA_Record cr ON cr.semester_id = sem.semester_id
      WHERE b.dept_id = $1 AND b.is_active = TRUE
        AND sem.sem_number < (
          SELECT sem2.sem_number FROM Semester sem2 
          WHERE sem2.batch_id = b.batch_id AND sem2.is_current = TRUE
        )
      GROUP BY year_of_study, sem.sem_number
      ORDER BY year_of_study, sem.sem_number;
    `;
    const result = await pool.query(query, [deptId]);
    return result.rows;
  },

  getArrearTrendCounts: async (deptId) => {
    const query = `
      SELECT 
        (ceil(sem.sem_number::numeric / 2.0))::integer AS year_of_study,
        sem.sem_number AS semester,
        COUNT(g.grade_id)::integer AS arrear_count,
        COUNT(g.grade_id) FILTER (WHERE g.cleared_at IS NOT NULL)::integer AS cleared_count
      FROM Batch b
      JOIN Semester sem ON sem.batch_id = b.batch_id
      JOIN Student st ON st.batch_id = b.batch_id
      JOIN Grade g ON st.student_id = g.student_id
      JOIN SemesterSubject ss ON g.sem_subject_id = ss.sem_subject_id AND ss.semester_id = sem.semester_id
      WHERE b.dept_id = $1 AND b.is_active = TRUE
        -- An arrear record has is_arrear = TRUE OR cleared_at IS NOT NULL (it was an arrear originally)
        AND (g.is_arrear = TRUE OR g.cleared_at IS NOT NULL)
        AND sem.sem_number < (
          SELECT sem2.sem_number FROM Semester sem2 
          WHERE sem2.batch_id = b.batch_id AND sem2.is_current = TRUE
        )
      GROUP BY year_of_study, sem.sem_number
      ORDER BY year_of_study, sem.sem_number;
    `;
    const result = await pool.query(query, [deptId]);
    return result.rows;
  },

  getArrearCurrentSummary: async (deptId) => {
    const query = `
      WITH active_batches AS (
        SELECT 
          b.batch_id,
          (ceil(sem.sem_number::numeric / 2.0))::integer AS year_of_study,
          sem.sem_number AS current_semester_no,
          sem.semester_id AS current_semester_id,
          sem.start_date
        FROM Batch b
        JOIN Semester sem ON sem.batch_id = b.batch_id AND sem.is_current = TRUE
        WHERE b.dept_id = $1 AND b.is_active = TRUE
      ),
      batch_active_arrear_students AS (
        SELECT 
          st.batch_id,
          COUNT(DISTINCT st.student_id) AS current_arrear_students
        FROM Student st
        JOIN Grade g ON st.student_id = g.student_id
        WHERE g.is_arrear = TRUE
        GROUP BY st.batch_id
      ),
      batch_improvement AS (
        SELECT 
          ab.batch_id,
          COALESCE((
            SELECT COUNT(*) 
            FROM Grade g 
            JOIN SemesterSubject ss ON g.sem_subject_id = ss.sem_subject_id
            WHERE ss.semester_id = ab.current_semester_id AND g.is_arrear = TRUE
          ), 0) AS new_arrears,
          COALESCE((
            SELECT COUNT(*) 
            FROM Grade g
            JOIN SemesterSubject ss ON g.sem_subject_id = ss.sem_subject_id
            JOIN Semester sem ON ss.semester_id = sem.semester_id
            WHERE sem.batch_id = ab.batch_id AND sem.sem_number < ab.current_semester_no 
              AND g.cleared_at >= COALESCE(ab.start_date, NOW() - INTERVAL '6 months')
          ), 0) AS cleared_old_arrears
        FROM active_batches ab
      )
      SELECT 
        ab.year_of_study AS year,
        COALESCE(bas.current_arrear_students, 0)::integer AS current_arrear_students,
        (COALESCE(bi.new_arrears, 0) - COALESCE(bi.cleared_old_arrears, 0))::integer AS improvement
      FROM active_batches ab
      LEFT JOIN batch_active_arrear_students bas ON ab.batch_id = bas.batch_id
      LEFT JOIN batch_improvement bi ON ab.batch_id = bi.batch_id;
    `;
    const result = await pool.query(query, [deptId]);
    return result.rows;
  },

  getAchievementStats: async (deptId) => {
    const query = `
      SELECT 
        st.batch_id,
        (ceil(sem.sem_number::numeric / 2.0))::integer AS year_of_study,
        sem.sem_number,
        ach.category,
        COUNT(*)::integer AS count
      FROM Achievement ach
      JOIN Student st ON ach.student_id = st.student_id
      JOIN Semester sem ON ach.semester_id = sem.semester_id
      WHERE st.dept_id = $1
      GROUP BY st.batch_id, year_of_study, sem.sem_number, ach.category;
    `;
    const result = await pool.query(query, [deptId]);
    return result.rows;
  },

  getRecentActivities: async (deptId) => {
    const query = `
      SELECT 
        CASE 
          WHEN da.activity_type = 'ACHIEVEMENT_ADDED' THEN 'ACHIEVEMENT'
          ELSE da.activity_type
        END AS activity_type,
        s.name AS student_name,
        da.description,
        da.created_at
      FROM DepartmentActivity da
      JOIN Student s ON da.student_id = s.student_id
      WHERE s.dept_id = $1
      ORDER BY da.created_at DESC
      LIMIT 20
    `;
    const result = await pool.query(query, [deptId]);
    return result.rows;
  }
};
