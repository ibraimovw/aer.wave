// Популярные города по умолчанию
export const DEFAULT_CITIES = [
  {
    id: '524901',
    name: 'Москва',
    country: 'Россия',
    admin1: 'Москва',
    latitude: 55.7522,
    longitude: 37.6156,
  },
  {
    id: '498817',
    name: 'Санкт-Петербург',
    country: 'Россия',
    admin1: 'Санкт-Петербург',
    latitude: 59.9386,
    longitude: 30.3141,
  },
  {
    id: '1528675',
    name: 'Бишкек',
    country: 'Кыргызстан',
    admin1: 'Чуйская область',
    latitude: 42.8746,
    longitude: 74.5698,
  },
  {
    id: '2643743',
    name: 'Лондон',
    country: 'Великобритания',
    admin1: 'Англия',
    latitude: 51.5085,
    longitude: -0.1257,
  },
];

// Текстовые описания кодов погоды WMO
export const WMO_DESCRIPTIONS = {
  0: 'Ясно',
  1: 'Преимущественно ясно',
  2: 'Переменная облачность',
  3: 'Пасмурно',
  45: 'Туман',
  48: 'Изморозь / туман',
  51: 'Слабая морось',
  53: 'Умеренная морось',
  55: 'Сильная морось',
  56: 'Ледяная морось',
  57: 'Сильная ледяная морось',
  61: 'Небольшой дождь',
  63: 'Умеренный дождь',
  65: 'Сильный дождь',
  66: 'Ледяной дождь',
  67: 'Сильный ледяной дождь',
  71: 'Небольшой снег',
  73: 'Умеренный снег',
  75: 'Сильный снег',
  77: 'Снежные зёрна',
  80: 'Кратковременный дождь',
  81: 'Ливень',
  82: 'Сильный ливень',
  85: 'Снегопад',
  86: 'Сильный снегопад',
  95: 'Гроза',
  96: 'Гроза с градом',
  99: 'Сильная гроза с градом',
};

export function getWeatherDescription(code) {
  return WMO_DESCRIPTIONS[code] ?? 'Переменная погода';
}

// Поиск до 5 подходящих городов через Open-Meteo Geocoding API
export async function geocodeCities(cityName) {
  const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
  url.searchParams.set('name', cityName.trim());
  url.searchParams.set('count', '5');
  url.searchParams.set('language', 'ru');
  url.searchParams.set('format', 'json');

  const response = await fetch(url.toString());
  if (!response.ok) {
    throw new Error(`Ошибка геокодирования: ${response.status}`);
  }

  const data = await response.json();
  if (!data.results || data.results.length === 0) {
    return [];
  }

  return data.results.map((city) => ({
    id: String(city.id),
    name: city.name,
    country: city.country ?? '',
    admin1: city.admin1 ?? '',
    latitude: city.latitude,
    longitude: city.longitude,
  }));
}

// Загрузка текущей погоды, почасового прогноза и прогноза на 7 дней
export async function fetchWeather(latitude, longitude) {
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.searchParams.set('latitude', latitude.toFixed(4));
  url.searchParams.set('longitude', longitude.toFixed(4));
  url.searchParams.set(
    'current',
    'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,pressure_msl,wind_speed_10m'
  );
  url.searchParams.set(
    'hourly',
    'temperature_2m,weather_code,precipitation_probability,wind_speed_10m,is_day'
  );
  url.searchParams.set(
    'daily',
    'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset'
  );
  url.searchParams.set('forecast_days', '7');
  url.searchParams.set('wind_speed_unit', 'ms');
  url.searchParams.set('timezone', 'auto');

  const response = await fetch(url.toString());
  if (!response.ok) {
    throw new Error(`Ошибка погодного API: ${response.status}`);
  }

  const raw = await response.json();

  const hourly = [];
  for (let i = 0; i < raw.hourly.time.length; i++) {
    hourly.push({
      time: raw.hourly.time[i],
      temperature: raw.hourly.temperature_2m[i] ?? 0,
      weatherCode: raw.hourly.weather_code[i] ?? 0,
      precipProb: raw.hourly.precipitation_probability?.[i] ?? 0,
      windSpeed: raw.hourly.wind_speed_10m?.[i] ?? 0,
      isDay: (raw.hourly.is_day?.[i] ?? 1) === 1,
    });
  }

  const daily = [];
  for (let i = 0; i < raw.daily.time.length; i++) {
    daily.push({
      date: raw.daily.time[i],
      weatherCode: raw.daily.weather_code[i] ?? 0,
      tempMax: raw.daily.temperature_2m_max[i] ?? 0,
      tempMin: raw.daily.temperature_2m_min[i] ?? 0,
      sunrise: raw.daily.sunrise?.[i] ?? '',
      sunset: raw.daily.sunset?.[i] ?? '',
    });
  }

  return {
    timezone: raw.timezone || 'UTC',
    current: {
      temperature: raw.current.temperature_2m,
      apparentTemperature: raw.current.apparent_temperature,
      humidity: raw.current.relative_humidity_2m,
      windSpeed: raw.current.wind_speed_10m,
      pressure: raw.current.pressure_msl,
      weatherCode: raw.current.weather_code,
      isDay: raw.current.is_day === 1,
    },
    hourly,
    daily,
  };
}
