import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

interface MongoLikeError {
  code?: number;
  name?: string;
  status?: number;
  statusCode?: number;
  type?: string;
  keyPattern?: Record<string, unknown>;
  keyValue?: Record<string, unknown>;
  errors?: Record<string, { message?: string }>;
  message?: string;
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_SERVER_ERROR';
    let message = 'An unexpected error occurred';
    let details: unknown;

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const body = exception.getResponse();

      if (typeof body === 'string') {
        message = body;
        code = this.defaultCodeForStatus(statusCode);
      } else if (typeof body === 'object' && body !== null) {
        const obj = body as Record<string, unknown>;
        if (typeof obj.code === 'string') {
          code = obj.code;
        } else {
          code = this.defaultCodeForStatus(statusCode);
        }

        if (Array.isArray(obj.message)) {
          message = 'Validation failed';
          details = obj.message;
          code = 'VALIDATION_ERROR';
        } else if (typeof obj.message === 'string') {
          message = obj.message;
        }

        if (obj.details !== undefined) {
          details = obj.details;
        }
      }
    } else if (this.isMongoDuplicateKeyError(exception)) {
      const err = exception as MongoLikeError;
      statusCode = HttpStatus.CONFLICT;
      const fields = Object.keys(err.keyPattern ?? err.keyValue ?? {});
      const primaryField = fields[0] ?? 'field';

      const friendly: Record<string, { code: string; message: string }> = {
        barcode: {
          code: 'DUPLICATE_BARCODE',
          message: 'A product with this barcode already exists',
        },
        sku: {
          code: 'DUPLICATE_SKU',
          message: 'A product with this SKU already exists',
        },
        email: {
          code: 'DUPLICATE_EMAIL',
          message: 'An account with this email already exists',
        },
        phone: {
          code: 'DUPLICATE_PHONE',
          message: 'A record with this phone number already exists',
        },
        employeeCode: {
          code: 'DUPLICATE_EMPLOYEE_CODE',
          message: 'An employee with this code already exists',
        },
        invoiceNumber: {
          code: 'DUPLICATE_INVOICE_NUMBER',
          message: 'An invoice with this number already exists',
        },
        slug: {
          code: 'DUPLICATE_CATEGORY',
          message: 'A category with this name already exists',
        },
      };

      const mapped = friendly[primaryField];
      code = mapped?.code ?? 'DUPLICATE_KEY';
      message = mapped?.message ?? `A record with this ${primaryField} already exists`;
    } else if (this.isMongooseValidationError(exception)) {
      const err = exception as MongoLikeError;
      statusCode = HttpStatus.BAD_REQUEST;
      code = 'VALIDATION_ERROR';
      message = 'Database validation failed';
      details = Object.values(err.errors ?? {}).map((e) => e.message ?? 'Invalid value');
    } else if (this.isPayloadTooLargeError(exception)) {
      statusCode = HttpStatus.PAYLOAD_TOO_LARGE;
      code = 'PAYLOAD_TOO_LARGE';
      message = 'Request payload exceeds the maximum allowed size (2 MB)';
    } else if (this.isMongooseCastError(exception)) {
      statusCode = HttpStatus.BAD_REQUEST;
      code = 'INVALID_IDENTIFIER';
      message = 'Invalid ID format supplied';
    } else if (exception instanceof Error) {
      this.logger.error(
        `${request.method} ${request.url} failed: ${exception.message}`,
        process.env.NODE_ENV === 'production' ? undefined : exception.stack,
      );
    }

    if (statusCode >= 500 && exception instanceof HttpException) {
      this.logger.error(
        `${request.method} ${request.url} [${statusCode}] ${message}`,
        process.env.NODE_ENV === 'production' ? undefined : exception.stack,
      );
    }

    response.status(statusCode).json({
      success: false,
      error: {
        code,
        message,
        ...(details !== undefined ? { details } : {}),
        statusCode,
        timestamp: new Date().toISOString(),
        path: request.originalUrl || request.url,
      },
    });
  }

  private defaultCodeForStatus(status: number): string {
    switch (status) {
      case HttpStatus.BAD_REQUEST:
        return 'BAD_REQUEST';
      case HttpStatus.UNAUTHORIZED:
        return 'UNAUTHORIZED';
      case HttpStatus.FORBIDDEN:
        return 'FORBIDDEN';
      case HttpStatus.NOT_FOUND:
        return 'NOT_FOUND';
      case HttpStatus.CONFLICT:
        return 'CONFLICT';
      case HttpStatus.PAYLOAD_TOO_LARGE:
        return 'PAYLOAD_TOO_LARGE';
      case HttpStatus.TOO_MANY_REQUESTS:
        return 'RATE_LIMITED';
      default:
        return 'REQUEST_FAILED';
    }
  }

  private isMongoDuplicateKeyError(err: unknown): boolean {
    return typeof err === 'object' && err !== null && (err as MongoLikeError).code === 11000;
  }

  private isMongooseValidationError(err: unknown): boolean {
    return typeof err === 'object' && err !== null && (err as MongoLikeError).name === 'ValidationError';
  }

  private isMongooseCastError(err: unknown): boolean {
    return typeof err === 'object' && err !== null && (err as MongoLikeError).name === 'CastError';
  }

  private isPayloadTooLargeError(err: unknown): boolean {
    if (typeof err !== 'object' || err === null) return false;
    const e = err as MongoLikeError;
    return (
      e.type === 'entity.too.large' ||
      e.status === HttpStatus.PAYLOAD_TOO_LARGE ||
      e.statusCode === HttpStatus.PAYLOAD_TOO_LARGE
    );
  }
}
