export function errorHandler(err, _req, res, _next) {
  console.error('[Error]', err);
  res.status(500).json({
    error: process.env.NODE_ENV === 'production' ? 'Internal server error' : err.message,
  });
}
