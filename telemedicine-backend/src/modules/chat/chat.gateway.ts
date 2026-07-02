import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Server, Socket } from 'socket.io';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { authenticateSocket } from '../../shared/ws/ws-auth';

interface AuthedSocket extends Socket {
  data: { userId?: string };
}

/**
 * Real-time chat. Every connection is JWT-authenticated during the handshake;
 * the authenticated user id is the source of truth for `senderId` (clients can
 * no longer impersonate other users by supplying an arbitrary id).
 */
@WebSocketGateway({
  cors: { origin: true, credentials: true },
  namespace: '/chat',
})
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger('ChatGateway');
  private onlineUsers = new Map<string, string>(); // userId -> socketId

  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
    private config: ConfigService,
  ) {}

  handleConnection(client: AuthedSocket) {
    const user = authenticateSocket(
      client,
      this.jwt,
      this.config.getOrThrow<string>('JWT_SECRET'),
    );
    if (!user) {
      client.disconnect(true);
      return;
    }
    client.data.userId = user.sub;
    this.onlineUsers.set(user.sub, client.id);
    this.server.emit('userOnline', { userId: user.sub });
  }

  handleDisconnect(client: AuthedSocket) {
    const userId = client.data.userId;
    if (userId) {
      this.onlineUsers.delete(userId);
      this.server.emit('userOffline', { userId });
    }
  }

  @SubscribeMessage('sendMessage')
  async handleMessage(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody()
    data: { receiverId: string; appointmentId?: string; message: string },
  ) {
    const senderId = client.data.userId;
    if (!senderId) {
      client.disconnect(true);
      return;
    }
    if (!data?.receiverId || !data?.message?.trim()) {
      return;
    }

    // Authorize: the two users must share at least one (active) appointment.
    // Prevents authenticated users from messaging arbitrary accounts.
    const related = await this.prisma.appointment.findFirst({
      where: {
        deletedAt: null,
        OR: [
          { patientId: senderId, doctorId: data.receiverId },
          { patientId: data.receiverId, doctorId: senderId },
        ],
      },
      select: { id: true },
    });
    if (!related) {
      client.emit('messageError', {
        message:
          'You can only message a doctor/patient you have an appointment with',
      });
      return;
    }

    const chatMessage = await this.prisma.chatMessage.create({
      data: {
        senderId, // authenticated identity — never trusts client-supplied id
        receiverId: data.receiverId,
        appointmentId: data.appointmentId,
        message: data.message.trim(),
      },
    });

    const receiverSocketId = this.onlineUsers.get(data.receiverId);
    if (receiverSocketId) {
      this.server.to(receiverSocketId).emit('newMessage', chatMessage);
    }
    client.emit('messageSent', chatMessage);
    return chatMessage;
  }

  @SubscribeMessage('getMessages')
  async handleGetMessages(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody()
    data: { otherUserId: string; appointmentId?: string },
  ) {
    const userId = client.data.userId;
    if (!userId) {
      client.disconnect(true);
      return [];
    }

    // Always scope to conversations the authenticated user is part of.
    const where = data.appointmentId
      ? {
          appointmentId: data.appointmentId,
          OR: [{ senderId: userId }, { receiverId: userId }],
        }
      : {
          OR: [
            { senderId: userId, receiverId: data.otherUserId },
            { senderId: data.otherUserId, receiverId: userId },
          ],
        };

    const messages = await this.prisma.chatMessage.findMany({
      where,
      orderBy: { createdAt: 'asc' },
    });

    await this.prisma.chatMessage.updateMany({
      where: { receiverId: userId, senderId: data.otherUserId, isRead: false },
      data: { isRead: true },
    });

    return messages;
  }

  @SubscribeMessage('joinRoom')
  handleJoinRoom(
    @ConnectedSocket() client: AuthedSocket,
    @MessageBody() data: { appointmentId: string },
  ) {
    if (!client.data.userId) return;
    void client.join(data.appointmentId);
  }
}
