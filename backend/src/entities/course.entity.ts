import { Column, Entity, PrimaryColumn } from 'typeorm'
import type { CourseSlide } from '../common/course-slide.types'

@Entity('courses')
export class CourseEntity {
  @PrimaryColumn('varchar', { length: 36 })
  id: string

  @Column({ unique: true, length: 255 })
  slug: string

  @Column({ length: 500 })
  title: string

  @Column({ type: 'text' })
  summary: string

  @Column({ type: 'text' })
  description: string

  @Column({ type: 'varchar', length: 36 })
  categoryId: string

  /** Instruction language (course_languages.id). Defaults to English. */
  @Column({ type: 'varchar', length: 36, default: 'lang-en' })
  languageId: string

  @Column({ type: 'int' })
  priceCents: number

  /** Admin sale discount (0–100). Shown on catalog/detail; applied before promo codes. */
  @Column({ type: 'int', default: 0 })
  discountPercent: number

  @Column({ type: 'int' })
  durationMinutes: number

  @Column({ type: 'int' })
  slideCount: number

  /** Absolute expiration of certificate from issue date (days). Null = no expiry shown. */
  @Column({ type: 'int', nullable: true })
  certificateValidityDays: number | null

  /** Regulation wording printed on this course's certificate. Null = fall back to the category text. */
  @Column({ type: 'text', nullable: true })
  certificationText: string | null

  @Column({ type: 'text' })
  imageUrl: string

  @Column({ type: 'json', nullable: true })
  slideImageUrls: string[] | null

  /** Ordered learner content: images, PDFs (with embedded media), or videos. */
  @Column({ type: 'json', nullable: true })
  slides: CourseSlide[] | null

  @Column({ default: false })
  published: boolean

  /** Shown in homepage "Popular online courses" when true (and published). */
  @Column({ default: false })
  popular: boolean

  /**
   * Cheap summary of AI-generated per-page caption/audio narration, kept in sync by
   * CourseNarrationService on every persist. The per-page detail (text, audio URLs,
   * status) lives inside `slides` JSON — this column exists only so admin list views
   * don't need to deserialize every course's slides to know narration state.
   */
  @Column({ type: 'varchar', length: 16, default: 'none' })
  narrationStatus: 'none' | 'partial' | 'ready' | 'failed'
}
