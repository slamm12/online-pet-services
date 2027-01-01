/**
 * PLACEHOLDER for PayMongo's automatic messages. It accepts nothing yet.
 *
 * When PayMongo is added, this has to:
 *   1. check the signature in the request against the webhook's secret key,
 *   2. read the payment's reference and amount (PayMongo counts in centavos, the database in pesos),
 *   3. call confirmPayment("paymongo", ref, amount), which is safe to call twice,
 *   4. send the emails with sendWaiting().
 */
export const action = () => new Response("PayMongo is not connected yet", { status: 501 });
