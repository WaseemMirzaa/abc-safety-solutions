import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { randomUUID } from 'node:crypto'
import { Repository } from 'typeorm'
import { PurchaseEntity } from '../entities/purchase.entity'
import type { EnrollmentPricingSnapshot } from '../enrollments/enrollment-pricing.types'

@Injectable()
export class PurchasesService {
  constructor(
    @InjectRepository(PurchaseEntity)
    private readonly purchases: Repository<PurchaseEntity>,
  ) {}

  /** Idempotent: webhook and success page both report the same Checkout session. */
  async recordPaid(
    userId: string,
    courseId: string,
    orderId: string,
    pricing?: EnrollmentPricingSnapshot,
    paidAt?: Date,
  ) {
    const existing = await this.purchases.findOne({ where: { orderId } })
    if (existing) return existing
    try {
      return await this.purchases.save(
        this.purchases.create({
          id: randomUUID(),
          userId,
          courseId,
          orderId,
          purchasedAt: paidAt ?? new Date(),
          listPriceCents: pricing?.listPriceCents ?? null,
          amountPaidCents: pricing?.amountPaidCents ?? null,
          courseDiscountPercent: pricing?.courseDiscountPercent ?? 0,
          promoCode: pricing?.promoCode ?? null,
          promoDiscountPercent: pricing?.promoDiscountPercent ?? 0,
          refunded: false,
        }),
      )
    } catch {
      // Lost a race with the other path (unique orderId) — the row now exists.
      return this.purchases.findOne({ where: { orderId } })
    }
  }

  findByOrderId(orderId: string) {
    return this.purchases.findOne({ where: { orderId } })
  }

  list(userId?: string) {
    return this.purchases.find({
      where: userId ? { userId } : {},
      order: { purchasedAt: 'DESC' },
    })
  }

  /** Newest paid, not-refunded purchase of this course by this user, other than `excludeOrderId`. */
  async otherActive(userId: string, courseId: string, excludeOrderId: string) {
    const rows = await this.purchases.find({
      where: { userId, courseId, refunded: false },
      order: { purchasedAt: 'DESC' },
    })
    return rows.find((p) => p.orderId !== excludeOrderId) ?? null
  }

  save(p: PurchaseEntity) {
    return this.purchases.save(p)
  }
}
