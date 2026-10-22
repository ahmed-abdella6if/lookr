# LOOKR outfit-matching policy

How the engine (`src/lib/matching/`) decides what may be recommended with a product.
The guiding rule: **block only what is clearly wrong; score everything else.** Creative
outfits must stay possible, so most "unusual" combinations lower a score instead of
being removed.

## 1. Hard rules — never shown, at any stage

| Rule | Why |
|---|---|
| A product from another brand ("Complete your fit" is same-brand only) | Each brand's product pages recommend that brand's own pieces. Enforced by `recommendation_candidates(p_brand, …)` in the database and again by the engine (`sameBrandOnly`). The bag still accepts several brands; each gets its own WhatsApp order. |
| The product itself, or another colour of the same product (same brand + name without colour words) | Not a second piece |
| Product not `active`, or its brand not `approved` | Not publicly sellable |
| No colour/variant in stock | Cannot be bought |
| Category affinity below the *weak* tier (e.g. top + top, dress + trousers, cap + cap) | Does not complete an outfit |

These are applied before scoring and are never relaxed by fallback stages. The database
candidate query (`recommendation_candidates`) applies the visibility and stock rules
again server-side.

## 2. Clashes — only as a labelled alternative

A clash keeps the pairing out of the normal list. It can appear only when there would
otherwise be fewer than 2 recommendations, labelled **"Alternative suggestion"**.

| Clash | Definition | Examples blocked | Still allowed |
|---|---|---|---|
| **Colour clash** | Colour factor < 0.42: two competing patterns, saturated hues that fight, or a curated colour pair an admin scored below 13/30 | Red + green-blue mid-wheel pair, floral + stripe | Any neutral with anything, complementary colours, tonal outfits |
| **Dress-code clash** | One piece is *athletic* and the other *formal* | Tracksuit + red heels, suit + running shoes, evening gown + gym trainers, joggers + oxfords | Suit + clean leather sneakers, hoodie + blazer, joggers + blazer, tracksuit + loafers, hoodie + heels |

**Athletic**: style `sport`, `activewear`, `athleisure`… or a name/category/tag word such as
tracksuit, jogger, running, gym, slides, leggings.
**Formal**: style `formal`, `elegant`, `evening`, `cocktail`… or a word such as heel,
stiletto, pump, oxford, derby, brogue, gown, tuxedo, suit, tie, clutch.
`tailored`, `classic`, `minimal` and `contemporary` are deliberately *not* formal, so
smart-casual mixes are scored rather than blocked. Lists live in `DRESS_CODE`
(`defaults.js`).

The reported case — **Grey Tracksuit Set + Red Heels (73)** — is now a dress-code clash
and no longer appears in the normal list.

## 3. Scored, not blocked

Everything else is a normal pairing whose score reflects how well it works:

- **Category** (role matrix or curated admin pair), **colour**, **style**, **silhouette**,
  weighted and re-balanced over the factors that apply.
- **Missing data** lowers confidence: a pairing known only by its category scores ~65 and
  can never outrank one whose colour and style were checked.
- **Accent colours**: shoes and accessories in a neutral that matches the outfit (black
  boots with black jeans, a black clutch with a black dress) score at least 0.75 on colour
  instead of the garment-level "black + black" rule.
- **Style distance** (e.g. sport vs. minimal 0.35) lowers the score but is not a clash.

## 4. What gets shown

1. The best `minResults` (3) **strong**-category partners are guaranteed, so a T-shirt
   always gets its bottoms first.
2. The rest of the list (up to 6) goes to the best remaining **strong or acceptable**
   match, so a 60-point strong-category item cannot keep out an 80-point acceptable one.
3. **Alternatives** (weak category, or a clash) only when steps 1–2 give fewer than 2.
4. Shown in score order; the cross-brand bonus and same-brand penalty only choose among
   near-equal candidates and never put a weaker match above a better one.

## 5. Changing the policy

- Weights, thresholds, bonus/penalty, category roles, curated category/colour/style rules:
  admin UI (Settings, Categories, Matching → rules), stored in the database.
- Dress-code word lists, neutral colours, accent roles: code (`defaults.js`), covered by
  `tests/acceptance.test.js`.

## Known gaps

- `products.audience` (men/women/unisex) is stored but not set by the product form, so
  gendered combinations (e.g. a men's tie with a women's gown) are not distinguished.
- Dress code is inferred from words; a formal shoe named without a formal word
  ("Black Leather Shoe", style `minimal`) is treated as neutral.
