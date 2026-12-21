import { Column, Entity, Index, PrimaryColumn } from 'typeorm'

/** One row per paid Stripe Checkout session, so repeat purchases of a course keep their own record. */
@Entity('purchases')
@Index(['userId', 'courseId'])
export class PurchaseEntity {
  @PrimaryColumn('varchar', { length: 36 })
  id: string

  @Column({ type: 'varchar', length: 36 })
  userId: string

  @Column({ type: 'varchar', length: 36 })
  courseId: string

  /** Stripe Checkout session id (cs_…). */
  @Index({ unique: true })
  @Column({ type: 'varchar', length: 255 })
  orderId: string

  @Column({ type: 'datetime' })
  purchasedAt: Date

  @Column({ type: 'int', nullable: true })
  listPriceCents: number | null

  @Column({ type: 'int', nullable: true })
  amountPaidCents: number | null

  @Column({ type: 'int', default: 0 })
  courseDiscountPercent: number

  @Column({ type: 'varchar', length: 64, nullable: true })
  promoCode: string | null

  @Column({ type: 'int', default: 0 })
  promoDiscountPercent: number

  @Column({ default: false })
  refunded: boolean
}
