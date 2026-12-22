# OpenCode runtime — SWF

When you run in **OpenCode**, follow these tool rules in addition to the orchestrator skill. They
override Cursor/Codex names when both are mentioned.

## Never call these tools

Do **not** invoke tools named `search`, `Agent`, `Task`, or other Cursor/Codex harness names unless
they appear in the **current** turn's tool list. If `search` is not listed, calling it will fail
validation.

- **Codebase lookup:** use `grep` and `glob`, then `read`.
- **Web:** use `websearch` or `webfetch` only if they are in the current tool list.
- **Memory:** use `mem_search` / `mem_get_observation` only when those MCP tools exist in the
  session. Otherwise skip memory.

## Shell and scripts

- Run commands with the **`shell`** tool (not "Bash tool" or "PowerShell tool").
- On Windows, for bash scripts: `& "$env:ProgramFiles\Git\bin\bash.exe" "<script>"` inside
  `shell`, or the equivalent path on the machine.
- Run `gh … --jq '…'` from `shell`; do not use PowerShell for jq pipelines.

## Delegating SDD phases

- Launch phase work with the **`subagent`** tool, not Agent/Task.
- The main session keeps: `gh` writes, `git push`, PR create/merge, and the result gate.

## Subagent tool (required shape)

OpenCode validates tool arguments **before** execution. Empty optional fields break validation.

### Starting a new phase

Provide exactly these fields on the `subagent` tool:

| Field | Content |
|---|---|
| `agent` | Subagent file ID (e.g. `sdd-explore`, `sdd-apply`, `jd-judge-a`, `auditor`) |
| `description` | Short label, 3–5 words (shown in the UI) |
| `prompt` | Full task: issue number, absolute `.swf/trabajo/<N>/` path, default branch, `## Skills to load before work`, expected artifact (`explore.md`, etc.) |

**Do not include `sessionID`** when starting a new subagent. Do not set `sessionID` to `""`, `null`,
`"ses"`, or any placeholder — omit the key entirely. The schema rejects an empty string.

Do not set `model` unless the user explicitly asked for a particular model.

### Continuing an existing subagent

Only when sending a follow-up to a child that already ran: include `sessionID` with the **full**
value from the previous `subagent` tool result (e.g. `ses_…` as returned in metadata or the
background message). Never truncate the ID.

### Example (new explore phase)

- `agent`: `sdd-explore`
- `description`: `Explore issue #12`
- `prompt`: multi-line instructions with issue context and skill paths
- (no `sessionID` key)

## Edit vs read

- Use `edit`, `write`, or `patch` for file changes (OpenCode V2). There is no separate `write` tool
  name in all versions; use what the turn exposes for mutations.