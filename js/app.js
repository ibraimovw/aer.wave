import {DEFAULT_CITIES, fetchWeather, geocodeCities, getWeatherDescription} from './api.js';
import {createWeatherIcon} from './icons.js';

const FAVORITES_KEY = 'aerwave_favorites_v1';
const SETTINGS_KEY = 'aerwave_settings_v1';
const MAX_FAVORITES = 10;

// Загрузка настроек из localStorage
function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        unit: parsed.unit === 'F' ? 'F' : 'C',
        city: parsed.city?.latitude ? parsed.city : DEFAULT_CITIES[0],
      };
    }
  } catch {
    // Игнорируем ошибку чтения
  }

  return {
    unit: 'C',
    city: DEFAULT_CITIES[0],
  };
}

// Загрузка списка избранных городов
function loadFavorites() {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.slice(0, MAX_FAVORITES);
      }
    }
  } catch {
    // При ошибке используем стартовые города
  }

  return DEFAULT_CITIES.slice(0, 3);
}

const initialSettings = loadSettings();

const state = {
  city: initialSettings.city,
  unit: initialSettings.unit,
  activeTab: 'home',
  weather: null,
  favorites: loadFavorites(),
  favoritesWeather: {},
  mobileMenuOpen: false,
};

const els = {
  brandHomeBtn: document.getElementById('brand-home-btn'),
  navTabs: document.querySelectorAll('.topbar-tab[data-tab]'),
  dockTabs: document.querySelectorAll('.dock-btn[data-dock-tab]'),
  drawerTabs: document.querySelectorAll('.drawer-link[data-drawer-tab]'),
  footerTabs: document.querySelectorAll('.footer-link[data-footer-tab]'),
  navFavCount: document.getElementById('nav-fav-count'),
  searchForm: document.getElementById('search-form'),
  cityInput: document.getElementById('city-input'),
  searchResults: document.getElementById('search-results'),
  searchBtn: document.getElementById('search-btn'),
  favToggleBtn: document.getElementById('fav-toggle-btn'),
  unitButtons: document.querySelectorAll('.seg-btn[data-unit]'),
  mobileMenuBtn: document.getElementById('mobile-menu-btn'),
  mobileDrawer: document.getElementById('mobile-drawer'),
  mobileDrawerClose: document.getElementById('mobile-drawer-close'),
  drawerCitySubtitle: document.getElementById('drawer-city-subtitle'),
  statusBanner: document.getElementById('status-banner'),
  homeView: document.getElementById('home-view'),
  favoritesView: document.getElementById('favorites-view'),
  cityRegion: document.getElementById('city-region'),
  cityName: document.getElementById('city-name'),
  currentTemp: document.getElementById('current-temp'),
  currentIcon: document.getElementById('current-icon'),
  currentCondition: document.getElementById('current-condition'),
  currentRangeLine: document.getElementById('current-range-line'),
  hourlySummary: document.getElementById('hourly-summary'),
  hourlyStrip: document.getElementById('hourly-strip'),
  metricFeels: document.getElementById('metric-feels'),
  metricHumidity: document.getElementById('metric-humidity'),
  metricWind: document.getElementById('metric-wind'),
  metricPressure: document.getElementById('metric-pressure'),
  metricSunrise: document.getElementById('metric-sunrise'),
  metricSunset: document.getElementById('metric-sunset'),
  dailyList: document.getElementById('daily-list'),
  favCounterValue: document.getElementById('fav-counter-value'),
  favoritesGrid: document.getElementById('favorites-grid'),
  favoritesEmpty: document.getElementById('favorites-empty'),
  favoritesQuickAdd: document.getElementById('favorites-quick-add'),
  footerCity: document.getElementById('footer-city'),
};

function saveSettings() {
  try {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({
        unit: state.unit,
        city: state.city,
      })
    );
  } catch {
    // Игнорируем ошибку записи
  }
}

function saveFavorites() {
  try {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(state.favorites));
  } catch {
    // Игнорируем ошибку записи
  }
}

function cityIdKey(city) {
  return `${city.latitude.toFixed(2)},${city.longitude.toFixed(2)}`;
}

function sameCity(a, b) {
  if (a.id && b.id && a.id === b.id) return true;
  return (
    Math.abs(a.latitude - b.latitude) < 0.04 &&
    Math.abs(a.longitude - b.longitude) < 0.04
  );
}

// Форматирование температуры без повторного запроса к API
function formatTemp(tempC, unit) {
  const value = unit === 'F' ? (tempC * 9) / 5 + 32 : tempC;
  return `${Math.round(value)}°`;
}

function formatIsoTime(isoStr) {
  const match = /T(\d{2}:\d{2})/.exec(isoStr || '');
  return match ? match[1] : '--:--';
}

function toMinutes(timeStr) {
  const [h, m] = timeStr.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

// Местное время и текущий час выбранного города
function getCityTimeInfo(timezone) {
  try {
    const now = new Date();
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone || 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);

    const get = (type) => parts.find((p) => p.type === type)?.value ?? '00';
    const hour = String(Number(get('hour')) % 24).padStart(2, '0');
    const minute = get('minute');

    return {
      formattedTime: `${hour}:${minute}`,
      currentIsoHour: `${get('year')}-${get('month')}-${get('day')}T${hour}:00`,
    };
  } catch {
    const now = new Date();
    const hour = String(now.getUTCHours()).padStart(2, '0');
    const minute = String(now.getUTCMinutes()).padStart(2, '0');
    return {
      formattedTime: `${hour}:${minute}`,
      currentIsoHour: `${now.toISOString().slice(0, 10)}T${hour}:00`,
    };
  }
}

// Смена фона в зависимости от времени суток в городе
function updateDayPhaseBackground(localTime, sunriseIso, sunsetIso) {
  const nowMinutes = toMinutes(localTime);
  const sunrise = sunriseIso ? toMinutes(formatIsoTime(sunriseIso)) : 6 * 60 + 30;
  const sunset = sunsetIso ? toMinutes(formatIsoTime(sunsetIso)) : 18 * 60 + 30;

  let phase = 'night';
  if (nowMinutes >= sunrise - 45 && nowMinutes < sunrise + 60) {
    phase = 'dawn';
  } else if (nowMinutes >= sunrise + 60 && nowMinutes < sunset - 60) {
    phase = 'day';
  } else if (nowMinutes >= sunset - 60 && nowMinutes < sunset + 45) {
    phase = 'dusk';
  }

  document.body.dataset.phase = phase;
}

// Короткая текстовая сводка на ближайшие 24 часа
function buildDailySummary(next24) {
  const wetHour = next24.find((h) => h.precipProb >= 45);
  let maxWind = 0;

  for (const h of next24) {
    if (h.windSpeed > maxWind) {
      maxWind = h.windSpeed;
    }
  }

  const rainText = wetHour
    ? `Ожидаются осадки около ${formatIsoTime(wetHour.time)}.`
    : 'В ближайшие 24 часа без существенных осадков.';

  const windText =
    maxWind >= 8
      ? ` Ветер до ${Math.round(maxWind)} м/с.`
      : ` Спокойный ветер до ${Math.max(1, Math.round(maxWind))} м/с.`;

  return `${rainText}${windText}`;
}

function formatDayParts(dateStr, index) {
  const [year, month, day] = dateStr.split('-').map(Number);
  const utcDate = new Date(Date.UTC(year, (month ?? 1) - 1, day ?? 1, 12, 0, 0));

  const weekday =
    index === 0
      ? 'Сегодня'
      : new Intl.DateTimeFormat('ru-RU', {weekday: 'short', timeZone: 'UTC'}).format(utcDate);

  const dateLabel = new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(utcDate);

  return {weekday, dateLabel};
}

function showBanner(message) {
  if (!message) {
    els.statusBanner.hidden = true;
    els.statusBanner.textContent = '';
    return;
  }

  els.statusBanner.textContent = message;
  els.statusBanner.hidden = false;
}

function hideSearchResults() {
  els.searchResults.hidden = true;
  els.searchResults.replaceChildren();
}

function setMobileMenu(open) {
  state.mobileMenuOpen = open;
  els.mobileDrawer.hidden = !open;
  els.mobileDrawer.setAttribute('aria-hidden', String(!open));
  els.mobileMenuBtn.setAttribute('aria-expanded', String(open));
  document.body.style.overflow = open ? 'hidden' : '';
}

function syncFavoriteControls() {
  const isFav = state.favorites.some((item) => sameCity(item, state.city));
  els.favToggleBtn.classList.toggle('fav-active', isFav);

  const label = isFav ? 'Убрать из избранного' : 'Добавить в избранное';
  els.favToggleBtn.title = label;
  els.favToggleBtn.setAttribute('aria-label', label);

  els.navFavCount.textContent = String(state.favorites.length);
  els.favCounterValue.textContent = String(state.favorites.length);
}

function syncUnitButtons() {
  els.unitButtons.forEach((btn) => {
    const isActive = btn.dataset.unit === state.unit;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-pressed', String(isActive));
  });
}

function switchTab(tabName) {
  state.activeTab = tabName;

  els.homeView.hidden = tabName !== 'home';
  els.favoritesView.hidden = tabName !== 'favorites';

  els.navTabs.forEach((btn) => {
    const isActive = btn.dataset.tab === tabName;
    btn.classList.toggle('active', isActive);
    if (isActive) {
      btn.setAttribute('aria-current', 'page');
    } else {
      btn.removeAttribute('aria-current');
    }
  });

  els.dockTabs.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.dockTab === tabName);
  });

  els.drawerTabs.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.drawerTab === tabName);
  });

  els.footerTabs.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.footerTab === tabName);
  });

  if (tabName === 'favorites') {
    loadFavoritesWeather();
    renderFavorites();
  }
}

// Отрисовка главного экрана: герой, 24 часа, 7 дней и показатели
function renderWeather() {
  if (!state.weather) return;

  const {city, weather, unit} = state;
  const {current, hourly, daily, timezone} = weather;
  const today = daily[0];
  const timeInfo = getCityTimeInfo(timezone);

  updateDayPhaseBackground(timeInfo.formattedTime, today?.sunrise, today?.sunset);

  const regionLine = [city.admin1, city.country].filter(Boolean).join(', ');
  els.cityRegion.textContent = regionLine
    ? `${regionLine} · ${timeInfo.formattedTime}`
    : `Местное время · ${timeInfo.formattedTime}`;
  els.cityName.textContent = city.name;
  els.footerCity.textContent = [city.name, city.country].filter(Boolean).join(', ');
  els.drawerCitySubtitle.textContent = [city.name, city.country].filter(Boolean).join(' · ');

  els.currentTemp.textContent = formatTemp(current.temperature, unit);
  els.currentCondition.textContent = getWeatherDescription(current.weatherCode);

  if (today) {
    els.currentRangeLine.textContent = `Макс.: ${formatTemp(today.tempMax, unit)}, мин.: ${formatTemp(today.tempMin, unit)}`;
  } else {
    els.currentRangeLine.textContent = `Ощущается как ${formatTemp(current.apparentTemperature, unit)}`;
  }

  const iconNode = createWeatherIcon(current.weatherCode, current.isDay, '');
  els.currentIcon.replaceWith(iconNode);
  iconNode.id = 'current-icon';
  els.currentIcon = iconNode;

  // Почасовой прогноз на 24 часа и текстовая сводка
  const startIdx = hourly.findIndex((h) => h.time >= timeInfo.currentIsoHour);
  const next24 = hourly.slice(startIdx >= 0 ? startIdx : 0, (startIdx >= 0 ? startIdx : 0) + 24);
  els.hourlySummary.textContent = buildDailySummary(next24);

  const hourFragment = document.createDocumentFragment();
  for (let i = 0; i < next24.length; i++) {
    const h = next24[i];
    const hourCard = document.createElement('div');
    hourCard.className = 'hour-item';

    const labelEl = document.createElement('span');
    labelEl.className = 'hour-label';
    labelEl.textContent = i === 0 ? 'Сейчас' : formatIsoTime(h.time).slice(0, 2);

    const iconEl = createWeatherIcon(h.weatherCode, h.isDay, '');

    const tempEl = document.createElement('span');
    tempEl.className = 'hour-temp mono';
    tempEl.textContent = formatTemp(h.temperature, unit);

    hourCard.append(labelEl, iconEl, tempEl);
    hourFragment.appendChild(hourCard);
  }
  els.hourlyStrip.replaceChildren(hourFragment);

  // Показатели и время солнца
  els.metricFeels.textContent = formatTemp(current.apparentTemperature, unit);
  els.metricHumidity.textContent = `${Math.round(current.humidity)}%`;
  els.metricWind.textContent = `${Math.round(current.windSpeed)} м/с`;
  els.metricPressure.textContent = `${Math.round(current.pressure)} гПа`;
  els.metricSunrise.textContent = today ? formatIsoTime(today.sunrise) : '--:--';
  els.metricSunset.textContent = today ? formatIsoTime(today.sunset) : '--:--';

  // Прогноз на 7 дней
  const days = daily.slice(0, 7);
  let minWeek = days[0]?.tempMin ?? 0;
  let maxWeek = days[0]?.tempMax ?? 0;
  for (let i = 1; i < days.length; i++) {
    if (days[i].tempMin < minWeek) minWeek = days[i].tempMin;
    if (days[i].tempMax > maxWeek) maxWeek = days[i].tempMax;
  }
  const span = Math.max(1, maxWeek - minWeek);

  const dailyFragment = document.createDocumentFragment();
  for (let i = 0; i < days.length; i++) {
    const day = days[i];
    const {weekday, dateLabel} = formatDayParts(day.date, i);

    const row = document.createElement('div');
    row.className = 'daily-row';

    const dayCol = document.createElement('div');
    dayCol.className = 'daily-day-col';

    const weekdayEl = document.createElement('span');
    weekdayEl.className = 'daily-weekday';
    weekdayEl.textContent = weekday;

    const dateEl = document.createElement('span');
    dateEl.className = 'daily-date';
    dateEl.textContent = dateLabel;

    dayCol.append(weekdayEl, dateEl);

    const condCol = document.createElement('div');
    condCol.className = 'daily-cond-col';

    const condIcon = createWeatherIcon(day.weatherCode, true, 'sm');
    const condText = document.createElement('span');
    condText.className = 'daily-desc';
    condText.textContent = getWeatherDescription(day.weatherCode);

    condCol.append(condIcon, condText);

    const tempsCol = document.createElement('div');
    tempsCol.className = 'daily-temps-col';

    const minEl = document.createElement('span');
    minEl.className = 'daily-temp-min mono';
    minEl.textContent = formatTemp(day.tempMin, unit);

    const barTrack = document.createElement('div');
    barTrack.className = 'daily-bar-track';

    const barFill = document.createElement('div');
    barFill.className = 'daily-bar-fill';
    const leftPct = ((day.tempMin - minWeek) / span) * 100;
    const widthPct = Math.max(8, ((day.tempMax - day.tempMin) / span) * 100);
    barFill.style.left = `${leftPct}%`;
    barFill.style.width = `${widthPct}%`;
    barTrack.appendChild(barFill);

    const maxEl = document.createElement('span');
    maxEl.className = 'daily-temp-max mono';
    maxEl.textContent = formatTemp(day.tempMax, unit);

    tempsCol.append(minEl, barTrack, maxEl);
    row.append(dayCol, condCol, tempsCol);
    dailyFragment.appendChild(row);
  }

  els.dailyList.replaceChildren(dailyFragment);
  syncFavoriteControls();
}

function loadFavoritesWeather() {
  for (const fav of state.favorites) {
    const key = cityIdKey(fav);
    if (state.favoritesWeather[key]) continue;

    fetchWeather(fav.latitude, fav.longitude)
      .then((data) => {
        state.favoritesWeather[key] = data;
        if (state.activeTab === 'favorites') {
          renderFavorites();
        }
      })
      .catch(() => {
        // Пропускаем ошибку отдельного города
      });
  }
}

function renderFavorites() {
  syncFavoriteControls();

  if (state.favorites.length === 0) {
    els.favoritesGrid.hidden = true;
    els.favoritesEmpty.hidden = false;

    const quickFragment = document.createDocumentFragment();
    for (const city of DEFAULT_CITIES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-subtle';
      btn.textContent = `+ ${city.name}`;
      btn.addEventListener('click', () => {
        state.favorites.push(city);
        saveFavorites();
        loadFavoritesWeather();
        renderFavorites();
      });
      quickFragment.appendChild(btn);
    }
    els.favoritesQuickAdd.replaceChildren(quickFragment);
    return;
  }

  els.favoritesGrid.hidden = false;
  els.favoritesEmpty.hidden = true;

  const fragment = document.createDocumentFragment();

  for (const fav of state.favorites) {
    const key = cityIdKey(fav);
    const weather = state.favoritesWeather[key];

    const card = document.createElement('article');
    card.className = 'glass-panel fav-card';

    const top = document.createElement('div');
    top.className = 'fav-card-top';

    const titleWrap = document.createElement('div');
    const nameEl = document.createElement('h2');
    nameEl.className = 'section-title';
    nameEl.textContent = fav.name;

    const regionEl = document.createElement('div');
    regionEl.className = 'muted-xs';
    regionEl.textContent = [fav.admin1, fav.country].filter(Boolean).join(' · ');

    titleWrap.append(nameEl, regionEl);

    const weatherWrap = document.createElement('div');
    weatherWrap.className = 'fav-card-weather';

    if (weather) {
      const iconEl = createWeatherIcon(weather.current.weatherCode, weather.current.isDay, 'lg');

      const tempBlock = document.createElement('div');
      tempBlock.className = 'fav-card-temp-block';

      const tempVal = document.createElement('div');
      tempVal.className = 'mono fav-card-temp';
      tempVal.textContent = formatTemp(weather.current.temperature, state.unit);

      const rangeVal = document.createElement('div');
      rangeVal.className = 'muted-xs mono';
      const today = weather.daily[0];
      if (today) {
        rangeVal.textContent = `${formatTemp(today.tempMax, state.unit)} / ${formatTemp(today.tempMin, state.unit)}`;
      }

      tempBlock.append(tempVal, rangeVal);
      weatherWrap.append(iconEl, tempBlock);
    } else {
      const loadingEl = document.createElement('span');
      loadingEl.className = 'muted-xs';
      loadingEl.textContent = 'Загрузка…';
      weatherWrap.appendChild(loadingEl);
    }

    top.append(titleWrap, weatherWrap);

    const descEl = document.createElement('div');
    descEl.className = 'muted-xs';
    descEl.textContent = weather
      ? getWeatherDescription(weather.current.weatherCode)
      : 'Обновление данных…';

    const actions = document.createElement('div');
    actions.className = 'fav-actions';

    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'btn-primary';
    openBtn.textContent = 'Открыть';
    openBtn.addEventListener('click', () => {
      switchTab('home');
      loadCityWeather(fav);
    });

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'btn-subtle';
    removeBtn.textContent = 'Удалить';
    removeBtn.addEventListener('click', () => {
      state.favorites = state.favorites.filter((item) => !sameCity(item, fav));
      saveFavorites();
      renderFavorites();
    });

    actions.append(openBtn, removeBtn);
    card.append(top, descEl, actions);
    fragment.appendChild(card);
  }

  els.favoritesGrid.replaceChildren(fragment);
}

// Выбор конкретного города из результатов поиска
function pickSearchCity(city) {
  hideSearchResults();
  els.cityInput.value = '';
  switchTab('home');
  loadCityWeather(city);
}

// Показ списка подходящих городов под строкой поиска
function showSearchResults(cities) {
  const fragment = document.createDocumentFragment();

  for (const city of cities) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'search-item';

    const title = document.createElement('span');
    title.className = 'search-item-title';
    title.textContent = city.name;

    const sub = document.createElement('span');
    sub.className = 'search-item-sub';
    sub.textContent = [city.admin1, city.country].filter(Boolean).join(', ');

    btn.append(title, sub);
    btn.addEventListener('click', () => pickSearchCity(city));
    fragment.appendChild(btn);
  }

  els.searchResults.replaceChildren(fragment);
  els.searchResults.hidden = false;
}

async function loadCityWeather(city) {
  showBanner(null);
  els.searchBtn.disabled = true;

  try {
    const weather = await fetchWeather(city.latitude, city.longitude);
    state.city = city;
    state.weather = weather;
    state.favoritesWeather[cityIdKey(city)] = weather;
    saveSettings();
    renderWeather();
  } catch {
    showBanner(
      'Не удалось загрузить погодные данные. Проверьте подключение к сети и попробуйте снова.'
    );
  } finally {
    els.searchBtn.disabled = false;
  }
}

els.searchForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const query = els.cityInput.value.trim();

  if (!query) {
    hideSearchResults();
    showBanner('Введите название города для поиска.');
    return;
  }

  showBanner(null);
  hideSearchResults();
  els.searchBtn.disabled = true;

  try {
    const cities = await geocodeCities(query);
    if (cities.length === 0) {
      showBanner(`Город «${query}» не найден. Проверьте написание и попробуйте ещё раз.`);
      els.searchBtn.disabled = false;
      return;
    }

    if (cities.length === 1) {
      await loadCityWeather(cities[0]);
      els.cityInput.value = '';
    } else {
      showSearchResults(cities);
      els.searchBtn.disabled = false;
    }
  } catch {
    showBanner('Ошибка при поиске города. Попробуйте повторить запрос.');
    els.searchBtn.disabled = false;
  }
});

els.favToggleBtn.addEventListener('click', () => {
  const exists = state.favorites.some((item) => sameCity(item, state.city));

  if (exists) {
    state.favorites = state.favorites.filter((item) => !sameCity(item, state.city));
    showBanner(null);
  } else if (state.favorites.length >= MAX_FAVORITES) {
    showBanner('Можно сохранить не более 10 избранных городов.');
    return;
  } else {
    state.favorites = [state.city, ...state.favorites];
    showBanner(null);
  }

  saveFavorites();
  syncFavoriteControls();
  if (state.activeTab === 'favorites') {
    renderFavorites();
  }
});

els.unitButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const nextUnit = btn.dataset.unit === 'F' ? 'F' : 'C';
    if (state.unit === nextUnit) return;

    state.unit = nextUnit;
    saveSettings();
    syncUnitButtons();
    renderWeather();

    if (state.activeTab === 'favorites') {
      renderFavorites();
    }
  });
});

els.brandHomeBtn.addEventListener('click', () => switchTab('home'));

els.navTabs.forEach((btn) => {
  btn.addEventListener('click', () => {
    switchTab(btn.dataset.tab === 'favorites' ? 'favorites' : 'home');
  });
});

els.dockTabs.forEach((btn) => {
  btn.addEventListener('click', () => {
    switchTab(btn.dataset.dockTab === 'favorites' ? 'favorites' : 'home');
    window.scrollTo({top: 0, behavior: 'smooth'});
  });
});

els.drawerTabs.forEach((btn) => {
  btn.addEventListener('click', () => {
    setMobileMenu(false);
    switchTab(btn.dataset.drawerTab === 'favorites' ? 'favorites' : 'home');
    window.scrollTo({top: 0, behavior: 'smooth'});
  });
});

els.footerTabs.forEach((btn) => {
  btn.addEventListener('click', () => {
    switchTab(btn.dataset.footerTab === 'favorites' ? 'favorites' : 'home');
    window.scrollTo({top: 0, behavior: 'smooth'});
  });
});

els.mobileMenuBtn.addEventListener('click', () => setMobileMenu(true));
els.mobileDrawerClose.addEventListener('click', () => setMobileMenu(false));

document.addEventListener('click', (event) => {
  if (!els.searchForm.contains(event.target)) {
    hideSearchResults();
  }
});

window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    hideSearchResults();
    if (state.mobileMenuOpen) {
      setMobileMenu(false);
    }
  }
});

syncUnitButtons();
syncFavoriteControls();
loadCityWeather(state.city);
