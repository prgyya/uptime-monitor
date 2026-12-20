exports.notFound = (req, res, next) => {
  res.status(404);
  next(new Error(`Not found: ${req.originalUrl}`));
};

exports.errorHandler = (err, req, res, next) => {
  let status = res.statusCode && res.statusCode !== 200 ? res.statusCode : 500;
  let message = err.message || 'Server error';

  if (err.code === 11000) { status = 409; message = 'Email already registered'; }
  if (err.name === 'ValidationError') { status = 400; }
  if (err.name === 'CastError') { status = 400; message = 'Invalid ID'; }

  res.status(status).json({ message });
};