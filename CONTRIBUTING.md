# Contributing

SpotterAI currently uses a solo-development promotion workflow.

## Branches

- `main`: verified milestones only
- `validation-framework`: current integrated work
- `feat/SPT-<number>-<slug>`: one Linear ticket

## Pull requests

Target ticket PRs at `validation-framework`. Reference the Linear identifier in the title and body. A promotion PR from `validation-framework` to `main` is opened only after the applicable verification gate passes.

Before opening a PR:

```bash
npm run verify
```

Include test evidence, documentation changes, remaining risks, and device evidence when native behavior is involved.

