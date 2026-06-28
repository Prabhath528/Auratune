/* Weather widget + the "what to listen to right now" suggestion fetch.
   Geolocation is requested once per page load; if the person denies it
   (or it's unavailable) we fall back to showing "any weather" tracks so
   the Home page never ends up empty. */

const WeatherWidget = {
  lastCoords: null,

  async load() {
    const card = document.getElementById("weather-card");
    if (!card) return { tracks: [] };

    card.classList.add("is-loading");
    card.classList.remove("is-error");
    this.renderLoading(card);

    if (!("geolocation" in navigator)) {
      return this.renderUnavailable(card, "Your browser doesn't support location, so here's a general mix instead.");
    }

    try {
      const coords = await this.getPosition();
      this.lastCoords = coords;
      const weather = await API.currentWeather(coords.lat, coords.lon);
      this.renderWeather(card, weather);

      const tracks = await API.suggestedTracks(coords.lat, coords.lon, 12);
      return { tracks, weather };
    } catch (err) {
      const message =
        err && err.code === 1
          ? "Location access was blocked, so here's a general mix instead. You can allow it from your browser's site settings."
          : "Couldn't get live weather right now, so here's a general mix instead.";
      return this.renderUnavailable(card, message);
    }
  },

  getPosition() {
    return new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
        (err) => reject(err),
        { timeout: 10000, maximumAge: 10 * 60 * 1000 }
      );
    });
  },

  renderLoading(card) {
    card.innerHTML = `
      <div class="weather-icon">🌤️</div>
      <div class="weather-info">
        <h3>Checking the sky...</h3>
        <p>Allow location access for music that matches the weather outside.</p>
      </div>`;
  },

  renderWeather(card, weather) {
    card.classList.remove("is-loading", "is-error");
    const meta = weatherMeta(weather.mood);
    card.innerHTML = `
      <div class="weather-icon">${meta.icon}</div>
      <div class="weather-info">
        <h3>${Math.round(weather.temperature_c)}&deg;C &middot; ${weather.description}</h3>
        <p>Suggested for ${meta.label.toLowerCase()} weather, right where you are.</p>
      </div>
      <button class="btn btn-outline btn-sm weather-action" id="weather-refresh">Refresh</button>`;
    document.getElementById("weather-refresh")?.addEventListener("click", () => {
      if (typeof onWeatherRefresh === "function") onWeatherRefresh();
    });
  },

  renderUnavailable(card, message) {
    card.classList.remove("is-loading");
    card.classList.add("is-error");
    card.innerHTML = `
      <div class="weather-icon">📍</div>
      <div class="weather-info">
        <h3>Weather mode is off</h3>
        <p>${message}</p>
      </div>
      <button class="btn btn-outline btn-sm weather-action" id="weather-retry">Try again</button>`;
    document.getElementById("weather-retry")?.addEventListener("click", () => {
      if (typeof onWeatherRefresh === "function") onWeatherRefresh();
    });
    return API.browseTracks({ weather_type: "any", limit: 12 }).then((tracks) => ({ tracks, weather: null })).catch(() => ({ tracks: [] }));
  },
};
