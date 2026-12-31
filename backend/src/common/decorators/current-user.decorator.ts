import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { Request } from 'express';
import type { Role } from './roles.decorator';

/** Usuario autenticado que adjunta `JwtStrategy.validate` a `request.user`. */
export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  lastname: string;
  role: Role;
  mustChangePassword: boolean;
}

/** Request de Express con los datos que añaden los guards/interceptores. */
export type AuthenticatedRequest = Omit<Request, 'user'> & {
  user?: AuthenticatedUser;
  requestId?: string;
};

export const CurrentUser = createParamDecorator(
  (
    data: keyof AuthenticatedUser | undefined,
    ctx: ExecutionContext,
  ): unknown => {
    const request = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = request.user;
    return data ? user?.[data] : user;
  },
);
