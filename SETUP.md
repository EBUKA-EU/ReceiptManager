# Setup Guide

How to run Receipt Manager on your own computer and make your first change.

> **Use your own Supabase project.** Never develop against the live database: tests, uploads and migrations would affect real users.

## 1. Install the Tools

| Tool             | Version | Check with       |
| ---------------- | ------- | ---------------- |
| Node.js          | 24+     | `node --version` |
| pnpm             | 10+     | `pnpm --version` |
| Git              | Latest  | `git --version`  |
| Supabase account | Free    | supabase.com     |

If you prefer containers, see [docs/devcontainer.md](docs/devcontainer.md).

## 2. Get the Code

If you do not have write access, fork the repository on GitHub and clone your fork instead.

```bash
git clone https://github.com/EBUKA-EU/ReceiptManager.git
cd ReceiptManager
pnpm install
cp .env.example .env.local
```

`.env.local` holds your keys. Git ignores it; never commit it or paste its contents anywhere.

## 3. Set Up Supabase

Follow [docs/supabase-setup.md](docs/supabase-setup.md). By the end you should have:

- [ ] A new Supabase project of your own
- [ ] The project URL, anon key and service role key in `.env.local`
- [ ] `http://localhost:3000/auth/callback` added as a redirect URL
- [ ] Every file in [supabase/migrations](supabase/migrations) run, in filename order
- [ ] The access token hook switched on, which admin and owner pages need

## 4. Optional Services

The app runs without these:

| Service        | Without it                                                | Guide                                      |
| -------------- | --------------------------------------------------------- | ------------------------------------------ |
| Amazon Bedrock | Receipts are saved as not checked; chatbots are unavailable | [docs/ai-features.md](docs/ai-features.md) |
| Stripe         | Nothing changes, because Pro checkout is switched off     | [docs/payments.md](docs/payments.md)       |

Bedrock requests are paid. Use your own AWS keys.

## 5. Start the App

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000), then check that you can:

1. Sign up, confirm your email and log in
2. Upload a receipt and see it in the dashboard
3. Open [http://localhost:3000/api/health](http://localhost:3000/api/health) and see the database reported as `ok`

To see the admin and owner pages, [make yourself the owner](docs/supabase-setup.md#make-yourself-the-owner) in your own project.

## 6. Run the Checks

These are the checks GitHub runs on every pull request. The tests use fake services, so they need no keys.

```bash
pnpm lint
pnpm format:check
pnpm type-check
pnpm test run
pnpm build
```

## 7. Make Your First Change

1. Pick an open issue, or open one to discuss your idea first.
2. Create a branch, such as `fix/short-description`.
3. Make the change, with a test if it affects behavior.
4. Commit with a message such as `fix: correct the receipt date`. Other formats are rejected.
5. Push the branch and open a pull request that explains what changed and why.

[CONTRIBUTING.md](CONTRIBUTING.md) has the full rules.

## Common Problems

| Problem                                                 | Fix                                                                           |
| ------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `Missing required environment variable`                 | Fill in that name in `.env.local`, then restart `pnpm dev`                    |
| Buttons do nothing on a `192.168...` address            | Use `http://localhost:3000`; the development server blocks other addresses    |
| Login says it cannot connect                            | Check the Supabase URL in `.env.local`, and that the project is not paused    |
| Admin pages open but show no data from other users      | Switch on the access token hook, then sign out and back in                    |
| `This project requires pnpm`                            | Install it with `npm i -g pnpm`, then run `pnpm install`                      |
