# TCT or cyclic layout?

A browser tool that decides, for a given rooftop, whether a 9 × 9 photovoltaic array should be wired as plain total-cross-tied (TCT) or as the shade-dispersing cyclic Latin-square layout A(i, j) = 1 + [(i − j) mod 9].

Open `index.html` (or the GitHub Pages link), describe the obstacles on the roof, and the page:

1. projects the shadow of each obstacle onto the tilted, equator-facing array for every sun hour of a year: the PVGIS-ERA5 typical year of the study for New Delhi and Jodhpur, or, for any other city in the world, the last full year of hourly ERA5 radiation from the free Open-Meteo API (sun position from the NOAA algorithm, isotropic sky, albedo 0.2);
2. gives each shaded module diffuse light only and sums the light of the nine electrical rows for TCT and for the cyclic layout;
3. computes the irradiance-weighted coefficient of variation of the row light, S<sub>TCT</sub> and S<sub>cyc</sub>, and the row-current index ΔS = S<sub>TCT</sub> − S<sub>cyc</sub>;
4. compares ΔS with a cutoff frozen on 700 training roofs: above the cutoff the cyclic layout repays its extra cable, below it TCT is the better choice.

No server is needed; everything runs in the browser in well under a second.

## Inputs

City (two calibrated cities or a search for any city), tilt, module (154.8 W full-cell or 450 W half-cut), height of the array above the roof, tariff, cable price level, whether connectors and laying labour are counted, and up to three obstacles (water tank, parapet wall, chimney or neighbouring building) with their side, gap, size, height and position.

## Validation

`core.js` reproduces the index of the study's Python pipeline: over 80 shaded test roofs the largest difference in S<sub>TCT</sub> or S<sub>cyc</sub> is 4 × 10⁻⁵, against cutoffs of 0.006–0.04. Its plane-of-array irradiance matches pvlib within 0.14 W/m², and its sun position matches pvlib within 0.003°.

## Scope

The index can be computed anywhere. The cutoffs, however, were calibrated for a 9 × 9 array of portrait modules at 25° tilt with Delhi tariffs and Indian cable prices, so in other cities, at other tilts or prices the decision is indicative, above all near the cutoff. Southern-hemisphere sites are handled by turning the array to face north. Jodhpur uses the Delhi cutoffs.

## Files

- `index.html`: the tool
- `core.js`: shadow projection and index (also inlined in `index.html`)
- `wx.json`: sun position and horizontal irradiance (GHI, DNI, DHI) for the sun hours of the two typical years

## Citation

K. D. Bodha, V. Arun and A. Awasthi, "Row-Current Screening for Shade-Dispersing Layouts in Rooftop PV Arrays," manuscript, 2026.

## Licence

MIT
