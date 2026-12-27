/* @license Enterprise */

"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type SubmitEvent,
} from "react";
import { useLingui } from "@lingui/react/macro";
import {
  Elements,
  PaymentElement,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js";
import type { Appearance } from "@stripe/stripe-js";
import { useTheme } from "next-themes";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { asOrganizationId } from "@hvelv/shared/lib/ids";
import type {
  BillingCurrency,
  BillingInterval,
  PlanKey,
} from "@hvelv/stripe/catalog";
import { Button } from "@hvelv/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogSection,
  DialogTitle,
} from "@hvelv/ui/components/dialog";
import { CreditCard, Lock } from "@hvelv/ui/components/icons";
import { Spinner } from "@hvelv/ui/components/spinner";

import { useSessionContext } from "@/features/auth";
import { usePlanMsgs } from "@/features/billing/components/plans";
import {
  fetchCardSession,
  type CardSession,
} from "@/features/billing/shared/billingClient.ts";
import { isTransientCardError } from "@/features/billing/shared/subscriptions/card/cardRetry.ts";
import { getStripe } from "@/features/billing/shared/subscriptions/stripeBrowser.ts";
import { finishCard } from "@/lib/actions/billing";
import { ApiRequestError } from "@/lib/api/clientErrors";

type CardOutcome = {
  planKey: PlanKey;
  productPath: "document" | "dataroom";
  trialDays: number;
  trial: boolean;
};

type CardDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organizationId: string;
  planKey: PlanKey;
  productPath: "document" | "dataroom";
  interval: BillingInterval;
  currency: BillingCurrency;
  onSuccess: (result: CardOutcome) => void | Promise<void>;
  /** Session fetch reports an already-active subscription; parent finishes onboarding instead of showing an error. */
  onAlreadySubscribed?: (() => void | Promise<void>) | undefined;
};

function stripeAppearance(isDark: boolean): Appearance {
  return {
    theme: isDark ? "night" : "stripe",
    variables: {
      borderRadius: "8px",
      fontFamily:
        'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      fontSizeBase: "14px",
      spacingUnit: "3px",
      colorPrimary: isDark ? "#fafafa" : "#171717",
    },
  };
}

function FormChrome({
  errorMessage,
  isSubmitting,
  submitLabel,
  onCancel,
  onSubmit,
  children,
}: {
  errorMessage?: string | null | undefined;
  isSubmitting: boolean;
  submitLabel: string;
  onCancel: () => void;
  onSubmit: (event: SubmitEvent<HTMLFormElement>) => void;
  children: ReactNode;
}) {
  const { t } = useLingui();
  const stripe = useStripe();
  const elements = useElements();
  const isReady = Boolean(stripe && elements);

  return (
    <form
      onSubmit={onSubmit}
      className="flex min-h-0 flex-1 flex-col space-y-0"
    >
      <DialogSection className="min-h-0 flex-1 space-y-3 overflow-y-auto">
        <div className="relative min-h-42">{children}</div>
        {errorMessage ? (
          <p className="text-destructive border-destructive/20 bg-destructive/5 rounded-md border px-3 py-2.5 text-sm">
            {errorMessage}
          </p>
        ) : null}
        <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
          <Lock className="size-3 shrink-0" aria-hidden />
          {t`Secured by Stripe. Your card details are stored securely for future payments.`}
        </p>
      </DialogSection>
      <DialogFooter className="shrink-0">
        <Button
          type="button"
          variant="outline"
          className="w-full"
          disabled={isSubmitting}
          onClick={onCancel}
          text={t`Cancel`}
        />
        <Button
          type="submit"
          className="w-full"
          disabled={!isReady || isSubmitting}
          loading={isSubmitting}
          text={submitLabel}
        />
      </DialogFooter>
    </form>
  );
}

type CardFormProps = {
  organizationId: string;
  productPath: "document" | "dataroom";
  customerEmail: string | null;
  session: CardSession;
  onCancel: () => void;
  onSuccess: (result: CardOutcome) => void | Promise<void>;
};

function CardForm({
  organizationId,
  productPath,
  customerEmail,
  session,
  onCancel,
  onSuccess,
}: CardFormProps) {
  const { t } = useLingui();
  const planMessages = usePlanMsgs();
  const stripe = useStripe();
  const elements = useElements();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!stripe || !elements || isSubmitting) return;

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const { error: validationError } = await elements.submit();
      if (validationError) {
        setSubmitError(validationError.message ?? planMessages.cardError);
        return;
      }

      const returnUrl = `${window.location.origin}/welcome/onboarding?setup_subscription_id=${encodeURIComponent(session.subscriptionId)}&product_path=${productPath}`;
      const { error } =
        session.intentType === "setup"
          ? await stripe.confirmSetup({
              elements,
              clientSecret: session.clientSecret,
              confirmParams: { return_url: returnUrl },
              redirect: "if_required",
            })
          : await stripe.confirmPayment({
              elements,
              clientSecret: session.clientSecret,
              confirmParams: { return_url: returnUrl },
              redirect: "if_required",
            });

      if (error) {
        setSubmitError(error.message ?? planMessages.cardError);
        return;
      }

      let result;
      for (let attempt = 0; attempt < 6; attempt += 1) {
        result = await finishCard({
          organizationId: asOrganizationId(organizationId),
          subscriptionId: session.subscriptionId,
          productPath,
        });
        if (
          result.success ||
          !isTransientCardError(result.code) ||
          attempt === 5
        ) {
          break;
        }
        await new Promise((resolve) =>
          setTimeout(resolve, 500 * (attempt + 1)),
        );
      }
      if (!result?.success) {
        setSubmitError(result?.error ?? planMessages.cardError);
        return;
      }

      await onSuccess({
        planKey: result.data.planKey,
        productPath: result.data.productPath,
        trialDays: result.data.trialDays,
        trial: result.data.trial,
      });
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : planMessages.cardError,
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <FormChrome
      errorMessage={submitError}
      isSubmitting={isSubmitting}
      submitLabel={isSubmitting ? planMessages.processing : t`Add credit card`}
      onCancel={onCancel}
      onSubmit={handleSubmit}
    >
      <PaymentElement
        options={{
          ...(customerEmail
            ? { defaultValues: { billingDetails: { email: customerEmail } } }
            : {}),
        }}
      />
    </FormChrome>
  );
}

type CardSessionState =
  | { key: string; status: "ready"; session: CardSession }
  | { key: string; status: "error"; message: string | null };

export function CardDialog({
  open,
  onOpenChange,
  organizationId,
  planKey,
  productPath,
  interval,
  currency,
  onSuccess,
  onAlreadySubscribed,
}: CardDialogProps) {
  const { i18n, t } = useLingui();
  const { user } = useSessionContext();
  const { resolvedTheme } = useTheme();
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  const prepareError = t`Could not prepare the payment form.`;
  const appearance = useMemo(
    () => stripeAppearance(resolvedTheme === "dark"),
    [resolvedTheme],
  );
  const stripePromise = useMemo(() => getStripe(), []);
  const [reloadKey, setReloadKey] = useState(0);
  const onAlreadySubscribedRef = useRef(onAlreadySubscribed);
  useEffect(() => {
    onAlreadySubscribedRef.current = onAlreadySubscribed;
  }, [onAlreadySubscribed]);
  const [state, setState] = useState<CardSessionState | null>(null);
  const sessionKey = `${organizationId}:${planKey}:${interval}:${currency}`;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const key = `${organizationId}:${planKey}:${interval}:${currency}`;
    void fetchCardSession(
      { organizationId, planKey, interval, currency },
      tr,
    ).then(
      (session) => {
        if (!cancelled) setState({ key, status: "ready", session });
      },
      (error: unknown) => {
        if (cancelled) return;
        if (
          error instanceof ApiRequestError &&
          error.code === "billing.subscription_exists" &&
          onAlreadySubscribedRef.current
        ) {
          void onAlreadySubscribedRef.current();
          return;
        }
        setState({
          key,
          status: "error",
          message:
            error instanceof Error && error.message ? error.message : null,
        });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [open, organizationId, planKey, interval, currency, tr, reloadKey]);

  // clientSecret mode: intent is server-created (subscription pending intent),
  // so PaymentElement binds to its methods; deferred mode mismatches and warns.
  const current = state?.key === sessionKey ? state : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        size="medium"
        className="flex max-h-[min(88dvh,720px)] flex-col sm:max-w-lg"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="bg-muted text-foreground inline-flex size-8 items-center justify-center rounded-lg">
              <CreditCard className="size-4" aria-hidden />
            </span>
            {t`Add your credit card`}
          </DialogTitle>
          <DialogDescription>
            {t`Add your credit card below. Once added, your subscription will start automatically.`}
          </DialogDescription>
        </DialogHeader>
        {!current ? (
          <DialogSection className="flex min-h-42 flex-col items-center justify-center gap-3">
            <Spinner className="text-muted-foreground h-5 w-5" aria-hidden />
            <p className="text-muted-foreground text-sm">
              {t`Preparing secure payment form…`}
            </p>
          </DialogSection>
        ) : current.status === "error" ? (
          <DialogSection className="flex min-h-42 flex-col items-center justify-center gap-3">
            <p className="text-destructive text-sm" role="alert">
              {current.message ?? prepareError}
            </p>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                text={t`Cancel`}
              />
              <Button
                type="button"
                onClick={() => {
                  setState(null);
                  setReloadKey((value) => value + 1);
                }}
                text={t`Try again`}
              />
            </div>
          </DialogSection>
        ) : (
          <Elements
            key={`${sessionKey}:${current.session.subscriptionId}:${current.session.intentType}:${current.session.amount}`}
            stripe={stripePromise}
            options={{
              clientSecret: current.session.clientSecret,
              appearance,
            }}
          >
            <CardForm
              organizationId={organizationId}
              productPath={productPath}
              customerEmail={user?.email ?? null}
              session={current.session}
              onCancel={() => onOpenChange(false)}
              onSuccess={onSuccess}
            />
          </Elements>
        )}
      </DialogContent>
    </Dialog>
  );
}
