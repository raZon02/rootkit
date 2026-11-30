const ApiError = require('../../utils/ApiError');
const { validateUpdateUserInput } = require('./user.validation');

function createUserController(userService) {
  async function listUsers(req, res, next) {
    try {
      const users = await userService.listUsers(req.query);
      return res.status(200).json({
        success: true,
        data: { users },
      });
    } catch (err) {
      return next(err);
    }
  }

  async function updateUser(req, res, next) {
    try {
      const validation = validateUpdateUserInput(req.body);
      if (!validation.isValid) {
        throw new ApiError(400, 'Validation failed', validation.errors);
      }

      const user = await userService.updateUser(
        req.params.id,
        req.user.id,
        validation.data
      );
      return res.status(200).json({
        success: true,
        message: 'User updated successfully',
        data: { user },
      });
    } catch (err) {
      return next(err);
    }
  }

  return {
    listUsers,
    updateUser,
  };
}

module.exports = {
  createUserController,
};
