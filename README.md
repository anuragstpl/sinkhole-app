# Sinkhole City

An arcade game for Android and iOS. You're a hole in the ground in a toy town: drag
anywhere to move, and anything smaller than you tips in. Swallow people and lamp posts,
then scooters and cars, then buses, houses and finally the landmark in the middle of town,
before the clock runs out. Every town is a new layout (parks, houses, markets, car parks,
towers) with three star goals; coins from each round buy upgrades: a bigger start, a faster
hole, more time.

Every town is made from its number by the Rust core, which also scores rounds and keeps the
coins and upgrades.

Free, with ads from Google AdMob: a banner on menu screens only (never during a round), an
optional video to double a round's coins, and an occasional full-screen ad between rounds
(never in the first three, at most every third).

Built with [Tauri 2](https://tauri.app): a Rust core shared by Android and iOS, and a
TypeScript interface drawn in 3D with [three.js](https://threejs.org).

## Layout

| Path | What |
| --- | --- |
| `crates/sinkhole-core` | Towns (blocks, roads, traffic), values and sizes, growth steps, scoring, stars, coins, upgrades, progress (with tests) |
| `src-tauri` | One `core` command into the Rust rules, and the progress file |
| `src/world.ts` | The 3D town: the ground with the hole cut out by a shader, the hole's walls, things tipping in, the follow camera, an autopilot |
| `src/models.ts` | Low-poly models for everything in town (one instanced mesh per kind) |
| `src/screens.ts` | Title, the round, results, upgrades, towns, settings |
| `src/kit` | Shared game kit: ads (banner, rewarded, interstitial pacing), sound, screens, loop |
| `plugins/mobilekit` | Native side (Kotlin/Swift): AdMob, safe-area insets, system bars, rating prompt |
| `scripts/smoke` | Emulator smoke test and store screenshot run |

## Build

```sh
npm ci
cargo test --manifest-path crates/sinkhole-core/Cargo.toml
npm run tauri android build -- --debug --apk --target aarch64
```

## Privacy

See [PRIVACY.md](PRIVACY.md). No account, no permissions; progress stays on the phone.
