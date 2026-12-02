# diagnostico-pasos

Rebuild `/diagnostico` as one question per screen, buttons and ranges only, no typing. Branch `feat/diagnostico-pasos` from `main` (1f5885e). PR against `main`; no merge, no production deploy (Nahuel approves).
Spec sources (read both in full): `~/OpenBot/Shared/Transfers/nocturna-landing/diagnostico-pasos/DISENO-PASOS.md` (screens, sizes, states, transitions; its texts are examples) and `TEXTOS-PASOS.md` (final texts, ranges, calculation value per range). Conflict rule: texts and ranges → TEXTOS-PASOS.md; interaction → DISENO-PASOS.md; gaps → ask, never invent.

## Specs

- S1 "rehacer /diagnostico de nocturna por pasos: una pregunta por pantalla, con botones y rangos, sin tipear." Screens, states and transitions as DISENO-PASOS.md; texts and ranges as TEXTOS-PASOS.md.
- S2 "Los rangos y sus valores van en un solo archivo de datos, fácil de editar: Nahuel todavía tiene que confirmar los de pesos."
- S3 "El botón \"prefiero no decirlo\" de la pregunta 5 va detrás de una constante, encendido en la versión de prueba, para poder sacarlo con un cambio de una línea."
- S4 "Medición igual que hoy, con los mismos nombres: funnel_visit al cargar, diagnostic_start en el primer toque (una vez por sesión), diagnostic_complete al mostrar el resultado, y el evento de la lista de espera sin cambios, en el conteo propio y en el píxel. No agregues eventos por paso: lo decide Growth después."
- S5 "Cálculo: las dos notas de Contenido (corregir la incoherencia de visitas sin mostrar error; aceptar 1,5 operaciones) y montos redondeados a dos cifras. Tests del cálculo con los 3 ejemplos de control de TEXTOS-PASOS.md y de la medición (diagnostic_start una sola vez)."
- S6 "Sin dependencias nuevas (GSAP ya está). Respetar \"reducir movimiento\" y que avance si GSAP no cargó. Probar en 360, 390 y 430 px que la pregunta 1 entre sin scroll."
- S7 "Abrí un PR contra main y pasame la URL de la versión de prueba de Vercel de esa rama. Sin merge a main y sin publicar en producción [...] En la versión de prueba el conteo propio y el píxel no tienen que ensuciar los datos de producción: verificalo y decime cómo queda. No toques la campaña de Meta."

## Tasks

- T0 S7: preview deployments never write to Supabase (own count and waitlist stay clean) — route: inline — commit: see Log L4
- T1 S1-S6: data file, calculation, step flow, measurement, tests, lint, screenshots at 360/390/430 — route: inline (worker delegation unavailable: cross-repo session) — commit: see Log L4
- T2 S7: push branch, PR, preview URL, preview isolation check — route: parent — commit: n/a

## Log

- L1 (Zoro, relaying Nahuel's "Arranca", 2026-12-01): Nahuel aprobó ("Arranca") rehacer /diagnostico de nocturna por pasos: una pregunta por pantalla, con botones y rangos, sin tipear. Repo ~/Projects/nocturna. Especificación, leé las dos completas antes de escribir: DISENO-PASOS.md (pantallas, medidas, estados, transiciones; sus textos son de ejemplo) y TEXTOS-PASOS.md (textos finales, rangos y el valor de cálculo de cada rango). Si se contradicen, en textos y rangos manda TEXTOS-PASOS.md y en interacción manda DISENO-PASOS.md; si queda un hueco, preguntame, no inventes. Rules 1-7 as quoted in S1-S7; worktree/branch new from main, do not touch the main checkout (feat/voz-agente-ccp) nor odd/tasks/teaser-pauta.md. Model: Opus 5.5, effort high. Dev 2 reviews afterwards.
- L2 Known fact (Dev, 01/12): preview deployments do not load the pixel (`track.ts`: pixel only when `NEXT_PUBLIC_VERCEL_ENV === "production"`); own count in preview depends on whether preview env has SUPABASE_* vars (`servidor.ts` `elegirBackend`).
- L3 (Zoro, 01/12): "Coincido con la A, pero la migración no se corre sin el OK de Nahuel [...] Armá el código para que funcione con la A (guarda 1,5 y montos vacíos). En la versión de prueba, verificá que una inscripción con \"prefiero no decirlo\" no muestre error y decime contra qué base lo probaste." Dev keeps the SQL in the PR description, not as a file: Dev's standing rule is to show a migration and wait for Nahuel's OK before writing it. `escala` stays nullable in the proposal because escala = expuestas × valor de una consulta / 10, and without the amount there is no valor.
- L4 Evidence (Dev, 01/12): `node --test src/lib/ccp/` 75/75 pass; `pnpm exec tsc --noEmit` clean; `pnpm lint` 1 error, pre-existing on main (`src/components/Magnetic.tsx:30`, untouched); `pnpm build` ok. Local production build + headless Chromium (/tmp/medicion-pw/pasos.js): question 1 fits without scroll at 360x600, 360x640, 390x844, 430x932 (scale bottom 481-485 px, ends 510-514 px); double tap does not skip; back keeps answer; same option advances; currency change does not advance; reduced motion and GSAP blocked both reach the result; events exactly funnel_visit, diagnostic_start, diagnostic_complete (+ waitlist_signup on signup), each once. Preview env has SUPABASE_URL/KEY for Preview (vercel env ls): fixed by T0. Deviations recorded in the PR body.
