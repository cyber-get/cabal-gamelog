# IDA Script 5: Reverse mapping - CSC_ command handlers → TRC codes
# Instead of searching for known TRC codes, we find the handler functions
# for key game commands and discover which TRC code each one writes.
#
# Approach:
#   1. For each target CSC_ command name, search for "OnCSC<Name>" debug string
#   2. Find xrefs TO that string (which handler functions reference it)
#   3. In each handler function, find mov esi/edx, <immediate> (TRC code pattern)
#   4. Output: command_name → [trc_codes]
#
# Save as C:\Temp\trc_export5.py and run in IDA via File > Script file (Alt+F7)
# Output: C:\Temp\trc_reverse_map.json

import idautils
import idaapi
import idc
import json

# ── Target commands to map (based on EP8 knowledge + IDA CSC_ list) ─────────
# We search for BOTH the CSC_ dispatch string and the OnCSC handler string
TARGET_COMMANDS = [
    # Item lifecycle
    "CSC_ITEMLOOTING",    # loot from ground
    "CSC_ITEMLOOTIN2",    # loot variant 2
    "CSC_ITEMLOOTIN3",    # loot variant 3
    "CSC_ITEMLOOTIN4",    # loot variant 4
    "CSC_ITEMDROPING",    # drop to ground
    "CSC_ITEMDROPUSR",    # drop from user
    "CSC_ITEMHOLDING",    # hold/acquire item
    "CSC_ITEMPUTTING",    # put item
    "CSC_ITEMEQUIPS0",    # equip item
    "CSC_ITEMUNEQUIP",    # unequip item
    "CSC_ITEMXEQUIPS",    # exchange equip
    "CSC_ITEMSELLING",    # sell to NPC
    "CSC_ITEMBUYINGS",    # buy from NPC
    "CSC_ITEMDISINTEGRATE",  # break item
    "CSC_ITEMMERGING",    # merge items
    "CSC_ITEMUSING00",    # use item
    "CSC_ITEMXCHANGE",    # exchange item
    "CSC_ITEM_DELETE",    # delete item
    "CSC_ITEM_ATTACH",    # attach item
    "CSC_ITEM_ALL_MERGE", # merge all items
    "CSC_ITEM_SHAPE_CHANGE",  # change shape
    "CSC_ITEM_GROUP_SEPARATE", # separate group
    "CSC_INVENTORY_ITEM_MULTI_MOVE",  # multi move
    "CSC_GROUP_LOOT",     # group loot
    "CSC_PRIVATE_GROUP_LOOT",  # private group loot
    "CSC_PARTYQUESTITEMLOOTING",  # party quest loot

    # Trade
    "CSC_TRADEOPNEVT",    # open trade
    "CSC_TRADEADDITM",    # add item to trade
    "CSC_TRADERMVITM",    # remove item from trade
    "CSC_TRADECLSEVT",    # close/confirm trade
    "CSC_TRADEADDALZ",    # add alz to trade

    # Warehouse
    "CSC_WAREHPUTTNG",    # put in warehouse
    "CSC_WAREHHOLDNG",    # hold from warehouse
    "CSC_WAREHSAVING",    # save warehouse
    "CSC_WAREHXCHNGE",    # exchange warehouse
    "CSC_WAREHOUSE_ITEM_ALL_MERGE",
    "CSC_WAREHOUSE_ITEM_MULTI_MOVE",

    # Personal Shop
    "CSC_PSHOPOPEN",
    "CSC_PSHOPCLOSE",
    "CSC_PSHOPBUY",
    "CSC_PSHOPSELL",

    # Agent Shop
    "CSC_ASHOP_BUYITEM",
    "CSC_ASHOP_SELLITEM",
    "CSC_ASHOP_CANCELSELL",

    # Mail
    "CSC_MAIL_SEND",
    "CSC_MAIL_RECEIVE_ITEM",
    "CSC_MAIL_RECEIVE_ALZ",
    "CSC_MAIL_RETURN",

    # Cash shop
    "CSC_USECASHITEM",
    "CSC_DESTROYCASHITEM",
    "CSC_QUERYCASHITEM",
    "CSC_CASH_INVENTORY_GET",
    "CSC_ITEMBUYINGS_CASH_SERVICE",

    # Combat / PvP
    "CSC_ATTCKTOMOBS",
    "CSC_ATTCKTOUSER",
    "CSC_ATTKBOSSMOB",

    # Craft
    "CSC_CRAFT_MAKING",
    "CSC_CRAFT_REQUEST",
    "CSC_CHAOSUPGRADE",
    "CSC_CHAOS_UPGRADE_SEAL",

    # Upgrade / Enchant
    "CSC_EQUIP_DIVINE_UPGRADE",
    "CSC_EQUIP_ENCHANTCORE",
    "CSC_EQUIP_LIMITCOREENCHANT",
    "CSC_EQUIP_UPGRADECOREENCHANT",
    "CSC_MERGE_ITEMEFFECT",

    # Premium
    "CSC_PREMIUMITEM_USING",
    "CSC_DELAYED_ITEM_USING_COMPLETE",
    "CSC_DELAYED_ITEM_USING_REQUEST",
    "CSC_SUBSCRIBE_ITEM_AUTO_RENEWAL_SET",

    # Service / Box
    "CSC_SERVICE_BENEFIT_BOX_GET_ITEM",
    "CSC_SPECAIL_GIFT_BOX_GET_ITEM",
    "CSC_SECRET_SHOP_ITEM_BUY",

    # Equipment
    "CSC_EQUIPMENT_LOCK",
    "CSC_TITLE_EQUIP",
    "CSC_TITLE_UNEQUIP",
    "CSC_CHANGESTYLE",

    # Collection
    "CSC_ITEM_COLLECTION_ITEM_REGISTER",
    "CSC_ITEM_COLLECTION_REWARD",
    "CSC_ITEM_COLLECTION_SEAL",

    # Dungeon / Instance
    "CSC_CHALLENGE_DUNGEON_NEXT_ROUND",
    "CSC_CHALLENGE_DUNGEON_REWARD",
    "CSC_CHALLENGE_DUNGEON_BUFF_SELECT",

    # Guild
    "CSC_GUILDEX_ITEM_PROCESS",

    # Party loot
    "CSC_PARTY_LOOTING_AUCTION_ACTION",
    "CSC_PARTY_LOOTING_DICE_ACTION",
]


def find_string_addr(target_str):
    """Find the address of a string in the binary."""
    results = []
    # Search in all string segments
    for s in idautils.Strings():
        if str(s) == target_str:
            results.append(s.ea)
    return results


def find_string_xrefs(str_addr):
    """Find all code locations that reference a string address."""
    xrefs = []
    for xref in idautils.DataRefsTo(str_addr):
        xrefs.append(xref)
    return xrefs


def get_func_trc_codes(func_start):
    """Scan a function for mov esi/edx, <immediate> instructions (TRC code pattern)."""
    func_end = idc.find_func_end(func_start)
    if func_end == idaapi.BADADDR:
        return []

    trc_codes = []
    ea = func_start
    while ea < func_end and ea != idaapi.BADADDR:
        mnem = idc.print_insn_mnem(ea)
        if mnem == 'mov':
            op0 = idc.print_operand(ea, 0)
            op1_type = idc.get_operand_type(ea, 1)
            if op0 in ('esi', 'edx') and op1_type == idc.o_imm:
                imm = idc.get_operand_value(ea, 1)
                # Filter to reasonable TRC code range (100 - 65535)
                if 100 <= imm <= 65535:
                    trc_codes.append({
                        "value": imm,
                        "addr": hex(ea),
                        "register": op0,
                        "disasm": idc.GetDisasm(ea)
                    })
        ea = idc.next_head(ea, func_end)

    return trc_codes


def get_func_strings(func_start, max_strings=20):
    """Get string references from a function."""
    func_end = idc.find_func_end(func_start)
    if func_end == idaapi.BADADDR:
        return []

    strings = []
    seen = set()
    ea = func_start
    while ea < func_end and ea != idaapi.BADADDR:
        for xref in idautils.DataRefsFrom(ea):
            s = idc.get_strlit_contents(xref)
            if s:
                try:
                    text = s.decode('utf-8', errors='replace')
                except:
                    text = str(s)
                if text not in seen and len(text) > 2:
                    seen.add(text)
                    strings.append(text)
                    if len(strings) >= max_strings:
                        return strings
        ea = idc.next_head(ea, func_end)

    return strings


# ── Main execution ──────────────────────────────────────────────────────────

print("=" * 70)
print("IDA Script 5: Reverse mapping CSC_ commands -> TRC codes")
print("=" * 70)

# Phase 1: Build string address cache for all target commands
print("\n[Phase 1] Finding command strings in binary...")
string_cache = {}  # str -> [addresses]
all_strings = {str(s): s.ea for s in idautils.Strings()}

for cmd in TARGET_COMMANDS:
    addrs = []
    # Search for exact command string
    if cmd in all_strings:
        addrs.append(all_strings[cmd])
    # Also search for "OnCSC..." variant (handler debug string)
    # CSC_ITEMLOOTING -> OnCSCItemLooting
    if cmd.startswith("CSC_"):
        handler_name = "OnCSC" + cmd[4:]  # exact case first
        if handler_name in all_strings:
            addrs.append(all_strings[handler_name])
        # Also try with common casing patterns
        # CSC_ITEMLOOTING -> OnCSCItemlooting
        parts = cmd[4:].split('_')
        camel = "OnCSC" + ''.join(p.capitalize() for p in parts)
        if camel in all_strings and all_strings[camel] not in addrs:
            addrs.append(all_strings[camel])

    if addrs:
        string_cache[cmd] = addrs
        print(f"  {cmd}: found at {[hex(a) for a in addrs]}")
    else:
        # Try substring search as fallback
        lower_cmd = cmd.lower()
        for s_text, s_ea in all_strings.items():
            if lower_cmd in s_text.lower() and len(s_text) < 80:
                if cmd not in string_cache:
                    string_cache[cmd] = []
                string_cache[cmd].append(s_ea)
                print(f"  {cmd}: partial match '{s_text}' at {hex(s_ea)}")
                break

print(f"\n  Found strings for {len(string_cache)}/{len(TARGET_COMMANDS)} commands")

# Phase 2: For each command string, find handler functions via xrefs
print("\n[Phase 2] Finding handler functions via xrefs...")

# We want to SKIP the big dispatch function (sub_8EDA80 = 0x8EDA80)
DISPATCH_FUNC = 0x8EDA80
DISPATCH_END = idc.find_func_end(DISPATCH_FUNC) if DISPATCH_FUNC else 0

results = {}

for cmd, str_addrs in string_cache.items():
    handler_funcs = set()

    for str_addr in str_addrs:
        for xref_addr in find_string_xrefs(str_addr):
            # Get the function containing this xref
            func_start = idc.get_func_attr(xref_addr, idc.FUNCATTR_START)
            if func_start == idaapi.BADADDR:
                continue
            # Skip the massive dispatch function
            if func_start == DISPATCH_FUNC:
                continue
            handler_funcs.add(func_start)

    if not handler_funcs:
        results[cmd] = {"handler_funcs": [], "trc_codes": [], "note": "no handler found (only in dispatch)"}
        continue

    cmd_trc_codes = []
    cmd_funcs = []

    for func_start in sorted(handler_funcs):
        func_name = idc.get_func_name(func_start) or hex(func_start)
        func_size = (idc.find_func_end(func_start) or func_start) - func_start
        trc_codes = get_func_trc_codes(func_start)
        func_strings = get_func_strings(func_start)

        cmd_funcs.append({
            "func_name": func_name,
            "func_addr": hex(func_start),
            "func_size": func_size,
            "strings": func_strings[:10]
        })

        for tc in trc_codes:
            tc["func_name"] = func_name
            cmd_trc_codes.append(tc)

    results[cmd] = {
        "handler_funcs": cmd_funcs,
        "trc_codes": cmd_trc_codes,
    }

    trc_vals = sorted(set(tc["value"] for tc in cmd_trc_codes))
    funcs_str = ', '.join(f["func_name"] for f in cmd_funcs)
    print(f"  {cmd}: funcs=[{funcs_str}] -> TRC {trc_vals}")

# Phase 3: Also do a BROAD scan - find ALL functions with mov esi, <imm>
# that are NOT in our known list, to discover unmapped TRC codes
print("\n[Phase 3] Broad scan for unknown TRC-writing functions...")

known_funcs = set()
for cmd_data in results.values():
    for f in cmd_data.get("handler_funcs", []):
        known_funcs.add(int(f["func_addr"], 16))

unknown_trc_funcs = []
scan_count = 0

for func_ea in idautils.Functions():
    if func_ea in known_funcs:
        continue
    if func_ea == DISPATCH_FUNC:
        continue

    scan_count += 1
    func_end = idc.find_func_end(func_ea)
    if func_end == idaapi.BADADDR:
        continue
    func_size = func_end - func_ea
    # Skip very large functions (likely dispatch/init) and tiny ones
    if func_size > 50000 or func_size < 50:
        continue

    # Quick scan: look for mov esi, <imm> in TRC range
    ea = func_ea
    trc_found = []
    while ea < func_end and ea != idaapi.BADADDR:
        mnem = idc.print_insn_mnem(ea)
        if mnem == 'mov':
            op0 = idc.print_operand(ea, 0)
            op1_type = idc.get_operand_type(ea, 1)
            if op0 == 'esi' and op1_type == idc.o_imm:
                imm = idc.get_operand_value(ea, 1)
                if 500 <= imm <= 65535:
                    trc_found.append(imm)
        ea = idc.next_head(ea, func_end)

    if trc_found:
        func_name = idc.get_func_name(func_ea) or hex(func_ea)
        func_strings = get_func_strings(func_ea, 5)
        unknown_trc_funcs.append({
            "func_name": func_name,
            "func_addr": hex(func_ea),
            "func_size": func_size,
            "trc_codes": sorted(set(trc_found)),
            "strings": func_strings
        })

print(f"  Scanned {scan_count} functions, found {len(unknown_trc_funcs)} with TRC-range mov esi")

# Save results
output = {
    "command_mapping": results,
    "unknown_trc_functions": unknown_trc_funcs
}

output_path = r"C:\Temp\trc_reverse_map.json"
with open(output_path, "w") as f:
    json.dump(output, f, indent=2)

print(f"\nExported to {output_path}")
print(f"  - {len(results)} commands mapped")
print(f"  - {len(unknown_trc_funcs)} unknown TRC functions found")
print("Done!")
