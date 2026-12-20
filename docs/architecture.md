# Rail Architect V2.0

台灣首發，目標 35–60 MB。完整高鐵、台鐵、捷運、輕軌、機場、觀光與貨運鐵路。

## Architecture
- Country-independent simulation core: graph routing, timetables, dispatch, demand, economy.
- Versioned country packs: geography, terrain, population, infrastructure, vehicles, currency, locale, scenarios and attribution. Japan and other countries must be addable without rewriting core.
- Responsive 2D and procedural 3D rendering, Web Workers, IndexedDB, offline PWA.
- Sandbox, economy, existing-network and observation modes.

## Acceptance
Validate data licensing, network connectivity, transfer routing, capacity, saves, offline operation, mobile performance and compressed size. Distinguish existing and hypothetical infrastructure. No secrets or bulk public tile downloads. Validate a synthetic second-country pack. V2.0 release only after tests pass.

Status: architecture specification only; implementation pending.
