---
name: genesis-design-system
description: Choose and apply the design system the frontend of a genesis project follows, from the Genesis catalog of style references (genesis_listDesignSystems, genesis_applyDesignSystem), and hand it to the frontend work. Use it before any frontend or UI work in a genesis project, when design/DESIGN_SYSTEM.md is missing at the frontend step, and when the user asks for a look, a theme, a style or a design system. Do not use it to design the backend (the mind-set openappl-blueprint-* skills) or to compile (genesis-compiler-api).
---

# The design system of the frontend

One design system keeps every screen of the frontend in one visual language, whichever agent or
subagent writes it. Genesis serves a catalog of style references (tokens, components, imagery
rules, do's and don'ts, a prompt guide for agents). The project follows exactly one, in
`design/DESIGN_SYSTEM.md`.

For: choosing and applying it before the first frontend work, or when the user asks for another
look. Not for: the backend design (mind-set), compiling (genesis-compiler-api). A project that has
`design/DESIGN_SYSTEM.md` keeps it unless the user asks.

## Documents

- Read `{{MIND_SET}}/guides/core-rules.md` once; the rules below are cited by id.
- `design/frontend-spec.md` (users, platform, tone, density, light or dark).
- The two tools and their REST routes: the card `{{CORPUS}}/genesis/compiler-api.md` (its tool
  table; pages 04a and 09 on demand).

## Steps

1. **Read what the frontend is for** in `design/frontend-spec.md`. Without it, ask at most three
   short questions: who uses it, what mood (calm, playful, premium, technical), light or dark.
2. **List the catalog:** `genesis_listDesignSystems` (optionally one `theme`); shortlist from the
   compact rows, then call it again with `slugs` for their summaries and colors.
3. **Propose five** of different character: name, theme, tagline, one reason tied to the spec.
   Any other system of the catalog can be named too.
4. **The user picks** (CR18). Never pick silently; if the user declines all, say once that the
   screens will be less consistent, and go on without one.
5. **Apply:** `genesis_applyDesignSystem` with the slug writes `design/DESIGN_SYSTEM.md`
   (replacing a previous one); the board shows it under Overview, Design system.

## Using it in the frontend work

- Every frontend brief carries `design/DESIGN_SYSTEM.md` next to `design/frontend-spec.md` and
  the API contract (openappl-blueprint-contract); its Agent Prompt Guide and Quick Start first.
- The tokens live in one place (CSS variables or the UI library's theme); no ad-hoc colors.
- **A style reference, not a brand:** take the look, never the brand (no name, logo, mascot,
  product photography, copy or proprietary font); use the fallback fonts the file names.
- The user may edit `design/DESIGN_SYSTEM.md`; edits stay until another system is applied.

## Done when

`design/DESIGN_SYSTEM.md` holds the system the user picked, or the user declined and was told.
