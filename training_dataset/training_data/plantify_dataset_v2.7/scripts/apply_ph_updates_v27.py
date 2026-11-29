"""
Plantify Karachi v2.7: write the checked pH ranges into reference/plants_master.csv and add a ph_source column.

reference/plant_ph_updates.csv (also backend/assets/data/plant_ph_updates.csv) lists every species whose pH range
was re-checked on 29 Nov 2026, with the old values, the new values and the source. Values were changed only
where a source gives a different numeric range; the other checked species keep their values. Species that were
not re-checked get ph_source "Not re-checked: ...". Run once:  python scripts/apply_ph_updates_v27.py reference
"""
import os, sys
import pandas as pd

REF = sys.argv[1]
master = pd.read_csv(os.path.join(REF, 'plants_master.csv'))
upd = pd.read_csv(os.path.join(REF, 'plant_ph_updates.csv'))
assert set(upd.scientific_name) <= set(master.scientific_name)
master['ph_source'] = 'Not re-checked: value from the team species file (mostly FAO EcoCrop)'
cols = ['ph_opt_min', 'ph_opt_max', 'ph_abs_min', 'ph_abs_max']
for r in upd.itertuples(index=False):
    m = master.scientific_name == r.scientific_name
    for c in cols:
        master.loc[m, c] = getattr(r, c)
    master.loc[m, 'ph_source'] = r.ph_source
master.to_csv(os.path.join(REF, 'plants_master.csv'), index=False)
print(f'updated {len(upd)} species ({int(upd.changed.sum())} with new values) in plants_master.csv')
