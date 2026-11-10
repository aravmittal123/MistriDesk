# MistriDesk — Repair Workshop Management Frontend

**Tagline:** *"Bolo. Estimate Banao. Kaam Track Karo."*
**English:** *"Speak the Repair. Plan the Work. Deliver on Time."*

## Overview
React + TypeScript + Tailwind CSS interface connected to the persistent FastAPI backend. See the [root setup guide](../README.md). Run `npm ci` and `npm run dev` with the backend on 127.0.0.1:8001. Run `npm run build` for a production bundle. No seed jobs or fake provider successes are installed.

## Architecture
- `src/AuthGate.tsx` — registration, login and session-expiry handling.
- `src/App.tsx` — preserved workshop screens, recorder and reviewed job forms.
- `src/services/api/apiClient.ts` — typed `/api/v1` client, CSRF, adapters and bounded request handling.
- `src/EstimateEditor.tsx`, `src/StaffPanel.tsx` — explicit server-backed estimate and staff forms.
- `tests/workshop.spec.ts` — browser workflow; run against a separate test database.
