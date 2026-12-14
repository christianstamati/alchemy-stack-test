# shadcn/ui monorepo template

This is a TanStack Start monorepo template with shadcn/ui.

## Adding components

To add components to your app, run the following command at the root of your `web` app:

```bash
pnpm dlx shadcn@latest add button -c apps/web
```

This will place the ui components in the `packages/ui/src/components` directory.

## Using components

To use the components in your app, import them from the `ui` package.

```tsx
import { Button } from "@workspace/ui/components/button"
```

## Deployment

Prod runs on AWS (`personal-prod`, `eu-central-1`) and is deployed by GitHub Actions on every merge to `main`, using [Alchemy](https://alchemy.run). Development happens locally against local Convex; there is no shared dev environment.

- Decisions: [`docs/adr`](docs/adr/README.md)
- Runbook (bootstrap, access, rollback, break-glass): [`infra/README.md`](infra/README.md)
