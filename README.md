# Weather App

A responsive weather forecast app built with plain HTML, CSS and JavaScript. No frameworks, no build step and **no API key**. It is my solution to [The Odin Project: Weather App](https://www.theodinproject.com/lessons/node-path-javascript-weather-app).

Search for a city to see current conditions, the next 24 hours and a 7-day forecast. The page colors change with the weather, and you can switch between °C and °F.

## Features

- Search any city (or tap a quick suggestion)
- Current temperature, conditions, today's high and low
- Hourly forecast for the next 24 hours
- 7-day forecast with a temperature range bar
- Feels like, humidity, wind, chance of rain, sunrise and sunset
- °C / °F toggle (instant, no extra request) that remembers your choice
- Background theme changes with the weather: clear, night, cloudy, rain, storm, snow, fog
- Loading spinner and clear error messages (city not found, network problem)
- Remembers your last search
- Responsive layout for phones, tablets and desktops
- Accessible: labeled form, focus styles, live status messages, reduced-motion support

## Tech

- HTML5, CSS3 (custom properties, grid, flexbox, media queries)
- JavaScript (`fetch`, `async`/`await`, `localStorage`)
- [Open-Meteo](https://open-meteo.com/) geocoding and forecast APIs (free for non-commercial use, no key)

## Getting started

1. Clone the repository:

   git clone https://github.com/zakiya3037/weather-app.git
   cd weather-app
   

2. Open `index.html` in your browser. That's it. You can also use a local server such as `npx serve .` or the VS Code Live Server extension.

## Project structure

```
weather-app/
├── index.html   # page structure
├── style.css    # tokens, weather themes, layout, components
├── script.js    # API calls, data processing, rendering
└── README.md
```

`script.js` is organized into numbered sections: settings, weather codes, API, data processing, formatting, rendering, behavior and start-up.

## How it works

1. `findPlace()` turns the city name into coordinates (geocoding API).
2. `fetchForecast()` requests current, hourly and daily data for those coordinates.
3. `processForecast()` reduces the response to only the fields the UI needs.
4. `renderWeather()` writes the data to the page and sets `body[data-theme]`, which `style.css` uses to change the colors.
5. The API is always queried in metric units. Fahrenheit and mph are calculated in the browser, so the toggle needs no new request.

## Credits

Weather data by [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0).
