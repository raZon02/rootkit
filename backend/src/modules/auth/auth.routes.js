const express = require('express');
const { createAuthController } = require('./auth.controller');

function createAuthRouter({ authService, authenticate, authRateLimiter }) {
  const router = express.Router();
  const controller = createAuthController(authService);
  const limitAuth = authRateLimiter || ((_req, _res, next) => next());

  router.post('/register', limitAuth, controller.register);
  router.post('/login', limitAuth, controller.login);
  router.post('/refresh', controller.refresh);
  router.post('/logout', controller.logout);
  router.get('/me', authenticate, controller.me);

  return router;
}

module.exports = {
  createAuthRouter,
};
