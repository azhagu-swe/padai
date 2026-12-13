---
layout: home
title: PadAI Documentation (English)
description: Complete English guides for PadAI (படை) — User Guide, Developer Architecture, SQLite/REST/WS API Reference, and Troubleshooting.

hero:
  name: PadAI Docs
  text: English Documentation
  tagline: Local-first BYOK multi-agent engineering workspace powered by React 19, Hono, SQLite, and Vercel AI SDK.
  actions:
    - theme: brand
      text: 01. User Guide
      link: /en/01-USER-GUIDE
    - theme: alt
      text: 02. Developer Guide
      link: /en/02-DEVELOPER-GUIDE

features:
  - title: 01. User Guide
    details: Installation, 4-stage onboarding, encrypted BYOK vault, Offline Assist, DiffCard & TerminalCard gates, and shortcuts.
    link: /en/01-USER-GUIDE
    linkText: Open Chapter 01
  - title: 02. Developer Guide
    details: Monorepo topology, Hono API, WebSocket hubs, squad routing, multi-turn memory, and workspace path sandboxing.
    link: /en/02-DEVELOPER-GUIDE
    linkText: Open Chapter 02
  - title: 03. API & Data Reference
    details: SQLite ER schema, REST endpoints, WebSocket streams, and TypeScript contract sync.
    link: /en/03-API-AND-DATA-REFERENCE
    linkText: Open Chapter 03
  - title: 04. Contributing & Troubleshooting
    details: Environment variables, verify:agent harness, boundary checks, and FAQ troubleshooting.
    link: /en/04-CONTRIBUTING-AND-TROUBLESHOOTING
    linkText: Open Chapter 04
---

<SvgDiagram
  src="/diagrams/02-monorepo-architecture.svg"
  alt="PadAI monorepo and WebSocket architecture diagram"
  caption="PadAI (படை) Local-First Monorepo Architecture"
  aspectRatio="960 / 560"
/>
