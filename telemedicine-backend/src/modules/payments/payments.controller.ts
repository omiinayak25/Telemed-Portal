import { Controller, Post, Get, Body, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { PaymentsService } from './payments.service';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../../shared/decorators/roles.decorator';
import { CurrentUser } from '../../shared/decorators/current-user.decorator';
import { Role } from '@prisma/client';
import type { AuthenticatedUser } from '../../shared/types/authenticated-user';

@ApiTags('Payments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('payments')
export class PaymentsController {
  constructor(private paymentsService: PaymentsService) {}

  @Post('create-intent')
  @ApiOperation({ summary: 'Create a payment intent (idempotent)' })
  createPaymentIntent(
    @CurrentUser('id') userId: string,
    @Body() dto: CreatePaymentDto,
  ) {
    return this.paymentsService.createPaymentIntent(userId, dto);
  }

  @Post('confirm/:transactionId')
  @ApiOperation({ summary: 'Confirm a payment (owner only, verified)' })
  confirmPayment(
    @Param('transactionId') transactionId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.paymentsService.confirmPayment(transactionId, userId);
  }

  @Post(':id/refund')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Refund a completed payment (Admin only)' })
  refund(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.paymentsService.refund(id, user);
  }

  @Get('my')
  @ApiOperation({ summary: 'Get my payment history' })
  getMyPayments(@CurrentUser('id') userId: string) {
    return this.paymentsService.getMyPayments(userId);
  }
}
