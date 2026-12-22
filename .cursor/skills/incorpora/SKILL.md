---
name: incorpora
description: "Incorporar un repo existente al método SWF: análisis de arquitectura/stack/estado, validación guiada con el usuario, documentación SDD completa y onboarding (kit, Preparar, épica). Trigger: incorporá el repo, onboard del proyecto, documentación SDD, SWF:Incorpora, /SWF-Incorpora."
license: MIT
metadata:
  author: swf
  version: "1.1"
---

# Incorpora — onboard a repository into SWF with full SDD docs

Take an **existing** codebase (this workspace, a local path, or a git URL), analyse its structure,
architecture, stack and current state, run a **guided interactive validation** so the person can
confirm what the code alone cannot say, produce a **full SDD documentation pack**, and leave a
clear onboarding path so they can continue with épica → issues → ramas → PRs.

Especially valuable at **level 0** (repo that never used the assistant): reconstruct and document
everything already programmed before inventing a forward plan.

**No application code changes** unless the user later approves publishing durable docs via a
branch/PR. **No GitHub writes** for issues/épicas. **Never write on the default branch.**

Does not replace:

- `${SWF_ROOT}/skills/analiza/SKILL.md` — lighter adoption check + inventory + epic draft only.
- `${SWF_ROOT}/skills/documenta/SKILL.md` — status snapshot when an epic already lives on GitHub.
- `${SWF_ROOT}/skills/preparar/SKILL.md` — machine/level/GitHub setup.
- `${SWF_ROOT}/skills/auditar/SKILL.md` — deep technical-debt audit → issues.
- `${SWF_ROOT}/skills/orchestrator/SKILL.md` **New work** — create/approve the epic on GitHub
  (`SWF:Nuevo`).

Use **Incorpora** when the goal is to *bring a repo under SWF* with durable analysis and an
onboarding checklist. Use **Analiza** for a quick diagnosis. Use **Documenta** once the epic is
already on GitHub.

Load for judgment (do not paste them to the user):

- `${SWF_ROOT}/skills/dev-context/SKILL.md`
- `${SWF_ROOT}/skills/epica-issues/SKILL.md` (draft shape only)
- `${SWF_ROOT}/skills/descubrir/SKILL.md` (fill objective/scale; mark assumptions; question style)
- `${SWF_ROOT}/skills/adr/SKILL.md` (shape of decisions worth recording)
- `${SWF_ROOT}/methodology.md`

At `aprendiz`, name the stage (**incorporar**) when you begin and explain a concept the first
time it appears. At `dev`, go straight to findings and trade-offs.

## 0. Context and target

Run `${SWF_ROOT}/scripts/contexto.sh` as orchestrator Step 0 **in the project you will analyse**
(after resolving the target below).

Ensure `.swf/.gitignore` exists and contains `*`. Create `.swf/incorpora/` if needed.

Arguments (`$ARGUMENTS`):

| Argument | Action |
|---|---|
| Empty | Analyse the current working tree (this project). |
| Local path | Resolve it; analyse that directory. If it is outside the session cwd and the agent cannot work there, say so in one line and ask to open that folder (or pass a URL to clone). |
| Git URL (`https://…`, `git@…`) | Ask once where to clone (default at `aprendiz`: `$HOME/apps/<slug>` from the repo name; at `dev`: propose the same and accept another path). Clone with `git clone` (no force, no rewrite of history). Then analyse the clone. |
| `rapido` / `--rapido` / `rápido` (alone or with path/URL) | **Fast path:** skip the guided interview (step 3). After analysis, write the pack marking every inference as **Supuesto**. Also trigger if the user later says *"avanzá con los supuestos"*, *"seguí con supuestos"*, or equivalent. |

Never clone over a non-empty directory. Never push. Never `git commit` during this command unless
the user later chooses the durable-docs PR path (step 7).

Do not run `install.ps1`, `update.ps1`, or `install.sh` unless the user explicitly answers **yes**
to installing the kit in step 6.

## 1. SWF adoption level (0–4)

Same scale as Analiza (probe kit markers from the project root):

| Level | Meaning | Label |
|---|---|---|
| 0 | No kit | `swf_kit: ausente` |
| 1 | Kit; machine incomplete (`github`, firma, or nivel) | `swf_maquina: incompleto` |
| 2 | Kit + machine OK; no git repo or no GitHub remote | `swf_repo: sin_github` |
| 3 | GitHub OK; `epica_abierta: ninguna` | `swf_metodo: sin_epica` |
| 4 | Open epic on GitHub | `swf_metodo: activo` |

If the kit looks outdated vs Chequeo/update signals, note `SWF:Actualizar` in the pack; do not run
it unless the user asks.

**Level 0:** still produce the full analysis pack from the code. Include the INSTALL one-liner from
README. Do not invent kit files. Prefer the guided interview (step 3) unless the fast path is on —
the person is reconstructing what already exists.

## 2. Deep analysis (read-only)

Open real files. Never infer stack or architecture from names alone.

At repo root (and scoped paths when the user named a focus inside the target):

| Source | Extract |
|---|---|
| Context output | `stack`, `comando_test`, `comando_dev`, `comando_lint`, `deploy`, `escala`, `swf.json` |
| README / docs | purpose, how to run, published URL |
| Tree | main folders and what they scream (domain vs framework layout) |
| Entry | `package.json` / language manifests, scripts, lockfiles |
| Architecture | entrypoints, modules/boundaries, data access, UI vs domain vs infra |
| Tests | runner, key test dirs, what is covered vs not |
| CI | `.github/workflows/*` if any |
| Git | `git log -20 --oneline`, default branch, notable open branches (no write) |
| GitHub | if `gh` works: open issues/PRs — do not assume they are the SWF epic |

Build:

1. **Capabilities already delivered** in user language (*"el usuario puede …"*) with **evidence**
   (file or route). No diffs in chat.
2. **Architecture map** — layers/modules, main data flows, external services.
3. **Stack table** — technology | role | evidence path.
4. **Gaps** from `dev-context` (max 10 actionable lines): tests for business rules, README/runbook,
   deploy line, secrets not in git, screaming architecture issues, etc.
5. **ADR candidates** — lasting decisions visible in the code (service, data model, auth rule).
   Draft short ADR bodies only under `.swf/incorpora/adr-candidatos/` in step 4; do not write
   `docs/adr/` until the user asks in a later build step.

If the repo is large, prioritize README, entrypoints, tests, recent commits, and the main app
paths; say in **Notas** what was not reviewed.

**Do not close the SDD pack yet.** Hold findings in working memory (or a scratch note under
`.swf/incorpora/_borrador-analisis.md` if helpful; still never commit `.swf/`). Go to step 3.

## 3. Guided interactive validation (before the pack)

Goal: validate and complete what the code **cannot** say on its own — especially on level 0 —
before writing `vision.md`, `capacidades.md`, `arquitectura.md`, `estado-sdd.md`,
`epica-borrador.md` and `adr-candidatos/`.

### 3.1 Fast path (skip interview)

Skip this interview and jump to step 4 when **any** of these is true:

- Arguments include `rapido`, `--rapido`, or `rápido`.
- The user already said (this turn or right after the summary) something like *"avanzá con los
  supuestos"*, *"seguí con supuestos"*, *"sin preguntas"*, *"modo rápido"*.

On the fast path: write the full pack; label every non-evident claim as **Supuesto**; in
`resumen.md` and `estado-sdd.md` note `validacion: omitida (vía rápida)`. Offer one line that they
can re-run `SWF:Incorpora` without `rapido` to refine.

### 3.2 Brief findings summary (always, unless fast path already chosen)

In chat, **before** asking questions, show a short Spanish summary (not the full pack):

| Block | Content |
|---|---|
| **Qué hace** | 1–3 sentences from code/README |
| **Capacidades** | 4–8 bullets *"el usuario puede …"* with evidence paths |
| **Decisiones visibles** | lasting choices spotted (auth, data store, deploy target, module split) |
| **Brechas** | top gaps (máx. 5) |

At `aprendiz`: plain words; name the stage (**validar**); one sentence why you ask before writing
docs. At `dev`: tight bullets; call out trade-offs and ambiguous decisions.

End the summary with the escape hatch:

> Si preferís no entrevistar ahora, decí **"avanzá con los supuestos"** y armo el pack marcando
> cada inferencia como **Supuesto**.

### 3.3 Interview rounds

Ask only what the code and README left open. Never re-ask what the user already answered.

| Theme | What to settle |
|---|---|
| Objetivo y público | Real goal and who uses it (vs marketing copy / guessed README) |
| Reglas y arquitectura | Business rules or key architecture decisions the code implies but does not prove |
| Hecho / pendiente / fuera | What counts as **already done**, what is **pending**, what is **out of scope** |
| Contexto externo | Clients, SLAs, legal, deploy accounts, integrations not in the repo |

Rules (aligned with `descubrir`, slightly wider for existing repos):

1. **Máx. 3–5 preguntas por ronda.** Prefer concrete options when possible.
2. **Máx. 3 rondas.** Stop as soon as vision + M0/M1 boundaries are good enough.
3. **`aprendiz`:** everyday language, guided step by step; no jargon (*"¿esto lo usan solo
   ustedes o también clientes?"*, never *"¿B2B multi-tenant?"*).
4. **`dev`:** direct; focus on decisions and trade-offs; skip the obvious.
5. When the user does not know, propose the simplest reading of the code and ask to confirm.
6. If they say the fast-path phrase mid-interview, stop asking and finish with **Supuesto** on
   remaining gaps.

### 3.4 Confirmed vs Supuesto

Track two buckets while interviewing:

- **Confirmado por el usuario** — explicit answer or clear confirmation of a proposed reading.
- **Supuesto** — still inferred from code/docs without confirmation (or fast path).

When writing the pack (step 4), mark each contested field:

- Prefix or tag **Confirmado:** / **Supuesto:** on the line or bullet, **or**
- A short **"Origen"** subsection listing Confirmados vs Supuestos.

Never present a Supuesto as if the user said it.

## 4. Write the SDD pack (`.swf/incorpora/`)

Overwrite each run. All user-facing prose in **Spanish**. No secrets, no `.env` contents.

Fold step-3 answers into the files below. Prefer user wording for Confirmado fields; keep code
evidence for capabilities and architecture facts.

### Frontmatter shared by pack files that need metadata

```yaml
---
generatedAt: <ISO-8601>
adopcion_nivel: <0-4>
adopcion_etiqueta: <label>
repo: <owner/name or null>
kit_version: <from .swf/kit.json or "—">
target: <cwd|path|cloned URL>
validacion: guiada | omitida (vía rápida)
---
```

### Required files

1. **`resumen.md`** — short executive summary:
   - Qué es el proyecto + stack en una frase
   - Nivel de adopción SWF
   - Capacidades clave (bullet list)
   - Brechas top (máx. 5)
   - Si hubo entrevista: 1 línea *"validado con el usuario"* / si vía rápida: note it
   - Próximo comando recomendado

2. **`vision.md`** — discovery-shaped (from `descubrir`):
   - Objetivo, Para quién, Lo mínimo, Fuera de alcance, Escala, Dónde se publica, Restricciones
   - Mark **Confirmado** vs **Supuesto** per field
   - Optional short **Supuestos pendientes** list

3. **`arquitectura.md`** — SDD architecture view:
   - Diagrama ASCII o secciones por módulo
   - Límites (qué depende de qué)
   - Flujos principales
   - Patrones a seguir al continuar (with example paths)
   - Decisions the user confirmed (or **Supuesto** if only from code)

4. **`stack.md`** — stack + tooling:
   - Tabla tecnología | rol | evidencia
   - Cómo se corre / prueba / publica (commands found)
   - Variables esperadas **solo por nombre** (nunca valores)

5. **`capacidades.md`** — table: capacidad | evidencia | estado (`hecho` / `parcial` / `pendiente`
   / `fuera de alcance`) | origen (`código` / `Confirmado` / `Supuesto`) | notas

6. **`estado-sdd.md`** — how this repo maps to the SWF method going forward:
   - Qué ya está (código, tests, CI, kit, épica) — respect user Confirmado for "done"
   - Qué falta para operar SDD (explore → design → apply → verify por issue)
   - Riesgos al construir el próximo cambio
   - No-negociables reminder (never main, no secrets, no merge on red, evidence)
   - `validacion: guiada | omitida (vía rápida)`

7. **`epica-borrador.md`** — same rules as Analiza for levels **2–3** with real code, or **4**
   (reconcile). Spanish; observable criteria; M0 = lo que ya hace hoy with `[x]` (prefer user
   Confirmado for what counts as done); M1+ = pending / out-of-scope boundaries from the
   interview. Placeholder `#B1`… Use orchestrator legacy-repo rule: do not force *"Base del
   proyecto"* when the app already runs; prefer *"Formalizar base SWF"* when hooks/`swf.json`/
   runbook are missing. Mark **Supuesto** on objective, scale, or scope still unconfirmed.

8. **`onboarding.md`** — checklist ready / pending:
   - Kit instalado
   - Máquina (`SWF:Preparar`)
   - Remoto GitHub
   - Épica (ruta a `SWF:Nuevo` + draft)
   - Docs SDD durables (step 7)
   - Primer `SWF:Construir` sugerido (issue `#B…` or GitHub `#N`)

9. **`adr-candidatos/`** — one short draft per lasting decision (from analysis ± user
   confirmation). In each draft: status line `Origen: Confirmado | Supuesto | código`. Do not
   write `docs/adr/` until a later build step asks.

Never `git add` / `git commit` files under `.swf/`.

## 5. Level 4 — reconcile with GitHub epic

When `epica_abierta` is set:

- `gh issue view <epic> --json number,title,body,state`
- Compare checklist/milestones to the inventory
- Add **Desvíos** to `resumen.md` and `estado-sdd.md`
- Prefer pointing to `SWF:Documenta` / `SWF:Seguir` / `SWF:Construir` for day-to-day work; still
  write the SDD pack so architecture/stack docs exist locally

## 6. Onboarding actions (ask before changing the machine or installing)

After the pack is written, drive readiness **without** skipping approvals:

| If | Then |
|---|---|
| Level 0 | Show INSTALL one-liner; ask once whether to install the kit into this project now. Only if **yes**, follow INSTALL agent steps for this destination. Then re-check adoption. |
| Level 1 | Recommend `SWF:Preparar` (do not run it yourself unless the user types that command). |
| Level 2 | Say what is missing for GitHub remote / `gh`; one-line fix path. |
| Level 3 | Keep epic draft local; integration question (step 8). |
| Level 4 | Recommend `SWF:Documenta` + `SWF:Seguir` or `SWF:Construir`; pack still useful as SDD baseline. |

Never create GitHub issues or epics from this command.

## 7. Optional durable docs (`docs/sdd/`) — only with explicit yes

The pack in `.swf/incorpora/` is the working copy (gitignored). If the user wants the SDD docs
**in the repo**, ask once:

> ¿Publicamos la documentación SDD durable en `docs/sdd/` por una rama y un PR?

If **no** or no answer yet: leave files only under `.swf/incorpora/`.

If **yes**:

1. Confirm you are **not** on the default branch; create `docs/sdd-onboarding` (or
   `docs/<slug>-sdd`) from an up-to-date default branch.
2. Copy (adapted, without ephemeral frontmatter noise) into:
   - `docs/sdd/README.md` — índice del pack
   - `docs/sdd/vision.md`
   - `docs/sdd/arquitectura.md`
   - `docs/sdd/stack.md`
   - `docs/sdd/capacidades.md`
   - `docs/sdd/estado.md` (from `estado-sdd.md`)
3. Do **not** commit `epica-borrador.md`, `onboarding.md`, or `adr-candidatos/` to the repo
   (those stay under `.swf/`). ADR promotion to `docs/adr/` is a later build step.
4. Commit on that branch only (`docs(sdd): baseline del proyecto existente`), push, open a PR.
   Never merge. Never touch `main` / default directly.
5. Record the PR URL in chat and in `onboarding.md`.

## 8. Integration question (required at level 3)

When `swf_metodo: sin_epica` and there is a meaningful `epica-borrador.md`, ask exactly once:

> Armé el pack SDD en `.swf/incorpora/` (visión, arquitectura, stack, capacidades, estado y
> borrador de épica). **¿Cómo seguimos?**
>
> - **a)** `SWF:Nuevo`: revisamos el borrador, ajustamos y **aprobás** la épica para subirla a GitHub.
> - **b)** Épica solo con trabajo **pendiente**; lo ya hecho queda como checklist `[x]` en la épica.
> - **c)** Issues **retroactivos** en GitHub por lo ya hecho y cerrarlos al crear (más trabajo en `gh`).
> - **d)** Solo el pack por ahora (y, si querés, el PR de `docs/sdd/`).

For **a/b/c**, say the next step is `SWF:Nuevo` and the user may add: *"continuá desde
`.swf/incorpora/epica-borrador.md`"*.

At level **0–2**, route with checklist steps only (no a/b/c/d unless they already want an epic).

At level **4**, prefer `SWF:Documenta`, `SWF:Seguir`, or `SWF:Construir` instead of a/b/c/d; still
offer the durable `docs/sdd/` PR if missing.

## 9. Close in chat

4–8 short lines in Spanish:

- Adoption level and label.
- Whether validation was **guiada** or **vía rápida**.
- Path to `.swf/incorpora/` (name the key files).
- One recommended next `SWF:*` command.
- Integration question when required.
- PR URL if durable docs were published.

Do not paste full reports. Do not create GitHub issues or epics from this command.
