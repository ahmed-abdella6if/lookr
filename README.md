# LOOKR — Multi-Brand Fashion Marketplace (client prototype)

Frontend-only prototype: React + Vite, Tailwind CSS v4, Lucide icons, React Router. All data is mock data held in React state and persisted to `localStorage`.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build
```

## Routes

| Route | Page |
|---|---|
| `/` | Editorial homepage |
| `/brands`, `/brands/:brandId` | Brand directory, brand storefronts |
| `/shop` | Catalogue with search, category/brand/colour/size/price filters, sorting (`?q=`, `?cat=`, `?new=1`) |
| `/product/:productId` | Product details + **Complete Your Fit** recommender + outfit builder (demo: `/product/nl-oversized-black-tee`) |
| `/cart`, `/checkout`, `/order/:orderId` | Bag (persisted), demo checkout, confirmation |
| `/account` | Demo customer profile and order history |
| `/become-a-partner` | Brand application form → pending application in admin |
| `/admin/*` | Platform owner dashboard (applications, brands, products, orders, categories, settings) |
| `/brand-dashboard/*` | Brand owner dashboard (switch brand account in the top bar) |

Admin → Settings → **Reset demo data** restores the original presentation state.

## Structure

```
src/
  data/          mock seed data (brands, products, orders, taxonomy, image ids)
  lib/recommend.js  rule-based outfit engine (pure functions, no React)
  services/repository.js  data access — the single swap point for Supabase
  store/StoreContext.jsx  app state + actions (brands, products, orders, cart)
  components/    design system pieces (ProductCard, Img, OutfitRecommender, dashboard kit…)
  pages/         public pages, admin/, brand/
```

### Recommendation engine
`getRecommendations(product, products, { brands })` filters out the product itself, sold-out items, hidden items and products from non-approved brands, then scores each candidate on complementary category, colour pairing, style affinity, silhouette balance and a cross-brand bonus. Each result carries a match %, a score breakdown and a plain-language explanation built from the product's attributes.

## Supabase

```
supabase/
  migrations/20261017000000_lookr_schema.sql   tables, enums, RLS, RPCs, storage buckets
  seed.sql                                     demo data (generated — same data as the prototype)
  scripts/generate-seed.mjs                    regenerates seed.sql from src/data
```

**Apply:** with the Supabase CLI run `supabase db reset` (applies the migration then `seed.sql`), or paste the migration and then `seed.sql` into the SQL editor of a hosted project.

**First admin:** sign up in the app, then in the SQL editor:

```sql
update public.profiles set role = 'admin' where email = 'you@example.com';
-- link a user to a brand for the brand dashboard
insert into public.brand_members (brand_id, user_id)
select b.id, p.id from public.brands b, public.profiles p
where b.slug = 'northline' and p.email = 'owner@example.com';
```

### Data model

| Table | Purpose |
|---|---|
| `profiles` | one row per auth user (auto-created on sign-up); `role` = `customer` \| `admin` |
| `brands` | applications and live brands; `status` = `pending` \| `approved` \| `rejected` \| `suspended` |
| `brand_members` | which users manage which brand (owner / staff) |
| `products`, `product_images` | catalogue; `colors[1]` is the main colour used for matching |
| `orders`, `order_items` | orders with snapshotted line items; per-line `fulfillment` set by each brand |
| `categories`, `colors`, `styles` | lookups for filters |
| `category_complements`, `color_pairs`, `style_affinity` | outfit-engine rules (editable data, not code) |
| `marketplace_settings` | commission, free-delivery threshold, shipping fee, cross-brand bonus |

### Security (RLS)

- **Public:** reads approved brands, and active products of approved brands (also via the `storefront_products` view).
- **Customers:** read and update their own profile, read their own orders, submit brand applications (always created as `pending`).
- **Brand members:** manage their own brand's profile and products, upload to `product-images/<brand_id>/…`, and read only their own order lines via `brand_order_lines()`. They can't change their brand's status or see order totals.
- **Admins:** everything, including brand status, hiding products and order status.
- Triggers block privilege escalation: only admins can change `brands.status` or `profiles.role`, and products can't be moved to another brand.

### RPCs

| Function | Use |
|---|---|
| `place_order(customer jsonb, items jsonb)` | checkout; prices, stock, sizes and brand status are checked server-side and stock is decremented |
| `get_recommendations(product_id, limit, primary_only)` | SQL version of `src/lib/recommend.js` (same scores and ranking) |
| `brand_order_lines(brand_id)` / `set_brand_fulfillment(order, brand, status)` | brand dashboard orders |
| `admin_overview()` | admin dashboard stats |

### Frontend connection

The app runs in one of two modes, chosen at start-up:

| Mode | When | Data |
|---|---|---|
| **Supabase** | `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` are set (see `.env.example`; `.env.local` holds the LOOKR project) | live database, real auth, RLS |
| **Demo** | variables empty | local mock data in `localStorage`, every area open |

Restart `npm run dev` after changing env variables.

- `src/lib/supabase.js` — client
- `src/services/supabaseApi.js` — every query, RPC and storage upload
- `src/services/mappers.js` — database rows ⇄ UI shapes (UI ids are the `slug` columns; enums are lowercase in the database)
- `src/store/AuthContext.jsx` — session, profile, brand memberships, sign in / up / out
- `src/components/RequireAuth.jsx` — route guards (`/account` signed in, `/admin` admin, `/brand-dashboard` brand member or admin)
- `src/pages/Login.jsx` — sign in / create account; afterwards admins land on `/admin`, brand members on `/brand-dashboard`, customers on `/account`

Guests can browse and check out. Signed-in customers get their saved details pre-filled and see their orders in My Orders. Brand applications require an account. Image uploads go to the `product-images` / `brand-assets` buckets.

### Roles — giving people access

Anyone who signs up is a **customer**. Promote people in the SQL editor:

```sql
-- make an admin
update public.profiles set role = 'admin' where email = 'you@example.com';

-- link a user to a brand (they get the brand dashboard for it)
insert into public.brand_members (brand_id, user_id)
select b.id, p.id from public.brands b, public.profiles p
where b.slug = 'northline' and p.email = 'owner@example.com';
```

Approving an application in the admin dashboard makes the brand public; linking its owner with the second statement gives them the dashboard.

Supabase sends a confirmation email on sign-up by default. For quicker demos you can turn off **Confirm email** under Authentication → Sign In / Providers → Email.

Photography: Unsplash (free licence), loaded from the Unsplash CDN with a styled fallback if an image fails.

## Deploying to Vercel

- Framework preset: **Vite** (`vercel.json` sets `npm run build` → `dist`, an SPA rewrite so
  refreshing nested routes such as `/product/…` works, and basic security headers).
- Environment variables (Production and Preview): `VITE_SUPABASE_URL`,
  `VITE_SUPABASE_PUBLISHABLE_KEY` (the publishable key — never a secret/service-role key).
  A production build without them shows a "temporarily unavailable" page instead of the
  demo data; set `VITE_ALLOW_DEMO=true` only for an intentional demo deployment.
- Supabase → Authentication → URL Configuration: set **Site URL** to the production domain and
  add `https://<your-domain>/login` and `https://<your-domain>/account` to **Redirect URLs**
  (used by sign-up confirmation and password-reset emails).
