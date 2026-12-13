---
layout: home
title: PadAI Documentation (Tanglish)
description: PadAI (படை) Tanglish documentation — User Guide, Developer Architecture, API Reference, and Troubleshooting.

hero:
  name: PadAI Docs
  text: Tanglish Documentation
  tagline: Local-first BYOK multi-agent engineering workspace setup, architecture, and API guides in easy Tanglish.
  actions:
    - theme: brand
      text: 01. User Guide
      link: /tanglish/01-USER-GUIDE
    - theme: alt
      text: 02. Developer Guide
      link: /tanglish/02-DEVELOPER-GUIDE

features:
  - title: 01. User Guide
    details: Installation, 4-stage workspace setup, AES-256-GCM BYOK vault, Offline Assist, matrum DiffCard/TerminalCard safety gates.
    link: /tanglish/01-USER-GUIDE
    linkText: Open Chapter 01
  - title: 02. Developer Guide
    details: Monorepo boundaries, Hono REST routes, /ws streaming, squad orchestrator, matrum path safety.
    link: /tanglish/02-DEVELOPER-GUIDE
    linkText: Open Chapter 02
  - title: 03. API & Data Reference
    details: 6 SQLite tables, Drizzle schema, REST APIs, X-Padai-Lang header, matrum /ws events.
    link: /tanglish/03-API-AND-DATA-REFERENCE
    linkText: Open Chapter 03
  - title: 04. Contributing & Troubleshooting
    details: Environment variables, verify:agent, check:boundaries, PowerShell tips, matrum FAQ fixes.
    link: /tanglish/04-CONTRIBUTING-AND-TROUBLESHOOTING
    linkText: Open Chapter 04
---

<SvgDiagram
  src="/diagrams/02-monorepo-architecture.svg"
  alt="PadAI monorepo and WebSocket architecture diagram"
  caption="PadAI (படை) Local-First Monorepo Architecture"
  aspectRatio="960 / 560"
/>
