# Branch Protection Configuration

This document describes the recommended protection rules for the `main` branch and explains why each one matters. They should be in place before outside contributors join.

The repository owner sets them on GitHub in **Settings → Branches → Branch protection rules**. That page shows which rules are switched on now; this document does not track it.

> **Reference:** [About protected branches — GitHub Docs](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches)

---

## Recommended Rules

### 1. Require a Pull Request Before Merging

All commits must be made to a non-protected branch and submitted via a pull request before they can be merged into `main`.

**Why this matters:**
- Prevents direct pushes to `main`, which could introduce untested or unreviewed code into the production branch.
- Forces every change — no matter how small — to go through the standard PR workflow, creating a clear audit trail of what changed and why.
- Aligns with the feature-branching strategy described in [docs/git-workflow.md](git-workflow.md).

---

### 2. Require an Approval

Pull requests from contributors need **one approving review** from the maintainer before they can be merged.

**Why this matters:**
- A second person checks the code for bugs, security problems and unclear parts.
- The maintainer knows about every change that reaches `main`.

GitHub does not let people approve their own pull requests, so a single maintainer needs permission to bypass this rule for their own work. Raise the number of approvals if more maintainers join.

---

### 3. Dismiss Stale Pull Request Approvals When New Commits Are Pushed

If new commits are pushed to a branch after it has been approved, any existing approvals are automatically dismissed and fresh reviews must be submitted.

**Why this matters:**
- Prevents a scenario where a PR is approved based on an earlier version of the code, then additional (potentially problematic) commits are sneaked in before merging.
- Guarantees that every approval reflects the **actual final state** of the code being merged.
- This is a critical safeguard — without it, the approval rule can be undermined by post-approval changes.

---

### 4. Require Status Checks to Pass Before Merging

Commits must first be pushed to a non-protected branch and pass all configured status checks (CI jobs) before the PR can be merged.

**Why this matters:**
- Ensures automated quality gates — linting, type-checking, formatting, and tests — all pass before code reaches `main`.
- Catches regressions and errors that human reviewers might miss.
- The check to require is **Lint, Type Check, Build & Test**, the single job in `.github/workflows/ci.yml`. See [docs/ci-cd-requirements.md](ci-cd-requirements.md) for what it runs.

> **Reference:** [GitHub REST API — Required Status Checks](https://docs.github.com/en/rest/branches/branch-protection#update-status-check-protection)

---

### 5. Require Branches to Be Up to Date Before Merging

Pull requests targeting `main` must be tested with the **latest code from `main`** before they can be merged. This setting works in conjunction with the required status checks above.

**Why this matters:**
- Prevents a class of bugs caused by **merge skew** — where two PRs each pass CI independently, but their combined changes conflict or break when merged together.
- Example: PR A renames a function, PR B calls the old name. Both pass CI on their own, but merging both into `main` would produce a runtime error. This rule forces PR B to rebase/merge `main` and re-run CI before merging.
- While this can mean more frequent rebases, the tradeoff is a `main` branch that is always in a known-good state.

**How to bring your branch up to date:**

If GitHub shows "This branch is out-of-date with the base branch", do the following:

```bash
# Make sure main is current
git checkout main
git pull origin main

# Switch back to your feature branch and merge main into it
git checkout feature/your-branch-name
git merge main

# Resolve any merge conflicts if they arise, then push
git push origin feature/your-branch-name
```

Afterwards, the status checks will run again against your branch with the latest `main` code included. The PR can only be merged once those checks pass.

---

### 6. Require Conversation Resolution Before Merging

All review conversations (comments and threads) on a pull request must be marked as resolved before the PR can be merged.

**Why this matters:**
- Ensures that reviewer feedback is explicitly addressed rather than ignored or forgotten.
- Every comment thread represents a question, concern, or suggestion that deserves a response — either a code change or an explanation of why no change is needed.
- Creates accountability: the PR author must resolve each thread, and reviewers can verify their feedback was handled before the merge.

---

## Rules Not Needed for Now

The following branch protection settings are available on GitHub but are not recommended for this repository at the moment:

| Setting | Description | Why Not |
|---|---|---|
| **Require signed commits** | All commits must have a verified GPG/SSH signature. | Adds setup complexity; not needed at this size. |
| **Require linear history** | Prevents merge commits; forces rebase or squash merges only. | Not needed for a small project. |
| **Require merge queue** | PRs enter a queue and are tested in sequence before merging. | More relevant for high-traffic repositories with many concurrent PRs. |
| **Require deployments to succeed** | A deployment environment must report success before merging. | No deployment environment is configured as a required check currently. |
| **Lock branch** | Makes the branch read-only (no new pushes or merges at all). | `main` needs to accept merges from approved PRs. |
| **Allow force pushes** | Allows force-pushing to the protected branch. | Disabled (default) — force pushes to `main` would rewrite history and are dangerous. |
| **Allow deletions** | Allows the protected branch to be deleted. | Disabled (default) — `main` should never be deleted. |

---

## How to Modify These Rules

Only the repository owner can change these settings. If you think a rule should change, open an issue to discuss it.

> Changes to branch protection rules take effect immediately and apply to all open and future pull requests targeting the protected branch.
