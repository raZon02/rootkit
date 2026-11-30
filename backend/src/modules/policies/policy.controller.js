function createPolicyController(policyService) {
  async function getPolicy(_req, res, next) {
    try {
      const policy = await policyService.getPolicy();
      return res.status(200).json({
        success: true,
        data: { policy },
      });
    } catch (err) {
      return next(err);
    }
  }

  async function updatePolicy(req, res, next) {
    try {
      const policy = await policyService.updatePolicy(req.body);
      return res.status(200).json({
        success: true,
        message: 'Booking policies updated successfully',
        data: { policy },
      });
    } catch (err) {
      return next(err);
    }
  }

  return {
    getPolicy,
    updatePolicy,
  };
}

module.exports = {
  createPolicyController,
};
