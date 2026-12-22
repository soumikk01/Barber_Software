import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { Permission, Role } from '@barber-pos/shared';

export interface RequestUser {
  id: string;
  fullName: string;
  email?: string;
  phone: string;
  role: Role;
  permissions: Permission[];
  employeeCode?: string;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): RequestUser => {
    const request = ctx.switchToHttp().getRequest<{ user: RequestUser }>();
    return request.user;
  },
);
