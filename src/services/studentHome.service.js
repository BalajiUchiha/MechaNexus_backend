import { studentHomeRepository } from '../repositories/studentHome.repository.js';

export const studentHomeService = {
  getStudentHomeData: async (userId) => {
    // 1. Fetch student basic info
    const studentProfile = await studentHomeRepository.getStudentProfile(userId);
    if (!studentProfile) {
      throw new Error('Student profile not found');
    }

    const studentId = studentProfile.student_id;
    const currentSemester = studentProfile.current_semester;

    // 2. Fetch dashboard widgets concurrently
    const [
      academicSummary,
      placementStreak,
      weeklyCompletion,
      todayTasks,
      rankTrend,
      achievementSnapshot
    ] = await Promise.all([
      studentHomeRepository.getAcademicSummary(studentId, currentSemester),
      studentHomeRepository.getPlacementStreak(studentId),
      studentHomeRepository.getPlacementWeeklyCompletion(studentId),
      studentHomeRepository.getTodayTasks(studentId),
      studentHomeRepository.getRankTrend(studentId),
      studentHomeRepository.getAchievementSnapshot(studentId)
    ]);

    // 3. Format payload to align strictly with UI expectations and the API Contract
    return {
      welcome: {
        name: studentProfile.name,
        current_semester: currentSemester
      },
      academic_summary: {
        current_sgpa: parseFloat(academicSummary.current_sgpa || 0),
        previous_sgpa: parseFloat(academicSummary.previous_sgpa || 0),
        cgpa: parseFloat(academicSummary.cgpa || 0),
        improvement: parseFloat(academicSummary.improvement || 0)
      },
      placement_streak: {
        current_streak: parseInt(placementStreak.current_streak || 0, 10),
        best_streak: parseInt(placementStreak.best_streak || 0, 10),
        completed_this_week: parseInt(weeklyCompletion.completed_this_week || 0, 10),
        assigned_this_week: parseInt(weeklyCompletion.assigned_this_week || 0, 10)
      },
      today_tasks: todayTasks.map(t => ({
        task_id: t.task_id,
        task_name: t.task_name,
        task_description: t.task_description || '',
        attachment_required: !!t.attachment_required,
        attachment_uploaded: !!t.attachment_uploaded,
        deadline: t.deadline,
        deadline_missed: !!t.deadline_missed,
        reason_required: !!t.reason_required
      })),
      rank_trend: rankTrend.map(r => ({
        semester: parseInt(r.semester, 10),
        class_rank: parseInt(r.class_rank || 0, 10),
        section_rank: parseInt(r.section_rank || 0, 10)
      })),
      achievement_snapshot: {
        total_approvals: parseInt(achievementSnapshot.total_approvals || 0, 10),
        technical: parseInt(achievementSnapshot.technical || 0, 10),
        cultural: parseInt(achievementSnapshot.cultural || 0, 10),
        sports: parseInt(achievementSnapshot.sports || 0, 10),
        other: parseInt(achievementSnapshot.other || 0, 10)
      }
    };
  }
};
