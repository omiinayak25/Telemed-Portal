import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { Request } from 'express';
import { AuthenticatedUser } from '../types/authenticated-user';

type AuthedRequest = Request & { user?: AuthenticatedUser };

/**
 * Injects the authenticated user (or a single field of it) into a handler.
 * `@CurrentUser()` -> full user; `@CurrentUser('id')` -> just the id.
 */
export const CurrentUser = createParamDecorator(
  (data: keyof AuthenticatedUser | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest<AuthedRequest>();
    const user = request.user;
    return data ? user?.[data] : user;
  },
);
