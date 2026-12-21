import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { EnrollmentEntity } from '../entities/enrollment.entity'
import { CourseEntity } from '../entities/course.entity'
import { UserEntity } from '../entities/user.entity'
import { isStripePaidOrderId } from '../enrollments/enrollments.service'
import { StripeService } from '../stripe/stripe.service'
import { PurchasesService } from '../purchases/purchases.service'

export type OrderRow = {
  orderId: string
  purchasedAt: string
  courseId: string
  courseTitle: string
  userId: string
  userEmail: string
  userName: string
  amountCents: number
  listPriceCents: number
  courseDiscountPercent: number
  promoCode: string | null
  promoDiscountPercent: number
  refunded: boolean
  /** True when this user has paid for the same course more than once (not refunded). */
  duplicatePayment?: boolean
}

export type OrdersFilter = {
  search?: string
  fromDate?: string
  toDate?: string
}

export type RefundOrderResult = {
  ok: boolean
  refunded: boolean
  stripeRefundId?: string | null
}

@Injectable()
export class OrdersService {
  constructor(
    @InjectRepository(EnrollmentEntity)
    private readonly enrollments: Repository<EnrollmentEntity>,
    @InjectRepository(CourseEntity)
    private readonly courses: Repository<CourseEntity>,
    @InjectRepository(UserEntity)
    private readonly users: Repository<UserEntity>,
    private readonly stripe: StripeService,
    private readonly purchases: PurchasesService,
  ) {}

  /**
   * One row per payment: every paid Stripe purchase from `purchases`, plus enrollments that are
   * not a Stripe payment (free / discounted to $0). Paid enrollments with no purchase row yet
   * (e.g. before the first backfill) still show up, from the enrollment itself.
   */
  private async toOrderRows(list: EnrollmentEntity[], userId?: string): Promise<OrderRow[]> {
    const byCourse = new Map((await this.courses.find()).map((c) => [c.id, c]))
    const byUser = new Map((await this.users.find()).map((u) => [u.id, u]))
    const purchases = await this.purchases.list(userId)
    const purchasedIds = new Set(purchases.map((p) => p.orderId))

    const make = (src: {
      orderId: string
      purchasedAt: Date
      courseId: string
      userId: string
      listPriceCents: number | null
      amountPaidCents: number | null
      courseDiscountPercent: number | null
      promoCode: string | null
      promoDiscountPercent: number | null
      refunded: boolean
    }): OrderRow => {
      const course = byCourse.get(src.courseId)
      const user = byUser.get(src.userId)
      const listPrice = src.listPriceCents ?? course?.priceCents ?? 0
      const paid = src.amountPaidCents ?? (isStripePaidOrderId(src.orderId) ? listPrice : 0)
      return {
        orderId: src.orderId,
        purchasedAt: src.purchasedAt.toISOString(),
        courseId: src.courseId,
        courseTitle: course?.title ?? src.courseId,
        userId: src.userId,
        userEmail: user?.email ?? '',
        userName: user?.name ?? '',
        amountCents: paid,
        listPriceCents: listPrice,
        courseDiscountPercent: src.courseDiscountPercent ?? 0,
        promoCode: src.promoCode,
        promoDiscountPercent: src.promoDiscountPercent ?? 0,
        refunded: src.refunded,
      }
    }

    const rows = [
      ...purchases.map((p) => make(p)),
      ...list.filter((e) => !purchasedIds.has(e.orderId)).map((e) => make(e)),
    ].sort((a, b) => b.purchasedAt.localeCompare(a.purchasedAt))

    const paidCount = new Map<string, number>()
    for (const r of rows) {
      if (isStripePaidOrderId(r.orderId) && !r.refunded) {
        const k = `${r.userId}|${r.courseId}`
        paidCount.set(k, (paidCount.get(k) ?? 0) + 1)
      }
    }
    return rows.map((r) =>
      isStripePaidOrderId(r.orderId) && !r.refunded && (paidCount.get(`${r.userId}|${r.courseId}`) ?? 0) > 1
        ? { ...r, duplicatePayment: true }
        : r,
    )
  }

  async list(filter?: OrdersFilter): Promise<OrderRow[]> {
    const list = await this.enrollments.find({ order: { purchasedAt: 'DESC' } })
    let rows = await this.toOrderRows(list)

    if (filter?.search) {
      const q = filter.search.toLowerCase()
      rows = rows.filter(
        (r) =>
          r.userEmail.toLowerCase().includes(q) ||
          r.userName.toLowerCase().includes(q) ||
          r.courseTitle.toLowerCase().includes(q) ||
          r.orderId.toLowerCase().includes(q),
      )
    }
    if (filter?.fromDate) {
      const from = new Date(filter.fromDate)
      rows = rows.filter((r) => new Date(r.purchasedAt) >= from)
    }
    if (filter?.toDate) {
      const to = new Date(filter.toDate)
      to.setHours(23, 59, 59, 999)
      rows = rows.filter((r) => new Date(r.purchasedAt) <= to)
    }

    return rows
  }

  async listForUser(userId: string): Promise<OrderRow[]> {
    const list = await this.enrollments.find({ where: { userId }, order: { purchasedAt: 'DESC' } })
    return this.toOrderRows(list, userId)
  }

  async toggleRefund(orderId: string): Promise<RefundOrderResult> {
    if (isStripePaidOrderId(orderId)) return this.refundStripePurchase(orderId)

    // Free / discounted-to-$0 order: a manual access toggle on the enrollment.
    const e = await this.enrollments.findOne({ where: { orderId } })
    if (!e) throw new NotFoundException('Order not found')
    e.refunded = !e.refunded
    await this.enrollments.save(e)
    return { ok: true, refunded: e.refunded }
  }

  /**
   * Refund ONE Stripe payment. Access is only revoked when no other paid, un-refunded payment
   * for the same course remains — refunding a duplicate keeps the learner's access.
   */
  private async refundStripePurchase(orderId: string): Promise<RefundOrderResult> {
    const enrollmentForOrder = await this.enrollments.findOne({ where: { orderId } })
    let purchase = await this.purchases.findByOrderId(orderId)
    if (!purchase && enrollmentForOrder) {
      purchase = await this.purchases.recordPaid(
        enrollmentForOrder.userId,
        enrollmentForOrder.courseId,
        orderId,
        {
          listPriceCents: enrollmentForOrder.listPriceCents ?? 0,
          amountPaidCents: enrollmentForOrder.amountPaidCents ?? 0,
          courseDiscountPercent: enrollmentForOrder.courseDiscountPercent ?? 0,
          promoCode: enrollmentForOrder.promoCode,
          promoDiscountPercent: enrollmentForOrder.promoDiscountPercent ?? 0,
        },
        enrollmentForOrder.purchasedAt,
      )
    }
    if (!purchase) throw new NotFoundException('Order not found')

    if (purchase.refunded) {
      throw new BadRequestException(
        'This order was refunded in Stripe. Reversing access requires a new purchase; use support tools in Stripe Dashboard if needed.',
      )
    }
    if (!this.stripe.enabled()) {
      throw new BadRequestException('Stripe is not configured; cannot refund payment.')
    }
    const result = await this.stripe.refundCheckoutSession(orderId)
    purchase.refunded = true
    await this.purchases.save(purchase)

    const enrollment = await this.enrollments.findOne({
      where: { userId: purchase.userId, courseId: purchase.courseId },
    })
    if (enrollment) {
      const remaining = await this.purchases.otherActive(purchase.userId, purchase.courseId, orderId)
      if (remaining) {
        // Another paid purchase still covers this course: keep access, point it at that payment.
        if (enrollment.orderId === orderId) {
          enrollment.orderId = remaining.orderId
          enrollment.listPriceCents = remaining.listPriceCents
          enrollment.amountPaidCents = remaining.amountPaidCents
          enrollment.courseDiscountPercent = remaining.courseDiscountPercent
          enrollment.promoCode = remaining.promoCode
          enrollment.promoDiscountPercent = remaining.promoDiscountPercent
          enrollment.purchasedAt = remaining.purchasedAt
        }
        enrollment.refunded = false
      } else {
        enrollment.refunded = true
      }
      await this.enrollments.save(enrollment)
    }
    return { ok: true, refunded: true, stripeRefundId: result.refundId }
  }
}
