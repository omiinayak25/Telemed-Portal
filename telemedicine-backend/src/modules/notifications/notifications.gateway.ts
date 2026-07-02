import {
  OnGatewayConnection,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Server, Socket } from 'socket.io';
import { Notification } from '@prisma/client';
import { authenticateSocket } from '../../shared/ws/ws-auth';

/**
 * Pushes notifications to connected clients in real time. Each authenticated
 * socket joins a private room `user:<id>`; the service emits into that room.
 */
@WebSocketGateway({
  cors: { origin: true, credentials: true },
  namespace: '/notifications',
})
export class NotificationsGateway implements OnGatewayConnection {
  @WebSocketServer() server: Server;
  private readonly logger = new Logger('NotificationsGateway');

  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  handleConnection(client: Socket) {
    const user = authenticateSocket(
      client,
      this.jwt,
      this.config.getOrThrow<string>('JWT_SECRET'),
    );
    if (!user) {
      client.disconnect(true);
      return;
    }
    void client.join(`user:${user.sub}`);
  }

  emitToUser(userId: string, notification: Notification) {
    this.server?.to(`user:${userId}`).emit('notification', notification);
  }
}
