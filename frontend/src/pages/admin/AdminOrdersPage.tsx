import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Search, ShoppingBag } from 'lucide-react'
import { Button } from '@/components/Button'
import { ApiError } from '@/api/client'
import { OrderDiscountSummary } from '@/components/OrderDiscountSummary'
import {
  adminToggleOrderRefund,
  fetchAdminOrderBilling,
  fetchAdminOrders,
  type AdminOrderRow,
} from '@/api/localData'
import { formatUsd } from '@/lib/pricing'
import { isPaidStripeOrder } from '@/lib/courseAccess'
import { qk } from '@/api/queryKeys'
import { t } from '@/i18n/t'

export function AdminOrdersPage() {
  const qc = useQueryClient()
  const [search, setSearch] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')

  const filterParams = {
    search: search.trim() || undefined,
    fromDate: fromDate || undefined,
    toDate: toDate || undefined,
  }
  const { data: rows = [], isLoading } = useQuery({
    queryKey: [qk.adminOrders, filterParams],
    queryFn: () => fetchAdminOrders(filterParams),
  })
  const [selected, setSelected] = useState<AdminOrderRow | null>(null)
  const { data: billing, isLoading: billingLoading } = useQuery({
    queryKey: ['admin-order-billing', selected?.orderId],
    queryFn: () => fetchAdminOrderBilling(selected!.orderId),
    enabled: Boolean(selected && isPaidStripeOrder(selected.orderId)),
    staleTime: 60_000,
  })
  const [refundBusy, setRefundBusy] = useState(false)
  const [refundErr, setRefundErr] = useState<string | null>(null)

  const toggleRefund = async (order: AdminOrderRow) => {
    setRefundErr(null)
    setRefundBusy(true)
    try {
      await adminToggleOrderRefund(order.orderId)
      await qc.invalidateQueries({ queryKey: [qk.adminOrders] })
      await qc.invalidateQueries({ queryKey: qk.adminStats })
      await qc.invalidateQueries({ queryKey: qk.enrollments })
      setSelected(null)
    } catch (e) {
      setRefundErr(e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'Refund failed.')
    } finally {
      setRefundBusy(false)
    }
  }

  return (
    <div>
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/10 text-sky-700">
          <ShoppingBag className="h-5 w-5" />
        </div>
        <div>
          <h1 className="font-display text-3xl font-bold text-brand-900">{t('AdminOrdersPage_33_orders_8898490306')}</h1>
          <p className="mt-1 text-sm text-slate-600">
            {t('ui_orders_admin_blurb', {
              defaultValue: 'Paid Stripe orders are refunded in Stripe and course access is revoked.',
            })}
          </p>
        </div>
      </div>

      <div className="mt-8 flex flex-wrap items-end gap-3">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            className="input-pro w-full pl-9"
            placeholder="Search customer or course…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="flex items-center gap-2">
          <input
            type="date"
            className="input-pro"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            title="From date"
          />
          <span className="text-slate-400 text-sm">–</span>
          <input
            type="date"
            className="input-pro"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            title="To date"
          />
        </div>
        {(search || fromDate || toDate) ? (
          <Button variant="secondary" className="!py-2 !text-xs" onClick={() => { setSearch(''); setFromDate(''); setToDate('') }}>
            Clear
          </Button>
        ) : null}
      </div>

      <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <table className="min-w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">
              <th className="px-4 py-3">{t('AdminOrdersPage_44_order_id_89623dd0a9')}</th>
              <th className="px-4 py-3">{t('AdminOrdersPage_45_date_a4dc3d7517')}</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">{t('AdminOrdersPage_46_course_6f94e4bfbe')}</th>
              <th className="px-4 py-3">{t('AdminOrdersPage_47_amount_d6ae69df48')}</th>
              <th className="px-4 py-3">{t('AdminOrdersPage_48_status_fe354faa98')}</th>
              <th className="px-4 py-3 text-right">{t('AdminOrdersPage_49_detail_1cab9ee999')}</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-slate-500">
                  Loading…
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-slate-500">
                  No orders found.
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr
                  key={r.orderId}
                  className={`cursor-pointer border-b border-slate-100 last:border-0 hover:bg-slate-50/80 ${selected?.orderId === r.orderId ? 'bg-amber-50/50' : ''}`}
                  onClick={() => setSelected(r)}
                >
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">{r.orderId}</td>
                  <td className="px-4 py-3 text-slate-600">{new Date(r.purchasedAt).toLocaleString()}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-brand-900">{r.userName || '—'}</p>
                    <p className="text-xs text-slate-500">{r.userEmail}</p>
                  </td>
                  <td className="px-4 py-3 font-medium text-brand-900">{r.courseTitle}</td>
                  <td className="px-4 py-3">
                    {formatUsd(r.amountCents)}
                    {r.listPriceCents > r.amountCents ? (
                      <span className="ml-1 text-xs text-slate-400 line-through">{formatUsd(r.listPriceCents)}</span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3">
                    {r.refunded ? (
                      <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-800">{t('AdminOrdersPage_78_refunded_5bd11dd6a0')}</span>
                    ) : (
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">{t('AdminOrdersPage_80_completed_c674495f10')}</span>
                    )}
                    {r.duplicatePayment ? (
                      <span className="ml-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900" title="This customer paid for this course more than once">
                        Duplicate payment
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button type="button" variant="secondary" className="!rounded-lg !py-1.5 !text-xs" onClick={(e) => { e.stopPropagation(); setSelected(r) }}>
                      View
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {selected ? (
        <div className="card-elevated mt-8 p-6 sm:p-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.15em] text-slate-500">{t('AdminOrdersPage_99_order_detail_3e4dcee601')}</p>
              <h2 className="mt-2 font-mono text-base font-bold text-brand-900">{selected.orderId}</h2>
              <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">{t('AdminOrdersPage_103_purchased_1bed5d0c8a')}</dt>
                  <dd className="mt-1 text-slate-800">{new Date(selected.purchasedAt).toLocaleString()}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">Customer</dt>
                  <dd className="mt-1 text-slate-800">{selected.userName || '—'}</dd>
                  <dd className="text-xs text-slate-500">{selected.userEmail}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">{t('AdminOrdersPage_107_course_cfaadefe5b')}</dt>
                  <dd className="mt-1 text-slate-800">{selected.courseTitle}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">{t('AdminOrdersPage_111_course_id_284a6efaa0')}</dt>
                  <dd className="mt-1 font-mono text-xs text-slate-600">{selected.courseId}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">{t('AdminOrdersPage_115_amount_a43b1539c3')}</dt>
                  <dd className="mt-1 font-semibold text-brand-900">{formatUsd(selected.amountCents)}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">{t('AdminOrdersPage_119_fulfillment_b1c235d09c')}</dt>
                  <dd className="mt-1 text-slate-800">Enrollment granted</dd>
                </div>
              </dl>
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Stripe payment</p>
                {!isPaidStripeOrder(selected.orderId) ? (
                  <p className="mt-2 text-slate-600">
                    No Stripe payment: this order was free or discounted to $0 (ID {selected.orderId.split('_')[0]}_…).
                  </p>
                ) : billingLoading ? (
                  <p className="mt-2 text-slate-500">Loading Stripe receipt…</p>
                ) : billing && billing.available ? (
                  <div className="mt-2 space-y-2">
                    <p className="text-slate-700">
                      Status: <span className="font-semibold">{billing.paymentStatus}</span>{' '}
                      <span
                        className={`ml-1 rounded px-1.5 py-0.5 text-[11px] font-bold uppercase ${
                          billing.livemode ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {billing.livemode ? 'Live' : 'Test mode – no real money'}
                      </span>
                    </p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1">
                      {billing.receiptUrl ? (
                        <a href={billing.receiptUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-sky-700 hover:underline">
                          View Stripe receipt
                        </a>
                      ) : null}
                      {billing.invoiceUrl ? (
                        <a href={billing.invoiceUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-sky-700 hover:underline">
                          View invoice
                        </a>
                      ) : null}
                      {billing.invoicePdf ? (
                        <a href={billing.invoicePdf} target="_blank" rel="noopener noreferrer" className="font-medium text-sky-700 hover:underline">
                          Download invoice PDF
                        </a>
                      ) : null}
                      {billing.dashboardUrl ? (
                        <a href={billing.dashboardUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-sky-700 hover:underline">
                          Open in Stripe Dashboard
                        </a>
                      ) : null}
                    </div>
                    {!billing.receiptUrl && !billing.invoiceUrl ? (
                      <p className="text-xs text-slate-500">Stripe has not produced a receipt for this payment.</p>
                    ) : null}
                  </div>
                ) : (
                  <p className="mt-2 text-amber-800">
                    {billing && !billing.available ? billing.reason : 'Could not load the Stripe receipt.'}
                  </p>
                )}
              </div>
              {selected.duplicatePayment ? (
                <p className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                  This customer paid for this course more than once. Refund the extra payment from its own row: access
                  stays active as long as one paid, un-refunded payment remains.
                </p>
              ) : null}
              <OrderDiscountSummary
                listPriceCents={selected.listPriceCents}
                amountCents={selected.amountCents}
                courseDiscountPercent={selected.courseDiscountPercent}
                promoCode={selected.promoCode}
                promoDiscountPercent={selected.promoDiscountPercent}
              />
            </div>
            <div className="flex flex-col gap-2 sm:items-end">
              {refundErr ? <p className="text-sm text-red-600">{refundErr}</p> : null}
              {!selected.refunded ? (
                <Button
                  type="button"
                  variant="secondary"
                  className="!border-amber-300 !text-amber-900"
                  disabled={refundBusy}
                  onClick={() => void toggleRefund(selected)}
                >
                  {refundBusy
                    ? t('ui_orders_refund_busy', { defaultValue: 'Processing refund…' })
                    : isPaidStripeOrder(selected.orderId)
                      ? t('ui_orders_refund_stripe', { defaultValue: 'Refund in Stripe' })
                      : t('ui_orders_mark_refunded')}
                </Button>
              ) : !isPaidStripeOrder(selected.orderId) ? (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={refundBusy}
                  onClick={() => void toggleRefund(selected)}
                >
                  {t('ui_orders_mark_not_refunded')}
                </Button>
              ) : (
                <p className="max-w-xs text-right text-xs text-slate-500">
                  {t('ui_orders_stripe_refunded_note', {
                    defaultValue: 'Refunded in Stripe. Access remains revoked.',
                  })}
                </p>
              )}
              <Button type="button" variant="secondary" onClick={() => setSelected(null)}>
                {t('ui_orders_close_detail')}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
