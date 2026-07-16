---
name: Tailwind v4 grid-cols inline workaround
description: In this project (Tailwind v4 via @tailwindcss/vite), grid-cols-N utility classes do not apply reliably at runtime. Use inline styles instead.
---

## Rule
Do NOT use `className="grid grid-cols-2 ..."` for poster/card grids in this project. The CSS for `grid-cols-N` classes is not reliably generated in the Vite HMR bundle under Tailwind v4.

## Fix
Use fully inline style on the grid container:
```jsx
<div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: '12px' }}>
```

`auto-fill` + `minmax(130px, 1fr)` auto-sizes columns without breakpoints:
- 390px mobile → ~2–3 columns
- 640px tablet → ~4 columns
- 1280px desktop → ~7 columns

**Why:** Confirmed by adding debug markers and `width: 150px` inline style tests. The `grid-cols-2` Tailwind class was silently absent from the generated CSS bundle, leaving the grid as block layout (1 column). Explicit inline `gridTemplateColumns` always works.

**How to apply:** Any new poster/card grid on movies.tsx, series.tsx, home.tsx or similar pages should use inline styles for the grid container, not Tailwind `grid-cols-*` classes.
