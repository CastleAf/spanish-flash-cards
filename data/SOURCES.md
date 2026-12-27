# Data sources

Every source used by the pipeline or shipped with the app is listed here.

| Source | Use | Licence | Attribution |
| --- | --- | --- | --- |
| [FrequencyWords](https://github.com/hermitdave/FrequencyWords) (Spanish, 2018, from OpenSubtitles) | Word frequency ranking | CC BY-SA 4.0 | "Frequency lists derived from OpenSubtitles 2018 via hermitdave/FrequencyWords, CC BY-SA 4.0." |
| [Wiktionary](https://en.wiktionary.org/) via [kaikki.org](https://kaikki.org/) (wiktextract) | Lemmas, parts of speech, glosses, forms, verb conjugations (`public/data/verbs.json`) | CC BY-SA 4.0 | "Dictionary data from Wiktionary contributors, extracted by wiktextract (kaikki.org), CC BY-SA 4.0." |
| [Azure AI Speech](https://learn.microsoft.com/azure/ai-services/speech-service/) text to speech, prebuilt neural voice `es-ES-ElviraNeural`, paid S0 tier | Word and example audio in `public/audio/` | Microsoft Product Terms: commercial use of prebuilt neural voice output is granted to paid-tier customers (as quoted on Microsoft Q&A; the Product Terms page could not be fetched automatically on 2026-11-12, so verify the wording before public launch) | None required |
| [Manrope](https://github.com/sharanda/manrope) (font, via `@fontsource-variable/manrope`) | UI typeface | SIL OFL 1.1 | "Manrope, copyright The Manrope Project Authors, SIL Open Font License 1.1." |

## Dataset licence

The dataset published in `public/data/` is derived from the sources above and is released under CC BY-SA 4.0 with the attributions listed here. The grammar pages (`src/features/grammar/content.ts`) were written with an AI model and use no other source; they are part of the MIT-licensed code. The English translations, CEFR levels, topics and example sentences were generated with an AI model and are released under the same licence. `public/data/ATTRIBUTION.txt` ships this notice with the data.

Raw downloads go to `data/raw/` (git-ignored); `npm run pipeline:fetch` records their URL, size and sha256 in `data/raw/manifest.json`, which is committed so `data/interim/ranked.json` can be traced to the exact dumps.
