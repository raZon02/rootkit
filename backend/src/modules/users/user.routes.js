const express = require('express');
const { authorize } = require('../../middlewares/roleMiddleware');
const { createUserController } = require('./user.controller');

function createUserRouter({ userService, authenticate }) {
  const router = express.Router();
  const controller = createUserController(userService);

  router.get('/', authenticate, authorize('ADMIN'), controller.listUsers);
  router.patch('/:id', authenticate, authorize('ADMIN'), controller.updateUser);

  return router;
}

module.exports = {
  createUserRouter,
};
