const express = require('express');
const { authorize } = require('../../middlewares/roleMiddleware');
const { createPolicyController } = require('./policy.controller');

function createPolicyRouter({ policyService, authenticate }) {
  const router = express.Router();
  const controller = createPolicyController(policyService);

  router.get('/', authenticate, controller.getPolicy);
  router.patch('/', authenticate, authorize('ADMIN'), controller.updatePolicy);

  return router;
}

module.exports = {
  createPolicyRouter,
};
