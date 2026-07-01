import { HttpException, HttpStatus } from '@nestjs/common';
import { ErrorCode } from './error-codes';

/**
 * Application-level exception that carries a stable {@link ErrorCode} alongside
 * the HTTP status. The global exception filter reads `errorCode` to build the
 * error envelope, giving clients a reliable field to branch on.
 */
export class DomainException extends HttpException {
  readonly errorCode: ErrorCode;

  constructor(
    errorCode: ErrorCode,
    message: string,
    status: HttpStatus = HttpStatus.BAD_REQUEST,
  ) {
    super({ errorCode, message }, status);
    this.errorCode = errorCode;
  }
}
