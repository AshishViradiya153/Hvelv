/** Stripe `adjustable_quantity.maximum` bound; the product cap is MAX_EXTRA_SEATS below.
 * @see https://docs.stripe.com/api/checkout/sessions/create#create_checkout_session-optional_items-adjustable_quantity-maximum */
export const STRIPE_ADJUSTABLE_QTY_MAX = 999_999;

/** Product cap for extra seats, shared by the server schema and the UI stepper. */
export const MAX_EXTRA_SEATS = 10_000;
