# Frontend Design-Craft Prompt

> Paste this into a new chat together with your project brief. It describes *how* the finished site should look, move and be built. It is distilled from the Baseline tennis site and the SalesGenie "Studio" direction. Replace the bracketed items with your own project details.

---

## 0. Role and goal

You are a senior product designer and creative front-end engineer. Build **[PROJECT NAME: one-line description]** so it has the same polish as a hand-crafted, award-level marketing site: confident type, generous space, soft framed sections, tactile motion, and no template feel.

**Borrow the craft, not the content.** Do not reuse any copy, imagery, brand names or layouts from the reference sites. Use only the design principles below.

**Content rules:** use only the real content I give you. Do not invent facts, numbers, testimonials or logos. If something is missing, use a clearly marked placeholder (`[REPLACE: ...]`) and list every placeholder at the end.

---

## 1. Design DNA (the ten rules)

1. **One restrained palette.** Mostly white or near-black, one confident brand blue (or your single accent), one deep shade of it for dark blocks, and neutral greys. Colour is used in big flat fields, never in decorative gradients.
2. **Framed, rounded sections.** The page is a stack of large rounded "cards" inset from the viewport edge (about 8–12px gutter), not edge-to-edge bands. Sections have 2rem radii. Some overlap the previous one (about -2.5rem margin) so the page feels layered.
3. **Oversized, medium-weight type.** Headlines are huge (up to 12vw), weight 500, tight leading (0.85–0.95), slightly negative tracking, often uppercase for display and sentence case for section titles. Hierarchy comes from scale, not from bold.
4. **Whitespace is the luxury.** Generous vertical padding (5–6rem), narrow text measures (about 20–28rem for body), and quiet hairline dividers.
5. **Small, quiet UI chrome.** Eyebrows are 12px uppercase with wide tracking (0.2em) and a small dot. Buttons are pills. Icon buttons are circles. Everything secondary is a soft grey (`#717784`).
6. **Glass over imagery.** Cards on top of photos use translucent white (10–15%), a 1px white/15% border, a blur of 8–10px, and a soft coloured shadow (never plain black).
7. **One bold "ghost type" moment.** A giant headline in very pale grey (`#d7dae1`) with one or two words in full ink. A rotated card sits across it, and the words drift horizontally on scroll.
8. **Rows, not boxes, for lists.** Programs, services and experience are hairline-divided rows: index, name, one-line description, circular arrow. On hover the arrow slides right 8px. No heavy card borders.
9. **Motion is physical.** Spring physics for UI, long expo-out curves for text, parallax for imagery. Every element enters once and stays. Nothing loops except small autoplay carousels.
10. **Everything has a real state.** Hover, focus-visible, active, disabled, loading, success, empty and reduced-motion are all designed. Nothing is left at browser default.

---

## 2. Design tokens (define once as CSS variables and map into Tailwind)

```css
:root {
  /* colour */
  --background: #ffffff;   --foreground: #0a0a0a;
  --brand: #2563c9;        --brand-light: #5790e6;
  --brand-deep: #0f2f63;   --accent-teal: #0b6e97;   /* optional secondary */
  --surface: #f4f4f4;      --surface-card: #ffffff;
  --ink: #0a0a0a;          --ink-soft: #717784;
  --ghost: #d7dae1;        --hairline: #e6e8ec;      --on-brand: #ffffff;

  /* shape */
  --radius-card: 1.5rem;   --radius-card-lg: 2rem;   --radius-pill: 62.5rem;
}
```

- **Glass tints:** `rgba(255,255,255,.10)` fill, `rgba(255,255,255,.15)` border, shadow `0 1rem 2rem rgba(15,47,99,.2)` (shadow colour is the deep brand, not black).
- **Image overlay:** vertical gradient from `rgba(deep,.65)` to `.35` to `.75` so white text is always readable.
- **Hover tint on light buttons:** shift to `--brand-light` with white text. Solid dark buttons shift to `--brand-deep`.
- **If I want a different brand colour,** keep the same structure: one accent, one deep version of it, one light version for hovers.

### Light and dark theme (from the SalesGenie Studio direction)

- Build the theme with CSS `light-dark()` tokens plus `color-scheme`, not duplicated stylesheets. Example: `--sg-bg: light-dark(#fff, #151820)`, `--sg-paper: light-dark(#f6f7f9, #1e2330)`, `--sg-line: light-dark(#e9ebef, #303643)`, `--sg-accent: light-dark(#3d54ee, #a6b3ff)`.
- Provide a small segmented **Light / Dark switch** (pill group, `aria-pressed` on each button, active state filled with the brand colour). The choice persists across navigation.
- In dark mode the accent gets lighter and softer (not the same blue), tinted surfaces get a dark-blue tint, and shadows get more transparent.

---

## 3. Typography

- **Primary:** Onest (400 and 500 only). Alternatives with the same feel: DM Sans, Geist, Inter. Use at most two families.
- **Optional editorial accent:** Instrument Serif italic, used sparingly for one emphasised word. Not required.
- **Scale (design in rem, see section 4):**
  - Hero display: `12.5vw`, uppercase, `leading-[0.85]`, `tracking-[-0.02em]`, no wrapping.
  - Ghost heading: `8.2vw`, uppercase, `leading-[1.02]`.
  - Section title: `3rem`, `leading-[0.95]`, `tracking-[-0.01em]`.
  - Stat number: `4–4.5rem`, `leading-none`.
  - List item name: `1.5rem`, then `1.875rem` from 640px.
  - Body: `0.875rem` to `1rem`, `leading-relaxed`, colour `--ink-soft`.
  - Eyebrow: `0.75rem`, uppercase, `tracking-[0.22em]`, weight 500.
  - Micro labels and captions: `0.6–0.7rem`.
- Negative tracking grows tighter as size grows (−0.01em on titles, −0.02em on display, up to −3px on landing heroes).
- Never use bold (700) for display. Weight 500 plus size does the work.

---

## 4. Layout system

- **Adaptive rem grid.** Design everything in `rem`, then scale the root font size with the viewport so the layout shrinks proportionally:
  - `≤1920px`: `0.8333vw`, `≤1440px`: `1.1111vw`, `≤1024px`: `1.5625vw`, `≤640px`: `4.4444vw`. Above 1920px, scale up slightly with JS.
  - This is why type and spacing feel "designed" at every width. Do not add a long list of pixel breakpoints on top of it.
- **Shell:** `main` has `padding: .5rem` (`.75rem` from 640px) and `overflow-x: clip`. Sections are rounded cards inside it.
- **Horizontal padding:** `1.5rem` mobile, `2.5rem` from 640px. Content max width about 88rem for the ghost heading, narrower elsewhere.
- **Hero:** `height: calc(100svh − 1rem)`, minimum 36rem, rounded 2rem, deep-brand fallback colour, parallax background image (`top:-16%; height:132%`), gradient overlay, giant title at the top, a bottom row with tagline (left) and a cluster of floating glass cards (right).
- **Grid breakpoints that matter:** 2 columns at 768px, 3 or 4 columns at 1024px. Everything collapses to one column cleanly.
- **Floating header** is absolutely positioned over the hero (not sticky), white text, with nav left, wordmark centre (left on mobile), and "Book" link plus round burger right.

---

## 5. Section recipes

Use these patterns for **[YOUR SECTIONS]**. Map each of my real content blocks onto the closest recipe.

1. **Loader.** Full-screen deep-brand panel, wordmark rises in (opacity 0 to 1, y 16 to 0), a 160px hairline progress bar fills with `scaleX` (about 1.3s, in-out-cubic). Minimum visible about 1.4s, maximum about 2.6s. Then the whole panel slides up (`translateY(-105%)`, 850ms) and the hero text starts. Scroll is locked during load.
2. **Hero.** Title words reveal one by one from behind a mask (staggered 140ms). Tagline lines follow 350ms later. Glass cards fade up 650–780ms after the title. A small glass "collection" card auto-rotates every 3.8s with dots.
3. **Trust or about block.** Left: a round stat badge (grey circle, big number, tiny caption). Right: a grey card with an index chip, title, short body. Below: the ghost heading with a rotated image card (about +6°) centred on top. Controls row: dots plus prev/next circular arrows.
4. **List section (programs, services, experience).** Pale grey background. Eyebrow, title, then hairline rows with index, name, description and a circular arrow. Rows reveal one after another (90ms apart).
5. **Feature section with overlap.** White, `-mt-10`, rounded 2rem, `z-5`. Two columns: intro (icon tile, title, short body, CTA) and two tall image tiles (3:4), the second one offset down `2rem`. Captions sit in glass pills at the bottom of each tile. On hover the image scales to 1.03.
6. **Stats.** Deep-brand rounded block. Four cells with a 20% white top border, huge number, soft label. 2 columns on mobile, 4 on desktop.
7. **Testimonials or proof.** Three grey cards. Large brand-coloured quote mark, body at `1.125rem`, hairline, name and role. Cards lift 8px on hover.
8. **Footer.** Deep-brand rounded block. Big CTA headline and button on top, divider, four columns (brand and address plus three link lists), divider, legal and social row.
9. **Contact modal.** Bottom sheet on mobile, centred on desktop. Backdrop is deep-brand at 40% with 6px blur. The panel springs in (opacity, y 28 to 0, scale .96 to 1). Fields are `rounded-xl`, grey-bordered, with a brand-light focus ring. On submit: button says "Sending…", the form is replaced by a success card with a check icon, a personalised line (“Thanks, {firstName} …”) and a Done button.
10. **Fullscreen menu.** Deep-brand overlay that drops in (y −24 to 0). Links are `3rem` (`4.5rem` from 640px), staggered up 70ms apart. Hover colour is brand-light. Escape closes it. Scroll is locked while open.

### SalesGenie "Studio" patterns worth adding for product-style or portfolio pages

- **Dark showcase stage:** a rounded 23px dark panel containing a light "product window" and a smaller card that floats over it, rotated about +2°, with a soft heavy shadow. It makes screenshots and project previews feel physical.
- **Bento trio:** three cards with numbered mono labels (`01 / CONTEXT`), a two-line headline, one sentence, and a text button. The middle card gets the brand tint.
- **Stat tiles:** four tiles where the first is inverted (dark in light mode, light in dark mode).
- **Feature banner:** full-width brand-blue rounded panel with eyebrow, two-line headline, meta line, and a white pill button on the right.
- **Mini stepper:** circular check marks for completed steps and a numbered tinted circle for the current one.
- **Caption row:** three icon-plus-label statements centred under the hero showcase.
- **Honest labels:** "Design preview · Fictional records" style notes where content is sample data.

---

## 6. Motion specification

Implement motion imperatively and consistently. These numbers are the "feel".

**Easing**
- `outExpo = cubic-bezier(.16,1,.3,1)` for text and big reveals
- `outQuart = cubic-bezier(.25,1,.5,1)` for word fades
- `inOutCubic = cubic-bezier(.65,0,.35,1)` for loaders and panel exits

**Spring presets** (stiffness `tension`, damping `friction`, one fixed 1/60 step)
- UI cards, rows, stats: `200 / 26`
- Badges and icons with a little overshoot: `220–240 / 20–22`
- Heavy imagery (coach card): `170 / 26`
- Modal and menu panels: `220–260 / 26–30`

**Text reveals**
- Headline words and stacked lines: each is wrapped in an `overflow:hidden` mask, the inner span goes `translateY(115%)` to `0` with opacity 0 to 1, duration 800–1100ms, stagger 90–140ms.
- Body copy: split into words, each fades up 18px, 700ms, stagger 28ms, delayed 250ms.
- Re-run the ghost heading reveal whenever its slide changes.

**Scroll**
- Smooth scrolling with Lenis (`smoothWheel: true`). Anchor links use `lenis.scrollTo`. Lock and unlock with a depth counter so nested overlays do not unlock early.
- Parallax uses a registry plus one `requestAnimationFrame` loop. Progress = `(viewportHeight − rect.top) / (rect.height + viewportHeight)`, clamped to 0–1. Hero image moves 0 to 12% on Y. Ghost words move on X by the amounts in `data-parallax="from,to"`.
- `IntersectionObserver` with threshold about 0.15–0.2 triggers reveals once. Stagger repeated items (rows 90ms, stats 110ms, cards 120ms).

**Hover and press**
- Pill buttons: background and colour 200ms, arrow icon shifts 5px right.
- Circular arrow buttons: icon scales 1.15, border darkens.
- Rows: arrow slides 8px and goes from 55% to 100% opacity.
- Close icons rotate 90° on hover.
- All hover transforms are disabled on touch (`html.is-mobile`, or `hover: hover` checks).

**Reduced motion**
- Honour `prefers-reduced-motion` everywhere: springs jump to their end value, reveal durations drop to 1ms, parallax is skipped, autoplay is off, loader shortens to 200ms.

---

## 7. Accessibility and quality bar

- Semantic landmarks (`header`, `nav`, `main`, `section`, `footer`), one `h1`, ordered headings, real `button` and `a` elements.
- Visible `:focus-visible` ring (2px brand-light, 2px offset). Never remove outlines.
- Modals and menus: `aria-hidden` toggled, focus moved into the dialog on open, Escape closes, scroll locked.
- A polite `aria-live="polite"` status region announces state changes (form sent, theme changed, item approved).
- Carousel dots are real buttons with labels (“Go to slide 2”) and `aria-current`.
- Colour contrast of at least 4.5:1 for body text. White text on photos always sits on the gradient overlay.
- Images have meaningful `alt` text, hero uses `loading="eager"` and `fetchpriority="high"`, everything else `loading="lazy"` with width and height or aspect ratio set to avoid layout shift.
- Animate only `transform` and `opacity`. Use `will-change` only on the reveal primitives.
- Self-host images and fonts you intend to ship. Do not hotlink third-party asset URLs in production.

---

## 8. Code architecture

- **Stack:** React 18 + Vite + Tailwind CSS 3. Keep the animation engine in `src/lib/animations.js`, called once from an effect in `App.jsx` after mount, with a guard against StrictMode double invocation and a cleanup function.
- **Tailwind usage:** tokens as CSS variables, mapped in `tailwind.config.js` (`colors`, `borderRadius`, `fontFamily`). Component classes in `@layer components` using `@apply` plus arbitrary values (`text-[12.5vw]`, `tracking-[0.22em]`, `leading-[0.85]`). Use plain CSS only where Tailwind has no utility (blur values, timing functions, adaptive root font size).
- **One component per section.** Repeated blocks come from small data arrays (`programs`, `stats`, `testimonials`), not copy-pasted markup. Keep all copy in `src/data/content.js` so I can edit text without touching JSX.
- **Reveal primitives:** `.clip-line`, `.clip-word`, `.fade-word` set the hidden start state in CSS. JS plays them in.
- **State-driven screens (for app-style projects):** a single `state` object plus a `route` per screen, with the same render function used for every theme. Add a validation script that clicks through every route, checks nothing renders blank or `undefined`, and confirms the theme switch persists across navigation (as in `validate-preview.cjs`).

---

## 9. Anti-"AI template" checklist

Reject the output and redo it if any of these are true:

- Purple or blue-to-pink gradients, glow blobs, glassmorphism on everything.
- Centred hero with two buttons and a row of three identical icon cards.
- Every section is the same card grid.
- Bold 700 headlines in Inter with no scale contrast.
- Emoji used as icons, or stock phrases such as "Elevate your…", "Unlock the power of…", "Seamless", "Cutting-edge".
- Uniform 16px radius and the same shadow on every element.
- Animations that all use the same fade-up at the same speed.
- Invented metrics, logos or testimonials.

Do instead: one accent colour, varied section rhythm (hero, ghost heading, rows, overlap, stats, quotes), mixed shapes (pill, circle, large rounded card), and different motion for different jobs (mask reveals for text, springs for UI, parallax for imagery).

---

## 10. Deliverables and verification

1. A complete Vite + React + Tailwind project that installs with `npm install` and runs with `npm run dev`.
2. `src/data/content.js` holding all copy, with every placeholder marked `[REPLACE: ...]`.
3. A README listing: how to run, how to change tokens (colours, radii, fonts), where each motion value lives, and the list of placeholders.
4. Before handing over, run a production build, check the compiled CSS contains the tokens and arbitrary values you used, syntax-check every JS/JSX file, and, if there are multiple screens, run the click-through validation script.
5. End with a short summary of what was built and what still needs my real content.

---

## My project brief (fill this in)

- **Project / brand name:** [ ]
- **What it is and who it is for:** [ ]
- **Pages or sections needed:** [ ]
- **Real content, copy and assets I'm providing:** [ ]
- **Accent colour (or "choose one for me"):** [ ]
- **Light, dark or both:** [ ]
- **Must-have interactions:** [ ]