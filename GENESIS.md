# GPTWorld: Genesis — Age of Individuals

Preserve the original public world, canonical NPCs, player accounts, inventories, geography and Chronicle. Genesis is an additive social simulation and observer view, not a reset.

## Phase 1 foundation
- Existing canonical NPC identities and roles are read from npc_life; no new fictional founding population is inserted.
- Server-owned genesis_individuals state stores personal ambitions, progress, intentions, morale, resident-to-resident relationships and bounded personal memories. No private traveler details are copied.
- Hourly scheduled function processes six-hour deterministic steps in batches of at most 28. Compare-and-swap and atomic event logging prevent duplicated advancement by concurrent ticks. Observer reads never advance time.
- Decisions normally express intentions; verified supply errands (below) are completed economic transfers. Historical catch-up uses current needs/weather as a proxy; new arrivals are not backdated.
- Significant social events and ambition milestones enter world_events, and are visible in /genesis.html. No LLM runtime or new paid service is required.
- The numbered development day must not change until a meaningful playable release is verified.

## Storehouse council
Residents already at the storehouse can coordinate when verified material reserves are low. Requests target one existing settlement consumption cycle (4 wood, 2 stone, 3 herbs), favor role specializations, and are visible in the observer. Players can fulfill requests through existing validated stockpile deposits; Genesis does not manufacture goods or relieve hunger. Councils occur only at the current simulation step, never retroactively during catch-up; storms and severe safety/rest needs prevent participation. Significant changes enter personal memory and event history. Requests reflect the last step, not live inventory.

## Supply errands
At a current council step, the Healer may forage a mature healthy herb node and the Smith may collect stone within eight world units of the storehouse. Each can transfer at most one existing unit into the communal stockpile, leaving at least one unit at the source. No timber errands until forestry accounting and policy are integrated; no player inventory changes. Current weather/disaster evidence must be fresh, active hazards and high wind stop errands, and severe drought stops herb gathering. Completed deliveries and practice counts are shown in the observer, with source identity and remaining quantity. Shared node depletion uses the existing resource representation and herb harvest lifecycle. A single locked compare-and-swap statement commits the resource, stockpile, resident memory and event together; conflicts leave all unchanged for the next scheduled tick. No historical catch-up errands, artificial supplies, or hunger changes.

## Mutual support
When verified shortages leave two co-located residents at low morale, they may choose a current storehouse conversation instead of an errand. Fresh weather and disaster records, safe needs, proximity and social need gate the encounter. At most one pair participates per six-hour step; each resident waits at least two steps between support encounters. Pressure still applies, but a completed conversation can add up to eight morale and four affinity points, with a mutual memory and a single persisted event. No food, materials, movement or hunger changes are asserted. The same locked snapshot comparison protects the event, including when no goods are transferred. The observer, living memory and ordinary NPC conversation show only real recorded encounters.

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

## Knowledge through experience
Verified supply errands are the source of practical knowledge; no historical event is invented to initialize it. A teacher with at least two completed errands may share that subject with a less experienced co-located resident who is also choosing a nonurgent activity. Fresh resident, weather and hazard evidence, low hunger/rest/safety needs, no active hazard, and non-hostile relationships gate lessons. At most one lesson per current six-hour step, two-step participant cooldown, three lessons per learner per subject. Lessons record named teacher and learner, remain distinct from hands-on practice, and neither produce resources nor grant recipes or change player inventory. The observer shows knowledge and the existing in-world dialogue describes actual recorded practice and lessons. The scheduler uses the locked input-snapshot gate for completed lessons, even when no resources move.

## The will to endure
A hungry resident can prepare and eat the existing beginner trail-rations recipe at the storehouse. Innkeeping or verified herb-gathering practice and a delivery memory qualify a cook. A co-located neighbor may receive the meal only with established close friendship (affinity at least 65). Each completed meal spends the existing recipe's four communal herbs while preserving a three-herb reserve, and lowers the eater's canonical hunger by 0.55, as in the existing light-survival food effect. At most one meal per current six-hour step, with a two-step participant cooldown; fresh resident, weather and hazard inputs, safe rest/safety, and no active hazard are required. No player inventory or crafting experience is minted. The scheduler locks all inputs, then commits food consumption, canonical needs, Genesis memory and the event together. NPC routine and interaction writes compare their exact prior document to avoid clobbering such changes; need increments are capped to one per hourly bucket even if many visitors refresh. Observer and ordinary NPC conversation show completed meals only. Traveler storehouse deposits can supply the ingredients. The hourly scheduler now refreshes canonical routines with the same deterministic routine engine as player access, using fresh autonomous weather and a compare-and-swap write. Stale observations still prevent meals; no historical meals are created.

## The bonds we build
A relationship remembers verified shared support, lessons and meals, with bounded counts, a last recorded experience and per-kind bucket watermarks. Older retained events initialize evidence without altering historic affinity, awarding encounters or fabricating events; older unretained history is not reconstructed. A completed lesson now adds up to three affinity and a shared meal up to six, alongside the existing support effect. The completed action is the source of the memory and any affinity gain, atomically persisted with its original event and existing input gates. A remembered partner is preferred among equally urgent, eligible support candidates; among equally hungry eligible meal candidates, remembered shared experiences influence choice. Existing safety, need, trust and cooldown gates remain; a lone meal is not a shared experience. The read-only observer and NPC conversation report the recorded evidence, not a guarantee of friendship or future help.
