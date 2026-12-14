/** The request was invalid. The API reports it as `bad_request` with this message. */
export class BadRequestError extends Error {}

/** The thing asked for doesn't exist. The API reports it as `not_found`. */
export class NotFoundError extends Error {}
