const { AppError } = require('./errorHandler');

/**
 * Wraps a Zod schema and validates req.body (default), req.query, or req.params.
 * Usage: router.post('/x', validate(schema), controller)
 *        router.get('/x', validate(schema, 'query'), controller)
 */
function validate(schema, source = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const message = result.error.issues
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join('; ');
      return next(new AppError(message, 422, 'VALIDATION_ERROR'));
    }
    req[source] = result.data;
    next();
  };
}

module.exports = { validate };
