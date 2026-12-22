# Coordinating WhiskeyTunnels work

Use one agent for independent changes. Use [GitHub Issues](https://github.com/edyrem237-commits/WhiskeyTunnels/issues) for shared tasks. Labels record ownership and state. Only a person or an active client can start work. Labels do not launch agents.

## Start a client

Use the existing checkout for Codex. On a machine with both local clients, run these commands once from a clone, skipping any worktrees already present.

```sh
gh auth status
gh issue list --limit 1
git fetch origin main
git worktree add --detach ../WhiskeyTunnels-claude origin/main
git worktree add --detach ../WhiskeyTunnels-antigravity origin/main
```

Launch `claude` inside the Claude directory. Open the Antigravity directory as its own workspace. In each client ask “Read the project rules and list ready issues without changing anything.” If workspace rules are disabled, point Antigravity at GEMINI.md explicitly. Verify GitHub access separately on each computer. Keep credentials outside the repo.

## Take a task

1. Pick an approved task from `gh issue list --label status:ready`. Use the **Agent task** form for new shared work. Check active issues for overlapping files. Have one coordinator allocate simultaneous assignments because GitHub label edits are not atomic claims.
2. With permission to update the issue, replace ready with one owner label. In this example set `n` to the issue number and choose `codex`, `claude` or `antigravity`. Confirm the sole owner before editing. Resolve any collision with the coordinator.
3. Check for local changes. In a clean worktree start a fresh branch. Run `npm ci` once per new worktree and see HANDOFF.md for test prerequisites.

```sh
n=123
agent=codex
gh issue edit "$n" --remove-label status:ready --add-label "agent:$agent"
gh issue view "$n" --json labels,title,body
git status --short
git fetch origin main
git switch --no-track -c "$agent/$n" origin/main
```

An owner with no status means active. Keep the owner while blocked or awaiting review. Add only one of `status:blocked` or `status:review`, removing it when work resumes. Return abandoned tasks to ready and remove ownership. Close completed issues through the merged PR with `Closes #123` or after verification for non-code tasks.

## Handoff

Agree on shared interfaces in the issue before splitting work. Record file ownership, inputs, outputs and one example. For sprites include coordinate units, grip pivot and draw order. Assign one integrator to shared files and HANDOFF.md. Reviewers work read-only against the exact commit.

Send a single short update when blocked, when an interface changes or at review. Aim for under 100 tokens. Link diffs, test failures and visual proof. Avoid polling, transcript copies and duplicate task logs. Post externally only with authorization.

```text
#123 | Codex | review | codex/123 @ <commit>
Changed <paths>. Verified <checks or evidence>.
Need <reviewer/action or blocker>.
```

Follow [project rules](../../HANDOFF.md#agent-rules) for testing, approvals and deployment. Keep durable decisions in the relevant HANDOFF.md section.
