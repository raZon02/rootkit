const ApiError = require('../../utils/ApiError');
const { User, ROLES, toSafeUser } = require('./user.model');
const { UUID_REGEX } = require('./user.validation');

const USER_ATTRIBUTES = [
  'id',
  'name',
  'email',
  'role',
  'student_or_staff_id',
  'is_active',
  'created_at',
  'updated_at',
];

function createUserService(UserModel = User) {
  async function listUsers(filters = {}) {
    const users = await UserModel.findAll({
      attributes: USER_ATTRIBUTES,
      order: [['created_at', 'DESC']],
    });
    let safeUsers = users.map(toSafeUser);

    if (filters.role) {
      const normalizedRole = String(filters.role).trim().toUpperCase();
      if (ROLES.includes(normalizedRole)) {
        safeUsers = safeUsers.filter((u) => u.role === normalizedRole);
      }
    }

    const activeFilter = filters.is_active ?? filters.status;
    if (activeFilter !== undefined && activeFilter !== '') {
      const normalized = String(activeFilter).trim().toLowerCase();
      if (normalized === 'true' || normalized === 'active') {
        safeUsers = safeUsers.filter((u) => u.is_active === true);
      } else if (normalized === 'false' || normalized === 'inactive') {
        safeUsers = safeUsers.filter((u) => u.is_active === false);
      }
    }

    if (filters.search && String(filters.search).trim()) {
      const needle = String(filters.search).trim().toLowerCase();
      safeUsers = safeUsers.filter((u) =>
        [u.name, u.email, u.student_or_staff_id].some((val) =>
          String(val || '').toLowerCase().includes(needle)
        )
      );
    }

    return safeUsers;
  }

  async function updateUser(id, actorId, updates) {
    if (!UUID_REGEX.test(String(id || ''))) {
      throw new ApiError(404, 'User not found');
    }

    const user = await UserModel.findByPk(id);
    if (!user) {
      throw new ApiError(404, 'User not found');
    }

    if (id === actorId) {
      if (updates.is_active === false) {
        throw new ApiError(400, 'You cannot deactivate your own admin account');
      }
      if (updates.role && updates.role !== 'ADMIN') {
        throw new ApiError(400, 'You cannot change your own admin role');
      }
    }

    const updated =
      typeof user.update === 'function'
        ? await user.update(updates)
        : await UserModel.updateById(id, updates);

    return toSafeUser(updated);
  }

  return {
    listUsers,
    updateUser,
  };
}

module.exports = {
  createUserService,
  userService: createUserService(User),
};
