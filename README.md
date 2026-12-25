# Cloudify 2.0 — Phase 7.1

Cloudify is a Flask application serving a public, responsive weather and air quality dashboard. The browser still runs the existing HTML, CSS and vanilla JavaScript interface and calls Open-Meteo directly. There is no frontend build step. The free Open-Meteo service is for non-commercial use.

## Run locally on Windows

Use PowerShell from the project root. This workspace already has a virtual environment. To start it directly, run the following commands.

```powershell
.\.venv\Scripts\python.exe -m flask --app run:app db upgrade
.\.venv\Scripts\python.exe run.py
```

Open [the local dashboard](http://127.0.0.1:5000/) and stop the server with Ctrl+C. The server binds only to the local loopback address. Use one server per port. If an instance is already running, open its URL. Live Server and opening the template directly bypass Flask's URL generation.

### First setup on a new machine

Install a supported CPython with pip and venv. This workspace was tested with Python 3.15.2. From the project root, create the environment once and install the pinned packages.

```powershell
py -3 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m pip check
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
python -m flask --app run:app db upgrade
python run.py
```

If PowerShell blocks activation, use `.\.venv\Scripts\python.exe` in place of `python` in each command. In Command Prompt the activation command is `.venv\Scripts\activate.bat`. If the Python launcher is unavailable, use the path to an installed python.exe to create the environment.

## Configuration and storage

The app factory loads the root `.env` using python-dotenv. Existing process environment variables take precedence. Local files, backups, databases, virtual environments and private credentials are excluded via .gitignore. Keep secrets out of the static directory.

| Setting | Behavior |
| --- | --- |
| APP_ENV | development by default. testing uses isolated in-memory SQLite. production disables debug and requires SECRET_KEY. Unknown values fail at startup. |
| SECRET_KEY | A blank development key generates a random in-memory key on each start. For a stable local key, generate one privately with Python's secrets.token_hex(32) and set it only in .env. Use a separate secret for production. |
| DATABASE_URL | Blank uses instance/cloudify.sqlite3. A SQLAlchemy database URI overrides this outside testing. Future PostgreSQL support requires a matching driver and a configured database. |

The checked-in migrations directory is initialized. Run `python -m flask --app run:app db upgrade` for setup and after adding revisions. The instance directory is created automatically. At this phase SQLite contains only Alembic's version tracking table. No users, passwords, weather responses or device locations are written to SQLite.

Browser localStorage belongs to the origin. This app does not copy settings, cache entries, history or favorites from file URLs, Live Server, localhost or other ports. The first visit to 127.0.0.1:5000 may start empty. Subsequent visits on that exact origin can reuse valid entries. A network connection is needed for fresh readings. Cached readings require the Flask page and assets to be reachable.

## Secure deployment and publication

- Keep the root `.env` private. Copy only `.env.example` into source control. The blank development defaults work without editing. Use separate credentials for each environment.
- For production, set `APP_ENV=production` and inject `SECRET_KEY` from the hosting platform's secret store. Generate 32 random bytes encoded as hex in a secure generator and share the same value across workers. Startup rejects keys shorter than 32 characters or with fewer than eight distinct characters. Keep debug disabled. Set `DATABASE_URL` only to override SQLite. Restrict database privileges and use encrypted connections for remote databases.
- Serve `run:app` with a production WSGI server behind HTTPS. Serve only approved files under `app/static`. Exclude local configuration, databases, logs, backups and virtual environments from deployment packages. Configure proxy and server logs to omit query strings, headers, bodies and credentials. Never put secrets in URLs.
- The API grants no cross-origin browser access. Health checks take no parameters or body. The process-local limit is 120 API requests per peer address per 60-second window. For multiple workers or a reverse proxy, apply a shared limit at the edge and configure trusted proxy addresses carefully. Workers see the proxy address by default.
- Open-Meteo and BigDataCloud currently need no private keys. Browser requests and their location parameters are visible in developer tools. Keep any future authenticated provider behind a Flask route with a fixed upstream, validated inputs, timeouts and filtered responses. Never embed secrets in templates, static files or public environment variable prefixes.
- Before publishing, inspect `git status --short --ignored`, `git ls-files` and `git diff --cached --name-only`. Scan any existing history with secret redaction enabled. If a secret was committed, revoke and replace it immediately. Use `git rm --cached -- .env` for a tracked environment file to keep the local copy. Ignoring a file leaves prior commits intact. Coordinate any history cleanup separately following [GitHub's guidance](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository).

## Routes and verification

- GET / serves the dashboard without authentication.
- [GET /api/health](http://127.0.0.1:5000/api/health) returns `{"status":"ok"}` as a minimal process health check. Database connectivity is tested separately.

```powershell
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe -m flask --app run:app db check
```

Pytest uses a Flask test client and isolated databases. It exercises the public routes, static files, private file isolation and environment configuration without contacting external services. Browser checks of live APIs, permissions and animation behavior are separate.

## Structure

```text
cloudify/
  app/
    __init__.py           create_app factory
    config.py             environment defaults
    security.py           HTTP policy and API throttling
    extensions.py         SQLAlchemy and Flask-Migrate
    models/               reserved for future models
    services/             reserved for future business logic
    routes/               dashboard and API blueprints
    templates/index.html  Jinja dashboard
    static/
      css/styles.css
      js/                 eight browser modules
      assets/             backgrounds and icons
  instance/               local SQLite database, ignored
  migrations/             Alembic configuration and versions
  tests/test_app.py
  run.py
  requirements.txt
  .env.example
  .gitignore
  README.md
  AQI-AUDIT.md
```

## Phase status and limitations

Phase 7.1 provides local Flask hosting and database infrastructure. Authentication, account storage and other personalized features are outside this phase. The built-in development server is for local use only. Production hosting, PostgreSQL, physical GPS, mobile hardware and additional browsers still need separate validation. The earlier AQI audit documents its original test run.

## Locations and search

- Each visit starts with Kadi in Gujarat, India. Type three or more characters to see up to six matches after a 350 ms pause. Use the arrow keys and Enter, click an option, or submit to choose the first match. Escape and outside clicks close the list.
- Click the star by the heading to save or remove a favorite. Focus the empty search field to see favorites and recent searches. A city in both lists appears once. Clear history keeps favorites.
- The browser stores favorites and the last five distinct successful city selections under cloudify.favorites and cloudify.recent. Blocking localStorage limits these lists to the current session.
- My location requests a single fresh position only on click. Coordinates go to Open-Meteo for weather and directly to BigDataCloud for the locality. Both services receive the device IP address. BigDataCloud describes using IP and coordinate pairs to improve IP geolocation. Review the [free client API](https://www.bigdatacloud.com/free-api/free-reverse-geocode-to-city-api) and [fair use policy](https://www.bigdatacloud.com/docs/article/fair-use-policy-for-free-client-side-reverse-geocoding-api).
- The keyless client endpoint is for the calling device's current authorized position only. Cloudify never sends saved coordinates or search results to it. There is no fixed monthly cap under fair use. Access can be blocked for misuse.
- Accuracy depends on the browser and local boundaries. The app flags accuracy radii over 1 km. If the name lookup fails, Device coordinates identifies the forecast and a message explains the missing name. Denial, timeout or failure leaves an existing forecast in place.
- A device fix stays in memory for weather refreshes. It never enters Cloudify's persistent history or favorites. Saving a GPS locality as a favorite requires one matching public city center from Open-Meteo. If ambiguous, select a city manually. Revisiting that favorite uses the city center.

## Weather accuracy

The live clock and Open-Meteo data timestamp are separate and use the selected location's time. Forecast requests use the selected coordinates, automatic timezone, seven days, Celsius and km/h. Returned model grid coordinates can differ from the requested point. Current conditions are model estimates and can differ across providers.

| Display | Source and conversion |
| --- | --- |
| Current and feels like | current.temperature_2m and current.apparent_temperature |
| High and low | First local day's daily.temperature_2m_max and temperature_2m_min |
| Temperature units | Apply °F = °C × 1.8 + 32 to the original value before rounding once to whole degrees |
| Humidity, wind, pressure | Current relative humidity, 10 m wind in km/h with eight compass directions, surface pressure rounded to hPa |
| UV, visibility, precipitation | Match current.time to the hourly timestamp at the start of that local hour. Convert meters to km with one decimal. Probability is for any precipitation, separate from amount. |
| Sunrise and sunset | First day's local sunrise and sunset |
| Forecasts | The hourly view defaults to 24 hours. Choose 48 Hours or 7 Days to see more of the same response. |

The hourly list starts at the selected city's current local hour. **7 Days** runs to the end of the last forecast date, so it usually contains fewer than 168 hours. Date markers identify local midnight. Swipe, use the arrow buttons or focus the list and use the keyboard. Choosing a duration or city returns to the start. Duration changes do not request new data.

Missing readings show a dash. The app checks for refresh every 15 seconds and when the tab becomes visible. Each successful weather or air response is fresh for 15 minutes from retrieval. Failed refreshes are retried after one minute. Auto uses WMO codes and daylight flags. Preview affects only visuals and resets to Auto on a new selection.

## API cache and manual refresh

**Refresh Weather** requests fresh weather and air quality for the current selection, including when a valid cache entry exists. Its 60-second cooldown survives reloads when localStorage is available. Refreshing a device position reuses the current in-memory fix without requesting permission again. Updated times show the last successful retrieval in the selected location's timezone, separately from the provider's model time. Reading from cache preserves the original retrieval time.

| Data | Fresh for | Persistent entry limit |
| --- | --- | --- |
| City weather | 15 minutes | 10 |
| City air quality | 15 minutes | 10 |
| City search results | 24 hours | 24 |

- Entries under `cloudify.api.v1.` are separated by endpoint and public city ID plus coordinates. City searches use the case-normalized query and optional country filter. The default Kadi lookup uses an India filter, so a first unrestricted Kadi search has a distinct key. A reload still starts at Kadi.
- The existing scheduler checks both expiration times. Cache hits do not restart the clock. Hourly and daily lists advance with the location's clock even across a cached midnight. The next fetch replenishes the remaining forecast window.
- A failed request can show same-location data less than a day old with an **Outdated** warning. New requests never extend an expired entry unless they succeed. The cache does not provide offline access to the site files themselves.
- GPS weather, air quality and GPS-derived city lookups stay in page memory. Reverse geocoding bypasses the cache. A blocked or full storage area falls back to a bounded memory cache. This fallback does not survive reloads.
- Entries are limited to 65,536 serialized characters each. Older entries are pruned at startup and on writes. Invalid responses are discarded. Only API cache keys are evicted.
- Simultaneous callers share in-flight requests. When supported, Web Locks also coordinate public cache fills across same-origin tabs. Without Web Locks, deduplication is per page.

### Request-count check

Chrome DevTools Protocol Network events with the browser HTTP cache disabled measured 21 Open-Meteo requests before caching and 7 after caching. The test used a cold Kadi load, two reloads, Tokyo, Kadi, Tokyo and a final reload. All three warm reloads made zero Open-Meteo requests. This is a scenario-specific result.

## Phase 6 motion and appearance

Use the pause/play button beside Today's highlights to control motion. The preference is stored as `cloudify.motion` in localStorage. If storage is blocked, it lasts for the current page. System reduced motion takes priority and disables the button. Turning motion off leaves the photos, readings and controls available, uses immediate photo changes and suppresses animated UI feedback.

Auto uses the existing weather code and daylight flag. Clear days have drifting sunlight, clouds have two mist layers, storms have rain and a slow glow, snow varies in size and drift, and clear nights have twinkling stars. Cloud, rain, storm and snow photos keep a darker overlay after sunset. Automatic rain density uses the current precipitation amount in mm, with a visual upper limit at 2 mm per reported interval. Manual preview uses a fixed visual intensity and leaves weather and air readings untouched.

For production, change `<label id="preview">` to `<label id="preview" hidden>` in app/templates/index.html. Keep the select in the DOM with Auto first. The separate motion button stays available.

### Cinematic effects and interactions

Sunny days use moving rays and a narrow heat shimmer where SVG backdrop filters are supported. Clouds drift in two layers. Diagonal rain includes droplets on the current conditions card. Storms combine moving clouds and slow lightning glows. Snow adds drifting flakes and frosted edges. Clear nights include a moon halo, stars and an occasional meteor.

The dashboard remains interactive during the logo entrance, staggered card reveals and location changes. When a reading changes in the same unit, a decorative overlay counts from the previous temperature for up to 520 ms. The underlying text immediately contains the final value. Changing units cancels the count. The hero icon floats, weekly bars expand, and the AQI marker glows in its category color.

Mouse parallax requires a fine pointer with hover, a viewport wider than 760 CSS pixels and no touch points. Pointer events share one pending animation frame. Hidden tabs pause CSS animations and clear pointer and temperature work. The motion control and system reduced motion apply to these effects as well.

### Rendering and performance

- app/static/js/theme.js requests each original JPEG on demand, caches its decode promise and keeps the previous layer opaque while the incoming layer fades in over 850 ms. One transition runs at a time. A failed decode exposes the gradient. Reload after restoring a missing file.
- Rain uses 14–48 elements, snow 34 and stars 22 on larger screens. At widths up to 760 CSS pixels the limits are 7–24, 15 and 10 respectively. Weather loops pause when the page is hidden. The effects use CSS animation and the browser's Web Animations API without a JavaScript frame loop or extra API requests.
- app/static/js/main.js skips unchanged markup and text. Loading placeholders reserve space before the first forecast. In a headless Chrome localhost comparison, 20 repeated identical weather renders produced 180 child-list mutations in main before this change and zero afterward. This measures DOM replacements only. It does not establish frame rate, battery usage or memory savings.
- The original photos remain unchanged. Actual decoded image memory depends on browser caching. Test rendering on physical phones and low-power hardware before release.

## Air quality

The dashboard between the hourly and weekly forecasts shows the selected location's US AQI, local model timestamp and six pollutant concentrations. Focus or hover over each information button for a definition. The animated SVG gauge respects reduced motion. Its scale is linear from 0 to 500. Higher readings retain their numeric value and use the right endpoint.

| US AQI | Category |
| --- | --- |
| 0–50 | Good |
| 51–100 | Moderate |
| 101–150 | Unhealthy for Sensitive Groups |
| 151–200 | Unhealthy |
| 201–300 | Very Unhealthy |
| 301+ | Hazardous |

Categories and general activity advice follow [US EPA AirNow](https://www.airnow.gov/aqi/aqi-basics/) and its [particle pollution guide](https://document.airnow.gov/air-quality-guide-for-particle-pollution.pdf). Follow local alerts for current conditions. These are model estimates and may differ from nearby monitoring stations or India's CPCB index. The US index is supplied by the API. Individual pollutant concentrations use their own returned units and do not receive US AQI colors.

### API and attribution

Air quality data comes from [Open-Meteo](https://open-meteo.com/en/docs/air-quality-api) and [CAMS ENSEMBLE](https://confluence.ecmwf.int/spaces/CKB/pages/202173092/). The browser sends the same location coordinates as the weather request to `https://air-quality-api.open-meteo.com/v1/air-quality` with `timezone=auto` and `current=us_aqi,pm2_5,pm10,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone`. No separate GPS request or API key is required for this non-commercial project.

Weather and air quality requests start together. New air data becomes visible only when the corresponding weather location is selected. The shared weather schedule also refreshes air quality. Model timestamps can lag behind the clock and differ from the weather timestamp. Changing temperature units or receiving a GPS locality name does not trigger a new air request.

Missing values or units show a dash. If the air service times out after 15 seconds, returns an error or rate limits requests, weather stays available. A previous reading can remain visible with an outdated warning only for the same coordinates. Scheduled updates and city selections reuse valid readings and request expired or missing data.

## Files

- app/templates/index.html and app/static/css/styles.css define the glass dashboard and responsive controls.
- app/static/js/cache.js handles response lifetimes, storage limits and shared requests.
- app/static/js/api.js handles [forecast](https://open-meteo.com/en/docs), [city search](https://open-meteo.com/en/docs/geocoding-api) and reverse geocoding.
- app/static/js/search.js handles keyboard navigation, saved cities and favorites.
- app/static/js/weather.js maps conditions, units of time, compass directions and UV categories. app/static/js/theme.js handles SVG weather illustrations, cached local images and precipitation effects.
- app/static/js/main.js publishes a frozen location snapshot through getSelectedLocation() and the window event cloudify:location. The event detail contains latitude, longitude, name, state, country and timezone. Before the first successful forecast the snapshot is undefined. Device names can arrive later in a second event. app/static/js/airQuality.js handles parallel air requests, matching results to the confirmed coordinates, and renders the gauge and pollutant cards.
- app/static/js/aqiUtils.js validates the index and defines the category colors, boundaries and activity guidance.

## Backgrounds

Six JPEGs are included in app/static/assets/backgrounds/. Replace any of them with a landscape JPEG using the same lowercase filename. The browser loads each local photo on first use and displays a gradient if it is unavailable. Original Unsplash image links follow.

| File | Photo |
| --- | --- |
| sunny.jpg | [Sunlit fields](https://images.unsplash.com/photo-1470252649378-9c29740c9fa8) |
| cloudy.jpg | [Mountain lake](https://images.unsplash.com/photo-1470770841072-f978cf4d019e) |
| rainy.jpg | [Rainy street](https://images.unsplash.com/photo-1519692933481-e162a57d6721) |
| thunderstorm.jpg | [Lightning](https://images.unsplash.com/photo-1605727216801-e27ce1d0cc28) |
| snowy.jpg | [Snowy city](https://images.unsplash.com/photo-1477601263568-180e2c6d046e) |
| night.jpg | [Starry sky](https://images.unsplash.com/photo-1475274047050-1d0c0975c63e) |
