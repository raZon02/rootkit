const { ROLES } = require('./user.model');

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function validateUpdateUserInput(body = {}) {
  const errors = {};
  const data = {};

  if (body.role !== undefined) {
    const normalizedRole =
      typeof body.role === 'string' ? body.role.trim().toUpperCase() : '';
    if (!ROLES.includes(normalizedRole)) {
      errors.role = `Role must be one of: ${ROLES.join(', ')}`;
    } else {
      data.role = normalizedRole;
    }
  }

  if (body.is_active !== undefined) {
    if (typeof body.is_active !== 'boolean') {
      errors.is_active = 'is_active must be a boolean';
    } else {
      data.is_active = body.is_active;
    }
  }

  if (Object.keys(data).length === 0 && Object.keys(errors).length === 0) {
    errors.general = 'Provide role or is_active to update';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    data,
  };
}

module.exports = {
  UUID_REGEX,
  validateUpdateUserInput,
};
