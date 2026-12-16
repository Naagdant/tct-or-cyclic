# TCT or cyclic layout? · Screen v1.2

[Open the browser tool](https://naagdant.github.io/tct-or-cyclic/)

Compare total-cross-tied wiring with a cyclic Latin-square layout for a continuous inclined plane of 9 × 9 portrait PV modules. The screen estimates the annual change in electrical row imbalance. It cannot calculate energy yield, actual row currents, site-specific net present value or guaranteed payback.

## Run and reproduce

Serve this folder over HTTP, for example with `python3 -m http.server 8000`, then open [the local page](http://localhost:8000/). Alternatively run `node standalone.cjs` and open the generated `RoofScreen.html`. The portable file embeds the scripts and paper weather and needs no connection for Delhi or Jodhpur. Searching other locations requires internet access. Node 20+ is recommended for the build and tests.

Choose an example or enter up to three obstacles. Examples change obstacles only. Front clearance means the vertical height of the lowest edge above the roof. The gap is horizontal. Use the same roof datum for every obstacle height. Front-edge positions are measured from geographic west. Side-edge positions start at the front. Rear obstacles, stepped racks and non-equator-facing installations are outside the model.

The Recommended Layout card updates with the inputs. View Wiring Diagram pairs physical module positions A1 through I9 with their electrical rows. Highlight any row to trace its nine parallel modules. The nine rows are connected in series. The diagram is a conceptual topology. A qualified designer should verify installation details. Download Report generates a one-page PDF locally with the recommendation, assumptions, obstacle inputs and both diagrams. The diagram and PDF follow the recommendation even when the comparison view shows another layout.

Export JSON saves a JSON record of the inputs, version, weather source, site and grid coordinates when applicable, array geometry, threshold, margin, monthly indices, annual indices and module shade frequencies. Monthly indices use each month's own irradiance denominator. The decision uses the annual index only. Copy roof link shares configuration in the URL fragment on hosted pages. The coordinates become visible to anyone with the link. Searched cities use the latest full year when reopened, so retain the downloaded record. The browser remembers inputs locally.

## Method and data

- Delhi and Jodhpur use the paper's PVGIS-ERA5 typical years in wx.json, with the supplied sun positions and IST sample times. Jodhpur uses the Delhi thresholds.
- Other cities use [Open-Meteo geocoding](https://open-meteo.com/en/docs/geocoding-api) and [Open-Meteo historical weather](https://open-meteo.com/en/docs/historical-weather-api) with explicit ERA5. The app requests UTC Unix timestamps with a day of padding on either side. Each radiation value represents the preceding hour. The app subtracts 30 minutes, assigns the midpoint to the site's local year using the geocoded time zone and computes NOAA solar position at the city coordinates. It rejects missing hours and incomplete radiation records. A newly completed year may take time to become available.
- The array faces south for nonnegative latitudes and north otherwise. Plane-of-array irradiance uses an isotropic sky and albedo 0.2. Retained sun hours have positive apparent elevation and positive GHI. At any such hour a cell centre strictly inside a projected shadow causes its entire module to lose the direct component. Sky diffuse and ground reflection remain. No bypass-diode response is simulated.
- Each electrical row sums module irradiance. TCT uses physical rows. Cyclic uses A(i,j) = 1 + [(i − j) mod 9]. The population coefficient of variation of the nine sums is weighted by unshaded plane-of-array irradiance across all retained hours. The difference ΔS = S_TCT − S_cyclic favours cyclic only above the frozen threshold. Equality retains TCT.
- The paper calibrated thresholds on 700 simulated Delhi roofs at 25° with Delhi tariffs and Indian cable prices. Results elsewhere are indicative. The proximity flag within 25% of the cutoff is a display heuristic, without a statistical confidence or NPV interpretation. Non-domestic screening is available only for the 450 W module with cable costs alone.

## Validation and limits

Run `node test.cjs` for deterministic calendar, weather, orientation, weighting and original-build regression checks. The time-zone tests use synthetic radiation. The reference roof tests use the original public JavaScript build 13bb29d. Neither substitutes for an independent comparison against the paper's Python implementation.

The original 80-roof Python inputs and outputs are not distributed here. To reproduce that claim, archive those fixtures and report separate maximum absolute errors for S_TCT, S_cyclic and ΔS. Solar position tolerances must specify the site, dates, time reference, apparent versus geometric elevation, altitude, pressure and temperature. Transposition checks with identical angles and end-to-end comparisons with an independent sun model answer different questions. No universal angular or irradiance error bound is asserted here.

## Citation and licence

K. D. Bodha, V. Arun and A. Awasthi, “Row-Current Screening for Shade-Dispersing Layouts in Rooftop PV Arrays,” manuscript, 2026. Cite the actual software revision and weather year alongside the paper.

Code licensed under MIT. Weather data remain subject to the providers' respective terms. Weather and geocoding by [Open-Meteo](https://open-meteo.com/). Paper-site data from [PVGIS](https://re.jrc.ec.europa.eu/pvg_tools/en/).
