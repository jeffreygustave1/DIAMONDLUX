# DiamondLux

DiamondLux is a responsive fashion storefront deployed on Cloudflare Pages at https://diamondlux.pages.dev.

## Architecture

- Static storefront in `index.html`.
- Cloudflare Pages order endpoint: `POST /api/order`.
- Cloudflare D1 binding `DB` backed by the `diamondlux-orders` database.
- Shopping bag is persisted in the visitor's browser; submitted orders are stored in D1.

## Features in this build

- Responsive storefront with collection filters, product detail cards, sizes, and product photography.
- Persistent shopping bag with quantity controls and subtotal/shipping calculation.
- Checkout form with customer and delivery details.
- Server-side product/size validation and order total calculation.
- Order reference confirmation and D1 order storage.
- Cash-on-delivery order intake. Orders are marked received/pending and require availability and delivery confirmation.

## Important launch limitations

- Displayed prices are starter prices and must be approved before accepting real customer orders.
- Product photographs are representative Pexels stock photos, not verified photos of DiamondLux inventory. Final product photography and actual stock must be supplied or approved.
- Online card payments are not enabled. A dedicated/approved DiamondLux payment account and payment gateway integration are required before card checkout can be activated.
- No inventory synchronization, customer accounts, automated email receipts, shipping-label integration, or admin order dashboard is enabled yet.
- Orders are recorded in D1; the owner needs a secure order-management view before using the site for live fulfillment.

## Deployment

Cloudflare Pages project: `diamondlux`, connected to GitHub repository `jeffreygustave1/DIAMONDLUX` on branch `main`. Wrangler configuration is in `wrangler.toml`.
