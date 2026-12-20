# DiamondLux

DiamondLux is a responsive fashion storefront deployed on Cloudflare Pages at https://diamondlux.pages.dev.

## Architecture

- Static storefront in `index.html`.
- Cloudflare Pages Functions under `functions/api/`.
- Cloudflare D1 binding `DB` backed by the `diamondlux-orders` database.
- Shopping bag persisted in the visitor's browser; orders stored in D1.
- Stripe-hosted Checkout for one-time card payments, with cash on delivery retained as an alternative.
- Stripe webhook endpoint: `POST /api/stripe-webhook`.
- Private order and inventory dashboard: `/admin.html`.
- Public availability endpoint: `GET /api/catalog`.

## Payments

The Stripe integration was prepared for the existing **DIAMOND LOUNGE** Stripe merchant account in live mode, but checkout is now code-gated off by default.

- `POST /api/card-checkout` validates the catalog, stores an idempotent order, and creates a hosted Checkout Session.
- `GET /api/order-confirmation` verifies the Checkout Session with Stripe before showing the customer a paid/pending state.
- `POST /api/stripe-webhook` verifies Stripe signatures and updates order status from the latest Checkout Session state.
- Stripe Checkout Sessions use server-calculated prices; browser-submitted prices are never trusted.
- The D1 schema includes stable request keys, Checkout Session references, payment-intent references, confirmation tokens, and processed webhook event IDs.

### Required Cloudflare secret

Card payments remain paused. Do not enable them until the merchant configuration, catalog prices, inventory, and a real payment/refund flow have been reviewed. If card checkout is explicitly approved later, configure both the `CARD_CHECKOUT_ENABLED=true` variable and the secret below in the Cloudflare Pages project `diamondlux`:

- Variable: `CARD_CHECKOUT_ENABLED=true`
- Name: `STRIPE_SECRET_KEY`
- Type: Secret
- Value: a live restricted secret key from the DIAMOND LOUNGE Stripe account with permission to create and retrieve Checkout Sessions.

The live Stripe webhook endpoint has been registered at:

`https://diamondlux.pages.dev/api/stripe-webhook`

Its signing secret is stored in Cloudflare as `STRIPE_WEBHOOK_SECRET`. Never put either secret in GitHub or browser code.

## Current features

- Responsive storefront with five product cards, collection filters, and representative photography. Clothing sizes are limited to Small, Medium, and Large; footwear uses shoe sizing and eyewear is one size.
- Persistent shopping bag with quantity controls and server-calculated subtotal/shipping.
- Checkout form with customer and delivery details.
- Hosted Stripe card checkout integration is present but explicitly disabled unless the `CARD_CHECKOUT_ENABLED=true` Cloudflare environment variable is intentionally enabled and the Stripe secret is configured. It remains paused by default.
- Cash-on-delivery order intake.
- Customer order tracking.
- Private order dashboard at `/admin.html`, including product stock counts and availability controls.
- Product availability appears on storefront cards. Confirmed quantities are checked at checkout, and D1 triggers decrement tracked stock atomically to prevent overselling. Cancelling an order restores only the quantities deducted for that order, once; cancelled orders cannot be reopened.

## Launch limitations

- Displayed prices are starter prices and must be approved before taking real orders.
- Product photographs are representative Pexels stock photos, not verified photos of DiamondLux inventory. Final product photography and actual stock must be supplied or approved.
- Inventory is manually managed in the private order desk. Products start with untracked stock until the owner enters verified quantities; blank stock means untracked, zero means sold out. Automatic supplier synchronization, customer accounts, automated email receipts, and shipping-label integration are not included.
- Card checkout remains disabled by default. Do not enable it or advertise card payments until the merchant configuration, approved catalog, and payment/refund flow have been reviewed.

## Deployment

Cloudflare Pages project: `diamondlux`, connected to GitHub repository `jeffreygustave1/DIAMONDLUX` on branch `main`. Wrangler configuration is in `wrangler.toml`.
