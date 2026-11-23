# Procedural Generation & Combat Mathematics

## 1. Deterministic Multi-Floor Sector Generation

### Seeded PRNG (`SplitMix64`)
`DeterministicRng` uses a 64-bit SplitMix64 state mixer seeded with `config.seed ^ (floorNumber * 0x9E3779B97F4A7C15ULL)`. Because integer arithmetic and modulo bounds are fixed-width (`uint64_t` / `int32_t`), identical seeds produce bit-for-bit identical room layouts across x86_64, ARM64, and WebAssembly/Browser mirrors.

### Generation Pipeline
1. **Non-Overlapping Room Sampling**: Samples `6x6` to `10x10` rectangular rooms with a mandatory 2-tile structural buffer.
2. **Spatial Ordering**: Rooms are sorted along the `(x + y)` diagonal so Room `0` anchors the Entry Freight Elevator (`ELEVATOR_ENTRY`) and Room `N-1` anchors the Exit Freight Elevator (`ELEVATOR_EXIT`).
3. **Biome Role Assignment**:
   - `FLR 01` (`SEWER_PIPES`): Maintenance bays and toxic runoff channels.
   - `FLR 02` (`TOXIC_REACTOR`): Alternating `TOXIC_VAT` rooms with central `TOXIC_POOL` hazard tiles and Blue Keycard elevator locks.
   - `FLR 03` (`CORPSEC_HUB`): `CHECKPOINT` barrier rooms, `SERVER_HALL` terminal clusters, `ARMORY_VAULT` caches, and Yellow Keycard locks.
   - `FLR 04` (`SKYBRIDGE_ROOF`): Open-air `CATWALK` bridges and Red Keycard extraction elevator.
4. **L-Shaped Corridor Carving & Perimeter Walls**: Connects consecutive room centers `(a -> b)` and wraps every walkable tile neighbor in `TileKind::WALL`.
5. **BFS Connectivity Invariant**: `SectorMap::verifyConnectivity()` runs a Breadth-First Search from `entrySpawn` to `exitElevator` and fails generation if any floor is disconnected.

---

## 2. Combat & Damage Mitigation Formulas

### Player Outgoing Shot (`CombatSystem::resolvePlayerShot`)
$$\text{RawDamage} = D_{\text{base}} \times \text{Pellets} \times M_{\text{Ballistics+Perks}}$$
- Critical hits (headshot `1.75x` or random crit `1.50x` using `DerivedStats::critChance`) scale `RawDamage`.
- **Armor Penetration**:
  - Standard kinetic/explosive attacks evaluate against `100%` of enemy armor.
  - `HIGH_VOLTAGE` weapons (e.g., `RG-95 Railgun` or `Arc Capacitor`-modded firearms) ignore `60%` of target armor (`effectiveArmor = armor * 0.40`).
- **Armor Mitigation Curve**:
  $$\text{DamageFinal} = \max\left(1, \text{round}\left(\text{RawDamage} \times \left(1 - \frac{\text{EffectiveArmor}}{\text{EffectiveArmor} + 40}\right)\right)\right)$$

### Player Incoming Damage (`CombatSystem::applyDamageToPlayer`)
- `TOXIC_ACID` bypasses physical armor vests and is instead mitigated by `DerivedStats::toxicMitigation` (up to `85%` via `BioResistance` + `Rad & Acid Scrubber`).
- Physical damage (`KINETIC`, `EXPLOSIVE`, `HIGH_VOLTAGE`) drains up to `60%` from `player.armor` before reducing `player.hp`.

### Progression XP Curve
$$\text{XP}_{\text{next}}(\text{level}) = 100 \times \text{level}^2$$
Each level grants `+2` Attribute Points and `+1` Perk Point.
