import { Controller, Headers, Post, Req } from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { SkipThrottle } from '@nestjs/throttler';
import { ApiExcludeController } from '@nestjs/swagger';
import { PaymentsService } from './payments.service';

/**
 * Public Stripe webhook receiver. No JWT guard (Stripe signs the payload);
 * signature verification happens in the service using the raw request body.
 */
@ApiExcludeController()
@SkipThrottle()
@Controller('payments/webhook')
export class PaymentsWebhookController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post()
  handleWebhook(
    @Headers('stripe-signature') signature: string | undefined,
    @Req() req: RawBodyRequest<Request>,
  ) {
    return this.paymentsService.handleWebhook(
      signature,
      req.rawBody ?? Buffer.from(''),
    );
  }
}
