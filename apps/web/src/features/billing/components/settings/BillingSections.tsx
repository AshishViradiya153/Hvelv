/* @license Enterprise */

"use client";

import { useLingui } from "@lingui/react/macro";
import { parseAsInteger, useQueryState } from "nuqs";

import { extraUserPriceLabel, formatStripeAmount } from "@hvelv/stripe/catalog";
import { Button } from "@hvelv/ui/components/button";
import { Card, CardContent } from "@hvelv/ui/components/card";
import { TableRowsSkeleton } from "@hvelv/ui/components/dataTable/dtSkeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@hvelv/ui/components/select";

import { FormattedDateTime } from "@/components/common/FormattedDateTime";
import { usePlanLabels } from "@/features/billing/components/plans";
import { extraSeats } from "@/features/billing/shared/subscriptions/subscriptionView.ts";
import type { InvoiceView, SubView } from "@/features/billing/shared/types";

import { PrivateS3Row } from "./PrivateS3Row";
import { useBillingMsgs } from "./useBillingMsgs";
import type { usePrivateS3Billing } from "./usePrivateS3Actions";

const cardClass = "border-border bg-card border py-0 shadow-sm";

interface NoPlanSectionProps {
  canManage: boolean;
  actionLabel: string;
  onAction?: (() => void) | undefined;
  disabled?: boolean | undefined;
  actionDisabled?: boolean | undefined;
}

export function NoPlanSection({
  canManage,
  actionLabel,
  onAction,
  disabled = false,
  actionDisabled = false,
}: NoPlanSectionProps) {
  const messages = useBillingMsgs();

  return (
    <Card className={cardClass}>
      <CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2">
          <p className="text-lg font-semibold">{messages.noActivePlan}</p>
          <p className="text-muted-foreground text-sm">
            {messages.noActivePlanDescription}
          </p>
        </div>
        {canManage ? (
          <div className="flex shrink-0 self-start sm:self-auto sm:pt-0.5">
            <Button
              variant="outline"
              size="sm"
              onClick={onAction}
              disabled={disabled || actionDisabled}
              text={actionLabel}
            />
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

interface PaymentIssueSectionProps {
  canManage: boolean;
  loading: boolean;
  disabled?: boolean | undefined;
  onManage: () => void;
}

export function PaymentIssueSection({
  canManage,
  loading,
  disabled = false,
  onManage,
}: PaymentIssueSectionProps) {
  const messages = useBillingMsgs();

  return (
    <Card className={cardClass}>
      <CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2">
          <p className="text-lg font-semibold">{messages.paymentIssueTitle}</p>
          <p className="text-muted-foreground text-sm">
            {messages.paymentIssueDescription}
          </p>
        </div>
        {canManage ? (
          <Button
            variant="outline"
            size="sm"
            onClick={onManage}
            loading={loading}
            disabled={disabled || loading}
            text={loading ? messages.processing : messages.manageInStripe}
            className="shrink-0"
          />
        ) : null}
      </CardContent>
    </Card>
  );
}

interface AddonsSectionProps {
  subscription: SubView;
  canManage: boolean;
  disabled?: boolean | undefined;
  onOpenAddSeats: () => void;
  onChanged?: (() => void | Promise<unknown>) | undefined;
  billing?: ReturnType<typeof usePrivateS3Billing> | undefined;
}

export function AddonsSection({
  subscription,
  canManage,
  disabled = false,
  onOpenAddSeats,
  onChanged,
  billing,
}: AddonsSectionProps) {
  const messages = useBillingMsgs();
  const { t, i18n } = useLingui();
  const planKey = subscription.planKey;
  if (!planKey) return null;

  const extra = extraSeats(subscription);
  const interval = subscription.interval === "year" ? "year" : "month";
  const extraRate = extraUserPriceLabel(
    planKey,
    subscription.currency,
    interval,
    i18n.locale,
  );
  const hasSeatPrice = extraRate.length > 0;
  const summary = !hasSeatPrice
    ? t`Extra seats are unavailable for this plan and billing period.`
    : extra > 0
      ? messages.seatsSummary(subscription.seats, extra, extraRate)
      : messages.seatsIncludedSummary(subscription.seats, extraRate);

  return (
    <Card className={cardClass}>
      <CardContent className="flex flex-col gap-4 p-6">
        <p className="text-lg font-semibold">{messages.addonsTitle}</p>
        <div className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-1">
              <p className="text-sm font-medium">{t`Extra seats`}</p>
              <p className="text-muted-foreground text-sm">{summary}</p>
            </div>
            {canManage ? (
              <Button
                variant="outline"
                size="sm"
                onClick={onOpenAddSeats}
                disabled={disabled || !hasSeatPrice}
                text={messages.addSeats}
                className="shrink-0"
              />
            ) : null}
          </div>
          <div className="border-border border-t" />
          <PrivateS3Row billing={billing} onChanged={onChanged} />
        </div>
      </CardContent>
    </Card>
  );
}

interface PaymentSectionProps {
  canManage: boolean;
  loading: boolean;
  disabled?: boolean | undefined;
  onManage: () => void;
}

export function PaymentSection({
  canManage,
  loading,
  disabled = false,
  onManage,
}: PaymentSectionProps) {
  const messages = useBillingMsgs();

  return (
    <Card className={cardClass}>
      <CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2">
          <p className="text-lg font-semibold">{messages.paymentTitle}</p>
          <p className="text-muted-foreground text-sm">
            {messages.paymentDescription}
          </p>
        </div>
        {canManage ? (
          <Button
            variant="outline"
            size="sm"
            onClick={onManage}
            loading={loading}
            disabled={disabled || loading}
            text={loading ? messages.processing : messages.manageInStripe}
            className="shrink-0"
          />
        ) : null}
      </CardContent>
    </Card>
  );
}

interface InvoicesSectionProps {
  invoices: InvoiceView[];
  invoiceYears?: number[] | undefined;
  invoicesHasMore?: boolean | undefined;
  invoiceLoadFailed?: boolean | undefined;
  loading?: boolean | undefined;
  onRetry?: (() => void) | undefined;
  onLoadMore?: (() => void) | undefined;
}

export function InvoicesSection({
  invoices,
  invoiceYears = [],
  invoicesHasMore = false,
  invoiceLoadFailed = false,
  loading = false,
  onRetry,
  onLoadMore,
}: InvoicesSectionProps) {
  const { i18n } = useLingui();
  const messages = useBillingMsgs();
  const { planNames } = usePlanLabels();
  const [selectedYear, setSelectedYear] = useQueryState("year", {
    ...parseAsInteger,
    defaultValue: new Date().getUTCFullYear(),
  });

  return (
    <Card className={cardClass}>
      <CardContent className="flex flex-col gap-4 p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-lg font-semibold">{messages.invoicesTitle}</p>
          {(invoiceYears.length > 0 || loading) && (
            <div className="flex items-center gap-2">
              <label
                htmlFor="invoice-year-select"
                className="text-muted-foreground shrink-0 text-sm"
              >
                {messages.invoiceYear}
              </label>
              <Select
                value={String(selectedYear)}
                onValueChange={(value) => setSelectedYear(parseInt(value, 10))}
                disabled={loading}
              >
                <SelectTrigger
                  id="invoice-year-select"
                  aria-label={messages.invoiceYear}
                  className="w-28"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {invoiceYears.map((year) => (
                    <SelectItem key={year} value={String(year)}>
                      {year}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>
        {loading ? (
          <div className="overflow-x-auto" aria-busy="true">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead>
                <tr className="text-muted-foreground border-border border-b">
                  <th className="py-2 pr-4 font-medium">
                    {messages.invoiceDate}
                  </th>
                  <th className="py-2 pr-4 font-medium">
                    {messages.invoicePlan}
                  </th>
                  <th className="py-2 pr-4 font-medium">
                    {messages.invoiceStatus}
                  </th>
                  <th className="py-2 pr-4 font-medium">
                    {messages.invoiceAmount}
                  </th>
                  <th className="py-2 font-medium">{messages.invoiceLink}</th>
                </tr>
              </thead>
              <tbody>
                <TableRowsSkeleton columnCount={5} rowCount={3} />
              </tbody>
            </table>
          </div>
        ) : invoiceLoadFailed ? (
          <div className="flex flex-col items-start gap-3">
            <p className="text-muted-foreground text-sm">
              {messages.invoicesLoadError}
            </p>
            {onRetry ? (
              <Button
                variant="outline"
                size="sm"
                onClick={onRetry}
                text={messages.retry}
              />
            ) : null}
          </div>
        ) : invoices.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            {messages.invoicesEmpty}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead>
                <tr className="text-muted-foreground border-border border-b">
                  <th className="py-2 pr-4 font-medium">
                    {messages.invoiceDate}
                  </th>
                  <th className="py-2 pr-4 font-medium">
                    {messages.invoicePlan}
                  </th>
                  <th className="py-2 pr-4 font-medium">
                    {messages.invoiceStatus}
                  </th>
                  <th className="py-2 pr-4 font-medium">
                    {messages.invoiceAmount}
                  </th>
                  <th className="py-2 font-medium">{messages.invoiceLink}</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((invoice) => (
                  <tr
                    key={invoice.id}
                    className="border-border border-b last:border-0"
                  >
                    <td className="py-3 pr-4">
                      <FormattedDateTime
                        date={invoice.created}
                        className="text-muted-foreground text-sm"
                      />
                    </td>
                    <td className="py-3 pr-4">
                      {invoice.planKey ? planNames[invoice.planKey] : "-"}
                    </td>
                    <td className="py-3 pr-4 capitalize">{invoice.status}</td>
                    <td className="py-3 pr-4">
                      {invoice.amountPaid != null
                        ? formatStripeAmount(
                            invoice.amountPaid,
                            invoice.currency,
                            i18n.locale,
                          )
                        : "-"}
                    </td>
                    <td className="py-3">
                      {invoice.hostedInvoiceUrl ? (
                        <a
                          href={invoice.hostedInvoiceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-primary underline-offset-3 hover:underline hover:decoration-dotted"
                        >
                          {messages.viewInvoice}
                        </a>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {invoicesHasMore && onLoadMore ? (
          <div>
            <Button
              variant="outline"
              size="sm"
              onClick={onLoadMore}
              disabled={loading}
              text={messages.loadMoreInvoices}
            />
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

interface CancelSectionProps {
  canManage: boolean;
  loading: boolean;
  disabled?: boolean | undefined;
  activeUntil: string | null;
  isTrialing?: boolean | undefined;
  onOpenStripe: () => void;
}

export function CancelSection({
  canManage,
  loading,
  disabled = false,
  activeUntil,
  isTrialing = false,
  onOpenStripe,
}: CancelSectionProps) {
  const messages = useBillingMsgs();

  if (!canManage) {
    return null;
  }

  const description = isTrialing
    ? activeUntil
      ? messages.cancelTrialDescription(activeUntil)
      : messages.trialCancelDescription
    : activeUntil
      ? messages.cancelDescription(activeUntil)
      : messages.cancelDescriptionDefault;

  return (
    <Card className={cardClass}>
      <CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2">
          <p className="text-lg font-semibold">{messages.cancelTitle}</p>
          <p className="text-muted-foreground text-sm">{description}</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={onOpenStripe}
          loading={loading}
          disabled={disabled || loading}
          text={loading ? messages.processing : messages.cancelAction}
          className="shrink-0"
        />
      </CardContent>
    </Card>
  );
}

interface ContinueSectionProps {
  canManage: boolean;
  loading: boolean;
  disabled?: boolean | undefined;
  activeUntil: string | null;
  isTrialing?: boolean | undefined;
  onOpenStripe: () => void;
}

export function ContinueSection({
  canManage,
  loading,
  disabled = false,
  activeUntil,
  isTrialing = false,
  onOpenStripe,
}: ContinueSectionProps) {
  const messages = useBillingMsgs();

  if (!canManage) {
    return null;
  }

  const description = isTrialing
    ? activeUntil
      ? messages.continueTrialDescription(activeUntil)
      : messages.trialDescriptionDefault
    : activeUntil
      ? messages.continueDescription(activeUntil)
      : messages.continueDescriptionDefault;

  return (
    <Card className={cardClass}>
      <CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2">
          <p className="text-lg font-semibold">{messages.continueTitle}</p>
          <p className="text-muted-foreground text-sm">{description}</p>
        </div>
        <Button
          variant="default"
          size="sm"
          onClick={onOpenStripe}
          loading={loading}
          disabled={disabled || loading}
          text={loading ? messages.processing : messages.continueAction}
          className="shrink-0"
        />
      </CardContent>
    </Card>
  );
}
