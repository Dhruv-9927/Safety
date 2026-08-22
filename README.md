# 🦅 GARUDA — Autonomous Safe Navigation & Women Co-Walking Mesh

> **Guardian Autonomous Route & Urban Defense Assistant**
> *Powered by Prim's MST Path Exploration, Dynamic Lighting Degradation, DigiLocker Trust & Real-Time Co-Walking Mesh.*

Existing map applications optimize solely for speed or distance, completely blind to factors women and pedestrians weigh constantly — how safe a route feels at a given time of day based on street lighting, pedestrian flow, verified surveillance, and historical incident signals.

**GARUDA** combines graph-theoretic path optimization, time-sensitive lighting risk scoring, verified 24/7 safe havens, and DigiLocker-authenticated women co-walking pairing onto standard street maps without generating stigmatizing public danger zones.

---

## 🌟 Key Features

### 1. 🌲 Prim's Algorithm (Minimum Spanning Tree) Visualization
- Generates a spatial road network between origin and destination.
- Visualizes **Prim's Algorithm (Priority Queue & MST)** with a live scanning laser and real-time execution HUD.

### 2. 📹 Radar Bot — CCTV Coverage Layer
- Two-track infrastructure model:
  - **Safe City & NHAI Disclosures**: Bootstrapped dataset of confirmed CCTV cameras.
  - **Crowdsourced Confirmation**: 1-tap post-walk confirmation prompt with confidence scoring & decay.
- Confirmed CCTV density lowers danger scores along street corridors.

### 3. ⏱️ Time-of-Day Dynamic Route Optimization
- Evaluates routes across 4 time buckets: **Morning ☀️**, **Afternoon 🌤️**, **Evening 🌅**, and **Late Night 🌙**.
- Time slider dynamically flips which real-world street route is safest (e.g. Commercial Avenue during the day vs. Guarded Avenue with 24/7 streetlights at night).

### 4. 🎚️ User Preference Customization
- **⚡ Speed Priority**: Direct transit.
- **⚖️ Balanced**: Standard safety & distance balance.
- **🛡️ Max Safety**: Prioritizes illuminated avenues, high CCTV density, and security posts.
- **🏪 Optional Safe Havens**: User opt-in switch to route via 24/7 verified police booths, pharmacies, and metro stations.

### 5. 📱 Ambient Light Sensor Verification
- Reads on-device illuminance via the Web `AmbientLightSensor` API (with solar fallback) to ground crowdsourced lighting data in objective lux readings.

### 6. ⭐ 1-Tap Post-Walk Micro-Pulse & Proof-of-Walk
- 2-second arrival micro-survey for continuous signal refresh.
- Enforces device proximity checks to prevent remote spam or malicious score manipulation.

### 7. 🚶 Live Breadcrumb Walk Simulation
- Simulates real-time walk progress, triggers a **Safety Check-In Dialog** upon stopping in low-lit stretches, and notifies trusted emergency contacts if unacknowledged.

---

## 🚀 Quickstart

### Prerequisites
- [Node.js](https://nodejs.org/) (v18+)
- Mapbox Access Token (Optional: configurable via `.env`)

### Installation & Run
```bash
# Clone the repository
git clone https://github.com/Dhruv-9927/Safety.git
cd Safety

# Install dependencies
npm install

# Seed the database
node server/seed.js

# Start the server
node server/index.js
```

Open your browser at **`http://localhost:3001`**.

---

## 🏗️ Architecture (5-Layer Model)

1. **Signal Ingestion Layer**: Anonymous discomfort & incident logging with Proof-of-Walk GPS verification.
2. **Scoring Engine**: Exponential recency decay, time-of-day matching, CCTV density, and Safe Haven anchors.
3. **Routing Layer**: Mapbox Directions API real-street routing + Prim's Minimum Spanning Tree graph engine.
4. **Explainability & Transparency**: Real-time breakdown of lighting %, incident history, CCTV count, and data confidence.
5. **Trusted Contact & Escort Network**: Automated emergency check-ins and live location sharing.
