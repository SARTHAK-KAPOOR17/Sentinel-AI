// An error whose message is meant for the user, such as "Server not found".
export class AppError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const BODY_ERRORS = {
  'entity.parse.failed': 'The request is not valid JSON.',
  'entity.too.large': 'The request contains too much data.'
};

export function notFound(_req, _res, next) {
  next(new AppError(404, 'This address does not exist.'));
}

// Every failed request ends here. Details of unexpected errors go to the log, not
// to the user; the request ID in the answer leads to the right log line.
export function handleError(error, req, res, next) {
  if (res.headersSent) return next(error);
  const isExpected = error.status >= 400 && error.status < 500;
  if (!isExpected) req.log.error({ err: error }, 'Request failed');
  return res.status(isExpected ? error.status : 500).json({
    success: false,
    message: isExpected ? BODY_ERRORS[error.type] || error.message : 'Something went wrong on our side. Please try again.',
    requestId: req.id
  });
}
