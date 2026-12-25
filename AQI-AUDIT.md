# Cloudify Phase 5 AQI audit

**Final run — 91 PASS, 0 FAIL** in headless Chrome on localhost. The first run recorded 82 PASS and 3 FAIL. Six additional checks were added for the rerun. The suite completion flag is excluded from both counts.

## Corrections

- In js/airQuality.js, one validator now checks both the incoming response and the displayed concentration. Blank or non-text units cannot qualify a reading for display or displace the previous usable response. Zero is valid.
- In js/main.js, a failed new-city forecast now cancels its pending air request. AQI for the currently displayed city can still refresh if that city's weather refresh fails.

## Scope and method

- The six city requests used the live [Open-Meteo Air Quality API](https://open-meteo.com/en/docs/air-quality-api). Each city check compared the selected name, coordinates, requested fields, automatic timezone and weather cards. The response check compared the displayed US AQI and all six concentrations and units with the response. Both micro symbols µ and μ were accepted in micrograms per cubic meter.
- Recent and favorite selections used browser storage in an isolated profile. The GPS test supplied device coordinates and a reverse-geocoding response in the test page. No personal coordinates were requested.
- Controlled responses ran only in the temporary test page. Expected categories follow [US EPA AirNow](https://www.airnow.gov/aqi/aqi-basics/). Each numeric fixture checked the visible number, category, marker visibility, computed fill and actual SVG center against a radius of 100 and an angle of 180 × min(AQI, 500) / 500 degrees. Tolerance was 0.05 SVG units. Transition motion was disabled for the endpoint measurements.
- Invalid AQI checks required a dash, a hidden marker, no health advice and retention of a valid PM10 reading. Invalid concentration checks required a dash and no unit. The no-usable-units case supplied a numeric unit with no other valid readings.
- Refresh tests triggered the existing scheduler by setting the due time. Network, timeout, rate-limit, malformed response and race cases used controlled fetch behavior. The timeout fixture waited for the actual abort signal under Chrome virtual time. Weather checks covered the selected heading, temperature, eight highlights, 12 hours and seven days. A separate live Ahmedabad weather request ran while the AQI request failed.
- Responsive checks used browser frames with the listed widths in CSS pixels, AQI 101 and the longest category label. Checks covered horizontal overflow of the document, AQI panel and pollutant cards, and the two-column or three-column card layout. The tooltip test checked visibility on keyboard focus.

## Live requests and location selection

| # | Check | First run | Final run |
|---:|---|---|---|
| 1 | Kadi live location and fields | PASS | PASS |
| 2 | Kadi live response and units | PASS | PASS |
| 3 | Ahmedabad live location and fields | PASS | PASS |
| 4 | Ahmedabad live response and units | PASS | PASS |
| 5 | Delhi live location and fields | PASS | PASS |
| 6 | Delhi live response and units | PASS | PASS |
| 7 | Mumbai live location and fields | PASS | PASS |
| 8 | Mumbai live response and units | PASS | PASS |
| 9 | London live location and fields | PASS | PASS |
| 10 | London live response and units | PASS | PASS |
| 11 | Tokyo live location and fields | PASS | PASS |
| 12 | Tokyo live response and units | PASS | PASS |
| 13 | Fahrenheit toggle preserves weather and sends no AQI request | PASS | PASS |
| 14 | Recent search switches back to London | PASS | PASS |
| 15 | Favorite switches back to Tokyo | PASS | PASS |
| 16 | Simulated GPS uses one fix and one matching AQI request | PASS | PASS |

## Gauge scale and transition

| # | Check | First run | Final run |
|---:|---|---|---|
| 17 | All six arc colors and SVG endpoints | PASS | PASS |
| 18 | Gauge has a nonzero transition duration | PASS | PASS |

## US AQI fixtures and expected clockwise angle from the left endpoint

| # | Check | First run | Final run |
|---:|---|---|---|
| 19 | AQI 0 Good 0.00 deg | PASS | PASS |
| 20 | AQI 25 Good 9.00 deg | PASS | PASS |
| 21 | AQI 50 Good 18.00 deg | PASS | PASS |
| 22 | AQI 51 Moderate 18.36 deg | PASS | PASS |
| 23 | AQI 100 Moderate 36.00 deg | PASS | PASS |
| 24 | AQI 101 Unhealthy for Sensitive Groups 36.36 deg | PASS | PASS |
| 25 | AQI 150 Unhealthy for Sensitive Groups 54.00 deg | PASS | PASS |
| 26 | AQI 151 Unhealthy 54.36 deg | PASS | PASS |
| 27 | AQI 200 Unhealthy 72.00 deg | PASS | PASS |
| 28 | AQI 201 Very Unhealthy 72.36 deg | PASS | PASS |
| 29 | AQI 300 Very Unhealthy 108.00 deg | PASS | PASS |
| 30 | AQI 301 Hazardous 108.36 deg | PASS | PASS |
| 31 | AQI 500 Hazardous 180.00 deg | PASS | PASS |
| 32 | AQI 751 Hazardous 180.00 deg | PASS | PASS |

## Timestamp, pollutant cards and invalid data

| # | Check | First run | Final run |
|---:|---|---|---|
| 33 | Local timestamp for 2026-12-19T17:30 | PASS | PASS |
| 34 | PM2.5 card mapping and unit | PASS | PASS |
| 35 | PM10 card mapping and unit | PASS | PASS |
| 36 | CO card mapping and unit | PASS | PASS |
| 37 | NO₂ card mapping and unit | PASS | PASS |
| 38 | SO₂ card mapping and unit | PASS | PASS |
| 39 | O₃ card mapping and unit | PASS | PASS |
| 40 | Null AQI | PASS | PASS |
| 41 | Negative AQI (−1) | PASS | PASS |
| 42 | Missing AQI | PASS | PASS |
| 43 | String AQI ("51") | PASS | PASS |
| 44 | Null PM2.5 | PASS | PASS |
| 45 | Negative PM10 | PASS | PASS |
| 46 | Missing carbon monoxide | PASS | PASS |
| 47 | Missing nitrogen dioxide unit | PASS | PASS |
| 48 | Whitespace-only sulphur dioxide unit | FAIL | PASS |
| 49 | Zero ozone retained | PASS | PASS |
| 50 | Missing timestamp and units | PASS | PASS |

## Failed refresh and weather isolation

| # | Check | First run | Final run |
|---:|---|---|---|
| 51 | missing current retains same-city data with an outdated warning | PASS | PASS |
| 52 | missing current weather stays usable | PASS | PASS |
| 53 | null current retains same-city data with an outdated warning | PASS | PASS |
| 54 | null current weather stays usable | PASS | PASS |
| 55 | No usable units retains same-city data with an outdated warning | FAIL | PASS |
| 56 | No usable units weather stays usable | PASS | PASS |
| 57 | HTTP 429 retains same-city data with an outdated warning | PASS | PASS |
| 58 | HTTP 429 weather stays usable | PASS | PASS |
| 59 | HTTP 500 retains same-city data with an outdated warning | PASS | PASS |
| 60 | HTTP 500 weather stays usable | PASS | PASS |
| 61 | malformed JSON retains same-city data with an outdated warning | PASS | PASS |
| 62 | malformed JSON weather stays usable | PASS | PASS |
| 63 | network failure retains same-city data with an outdated warning | PASS | PASS |
| 64 | network failure weather stays usable | PASS | PASS |
| 65 | 15-second timeout retains same-city data with an outdated warning | PASS | PASS |
| 66 | 15-second timeout weather stays usable | PASS | PASS |

## Recovery, cancellation and concurrent requests

| # | Check | First run | Final run |
|---:|---|---|---|
| 67 | Live Ahmedabad weather during AQI outage | PASS | PASS |
| 68 | Celsius during outage | PASS | PASS |
| 69 | Refresh recovery | PASS | PASS |
| 70 | Independent loading | PASS | PASS |
| 71 | Abort pending air after weather commit | PASS | PASS |
| 72 | Late response ignored | PASS | PASS |
| 73 | Rapid switches during pending weather | PASS | PASS |
| 74 | Abort abandoned AQI on failed city forecast | FAIL | PASS |
| 75 | Failed weather selection retains correct city | PASS | PASS |
| 76 | Existing location AQI can refresh after weather failure | NOT TESTED | PASS |
| 77 | New temperature rendered during AQI failure | NOT TESTED | PASS |
| 78 | Zero values and trimmed units | NOT TESTED | PASS |
| 79 | Nonfinite AQI rejected | NOT TESTED | PASS |
| 80 | Both in-flight signals aborted during city switch | NOT TESTED | PASS |
| 81 | Both late responses ignored | NOT TESTED | PASS |

## Responsive layout and browser checks

| # | Check | First run | Final run |
|---:|---|---|---|
| 82 | Layout at 320 px | PASS | PASS |
| 83 | Layout at 375 px | PASS | PASS |
| 84 | Layout at 390 px | PASS | PASS |
| 85 | Layout at 550 px | PASS | PASS |
| 86 | Layout at 768 px | PASS | PASS |
| 87 | Layout at 1024 px | PASS | PASS |
| 88 | Layout at 1120 px | PASS | PASS |
| 89 | Layout at 1440 px | PASS | PASS |
| 90 | Keyboard tooltip | PASS | PASS |
| 91 | No uncaught errors, unhandled promise rejections or recorded console.error calls in the main test page | PASS | PASS |

## Coverage limits

| Check | Result |
|---|---|
| Physical GPS fix, permission prompt and live reverse geocoding | NOT TESTED |
| Physical phones and tablets | NOT TESTED |
| Safari and Firefox | NOT TESTED |
| Continuous animation smoothness and screen-reader behavior | NOT TESTED |
| Waiting a full 15 minutes in wall-clock time | NOT TESTED |
| Actual provider outage or real quota exhaustion | NOT TESTED |
| Independent accuracy of the air model against monitoring stations | NOT TESTED |

