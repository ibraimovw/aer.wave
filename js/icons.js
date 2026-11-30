const SVG_NS = 'http://www.w3.org/2000/svg';

const WEATHER_PATHS = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/>',
  cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.7-9h1.8a4.5 4.5 0 1 1 0 9Z"/>',
  fog: '<path d="M4 14h16M6 18h12M3 10h18"/>',
  rain: '<path d="M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.2"/><path d="M8 19v2M12 19v2M16 19v2"/>',
  snow: '<path d="M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.2"/><path d="M8 19h.01M12 20h.01M16 19h.01"/>',
  storm: '<path d="M6 16.3A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 .5 8.9"/><path d="m13 11-3 5h4l-2 5"/>',
};

// Создаёт статичную SVG-иконку погоды по коду WMO
export function createWeatherIcon(code, isDay = true, sizeClass = '') {
  let iconKey = 'rain';
  let colorClass = 'c-sky';

  if (code === 0 || code === 1) {
    iconKey = isDay ? 'sun' : 'moon';
    colorClass = isDay ? 'c-pink' : 'c-blue';
  } else if (code === 2 || code === 3) {
    iconKey = 'cloud';
    colorClass = 'c-sky';
  } else if (code === 45 || code === 48) {
    iconKey = 'fog';
    colorClass = 'c-muted';
  } else if ([71, 73, 75, 77, 85, 86].includes(code)) {
    iconKey = 'snow';
    colorClass = 'c-sky';
  } else if ([95, 96, 99].includes(code)) {
    iconKey = 'storm';
    colorClass = 'c-pink';
  }

  const wrap = document.createElement('span');
  wrap.className = `icon-wrap ${sizeClass} ${colorClass}`.trim();
  wrap.setAttribute('aria-hidden', 'true');

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.innerHTML = WEATHER_PATHS[iconKey];

  wrap.appendChild(svg);
  return wrap;
}
