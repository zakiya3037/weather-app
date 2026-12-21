"use strict";

/* ==========================================================
   Weather App
   Data: Open-Meteo (free, no API key needed)
   Sections: 1 Settings, 2 Weather codes, 3 API, 4 Process data,
             5 Formatting, 6 Render, 7 Behaviour, 8 Start
   ========================================================== */

/* ---------- 1. Settings ---------- */

const GEOCODE_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";

const STORAGE_KEYS = {
  unit: "weather-app:unit",
  city: "weather-app:last-city",
};

/* ---------- 2. Weather codes (WMO) -> label, emoji, page theme ---------- */

function describeWeather(code, isDay) {
  if (code === 0) {
    return { label: "Clear sky", icon: isDay ? "☀️" : "🌙", theme: isDay ? "clear" : "night" };
  }
  if (code === 1) {
    return { label: "Mostly clear", icon: isDay ? "🌤️" : "🌙", theme: isDay ? "clear" : "night" };
  }
  if (code === 2) {
    return { label: "Partly cloudy", icon: isDay ? "⛅" : "☁️", theme: isDay ? "clear" : "night" };
  }
  if (code === 3) return { label: "Overcast", icon: "☁️", theme: "cloudy" };
  if (code === 45 || code === 48) return { label: "Fog", icon: "🌫️", theme: "fog" };
  if (code >= 51 && code <= 57) return { label: "Drizzle", icon: "🌦️", theme: "rain" };
  if (code >= 61 && code <= 67) return { label: "Rain", icon: "🌧️", theme: "rain" };
  if (code >= 71 && code <= 77) return { label: "Snow", icon: "❄️", theme: "snow" };
  if (code >= 80 && code <= 82) return { label: "Rain showers", icon: "🌦️", theme: "rain" };
  if (code === 85 || code === 86) return { label: "Snow showers", icon: "🌨️", theme: "snow" };
  if (code >= 95) return { label: "Thunderstorm", icon: "⛈️", theme: "storm" };
  return { label: "Unknown", icon: "🌡️", theme: "default" };
}

/* ---------- 3. API ---------- */

async function getJson(url) {
  let response;
  try {
    response = await fetch(url);
  } catch {
    throw new Error("Network error. Check your connection and try again.");
  }
  if (!response.ok) {
    throw new Error(`The weather service returned an error (${response.status}).`);
  }
  return response.json();
}

// City name -> coordinates
async function findPlace(query) {
  const url = `${GEOCODE_URL}?name=${encodeURIComponent(query)}&count=1&language=en&format=json`;
  const data = await getJson(url);

  if (!data.results || data.results.length === 0) {
    throw new Error(`Couldn't find "${query}". Check the spelling or try a nearby city.`);
  }

  const place = data.results[0];
  return {
    name: place.name,
    region: [place.admin1, place.country].filter(Boolean).join(", "),
    latitude: place.latitude,
    longitude: place.longitude,
  };
}

// Coordinates -> forecast. Always metric; °F and mph are converted in the browser.
function fetchForecast({ latitude, longitude }) {
  const params = new URLSearchParams({
    latitude,
    longitude,
    current:
      "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day",
    hourly: "temperature_2m,weather_code,precipitation_probability,is_day",
    daily:
      "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset",
    timezone: "auto",
    forecast_days: "7",
  });
  return getJson(`${FORECAST_URL}?${params}`);
}

/* ---------- 4. Process data (keep only what the UI needs) ---------- */

function processForecast(place, raw) {
  const { current, hourly, daily } = raw;

  // Start the hourly strip at the current hour. Times look like "2026-12-21T14:00".
  const currentHour = `${current.time.slice(0, 13)}:00`;
  const found = hourly.time.findIndex((time) => time >= currentHour);
  const start = found === -1 ? 0 : found;

  const hours = hourly.time.slice(start, start + 24).map((time, i) => {
    const index = start + i;
    return {
      time,
      tempC: hourly.temperature_2m[index],
      precip: hourly.precipitation_probability[index] ?? 0,
      ...describeWeather(hourly.weather_code[index], hourly.is_day[index] === 1),
    };
  });

  const days = daily.time.map((date, i) => ({
    date,
    highC: daily.temperature_2m_max[i],
    lowC: daily.temperature_2m_min[i],
    precip: daily.precipitation_probability_max[i] ?? 0,
    sunrise: daily.sunrise[i],
    sunset: daily.sunset[i],
    ...describeWeather(daily.weather_code[i], true),
  }));

  return {
    place,
    current: {
      tempC: current.temperature_2m,
      feelsLikeC: current.apparent_temperature,
      humidity: current.relative_humidity_2m,
      windKph: current.wind_speed_10m,
      ...describeWeather(current.weather_code, current.is_day === 1),
    },
    hours,
    days,
  };
}

/* ---------- 5. Formatting ---------- */

const state = {
  unit: loadFromStorage(STORAGE_KEYS.unit) === "f" ? "f" : "c",
  data: null,
  requestId: 0,
};

const cToF = (c) => (c * 9) / 5 + 32;
const kphToMph = (kph) => kph / 1.609344;

function formatTemp(celsius) {
  const value = state.unit === "f" ? cToF(celsius) : celsius;
  return `${Math.round(value)}°`;
}

function formatWind(kph) {
  return state.unit === "f" ? `${Math.round(kphToMph(kph))} mph` : `${Math.round(kph)} km/h`;
}

// "2026-12-21T14:00" -> "2 PM"; "2026-12-21T06:40" -> "6:40 AM"
function formatClock(isoString, withMinutes) {
  const hours = Number(isoString.slice(11, 13));
  const minutes = isoString.slice(14, 16);
  const suffix = hours < 12 ? "AM" : "PM";
  const hour12 = hours % 12 || 12;
  return withMinutes ? `${hour12}:${minutes} ${suffix}` : `${hour12} ${suffix}`;
}

// "2026-12-21" -> "Mon" (built as a local date so the day never shifts)
function formatDay(dateString, index) {
  if (index === 0) return "Today";
  const [year, month, day] = dateString.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, { weekday: "short" });
}

/* ---------- 6. Render ---------- */

const els = {
  form: document.getElementById("search-form"),
  input: document.getElementById("location-input"),
  status: document.getElementById("status"),
  loader: document.getElementById("loader"),
  empty: document.getElementById("empty"),
  weather: document.getElementById("weather"),
  place: document.getElementById("place-name"),
  region: document.getElementById("region"),
  icon: document.getElementById("current-icon"),
  temp: document.getElementById("current-temp"),
  conditions: document.getElementById("conditions"),
  hiLo: document.getElementById("hi-lo"),
  hourlyList: document.getElementById("hourly-list"),
  dailyList: document.getElementById("daily-list"),
  feelsLike: document.getElementById("feels-like"),
  humidity: document.getElementById("humidity"),
  wind: document.getElementById("wind"),
  precip: document.getElementById("precip"),
  sunrise: document.getElementById("sunrise"),
  sunset: document.getElementById("sunset"),
  unitC: document.getElementById("unit-c"),
  unitF: document.getElementById("unit-f"),
  chips: document.querySelectorAll(".chip"),
};

function makeEl(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function renderUnitToggle() {
  els.unitC.setAttribute("aria-pressed", String(state.unit === "c"));
  els.unitF.setAttribute("aria-pressed", String(state.unit === "f"));
}

function renderHourly(hours) {
  els.hourlyList.replaceChildren(
    ...hours.map((hour, index) => {
      const item = makeEl("li", "hour");
      const icon = makeEl("span", "hour-icon", hour.icon);
      icon.setAttribute("role", "img");
      icon.setAttribute("aria-label", hour.label);
      item.append(
        makeEl("span", "hour-time", index === 0 ? "Now" : formatClock(hour.time, false)),
        icon,
        makeEl("span", "hour-temp", formatTemp(hour.tempC)),
        makeEl("span", "hour-precip", hour.precip >= 20 ? `${hour.precip}%` : "\u00a0")
      );
      return item;
    })
  );
}

function renderDaily(days) {
  const weekLow = Math.min(...days.map((day) => day.lowC));
  const weekHigh = Math.max(...days.map((day) => day.highC));
  const span = weekHigh - weekLow || 1;

  els.dailyList.replaceChildren(
    ...days.map((day, index) => {
      const item = makeEl("li", "day");

      const icon = makeEl("span", "day-icon", day.icon);
      icon.setAttribute("role", "img");
      icon.setAttribute("aria-label", day.label);

      const rain = makeEl("span", "day-precip", day.precip >= 20 ? `${day.precip}%` : "");

      // The bar shows where this day's range sits within the week's range.
      const bar = makeEl("span", "range");
      const fill = makeEl("span", "range-fill");
      fill.style.left = `${((day.lowC - weekLow) / span) * 100}%`;
      fill.style.width = `${Math.max(((day.highC - day.lowC) / span) * 100, 6)}%`;
      bar.append(fill);

      item.append(
        makeEl("span", "day-name", formatDay(day.date, index)),
        icon,
        rain,
        makeEl("span", "day-low", formatTemp(day.lowC)),
        bar,
        makeEl("span", "day-high", formatTemp(day.highC))
      );
      return item;
    })
  );
}

function renderWeather() {
  const { data } = state;
  if (!data) return;

  const { place, current, hours, days } = data;
  const today = days[0];

  els.place.textContent = place.name;
  els.region.textContent = place.region;
  els.icon.textContent = current.icon;
  els.temp.textContent = formatTemp(current.tempC);
  els.conditions.textContent = current.label;
  els.hiLo.textContent = `H: ${formatTemp(today.highC)}   L: ${formatTemp(today.lowC)}`;

  els.feelsLike.textContent = formatTemp(current.feelsLikeC);
  els.humidity.textContent = `${Math.round(current.humidity)}%`;
  els.wind.textContent = formatWind(current.windKph);
  els.precip.textContent = `${today.precip}%`;
  els.sunrise.textContent = formatClock(today.sunrise, true);
  els.sunset.textContent = formatClock(today.sunset, true);

  renderHourly(hours);
  renderDaily(days);

  document.body.dataset.theme = current.theme;
}

function showView(view) {
  // view: "loading" | "weather" | "empty"
  els.loader.hidden = view !== "loading";
  els.weather.hidden = view !== "weather";
  els.empty.hidden = view !== "empty";
}

function setStatus(message, isError = false) {
  els.status.textContent = message;
  els.status.classList.toggle("error", isError);
}

/* ---------- 7. Behaviour ---------- */

async function search(query) {
  const city = query.trim();
  if (!city) return;

  const requestId = ++state.requestId; // ignore slow, outdated responses
  setStatus("");
  showView("loading");

  try {
    const place = await findPlace(city);
    const raw = await fetchForecast(place);
    if (requestId !== state.requestId) return;

    state.data = processForecast(place, raw);
    renderWeather();
    showView("weather");
    saveToStorage(STORAGE_KEYS.city, city);
  } catch (error) {
    if (requestId !== state.requestId) return;
    state.data = null;
    document.body.dataset.theme = "default";
    setStatus(error.message, true);
    showView("empty");
  }
}

function setUnit(unit) {
  state.unit = unit;
  saveToStorage(STORAGE_KEYS.unit, unit);
  renderUnitToggle();
  renderWeather(); // no new request needed
}

els.form.addEventListener("submit", (event) => {
  event.preventDefault();
  search(els.input.value);
});

els.chips.forEach((chip) => {
  chip.addEventListener("click", () => {
    els.input.value = chip.dataset.city;
    search(chip.dataset.city);
  });
});

els.unitC.addEventListener("click", () => setUnit("c"));
els.unitF.addEventListener("click", () => setUnit("f"));

/* localStorage can throw (private mode), so wrap it */
function loadFromStorage(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function saveToStorage(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}

/* ---------- 8. Start ---------- */

renderUnitToggle();
showView("empty");

const lastCity = loadFromStorage(STORAGE_KEYS.city);
if (lastCity) {
  els.input.value = lastCity;
  search(lastCity);
}
