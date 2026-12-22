---
name: analiza
description: "Analizar un proyecto existente, adopción SWF, inventario de código, borrador de épica/milestones e integración al método. Trigger: analizá el proyecto, adoptar SWF, integrar método, SWF:Analiza, /SWF-Analiza."
license: MIT
metadata:
  author: swf
  version: "1.0"
---

# Analiza — adopt a codebase into SWF

Read the repository (code and git), measure SWF adoption, list what already works, draft milestones
(lo hecho vs pendiente), suggest good practices to continue from here, and ask **how** to integrate
into the SWF strategy. **No application code changes.** **No GitHub writes.**

Does not replace:

- `${SWF_ROOT}/skills/incorpora/SKILL.md` — full onboarding + guided validation + SDD pack for an
  existing repo (architecture, stack, vision, checklist). Prefer Incorpora when the user wants to
  *bring the project under SWF* and confirm what the code alone cannot say, not only diagnose it.
- `${SWF_ROOT}/skills/auditar/SKILL.md` — deep technical debt audit.
- `${SWF_ROOT}/skills/documenta/SKILL.md` — status when an epic already lives on GitHub.

Load for judgment (do not paste them to the user):

- `${SWF_ROOT}/skills/dev-context/SKILL.md`
- `${SWF_ROOT}/skills/epica-issues/SKILL.md` (draft shape only)
- `${SWF_ROOT}/skills/descubrir/SKILL.md` (fill objective/scale in the draft; mark assumptions)

## 0. Context

Run `${SWF_ROOT}/scripts/contexto.sh` as orchestrator Step 0.

Ensure `.swf/.gitignore` exists and contains `*`. Create `.swf/analiza/` if needed.

Arguments: optional scope from the command (`$ARGUMENTS`). When set, limit inventory to that path
but still run adoption checks from the repo root.

Do not run `install.ps1`, `update.ps1`, or `git commit`.

## 1. SWF adoption level (0–4)

Probe the project root (same kit markers as INSTALL step 1):

- `.swf/kit.json`, `.swf/root`
- Agent kit files (e.g. `.cursor/rules/swf-asistente.mdc`, `.opencode/skills/orchestrator/`, …)

From context script: `github`, `nivel`, `repo`, `repo_github`, `epica_abierta`, kit via
`.swf/kit.json` if present.

| Level | Meaning | Label |
|---|---|---|
| 0 | No kit | `swf_kit: ausente` |
| 1 | Kit; machine incomplete (`github`, firma, or nivel) | `swf_maquina: incompleto` |
| 2 | Kit + machine OK; no git repo or no GitHub remote | `swf_repo: sin_github` |
| 3 | GitHub OK; `epica_abierta: ninguna` | `swf_metodo: sin_epica` |
| 4 | Open epic on GitHub | `swf_metodo: activo` |

If Chequeo/update would show an outdated kit, note `SWF:Actualizar` in the report; do not run it
unless the user asks.

**Level 0:** still write a minimal `resumen.md` and skip a detailed `epica-borrador.md` unless
there is meaningful source code; include the INSTALL one-liner prompt from README (do not run
install yourself).

## 2. Code inventory (read-only)

At repo root (scoped by arguments when given):

| Source | Extract |
|---|---|
| Context output | `stack`, `comando_test`, `comando_dev`, `comando_lint`, `deploy`, `escala`, `swf.json` |
| README / docs | purpose, how to run |
| Tree | main folders (`src/`, `app/`, `api/`, `core/`, …) |
| Entry | `package.json` or equivalent scripts |
| Tests | runner present? key test dirs? |
| CI | `.github/workflows/*` if any |
| Git | `git log -20 --oneline`, default branch, open branches (no write) |
| GitHub | if `gh` works: open issues/PRs — do not assume they are the SWF epic |

Build a list of **capabilities already delivered** in user language (*"el usuario puede …"*) with
**evidence** (file or route path). No diffs in chat.

If the repo is large, prioritize README, entrypoints, tests, recent commits; say in **Notas** what
was not reviewed.

Apply `dev-context` as **gaps** (max 8 actionable lines): tests for business rules, README/runbook,
deploy line, secrets not in git, etc.

## 3. Epic draft (local)

For levels **2–3** with real code, or **4** (reconcile), write
`.swf/analiza/epica-borrador.md` in **Spanish**, following `epica-issues` rules (observable criteria,
milestones that end in something usable).

For existing codebases use:

### M0 · Lo que el proyecto ya hace hoy

Baseline: capabilities mapped from code. Draft issues with `[x]` and *listo cuando* already met;
cite evidence per line. Use placeholder numbers like `#B1` (borrador), not real GitHub numbers.

### M1, M2, …

Forward work only (3–8 issues per milestone). First open issue after M0 is the suggested
`SWF:Construir` target.

Orchestrator case **D** (legacy repo): do not force new-app issue #1 *"Base del proyecto"* when the
app already runs; M1 may include *"Formalizar base SWF"* (hooks, `swf.json`, runbook) when missing.

Mark **Supuesto** on objective, scale, or scope inferred without user input.

## 4. Level 4 — reconcile with GitHub epic

When `epica_abierta` is set:

- `gh issue view <epic> --json number,title,body,state`
- Compare checklist/milestones to the inventory and draft.
- Add section **Desvíos** in `resumen.md`: code without an issue, issues without code, checkbox
  mismatches.

Still write `epica-borrador.md` only when it helps (gaps vs epic); otherwise say draft skipped and
point to `SWF:Documenta` / `SWF:Seguir`.

## 5. Write `.swf/analiza/resumen.md`

Overwrite each run. Frontmatter:

```yaml
---
generatedAt: <ISO-8601>
adopcion_nivel: <0-4>
adopcion_etiqueta: <label>
repo: <owner/name or null>
kit_version: <from .swf/kit.json or "—">
---
```

Body sections (Spanish):

1. **Qué es este proyecto** — short prose + stack.
2. **Estado SWF** — table: kit | máquina | repo GitHub | épica.
3. **Capacidades ya implementadas** — table: capacidad | evidencia | notas.
4. **Brechas de buenas prácticas** — bullet list (from dev-context).
5. **Resumen del borrador** — milestone titles + issue counts; or "no aplica".
6. **Cómo aplicar el concepto SWF** — numbered steps (install → Preparar → Chequeo → Nuevo … as
   needed for this level).
7. **Comandos siguientes** — one line per recommended `SWF:*`.
8. **Opcional** — `SWF:Auditar` for debt before planning.
9. **Notas** — assumptions, scope limits, kit version.

Never `git add` / `git commit` these files.

## 6. Integration question (required at level 3)

When `swf_metodo: sin_epica` and there is a meaningful `epica-borrador.md`, ask exactly once in chat:

> Armé el borrador en `.swf/analiza/epica-borrador.md`. **¿Cómo lo integramos a la estrategia SWF?**
>
> - **a)** `SWF:Nuevo`: revisamos el borrador, ajustamos y **aprobás** la épica para subirla a GitHub.
> - **b)** Épica solo con trabajo **pendiente**; lo ya hecho queda como checklist `[x]` en la épica.
> - **c)** Issues **retroactivos** en GitHub por lo ya hecho y cerrarlos al crear (más trabajo en `gh`).
> - **d)** Solo el informe por ahora.

For **a/b/c**, say the next step is `SWF:Nuevo` and the user may add: *"continuá desde
`.swf/analiza/epica-borrador.md`"*.

At level **0–2**, route with steps only (no a/b/c/d unless the user already wants an epic draft).

At level **4**, prefer `SWF:Documenta`, `SWF:Seguir`, or `SWF:Construir` instead of a/b/c/d.

## 7. Close in chat

3–6 short lines in Spanish:

- Adoption level and label.
- Paths to `resumen.md` and `epica-borrador.md` (if written).
- One recommended next command.
- Integration question when required.

Do not paste full reports. Do not create GitHub issues or epics from this command.