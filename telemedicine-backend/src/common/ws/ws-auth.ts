import { JwtService } from '@nestjs/jwt';
import { Socket } from 'socket.io';

export interface WsUser {
  sub: string;
  email: string;
  role: string;
}

/**
 * Authenticates a Socket.IO connection using the same JWT as the REST API.
 * The token is read from `handshake.auth.token` (preferred) or
 * `handshake.query.token`. Returns the payload or null if invalid.
 *
 * Replaces the previous insecure behaviour where the client simply asserted
 * its own `userId` in the handshake query.
 */
export function authenticateSocket(
  client: Socket,
  jwt: JwtService,
  secret: string,
): WsUser | null {
  const raw =
    (client.handshake.auth?.token as string | undefined) ??
    (client.handshake.query?.token as string | undefined);
  if (!raw) return null;
  const token = raw.startsWith('Bearer ') ? raw.slice(7) : raw;
  try {
    return jwt.verify<WsUser>(token, { secret });
  } catch {
    return null;
  }
}
