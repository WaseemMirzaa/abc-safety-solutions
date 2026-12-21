import { apiJson, ApiError, publicJson } from './client'
import { clampDiscountPercent, salePriceFromCourse } from '@/lib/pricing'
import type {
  AdminDirectoryUser,
  AdminTest,
  Announcement,
  Category,
  Certificate,
  Course,
  CourseSlide,
  CourseLanguage,
  MediaAsset,
  Progress,
  UserSession,
} from '@/types'

export type EnrollmentRow = {
  id: string
  userId: string
  courseId: string
  orderId: string
  refunded: boolean
  purchasedAt: string
  testAttemptsRemaining?: number
  attemptsExhausted?: boolean
  /** Server-computed: paid Stripe session or free course. */
  hasAccess?: boolean
  course: Course | null
}

function parseCourseSlides(raw: Course['slides']): CourseSlide[] | undefined {
  if (raw == null) return undefined
  let value: unknown = raw
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value) as unknown
    } catch {
      return undefined
    }
  }
  if (!Array.isArray(value) || !value.length) return undefined
  return value.filter((s) => s && typeof s === 'object' && typeof (s as CourseSlide).url === 'string') as CourseSlide[]
}

function asCourse(row: Course): Course {
  const slides = parseCourseSlides(row.slides)
  const priceCents = Math.max(0, Math.round(Number(row.priceCents) || 0))
  const discountPercent = clampDiscountPercent(Number(row.discountPercent) || 0)
  const salePriceCents =
    row.salePriceCents != null && Number.isFinite(Number(row.salePriceCents))
      ? Math.max(0, Math.round(Number(row.salePriceCents)))
      : salePriceFromCourse(priceCents, discountPercent)
  return {
    ...row,
    priceCents,
    discountPercent,
    salePriceCents,
    languageId: row.languageId || 'lang-en',
    popular: Boolean(row.popular),
    slideImageUrls: row.slideImageUrls?.filter(Boolean),
    slides,
    certificateValidityDays:
      row.certificateValidityDays === undefined ? null : row.certificateValidityDays,
    certificationText: row.certificationText ?? null,
  }
}

export async function fetchCourseLanguages(): Promise<CourseLanguage[]> {
  return apiJson<CourseLanguage[]>('/api/languages')
}

export async function adminCreateCourseLanguage(body: {
  name: string
  code?: string
}): Promise<CourseLanguage> {
  return apiJson<CourseLanguage>('/api/admin/languages', {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

export async function fetchCategories(): Promise<Category[]> {
  const list = await apiJson<Category[]>('/api/categories')
  return list.map((c) => ({ ...c, parentId: c.parentId ?? null }))
}

export async function fetchPublishedCourses(): Promise<Course[]> {
  const list = await apiJson<Course[]>('/api/courses')
  return list.map(asCourse)
}

export async function fetchCourseBySlug(slug: string): Promise<Course | null> {
  try {
    return asCourse(await apiJson<Course>(`/api/courses/slug/${encodeURIComponent(slug)}`))
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null
    throw e
  }
}

export async function fetchCourseById(id: string): Promise<Course | null> {
  try {
    return asCourse(await apiJson<Course>(`/api/courses/${encodeURIComponent(id)}`))
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null
    throw e
  }
}

export async function fetchAllCoursesAdmin(): Promise<Course[]> {
  const list = await apiJson<Course[]>('/api/admin/courses')
  return list.map(asCourse)
}

export async function fetchAdminCourseById(id: string): Promise<Course | null> {
  try {
    return asCourse(await apiJson<Course>(`/api/admin/courses/${encodeURIComponent(id)}`))
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null
    throw e
  }
}

export async function fetchMediaAssets(): Promise<MediaAsset[]> {
  const list = await apiJson<MediaAsset[]>('/api/admin/media')
  return list.map((a) => ({
    ...a,
    createdAt: typeof a.createdAt === 'string' ? a.createdAt : String(a.createdAt),
  }))
}

export async function fetchAdminTests(): Promise<AdminTest[]> {
  return apiJson<AdminTest[]>('/api/admin/tests')
}

export async function fetchAnnouncements(): Promise<Announcement[]> {
  const list = await apiJson<Announcement[]>('/api/admin/announcements')
  return list.map((a) => ({
    ...a,
    createdAt: typeof a.createdAt === 'string' ? a.createdAt : String(a.createdAt),
    sentAt: a.sentAt == null ? null : typeof a.sentAt === 'string' ? a.sentAt : String(a.sentAt),
  }))
}

export async function fetchAdminDirectory(): Promise<AdminDirectoryUser[]> {
  return apiJson<AdminDirectoryUser[]>('/api/admin/directory')
}

export type AdminOrderRow = {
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
  /** The same user paid for this course more than once (and neither payment is refunded). */
  duplicatePayment?: boolean
}

export type OrdersFilter = {
  search?: string
  fromDate?: string
  toDate?: string
}

export async function fetchAdminOrders(filter?: OrdersFilter): Promise<AdminOrderRow[]> {
  const params = new URLSearchParams()
  if (filter?.search) params.set('search', filter.search)
  if (filter?.fromDate) params.set('fromDate', filter.fromDate)
  if (filter?.toDate) params.set('toDate', filter.toDate)
  const qs = params.toString()
  return apiJson<AdminOrderRow[]>(`/api/admin/orders${qs ? `?${qs}` : ''}`)
}

export async function fetchAdminStats(): Promise<{ enrollments: number; certificatesIssued: number }> {
  return apiJson('/api/admin/stats')
}

export async function fetchMyEnrollments(): Promise<EnrollmentRow[]> {
  return apiJson<EnrollmentRow[]>('/api/enrollments/me')
}

export type MyOrderRow = {
  orderId: string
  purchasedAt: string
  courseId: string
  courseTitle: string
  courseSlug: string
  courseSummary: string
  courseImageUrl: string
  amountCents: number
  listPriceCents: number
  courseDiscountPercent: number
  promoCode: string | null
  promoDiscountPercent: number
  refunded: boolean
  receiptUrl: string | null
  invoiceUrl: string | null
  invoicePdf: string | null
}

export type PromoCodeRow = {
  id: string
  code: string
  description: string
  discountPercent: number
  active: boolean
  expiresAt: string | null
  maxUses: number | null
  useCount: number
  createdAt: string
}

export type PromoValidation = {
  valid: boolean
  code: string
  discountPercent: number
  message: string
}

export type CheckoutConfirmation = {
  ok: boolean
  courseId: string
  order: {
    orderId: string
    purchasedAt: string
    amountCents: number
    currency: string
  }
  course: Course
  billing: {
    receiptUrl: string | null
    invoiceUrl: string | null
    invoicePdf: string | null
  }
}

export async function fetchMyOrders(): Promise<MyOrderRow[]> {
  return apiJson<MyOrderRow[]>('/api/me/orders')
}

export type CertificateVerifyResult = {
  valid: boolean
  certificateId: string
  certificateNumber?: number
  courseName: string
  issuedTo: string
  certificationText?: string | null
  categoryId?: string
  issuedAt: string
  expiresAt: string | null
}

export async function fetchCertificateVerify(publicId: string): Promise<CertificateVerifyResult> {
  return publicJson<CertificateVerifyResult>(
    `/api/certificates/verify/${encodeURIComponent(publicId.trim())}`,
  )
}

export async function purchaseCourse(courseId: string): Promise<void> {
  await apiJson('/api/enrollments/enroll', {
    method: 'POST',
    body: JSON.stringify({ courseId }),
  })
}

export async function purchaseDiscountedCourse(courseId: string, promoCode?: string): Promise<void> {
  await apiJson('/api/enrollments/enroll-discounted', {
    method: 'POST',
    body: JSON.stringify({ courseId, promoCode: promoCode?.trim() || undefined }),
  })
}

export async function validatePromoCode(code: string, courseId?: string): Promise<PromoValidation> {
  return apiJson<PromoValidation>('/api/promo/validate', {
    method: 'POST',
    body: JSON.stringify({ code, courseId }),
  })
}

export async function fetchAdminPromoCodes(): Promise<PromoCodeRow[]> {
  return apiJson<PromoCodeRow[]>('/api/admin/promo-codes')
}

export async function saveAdminPromoCode(row: PromoCodeRow): Promise<PromoCodeRow> {
  return apiJson<PromoCodeRow>('/api/admin/promo-codes', {
    method: 'POST',
    body: JSON.stringify(row),
  })
}

export async function deleteAdminPromoCode(id: string): Promise<void> {
  await apiJson(`/api/admin/promo-codes/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export type ProgressRow = Progress & { testPassed?: boolean }

export async function fetchMyProgress(courseId: string): Promise<ProgressRow> {
  const row = await apiJson<{
    courseId: string
    slideIndex: number
    maxSlideIndex?: number
    audioTimeSec: number
    completedSlides: boolean
    testPassed?: boolean
    updatedAt: string
  }>(`/api/progress/${encodeURIComponent(courseId)}`)
  return {
    courseId: row.courseId,
    slideIndex: row.slideIndex,
    maxSlideIndex: row.maxSlideIndex ?? row.slideIndex,
    audioTimeSec: row.audioTimeSec,
    completedSlides: row.completedSlides,
    testPassed: row.testPassed,
    updatedAt: typeof row.updatedAt === 'string' ? row.updatedAt : new Date(row.updatedAt).toISOString(),
  }
}

export async function patchMyProgress(
  courseId: string,
  body: Pick<Progress, 'slideIndex' | 'audioTimeSec' | 'completedSlides'>,
): Promise<void> {
  await apiJson(`/api/progress/${encodeURIComponent(courseId)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  })
}

export async function postTestPassed(courseId: string, passed: boolean): Promise<void> {
  await apiJson(`/api/progress/${encodeURIComponent(courseId)}/test-passed`, {
    method: 'POST',
    body: JSON.stringify({ passed }),
  })
}

export async function fetchPublishedTestForCourse(courseId: string): Promise<AdminTest | null> {
  const test = await apiJson<AdminTest | null>(`/api/tests/course/${encodeURIComponent(courseId)}/published`)
  return test && test.questions?.length ? test : null
}

export async function submitTestAnswers(
  courseId: string,
  answers: Record<string, string>,
  opts?: { timedOut?: boolean },
) {
  return apiJson<{
    passPercent: number
    scorePercent: number
    passed: boolean
    timedOut?: boolean
    attemptsRemaining?: number
    attemptsExhausted?: boolean
  }>(
    `/api/tests/course/${encodeURIComponent(courseId)}/submit`,
    { method: 'POST', body: JSON.stringify({ answers, timedOut: Boolean(opts?.timedOut) }) },
  )
}

export async function submitNoTestPass(courseId: string, passed: boolean) {
  return apiJson<{ passed: boolean }>(`/api/tests/course/${encodeURIComponent(courseId)}/no-test-submit`, {
    method: 'POST',
    body: JSON.stringify({ passed }),
  })
}

export async function fetchMyCertificates(): Promise<Certificate[]> {
  const list = await apiJson<Certificate[]>('/api/certificates/me')
  return list.map((c) => ({
    ...c,
    issuedAt: typeof c.issuedAt === 'string' ? c.issuedAt : String(c.issuedAt),
    expiresAt:
      c.expiresAt == null || c.expiresAt === undefined
        ? null
        : typeof c.expiresAt === 'string'
          ? c.expiresAt
          : String(c.expiresAt),
  }))
}

/** Admin: fetch any user's certificate by number or id. */
export async function fetchAdminCertificate(idOrNumber: string): Promise<Certificate> {
  const c = await apiJson<Certificate>(`/api/certificates/admin/${encodeURIComponent(idOrNumber)}`)
  return {
    ...c,
    issuedAt: typeof c.issuedAt === 'string' ? c.issuedAt : String(c.issuedAt),
    expiresAt: c.expiresAt == null ? null : typeof c.expiresAt === 'string' ? c.expiresAt : String(c.expiresAt),
  }
}

/** Admin: correct dates / names / regulation wording on any issued certificate. */
export async function adminPatchCertificate(
  id: string,
  body: {
    userName?: string
    courseName?: string
    certificationText?: string | null
    issuedAt?: string
    expiresAt?: string | null
  },
) {
  return apiJson<Certificate>(`/api/certificates/admin/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  })
}

export type AdminOrderBilling =
  | { available: false; reason: string }
  | {
      available: true
      receiptUrl: string | null
      invoiceUrl: string | null
      invoicePdf: string | null
      paymentStatus: string
      livemode: boolean
      paymentIntentId: string | null
      dashboardUrl: string | null
    }

export async function fetchAdminOrderBilling(orderId: string): Promise<AdminOrderBilling> {
  return apiJson<AdminOrderBilling>(`/api/admin/orders/${encodeURIComponent(orderId)}/billing`)
}

export async function issueCertificate(courseId: string): Promise<Certificate> {
  const c = await apiJson<Certificate>('/api/certificates/issue', {
    method: 'POST',
    body: JSON.stringify({ courseId }),
  })
  return {
    ...c,
    issuedAt: typeof c.issuedAt === 'string' ? c.issuedAt : String(c.issuedAt),
    expiresAt:
      c.expiresAt == null || c.expiresAt === undefined
        ? null
        : typeof c.expiresAt === 'string'
          ? c.expiresAt
          : String(c.expiresAt),
  }
}

function courseToAdminPayload(c: Course): Record<string, unknown> {
  return {
    id: c.id,
    slug: c.slug,
    title: c.title,
    summary: c.summary,
    description: c.description,
    categoryId: c.categoryId,
    languageId: c.languageId || 'lang-en',
    priceCents: c.priceCents,
    durationMinutes: c.durationMinutes,
    slideCount: c.slideCount,
    certificateValidityDays: c.certificateValidityDays ?? null,
    certificationText: c.certificationText?.trim() || null,
    imageUrl: c.imageUrl,
    published: c.published,
    popular: Boolean(c.popular),
    slideImageUrls: undefined,
    slides: c.slides === undefined ? undefined : c.slides.length ? c.slides : [],
  }
}

export async function adminCreateCourse(c: Course): Promise<Course> {
  return asCourse(await apiJson<Course>('/api/admin/courses', { method: 'POST', body: JSON.stringify(courseToAdminPayload(c)) }))
}

export async function adminUpdateCourse(c: Course): Promise<Course> {
  return asCourse(
    await apiJson<Course>(`/api/admin/courses/${encodeURIComponent(c.id)}`, {
      method: 'PUT',
      body: JSON.stringify(courseToAdminPayload(c)),
    }),
  )
}

export async function adminDeleteCourse(id: string): Promise<void> {
  await apiJson(`/api/admin/courses/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export type NarrationPerLangStatus = {
  text?: string
  audioUrl?: string
  durationSec?: number
  status: 'pending' | 'ready' | 'failed'
  error?: string
}

export type NarrationPageStatus = {
  slideId: string
  pageIndex: number
  thumbnailUrl: string
  titleOnly?: boolean
  lang: Record<string, NarrationPerLangStatus>
}

export type NarrationStatusSummary = {
  narrationStatus: 'none' | 'partial' | 'ready' | 'failed'
  /** False when the server has no OPENAI_API_KEY configured — narration is disabled
   *  platform-wide. Distinguish this from "still generating" in the UI. */
  narrationEnabled: boolean
  languages: string[]
  pages: NarrationPageStatus[]
}

/** Narrow polling target for the admin narration panel — deliberately never the full
 *  course payload, so polling can't race with an in-progress course-editor draft. */
export async function fetchNarrationStatus(courseId: string): Promise<NarrationStatusSummary> {
  return apiJson<NarrationStatusSummary>(`/api/admin/courses/${encodeURIComponent(courseId)}/narration-status`)
}

/** Admin hand-edit of one page's caption — persists immediately and regenerates just
 *  that page+language's audio. Independent of the whole-course Save button. */
export async function editNarrationText(
  courseId: string,
  body: { slideId: string; pageIndex: number; lang: string; text: string },
): Promise<NarrationStatusSummary> {
  return apiJson<NarrationStatusSummary>(`/api/admin/courses/${encodeURIComponent(courseId)}/narration`, {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

/** Manual retry for pages stuck in 'failed' — automatic generation never retries those on its own. */
export async function retryNarration(courseId: string): Promise<NarrationStatusSummary> {
  return apiJson<NarrationStatusSummary>(`/api/admin/courses/${encodeURIComponent(courseId)}/narration/regenerate`, {
    method: 'POST',
  })
}

function trimTestUpdatedAt(iso: string): string {
  const s = iso.slice(0, 32)
  return s
}

export async function adminSaveTest(test: AdminTest, mode: 'create' | 'edit'): Promise<void> {
  const payload = {
    ...test,
    updatedAt: trimTestUpdatedAt(test.updatedAt || new Date().toISOString()),
  }
  if (mode === 'create') {
    await apiJson('/api/admin/tests', { method: 'POST', body: JSON.stringify(payload) })
  } else {
    await apiJson(`/api/admin/tests/${encodeURIComponent(test.id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    })
  }
}

export async function adminDeleteTest(id: string): Promise<void> {
  await apiJson(`/api/admin/tests/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export async function adminCreateMedia(a: MediaAsset): Promise<void> {
  await apiJson('/api/admin/media', { method: 'POST', body: JSON.stringify(a) })
}

export async function adminDeleteMedia(id: string): Promise<void> {
  await apiJson(`/api/admin/media/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export async function adminUpsertAnnouncement(a: Announcement): Promise<void> {
  await apiJson('/api/admin/announcements', { method: 'POST', body: JSON.stringify(a) })
}

export async function adminDeleteAnnouncement(id: string): Promise<void> {
  await apiJson(`/api/admin/announcements/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export async function adminCreateCategory(c: Pick<Category, 'id' | 'name' | 'slug' | 'certificationText'>): Promise<void> {
  await apiJson('/api/admin/categories', { method: 'POST', body: JSON.stringify(c) })
}

export async function adminUpdateCategory(
  id: string,
  patch: Partial<Pick<Category, 'name' | 'slug' | 'certificationText'>>,
): Promise<void> {
  await apiJson(`/api/admin/categories/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(patch),
  })
}

export async function adminDeleteCategory(id: string): Promise<void> {
  await apiJson(`/api/admin/categories/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export async function adminToggleOrderRefund(orderId: string): Promise<void> {
  await apiJson(`/api/admin/orders/${encodeURIComponent(orderId)}/toggle-refund`, { method: 'POST' })
}

export async function adminCreateDirectoryUser(body: {
  email: string
  name: string
  role: 'learner' | 'admin'
  password: string
}): Promise<void> {
  await apiJson('/api/admin/directory', { method: 'POST', body: JSON.stringify(body) })
}

export async function adminRemoveDirectoryUser(email: string): Promise<void> {
  await apiJson('/api/admin/directory/remove', { method: 'POST', body: JSON.stringify({ email }) })
}

export type LoginResponse = { accessToken: string; user: UserSession }

export async function authLogin(email: string, password: string): Promise<LoginResponse> {
  return apiJson<LoginResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  })
}

export async function authRegister(email: string, password: string, name: string): Promise<LoginResponse> {
  return apiJson<LoginResponse>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, password, name }),
  })
}

export async function authMe(): Promise<UserSession> {
  return apiJson<UserSession>('/api/auth/me')
}

export async function authPatchMe(name: string): Promise<UserSession> {
  return apiJson<UserSession>('/api/me', {
    method: 'PATCH',
    body: JSON.stringify({ name: name.trim() }),
  })
}

export async function authForgotPassword(email: string): Promise<void> {
  await apiJson<{ accepted?: boolean }>('/api/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  })
}

export async function fetchStripeConfig(): Promise<{ enabled: boolean }> {
  return apiJson<{ enabled: boolean }>('/api/stripe/config')
}

export type StripeCheckoutResult = {
  url: string | null
  sessionId?: string | null
  freeEnroll?: boolean
  pricing?: {
    listPriceCents: number
    amountCents: number
    courseDiscountPercent: number
    promoDiscountPercent: number
    promoCode: string | null
  }
}

export async function createStripeCheckoutSession(
  courseId: string,
  promoCode?: string,
): Promise<StripeCheckoutResult> {
  return apiJson<StripeCheckoutResult>('/api/stripe/checkout', {
    method: 'POST',
    body: JSON.stringify({ courseId, promoCode: promoCode?.trim() || undefined }),
  })
}

export async function completeStripeCheckout(sessionId: string): Promise<CheckoutConfirmation> {
  const row = await apiJson<CheckoutConfirmation>('/api/stripe/session/complete', {
    method: 'POST',
    body: JSON.stringify({ sessionId }),
  })
  return { ...row, course: asCourse(row.course) }
}

export async function fetchNotifications(): Promise<import('@/types').AppNotification[]> {
  return apiJson('/api/notifications')
}

export async function markNotificationRead(id: string) {
  return apiJson(`/api/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' })
}

export async function markAllNotificationsRead() {
  return apiJson('/api/notifications/read-all', { method: 'POST' })
}

export async function adminDispatchAnnouncement(id: string) {
  return apiJson<{ ok: boolean; sent?: number }>(`/api/admin/announcements/${encodeURIComponent(id)}/dispatch`, {
    method: 'POST',
  })
}

export async function fetchAdminUsersInsights(q?: string, certificateCourse?: string) {
  const params = new URLSearchParams()
  if (q?.trim()) params.set('q', q.trim())
  if (certificateCourse?.trim()) params.set('certificateCourse', certificateCourse.trim())
  const qs = params.toString()
  return apiJson<import('@/types').AdminDirectoryUser[]>(`/api/admin/users${qs ? `?${qs}` : ''}`)
}

export async function fetchAdminUserDetail(userId: string) {
  return apiJson<import('@/types').AdminUserDetail>(`/api/admin/users/${encodeURIComponent(userId)}`)
}

export async function previewBulkTest(content: string) {
  return apiJson<{ questions: AdminTest['questions']; errors: { row: number; message: string }[] }>(
    '/api/admin/tests/bulk/preview',
    { method: 'POST', body: JSON.stringify({ format: 'csv', content }) },
  )
}

type ManualCertBody = {
  courseName: string
  issuedAt?: string
  expiresAt?: string | null
  notes?: string
  fileUrl?: string | null
}

export async function createManualCertificate(body: ManualCertBody) {
  return apiJson<Certificate>('/api/certificates/manual', {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

export async function updateManualCertificate(id: string, body: Partial<ManualCertBody>) {
  return apiJson<Certificate>(`/api/certificates/manual/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(body),
  })
}

export async function deleteManualCertificate(id: string) {
  return apiJson(`/api/certificates/manual/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export { adminUploadFile, adminUploadImage, adminUploadMedia } from './client'
