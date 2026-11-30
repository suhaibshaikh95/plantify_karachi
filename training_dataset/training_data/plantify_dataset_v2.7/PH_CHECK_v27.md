# pH ranges re-checked for v2.7 (29 Nov 2026)

Karachi soils at the 104 reference sites are pH 7.5-8.3 (median 8.2). Most plant pH ranges in the species file
come from FAO EcoCrop, whose optimum ranges are often below 7.5. The common Karachi species were re-checked against
published sources. **A value was changed only where a source gives a different numeric range; nothing was
estimated.** Species where no source gave a different number keep their value, and the check is still recorded.

Source file: `reference/plant_ph_updates.csv` (same as `backend/assets/data/plant_ph_updates.csv`). It is applied by
`scripts/apply_ph_updates_v27.py` (plants_master.csv, new column `ph_source`) and `backend/scripts/merge_plant_ph.js` (plants.json).

| Species | Optimum before → after | Absolute before → after | Changed | Source |
|---|---|---|---|---|
| Neem (*Azadirachta indica*) | 5.5–7 → 5.5–7.0 | 5–7.5 → 5.0–8.5 | yes | USDA Forest Service, Azadirachta indica species monograph (SM-IITF-070): grows on soils of pH 5.0-8.5, best 6.0-6.5, moderately tolerant of alkaline sodic soils (data.fs.usda.gov/research/pubs/iitf/sm_iitf070-8.pdf); optimum kept (PFAF 5.5-7; ICRAF Agroforestree 6.2-7) |
| Tropical almond (*Terminalia catappa*) | 5–7 → 5.0–7.0 | 4.3–8 → 4.0–8.5 | yes | Thomson & Evans 2006, Species Profiles for Pacific Island Agroforestry (Traditional Tree Initiative): pH 4.0-8.5; ICRAF Agroforestree: usually neutral to moderately alkaline soils |
| Tamarind (*Tamarindus indica*) | 5.5–6.5 → 5.5–6.5 | 4.5–8.5 → 4.5–8.7 | yes | Winrock International (1993), Tamarindus indica, a widely adapted multipurpose fruit tree: grown in Fiji on soils of pH 4.5-8.7; optimum kept (Growables / Agroforestree 5.5-6.5) |
| Sheesham (*Dalbergia sissoo*) | 5–7.5 → 5–7.5 | 4.5–8.5 → 4.5–8.5 | no | Checked, unchanged: FAO EcoCrop optimum 5-7.5, absolute 4.5-8.5 (ecocrop.apps.fao.org id 5192); GISD/ICRAF 5-7.7 |
| Siris / Lebbeck (*Albizia lebbeck*) | 6–7 → 6–7 | 5.5–8.5 → 5.5–8.5 | no | Checked, unchanged: FAO EcoCrop optimum 6-7, absolute 5.5-8.5 (id 349); Tropical Forages: acid to alkaline |
| Guava (*Psidium guajava*) | 5.5–7.5 → 5.5–7.5 | 4–8.5 → 4–8.5 | no | Checked, unchanged: National Horticulture Board India 5.5-7.5; PlantVillage (Penn State) tolerates alkaline soil up to pH 8.5 |
| Jamun (*Syzygium cumini*) | 5.5–7 → 5.5–7 | 4.5–8 → 4.5–8 | no | Checked, unchanged: FAO EcoCrop optimum 5.5-7, absolute 4.5-8 (id 1030); no other numeric range found |
| Amaltas (*Cassia fistula*) | 6–7 → 6–7 | 5.5–7.8 → 5.5–7.8 | no | Checked, unchanged: UF/IFAS ST-127 lists alkaline soils as tolerated, but gives no numeric range |
| Moringa (*Moringa oleifera*) | 5.5–7 → 5.5–7 | 5–8.5 → 5–8.5 | no | Checked, unchanged: FAO EcoCrop absolute 5-8.5 (id 2348); ICRAF Agroforestree reports growth at pH 8.5 |
| Bakain (*Melia azedarach*) | 6–7 → 6–7 | 5.5–7.5 → 5.5–7.5 | no | Checked, unchanged: FAO EcoCrop optimum 6-7, absolute 5.5-7.5 (id 7681) is the only numeric range found; UF/IFAS ST-406 says it grows in alkaline soil (no number) |
| Mango (*Mangifera indica*) | 5.5–7.5 → 5.5–7.5 | 4.3–8.5 → 4.3–8.5 | no | Not changed: no source checked with a different numeric range |

## Other v2.7 rules that affect pH and estimated traits

- Plants proven in Karachi (`proven_in_karachi = 1`) have grown here for decades, so they evidently tolerate the local pH:
  their pH sub-score is at least 0.8. This is what moves Neem (pH sub-score 0.21 → 0.8 at pH 8.2) into most shade lists.
- Plants whose traits are estimated with low confidence (`trait_confidence = low`, 8 species) get 95% of their score,
  so estimated wide ranges (e.g. Hooked mimosa, pH 6-9) cannot beat documented ones. The app says "Some traits are estimated".

Still to do: Mango, Pomegranate, Sapodilla, Ber and the palms were not re-checked with a second source; a botanist or
the supervisor should confirm the estimated traits listed in `estimated_plants_to_verify.csv`.
