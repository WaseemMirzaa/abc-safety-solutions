import { Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common'
import { AuthGuard } from '@nestjs/passport'
import { AdminGuard } from '../common/admin.guard'
import { isStripePaidOrderId } from '../enrollments/enrollments.service'
import { StripeService } from '../stripe/stripe.service'
import { OrdersService } from './orders.service'

@Controller('admin/orders')
@UseGuards(AuthGuard('jwt'), AdminGuard)
export class OrdersController {
  constructor(
    private readonly orders: OrdersService,
    private readonly stripe: StripeService,
  ) {}

  @Get()
  list(
    @Query('search') search?: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    return this.orders.list({ search, fromDate, toDate })
  }

  /** Stripe receipt / invoice / dashboard links for one order (paid Stripe orders only). */
  @Get(':orderId/billing')
  async billing(@Param('orderId') orderId: string) {
    if (!isStripePaidOrderId(orderId)) {
      return { available: false, reason: 'Not a Stripe payment (free or discounted order).' }
    }
    if (!this.stripe.enabled()) {
      return { available: false, reason: 'Stripe is not configured on this server.' }
    }
    try {
      return { available: true, ...(await this.stripe.adminBillingForOrder(orderId)) }
    } catch (err) {
      return {
        available: false,
        reason: err instanceof Error ? err.message : 'Could not load this payment from Stripe.',
      }
    }
  }

  @Post(':orderId/toggle-refund')
  toggle(@Param('orderId') orderId: string) {
    return this.orders.toggleRefund(orderId)
  }
}
