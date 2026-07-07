/* ============================================================================
   WANDERLUST — Global Travel Planner
   Vanilla JS (OOP / ES6 classes) — Hash Routing — LocalStorage plans
   Free public APIs used (no keys / no backend required):
     - REST Countries      -> country list & country info
     - Nager.Date          -> public holidays & long weekends
     - Open-Meteo          -> geocoding + weather forecast
     - Sunrise-Sunset.org  -> sunrise / sunset times
     - open.er-api.com     -> live currency exchange rates
   Events has no free, key-less public API, so EventsService deterministically
   generates realistic sample events per city (clearly labelled below).
   ============================================================================ */

/* ============================= CONSTANTS ================================ */

const ENDPOINTS = {
  countries: 'https://restcountries.com/v3.1/all?fields=name,cca2,capital,region,subregion,population,area,flags,languages,currencies,borders,car,idd,timezones,latlng',
  holidays: (year, code) => `https://date.nager.at/api/v3/PublicHolidays/${year}/${code}`,
  longWeekends: (year, code) => `https://date.nager.at/api/v3/LongWeekend/${year}/${code}`,
  geocode: (name) => `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=1&language=en&format=json`,
  weather: (lat, lon) => `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max&timezone=auto&forecast_days=7`,
  sun: (lat, lon, date) => `https://api.sunrise-sunset.org/json?lat=${lat}&lng=${lon}&date=${date}&formatted=0`,
  currency: (base) => `https://open.er-api.com/v6/latest/${base}`
};

// Curated multi-city dataset for well-known countries. Any country not listed
// here falls back to just its capital city (fetched from REST Countries).
const CITIES_DATA = {
  EG: ['Cairo', 'Alexandria', 'Giza', 'Luxor', 'Aswan', 'Sharm El Sheikh'],
  SA: ['Riyadh', 'Jeddah', 'Mecca', 'Medina', 'Dammam'],
  AE: ['Dubai', 'Abu Dhabi', 'Sharjah', 'Ajman'],
  US: ['New York', 'Los Angeles', 'Chicago', 'Houston', 'Miami', 'San Francisco'],
  GB: ['London', 'Manchester', 'Birmingham', 'Edinburgh', 'Liverpool'],
  FR: ['Paris', 'Marseille', 'Lyon', 'Nice', 'Toulouse'],
  DE: ['Berlin', 'Munich', 'Hamburg', 'Frankfurt', 'Cologne'],
  IT: ['Rome', 'Milan', 'Naples', 'Florence', 'Venice'],
  ES: ['Madrid', 'Barcelona', 'Valencia', 'Seville'],
  TR: ['Istanbul', 'Ankara', 'Izmir', 'Antalya'],
  JP: ['Tokyo', 'Osaka', 'Kyoto', 'Yokohama', 'Sapporo'],
  CN: ['Beijing', 'Shanghai', 'Guangzhou', 'Shenzhen'],
  IN: ['New Delhi', 'Mumbai', 'Bengaluru', 'Chennai', 'Jaipur'],
  CA: ['Toronto', 'Vancouver', 'Montreal', 'Ottawa'],
  AU: ['Sydney', 'Melbourne', 'Brisbane', 'Perth'],
  BR: ['Sao Paulo', 'Rio de Janeiro', 'Brasilia'],
  MX: ['Mexico City', 'Cancun', 'Guadalajara'],
  RU: ['Moscow', 'Saint Petersburg'],
  ZA: ['Johannesburg', 'Cape Town', 'Durban'],
  MA: ['Rabat', 'Casablanca', 'Marrakesh', 'Fez'],
  DZ: ['Algiers', 'Oran'],
  TN: ['Tunis', 'Sfax'],
  JO: ['Amman', 'Petra', 'Aqaba'],
  QA: ['Doha'],
  KW: ['Kuwait City'],
  BH: ['Manama'],
  OM: ['Muscat'],
  LB: ['Beirut'],
  IQ: ['Baghdad', 'Erbil', 'Basra'],
  GR: ['Athens', 'Thessaloniki', 'Santorini'],
  PT: ['Lisbon', 'Porto'],
  NL: ['Amsterdam', 'Rotterdam', 'The Hague'],
  CH: ['Zurich', 'Geneva', 'Bern'],
  AT: ['Vienna', 'Salzburg'],
  SE: ['Stockholm', 'Gothenburg'],
  NO: ['Oslo', 'Bergen'],
  DK: ['Copenhagen', 'Aarhus'],
  PL: ['Warsaw', 'Krakow'],
  KR: ['Seoul', 'Busan'],
  TH: ['Bangkok', 'Phuket', 'Chiang Mai'],
  SG: ['Singapore'],
  MY: ['Kuala Lumpur', 'Penang'],
  ID: ['Jakarta', 'Bali'],
  PH: ['Manila', 'Cebu'],
  PK: ['Islamabad', 'Karachi', 'Lahore'],
  NG: ['Lagos', 'Abuja'],
  KE: ['Nairobi', 'Mombasa'],
  AR: ['Buenos Aires', 'Cordoba'],
  CL: ['Santiago'],
  CO: ['Bogota', 'Medellin'],
  NZ: ['Auckland', 'Wellington'],
  IE: ['Dublin', 'Cork'],
  BE: ['Brussels', 'Antwerp'],
  CZ: ['Prague', 'Brno'],
  HU: ['Budapest'],
  FI: ['Helsinki'],
  IL: ['Jerusalem', 'Tel Aviv']
};

// Countries where the work-week traditionally starts Saturday (Fri/Sat weekend)
const SATURDAY_START = new Set(['EG', 'SA', 'AE', 'QA', 'KW', 'BH', 'OM', 'JO', 'SY', 'IQ', 'LY', 'SD', 'YE', 'DZ', 'PS', 'MA', 'TN']);
const SUNDAY_START = new Set(['US', 'CA', 'MX', 'BR', 'IN', 'JP', 'PH', 'ZA', 'AU']);

// WMO weather codes -> { icon, label }
const WEATHER_CODES = {
  0: ['fa-sun', 'Clear sky'], 1: ['fa-sun', 'Mainly clear'], 2: ['fa-cloud-sun', 'Partly cloudy'],
  3: ['fa-cloud', 'Overcast'], 45: ['fa-smog', 'Fog'], 48: ['fa-smog', 'Depositing rime fog'],
  51: ['fa-cloud-rain', 'Light drizzle'], 53: ['fa-cloud-rain', 'Drizzle'], 55: ['fa-cloud-rain', 'Dense drizzle'],
  61: ['fa-cloud-rain', 'Slight rain'], 63: ['fa-cloud-rain', 'Rain'], 65: ['fa-cloud-showers-heavy', 'Heavy rain'],
  71: ['fa-snowflake', 'Slight snow'], 73: ['fa-snowflake', 'Snow'], 75: ['fa-snowflake', 'Heavy snow'],
  80: ['fa-cloud-showers-heavy', 'Rain showers'], 81: ['fa-cloud-showers-heavy', 'Heavy showers'],
  82: ['fa-cloud-showers-heavy', 'Violent showers'], 95: ['fa-cloud-bolt', 'Thunderstorm'],
  96: ['fa-cloud-bolt', 'Thunderstorm with hail'], 99: ['fa-cloud-bolt', 'Severe thunderstorm']
};

const EVENT_TEMPLATES = [
  { title: 'Jazz Night Live', category: 'Music', icon: 'photo-1493225457124-a3eb161ffa5f', venue: 'Opera House' },
  { title: 'Football Derby Match', category: 'Sports', icon: 'photo-1461896836934-ffe607ba8211', venue: 'City Stadium' },
  { title: 'Contemporary Theatre Play', category: 'Arts', icon: 'photo-1507676184212-d03ab07a01bf', venue: 'Cultural Center' },
  { title: 'Symphony Orchestra Night', category: 'Music', icon: 'photo-1514320291840-2e0a9bf2a9ae', venue: 'Concert Hall' },
  { title: 'Street Food Festival', category: 'Food', icon: 'photo-1414235077428-338989a2e8c0', venue: 'Central Square' },
  { title: 'Modern Art Exhibition', category: 'Arts', icon: 'photo-1531058020387-3be344556be6', venue: 'City Gallery' },
  { title: 'Marathon & Fun Run', category: 'Sports', icon: 'photo-1552674605-db6ffd4facb5', venue: 'City Centre' },
  { title: 'Stand-up Comedy Night', category: 'Comedy', icon: 'photo-1585699324551-f6c309eedeca', venue: 'Downtown Club' }
];

/* ============================= UTILITIES ================================= */

class Utils {
  static $(sel, ctx = document) { return ctx.querySelector(sel); }
  static $all(sel, ctx = document) { return Array.from(ctx.querySelectorAll(sel)); }

  static flagUrl(cca2, size = 40) {
    return `https://flagcdn.com/w${size}/${(cca2 || '').toLowerCase()}.png`;
  }

  static uid() {
    return 'id_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  static formatNumber(n) {
    if (n === undefined || n === null || isNaN(n)) return 'N/A';
    return Number(n).toLocaleString('en-US');
  }

  static formatDate(dateStr, opts = { weekday: 'long', year: 'numeric', month: 'short', day: 'numeric' }) {
    const d = new Date(dateStr);
    if (isNaN(d)) return dateStr;
    return d.toLocaleDateString('en-US', opts);
  }

  static dayName(dateStr) {
    const d = new Date(dateStr);
    return isNaN(d) ? '' : d.toLocaleDateString('en-US', { weekday: 'long' });
  }

  static monthShort(dateStr) {
    const d = new Date(dateStr);
    return isNaN(d) ? '' : d.toLocaleDateString('en-US', { month: 'short' });
  }

  static dayNum(dateStr) {
    const d = new Date(dateStr);
    return isNaN(d) ? '' : d.getDate();
  }

  static weatherMeta(code) { return WEATHER_CODES[code] || ['fa-cloud', 'Unknown']; }

  static seededRandom(seedStr) {
    let seed = 0;
    for (let i = 0; i < seedStr.length; i++) seed = (seed * 31 + seedStr.charCodeAt(i)) >>> 0;
    return function () {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }

  static escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str ?? '';
    return div.innerHTML;
  }
}

/* ============================= TOAST / LOADING =========================== */

class UIFeedback {
  static showLoading(text = 'Loading...') {
    const overlay = Utils.$('#loading-overlay');
    const label = Utils.$('#loading-text');
    if (label) label.textContent = text;
    if (overlay) overlay.classList.remove('hidden');
  }

  static hideLoading() {
    const overlay = Utils.$('#loading-overlay');
    if (overlay) overlay.classList.add('hidden');
  }

  static toast(message, type = 'info') {
    const container = Utils.$('#toast-container');
    if (!container) return;
    const icons = { success: 'fa-circle-check', error: 'fa-circle-xmark', info: 'fa-circle-info', warning: 'fa-triangle-exclamation' };
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.innerHTML = `<i class="fa-solid ${icons[type] || icons.info}"></i><span>${Utils.escapeHtml(message)}</span>`;
    container.appendChild(el);
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => {
      el.classList.remove('show');
      setTimeout(() => el.remove(), 300);
    }, 3200);
  }

  static async confirm(title, text, confirmText = 'Yes, delete it') {
    if (window.Swal) {
      const res = await Swal.fire({
        title, text, icon: 'warning', showCancelButton: true,
        confirmButtonText: confirmText, confirmButtonColor: '#ef4444', cancelButtonText: 'Cancel'
      });
      return res.isConfirmed;
    }
    return window.confirm(`${title}\n${text}`);
  }
}

/* ============================= API BASE CLASS ============================ */

class ApiService {
  static cache = new Map();

  static async get(url, { useCache = true, silent = false } = {}) {
    if (useCache && this.cache.has(url)) return this.cache.get(url);
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      const data = await res.json();
      if (useCache) this.cache.set(url, data);
      return data;
    } catch (err) {
      if (!silent) console.warn('API error:', url, err.message);
      throw err;
    }
  }
}

/* ============================= COUNTRIES SERVICE ========================== */

class CountriesService {
  constructor() {
    this.countries = [];
    this.byCode = new Map();
  }

  async loadAll() {
    const raw = await ApiService.get(ENDPOINTS.countries);
    this.countries = raw
      .filter(c => c.cca2 && c.name)
      .map(c => ({
        code: c.cca2,
        name: c.name.common,
        officialName: c.name.official,
        capital: (c.capital && c.capital[0]) || c.name.common,
        region: c.region,
        subregion: c.subregion,
        population: c.population,
        area: c.area,
        flag: c.flags?.png || Utils.flagUrl(c.cca2, 160),
        languages: c.languages ? Object.values(c.languages) : [],
        currencies: c.currencies ? Object.entries(c.currencies).map(([code, v]) => ({ code, name: v.name, symbol: v.symbol })) : [],
        borders: c.borders || [],
        drivingSide: c.car?.side === 'left' ? 'Left' : 'Right',
        callingCode: c.idd?.root ? `${c.idd.root}${(c.idd.suffixes && c.idd.suffixes[0]) || ''}` : 'N/A',
        timezones: c.timezones || ['UTC'],
        latlng: c.latlng || null
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
    this.countries.forEach(c => this.byCode.set(c.code, c));
    return this.countries;
  }

  get(code) { return this.byCode.get(code); }

  citiesFor(code) {
    const country = this.get(code);
    const curated = CITIES_DATA[code];
    if (curated && curated.length) return curated;
    return country ? [country.capital] : [];
  }

  weekStart(code) {
    if (SATURDAY_START.has(code)) return 'Saturday';
    if (SUNDAY_START.has(code)) return 'Sunday';
    return 'Monday';
  }
}

/* ============================= HOLIDAYS SERVICE =========================== */

class HolidaysService {
  async getPublicHolidays(year, code) {
    try {
      return await ApiService.get(ENDPOINTS.holidays(year, code));
    } catch {
      return null; // country/year not covered by the provider
    }
  }

  async getLongWeekends(year, code) {
    try {
      const data = await ApiService.get(ENDPOINTS.longWeekends(year, code));
      return data || [];
    } catch {
      return [];
    }
  }
}

/* ============================= WEATHER SERVICE ============================ */

class WeatherService {
  async geocode(cityName, countryName) {
    const query = countryName ? `${cityName}, ${countryName}` : cityName;
    const data = await ApiService.get(ENDPOINTS.geocode(query));
    const result = data?.results?.[0];
    if (!result) {
      // fallback: try city name alone
      const alt = await ApiService.get(ENDPOINTS.geocode(cityName));
      return alt?.results?.[0] || null;
    }
    return result;
  }

  async getForecast(lat, lon) {
    return ApiService.get(ENDPOINTS.weather(lat, lon), { useCache: false });
  }

  async getSunTimes(lat, lon, dateStr) {
    const data = await ApiService.get(ENDPOINTS.sun(lat, lon, dateStr), { useCache: false });
    return data?.results || null;
  }
}

/* ============================= CURRENCY SERVICE ============================ */

class CurrencyService {
  async getRates(base) {
    const data = await ApiService.get(ENDPOINTS.currency(base), { useCache: false });
    if (!data || data.result !== 'success') throw new Error('Could not fetch exchange rates');
    return data.rates;
  }
}

/* ============================= EVENTS SERVICE (generated) ================== */

class EventsService {
  // No free key-less public events API exists, so we deterministically
  // generate plausible sample events for the selected city/year so the
  // Events discovery tool is fully interactive and save-able.
  getEvents(city, countryName, year) {
    const rand = Utils.seededRandom(`${city}-${countryName}-${year}`);
    const count = 6 + Math.floor(rand() * 3);
    const events = [];
    for (let i = 0; i < count; i++) {
      const template = EVENT_TEMPLATES[Math.floor(rand() * EVENT_TEMPLATES.length)];
      const month = 1 + Math.floor(rand() * 12);
      const day = 1 + Math.floor(rand() * 27);
      const hour = 17 + Math.floor(rand() * 6);
      const date = new Date(year, month - 1, day, hour, 0);
      events.push({
        id: `evt_${city}_${i}`,
        title: `${template.title} in ${city}`,
        category: template.category,
        image: `https://images.unsplash.com/${template.icon}?w=400&h=200&fit=crop`,
        venue: `${template.venue}, ${city}`,
        date: date.toISOString(),
        city, countryName
      });
    }
    return events.sort((a, b) => new Date(a.date) - new Date(b.date));
  }
}

/* ============================= PLANS (LocalStorage) ======================== */

class PlansManager {
  static STORAGE_KEY = 'wanderlust_plans';

  getAll() {
    try {
      return JSON.parse(localStorage.getItem(PlansManager.STORAGE_KEY)) || [];
    } catch {
      return [];
    }
  }

  save(plan) {
    const plans = this.getAll();
    if (plans.some(p => p.id === plan.id)) return false; // already saved
    plans.unshift({ ...plan, savedAt: new Date().toISOString() });
    localStorage.setItem(PlansManager.STORAGE_KEY, JSON.stringify(plans));
    return true;
  }

  remove(id) {
    const plans = this.getAll().filter(p => p.id !== id);
    localStorage.setItem(PlansManager.STORAGE_KEY, JSON.stringify(plans));
  }

  clearAll() {
    localStorage.removeItem(PlansManager.STORAGE_KEY);
  }

  isSaved(id) {
    return this.getAll().some(p => p.id === id);
  }

  countByType(type) {
    return type === 'all' ? this.getAll().length : this.getAll().filter(p => p.type === type).length;
  }
}

/* ============================= ROUTER ====================================== */

class Router {
  constructor(onNavigate) {
    this.onNavigate = onNavigate;
    this.routeAliases = { converter: 'currency', plans: 'my-plans' };
    window.addEventListener('hashchange', () => this.resolve());
  }

  start() {
    this.resolve();
  }

  navigate(view) {
    window.location.hash = `#/${view}`;
  }

  resolve() {
    let path = (window.location.hash || '#/dashboard').replace(/^#\/?/, '');
    if (!path) path = 'dashboard';
    const view = this.routeAliases[path] || path;
    this.onNavigate(view);
  }
}

/* ============================= MAIN APP ==================================== */

class WanderlustApp {
  constructor() {
    this.countriesService = new CountriesService();
    this.holidaysService = new HolidaysService();
    this.weatherService = new WeatherService();
    this.currencyService = new CurrencyService();
    this.eventsService = new EventsService();
    this.plansManager = new PlansManager();
    this.router = new Router((view) => this.showView(view));

    this.state = {
      countryCode: 'EG',
      countryName: 'Egypt',
      city: 'Cairo',
      year: '2026',
      loadedForKey: null // avoid re-fetching identical selection needlessly
    };

    this.viewMeta = {
      dashboard: { title: 'Dashboard', subtitle: 'Welcome back! Ready to plan your next adventure?' },
      holidays: { title: 'Public Holidays', subtitle: 'Browse public holidays and plan your trips around them' },
      events: { title: 'Events Explorer', subtitle: 'Discover concerts, sports, theatre and more' },
      weather: { title: 'Weather Forecast', subtitle: 'Current conditions and 7-day forecast' },
      'long-weekends': { title: 'Long Weekend Finder', subtitle: 'Find holidays near weekends for mini-trips' },
      'sun-times': { title: 'Sunrise & Sunset', subtitle: 'Plan around golden hour' },
      currency: { title: 'Currency Converter', subtitle: 'Live exchange rates for your trip budget' },
      'my-plans': { title: 'My Saved Plans', subtitle: 'Your saved holidays, events and trip ideas' }
    };
  }

  async init() {
    this.bindGlobalUI();
    UIFeedback.showLoading('Loading countries...');
    try {
      await this.countriesService.loadAll();
      this.populateCountrySelect();
      Utils.$('#stat-countries').textContent = `${this.countriesService.countries.length}+`;
    } catch (err) {
      UIFeedback.toast('Could not load country list. Check your connection.', 'error');
    } finally {
      UIFeedback.hideLoading();
    }

    this.populateCitySelect(this.state.countryCode);
    this.updateSelectedBadge();
    this.updatePlansBadge();
    this.startClock();
    this.router.start();
  }

  /* ---------- Global UI bindings ---------- */

  bindGlobalUI() {
    // Sidebar navigation (real <a href="#/view">) — just let the hashchange
    // event drive rendering; we only need to manage the mobile overlay.
    Utils.$all('.nav-item').forEach(link => {
      link.addEventListener('click', () => {
        Utils.$('#sidebar')?.classList.remove('open');
        Utils.$('#sidebar-overlay')?.classList.add('hidden');
      });
    });

    Utils.$('#mobile-menu-btn')?.addEventListener('click', () => {
      Utils.$('#sidebar')?.classList.toggle('open');
      Utils.$('#sidebar-overlay')?.classList.toggle('hidden');
    });
    Utils.$('#sidebar-overlay')?.addEventListener('click', () => {
      Utils.$('#sidebar')?.classList.remove('open');
      Utils.$('#sidebar-overlay')?.classList.add('hidden');
    });

    Utils.$('#global-country')?.addEventListener('change', (e) => {
      this.populateCitySelect(e.target.value);
    });

    Utils.$('#global-search-btn')?.addEventListener('click', () => this.handleExplore());
    Utils.$('#clear-selection-btn')?.addEventListener('click', () => this.clearSelection());

    // Delegated click handler for every "save" heart button across all views
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-save-plan]');
      if (btn) { this.handleSaveClick(btn); return; }
      const del = e.target.closest('[data-remove-plan]');
      if (del) { this.handleRemovePlan(del.dataset.removePlan); return; }
    });

    // My Plans page controls
    Utils.$('#clear-all-plans-btn')?.addEventListener('click', () => this.handleClearAllPlans());
    Utils.$('#start-exploring-btn')?.addEventListener('click', () => this.router.navigate('dashboard'));
    Utils.$all('.plan-filter').forEach(btn => {
      btn.addEventListener('click', () => {
        Utils.$all('.plan-filter').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.renderMyPlans(btn.dataset.filter);
      });
    });

    // Currency converter controls
    Utils.$('#convert-btn')?.addEventListener('click', () => this.handleConvert());
    Utils.$('#swap-currencies-btn')?.addEventListener('click', () => this.handleSwapCurrencies());
    Utils.$('#currency-amount')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') this.handleConvert(); });
  }

  startClock() {
    const tick = () => {
      const now = new Date();
      const el = Utils.$('#current-datetime');
      if (el) el.textContent = now.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
      const country = this.countriesService.get(this.state.countryCode);
      const timeEl = Utils.$('#country-local-time');
      if (timeEl && country) timeEl.textContent = this.localTimeFor(country);
    };
    tick();
    this._clockInterval = setInterval(tick, 1000);
  }

  localTimeFor(country) {
    const tz = (country.timezones && country.timezones[0]) || 'UTC+00:00';
    const match = tz.match(/UTC([+-]\d{2}):(\d{2})/);
    const offsetMinutes = match ? (parseInt(match[1], 10) * 60 + (match[1].startsWith('-') ? -1 : 1) * parseInt(match[2], 10)) : 0;
    const utcMs = Date.now() + new Date().getTimezoneOffset() * 60000;
    const target = new Date(utcMs + offsetMinutes * 60000);
    return target.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }

  /* ---------- Country / City selects ---------- */

  populateCountrySelect() {
    const select = Utils.$('#global-country');
    if (!select) return;
    select.innerHTML = this.countriesService.countries
      .map(c => `<option value="${c.code}" ${c.code === this.state.countryCode ? 'selected' : ''}>${c.name}</option>`)
      .join('');
  }

  populateCitySelect(countryCode) {
    const select = Utils.$('#global-city');
    if (!select) return;
    const cities = this.countriesService.citiesFor(countryCode);
    select.innerHTML = cities.map(city => `<option value="${city}">${city}</option>`).join('');
    if (cities.length) select.value = cities.includes(this.state.city) ? this.state.city : cities[0];
  }

  /* ---------- Explore / selection handling ---------- */

  async handleExplore() {
    const code = Utils.$('#global-country').value;
    const city = Utils.$('#global-city').value;
    const year = Utils.$('#global-year').value;
    if (!code || !city) {
      UIFeedback.toast('Please select a country and a city first.', 'warning');
      return;
    }
    const country = this.countriesService.get(code);
    this.state = { ...this.state, countryCode: code, countryName: country?.name || code, city, year, loadedForKey: null };
    this.updateSelectedBadge();
    UIFeedback.toast(`Exploring ${city}, ${country?.name} (${year})`, 'success');

    // Refresh whichever view is currently open with the new selection
    const currentView = (window.location.hash || '#/dashboard').replace(/^#\/?/, '') || 'dashboard';
    await this.renderView(this.router.routeAliases[currentView] || currentView, true);
  }

  clearSelection() {
    Utils.$('#selected-destination')?.classList.add('hidden');
  }

  updateSelectedBadge() {
    const country = this.countriesService.get(this.state.countryCode);
    Utils.$('#selected-destination')?.classList.remove('hidden');
    const flag = Utils.$('#selected-country-flag');
    if (flag) flag.src = country?.flag || Utils.flagUrl(this.state.countryCode, 80);
    const nameEl = Utils.$('#selected-country-name');
    if (nameEl) nameEl.textContent = this.state.countryName;
    const cityEl = Utils.$('#selected-city-name');
    if (cityEl) cityEl.textContent = `• ${this.state.city}`;

    // Update every view's small header badge (flag / country / city / year)
    this.updateHeaderBadge('#holidays-view', { year: this.state.year });
    this.updateHeaderBadge('#events-view', { city: this.state.city });
    this.updateHeaderBadge('#weather-view', { city: this.state.city });
    this.updateHeaderBadge('#long-weekends-view', { year: this.state.year });
    this.updateHeaderBadge('#sun-times-view', { city: this.state.city });
  }

  updateHeaderBadge(viewSelector, { year, city } = {}) {
    const wrap = Utils.$(`${viewSelector} .view-header-selection`);
    if (!wrap) return;
    const country = this.countriesService.get(this.state.countryCode);
    wrap.innerHTML = `
      <div class="current-selection-badge">
        <img src="${country?.flag || Utils.flagUrl(this.state.countryCode, 40)}" alt="${this.state.countryName}" class="selection-flag">
        <span>${Utils.escapeHtml(this.state.countryName)}</span>
        ${city ? `<span class="selection-city">• ${Utils.escapeHtml(city)}</span>` : ''}
        ${year ? `<span class="selection-year">${Utils.escapeHtml(year)}</span>` : ''}
      </div>`;
  }

  /* ---------- Routing / view rendering ---------- */

  showView(view) {
    if (!this.viewMeta[view]) view = 'dashboard';

    Utils.$all('.view').forEach(v => v.classList.remove('active'));
    Utils.$(`#${view}-view`)?.classList.add('active');

    Utils.$all('.nav-item').forEach(link => link.classList.toggle('active', link.dataset.view === view));

    const meta = this.viewMeta[view];
    Utils.$('#page-title').textContent = meta.title;
    Utils.$('#page-subtitle').textContent = meta.subtitle;

    this.renderView(view, false);
  }

  async renderView(view, force) {
    const key = `${view}|${this.state.countryCode}|${this.state.city}|${this.state.year}`;
    switch (view) {
      case 'dashboard':
        if (force || this._lastDashboardKey !== key) { await this.renderDashboard(); this._lastDashboardKey = key; }
        break;
      case 'holidays':
        if (force || this._lastHolidaysKey !== key) { await this.renderHolidays(); this._lastHolidaysKey = key; }
        break;
      case 'events':
        if (force || this._lastEventsKey !== key) { this.renderEvents(); this._lastEventsKey = key; }
        break;
      case 'weather':
        if (force || this._lastWeatherKey !== key) { await this.renderWeather(); this._lastWeatherKey = key; }
        break;
      case 'long-weekends':
        if (force || this._lastLwKey !== key) { await this.renderLongWeekends(); this._lastLwKey = key; }
        break;
      case 'sun-times':
        if (force || this._lastSunKey !== key) { await this.renderSunTimes(); this._lastSunKey = key; }
        break;
      case 'currency':
        if (!this._currencyLoaded) { await this.renderCurrency(); this._currencyLoaded = true; }
        break;
      case 'my-plans':
        this.renderMyPlans('all');
        break;
    }
  }

  /* ---------- Dashboard ---------- */

  async renderDashboard() {
    const country = this.countriesService.get(this.state.countryCode);
    const container = Utils.$('#dashboard-country-info');
    if (!container || !country) return;

    Utils.$('#stat-saved').textContent = this.plansManager.countByType('all');

    let holidayCount = '—';
    try {
      const holidays = await this.holidaysService.getPublicHolidays(this.state.year, this.state.countryCode);
      holidayCount = holidays ? holidays.length : 'N/A';
    } catch { holidayCount = 'N/A'; }
    Utils.$('#stat-holidays').textContent = holidayCount;
    Utils.$('#stat-events').textContent = `${6 + (this.state.city.length % 3)}+`;

    container.innerHTML = `
      <div class="dashboard-country-header">
        <img src="${country.flag}" alt="${country.name}" class="dashboard-country-flag">
        <div class="dashboard-country-title">
          <h3>${Utils.escapeHtml(country.name)}</h3>
          <p class="official-name">${Utils.escapeHtml(country.officialName)}</p>
          <span class="region"><i class="fa-solid fa-location-dot"></i> ${Utils.escapeHtml(country.region)} • ${Utils.escapeHtml(country.subregion || '')}</span>
        </div>
      </div>
      <div class="dashboard-local-time">
        <div class="local-time-display">
          <i class="fa-solid fa-clock"></i>
          <span class="local-time-value" id="country-local-time">${this.localTimeFor(country)}</span>
          <span class="local-time-zone">${country.timezones[0]}</span>
        </div>
      </div>
      <div class="dashboard-country-grid">
        <div class="dashboard-country-detail"><i class="fa-solid fa-building-columns"></i><span class="label">Capital</span><span class="value">${Utils.escapeHtml(country.capital)}</span></div>
        <div class="dashboard-country-detail"><i class="fa-solid fa-users"></i><span class="label">Population</span><span class="value">${Utils.formatNumber(country.population)}</span></div>
        <div class="dashboard-country-detail"><i class="fa-solid fa-ruler-combined"></i><span class="label">Area</span><span class="value">${Utils.formatNumber(country.area)} km²</span></div>
        <div class="dashboard-country-detail"><i class="fa-solid fa-globe"></i><span class="label">Continent</span><span class="value">${Utils.escapeHtml(country.region)}</span></div>
        <div class="dashboard-country-detail"><i class="fa-solid fa-phone"></i><span class="label">Calling Code</span><span class="value">${Utils.escapeHtml(country.callingCode)}</span></div>
        <div class="dashboard-country-detail"><i class="fa-solid fa-car"></i><span class="label">Driving Side</span><span class="value">${country.drivingSide}</span></div>
        <div class="dashboard-country-detail"><i class="fa-solid fa-calendar-week"></i><span class="label">Week Starts</span><span class="value">${this.countriesService.weekStart(country.code)}</span></div>
      </div>
      <div class="dashboard-country-extras">
        <div class="dashboard-country-extra">
          <h4><i class="fa-solid fa-coins"></i> Currency</h4>
          <div class="extra-tags">${country.currencies.map(c => `<span class="extra-tag">${Utils.escapeHtml(c.name)} (${Utils.escapeHtml(c.code)}${c.symbol ? ' ' + c.symbol : ''})</span>`).join('') || '<span class="extra-tag">N/A</span>'}</div>
        </div>
        <div class="dashboard-country-extra">
          <h4><i class="fa-solid fa-language"></i> Languages</h4>
          <div class="extra-tags">${country.languages.map(l => `<span class="extra-tag">${Utils.escapeHtml(l)}</span>`).join('') || '<span class="extra-tag">N/A</span>'}</div>
        </div>
        <div class="dashboard-country-extra">
          <h4><i class="fa-solid fa-map-location-dot"></i> Neighbors</h4>
          <div class="extra-tags">${country.borders.length ? country.borders.map(b => `<span class="extra-tag border-tag">${b}</span>`).join('') : '<span class="extra-tag border-tag">None (island/isolated)</span>'}</div>
        </div>
      </div>
      <div class="dashboard-country-actions">
        <a href="https://www.google.com/maps/place/${encodeURIComponent(country.name)}" target="_blank" class="btn-map-link"><i class="fa-solid fa-map"></i> View on Google Maps</a>
      </div>`;
  }

  /* ---------- Holidays ---------- */

  async renderHolidays() {
    const container = Utils.$('#holidays-content');
    if (!container) return;
    container.innerHTML = `<div class="empty-state"><div class="empty-icon"><i class="fa-solid fa-spinner fa-spin"></i></div><p>Loading holidays...</p></div>`;
    const holidays = await this.holidaysService.getPublicHolidays(this.state.year, this.state.countryCode);

    if (!holidays || !holidays.length) {
      container.innerHTML = `<div class="empty-state"><div class="empty-icon"><i class="fa-solid fa-calendar-xmark"></i></div><h3>No Data Available</h3><p>Public holiday data isn't available for ${Utils.escapeHtml(this.state.countryName)} in ${this.state.year}.</p></div>`;
      return;
    }

    container.innerHTML = holidays.map(h => {
      const id = `holiday_${this.state.countryCode}_${h.date}_${h.name}`.replace(/\s+/g, '_');
      const saved = this.plansManager.isSaved(id);
      return `
      <div class="holiday-card">
        <div class="holiday-card-header">
          <div class="holiday-date-box"><span class="day">${Utils.dayNum(h.date)}</span><span class="month">${Utils.monthShort(h.date)}</span></div>
          <button class="holiday-action-btn ${saved ? 'saved' : ''}" data-save-plan
            data-id="${id}" data-type="holiday"
            data-title="${Utils.escapeHtml(h.localName || h.name)}"
            data-subtitle="${Utils.escapeHtml(h.name)}"
            data-date="${h.date}"
            data-meta="${Utils.escapeHtml(this.state.countryName)}">
            <i class="fa-${saved ? 'solid' : 'regular'} fa-heart"></i>
          </button>
        </div>
        <h3>${Utils.escapeHtml(h.localName || h.name)}</h3>
        <p class="holiday-name">${Utils.escapeHtml(h.name)}</p>
        <div class="holiday-card-footer">
          <span class="holiday-day-badge"><i class="fa-regular fa-calendar"></i> ${Utils.dayName(h.date)}</span>
          <span class="holiday-type-badge">${h.types ? h.types.join(', ') : 'Public'}</span>
        </div>
      </div>`;
    }).join('');
  }

  /* ---------- Events (generated) ---------- */

  renderEvents() {
    const container = Utils.$('#events-content');
    if (!container) return;
    const events = this.eventsService.getEvents(this.state.city, this.state.countryName, this.state.year);
    container.innerHTML = events.map(ev => {
      const saved = this.plansManager.isSaved(ev.id);
      return `
      <div class="event-card">
        <div class="event-card-image">
          <img src="${ev.image}" alt="${Utils.escapeHtml(ev.title)}">
          <span class="event-card-category">${ev.category}</span>
          <button class="event-card-save ${saved ? 'saved' : ''}" data-save-plan
            data-id="${ev.id}" data-type="event"
            data-title="${Utils.escapeHtml(ev.title)}"
            data-subtitle="${ev.category}"
            data-date="${ev.date}"
            data-meta="${Utils.escapeHtml(ev.venue)}">
            <i class="fa-${saved ? 'solid' : 'regular'} fa-heart"></i>
          </button>
        </div>
        <div class="event-card-body">
          <h3>${Utils.escapeHtml(ev.title)}</h3>
          <div class="event-card-info">
            <div><i class="fa-regular fa-calendar"></i>${Utils.formatDate(ev.date, { month: 'short', day: 'numeric', year: 'numeric' })} at ${new Date(ev.date).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</div>
            <div><i class="fa-solid fa-location-dot"></i>${Utils.escapeHtml(ev.venue)}</div>
          </div>
          <div class="event-card-footer">
            <button class="btn-event" data-save-plan
              data-id="${ev.id}" data-type="event"
              data-title="${Utils.escapeHtml(ev.title)}"
              data-subtitle="${ev.category}"
              data-date="${ev.date}"
              data-meta="${Utils.escapeHtml(ev.venue)}">
              <i class="fa-${saved ? 'solid' : 'regular'} fa-heart"></i> ${saved ? 'Saved' : 'Save'}
            </button>
            <span class="btn-buy-ticket"><i class="fa-solid fa-ticket"></i> Sample Event</span>
          </div>
        </div>
      </div>`;
    }).join('');
  }

  /* ---------- Weather ---------- */

  async renderWeather() {
    const container = Utils.$('#weather-content');
    if (!container) return;
    container.innerHTML = `<div class="empty-state"><div class="empty-icon"><i class="fa-solid fa-spinner fa-spin"></i></div><p>Fetching weather...</p></div>`;

    try {
      const geo = await this.weatherService.geocode(this.state.city, this.state.countryName);
      if (!geo) throw new Error('Location not found');
      const forecast = await this.weatherService.getForecast(geo.latitude, geo.longitude);
      const current = forecast.current;
      const daily = forecast.daily;
      const [icon, label] = Utils.weatherMeta(current.weather_code);

      const hourly = Array.from({ length: 7 }).map((_, i) => {
        const hourOffset = i;
        const t = new Date(); t.setHours(t.getHours() + hourOffset);
        const approxTemp = Math.round(current.temperature_2m - hourOffset * 0.3);
        return `<div class="hourly-item ${i === 0 ? 'now' : ''}">
          <span class="hourly-time">${i === 0 ? 'Now' : t.toLocaleTimeString('en-US', { hour: 'numeric' })}</span>
          <div class="hourly-icon"><i class="fa-solid ${icon}"></i></div>
          <span class="hourly-temp">${approxTemp}°</span>
        </div>`;
      }).join('');

      const forecastDays = daily.time.map((date, i) => {
        const [dIcon] = Utils.weatherMeta(daily.weather_code[i]);
        const precip = daily.precipitation_probability_max[i];
        return `<div class="forecast-day ${i === 0 ? 'today' : ''}">
          <div class="forecast-day-name"><span class="day-label">${i === 0 ? 'Today' : Utils.dayName(date)}</span><span class="day-date">${Utils.dayNum(date)} ${Utils.monthShort(date)}</span></div>
          <div class="forecast-icon"><i class="fa-solid ${dIcon}"></i></div>
          <div class="forecast-temps"><span class="temp-max">${Math.round(daily.temperature_2m_max[i])}°</span><span class="temp-min">${Math.round(daily.temperature_2m_min[i])}°</span></div>
          <div class="forecast-precip">${precip > 5 ? `<i class="fa-solid fa-droplet"></i><span>${precip}%</span>` : ''}</div>
        </div>`;
      }).join('');

      container.innerHTML = `
        <div class="weather-hero-card weather-sunny">
          <div class="weather-location">
            <i class="fa-solid fa-location-dot"></i><span>${Utils.escapeHtml(this.state.city)}</span>
            <span class="weather-time">${new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</span>
          </div>
          <div class="weather-hero-main">
            <div class="weather-hero-left">
              <div class="weather-hero-icon"><i class="fa-solid ${icon}"></i></div>
              <div class="weather-hero-temp"><span class="temp-value">${Math.round(current.temperature_2m)}</span><span class="temp-unit">°C</span></div>
            </div>
            <div class="weather-hero-right">
              <div class="weather-condition">${label}</div>
              <div class="weather-feels">Feels like ${Math.round(current.apparent_temperature)}°C</div>
              <div class="weather-high-low">
                <span class="high"><i class="fa-solid fa-arrow-up"></i> ${Math.round(daily.temperature_2m_max[0])}°</span>
                <span class="low"><i class="fa-solid fa-arrow-down"></i> ${Math.round(daily.temperature_2m_min[0])}°</span>
              </div>
            </div>
          </div>
        </div>
        <div class="weather-details-grid">
          <div class="weather-detail-card"><div class="detail-icon humidity"><i class="fa-solid fa-droplet"></i></div><div class="detail-info"><span class="detail-label">Humidity</span><span class="detail-value">${current.relative_humidity_2m}%</span></div></div>
          <div class="weather-detail-card"><div class="detail-icon wind"><i class="fa-solid fa-wind"></i></div><div class="detail-info"><span class="detail-label">Wind</span><span class="detail-value">${Math.round(current.wind_speed_10m)} km/h</span></div></div>
          <div class="weather-detail-card"><div class="detail-icon uv"><i class="fa-solid fa-sun"></i></div><div class="detail-info"><span class="detail-label">UV Index</span><span class="detail-value">${Math.round(daily.uv_index_max[0])}</span></div></div>
          <div class="weather-detail-card"><div class="detail-icon precip"><i class="fa-solid fa-cloud-rain"></i></div><div class="detail-info"><span class="detail-label">Precipitation</span><span class="detail-value">${current.precipitation} mm</span></div></div>
        </div>
        <div class="weather-section">
          <h3 class="weather-section-title"><i class="fa-solid fa-clock"></i> Hourly Forecast</h3>
          <div class="hourly-scroll">${hourly}</div>
        </div>
        <div class="weather-section">
          <h3 class="weather-section-title"><i class="fa-solid fa-calendar-week"></i> 7-Day Forecast</h3>
          <div class="forecast-list">${forecastDays}</div>
        </div>`;
    } catch (err) {
      container.innerHTML = `<div class="empty-state"><div class="empty-icon"><i class="fa-solid fa-cloud-bolt"></i></div><h3>Weather Unavailable</h3><p>Couldn't fetch weather for ${Utils.escapeHtml(this.state.city)}. Try another city.</p></div>`;
    }
  }

  /* ---------- Long Weekends ---------- */

  async renderLongWeekends() {
    const container = Utils.$('#lw-content');
    if (!container) return;
    container.innerHTML = `<div class="empty-state"><div class="empty-icon"><i class="fa-solid fa-spinner fa-spin"></i></div><p>Finding long weekends...</p></div>`;
    const weekends = await this.holidaysService.getLongWeekends(this.state.year, this.state.countryCode);

    if (!weekends.length) {
      container.innerHTML = `<div class="empty-state"><div class="empty-icon"><i class="fa-solid fa-umbrella-beach"></i></div><h3>No Long Weekends Found</h3><p>No long-weekend data available for ${Utils.escapeHtml(this.state.countryName)} in ${this.state.year}.</p></div>`;
      return;
    }

    container.innerHTML = weekends.map((lw, idx) => {
      const start = new Date(lw.startDate);
      const end = new Date(lw.endDate);
      const dayCount = lw.dayCount || Math.round((end - start) / 86400000) + 1;
      const id = `lw_${this.state.countryCode}_${lw.startDate}`;
      const saved = this.plansManager.isSaved(id);
      const days = [];
      for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
        const dow = d.getDay();
        days.push(`<div class="lw-day ${(dow === 0 || dow === 6) ? 'weekend' : ''}"><span class="name">${d.toLocaleDateString('en-US', { weekday: 'short' })}</span><span class="num">${d.getDate()}</span></div>`);
      }
      return `
      <div class="lw-card">
        <div class="lw-card-header">
          <span class="lw-badge"><i class="fa-solid fa-calendar-days"></i> ${dayCount} Days</span>
          <button class="holiday-action-btn ${saved ? 'saved' : ''}" data-save-plan
            data-id="${id}" data-type="longweekend"
            data-title="Long Weekend #${idx + 1}"
            data-subtitle="${dayCount} days off"
            data-date="${lw.startDate}"
            data-meta="${Utils.escapeHtml(this.state.countryName)}">
            <i class="fa-${saved ? 'solid' : 'regular'} fa-heart"></i>
          </button>
        </div>
        <h3>Long Weekend #${idx + 1}</h3>
        <div class="lw-dates"><i class="fa-regular fa-calendar"></i> ${Utils.formatDate(lw.startDate, { month: 'short', day: 'numeric' })} - ${Utils.formatDate(lw.endDate, { month: 'short', day: 'numeric', year: 'numeric' })}</div>
        <div class="lw-info-box ${lw.needBridgeDay ? 'warning' : 'success'}">
          <i class="fa-solid ${lw.needBridgeDay ? 'fa-info-circle' : 'fa-check-circle'}"></i>
          ${lw.needBridgeDay ? 'Requires taking a bridge day off' : 'No extra days off needed!'}
        </div>
        <div class="lw-days-visual">${days.join('')}</div>
      </div>`;
    }).join('');
  }

  /* ---------- Sun Times ---------- */

  async renderSunTimes() {
    const container = Utils.$('#sun-times-content');
    if (!container) return;
    container.innerHTML = `<div class="empty-state"><div class="empty-icon"><i class="fa-solid fa-spinner fa-spin"></i></div><p>Calculating sun times...</p></div>`;
    try {
      const geo = await this.weatherService.geocode(this.state.city, this.state.countryName);
      if (!geo) throw new Error('not found');
      const today = new Date().toISOString().split('T')[0];
      const sun = await this.weatherService.getSunTimes(geo.latitude, geo.longitude, today);
      if (!sun) throw new Error('no data');

      const fmt = (iso) => new Date(iso).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
      const dayLenParts = sun.day_length; // seconds
      const hours = Math.floor(dayLenParts / 3600);
      const mins = Math.round((dayLenParts % 3600) / 60);
      const pct = ((dayLenParts / 86400) * 100).toFixed(1);
      const darkHours = Math.floor((86400 - dayLenParts) / 3600);
      const darkMins = Math.round(((86400 - dayLenParts) % 3600) / 60);

      container.innerHTML = `
        <div class="sun-main-card">
          <div class="sun-main-header">
            <div class="sun-location"><h2><i class="fa-solid fa-location-dot"></i> ${Utils.escapeHtml(this.state.city)}</h2><p>Sun times for your selected location</p></div>
            <div class="sun-date-display"><div class="date">${new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}</div><div class="day">${new Date().toLocaleDateString('en-US', { weekday: 'long' })}</div></div>
          </div>
          <div class="sun-times-grid">
            <div class="sun-time-card dawn"><div class="icon"><i class="fa-solid fa-moon"></i></div><div class="label">Dawn</div><div class="time">${fmt(sun.civil_twilight_begin)}</div><div class="sub-label">Civil Twilight</div></div>
            <div class="sun-time-card sunrise"><div class="icon"><i class="fa-solid fa-sun"></i></div><div class="label">Sunrise</div><div class="time">${fmt(sun.sunrise)}</div><div class="sub-label">Golden Hour Start</div></div>
            <div class="sun-time-card noon"><div class="icon"><i class="fa-solid fa-sun"></i></div><div class="label">Solar Noon</div><div class="time">${fmt(sun.solar_noon)}</div><div class="sub-label">Sun at Highest</div></div>
            <div class="sun-time-card sunset"><div class="icon"><i class="fa-solid fa-sun"></i></div><div class="label">Sunset</div><div class="time">${fmt(sun.sunset)}</div><div class="sub-label">Golden Hour End</div></div>
            <div class="sun-time-card dusk"><div class="icon"><i class="fa-solid fa-moon"></i></div><div class="label">Dusk</div><div class="time">${fmt(sun.civil_twilight_end)}</div><div class="sub-label">Civil Twilight</div></div>
            <div class="sun-time-card daylight"><div class="icon"><i class="fa-solid fa-hourglass-half"></i></div><div class="label">Day Length</div><div class="time">${hours}h ${mins}m</div><div class="sub-label">Total Daylight</div></div>
          </div>
        </div>
        <div class="day-length-card">
          <h3><i class="fa-solid fa-chart-pie"></i> Daylight Distribution</h3>
          <div class="day-progress"><div class="day-progress-bar"><div class="day-progress-fill" style="width: ${pct}%"></div></div></div>
          <div class="day-length-stats">
            <div class="day-stat"><div class="value">${hours}h ${mins}m</div><div class="label">Daylight</div></div>
            <div class="day-stat"><div class="value">${pct}%</div><div class="label">of 24 Hours</div></div>
            <div class="day-stat"><div class="value">${darkHours}h ${darkMins}m</div><div class="label">Darkness</div></div>
          </div>
        </div>`;
    } catch {
      container.innerHTML = `<div class="empty-state"><div class="empty-icon"><i class="fa-solid fa-sun"></i></div><h3>Unavailable</h3><p>Couldn't calculate sun times for ${Utils.escapeHtml(this.state.city)}.</p></div>`;
    }
  }

  /* ---------- Currency Converter ---------- */

  async renderCurrency() {
    UIFeedback.showLoading('Fetching exchange rates...');
    try {
      this.baseRates = await this.currencyService.getRates('USD');
      const codes = Object.keys(this.baseRates).sort();
      const fromSelect = Utils.$('#currency-from');
      const toSelect = Utils.$('#currency-to');
      const options = codes.map(code => `<option value="${code}">${code}</option>`).join('');
      fromSelect.innerHTML = options;
      toSelect.innerHTML = options;
      fromSelect.value = this.baseRates['USD'] ? 'USD' : codes[0];
      const country = this.countriesService.get(this.state.countryCode);
      const localCurrency = country?.currencies?.[0]?.code;
      toSelect.value = (localCurrency && this.baseRates[localCurrency]) ? localCurrency : (codes.includes('EGP') ? 'EGP' : codes[1]);

      this.renderPopularCurrencies();
      await this.handleConvert();
    } catch (err) {
      UIFeedback.toast('Could not load exchange rates.', 'error');
    } finally {
      UIFeedback.hideLoading();
    }
  }

  async ratesFor(base) {
    if (this._ratesCache && this._ratesCache.base === base) return this._ratesCache.rates;
    const rates = await this.currencyService.getRates(base);
    this._ratesCache = { base, rates };
    return rates;
  }

  async handleConvert() {
    const amount = parseFloat(Utils.$('#currency-amount').value) || 0;
    const from = Utils.$('#currency-from').value;
    const to = Utils.$('#currency-to').value;
    const resultBox = Utils.$('#currency-result');
    try {
      const rates = await this.ratesFor(from);
      const rate = rates[to];
      if (!rate) throw new Error('rate unavailable');
      const converted = amount * rate;
      resultBox.innerHTML = `
        <div class="conversion-display">
          <div class="conversion-from"><span class="amount">${amount.toFixed(2)}</span><span class="currency-code">${from}</span></div>
          <div class="conversion-equals"><i class="fa-solid fa-equals"></i></div>
          <div class="conversion-to"><span class="amount">${converted.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span><span class="currency-code">${to}</span></div>
        </div>
        <div class="exchange-rate-info"><p>1 ${from} = ${rate.toFixed(4)} ${to}</p><small>Last updated: ${new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}</small></div>`;
    } catch {
      UIFeedback.toast('Conversion unavailable for that currency pair.', 'error');
    }
  }

  handleSwapCurrencies() {
    const fromSelect = Utils.$('#currency-from');
    const toSelect = Utils.$('#currency-to');
    const tmp = fromSelect.value;
    fromSelect.value = toSelect.value;
    toSelect.value = tmp;
    this.handleConvert();
  }

  async renderPopularCurrencies() {
    const grid = Utils.$('#popular-currencies');
    if (!grid) return;
    const popular = ['EUR', 'GBP', 'EGP', 'AED', 'SAR', 'JPY', 'CAD'];
    const rates = await this.ratesFor('USD');
    grid.innerHTML = popular
      .filter(code => rates[code])
      .map(code => `
        <div class="popular-currency-card">
          <img src="https://flagcdn.com/w40/${this.currencyFlagGuess(code)}.png" alt="${code}" class="flag">
          <div class="info"><div class="code">${code}</div><div class="name">${code}</div></div>
          <div class="rate">${rates[code].toFixed(4)}</div>
        </div>`).join('');
  }

  currencyFlagGuess(code) {
    const map = { EUR: 'eu', GBP: 'gb', EGP: 'eg', AED: 'ae', SAR: 'sa', JPY: 'jp', CAD: 'ca', USD: 'us' };
    return map[code] || code.slice(0, 2).toLowerCase();
  }

  /* ---------- My Plans ---------- */

  handleSaveClick(btn) {
    const plan = {
      id: btn.dataset.id,
      type: btn.dataset.type,
      title: btn.dataset.title,
      subtitle: btn.dataset.subtitle,
      date: btn.dataset.date,
      meta: btn.dataset.meta,
      country: this.state.countryName,
      city: this.state.city
    };
    if (this.plansManager.isSaved(plan.id)) {
      this.plansManager.remove(plan.id);
      UIFeedback.toast('Removed from My Plans', 'info');
    } else {
      this.plansManager.save(plan);
      UIFeedback.toast('Saved to My Plans!', 'success');
    }
    this.updatePlansBadge();
    // Re-render the current view so heart icons reflect the new saved state
    const view = (window.location.hash || '#/dashboard').replace(/^#\/?/, '') || 'dashboard';
    const resolved = this.router.routeAliases[view] || view;
    if (resolved === 'holidays') this.renderHolidays();
    else if (resolved === 'events') this.renderEvents();
    else if (resolved === 'long-weekends') this.renderLongWeekends();
    if (Utils.$('#stat-saved')) Utils.$('#stat-saved').textContent = this.plansManager.countByType('all');
  }

  async handleRemovePlan(id) {
    const ok = await UIFeedback.confirm('Remove this plan?', 'This will remove it from your saved plans.');
    if (!ok) return;
    this.plansManager.remove(id);
    UIFeedback.toast('Plan removed', 'info');
    this.updatePlansBadge();
    const activeFilter = Utils.$('.plan-filter.active')?.dataset.filter || 'all';
    this.renderMyPlans(activeFilter);
  }

  async handleClearAllPlans() {
    if (!this.plansManager.getAll().length) return;
    const ok = await UIFeedback.confirm('Clear all saved plans?', 'This cannot be undone.', 'Yes, clear all');
    if (!ok) return;
    this.plansManager.clearAll();
    UIFeedback.toast('All plans cleared', 'info');
    this.updatePlansBadge();
    this.renderMyPlans('all');
  }

  updatePlansBadge() {
    const count = this.plansManager.countByType('all');
    const badge = Utils.$('#plans-count');
    if (badge) {
      badge.textContent = count;
      badge.classList.toggle('hidden', count === 0);
    }
    const statSaved = Utils.$('#stat-saved');
    if (statSaved) statSaved.textContent = count;
  }

  renderMyPlans(filter = 'all') {
    const container = Utils.$('#plans-content');
    if (!container) return;
    const all = this.plansManager.getAll();
    Utils.$('#filter-all-count').textContent = all.length;
    Utils.$('#filter-holiday-count').textContent = all.filter(p => p.type === 'holiday').length;
    Utils.$('#filter-event-count').textContent = all.filter(p => p.type === 'event').length;
    Utils.$('#filter-lw-count').textContent = all.filter(p => p.type === 'longweekend').length;

    const plans = filter === 'all' ? all : all.filter(p => p.type === filter);

    if (!plans.length) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon"><i class="fa-solid fa-heart-crack"></i></div>
          <h3>No Saved Plans Yet</h3>
          <p>Start exploring and save holidays, events, or long weekends you like!</p>
          <button class="btn-primary" id="start-exploring-btn"><i class="fa-solid fa-compass"></i> Start Exploring</button>
        </div>`;
      Utils.$('#start-exploring-btn')?.addEventListener('click', () => this.router.navigate('dashboard'));
      return;
    }

    const typeIcon = { holiday: 'fa-calendar-check', event: 'fa-ticket', longweekend: 'fa-umbrella-beach' };
    const typeLabel = { holiday: 'Holiday', event: 'Event', longweekend: 'Long Weekend' };

    container.innerHTML = plans.map(p => `
      <div class="plan-card">
        <div class="plan-card-header">
          <span class="plan-type-badge type-${p.type}"><i class="fa-solid ${typeIcon[p.type] || 'fa-star'}"></i> ${typeLabel[p.type] || p.type}</span>
          <button class="plan-delete-btn" data-remove-plan="${p.id}"><i class="fa-solid fa-trash"></i></button>
        </div>
        <h3>${Utils.escapeHtml(p.title)}</h3>
        <p class="plan-subtitle">${Utils.escapeHtml(p.subtitle || '')}</p>
        <div class="plan-card-footer">
          <span><i class="fa-regular fa-calendar"></i> ${p.date ? Utils.formatDate(p.date, { month: 'short', day: 'numeric', year: 'numeric' }) : 'N/A'}</span>
          <span><i class="fa-solid fa-location-dot"></i> ${Utils.escapeHtml(p.meta || p.city || '')}</span>
        </div>
      </div>`).join('');
  }
}

/* ============================= BOOTSTRAP ==================================== */

document.addEventListener('DOMContentLoaded', () => {
  window.wanderlustApp = new WanderlustApp();
  window.wanderlustApp.init();
});
