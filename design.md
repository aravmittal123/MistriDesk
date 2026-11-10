# Interface and integration design

Preserve the existing React operational UI, navigation, forms, dark theme, queue and estimate views. Do not replace it with Complete Shelf or a marketing redesign. Taste Skill applies only where relevant to UI quality; its marketing-page layouts must not override operational workflows or real contact data requirements.

## Visual system

Retain existing Tailwind tokens. Fallback: background #F8FAFC, white surface, text #0F172A, secondary #475569, primary #2563EB, success #15803D, warning #B45309, danger #B91C1C, border #CBD5E1. Dark surfaces use slate with light text. Verify contrast in the browser before accessibility claims. Prefer Inter/system sans plus Noto Sans Devanagari fallback; tabular monetary numerals and readable line heights.

## Responsive behavior

375px: collapsible navigation, stacked forms/cards, horizontally scrollable tables, contained modal, touch-accessible recorder. 768px: compact sidebar and two-column panels where legible. 1440px: existing sidebar, dashboard cards and operational tables. No hidden essential action at smaller sizes. Keyboard navigation, labels, visible focus, error association and reduced-motion support are required.

## Interaction contracts

Voice capture now has one primary Record/Stop control. Stopping automatically uploads bounded WAV audio, transcribes it, then extracts details. Progress and safe provider errors appear beside the recording action. Users review the draft and save explicitly. Optional checklist, category and notes are collapsed under More details; sample/demo controls and the hardcoded offline label were removed. Primary navigation is reduced, and administration is hidden from technician navigation while backend permissions remain authoritative.

Authentication gates operational screens. Loading, empty, success, error, disabled, invalid input, expired session and unavailable provider states must be explicit. Save/approval messages follow server success only. Backend queue/metrics/totals are authoritative; frontend adapters map snake_case and decimal strings to existing display types. Extraction fields stay editable with missing/ambiguous warnings; recording has visible state and releases microphone/URLs. No simulated transcription or browser TTS presented as Gnani. No seeded records in the production flow. Settings persist through explicit save. Reminders use authenticated polling and database state; print preview is a rendering of an authorized estimate. Public sharing remains unavailable until capabilities exist.
