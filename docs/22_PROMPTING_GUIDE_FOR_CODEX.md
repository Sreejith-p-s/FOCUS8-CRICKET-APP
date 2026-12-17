# Prompting Guide for Codex

## Do Not Say
```txt
Build the complete cricket app.
```
This is too broad and may lead to messy code.

## Say This Instead
```txt
Read AGENTS.md, PLANS.md, and the relevant docs. Implement only Phase 1: packages/cricket-core. Add tests and do not create UI or DB logic yet.
```

## Recommended Pattern
1. Tell Codex which docs to read.
2. Tell Codex which phase to build.
3. Tell Codex what not to build.
4. Ask for tests.
5. Ask Codex to run lint/tests/build.

## Good Prompt Template
```txt
Read AGENTS.md, PLANS.md, and docs/[specific-doc]. Implement [specific phase]. Respect all architecture boundaries. Add or update tests. Run relevant checks. Summarize files changed and any assumptions.
```

## Review Prompt
```txt
Review the current implementation against SENIOR_DEV_ACCEPTANCE_CHECKLIST.md and REQUIREMENTS_TRACEABILITY_MATRIX.md. Identify missing requirements, security gaps, scoring logic leakage, untested rules, and scalability risks. Do not make changes yet; provide a prioritized fix list.
```

## Fix Prompt
```txt
Use the review findings to fix only the high-priority gaps. Do not change architecture. Add tests for every fix. Run relevant checks.
```
