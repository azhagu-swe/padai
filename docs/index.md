---
layout: home
title: PadAI (படை) Documentation
description: Local-first BYOK multi-agent engineering workspace documentation in English, Tanglish, and Tamil.

hero:
  name: PadAI (படை)
  text: Local-First Multi-Agent Engineering Docs
  tagline: Assemble your AI coding squad on localhost with AES-256-GCM BYOK routing, SQLite persistence, and DiffCard safety gates.
  image:
    src: /favicon.svg
    alt: PadAI Logo
  actions:
    - theme: brand
      text: Read in English
      link: /en/01-USER-GUIDE
    - theme: alt
      text: Read in Tanglish
      link: /tanglish/01-USER-GUIDE
    - theme: alt
      text: தமிழில் படிக்க
      link: /ta/01-USER-GUIDE

features:
  - title: 4-Stage Local Workflow
    details: Initialize a repo or clone GitHub code, auto-scan tech stack, configure encrypted BYOK keys, and launch Command Center.
    link: /en/01-USER-GUIDE
    linkText: User Guide
  - title: Monorepo & Squad Orchestrator
    details: Explore @padai/server (Hono + WS + Drizzle) and @padai/web (React 19 + Tailwind v4) with strict workspace boundaries.
    link: /en/02-DEVELOPER-GUIDE
    linkText: Developer Guide
  - title: SQLite, REST & WS Reference
    details: Inspect all 6 SQLite tables, REST endpoints, X-Padai-Lang localization headers, and /ws streaming payloads.
    link: /en/03-API-AND-DATA-REFERENCE
    linkText: API & Data Reference
  - title: Verification & Troubleshooting
    details: Run pnpm verify:agent and boundary checks, isolate test SQLite databases, and resolve common local setup issues.
    link: /en/04-CONTRIBUTING-AND-TROUBLESHOOTING
    linkText: Contributing & FAQ
---

## 30-Second Quickstart

Requires **Node.js v22+**, **pnpm**, and **Git** on `PATH`:

```bash
pnpm install && pnpm build && pnpm start
```

::: tip Windows PowerShell 5.1
In Windows PowerShell 5.1, chain commands with `;` and `if ($?) { ... }` instead of `&&`:
`pnpm install; if ($?) { pnpm build }; if ($?) { pnpm start }`
:::

Open `http://localhost:4173` in your browser (or use **Skip BYOK & Launch** to explore in `$0` **Offline Workspace Assist** mode).

## Architecture Overview

<SvgDiagram
  src="/diagrams/02-monorepo-architecture.svg"
  alt="PadAI monorepo and WebSocket architecture showing bin/padai.mjs, @padai/web, @padai/server, SQLite and Vault, Target Repo FS, and AI Providers"
  caption="PadAI executes locally on port 4173 — switch themes (Dark, Light, Abyss, Paper) or click Expand to zoom and pan."
  aspectRatio="960 / 560"
/>

## Frequently Asked Questions (AEO Summary)

### How does PadAI keep my source code and API keys private?
Everything runs locally on `127.0.0.1:4173`. Workspaces, chat turns, agents, skills, and prompts live in `~/.padai/padai.db` (SQLite), while provider API keys are encrypted locally using **AES-256-GCM** with a `0o600` master key at `~/.padai/.secret.key`.

### Can I try PadAI without an API key?
Yes. Choose **Skip BYOK & Launch** during workspace setup to run **Offline Workspace Assist**, which inspects real repository files and generates deterministic `DiffCard` and `TerminalCard` proposals with zero API spend.

### How do DiffCard and TerminalCard safety gates work?
In default `ask` safety mode, agents never write directly to disk or run shell commands automatically. File proposals render inside Unified/Split **DiffCards**, and shell proposals render inside **TerminalCards** awaiting your explicit approval.

### Which operating systems and AI providers are supported?
PadAI runs on **Windows, macOS, and Linux** (MIT licensed) and supports **Claude (Anthropic)**, **Gemini (Google)**, **OpenAI**, and local **Ollama** models with per-agent model overrides.
