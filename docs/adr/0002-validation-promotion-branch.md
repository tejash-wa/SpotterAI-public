# ADR 0002: Validation branch promotion

- Status: Accepted
- Date: 2026-10-14

## Context

The project is currently developed by one person, so mandatory hosted CI would add overhead. The stable branch must still represent verified work.

## Decision

Use `validation-framework` as the long-lived integration branch. Ticket branches merge into it. Promote it to `main` only through a milestone pull request after the documented verification gate passes.

## Consequences

Local verification is mandatory. Hosted CI can be introduced later without changing the branch contract.

