---
name: documenta
description: "Generar docs/swf-estado.md con avance de la épica, issues sueltos y próximo paso, sin commitear el informe. Trigger: documentá el estado, qué falta, informe del proyecto, SWF:Documenta."
license: MIT
metadata:
  author: swf
  version: "1.0"
---

# Documenta — project status report

Generate a **local** Markdown snapshot for the user: what is done, in progress, and pending. GitHub
remains the source of truth; this file is for reading and sharing offline.

Does not replace `${SWF_ROOT}/skills/analiza/SKILL.md` (adoption + inventory) nor
`${SWF_ROOT}/skills/incorpora/SKILL.md` (onboarding + guided validation + full SDD pack). Use
Documenta when an epic already lives on GitHub and you need hecho / en curso / pendiente.

## 0. Context

Run the context script (`${SWF_ROOT}/scripts/contexto.sh`) as in the orchestrator Step 0.

- If `github` is `sin conectar` or `gh` is unavailable: one line → `SWF:Preparar`.
- If `repo_github` is missing, stop and say the project has no GitHub remote to query.

Do not write application code. Do not commit.

## 1. Resolve the epic

- If the command arguments give `#N`, use issue `N` as the epic when it has label `epica` or the user
  clearly pointed at the epic issue.
- Otherwise: `gh issue list --label epica --state open --limit 5 --json number,title`.
  - Zero: write a short report without epic sections; still list loose open issues (step 4).
  - More than one: ask the user which epic (at `dev`); at `aprendiz`, pick the lowest number and say
    so in **Notas**.
- Load the epic: `gh issue view <epic> --json number,title,body,state`.

Parse the epic body:

- Sections **Pasos** / milestones (`### M1 · …`, etc.).
- Task lines `- [ ] #N` and `- [x] #N` (collect all issue numbers cited).
- Optional: **Qué**, **Para quién**, **Escala**, **Alcance**, **Listo cuando**.

## 2. Issue details (epic steps)

For each issue number from the epic checklist (and the epic itself only for metadata, not as a
step):

```bash
gh issue view <N> --json number,title,state,labels,milestone,closedAt
```

For each **open** issue, look for an open PR on a branch that matches the SWF pattern:

```bash
gh pr list --search "head:feat/<N>-" --state open --json number,title,url
gh pr list --search "head:fix/<N>-" --state open --json number,title,url
```

If the context script reports `pr_de_la_rama` and the current branch is `feat/<N>-…` or
`fix/<N>-…`, mention that issue as **en curso**.

**Cross-check:** if the epic checkbox says `[x]` but `state` is `OPEN`, or `[ ]` with `CLOSED`, add a
line under **Notas** naming the mismatch.

## 3. Milestones

```bash
gh api repos/<owner>/<repo>/milestones --jq '.[] | {title,state,open_issues,closed_issues}'
```

Use `repo_github` from context as `owner/repo`.

## 4. Loose open issues (outside the epic)

```bash
gh issue list --state open --limit 100 --json number,title,labels
```

Exclude:

- The epic issue number.
- Every issue number collected from the epic **Pasos** list.

What remains goes under **Fuera de la épica (abiertos)** (include `cambio-chico` and other labels).

## 5. Write `docs/swf-estado.md`

Path: repository root `docs/swf-estado.md` (create `docs/` if needed).

**Language:** Spanish for all headings and prose (user-facing). No secrets, no `.env` contents.

**Frontmatter (YAML):**

```yaml
---
generatedAt: <ISO-8601 with offset, from actual clock when you write>
epic: <number or null>
repo: <owner/name from context>
---
```

**Body template:**

```markdown
# Estado del proyecto

**Generado:** <DD/MM/YYYY HH:MM, same instant as generatedAt, say which timezone you used>

## Épica
…

## Hecho
…

## En curso
…

## Pendiente
…

## Fuera de la épica (abiertos)
…

## Próximo paso sugerido
One line: next open issue in the earliest open milestone (same idea as orchestrator Resume).

## Notas
- Checkbox vs GitHub state mismatches, if any.
- "Este archivo es local; no se commitea. Fuente de verdad: issues en GitHub."
```

Group **Hecho** / **Pendiente** by milestone titles from the epic when possible; use GitHub
`state`, not checkboxes alone, to classify done vs pending.

## 6. Keep it out of git

1. If `.gitignore` exists and does not already ignore the file, **append** one line:
   `docs/swf-estado.md` (no duplicates; skip if a matching line exists).
2. Overwrite `docs/swf-estado.md` with the new content.
3. **Never** `git add` or `git commit` the report.
4. Run `git check-ignore -q docs/swf-estado.md` when git is available. Tell the user whether the file
   is ignored.
5. If `.gitignore` was changed, say they may commit **only** that ignore line later if they want the
   rule shared with the team; do not commit it yourself unless the user explicitly asks in a separate
   build step.

## 7. Close in chat

Two or three short lines in Spanish:

- Path to the file.
- Ignored or not.
- Optional: one sentence summary (epic title + next issue #).

Do not paste the full report in chat.