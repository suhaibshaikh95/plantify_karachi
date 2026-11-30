"""
Plantify Karachi - training data generator, version 2.7 (same rules as backend/src/services/hybridEngine.js).

v2.7 changes (on top of v2.6):
  - pH ranges re-checked against sources for common Karachi species (reference/plant_ph_updates.csv,
    applied to reference/plants_master.csv with a ph_source column by scripts/apply_ph_updates_v27.py).
  - sub['ph'] is at least 0.8 for plants proven in Karachi (they evidently tolerate the local pH).
  - Plants with trait_confidence "low": score x 0.95 (estimated traits must not beat documented ones).
  - Shrubs are not a shade match (purpose_match = 0 for size_class shrub when purpose = shade).
  - top6 label = what the app shows: only suitable plants (score >= 70); plants that serve the purpose, one per
    genus; if fewer than 3 match, the best suitable plants for other purposes fill up to 6; if no plant is
    suitable, the best plants that passed the filters (never an empty list).
v2.6: size filter, sub['space'] 1.0/0.8, bonuses 2/2/1, one plant per genus, size features. Budget is NOT used.

Uses plants_master.csv (team species file + Karachi papers + EcoCrop) and sites_karachi_v2.csv
(SoilGrids points + weather + Shams 2019 towns). Labels come from the supervisor guide's rules:
Step 1 remove, Step 2 score out of 100.

Run: python generate_training_data_v27.py <dir with plants_master.csv and sites_karachi_v2.csv> <output dir>
"""
import sys, os
import numpy as np
import pandas as pd

IN, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(42)
SCENARIOS_PER_SITE = 25

plants = pd.read_csv(os.path.join(IN, 'plants_master.csv'))
plants = plants[plants.in_training == 1].reset_index(drop=True)
plants['do_not_plant_tags'] = plants['do_not_plant_tags'].fillna('')
SPACE_RANK = {'small': 0, 'medium': 1, 'large': 2}
PROVEN_PH_FLOOR, LOW_CONFIDENCE_FACTOR = 0.8, 0.95
SPACE_WORDS = {'small': 'a pot/balcony', 'medium': 'a small yard'}
size = pd.read_csv(os.path.join(IN, 'plant_size_classes.csv'))[['scientific_name', 'typical_height_m', 'size_class', 'min_space']]
plants = plants.merge(size, on='scientific_name', how='left')
assert plants.min_space.notna().all(), 'every plant needs a row in plant_size_classes.csv'
plants['min_space_rank'] = plants.min_space.map(SPACE_RANK)
sites = pd.read_csv(os.path.join(IN, 'sites_karachi_v2.csv'))
sites['town'] = sites['town'].fillna('')

# ---------------------------------------------------------------- user scenarios
# Salinity: the map value (ISRIC Global Soil Salinity Map 2016, 250 m) is the default for the site.
# The user's answers about visible salt signs can raise it, so the scenario salinity is drawn around the map value.
SALT_GIVEN_MAP = {0: [0.6, 0.3, 0.1], 1: [0.1, 0.6, 0.3], 2: [0.0, 0.2, 0.8]}
rows = []
for i, s in sites.iterrows():
    for k in range(SCENARIOS_PER_SITE):
        rows.append({'site_id': i, 'scenario_id': f'{i}-{k}',
                     'site_salinity': int(rng.choice([0, 1, 2], p=SALT_GIVEN_MAP[int(s.site_salinity_default)])),
                     'water_days': int(rng.integers(0, 8)),
                     'space': str(rng.choice(['small', 'medium', 'large'], p=[0.35, 0.4, 0.25])),
                     'care': str(rng.choice(['rarely', 'few_times_week', 'daily'], p=[0.35, 0.45, 0.2])),
                     'purpose': str(rng.choice(['any', 'shade', 'fruit', 'ornamental', 'carbon'], p=[0.3, 0.25, 0.2, 0.15, 0.1])),
                     'children_or_animals': int(rng.random() < 0.25)})
scen = pd.DataFrame(rows).merge(sites.reset_index().rename(columns={'index': 'site_id'}), on='site_id')

# ---------------------------------------------------------------- rule engine
W = {'salt': 22, 'water': 18, 'temp': 14,                       # from the supervisor guide
     'ph': 8, 'texture': 4, 'drainage': 4, 'fertility': 4, 'space': 8, 'care': 6, 'purpose': 8, 'pollution': 4}
assert sum(W.values()) == 100
BONUS_NATIVE, BONUS_GUIDE_GOOD, BONUS_PROVEN = 2, 2, 1   # v2.6: tie-breakers (were 5, 5, 3)
WATER_DAYS_NEEDED = {1: 1, 3: 3, 5: 7}       # water_need 1 low/weekly, 3 medium, 5 high/daily (days per week)
PH_MARGIN, T_MARGIN, UNKNOWN = 1.0, 3.0, 0.7

def known(*v):
    return all(pd.notna(x) for x in v)

def closeness(x, lo, hi, width):
    if not known(lo, hi): return UNKNOWN
    if lo <= x <= hi: return 1.0
    d = lo - x if x < lo else x - hi
    return max(0.0, 1 - d / width)

def band(x, olo, ohi, alo, ahi, margin):
    if not known(olo, ohi, alo, ahi): return UNKNOWN
    if olo <= x <= ohi: return 1.0
    if alo <= x <= ahi: return 0.7
    d = alo - x if x < alo else x - ahi
    return max(0.0, 0.7 * (1 - d / margin))

def yes(v):
    return pd.notna(v) and v == 1

def evaluate(s, p):
    # Step 1 - remove
    if p.do_not_plant == 1:
        return 'do_not_plant: ' + p.do_not_plant_tags, 0.0, {}, 0.0
    if s.children_or_animals and p.poisonous == 1:
        return 'poisonous: children or animals at the site', 0.0, {}, 0.0
    if s.site_salinity > p.salt_tolerance:
        return f'salinity: site class {s.site_salinity} > plant tolerance {int(p.salt_tolerance)}', 0.0, {}, 0.0
    if s.ph > p.ph_abs_max + PH_MARGIN or s.ph < p.ph_abs_min - PH_MARGIN:
        return f'pH: {s.ph} far outside {p.ph_abs_min}-{p.ph_abs_max}', 0.0, {}, 0.0
    if s.t_coldest_month < p.temp_abs_min - T_MARGIN or s.t_hottest_month > p.temp_abs_max + T_MARGIN:
        return (f'temperature: monthly {s.t_coldest_month:.1f}-{s.t_hottest_month:.1f} C far outside '
                f'{p.temp_abs_min}-{p.temp_abs_max}'), 0.0, {}, 0.0
    need = WATER_DAYS_NEEDED[int(p.water_need)]
    if s.water_days < need - 1 or (s.water_days == 0 and p.water_need > 1):
        return f'water: {s.water_days} day(s)/week, plant needs about {need}', 0.0, {}, 0.0
    if p.needs_large_space == 1 and s.space != 'large':
        return f'space: needs large root space, site is {s.space}', 0.0, {}, 0.0
    if SPACE_RANK[p.min_space] > SPACE_RANK[s.space]:
        return f'space: grows to about {p.typical_height_m:g} m, too big for {SPACE_WORDS[s.space]}', 0.0, {}, 0.0

    # Step 2 - score
    sub = {}
    sub['salt'] = 1.0 if p.salt_tolerance - s.site_salinity >= 1 else 0.7
    sub['water'] = min(1.0, s.water_days / need)
    sub['temp'] = (closeness(s.t_mean, p.temp_opt_min, p.temp_opt_max, 10) +
                   closeness(s.t_hottest_month, p.temp_opt_min, p.temp_opt_max, 10)) / 2
    sub['ph'] = band(s.ph, p.ph_opt_min, p.ph_opt_max, p.ph_abs_min, p.ph_abs_max, PH_MARGIN)
    if p.proven_in_karachi == 1:
        sub['ph'] = max(sub['ph'], PROVEN_PH_FLOOR)
    tex = p['soil_' + s.texture]
    sub['texture'] = UNKNOWN if pd.isna(tex) else (1.0 if tex == 1 else 0.3)
    dcol = {'poor': 'drainage_poor', 'well': 'drainage_well', 'excessive': 'drainage_excessive'}[s.drainage]
    sub['drainage'] = UNKNOWN if pd.isna(p[dcol]) else (1.0 if p[dcol] == 1 else 0.4)
    fcol = p['fertility_' + s.fertility]
    sub['fertility'] = UNKNOWN if pd.isna(fcol) else (1.0 if fcol == 1 else 0.5)
    if p.guide_recommendation == 'needs_good_soil_water' and s.fertility == 'low':
        sub['fertility'] = min(sub['fertility'], 0.4)
    sub['space'] = 0.8 if SPACE_RANK[p.min_space] < SPACE_RANK[s.space] else 1.0
    if pd.isna(p.low_maintenance):
        sub['care'] = UNKNOWN if s.care == 'rarely' else 1.0
    else:
        sub['care'] = 1.0 if (s.care != 'rarely' or p.low_maintenance == 1) else 0.3
    sub['purpose'] = 1.0 if (s.purpose == 'any' or p['purpose_' + s.purpose] == 1) else 0.2
    if s.industrial or s.site_type == 'dense_urban':
        if pd.isna(p.pollution_tolerance) and pd.isna(p.urban_heat_tolerant):
            sub['pollution'] = UNKNOWN
        else:
            sub['pollution'] = 1.0 if (yes(p.pollution_tolerance) or yes(p.urban_heat_tolerant)) else 0.4
    else:
        sub['pollution'] = 1.0
    if s.lst_zone_celsius == 3:                       # high urban-heat zone: favour heat-tolerant plants
        if pd.isna(p.urban_heat_tolerant):
            sub['pollution'] = min(sub['pollution'], UNKNOWN)
        elif p.urban_heat_tolerant != 1:
            sub['pollution'] = min(sub['pollution'], 0.5)
    score = sum(W[k] * sub[k] for k in W)
    score += BONUS_NATIVE * (1 if yes(p.native) else 0)
    score += BONUS_GUIDE_GOOD * (1 if p.guide_recommendation == 'good' else 0)
    score += BONUS_PROVEN * (1 if p.proven_in_karachi == 1 else 0)
    if str(p.trait_confidence).strip().lower() == 'low':
        score *= LOW_CONFIDENCE_FACTOR
    return '', round(min(100.0, score), 1), sub, round(score, 1)

# Palms are recognised by genus (the same list as the backend and frontend).
TOP_N = 6
MIN_SCORE, MIN_MATCHES = 70, 3

out = []
plist = [plants.iloc[i] for i in range(len(plants))]
for s in scen.itertuples(index=False):
    for p in plist:
        reason, score, sub, raw = evaluate(s, p)
        out.append({
            'scenario_id': s.scenario_id, 'site_id': s.site_id, 'area_name': s.area_name, 'town': s.town,
            'town_socioeconomic_class': s.town_socioeconomic_class, 'town_treeless_transect_pct': s.town_treeless_transect_pct,
            'site_type': s.site_type, 'industrial': s.industrial, 'lat': s.lat, 'lon': s.lon,
            'heat_temp_celsius': s.heat_temp_celsius, 'lst_zone_celsius': s.lst_zone_celsius,
            'ph': s.ph, 'clay_pct': s.clay_pct, 'sand_pct': s.sand_pct, 'ocd': s.ocd, 'bulk_density': s.bulk_density,
            'texture': s.texture, 'drainage': s.drainage, 'fertility': s.fertility,
            't_coldest_month': round(s.t_coldest_month, 2), 't_hottest_month': round(s.t_hottest_month, 2),
            't_mean': round(s.t_mean, 2), 'humidity': round(s.humidity, 1), 'wind': round(s.wind, 1),
            'site_salinity': s.site_salinity, 'site_salinity_default': s.site_salinity_default, 'water_days': s.water_days, 'space': s.space, 'care': s.care,
            'purpose': s.purpose, 'children_or_animals': s.children_or_animals,
            'scientific_name': p.scientific_name, 'common_name': p.common_name, 'trait_source': p.trait_source,
            'removed': int(reason != ''), 'removed_reason': reason, 'score': score, 'raw_score': raw,
            'purpose_match': int(not (s.purpose == 'shade' and p.size_class == 'shrub')
                                 and (s.purpose == 'any' or p['purpose_' + s.purpose] == 1)),
            'genus': p.scientific_name.split(' ')[0],
            'suitable': int(reason == '' and score >= 70),
            **{'sub_' + k: round(v, 2) for k, v in sub.items()},
        })
pairs = pd.DataFrame(out)
# top6 label: matching plants only (never padded), uncapped raw_score, scientific_name; one plant per genus
# (filled with the best skipped matching plants only when there are not enough genera); removed plants never.
pairs = pairs.sort_values(['scenario_id', 'removed', 'purpose_match', 'raw_score', 'scientific_name'],
                          ascending=[True, True, False, False, True], kind='mergesort')
def genus_pick(rows, n, seen=None):
    """Up to n row indices, one per genus; skipped rows fill in only if there are not enough genera."""
    seen = set() if seen is None else set(seen)
    picked, skipped = [], []
    for idx, gen in rows:
        if len(picked) < n and gen not in seen:
            picked.append(idx); seen.add(gen)
        else:
            skipped.append(idx)
    return picked + skipped[:max(0, n - len(picked))]

top6 = []
for _, g in pairs.groupby('scenario_id', sort=False):   # g is in ranking order (see sort above)
    ok = g[g.removed == 0]
    suitable = ok[ok.score >= MIN_SCORE]
    matching = suitable[suitable.purpose_match == 1]
    chosen = genus_pick(zip(matching.index, matching.genus), TOP_N)
    if len(matching) < MIN_MATCHES:
        others = suitable[suitable.purpose_match == 0]
        chosen += genus_pick(zip(others.index, others.genus), TOP_N - len(chosen), pairs.loc[chosen, 'genus'])
    if not chosen and len(ok):
        chosen = genus_pick(zip(ok.index, ok.genus), TOP_N)
    chosen = set(chosen)
    top6.extend((idx, int(idx in chosen)) for idx in g.index)
pairs['top6'] = pd.Series(dict(top6))
pairs['rank_in_scenario'] = pairs.groupby('scenario_id').cumcount() + 1
pairs = pairs.sort_index()
pairs.to_csv(os.path.join(OUT, 'training_pairs_v2_7.csv'), index=False)

print('plants used:', len(plants), '| sites:', len(sites), '| scenarios:', scen.shape[0], '| rows:', len(pairs))
print('removed share:', round(pairs.removed.mean(), 3), '| suitable share:', round(pairs.suitable.mean(), 3))
print(pairs[pairs.removed == 1].removed_reason.str.split(':').str[0].value_counts().to_string())
summary = pairs.groupby(['scientific_name', 'common_name']).agg(removed=('removed', 'mean'), score=('score', 'mean'),
                                                                top6=('top6', 'mean')).sort_values('top6', ascending=False).round(2)
print(summary.head(25).to_string())
