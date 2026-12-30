# ReceiptManager

> **Track, organize, and export your receipts in one place, with an AI check that every upload is a real receipt.**

<!-- Add the live link here, e.g. **Live demo:** https://your-app.vercel.app -->
<!-- Add 2–3 screenshots here, e.g. ![Dashboard](docs/images/dashboard.png) -->

ReceiptManager is a full-stack web app for storing and organizing receipts. Users upload a photo or PDF, the app reads it, checks with AI that it is a genuine proof of payment, and keeps it in private storage, ready to search, filter and export.

## Features

**For users**

- Upload JPG, PNG or PDF receipts; text is read in the browser (OCR) to fill in the form
- AI check with Amazon Nova 2 Lite: real receipts are accepted, anything else is rejected with the reason
- Receipts are saved as "not checked" if the AI service is unavailable, so uploads never stop
- Search, filter by category and browse with infinite scroll
- Pro: export a PDF report or Excel sheet by date range and category
- Profile, avatar, data export and full account deletion
- Light and dark mode, responsive down to small phones

**For admins and the owner**

- Role-based access (user, admin, owner) enforced in the database with row level security
- Receipt moderation with soft delete and restore, plus an audit log of every admin action
- Contact messages inbox
- Owner tools: grant or revoke admin, and grant Pro to testers without Stripe

**Behind the scenes**

- Free plan monthly limit, upload cooldowns and in-flight locks, shared through the database
- Rate limits on file replacements, failed AI checks, chat and the contact form
- Every AI check (accepted, rejected or failed) logged for 90 days for review
- Session inactivity timeouts, strict security headers and sanitized input
- Stripe subscription checkout, webhooks and cancellation (checkout is switched off until the business is registered)

## Tech Stack

| Area      | Technology                                                            |
| --------- | --------------------------------------------------------------------- |
| Framework | Next.js 16 (App Router, Server Components, Route Handlers), React 19  |
| Language  | TypeScript                                                            |
| Styling   | Tailwind CSS 4, Radix UI, Lucide icons                                |
| Database  | Supabase (Postgres, Auth, Storage, row level security)                |
| AI        | Amazon Bedrock (Nova 2 Lite) through the Vercel AI SDK                |
| OCR       | Tesseract.js and PDF.js in the browser                                |
| Payments  | Stripe (Checkout, webhooks)                                           |
| Exports   | ExcelJS and a hand-built PDF report                                   |
| Testing   | Vitest and Testing Library                                            |
| Quality   | ESLint, Prettier, Husky, Commitlint, GitHub Actions CI                |
| Hosting   | Vercel                                                                |

## Project Background

ReceiptManager started as a team project in a Full Stack Application Development program, built with Agile sprints, issues and peer-reviewed pull requests. It is now maintained by [EBUKA-EU](https://github.com/EBUKA-EU), who has since added a full security and bug audit, shared database rate limits, the Amazon Bedrock receipt check, category exports, owner plan management and CI that runs the tests and build on every push.

## Prerequisites

| Tool    | Version  | Check Command    |
| ------- | -------- | ---------------- |
| Node.js | ≥ 24.0.0 | `node --version` |
| pnpm    | ≥ 10.0.0 | `pnpm --version` |
| Git     | Latest   | `git --version`  |

## Getting Started

```bash
# 1. Clone the repository
git clone https://github.com/EBUKA-EU/ReceiptManager.git
cd ReceiptManager

# 2. Install dependencies
pnpm install

# 3. Copy environment variables, then fill them in
cp .env.example .env.local

# 4. Start the development server
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) to see your app. Set up the database with [docs/supabase-setup.md](docs/supabase-setup.md) which runs every SQL file in [supabase/migrations](supabase/migrations) in filename order.

**Environment variables** (see [.env.example](.env.example) for all of them):

| Variable                                                     | Needed for                     |
| ------------------------------------------------------------ | ------------------------------ |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`  | Everything                     |
| `SUPABASE_SERVICE_ROLE_KEY`                                  | Server-side admin work         |
| `BEDROCK_ACCESS_KEY_ID`, `BEDROCK_SECRET_ACCESS_KEY`         | AI receipt check (optional)    |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_ID_PRO` | Pro checkout (optional) |

Without the Bedrock keys, uploads still work and receipts are saved as not checked. Run `node scripts/check-receipts.mjs path/to/folder` to try the AI check on your own files.

## Project Structure

```
├── app/                    # Next.js App Router pages and layouts
│   ├── (admin)/            # Admin and owner pages (protected)
│   ├── (auth)/             # Login, signup and password reset
│   ├── (dashboard)/        # Dashboard route group
│   ├── (marketing)/        # Public pages: landing, pricing, about, contact
│   ├── api/                # API routes (Route Handlers)
│   ├── layout.tsx          # Root layout with Navbar and Footer
│   ├── globals.css         # Global styles and Tailwind configuration
│   ├── error.tsx           # Global error boundary
│   ├── loading.tsx         # Global loading state
│   └── not-found.tsx       # 404 page
├── components/             # Reusable React components
├── hooks/                  # Custom React hooks
├── lib/                    # Server logic: AI, billing, security, Supabase, exports
├── supabase/migrations/    # Database schema, policies and functions (SQL)
├── scripts/                # Helper scripts, e.g. the AI receipt tester
├── types/                  # TypeScript type definitions
├── public/                 # Static assets (images, fonts, etc.)
├── docs/                   # Project documentation (21 guides)
├── __tests__/              # Test files
├── .github/                # GitHub workflows, PR template, issue templates
├── .devcontainer/          # Dev Container configuration
└── [config files]          # TypeScript, ESLint, Prettier, Vitest, etc.
```

## Available Scripts

| Script               | Command                 | Description                     |
| -------------------- | ----------------------- | ------------------------------- |
| `pnpm dev`           | `next dev --turbopack`  | Start dev server with Turbopack |
| `pnpm build`         | `next build`            | Create production build         |
| `pnpm start`         | `next start`            | Start production server         |
| `pnpm lint`          | `eslint .`              | Run ESLint                      |
| `pnpm lint:fix`      | `eslint . --fix`        | Run ESLint and auto-fix issues  |
| `pnpm format`        | `prettier --write .`    | Format all files with Prettier  |
| `pnpm format:check`  | `prettier --check .`    | Check formatting (used in CI)   |
| `pnpm type-check`    | `tsc --noEmit`          | Check TypeScript types          |
| `pnpm test`          | `vitest`                | Run tests in watch mode         |
| `pnpm test:ui`       | `vitest --ui`           | Run tests with browser UI       |
| `pnpm test:coverage` | `vitest run --coverage` | Run tests with coverage report  |

## Documentation Index

| Document                                                   | Description                                       |
| ---------------------------------------------------------- | ------------------------------------------------- |
| [SETUP.md](SETUP.md)                                       | First-run setup guide (start here!)               |
| [CONTRIBUTING.md](CONTRIBUTING.md)                         | Team contribution workflow                        |
| [STRETCH_GOALS.md](STRETCH_GOALS.md)                       | Stretch goals — add-on mark component (~20%)      |
| [docs/typescript.md](docs/typescript.md)                   | TypeScript overview and configuration             |
| [docs/styling.md](docs/styling.md)                         | Tailwind CSS v4 and styling approach              |
| [docs/code-quality.md](docs/code-quality.md)               | ESLint, Prettier, Husky, conventional commits     |
| [docs/git-workflow.md](docs/git-workflow.md)               | Feature branching and git workflow                |
| [docs/branch-protection.md](docs/branch-protection.md)     | Branch protection rules and configuration         |
| [docs/contributing-guide.md](docs/contributing-guide.md)   | Detailed contribution guidelines                  |
| [docs/agile-process.md](docs/agile-process.md)             | Sprint structure and Agile workflow               |
| [docs/testing.md](docs/testing.md)                         | Testing with Vitest and Testing Library           |
| [docs/api-routes.md](docs/api-routes.md)                   | API Route Handlers guide                          |
| [docs/state-management.md](docs/state-management.md)       | State management options and patterns             |
| [docs/performance.md](docs/performance.md)                 | Performance optimization guide                    |
| [docs/security-headers-csp.md](docs/security-headers-csp.md) | Security headers and CSP baseline                 |
| [docs/accessibility.md](docs/accessibility.md)             | Web accessibility (a11y) guide                    |
| [docs/deployment-guide.md](docs/deployment-guide.md)       | Deploying to Vercel and other platforms           |
| [docs/ci-cd-requirements.md](docs/ci-cd-requirements.md)   | CI/CD pipeline explanation                        |
| [docs/devcontainer.md](docs/devcontainer.md)               | Dev Container setup guide                         |
| [docs/ai-usage-policy.md](docs/ai-usage-policy.md)         | AI tool policy and team agreement                 |
| [docs/ai-features.md](docs/ai-features.md)                 | Implementing AI features with the Vercel AI SDK   |
| [docs/payments.md](docs/payments.md)                       | Payment integration guide (Stripe)                |
| [docs/supabase-setup.md](docs/supabase-setup.md)           | Supabase project, auth, and database setup guide  |
| [docs/supabase-session-config.md](docs/supabase-session-config.md) | Supabase session and JWT lifetime configuration (#36) |
| [docs/admin-guide.md](docs/admin-guide.md)                 | Admin dashboard and RBAC guide                    |
| [docs/admin-rbac-implementation.md](docs/admin-rbac-implementation.md) | Production RBAC, permissions, and audit plan |
| [docs/component-libraries.md](docs/component-libraries.md) | UI component library comparison                   |
| [docs/enhancements.md](docs/enhancements.md)               | Stretch goals quick reference                     |

## Contributing

This is now a single-maintainer project. [CONTRIBUTING.md](CONTRIBUTING.md) describes the workflow the team used during the program.

## License

This project began as coursework in a college-level web development program and is shared for educational and portfolio purposes.
