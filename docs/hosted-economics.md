# Hosted Kūkai: Unit Economics & Cost Estimates

> **Purpose:** Estimate realistic per-child monthly COGS (both **non-AI infrastructure** on `boxd` and **AI tokens + voice + images**) if we ever offer a hosted SaaS version of Kūkai for non-technical parents (where we pay API usage rather than relying on the parent's personal subscriptions/BYOK).

---

## 1. Executive Summary

- **Non-AI Infrastructure (`boxd` with `auto-hibernate`):** **~$0.80 – $1.60 / child / month.** Dedicated isolated VMs per child are shockingly cheap because `boxd` meters *active* CPU cycles, sparse disk writes, and drops compute+RAM to **$0** when hibernated.
- **AI Costs (Tokens + Voice + Images):** **~$10 – $25 / child / month** for a typical kid (30 min/day) **if** we use smart model routing + context caching + Gemini Native Audio.
  - *Warning:* Running **uncached Gemini 4 Neon on every single turn** would cost **~$70+/child/month** and break unit economics.
- **Viable Retail Pricing:** **$29 – $39 / month** (with a healthy ~30–45 min/day rhythm cap) yields **~35–55% gross margins** today — and margins expand naturally as frontier model prices keep dropping. Compare this to **Synthesis Tutor ($45+/mo for math only)** or human tutoring ($40–$80/hr).

---

## 2. Reference API & Infra Pricing (Late 2026 Rates)

### Infrastructure (`boxd.sh`)
- **Active vCPU:** **$0.047 / active vCPU-hour** (billed only on actual CPU cycles, not reserved wall-clock; idle/waiting agent VMs average ~10–15% active CPU).
- **RAM:** Billed on resident memory *only while running/standby*; **$0 while hibernated**.
- **Disk:** Sparse billing on actual bytes written (copy-on-write from golden snapshot means near-zero base cost per child).
- **Auto-Hibernate:** Cold-sleeps when idle (CPU + RAM = $0), auto-wakes on HTTPS request.

### AI Models (Google Gemini API Standard Paid Tier)
| Model | Input / 1M tokens | Output / 1M tokens *(incl. thinking)* | Role in Hosted Kūkai |
| :--- | :---: | :---: | :--- |
| **Gemini 4 Neon** | $3.00 | $15.00 | Complex co-building, interactive HTML/JS simulations & games |
| **Gemini 4 Hydrogen** | $1.50 | $7.50 | Everyday Socratic conversation, simple widgets, memory |
| **Gemini 3.8 Flash** | $0.75 *(→ $1.50 Jan '27)* | $3.75 *(→ $7.50 Jan '27)* | Fast chat, Knowledge Graph reflection, parent digests |
| **Context Caching** | ~75–90% discount on cached prefix | — | Essential for multi-turn agent loops |

### Voice (STT + TTS) & Images
- **Gemini Live / Native Audio:** Input ~**$0.005/min** ($3/1M audio tokens) + Output ~**$0.018/min** ($12/1M audio tokens) → **~$0.023/min of active speech**.
- **Alternative (Deepgram Nova-3 + ElevenLabs Flash):** ~$0.005/min STT + ~$0.04/min TTS (ElevenLabs Standard v3/v4 is ~$0.08/min — 3–4x pricier than Gemini Audio).
- **Image Generation (Nano Banana / Gemini Image):** ~**$0.07 / image** (1K–2K standard resolution, ~1,120 tokens/image).

---

## 3. Usage Profiles (Per Child / Month)

| Metric | Light (15 min/day) | Typical (30 min/day) | Power Builder (60 min/day) |
| :--- | :---: | :---: | :---: |
| Active session hours / mo | 7.5 hrs | 15 hrs | 30 hrs |
| Total turns / mo | ~150 | ~350 | ~750 |
| Co-building / GenUI builds | ~10 | ~30 | ~70 |
| Generated images / sprites | ~15 | ~30 | ~60 |
| Kid speaking (STT) / Kūkai speaking (TTS) | 75m / 100m | 150m / 200m | 300m / 400m |
| Est. LLM Tokens (Input / Output) | ~9M / 0.35M | ~20M / 0.75M | ~45M / 1.6M |

*(Token estimates account for realistic multi-step agent tool loops and growing conversation context up to rollover.)*

---

## 4. Monthly COGS Breakdown (Per Child)

### A. Non-AI Infrastructure (`boxd` + Shared Control Plane)
| Line Item | Light | Typical | Power |
| :--- | :---: | :---: | :---: |
| `boxd` active vCPU (~15% duty cycle while awake) | $0.06 | $0.12 | $0.24 |
| `boxd` resident RAM while awake (~1 GiB, $0 hibernated) | $0.10 | $0.20 | $0.40 |
| `boxd` sparse written disk (1–3 GiB HTML/PNG/logs) | $0.25 | $0.40 | $0.60 |
| Shared control plane (auth, billing, Telegram/email router) | $0.35 | $0.35 | $0.35 |
| **Total Non-AI Infra** | **~$0.76** | **~$1.07** | **~$1.59** |

### B. AI Costs (Smart Routing + ~75% Context Caching + Gemini Native Audio)
*Routing assumption: ~70% conversational/memory/digest turns on **Gemini 4 Hydrogen / 3.8 Flash**, ~30% heavy co-building/GenUI turns on **Gemini 4 Neon**.*

| Line Item | Light | Typical | Power |
| :--- | :---: | :---: | :---: |
| Brain LLM — Chat & Reflection (Hydrogen/Flash, cached) | $2.00 | $4.50 | $10.00 |
| Brain LLM — Co-Building & GenUI (Neon, cached) | $4.50 | $10.50 | $24.00 |
| Voice (Gemini Native Audio STT + TTS) | $2.20 | $4.35 | $8.70 |
| Image Generation (Nano Banana) | $1.05 | $2.10 | $4.20 |
| **Total AI Costs** | **~$9.75** | **~$21.45** | **~$46.90** |

### C. Total Blended COGS & Margin Check

| Usage Tier | Non-AI | AI (Routed+Cached) | **Total COGS** | Gross Margin at **$29/mo** | Gross Margin at **$39/mo** |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Light** (15 min/day) | $0.76 | $9.75 | **~$10.50** | **64%** | **73%** |
| **Typical** (30 min/day) | $1.07 | $21.45 | **~$22.50** | **22%** | **42%** |
| **Power** (60 min/day) | $1.59 | $46.90 | **~$48.50** | *-67%* *(needs cap/tier)* | *-24%* *(needs cap/tier)* |

*(Note: If Neon is used **uncached** on every turn, Typical COGS jumps to **~$75/mo**. Conversely, if **Gemini 4 Hydrogen** handles 85%+ of builds with Neon only for complex ones, Typical COGS drops to **~$14–$16/mo** — giving **50%+ margin even at $29/mo**!)*

---

## 5. Four Key Levers to Make Hosted Unit Economics Work

1. **Model Routing (Biggest Lever):** Use **Gemini 3.8 Flash / 4 Hydrogen** for Socratic voice chat, memory updates, Knowledge Graph frontier sprouts, and weekly parent digests; escalate to **Gemini 4 Neon** only when building complex interactive simulations/games.
2. **Aggressive Context Caching & Tighter Rollover:** Roll over conversations around **40–60k tokens** (instead of 120k) in hosted mode and keep the static system/philosophy prefix cache-stable so 75%+ of input tokens hit cache.
3. **Gemini Native Audio over Third-Party TTS:** Saves $5–$13/child/month compared to ElevenLabs while lowering latency.
4. **Healthy Rhythm Caps = Margin Protection:** Built-in daily session budgets align **Waldorf/healthy screen habits** directly with **predictable unit economics**.

---

## 6. Recommended Pricing Tiers

| Tier | Price | Included | Target Gross Margin |
| :--- | :---: | :--- | :---: |
| **Self-Hosted** *(Personal / Family & Friends)* | **Free** | Full source-available repo (PolyForm Noncommercial / Fair-Source), deploy on your own `boxd` + `agy`. | N/A |
| **Hosted BYOK** | **$9 / mo** *(+$6/mo sibling)* | Managed isolated `boxd` VM, HTTPS app + share URLs, backups, upgrades, Telegram/email parent loop. Parent supplies Gemini API key. | **~88%** |
| **Hosted Standard** *(All-In)* | **$35 / mo** *(+$25/mo sibling)* | Zero setup, all AI included (routed Hydrogen/Flash + Neon, Gemini Audio, Nano Banana images), ~30–45 min/day healthy rhythm cap. | **~37–54%** |
| **Hosted Maker** *(Power Builder)* | **$49 / mo** | Higher ~60 min/day budget + heavier Gemini 4 Neon co-building allowance. | **~25–39%** |
