import json
import os

def flatten_json(y):
    out = {}

    def flatten(x, name=''):
        if type(x) is dict:
            for a in x:
                flatten(x[a], name + a + '.')
        elif type(x) is list:
            i = 0
            for a in x:
                flatten(a, name + str(i) + '.')
                i += 1
        else:
            out[name[:-1]] = x

    flatten(y)
    return out

files = {
    'en': 'i18n/messages/en.json',
    'id': 'i18n/messages/id.json',
    'ms': 'i18n/messages/ms.json',
    'pt-br': 'i18n/messages/pt-br.json',
    'zh': 'i18n/messages/zh.json'
}

keys_sets = {}
file_contents = {}

for lang, path in files.items():
    try:
        with open(path, 'r', encoding='utf-8') as f:
            data = json.load(f)
            flat = flatten_json(data)
            keys_sets[lang] = set(flat.keys())
            file_contents[lang] = flat
    except Exception as e:
        print(f"Error reading {path}: {e}")
        exit(1)

base_lang = 'en'
base_keys = keys_sets[base_lang]

print(f"Base language: {base_lang} ({len(base_keys)} keys)\n")

all_synced = True

for lang, keys in keys_sets.items():
    if lang == base_lang:
        continue

    print(f"Checking {lang} ({len(keys)} keys)...")
    
    missing = base_keys - keys
    extra = keys - base_keys

    if missing:
        all_synced = False
        print(f"  Missing {len(missing)} keys:")
        for k in sorted(missing):
            print(f"    - {k}")
    
    if extra:
        all_synced = False
        print(f"  Extra {len(extra)} keys (not in EN):")
        for k in sorted(extra):
            print(f"    - {k}")

    if not missing and not extra:
        print("  ✓ Perfectly synced with EN")
    
    print("")

if all_synced:
    print("ALL FILES ARE SYNCED!")
else:
    print("Found discrepancies.")
