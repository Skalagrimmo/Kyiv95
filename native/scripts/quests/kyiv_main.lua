-- KYIV-95 Main Narrative Quests & Branching Dialogues (Lua 5.4)
-- Grounded in Neo-Kyiv CorpSec industrial sectors: Server_7, Toxic Vats, Checkpoint, Skybridge.

QUESTS = {
    {
        id = "server_7_breach",
        title = "Breach Server_7 Telemetry Core",
        faction = "kyiv_resistance",
        completionXp = 220,
        stages = {
            { stage = 1, description = "Infiltrate CorpSec Checkpoint on FLR 03." },
            { stage = 2, description = "Decrypt SERVER_7 // ERROR terminal or bribe Chief Engineer." },
            { stage = 3, description = "Extract Skybridge Red Clearance Card from the Vault." }
        }
    },
    {
        id = "toxic_vat_purge",
        title = "Purge Toxic Sector Vats",
        faction = "kyiv_resistance",
        completionXp = 180,
        stages = {
            { stage = 1, description = "Survive FLR 02 chemical spill and neutralize Mutant Workers." },
            { stage = 2, description = "Seal pressurized bio-valves near the Health Station." }
        }
    }
}

DIALOGUES = {
    corpsec_terminal = {
        {
            id = "root",
            speaker = "SERVER_7 // CORPSEC TERMINAL",
            text = "DANGER // HIGH VOLTAGE. SERVER_7 // ERROR. Enter authorization or override sequence.",
            choices = {
                {
                    label = "[Netrunning 3] Inject Resistance rootkit and dump Red Keycard code",
                    next = "override_success",
                    requires = { skill = "Netrunning", rank = 3 },
                    grantQuest = "server_7_breach",
                    advanceStage = 2,
                    giveItem = "keycard_red",
                    factionDelta = 15,
                    xp = 90
                },
                {
                    label = "[Blue Keycard] Authenticate standard CorpSec maintenance badge",
                    next = "badge_access",
                    requires = { item = "keycard_blue" },
                    grantQuest = "server_7_breach",
                    advanceStage = 2,
                    xp = 45
                },
                {
                    label = "Read diagnostic log and disconnect",
                    next = "",
                    grantQuest = "server_7_breach",
                    advanceStage = 1,
                    xp = 15
                }
            }
        },
        {
            id = "override_success",
            speaker = "SERVER_7 // CORPSEC TERMINAL",
            text = "OVERRIDE ACCEPTED. Skybridge Red Clearance Card dispensed. CorpSec turrets routed to standby.",
            choices = {
                {
                    label = "Retrieve keycard and close terminal",
                    next = ""
                }
            }
        },
        {
            id = "badge_access",
            speaker = "SERVER_7 // CORPSEC TERMINAL",
            text = "MAINTENANCE LOG UNLOCKED. Toxic vat valve pressure critical on FLR 02.",
            choices = {
                {
                    label = "Log Toxic Vat Purge coordinates",
                    next = "",
                    grantQuest = "toxic_vat_purge",
                    advanceStage = 1
                }
            }
        }
    },
    sector_technician = {
        {
            id = "intro",
            speaker = "Taras (79-ODSHBr Salvage Engineer)",
            text = "CorpSec locked the freight elevator on FLR 04. Watch your BioResistance near the chemical vats.",
            choices = {
                {
                    label = "[Engineering 2] Trade salvage telemetry for an Arc Capacitor blueprint",
                    next = "gear_tip",
                    requires = { skill = "Engineering", rank = 2 },
                    giveItem = "mat_capacitor",
                    xp = 40
                },
                {
                    label = "Ask about the RG-95 Railgun prototype",
                    next = "railgun_info"
                }
            }
        },
        {
            id = "gear_tip",
            speaker = "Taras (79-ODSHBr Salvage Engineer)",
            text = "Take this High-Voltage Capacitor. Slot it onto an M16 or RG-95 to punch straight through CorpSec armor.",
            choices = {
                { label = "Back to the tunnels", next = "" }
            }
        },
        {
            id = "railgun_info",
            speaker = "Taras (79-ODSHBr Salvage Engineer)",
            text = "UAC Industrial left an RG-95 chassis in the FLR 03 Armory Vault. Keep a Yellow Keycard handy.",
            choices = {
                { label = "Understood", next = "" }
            }
        }
    }
}
