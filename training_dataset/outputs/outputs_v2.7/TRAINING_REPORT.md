# Plantify Karachi — Model Training Report (v2.4)

## 1. Data
- **Training dataset:** `training_dataset/training_data/plantify_dataset_v2.7/training_clean.csv`
- **Total rows:** 221,000 (104 sites × 25 user scenarios × 85 candidate plants)
- **Base features:** 51 (10 site, 6 user answers, 33 plant traits)
- **Categorical features:** 7 (one-hot encoded with `site_` prefix)
- **Final feature matrix columns:** 68 (missing traits imputed with `-1`)
- **Target variable:** `top6` (1 = the plant is in the top 6 for this user (purpose match first, then the uncapped rule score, one plant per genus))

## 2. Split
- **Split method:** Site-based `GroupShuffleSplit` (`n_splits=1, test_size=0.2, random_state=42`)
- **Train rows:** 176,375 across 83 Karachi sites
- **Test rows:** 44,625 across 21 unseen Karachi sites
- **Zero Leakage:** Train and test site IDs are completely disjoint (`assert disjoint == True`).

## 3. Results (Evaluated on Unseen Test Sites)

| Model | Accuracy | Precision | Recall | F1-Score | ROC-AUC | Top-6 Overlap |
|---|---|---|---|---|---|---|
| **RandomForest** | 0.98933 | 0.97219 | 0.86362 | 0.91470 | 0.99794 | 0.87968 |
| **XGBoost** | 0.99442 | 0.96527 | 0.94992 | 0.95753 | 0.99944 | 0.90921 |


### Ranking quality (v2.5)
- Share of test rows with probability >= 0.999: **0.0025** (suitable rows only: 0.0079)
- Test scenarios where 6 or more plants have probability >= 0.999 (a tie the model cannot break): **0.0000**
- Top-6 overlap of the backend ranking (purpose match, then model probability, one plant per genus) with the label on the 21 unseen test sites: **0.9740**

## 4. Top Features (XGBoost feature importance)
The top driving factors identified by tree feature importance:
1. **salt_tolerance** (0.1088)
2. **purpose_match** (0.0963)
3. **ph_opt_max** (0.0598)
4. **purpose_ornamental** (0.0472)
5. **guide_good** (0.0429)
6. **fertility_high** (0.0355)
7. **temp_abs_max** (0.0341)
8. **site_space_large** (0.0328)
9. **water_need** (0.0322)
10. **site_purpose_ornamental** (0.0313)

## 5. Best Model and Why
**XGBoost** is selected as the production model for the Plantify Karachi backend.
- It achieved an F1-Score of **0.95753** on 21 unseen test sites.
- Its top-6 overlap with the rule engine's ranking is 0.909. With the v2.5 `top6` target the label is a ranking (purpose match, uncapped score, one plant per genus), so the model learns which safe plants are best for each user; the v2.4 model, trained on `suitable`, reached only 0.506 because almost every eligible plant got probability ~1.0.
- ROC-AUC (8 decimals): 0.99943925.

## 6. Limitations
1. **Rule Engine Labels:** The labels originate from the expert planting guide rule engine. Therefore, the high accuracy demonstrates that the model faithfully learns to reproduce the guide's domain rules; it does not indicate field-tested biological survival.
2. **Ranking label:** The `top6` label ranks by purpose match and the uncapped score (v2.5); before v2.5, ties at the 100 cap were broken by list order.
3. **Salinity Ground Truth & User Form:** Salinity in the training data starts from the ISRIC Global Soil Salinity Map 2016 (250 m, validation accuracy 67-70%) with 2026 trend projections for each site and is varied around that value to represent the user's answers about visible salt signs.
4. **LST Proxy:** `lst_zone_celsius` represents an urban heat proxy derived from hottest-month air temperatures rather than direct satellite thermal sensor data.
5. **Estimated Traits:** 31 of the 85 plants have estimated traits from general horticultural references (`trait_source` contains 'estimated'). These estimates require verification by botanical supervisors.
