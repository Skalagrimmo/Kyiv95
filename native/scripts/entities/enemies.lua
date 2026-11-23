-- KYIV-95 Enemy Archetypes & AI Telegraph Profiles (Lua 5.4)

ENEMIES = {
    {
        id = "sewer_rat",
        name = "Mutant Sewer Stalker",
        maxHp = 35,
        armor = 0,
        baseDamage = 8,
        damageType = "TOXIC_ACID",
        windupSeconds = 0.30,
        attackRange = 3.5,
        xpReward = 25,
        lootItemId = "mat_scrap"
    },
    {
        id = "toxic_worker",
        name = "Toxic Hard-Hat Mutant",
        maxHp = 85,
        armor = 15,
        baseDamage = 18,
        damageType = "TOXIC_ACID",
        windupSeconds = 0.55,
        attackRange = 6.0,
        xpReward = 65,
        lootItemId = "consumable_stim"
    },
    {
        id = "corpsec_trooper",
        name = "CorpSec Armored Trooper",
        maxHp = 110,
        armor = 40,
        baseDamage = 16,
        damageType = "KINETIC",
        windupSeconds = 0.40,
        attackRange = 18.0,
        xpReward = 90,
        lootItemId = "mat_polymer"
    },
    {
        id = "heavy_mech",
        name = "CorpSec Heavy Minigun Mech",
        maxHp = 240,
        armor = 90,
        baseDamage = 28,
        damageType = "KINETIC",
        windupSeconds = 0.70,
        attackRange = 22.0,
        xpReward = 210,
        lootItemId = "mat_capacitor"
    }
}
