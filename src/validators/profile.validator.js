/**
 * Validates the profile completion request payload based on the user role.
 * 
 * @param {string} role - The role of the user (STUDENT, ADVISOR, HOD)
 * @param {object} profile - The profile details from request body
 * @returns {string[]} An array of validation error messages, empty if valid.
 */
export const validateProfileComplete = (role, profile) => {
  const errors = [];

  if (!role) {
    errors.push('role is required');
    return errors;
  }

  const upperRole = role.toUpperCase();
  if (!['STUDENT', 'ADVISOR', 'HOD'].includes(upperRole)) {
    errors.push(`Invalid role: ${role}`);
    return errors;
  }

  if (!profile || typeof profile !== 'object') {
    errors.push('profile object is required');
    return errors;
  }

  if (upperRole === 'STUDENT') {
    const requiredFields = [
      'reg_no',
      'name',
      'gender',
      'mobile',
      'emergency_contact',
      'residential_address',
      'batch_id',
      'section_id',
      'department_id',
      'student_type',
      'type_quota',
      'advisor_id'
    ];

    for (const field of requiredFields) {
      if (profile[field] === undefined || profile[field] === null || String(profile[field]).trim() === '') {
        errors.push(`${field} is required`);
      }
    }

    if (profile.batch_id !== undefined && profile.batch_id !== null && isNaN(Number(profile.batch_id))) {
      errors.push('batch_id must be a number');
    }
    if (profile.section_id !== undefined && profile.section_id !== null && isNaN(Number(profile.section_id))) {
      errors.push('section_id must be a number');
    }
    if (profile.department_id !== undefined && profile.department_id !== null && isNaN(Number(profile.department_id))) {
      errors.push('department_id must be a number');
    }
    if (profile.advisor_id !== undefined && profile.advisor_id !== null && isNaN(Number(profile.advisor_id))) {
      errors.push('advisor_id must be a number');
    }

  } else if (upperRole === 'ADVISOR') {
    const requiredFields = [
      'name',
      'gender',
      'mobile',
      'department_id',
      'designation'
    ];

    for (const field of requiredFields) {
      if (profile[field] === undefined || profile[field] === null || String(profile[field]).trim() === '') {
        errors.push(`${field} is required`);
      }
    }

    if (profile.department_id !== undefined && profile.department_id !== null && isNaN(Number(profile.department_id))) {
      errors.push('department_id must be a number');
    }

  } else if (upperRole === 'HOD') {
    const requiredFields = [
      'name',
      'gender',
      'mobile',
      'department_id'
    ];

    for (const field of requiredFields) {
      if (profile[field] === undefined || profile[field] === null || String(profile[field]).trim() === '') {
        errors.push(`${field} is required`);
      }
    }

    if (profile.department_id !== undefined && profile.department_id !== null && isNaN(Number(profile.department_id))) {
      errors.push('department_id must be a number');
    }
  }

  return errors;
};
