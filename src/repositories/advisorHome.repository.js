import pool from '../config/db.js';

export const advisorHomeRepository = {
  /**
   * Get advisor profile by user_id
   */
  getAdvisorProfile: async (userId) => {
    const result = await pool.query(
      `SELECT a.advisor_id, a.name
       FROM Advisor a
       WHERE a.user_id = $1`,
      [userId]
    );
    return result.rows[0] || null;
  },

  /**
   * Get all academic years handled by this advisor
   */
  getHandledYears: async (advisorId) => {
    const result = await pool.query(
      `SELECT
         aa.year_of_study AS year,
         curr_sem.sem_number AS semester,
         CASE aa.year_of_study
           WHEN 1 THEN 'I'
           WHEN 2 THEN 'II'
           WHEN 3 THEN 'III'
           WHEN 4 THEN 'IV'
           ELSE ''
         END || ' ' || sec.section_name AS section,
         COALESCE(stats.top_sgpa, 0.0) AS top_sgpa,
         COALESCE(stats.top_cgpa, 0.0) AS top_cgpa,
         COALESCE(stats.avg_improvement, 0.0) AS improvement
       FROM AdvisorAssignment aa
       JOIN Section sec ON aa.section_id = sec.section_id
       JOIN Semester curr_sem ON curr_sem.batch_id = sec.batch_id AND curr_sem.is_current = TRUE
       LEFT JOIN Semester prev_sem ON prev_sem.batch_id = sec.batch_id AND prev_sem.sem_number = curr_sem.sem_number - 1
       LEFT JOIN LATERAL (
         SELECT
           MAX(sr.sgpa) AS top_sgpa,
           MAX(cr.cgpa) AS top_cgpa,
           ROUND(AVG(imp.improvement), 2) AS avg_improvement
         FROM Student st
         LEFT JOIN SGPA_Record sr ON sr.student_id = st.student_id AND sr.semester_id = prev_sem.semester_id
         LEFT JOIN CGPA_Record cr ON cr.student_id = st.student_id AND cr.semester_id = prev_sem.semester_id
         LEFT JOIN vw_sgpa_improvement imp ON imp.student_id = st.student_id AND imp.semester_id = prev_sem.semester_id
         WHERE st.section_id = aa.section_id
       ) stats ON TRUE
       WHERE aa.advisor_id = $1
       ORDER BY aa.year_of_study ASC`,
      [advisorId]
    );
    return result.rows;
  },

  /**
   * Get placement readiness stats (used when advisor handles only 1 year)
   */
  getPlacementReadiness: async (advisorId) => {
    const result = await pool.query(
      `WITH advisor_sec AS (
         SELECT sec.section_id, sec.batch_id
         FROM AdvisorAssignment aa
         JOIN Section sec ON aa.section_id = sec.section_id
         WHERE aa.advisor_id = $1
         LIMIT 1
       ),
       student_stats AS (
         SELECT
           st.student_id,
           st.profile_completed,
           COALESCE(pct.total_pct, 0) AS total_pct,
           COALESCE(pcomp.completed_pct, 0) AS completed_pct,
           CASE
             WHEN COALESCE(pct.total_pct, 0) = 0 THEN 100.0
             ELSE (COALESCE(pcomp.completed_pct, 0)::float / pct.total_pct::float) * 100.0
           END AS completion_rate,
           COALESCE(resume_task.is_completed, FALSE) AS has_completed_resume
         FROM Student st
         CROSS JOIN advisor_sec
         LEFT JOIN (
           SELECT pct_in.batch_id, COUNT(*) AS total_pct
           FROM PlacementCourseTarget pct_in
           JOIN PlacementCourse pc_in ON pct_in.course_id = pc_in.course_id
           GROUP BY pct_in.batch_id
         ) pct ON pct.batch_id = st.batch_id
         LEFT JOIN (
           SELECT pcomp_in.student_id, COUNT(*) AS completed_pct
           FROM PlacementCompletion pcomp_in
           JOIN PlacementCourse pc_in ON pcomp_in.course_id = pc_in.course_id
           WHERE pcomp_in.is_completed = TRUE
           GROUP BY pcomp_in.student_id
         ) pcomp ON pcomp.student_id = st.student_id
         LEFT JOIN LATERAL (
           SELECT tc.is_completed
           FROM Task t
           JOIN TaskCompletion tc ON tc.task_id = t.task_id AND tc.student_id = st.student_id
           WHERE LOWER(t.title) LIKE '%resume%' AND tc.is_completed = TRUE
           LIMIT 1
         ) resume_task ON TRUE
         WHERE st.section_id = advisor_sec.section_id
       )
       SELECT
         COUNT(CASE WHEN completion_rate >= 80.0 THEN 1 END)::int AS placement_ready,
         COUNT(CASE WHEN completion_rate < 80.0 THEN 1 END)::int AS needs_improvement,
         COUNT(CASE WHEN profile_completed = FALSE OR has_completed_resume = FALSE THEN 1 END)::int AS resume_pending,
         COUNT(CASE WHEN completion_rate >= 80.0 AND (profile_completed = TRUE OR has_completed_resume = TRUE) THEN 1 END)::int AS interview_ready
       FROM student_stats`,
      [advisorId]
    );
    return result.rows[0] || {
      placement_ready: 0,
      needs_improvement: 0,
      resume_pending: 0,
      interview_ready: 0
    };
  },

  /**
   * Get advisor tasks with completion stats
   */
  getTasks: async (advisorId) => {
    const result = await pool.query(
      `SELECT
         t.task_id,
         t.title AS task_name,
         t.description AS task_description,
         COALESCE(tcs.completed_count, 0)::int AS completed,
         (COALESCE(tcs.total_targeted, 0) - COALESCE(tcs.completed_count, 0))::int AS remaining,
         t.deadline
       FROM Task t
       LEFT JOIN vw_task_completion_summary tcs ON tcs.task_id = t.task_id
       WHERE t.created_by_advisor_id = $1
       ORDER BY t.deadline ASC`,
      [advisorId]
    );
    return result.rows;
  },

  /**
   * Get performance trend data for a specific handled year
   */
  getPerformanceTrend: async (advisorId) => {
    const result = await pool.query(
      `SELECT
         aa.year_of_study AS year,
         sem.sem_number AS semester,
         COALESCE(stats.top_sgpa, 0.0) AS top_sgpa,
         COALESCE(stats.top_cgpa, 0.0) AS top_cgpa
       FROM AdvisorAssignment aa
       JOIN Section sec ON aa.section_id = sec.section_id
       JOIN Semester sem ON sem.batch_id = sec.batch_id
       JOIN Semester curr_sem ON curr_sem.batch_id = sec.batch_id AND curr_sem.is_current = TRUE
       LEFT JOIN LATERAL (
         SELECT
           MAX(sr.sgpa) AS top_sgpa,
           MAX(cr.cgpa) AS top_cgpa
         FROM Student st
         LEFT JOIN SGPA_Record sr ON sr.student_id = st.student_id AND sr.semester_id = sem.semester_id
         LEFT JOIN CGPA_Record cr ON cr.student_id = st.student_id AND cr.semester_id = sem.semester_id
         WHERE st.section_id = aa.section_id
       ) stats ON TRUE
       WHERE aa.advisor_id = $1 AND sem.sem_number <= curr_sem.sem_number
       ORDER BY aa.year_of_study ASC, sem.sem_number ASC`,
      [advisorId]
    );
    return result.rows;
  },

  /**
   * Get achievement analytics data
   */
  getAchievementAnalytics: async (advisorId) => {
    const result = await pool.query(
      `WITH section_students AS (
         SELECT
           aa.year_of_study AS year,
           st.student_id,
           sec.section_id
         FROM AdvisorAssignment aa
         JOIN Section sec ON aa.section_id = sec.section_id
         JOIN Student st ON st.section_id = sec.section_id
         WHERE aa.advisor_id = $1
       ),
       student_counts AS (
         SELECT
           year,
           COUNT(DISTINCT student_id) AS student_count
         FROM section_students
         GROUP BY year
       ),
       ach_counts AS (
         SELECT
           ss.year,
           COUNT(CASE WHEN LOWER(a.category) = 'technical' THEN 1 END) AS technical,
           COUNT(CASE WHEN LOWER(a.category) = 'cultural' THEN 1 END) AS cultural,
           COUNT(CASE WHEN LOWER(a.category) = 'sports' THEN 1 END) AS sports,
           COUNT(CASE WHEN LOWER(a.category) IN ('leadership', 'other') THEN 1 END) AS other
         FROM section_students ss
         LEFT JOIN Achievement a ON a.student_id = ss.student_id
         GROUP BY ss.year
       )
       SELECT
         ac.year,
         ac.technical AS actual_technical,
         ac.cultural AS actual_cultural,
         ac.sports AS actual_sports,
         ac.other AS actual_other,
         COALESCE(sc.student_count, 0) AS total_students,
         CASE WHEN COALESCE(sc.student_count, 0) = 0 THEN 0.0 ELSE ROUND(ac.technical::numeric / sc.student_count::numeric, 1)::float END AS avg_technical,
         CASE WHEN COALESCE(sc.student_count, 0) = 0 THEN 0.0 ELSE ROUND(ac.cultural::numeric / sc.student_count::numeric, 1)::float END AS avg_cultural,
         CASE WHEN COALESCE(sc.student_count, 0) = 0 THEN 0.0 ELSE ROUND(ac.sports::numeric / sc.student_count::numeric, 1)::float END AS avg_sports,
         CASE WHEN COALESCE(sc.student_count, 0) = 0 THEN 0.0 ELSE ROUND(ac.other::numeric / sc.student_count::numeric, 1)::float END AS avg_other
       FROM ach_counts ac
       LEFT JOIN student_counts sc ON sc.year = ac.year
       ORDER BY ac.year ASC`,
      [advisorId]
    );
    return result.rows;
  },

  /**
   * Get achievement trend data (semester-wise)
   */
  getAchievementTrend: async (advisorId) => {
    const result = await pool.query(
      `WITH section_semesters AS (
         SELECT
           aa.year_of_study AS year,
           sec.section_id,
           sem.semester_id,
           sem.sem_number AS semester
         FROM AdvisorAssignment aa
         JOIN Section sec ON aa.section_id = sec.section_id
         JOIN Semester sem ON sem.batch_id = sec.batch_id
         JOIN Semester curr_sem ON curr_sem.batch_id = sec.batch_id AND curr_sem.is_current = TRUE
         WHERE aa.advisor_id = $1 AND sem.sem_number <= curr_sem.sem_number
       ),
       student_counts AS (
         SELECT
           aa.year_of_study AS year,
           COUNT(DISTINCT st.student_id) AS student_count
         FROM AdvisorAssignment aa
         JOIN Student st ON st.section_id = aa.section_id
         WHERE aa.advisor_id = $1
         GROUP BY aa.year_of_study
       ),
       semester_ach AS (
         SELECT
           ss.year,
           ss.semester,
           COUNT(a.achievement_id) AS actual_count
         FROM section_semesters ss
         JOIN Student st ON st.section_id = ss.section_id
         LEFT JOIN Achievement a ON a.student_id = st.student_id AND a.semester_id = ss.semester_id
         GROUP BY ss.year, ss.semester
       )
       SELECT
         sa.year,
         sa.semester,
         sa.actual_count::int AS actual_count,
         CASE WHEN COALESCE(sc.student_count, 0) = 0 THEN 0.0 ELSE ROUND(sa.actual_count::numeric / sc.student_count::numeric, 1)::float END AS average_count
       FROM semester_ach sa
       LEFT JOIN student_counts sc ON sc.year = sa.year
       ORDER BY sa.year ASC, sa.semester ASC`,
      [advisorId]
    );
    return result.rows;
  },

  /**
   * Get recent approved achievements
   */
  getRecentAchievements: async (advisorId) => {
    const result = await pool.query(
      `SELECT
         st.name AS student_name,
         a.title,
         CASE
           WHEN LOWER(a.category) = 'technical' THEN 'Technical'
           WHEN LOWER(a.category) = 'cultural' THEN 'Cultural'
           WHEN LOWER(a.category) = 'sports' THEN 'Sports'
           ELSE 'Other'
         END AS category,
         a.created_at AS approved_at
       FROM Achievement a
       JOIN Student st ON a.student_id = st.student_id
       JOIN AdvisorAssignment aa ON st.section_id = aa.section_id
       WHERE aa.advisor_id = $1
       ORDER BY a.created_at DESC
       LIMIT 20`,
      [advisorId]
    );
    return result.rows;
  },

  /**
   * Get a task by ID
   */
  getTaskById: async (taskId) => {
    const result = await pool.query(
      `SELECT task_id, title, deadline, created_by_advisor_id
       FROM Task
       WHERE task_id = $1`,
      [taskId]
    );
    return result.rows[0] || null;
  },

  /**
   * Bulk insert notifications for target students who haven't completed a task
   */
  createTaskNotifications: async (taskId, title, message, linkTo) => {
    await pool.query(
      `INSERT INTO Notification (user_id, title, message, type, link_to)
       SELECT
         s.user_id,
         $2 AS title,
         $3 AS message,
         'TASK_REMINDER' AS type,
         $4 AS link_to
       FROM vw_task_target_students vts
       JOIN Student s ON s.student_id = vts.student_id
       WHERE vts.task_id = $1
         AND NOT EXISTS (
           SELECT 1
           FROM TaskCompletion tc
           WHERE tc.task_id = $1
             AND tc.student_id = vts.student_id
             AND tc.is_completed = TRUE
         )`,
      [taskId, title, message, linkTo]
    );
  }
};
