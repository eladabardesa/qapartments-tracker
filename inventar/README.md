# Q Apartments — Inventar Checklist

Parallel app to the electrical **Devices Tracker**. Does **not** replace or modify the live electrical service.

## Live vs electrical

| App | Purpose | Typical URL |
|-----|---------|-------------|
| Electrical / Devices | Device install checklist | `https://qapartments-app-production.up.railway.app` |
| **Inventar** (this folder) | Følager inventar qty check | Separate Railway service URL |

Deploy this directory as its **own** Railway service with **Root Directory = `inventar`**. Do not point the electrical service at this folder.

## Checklist content (v1)

- Template: `data/inventar-liste-folager-skabelon.xlsx`, sheet **`2 sov`** (used for **all** apartments for now)
- Categories: Køkken, Badeværelse, Entré, Andet, Stue, Soveværelse 1–2
- Plus **Elektrisk (devices)** items from the electrical tracker default checklist
- Field statuses per item: **OK** / **Mangler** / **Forkert antal** + optional comment / actual qty

## Auth

Same pattern as electrical: JWT, first login creates admin user, Admin can add users and edit catalog/sections/apartments.

## Local run

```bash
cd inventar
npm install
# set DATABASE_URL + JWT_SECRET
npm start
```

Open `http://localhost:3000` and hard-refresh after deploys (`CACHE_BUST` / `?v=`).
