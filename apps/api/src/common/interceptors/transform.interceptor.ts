import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { map, Observable } from 'rxjs';
import { SKIP_TRANSFORM_KEY } from '../decorators/public.decorator';

export interface WrappedResult {
  __paginated?: boolean;
  data: unknown;
  meta?: unknown;
}

@Injectable()
export class TransformInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const skip = this.reflector.getAllAndOverride<boolean>(SKIP_TRANSFORM_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (skip) {
      return next.handle();
    }

    return next.handle().pipe(
      map((payload: unknown) => {
        const res = context.switchToHttp().getResponse<{ headersSent?: boolean }>();
        if (res?.headersSent) {
          return payload;
        }

        if (
          payload &&
          typeof payload === 'object' &&
          (payload as WrappedResult).__paginated === true
        ) {
          const paginated = payload as WrappedResult;
          return {
            success: true,
            data: paginated.data,
            meta: paginated.meta,
          };
        }

        return {
          success: true,
          data: payload,
        };
      }),
    );
  }
}

export function paginatedResponse<T>(
  data: T[],
  total: number,
  page: number,
  limit: number,
): { __paginated: true; data: T[]; meta: { page: number; limit: number; total: number; totalPages: number } } {
  return {
    __paginated: true,
    data,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / Math.max(1, limit))),
    },
  };
}
