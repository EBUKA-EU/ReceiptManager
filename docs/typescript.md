# TypeScript Guide

## What Is TypeScript?

TypeScript is a superset of JavaScript that adds **static type checking**. It helps you catch bugs before your code runs by ensuring variables, function parameters, and return values have the correct types.

Every `.ts` and `.tsx` file in this project is TypeScript. The TypeScript compiler checks your code for type errors, but the actual code that runs in the browser is still JavaScript — TypeScript is compiled away at build time.

## Why TypeScript?

- **Catch bugs early** — the compiler tells you about type mismatches before you ship
- **Better editor support** — autocomplete, hover documentation, and refactoring tools
- **Self-documenting code** — types serve as inline documentation for function signatures
- **Industry standard** — most modern web projects use TypeScript

## Strict Mode

This project uses **strict mode** (`"strict": true` in `tsconfig.json`). Pull requests with type errors fail the GitHub checks, so run `pnpm type-check` before you push.

Strict mode turns on these checks:

| Option                         | What It Does                                              |
| ------------------------------ | --------------------------------------------------------- |
| `strictNullChecks`             | Makes you handle `null` and `undefined` before using them |
| `strictFunctionTypes`          | Checks function parameter types more carefully            |
| `strictBindCallApply`          | Checks the arguments of `bind`, `call` and `apply`        |
| `strictPropertyInitialization` | Requires class properties to be given a value             |
| `noImplicitAny`                | Requires a type where TypeScript cannot work one out      |
| `noImplicitThis`               | Requires `this` to have a known type                      |
| `alwaysStrict`                 | Treats every file as `"use strict"`                       |

### Common Errors You'll See

#### 1. "Parameter implicitly has an 'any' type"

```typescript
// ❌ Error in strict mode
function greet(name) {
  return `Hello, ${name}`;
}

// ✅ Fixed — add a type annotation
function greet(name: string) {
  return `Hello, ${name}`;
}
```

#### 2. "Object is possibly 'null' or 'undefined'"

```typescript
// ❌ Error in strict mode
const element = document.getElementById('app');
element.textContent = 'Hello'; // element could be null!

// ✅ Fixed — add a null check
const element = document.getElementById('app');
if (element) {
  element.textContent = 'Hello';
}
```

#### 3. "Type 'X' is not assignable to type 'Y'"

```typescript
// ❌ Error in strict mode
let count: number = '5'; // string is not a number

// ✅ Fixed — use the correct type
let count: number = 5;
```

## Useful Resources

- [TypeScript Handbook](https://www.typescriptlang.org/docs/handbook/)
- [Next.js TypeScript Guide](https://nextjs.org/docs/app/building-your-application/configuring/typescript)
- [TypeScript Playground](https://www.typescriptlang.org/play) — experiment with types online
- [Total TypeScript Beginners Tutorial](https://www.totaltypescript.com/tutorials/beginners-typescript)
