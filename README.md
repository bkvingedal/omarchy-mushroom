# 🍄 Mushroom Alert (`bk.mushroom`)

An Omarchy status bar widget that tracks local weather conditions and alerts you when rainfall, temperature, and humidity are prime for mushroom foraging (chanterelles, porcini, and autumn fungi).

![Mushroom Alert Demo](demo.gif)

## Features

- **Multi-Guild Foraging Index (0–100):** Tracks three seasonal guilds and highlights whichever is most active:
  - 🍄 **Autumn:** Chanterelles, porcini, and boletes (warm soil `9–16°C`, frost-sensitive, 7-day lag-weighted rain + `3–9 cm` soil moisture).
  - 🌲 **Late Autumn:** Funnel chanterelles (*traktkantarell*) and hedgehog mushrooms (cool damp woods `4–11°C`, light-frost tolerant).
  - ❄️ **Winter:** Velvet shank (*vintersopp*), winter oyster, and wood ear (deadwood fungi triggered by freeze-thaw cycles and damp `1.5–8.5°C` thaws).
  - 💧 **Moisture & Dew Point:** Relative humidity and dew-point spread (`temp - dew`).
  - 🌍 **Hemisphere-Aware Seasonality:** Automatically adjusts seasonal windows for northern and southern hemispheres.
  - 📅 **4-Day Forecast Outlook:** Projects upcoming foraging scores across all guilds, warns before incoming frost, and highlights post-frost winter thaws or rain flushes.
- **Status Bar Indicator & Popup Card:**
  - Dynamic status pills: `🍄 Prime`, `🍄 Good`, `🍄 Fair`, or `🍄 Low`.
  - Highlights active pill when conditions are favorable.
- **Interactive:**
  - **Left click:** Opens a `PopupCard` with soil metrics, frost status, and a 4-day foraging forecast (plus Refresh and Notify buttons).
  - **Right click:** Forces an immediate weather data refresh.
- **Location Aware:** Reads coordinates automatically from Omarchy weather settings (`~/.local/state/omarchy/settings/weather.json`), with fallback coordinates.
- **IPC Support:** Control from terminal or scripts:
  ```bash
  omarchy-shell emit bk.mushroom refresh
  omarchy-shell emit bk.mushroom notify
  omarchy-shell emit bk.mushroom syncTheme
  ```
- **Reactive Mushroom Themes:** When any `mushroom*` theme is active (`Mushroom`, `Mushroom Prime`, `Mushroom Fair`, or `Mushroom Dry`), the widget automatically adapts your entire desktop environment (wallpaper, accents, terminals, borders) to match local foraging conditions:
  - `🍄 Prime` / `🍄 Good` (Score ≥ 45) → `mushroom-prime` (Rich humus, vibrant chanterelle gold accents & bloom wallpaper)
  - `🍄 Fair` (Score 30–44) → `mushroom-fair` (Dew-soaked moss, misty pine wallpaper & cool lichen accents)
  - `🍄 Low` / Dry (Score < 30) → `mushroom-dry` (Dormant forest bed, warm bark & desiccated pine needle tones)

## Installation

Install and enable the widget in your Omarchy shell:

```bash
omarchy plugin add https://github.com/bkvingedal/omarchy-mushroom.git --enable
```

Or clone manually into your Omarchy plugins directory:

```bash
git clone https://github.com/bkvingedal/omarchy-mushroom.git ~/.config/omarchy/plugins/bk.mushroom
omarchy plugin enable bk.mushroom --section center
```

## License

MIT
