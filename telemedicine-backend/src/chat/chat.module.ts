import { Module } from '@nestjs/common';
import { ChatGateway } from './chat.gateway';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [AuthModule], // for JwtService (socket auth)
  providers: [ChatGateway],
})
export class ChatModule {}
