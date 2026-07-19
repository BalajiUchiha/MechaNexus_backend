import { hodHomeRepository } from '../repositories/hodHome.repository.js';

export const hodHomeService = {
  getHodHomeDashboard: async (userId) => {
    // 1. Fetch HOD profile and department details
    const profile = await hodHomeRepository.getHodProfile(userId);
    if (!profile) {
      throw new Error('HOD profile not found');
    }

    const { dept_id, hod_name, dept_name } = profile;

    // 2. Fetch all dashboard components concurrently
    const [
      yearSummaryRows,
      academicTrendRows,
      arrearTrendCounts,
      arrearCurrentSummary,
      achievementStats,
      recentActivities
    ] = await Promise.all([
      hodHomeRepository.getYearSummaryStats(dept_id),
      hodHomeRepository.getAcademicTrend(dept_id),
      hodHomeRepository.getArrearTrendCounts(dept_id),
      hodHomeRepository.getArrearCurrentSummary(dept_id),
      hodHomeRepository.getAchievementStats(dept_id),
      hodHomeRepository.getRecentActivities(dept_id)
    ]);

    // 3. Build active cohorts mapping based on database year summaries
    // Map of year (1-4) to current semester number
    const activeSemesters = {};
    yearSummaryRows.forEach(row => {
      activeSemesters[row.year] = row.current_semester;
    });

    // 4. Construct year_summary array (always return exactly 4 cards for years 1, 2, 3, 4)
    const year_summary = [1, 2, 3, 4].map(y => {
      const row = yearSummaryRows.find(r => r.year === y);
      if (row) {
        return {
          year: y,
          current_semester: parseInt(row.current_semester, 10),
          top_cgpa: parseFloat(row.top_cgpa || 0),
          previous_sem_top_sgpa: parseFloat(row.previous_sem_top_sgpa || 0),
          improvement: parseFloat(row.improvement || 0),
          arrear_students: parseInt(row.arrear_students || 0, 10),
          arrear_trend: parseInt(row.arrear_trend || 0, 10)
        };
      }
      // Default structure if batch is not active or missing
      return {
        year: y,
        current_semester: null,
        top_cgpa: 0.00,
        previous_sem_top_sgpa: 0.00,
        improvement: 0.00,
        arrear_students: 0,
        arrear_trend: 0
      };
    });

    // 5. Build academic_trend structure (keys 1, 2, 3, 4)
    const academic_trend = {
      selected_year: 2, // Default/Fallback as per UI Contract selection
      by_year: {}
    };

    [1, 2, 3, 4].forEach(y => {
      academic_trend.by_year[y] = {
        cgpa: [],
        sgpa: []
      };
    });

    academicTrendRows.forEach(row => {
      const y = row.year_of_study;
      if (academic_trend.by_year[y]) {
        academic_trend.by_year[y].cgpa.push({
          semester: parseInt(row.semester, 10),
          value: parseFloat(row.cgpa_value || 0)
        });
        academic_trend.by_year[y].sgpa.push({
          semester: parseInt(row.semester, 10),
          value: parseFloat(row.sgpa_value || 0)
        });
      }
    });

    // 6. Build arrear_trend structure (keys "all", 1, 2, 3, 4)
    const arrear_trend = {
      selected_year: 2,
      current_semester: activeSemesters[2] || null,
      by_year: {
        all: {
          current_arrear_students: 0,
          improvement: 0,
          arrear_count: [],
          cleared_count: []
        }
      }
    };

    [1, 2, 3, 4].forEach(y => {
      arrear_trend.by_year[y] = {
        current_arrear_students: 0,
        improvement: 0,
        arrear_count: [],
        cleared_count: []
      };
    });

    // Map year summary numbers to arrear summary
    arrearCurrentSummary.forEach(row => {
      const y = row.year;
      if (arrear_trend.by_year[y]) {
        arrear_trend.by_year[y].current_arrear_students = parseInt(row.current_arrear_students || 0, 10);
        arrear_trend.by_year[y].improvement = parseInt(row.improvement || 0, 10);
      }
      arrear_trend.by_year.all.current_arrear_students += parseInt(row.current_arrear_students || 0, 10);
      arrear_trend.by_year.all.improvement += parseInt(row.improvement || 0, 10);
    });

    // Map semester-wise counts
    const tempAllArrearCounts = {};
    const tempAllClearedCounts = {};

    arrearTrendCounts.forEach(row => {
      const y = row.year_of_study;
      const sem = parseInt(row.semester, 10);
      const count = parseInt(row.arrear_count || 0, 10);
      const cleared = parseInt(row.cleared_count || 0, 10);

      if (arrear_trend.by_year[y]) {
        arrear_trend.by_year[y].arrear_count.push({ semester: sem, count });
        arrear_trend.by_year[y].cleared_count.push({ semester: sem, count: cleared });
      }

      // Aggregate for "all"
      tempAllArrearCounts[sem] = (tempAllArrearCounts[sem] || 0) + count;
      tempAllClearedCounts[sem] = (tempAllClearedCounts[sem] || 0) + cleared;
    });

    // Sort and push to "all" lists
    Object.keys(tempAllArrearCounts).sort((a, b) => a - b).forEach(semStr => {
      const sem = parseInt(semStr, 10);
      arrear_trend.by_year.all.arrear_count.push({ semester: sem, count: tempAllArrearCounts[sem] });
      arrear_trend.by_year.all.cleared_count.push({ semester: sem, count: tempAllClearedCounts[sem] });
    });

    // 7. Build achievement_summary structure (keys "all", 1, 2, 3, 4)
    const initAchievementSem = () => ({
      overall: 0,
      improvement: 0,
      technical: 0,
      sports: 0,
      leadership: 0,
      cultural: 0,
      research: 0,
      other: 0
    });

    const achievement_summary = {
      selected_year: 2,
      by_year: {
        all: {
          current_semester: initAchievementSem(),
          previous_semester: initAchievementSem()
        }
      }
    };

    [1, 2, 3, 4].forEach(y => {
      achievement_summary.by_year[y] = {
        current_semester: initAchievementSem(),
        previous_semester: initAchievementSem()
      };
    });

    // Group stats by year and semester number
    // We need to calculate overall totals for:
    // C = Current, P = Previous (C-1), PP = Semester before previous (C-2)
    const achievementsMap = {};

    achievementStats.forEach(row => {
      const y = row.year_of_study;
      const sem = parseInt(row.sem_number, 10);
      const category = (row.category || '').toLowerCase();
      const count = parseInt(row.count || 0, 10);

      if (!achievementsMap[y]) achievementsMap[y] = {};
      if (!achievementsMap[y][sem]) achievementsMap[y][sem] = {};
      achievementsMap[y][sem][category] = (achievementsMap[y][sem][category] || 0) + count;
    });

    // For "all" semester calculations
    const allSemesterOverall = {};

    [1, 2, 3, 4].forEach(y => {
      const currentSem = activeSemesters[y];
      if (!currentSem) return; // Batch not active

      const C = currentSem;
      const P = currentSem - 1;
      const PP = currentSem - 2;

      const getSemData = (semNum) => {
        const data = achievementsMap[y]?.[semNum] || {};
        const categories = ['technical', 'cultural', 'sports', 'leadership', 'research', 'other'];
        const formatted = {};
        let overall = 0;
        categories.forEach(cat => {
          const val = data[cat] || 0;
          formatted[cat] = val;
          overall += val;
        });
        formatted.overall = overall;
        return formatted;
      };

      const cData = getSemData(C);
      const pData = getSemData(P);
      const ppData = getSemData(PP);

      // Populate current and previous semester for this year
      achievement_summary.by_year[y].current_semester = {
        ...cData,
        improvement: cData.overall - pData.overall
      };

      achievement_summary.by_year[y].previous_semester = {
        ...pData,
        improvement: pData.overall - ppData.overall
      };

      // Accumulate for "all"
      const accumulate = (dest, source) => {
        dest.overall += source.overall;
        ['technical', 'cultural', 'sports', 'leadership', 'research', 'other'].forEach(cat => {
          dest[cat] += source[cat];
        });
      };

      accumulate(achievement_summary.by_year.all.current_semester, cData);
      accumulate(achievement_summary.by_year.all.previous_semester, pData);

      // Track PP overall across all years to calculate "all" previous_semester improvement later
      allSemesterOverall.PP = (allSemesterOverall.PP || 0) + ppData.overall;
    });

    // Calculate improvements for "all"
    achievement_summary.by_year.all.current_semester.improvement = 
      achievement_summary.by_year.all.current_semester.overall - achievement_summary.by_year.all.previous_semester.overall;

    achievement_summary.by_year.all.previous_semester.improvement = 
      achievement_summary.by_year.all.previous_semester.overall - (allSemesterOverall.PP || 0);

    // 8. Format recent activities (limit to 20 records)
    const formattedActivities = recentActivities.map(activity => ({
      activity_type: activity.activity_type,
      student_name: activity.student_name,
      description: activity.description || '',
      created_at: activity.created_at
    }));

    return {
      welcome: {
        hod_name
      },
      year_summary,
      academic_trend,
      arrear_trend,
      achievement_summary,
      recent_activities: formattedActivities
    };
  }
};
