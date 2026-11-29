# Photo Sanity Check Evaluation Sheet (`POST /api/photo-check`)

This document records the empirical evaluation of the advisory **Gemini Vision Photo Sanity Check** on **15–20 real Karachi plot photos** for the FYP thesis.

> **Design Rule**: The photo sanity check is strictly **advisory**. It never selects, filters, or removes plants — it only inspects visually observable surroundings (`is_outdoor_plantable`, `is_paved_or_indoor`, `has_surrounding_plants`, `approx_space`) to pre-fill `space` and warn when the photo and answers disagree. Soil salinity / white crust is left to the user; coastal proximity (`<= 2 km` from sea) is computed directly from GPS/EXIF coordinates.

---

## Evaluation Setup
- **Endpoint**: `POST /api/photo-check` (`multipart/form-data`: `photo` + `answers` JSON)
- **Image Preprocessing**: Auto-oriented (`EXIF`) and resized to max `1024 px` JPEG (`quality: 85`)
- **Gemini Model**: `GEMINI_MODEL` (fill in model ID tested, e.g., `gemini-2.5-flash`)
- **Timeout / Fail-Open Policy**: `8,000 ms` timeout → `{ "skipped": true }`

---

## Per-Photo Ground Truth vs. Gemini Prediction Log (15–20 Karachi Photos)

Fill in ground truth (`GT`) from human inspection and predicted (`Pred`) from `POST /api/photo-check` (`checks` + `latency_ms`):

| # | Photo ID / Area | GT Outdoor Plantable | Pred Outdoor Plantable | GT Paved / Indoor | Pred Paved / Indoor | GT Surrounding Plants | Pred Surrounding Plants | GT Burnt Leaves | Pred Burnt Leaves | GT Space (`pot_balcony`/`small`/`medium`/`large`) | Pred Space | Confidence | Latency (ms) | Notes / Failure Mode |
| :-: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| 1 | `kh_01_gulshan_yard.jpg` | | | | | | | | | | | | | |
| 2 | `kh_02_dha_garden.jpg` | | | | | | | | | | | | | |
| 3 | `kh_03_clifton_balcony.jpg` | | | | | | | | | | | | | |
| 4 | `kh_04_paved_courtyard.jpg` | | | | | | | | | | | | | |
| 5 | `kh_05_malir_open_plot.jpg` | | | | | | | | | | | | | |
| 6 | | | | | | | | | | | | | | |
| 7 | | | | | | | | | | | | | | |
| 8 | | | | | | | | | | | | | | |
| 9 | | | | | | | | | | | | | | |
| 10 | | | | | | | | | | | | | | |
| 11 | | | | | | | | | | | | | | |
| 12 | | | | | | | | | | | | | | |
| 13 | | | | | | | | | | | | | | |
| 14 | | | | | | | | | | | | | | |
| 15 | | | | | | | | | | | | | | |
| 16 | | | | | | | | | | | | | | |
| 17 | | | | | | | | | | | | | | |
| 18 | | | | | | | | | | | | | | |
| 19 | | | | | | | | | | | | | | |
| 20 | | | | | | | | | | | | | | |

---

## Accuracy Summary Per Check (For Thesis)

| Check | Total Photos ($N$) | Correct ($C$) | Accuracy ($C / N \times 100\%$) | Common Error Pattern |
| :--- | :---: | :---: | :---: | :--- |
| `is_outdoor_plantable` | | | | |
| `is_paved_or_indoor` | | | | |
| `has_surrounding_plants` | | | | |
| `burnt_leaf_edges_visible` | | | | |
| `approx_space` | | | | |

- **Mean Latency (ms)**: `_____ ms`
- **Timeout / Skipped Rate (`> 8 s`)**: `_____ %`
