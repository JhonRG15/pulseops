const { ApiError } = require('./errorHandler');

function requireApiKey(req, res, next) {
  const provided = req.header('x-api-key');
  const expected = process.env.API_KEY || 'demo-key-2026';
  if (provided !== expected) {
    return next(new ApiError(401, 'API key invalida o ausente. Envia el header "x-api-key".'));
  }
  next();
}

module.exports = { requireApiKey };
