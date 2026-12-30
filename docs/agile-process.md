# Planning and Tracking Work

Work is tracked in GitHub Issues and done in small, finished steps. The original team built the app in short Agile sprints; the project now has one maintainer, so the process is lighter.

## From Idea to Merge

1. **Open an issue** using a [template](../.github/ISSUE_TEMPLATE). Discuss larger ideas there before writing code.
2. **Agree on the scope.** Split anything that would take more than a day or two.
3. **Say you are working on it** in a comment, so two people do not do the same work.
4. **Open a pull request** that links the issue, such as `Closes #42`.
5. **Address the review.** The maintainer merges it once the checks pass.

If you get stuck or run out of time, say so on the issue. Someone else can pick it up.

## Project Board

If a GitHub Projects board is in use, these columns are enough:

| Column          | Meaning                       |
| --------------- | ----------------------------- |
| **Backlog**     | Not started                   |
| **In Progress** | Someone is working on it      |
| **In Review**   | A pull request is open        |
| **Done**        | Merged to `main`              |

## Writing a Good Issue

```
## User Story
As a [type of user],
I want to [do something],
so that [benefit].

## Acceptance Criteria
- [ ] [Specific behavior that can be tested]
- [ ] [What happens when something goes wrong]

## Technical Notes
- Related files: [paths]
```

## Definition of Done

- [ ] It meets the acceptance criteria
- [ ] It works on mobile and desktop, in light and dark mode
- [ ] New behavior has tests
- [ ] All CI checks pass
- [ ] Related documentation is updated
- [ ] It has been reviewed and merged to `main`
