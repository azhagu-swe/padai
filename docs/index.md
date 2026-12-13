---
layout: home
title: PadAI (படை) Documentation
description: Local-first BYOK multi-agent engineering workspace documentation in English, Tanglish, and Tamil.

hero:
  name: PadAI (படை)
  text: Local-First Multi-Agent Engineering Docs
  tagline: Assemble your AI coding squad on localhost with encrypted BYOK routing, SQLite state, and DiffCard safety gates.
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

## Architecture Overview

<SvgDiagram
  src="/diagrams/padai-architecture.svg"
  alt="PadAI local-first architecture showing @padai/web, @padai/server, SQLite & AES-256-GCM Vault, sandboxed repository FS, and BYOK LLM providers"
  caption="PadAI runs locally on port 4173 — switch themes in the top bar to see this diagram adapt across Dark, Light, Abyss, and Paper modes."
  aspectRatio="920 / 340"
/>
