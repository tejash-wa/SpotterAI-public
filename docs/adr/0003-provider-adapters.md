# ADR 0003: Provider-neutral intelligence and voice adapters

- Status: Accepted
- Date: 2026-10-14

## Context

Model availability, prices, latency, and mobile runtime support change quickly. The initial Qwen and Kokoro selections are promising but must be measured on the actual device and network.

## Decision

Domain code depends on typed coaching, STT, TTS, vision, and music ports. Provider/model identifiers live in configuration. Selection is made by a repeatable evaluation rather than embedded assumptions.

## Consequences

Replacing a model does not change workout behavior. Adapters carry a small amount of additional structure but prevent costly provider lock-in.

