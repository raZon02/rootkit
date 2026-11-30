const ApiError = require('../../utils/ApiError');
const { BookingPolicy, DEFAULT_POLICY } = require('./policy.model');

function serializePolicy(record) {
  if (!record) return { ...DEFAULT_POLICY };
  const raw = typeof record.toJSON === 'function' ? record.toJSON() : record;
  return {
    key: raw.key || DEFAULT_POLICY.key,
    max_pending_per_user: Number(raw.max_pending_per_user ?? DEFAULT_POLICY.max_pending_per_user),
    max_duration_minutes: Number(raw.max_duration_minutes ?? DEFAULT_POLICY.max_duration_minutes),
    max_advance_days: Number(raw.max_advance_days ?? DEFAULT_POLICY.max_advance_days),
  };
}

function validatePolicyInput(body = {}) {
  const errors = {};
  const updates = {};

  if (body.max_pending_per_user !== undefined) {
    const val = Number(body.max_pending_per_user);
    if (!Number.isInteger(val) || val < 1 || val > 25) {
      errors.max_pending_per_user = 'Max pending requests must be an integer between 1 and 25';
    } else {
      updates.max_pending_per_user = val;
    }
  }

  if (body.max_duration_minutes !== undefined) {
    const val = Number(body.max_duration_minutes);
    if (!Number.isInteger(val) || val < 30 || val > 720) {
      errors.max_duration_minutes = 'Max duration must be between 30 and 720 minutes';
    } else {
      updates.max_duration_minutes = val;
    }
  }

  if (body.max_advance_days !== undefined) {
    const val = Number(body.max_advance_days);
    if (!Number.isInteger(val) || val < 1 || val > 365) {
      errors.max_advance_days = 'Advance booking window must be between 1 and 365 days';
    } else {
      updates.max_advance_days = val;
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    data: updates,
  };
}

function createPolicyService(PolicyModel = BookingPolicy) {
  async function getPolicy() {
    if (!PolicyModel) return { ...DEFAULT_POLICY };
    let record = await PolicyModel.findOne({ where: { key: 'global' } });
    if (!record) {
      record = await PolicyModel.create({ ...DEFAULT_POLICY });
    }
    return serializePolicy(record);
  }

  async function updatePolicy(body) {
    const validation = validatePolicyInput(body);
    if (!validation.isValid) {
      throw new ApiError(400, 'Validation failed', validation.errors);
    }
    if (Object.keys(validation.data).length === 0) {
      throw new ApiError(400, 'Provide at least one policy field to update');
    }

    if (!PolicyModel) {
      return { ...DEFAULT_POLICY, ...validation.data };
    }

    let record = await PolicyModel.findOne({ where: { key: 'global' } });
    if (!record) {
      record = await PolicyModel.create({ ...DEFAULT_POLICY, ...validation.data });
      return serializePolicy(record);
    }

    const updated =
      typeof record.update === 'function'
        ? await record.update(validation.data)
        : await PolicyModel.updateByKey('global', validation.data);

    return serializePolicy(updated);
  }

  return {
    getPolicy,
    updatePolicy,
  };
}

module.exports = {
  createPolicyService,
  validatePolicyInput,
  policyService: createPolicyService(BookingPolicy),
};
