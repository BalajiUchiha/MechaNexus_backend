import { advisorHomeRepository } from '../repositories/advisorHome.repository.js';

export const advisorHomeService = {
  getAdvisorHomeData: async (userId) => {
    // 1. Fetch advisor basic info
    const advisorProfile = await advisorHomeRepository.getAdvisorProfile(userId);
    if (!advisorProfile) {
      throw new Error('Advisor profile not found');
    }

    const advisorId = advisorProfile.advisor_id;

    // 2. Fetch handled years to determine conditional layout loading
    const handledYears = await advisorHomeRepository.getHandledYears(advisorId);
    const selectedYear = handledYears.length > 0 ? handledYears[0].year : null;

    // 3. Concurrently fetch all other dashboard widgets
    const [
      placementReadiness,
      tasks,
      performanceTrend,
      achievementAnalytics,
      achievementTrend,
      recentAchievements
    ] = await Promise.all([
      handledYears.length === 1 ? advisorHomeRepository.getPlacementReadiness(advisorId) : Promise.resolve(null),
      advisorHomeRepository.getTasks(advisorId),
      advisorHomeRepository.getPerformanceTrend(advisorId),
      advisorHomeRepository.getAchievementAnalytics(advisorId),
      advisorHomeRepository.getAchievementTrend(advisorId),
      advisorHomeRepository.getRecentAchievements(advisorId)
    ]);

    // 4. Group performance trend by year
    const performanceByYear = {};
    performanceTrend.forEach(pt => {
      if (!performanceByYear[pt.year]) {
        performanceByYear[pt.year] = [];
      }
      performanceByYear[pt.year].push({
        semester: parseInt(pt.semester, 10),
        top_sgpa: parseFloat(pt.top_sgpa || 0),
        top_cgpa: parseFloat(pt.top_cgpa || 0)
      });
    });

    // 5. Group achievement analytics and trends by year
    const achievementByYear = {};
    achievementAnalytics.forEach(aa => {
      achievementByYear[aa.year] = {
        average_counts: {
          technical: parseFloat(aa.avg_technical || 0),
          cultural: parseFloat(aa.avg_cultural || 0),
          sports: parseFloat(aa.avg_sports || 0),
          other: parseFloat(aa.avg_other || 0)
        },
        actual_counts: {
          technical: parseInt(aa.actual_technical || 0, 10),
          cultural: parseInt(aa.actual_cultural || 0, 10),
          sports: parseInt(aa.actual_sports || 0, 10),
          other: parseInt(aa.actual_other || 0, 10)
        }
      };
    });

    const trendByYear = {};
    achievementTrend.forEach(at => {
      if (!trendByYear[at.year]) {
        trendByYear[at.year] = [];
      }
      trendByYear[at.year].push({
        semester: parseInt(at.semester, 10),
        average_count: parseFloat(at.average_count || 0),
        actual_count: parseInt(at.actual_count || 0, 10)
      });
    });

    // 6. Format payload matching API contract
    const responsePayload = {
      welcome: {
        advisor_name: advisorProfile.name
      },
      handled_years: handledYears.map(hy => ({
        year: parseInt(hy.year, 10),
        semester: parseInt(hy.semester, 10),
        section: hy.section,
        top_sgpa: parseFloat(hy.top_sgpa || 0),
        top_cgpa: parseFloat(hy.top_cgpa || 0),
        improvement: parseFloat(hy.improvement || 0)
      })),
      tasks: tasks.map(t => ({
        task_id: t.task_id,
        task_name: t.task_name,
        task_description: t.task_description || '',
        completed: parseInt(t.completed || 0, 10),
        remaining: parseInt(t.remaining || 0, 10),
        deadline: t.deadline
      })),
      performance: {
        selected_year: selectedYear,
        by_year: performanceByYear
      },
      achievement_analytics: {
        selected_year: selectedYear,
        by_year: achievementByYear,
        trend_by_year: trendByYear,
        recent_achievements: recentAchievements.map(ra => ({
          student_name: ra.student_name,
          title: ra.title,
          category: ra.category,
          approved_at: ra.approved_at
        }))
      }
    };

    // If advisor handles exactly one academic year, include placement readiness card metrics
    if (handledYears.length === 1 && placementReadiness) {
      responsePayload.placement_readiness = {
        placement_ready: parseInt(placementReadiness.placement_ready || 0, 10),
        needs_improvement: parseInt(placementReadiness.needs_improvement || 0, 10),
        resume_pending: parseInt(placementReadiness.resume_pending || 0, 10),
        interview_ready: parseInt(placementReadiness.interview_ready || 0, 10)
      };
    }

    return responsePayload;
  },

  notifyStudentsForTask: async (userId, taskId) => {
    // 1. Fetch advisor basic info
    const advisorProfile = await advisorHomeRepository.getAdvisorProfile(userId);
    if (!advisorProfile) {
      throw new Error('Advisor profile not found');
    }

    const advisorId = advisorProfile.advisor_id;

    // 2. Fetch the task details to verify ownership and construct notifications
    const task = await advisorHomeRepository.getTaskById(taskId);
    if (!task) {
      throw new Error('Task not found');
    }
    if (task.created_by_advisor_id !== advisorId) {
      throw new Error('Unauthorized task access');
    }

    // 3. Construct message payload details
    const title = `Task Reminder: ${task.title}`;
    const formattedDeadline = new Date(task.deadline).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
    const message = `Reminder: Please complete your task "${task.title}". The deadline is ${formattedDeadline}.`;
    const linkTo = `/student/home`;

    // 4. Create database notification records for non-completed students
    await advisorHomeRepository.createTaskNotifications(taskId, title, message, linkTo);

    return {
      success: true,
      message: 'Reminders sent to all pending students.'
    };
  }
};
