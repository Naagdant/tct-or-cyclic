# TCT or cyclic layout?

A browser tool that decides, for a given rooftop, whether a 9 × 9 photovoltaic array should be wired as plain total-cross-tied (TCT) or as the shade-dispersing cyclic Latin-square layout A(i, j) = 1 + [(i − j) mod 9].

Open `index.html` (or the GitHub Pages link), describe the obstacles on the roof, and the page:

1. projects the shadow of each obstacle onto the tilted array for every sun hour of a typical meteorological year (PVGIS-ERA5, New Delhi or Jodhpur);
2. gives each shaded module diffuse light only and sums the light of the nine electrical rows for TCT and for the cyclic layout;
3. computes the irradiance-weighted coefficient of variation of the row light, S<sub>TCT</sub> and S<sub>cyc</sub>, and the row-current index ΔS = S<sub>TCT</sub> − S<sub>cyc</sub>;
4. compares ΔS with a cutoff frozen on 700 training roofs: above the cutoff the cyclic layout repays its extra cable, below it TCT is the better choice.

No server is needed; everything runs in the browser in well under a second.

## Inputs

City, module (154.8 W full-cell or 450 W half-cut), height of the array above the roof, tariff, cable price level, whether connectors and laying labour are counted, and up to three obstacles (water tank, parapet wall, chimney or neighbouring building) with their side, gap, size, height and position.

## Validation

`core.js` reproduces the index of the study's Python pipeline: over 80 shaded test roofs (40 with each module) the largest difference in S<sub>TCT</sub> or S<sub>cyc</sub> is 4 × 10⁻⁵, from rounding of the embedded weather data, against cutoffs of 0.006–0.04.

## Scope

The cutoffs apply to a south-facing 9 × 9 array of portrait modules at 25° tilt, Delhi tariffs and Indian cable prices. Other array sizes, orientations, tariffs or prices need their own cutoff. Jodhpur uses the Delhi cutoffs.

## Files

- `index.html`: the tool
- `core.js`: shadow projection and index (also inlined in `index.html`)
- `wx.json`: sun position and plane-of-array irradiance for the sun hours of the two typical years

## Citation

K. D. Bodha, V. Arun and A. Awasthi, "Row-Current Screening for Shade-Dispersing Layouts in Rooftop PV Arrays," manuscript, 2026.

## Licence

MIT
