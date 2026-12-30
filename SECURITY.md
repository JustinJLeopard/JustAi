# Security

## Reporting Vulnerabilities

Please report security issues privately by email:

security@justinleopard.com

Include the affected commit, file path, reproduction steps, and any evidence needed to validate impact. Please do not open a public issue for suspected secrets, account access, or exploitable behavior until the report has been reviewed.

## Historical Secret Disclosure

This repository contains historical commits with credentials that were committed before the current public-release cleanup. Those credentials are not present in the current tree.

None of them works any more:

| Credential class | Status |
| --- | --- |
| Hosted memory/API service key | Refused by the provider, checked December 29, 2026 |
| Model-router API key | Refused by the provider, checked December 29, 2026 |
| Messaging bot token | Revoked and checked December 29, 2026. It still worked until that day |
| Local model-proxy key | Only ever opened a program on the author's own computer |

An earlier version of this page said that all of them had been confirmed inert before the repository was made public. That was not true for the messaging bot token.

These four classes are allowlisted for repository-history review. New findings in the current tree are not covered by this historical allowlist.

## Current Tree Expectations

The current tree is expected to remain free of live credentials. Use `.env.example` for configuration examples and keep real secrets in local environment variables or deployment secret stores.
