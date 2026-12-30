# AI Usage Policy

## Overview

AI coding assistants are **strongly encouraged** in this project. There is one firm rule.

---

## The Rule: No AI Commit Without Approval

> **An AI tool may create a commit only when the maintainer has approved it.**

- The maintainer can approve a specific change, or a clearly described task before the work starts.
- Approval covers only that change or task. It does not carry over to later work.
- All checks must pass before the commit is made.
- The maintainer is responsible for every commit they approve.

**Everything else in git and GitHub is done by a person:** pushing, merging, creating branches and opening pull requests.

Contributors commit their own work, or ask the maintainer before letting an AI tool do it.

---

## Choosing a Tool

Use any AI coding assistant you like. Do not give it secrets, the contents of `.env.local`, or real users' receipts and data.

## Code Ownership

AI is a **coding assistant** — you are the **developer**.

- You must **read and understand every line** of AI-generated code before you commit it or approve the commit
- Be ready to explain any code you submit during review
- AI-generated code still requires **human PR review**

## Responsible AI Usage Guidelines

### Be Specific in Prompts

```
❌ "Make a login page"
✅ "Create a login form component using React with email and password fields,
    client-side validation, and Tailwind CSS styling that matches our existing design"
```

### Verify AI Output

AI can and does produce incorrect code. Always:

- **Test the code** — does it actually work?
- **Check for security issues** — does it expose data? Does it validate input?
- **Verify imports** — are all packages actually installed?
- **Review logic** — does the approach make sense for your use case?

### Use AI to Learn

```
✅ "Explain how React Server Components differ from Client Components"
✅ "Why would I use useCallback here?"
✅ "What does this TypeScript error mean?"

❌ Just copying/pasting without reading
❌ Using AI to avoid understanding the code
```

### Document Non-Trivial AI Contributions

When AI helps with a complex solution, add a brief comment:

```tsx
// AI-assisted: Using intersection observer pattern for infinite scroll
// Reference: https://developer.mozilla.org/en-US/docs/Web/API/Intersection_Observer_API
```

## What's Allowed vs. Not Allowed

| Action                           | Allowed?  |
| -------------------------------- | --------- |
| AI writes code in your editor    | ✅ Yes    |
| AI helps debug an error          | ✅ Yes    |
| AI generates test cases          | ✅ Yes    |
| AI explains a concept or pattern | ✅ Yes    |
| AI helps write documentation     | ✅ Yes    |
| Human commits AI-generated code  | ✅ Yes    |
| AI commits an approved change    | ✅ Yes    |
| AI commits without approval      | ❌ **No** |
| AI performs `git push`           | ❌ **No** |
| AI creates a branch              | ❌ **No** |
| AI opens a Pull Request          | ❌ **No** |
| AI merges a PR                   | ❌ **No** |

## Summary

1. **Use AI tools** — but never share secrets or user data with them
2. **Understand every line** you commit or approve
3. **No AI commit without the maintainer's approval** — pushes, merges, branches and pull requests are done by a person
