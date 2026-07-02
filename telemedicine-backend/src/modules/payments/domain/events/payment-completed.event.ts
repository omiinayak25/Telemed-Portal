/** Emitted when a payment is confirmed as completed. */
export class PaymentCompletedEvent {
  static readonly EVENT = 'payment.completed';
  constructor(
    public readonly paymentId: string,
    public readonly userId: string,
    public readonly amount: number,
  ) {}
}
