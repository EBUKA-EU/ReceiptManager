# AI Usage Policy

## Overview

AI coding assistants are **strongly encouraged** in this project. There is one firm rule.

---

## ⚠️ HARD RULE — READ THIS CAREFULLY

> **Every single commit to every branch in this repository MUST be performed by a person using standard git operations.**
>
> **AI agents must NEVER perform any git operations of any kind** — this includes:
>
> - Commits
> - Pushes
> - Pulls
> - Merges
> - Branch creation
> - PR creation
> - Any other GitHub activity
>
> **There are no exceptions to this rule.**

This means: AI writes code in your editor → YOU review it → YOU stage it → YOU commit it → YOU push it.

---

## Choosing a Tool

Use any AI coding assistant you like. Do not give it secrets, the contents of `.env.local`, or real users' receipts and data.

## Code Ownership

AI is a **coding assistant** — you are the **developer**.

- You must **read and understand every line** of AI-generated code before committing it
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
| AI performs `git commit`         | ❌ **No** |
| AI performs `git push`           | ❌ **No** |
| AI creates a branch              | ❌ **No** |
| AI opens a Pull Request          | ❌ **No** |
| AI merges a PR                   | ❌ **No** |
| AI performs any GitHub operation | ❌ **No** |

## Summary

1. **Use AI tools** — but never share secrets or user data with them
2. **Understand every line** you commit
3. **NEVER let AI touch git** — all git operations are human-only
