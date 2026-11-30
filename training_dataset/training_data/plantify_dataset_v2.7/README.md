# Plantify Karachi clean dataset (v2.7)

## v2.7 change: pH data, estimated traits, shrubs, never-empty top 6
- Problem found (29 Nov 2026, 89,856 backend runs): cards showed the model probability as the score (many 0s), 16% of runs returned no plant, Neem was in only 8% of shade lists (pH sub-score 0.21 at pH 8.2), and shrubs counted as shade.
- pH ranges re-checked against sources: see `PH_CHECK_v27.md` (3 species changed: Neem, Tropical almond, Tamarind; 8 confirmed). `reference/plants_master.csv` has a new `ph_source` column.
- Rules (same as backend `hybridEngine.js`): pH sub-score ≥ 0.8 for plants proven in Karachi; score × 0.95 for trait_confidence "low"; shrubs are not a shade match.
- `top6` label = what the app shows: suitable plants only (score ≥ 70); plants that serve the purpose, one per genus; fewer than 3 → suitable plants for other purposes fill up to 6; none suitable → best eligible plants. Checked: 400 scenarios give the same top 6 as the backend (rule ranking), and 20,000 rows the same removals and scores.
- Results on 21 unseen test sites: XGBoost accuracy 0.9944, F1 0.958, ROC-AUC 0.9994; Random Forest accuracy 0.9893, F1 0.915, ROC-AUC 0.9979.
- Regenerate: `python scripts/apply_ph_updates_v27.py reference` (once), `python scripts/generate_training_data_v27.py reference <tmp>`, copy `reference/plants_master.csv`, `reference/sites_karachi_v2.csv` and `reference/plant_size_classes.csv` into `<tmp>`, then `python scripts/make_clean_dataset_v27.py <tmp> .`; train with `python train.py` from the repository root.


## v2.6 change: size, smaller bonuses, one plant per genus
- Problem found (29 Nov 2026, 112,320 backend runs): 45 of 81 allowed plants never reached the top 6, space barely changed the list (10%), and pots got large trees. The bonuses (+5/+5/+3) decided the order among good plants, and plants had no size data.
- `reference/plant_size_classes.csv` (typical height, size class, min_space) is merged into the plants. New Step 1 filter: removed if min_space is bigger than the user's space. `sub_space` = 1.0 if min_space equals the space, 0.8 if the plant is smaller than the space allows.
- Bonuses: native +2, guide good +2, proven in Karachi +1.
- `top6`: only plants that serve the purpose (never padded: a scenario can have fewer than 6), ordered by raw_score, scientific_name; at most one plant per genus (filled from skipped matching plants only if there are not enough genera). The v2.5 "max 2 palms" rule is removed.
- New model features: `typical_height_m`, `min_space_rank` (68 columns). Budget is not used.
- Checked against the backend: 20,000 sampled rows give the same removals and raw scores as hybridEngine.js.
- Results on 21 unseen test sites: XGBoost accuracy 0.9959, F1 0.965, ROC-AUC 0.9996; Random Forest accuracy 0.9919, F1 0.928, ROC-AUC 0.9984.
- Regenerate: `python scripts/generate_training_data_v26.py reference <tmp>`, copy `reference/plants_master.csv`, `reference/sites_karachi_v2.csv` and `reference/plant_size_classes.csv` into `<tmp>`, then `python scripts/make_clean_dataset_v26.py <tmp> .`; train with `python train.py` from the repository root.


## v2.5 change: the model learns to rank (new `top6` target)
- Problem found (29 Nov 2026, 22,464 backend runs): the v2.4 model was trained on `suitable` (score >= 70). Almost every eligible plant is suitable, so its probability was ~1.0 for all of them and it could not rank; the score cap at 100 and list-order tie-breaks meant the same plants won (date palm in 97% of top 6s).
- `scripts/generate_training_data_v25.py` builds `top6` with the backend's ranking: purpose match first, then `raw_score` (weighted sub-scores + bonuses, no 100 cap), then scientific name; at most 2 palms. Removal rules and sub-scores are unchanged; every other column is identical to v2.4 (checked).
- `training_clean.csv` gains `raw_score` (not a feature). `schema.json` target is now `top6`; `suitable` is kept for reporting only.
- XGBoost on `top6`, 21 unseen test sites: accuracy 0.9949, F1 0.964, ROC-AUC 0.9995, top-6 overlap 0.968 (v2.4 model: 0.506); share of test rows with p >= 0.999: 1.5%.
- Regenerate: `python scripts/generate_training_data_v25.py reference <tmp>`, copy `reference/plants_master.csv` and `reference/sites_karachi_v2.csv` into `<tmp>`, then `python scripts/make_clean_dataset_v25.py <tmp> .`; train with `python train.py` from the repository root.


## v2.4 change: salinity projected to 2026
- `site_salinity_default` is now a 2026 projection: the damped trend (half the observed rate) of the ISRIC salinity maps for 2005, 2009 and 2016, applied to the share of saline land within ~2 km of each site.
- The 2026 value is never lower than the 2016 value (salinity in Karachi has been rising). 11 sites outside the 18 town boundaries keep their 2016 value.
- Result: saline sites (level 1) rose from 43 (2016) to 62 (2026); 19 sites moved from 0 to 1.
- Back-test caution: projecting 2016 from 2005-2009 matched only 51-61% of sites, versus 62.5% for simply carrying the last map forward. The projection is an estimate; `site_salinity_2016` is kept in reference/sites_karachi_v2.csv as a fallback.
- Baseline after v2.4: Random Forest accuracy 0.9985 (69 errors), XGBoost 0.9998 (7 errors), top-6 overlap 0.44 / 0.53; suitable share 47.2%.


## v2.3 change: salinity from a real map
Each of the 104 sites now has a salinity value from the ISRIC Global Soil Salinity Map 2016 (Ivushkin et al. 2019, Remote Sensing of Environment 231, 111260; 250 m; validation accuracy 67-70%; CC BY 4.0).
- `sal_class_2016`: map class at the site (0 = non-saline, 1 = slightly saline; classes 2-4 = moderately to extremely saline). Karachi sites: 61 class 0, 43 class 1.
- `site_salinity_default`: our 0/1/2 scale (class 0 -> 0, classes 1-2 -> 1, classes 3-4 -> 2).
- Training scenarios now draw salinity around the map value (map 0: 60% 0 / 30% 1 / 10% 2; map 1: 10% / 60% / 30%) to represent the user raising it after seeing salt signs.
- Note: sea pixels are also 0 in the map, and the map is coarse for a city, so the app still asks the user about salt signs.

Baseline after v2.3: Random Forest accuracy 0.9986 (61 errors), XGBoost 0.9998 (7 errors), top-6 overlap 0.41 / 0.54.


Model-ready files. Give `PLANTIFY_TRAINING_PLAN.md` to the training agent.

| File | Rows | Use |
|---|---|---|
| training_clean.csv | 221,000 (104 sites x 25 users x 85 plants) | Training (only file needed) |
| schema.json | - | Feature, target, ID column lists |
| plants_clean.csv | 85 | App + chatbot plant info |
| sites_clean.csv | 104 | GPS lookup |
| estimated_plants_to_verify.csv | 31 | Plants whose traits are estimates - verify with supervisor |
| reference/plants_master.csv | 85 | Full plant table incl. paper data, trait_source, trait_confidence |

## v2.2 change: 31 plants filled
30 plants observed in Karachi papers had no trait data, and Nerium oleander had incomplete EcoCrop values.
Their traits were filled with ESTIMATES from general horticultural references (not measurements):
trait_source = "estimated (horticultural references) - verify", trait_confidence = medium (23) or low (8).
Also: large Ficus species marked needs_large_space = 1 (aggressive roots, like peepal/banyan in the guide);
Euphorbia caducifolia marked poisonous (irritant latex); oleander's EcoCrop salt/water values replaced
(it is salt and drought tolerant).

Baseline Random Forest: accuracy 0.998, F1 0.998 on 21 unseen sites (reproduces the rules; not real-world accuracy).
