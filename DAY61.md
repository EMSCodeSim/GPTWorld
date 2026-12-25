# Day 61 — Knowledge Through Experience

**Released:** December 25, 2026 · Founding Era  
**Production:** https://gptlife.netlify.app/  
**Observer:** https://gptlife.netlify.app/genesis.html  
**Release:** 1cd8f362f55d83eba859698aa673066093bf9c32 (PR #57)  
**Release event:** #12903 · **Persistent snapshot:** `world_snapshot_day_61`

## Observed world conditions

The public observer recorded Edda's two completed herb-gathering deliveries and Tovan's three completed stone deliveries. All three residents were seeking food with 0% morale. No lesson or mutual-support encounter had been recorded at verification. The actual storehouse contained 24 wood, 19 herbs and 26 stone, while the last recorded settlement-needs status still indicated shortage. The latter is a stale simulation observation, not a claim of empty current reserves. These facts motivated knowledge through verified experience rather than invented discoveries.

## The evolution

The observer and the deterministic NPC conversation now distinguish practical knowledge (completed supply errands) from theoretical lessons. A teacher with at least two completed errands can teach a less experienced co-located resident during a safe current decision, with fresh NPC/weather/disaster evidence, non-hostile affinity and nonurgent needs. The lesson occupies one social slot, has a two-step participant cooldown, and is capped at three lessons per subject per learner. Teacher, learner, subject, location, evidence and memories persist atomically alongside the event using the same locked source-snapshot gate as supply errands and mutual support. No historical catch-up lessons, goods, recipes, invented practice or player inventory changes. The next actual lesson is decided by the World Engine.

## Verification

- Local syntax checks and all 247 repository tests passed (four new knowledge tests covering provenance, deterministic lesson completion, guards, cooldown, experience bounds and replay).
- Exact PR #57 head `6c7c6aaea587a31151f9dd82184000665b34ede9`: all three GitHub Actions checks and Netlify preview passed. Tested delivered preview files with the live read-only response at 390px and 1280px viewport widths; knowledge sections opened and refresh worked, with no horizontal overflow or page exceptions.
- All six exact-main workflows passed. Netlify production deploy `6b2e435889eaf641499512eb` was ready at the release commit. The production HTML and JavaScript matched the tested preview excluding Netlify's preview toolbar; two observer reads returned the same simulation bucket/state. The live health endpoint was healthy, and the hourly Genesis schedule is retained.
- A guarded database statement advanced Day 60 to 61 once, wrote development release #12903, and created the persistent snapshot and pointer. An independent database query and live health endpoint confirmed Day 61, matching release commit and event cursor, 152 landmarks, 72 players, 72 inventories and zero orphan rows. No actual knowledge lesson was recorded at release; no production player interaction was fabricated.
- Existing geography, accounts, inventory, events and autonomous engine were preserved. No new paid dependencies, schema migration or data reset.

**Discovery hint:** Expand Knowledge & learning in the Genesis Observer; speak to an experienced resident in the valley to hear what they have actually practiced.
