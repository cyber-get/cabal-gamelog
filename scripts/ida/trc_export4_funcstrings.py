# IDA Script 4: Map TRC-code functions to their string references
# For each function that contains a "mov esi/edx, <TRC_CODE>" instruction,
# find all string references within that function to identify the command name.
#
# Save as C:\Temp\trc_export4.py and run in IDA via File > Script file (Alt+F7)
# Output: C:\Temp\trc_funcmap.json

import idautils
import idaapi
import idc
import json

# Target functions: address -> list of TRC codes found in that function
# These come from trc_coderef.json analysis (mov esi/edx instructions)
TARGET_FUNCS = {
    0x728E10: [5149],           # item hold/acquire
    0x85AA50: [51249, 12799, 12800],  # item use / multi-TRC
    0x757CF0: [5194],           # item transfer
    0x856440: [51250],          # item related
    0x5E13D0: [51284],          # item related
    0x710660: [5103],           # item (multi-ref)
    0x711080: [5103],           # item (multi-ref)
    0x7151C0: [5103],           # item
    0x73F570: [5103],           # item
    0x742C80: [5103],           # item
    0x778F40: [5103],           # item
    0x779CB0: [5103],           # item
    0x77AAB0: [5103],           # item
    0x784580: [5103],           # item
    0x78E830: [5103],           # item
    0x78ED70: [5103],           # item
    0x7F3870: [5103],           # item
    0x83D920: [5103],           # item
    0x840D20: [5103],           # item
    0x849430: [5103],           # item
    0x84CD10: [5103],           # item
    0xA627B0: [5103],           # item
    0xA7AAA0: [5103],           # item
    0xA7D090: [5103],           # item
    0xA7D920: [5103],           # item
    0x5DD6F0: [1001, 1002],     # login
    0x832B40: [9105],           # security/session
    0x6E1C60: [12768],          # player event
    0x6E78B0: [12768],          # player event
    0x7A2D50: [10940],          # player event
    0x764710: [12885],          # player event
    0xA4ED00: [4119],           # system
    0x609E70: [1002, 1013],     # login/system
    0x8EDA80: [501, 502, 1001, 1002, 1008, 1011, 1013, 1016],  # multi-purpose dispatch
}

results = {}

for func_start, trc_codes in TARGET_FUNCS.items():
    func_end = idc.find_func_end(func_start)
    if func_end == idaapi.BADADDR:
        results[hex(func_start)] = {
            "trc_codes": trc_codes,
            "error": "function not found",
            "strings": []
        }
        continue

    func_name = idc.get_func_name(func_start) or hex(func_start)
    strings_found = []

    # Iterate through all instructions in the function
    ea = func_start
    while ea < func_end and ea != idaapi.BADADDR:
        # Check each operand for string references
        for op_idx in range(2):
            op_type = idc.get_operand_type(ea, op_idx)
            # Memory reference or immediate with data ref
            if op_type in (idc.o_mem, idc.o_imm, idc.o_displ):
                op_val = idc.get_operand_value(ea, op_idx)
                if op_val and op_val != idaapi.BADADDR:
                    # Try to get string at that address
                    s = idc.get_strlit_contents(op_val)
                    if s:
                        try:
                            text = s.decode('utf-8', errors='replace')
                        except:
                            text = str(s)
                        strings_found.append({
                            "addr": hex(ea),
                            "ref_addr": hex(op_val),
                            "text": text,
                            "disasm": idc.GetDisasm(ea)
                        })

            # Also check data xrefs from this instruction

        ea = idc.next_head(ea, func_end)

    # Also get all data references FROM this function (xrefs)
    xref_strings = []
    ea = func_start
    while ea < func_end and ea != idaapi.BADADDR:
        for xref in idautils.DataRefsFrom(ea):
            s = idc.get_strlit_contents(xref)
            if s:
                try:
                    text = s.decode('utf-8', errors='replace')
                except:
                    text = str(s)
                xref_strings.append({
                    "from_addr": hex(ea),
                    "string_addr": hex(xref),
                    "text": text
                })
        ea = idc.next_head(ea, func_end)

    # Deduplicate strings
    seen = set()
    unique_strings = []
    for s in strings_found + [{"addr": x["from_addr"], "ref_addr": x["string_addr"], "text": x["text"], "disasm": ""} for x in xref_strings]:
        key = s["text"]
        if key not in seen:
            seen.add(key)
            unique_strings.append(s)

    results[hex(func_start)] = {
        "func_name": func_name,
        "trc_codes": trc_codes,
        "func_size": func_end - func_start,
        "string_count": len(unique_strings),
        "strings": unique_strings
    }

    print(f"  {func_name} (TRC {trc_codes}): {len(unique_strings)} strings")

# Save results
output_path = r"C:\Temp\trc_funcmap.json"
with open(output_path, "w") as f:
    json.dump(results, f, indent=2)

print(f"\nExported {len(results)} functions to {output_path}")
