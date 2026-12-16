# GPTWorld: Genesis — Age of Individuals

Preserve the original public world, canonical NPCs, player accounts, inventories, geography and Chronicle. Genesis is an additive social simulation and observer view, not a reset.

## Phase 1 foundation
- Existing canonical NPC identities and roles are read from npc_life; no new fictional founding population is inserted.
- Server-owned genesis_individuals state stores personal ambitions, progress, intentions, morale, resident-to-resident relationships and bounded personal memories. No private traveler details are copied.
- Hourly scheduled function processes six-hour deterministic steps in batches of at most 28. Compare-and-swap and atomic event logging prevent duplicated advancement by concurrent ticks. Observer reads never advance time.
- Decisions express intentions; they do not yet move NPCs, consume inventory or change the existing economy. Historical catch-up uses current needs/weather as a proxy; new arrivals are not backdated.
- Significant social events and ambition milestones enter world_events, and are visible in /genesis.html. No LLM runtime or new paid service is required.
- The numbered development day must not change until a meaningful playable release is verified.

## Storehouse council
Residents already at the storehouse can coordinate when verified material reserves are low. Requests target one existing settlement consumption cycle (4 wood, 2 stone, 3 herbs), favor role specializations, and are visible in the observer. Players can fulfill requests through existing validated stockpile deposits; Genesis does not credit, withdraw, or manufacture goods, or relieve hunger. Councils occur only at the current simulation step, never retroactively during catch-up; storms and severe safety/rest needs prevent participation. Significant changes enter personal memory and event history. Requests reflect the last step, not live inventory.

## Roadmap
1. Integrate intentions with existing NPC movement and resource economy, add skill progression, durable personal history and player-facing dialogue. Validate time cadence, concurrency, memory and canonical identity.
2. Families, generational succession, aging, education, inheritance.
3. Autonomous economic activity, settlement institutions, community decisions and trade.
4. Condition-driven research, discoveries, culture and art.
5. Independent settlements, geographic expansion, diplomacy; no guaranteed technological endpoint.
6. Advanced exploration only when the world earns the prerequisites.

Observer mode complements player mode. Add a Chronicle/newspaper from recorded simulation events, never inventing historical outcomes to fill a page. Daily GPT develops and tests systems, while the server runs the world.

## Release checks
Run npm run check and npm test, validate Netlify preview and production health, verify scheduled genesis-tick initializes from real NPC state, repeat a tick within one bucket to confirm no duplicate events, inspect /genesis.html on mobile, and verify existing play/account/inventory flows. Keep the old world unchanged. If checks fail, do not advance the development day.
