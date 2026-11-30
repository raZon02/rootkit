class ApiError extends Error {
  constructor(statusCode, message, errors = null, meta = null) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors;
    this.meta = meta;
  }
}

module.exports = ApiError;
