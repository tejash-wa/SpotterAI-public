# ADR 0001: Android-first, local-first validation

- Status: Accepted
- Date: 2026-10-14

## Context

The product depends on native audio routing and on-device inference. Building cloud sync or cross-platform parity before proving those behaviors would hide the highest technical risks.

## Decision

Validate the first slice on a CMF Phone 1 running Android 16. Persist workout data in `expo-sqlite`. Defer accounts and D1/R2 synchronization while preserving stable identifiers and sync metadata.

## Consequences

The first usable build works without an account. iOS and cloud work follow rather than run in parallel. Device-specific results must not be generalized to iOS.

