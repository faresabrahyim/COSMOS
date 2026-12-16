"use strict";


const API = {
  apod: "https://science.nasa.gov/wp-json/wp/v2/apod-basic",
  launches:
    "https://ll.thespacedevs.com/2.3.0/launches/upcoming/?limit=10&mode=normal&ordering=net",
  planets: "https://api.le-systeme-solaire.net/rest/bodies/",
};

const SOLAR_SYSTEM_API_TOKEN = "";

const AU_IN_KM = 149597870.7;

const STORAGE_KEYS = {
  launches: "cosmos-favorite-launches",
  planets: "cosmos-favorite-planets",
};

const PLANETS = {
  mercury: ["#eab308", "Mercury is the smallest planet and the closest to the Sun."],
  venus: ["#f97316", "Venus has a very dense atmosphere and an extremely hot surface."],
  earth: ["#3b82f6", "Earth is the only astronomical object known to harbor life."],
  mars: ["#ef4444", "Mars is known as the Red Planet because of its reddish appearance."],
  jupiter: ["#fb923c", "Jupiter is the largest planet in our Solar System."],
  saturn: ["#facc15", "Saturn is a gas giant famous for its spectacular ring system."],
  uranus: ["#06b6d4", "Uranus is an ice giant with an unusual axial tilt."],
  neptune: ["#2563eb", "Neptune is known for its deep blue color and strong winds."],
};


const $ = (selector, parent = document) => parent.querySelector(selector);
const $$ = (selector, parent = document) => [...parent.querySelectorAll(selector)];

function setText(selector, value) {
  const element = $(selector);
  if (element) element.textContent = value ?? "N/A";
}

function escapeHTML(value = "") {
  const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" };
  return String(value).replace(/[&<>"']/g, (char) => map[char]);
}

function stripHTML(html = "") {
  const doc = new DOMParser().parseFromString(html, "text/html");
  return doc.body.textContent.replace(/\s+/g, " ").trim();
}

function formatNumber(value, digits = 2) {
  const number = Number(value);
  if (value === null || value === undefined || !Number.isFinite(number)) return "N/A";
  return number.toLocaleString("en-US", { maximumFractionDigits: digits });
}

const withUnit = (value, unit, digits) => {
  const text = formatNumber(value, digits);
  return text === "N/A" ? text : `${text} ${unit}`;
};

function formatDate(value) {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return "Date unavailable";
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

function formatTime(value) {
  if (!value) return "TBC";
  return new Date(value).toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  });
}

function getToday() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

async function fetchJSON(url, headers = {}) {
  const response = await fetch(url, { headers: { Accept: "application/json", ...headers } });
  if (!response.ok) throw new Error(`Request failed: ${response.status}`);
  return response.json();
}

function showNotice(anchor, id, message) {
  let notice = document.getElementById(id);
  if (!notice) {
    notice = document.createElement("div");
    notice.id = id;
    notice.className = "api-notice";
    anchor.after(notice);
  }
  notice.textContent = message;
}

const removeNotice = (id) => document.getElementById(id)?.remove();

function getFavorites(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function toggleFavorite(key, id) {
  const list = getFavorites(key);
  const updated = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
  try {
    localStorage.setItem(key, JSON.stringify(updated));
  } catch (error) {
    console.error("Could not save:", error);
  }
}

const heartIcon = (active) =>
  `<i class="${active ? "fas text-red-400" : "far"} fa-heart"></i>`;


function initNavigation() {
  const sidebar = $("#sidebar");
  const links = $$(".nav-link[data-section]");

  function setSidebar(open) {
    sidebar.classList.toggle("sidebar-open", open);
    document.body.classList.toggle("sidebar-open", open);
    $(".sidebar-overlay")?.remove();
    if (!open) return;

    const overlay = document.createElement("div");
    overlay.className = "sidebar-overlay fixed inset-0 bg-black/60 z-40 lg:hidden";
    overlay.addEventListener("click", () => setSidebar(false));
    document.body.append(overlay);
  }

  function showSection(id) {
    $$(".app-section").forEach((section) => {
      section.classList.toggle("hidden", section.dataset.section !== id);
    });

    links.forEach((link) => {
      const active = link.dataset.section === id;
      link.classList.toggle("bg-blue-500/10", active);
      link.classList.toggle("text-blue-400", active);
      link.classList.toggle("text-slate-300", !active);
    });

    setSidebar(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  $("#sidebar-toggle").addEventListener("click", () => {
    setSidebar(!sidebar.classList.contains("sidebar-open"));
  });

  links.forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      showSection(link.dataset.section);
    });
  });

  showSection("today-in-space");
}


function setApodLoading(loading) {
  $("#apod-loading").classList.toggle("hidden", !loading);
  $("#load-date-btn").disabled = loading;
  $("#load-date-btn").classList.toggle("opacity-50", loading);
}

function showApodMedia(url, type, title) {
  const image = $("#apod-image");
  const isImage = type === "image";
  $("#apod-video-link")?.remove();
  image.classList.toggle("hidden", !isImage || !url);

  if (!url) return;

  if (isImage) {
    image.src = url;
    image.alt = title;
    return;
  }

  const link = document.createElement("a");
  link.id = "apod-video-link";
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.className = "absolute z-10 px-6 py-3 bg-blue-500 rounded-xl hover:bg-blue-600";
  link.textContent = "Watch NASA Video";
  $("#apod-image-container").append(link);
}

async function loadAPOD(date) {
  setApodLoading(true);
  removeNotice("apod-notice");

  try {
    const compact = date.replaceAll("-", "").slice(2); // YYMMDD
    const response = await fetchJSON(`${API.apod}/${compact}`);
    const data = Array.isArray(response) ? response[0] : response;
    if (!data) throw new Error("No picture for this date");

    const actualDate = data.date || date;
    const type = data.media_type || data.mediaType || "image";
    const title = stripHTML(data.title) || "Astronomy Picture of the Day";
    const explanation = stripHTML(data.explanation || data.description)
      .replace(/^Explanation:\s*/i, "");

    showApodMedia(
      data.hdurl || data.url || data.imageUrl || data.image_url,
      type,
      title
    );

    setText("#apod-title", title);
    setText("#apod-date", `Astronomy Picture of the Day - ${formatDate(actualDate)}`);
    setText("#apod-date-detail", actualDate);
    setText("#apod-date-info", actualDate);
    setText("#apod-media-type", type);
    setText("#apod-explanation", explanation || "No explanation available.");
    setText("#apod-copyright", stripHTML(data.copyright || data.credit) || "© NASA");
    setText(".date-input-wrapper span", formatDate(actualDate));
    $("#apod-date-input").value = actualDate;
  } catch (error) {
    console.error("APOD Error:", error);
    showNotice(
      $("#apod-image-container"),
      "apod-notice",
      "NASA image could not be loaded. Try another date."
    );
  } finally {
    setApodLoading(false);
  }
}

function initAPOD() {
  const today = getToday();
  const input = $("#apod-date-input");
  input.max = today;

  input.addEventListener("change", () => {
    if (input.value) setText(".date-input-wrapper span", formatDate(input.value));
  });

  $("#load-date-btn").addEventListener("click", () => {
    if (!input.value || input.value > today) {
      alert("Please select today or an earlier date.");
      return;
    }
    loadAPOD(input.value);
  });

  $("#today-apod-btn").addEventListener("click", () => loadAPOD(today));

  $("#apod-image-container button").addEventListener("click", () => {
    const image = $("#apod-image");
    if (!image.classList.contains("hidden")) {
      window.open(image.src, "_blank", "noopener,noreferrer");
    }
  });

  loadAPOD(today);
}


let launches = [];

function parseLaunch(launch) {
  const date = launch.net || launch.window_start;
  const pad = launch.pad;

  return {
    id: String(launch.id),
    date,
    name: launch.name || "Unnamed launch",
    agency: launch.launch_service_provider?.name || "Unknown agency",
    rocket: launch.rocket?.configuration?.name || "Unknown rocket",
    location: [pad?.name, pad?.location?.name].filter(Boolean).join(", ") || "Unknown",
    country: pad?.country?.name || pad?.location?.country?.name || "Not available",
    status: launch.status?.abbrev || "TBC",
    image: launch.image?.image_url || launch.image?.thumbnail_url || "",
    description: launch.mission?.description || "No mission description available.",
  };
}

function statusClasses(status) {
  if (/go|success/i.test(status)) return "bg-green-500/20 text-green-400";
  if (/hold|fail|cancel/i.test(status)) return "bg-red-500/20 text-red-400";
  return "bg-yellow-500/20 text-yellow-400";
}

function launchImage(item, classes) {
  return item.image
    ? `<img src="${escapeHTML(item.image)}" alt="${escapeHTML(item.name)}" class="${classes}" loading="lazy">`
    : `<i class="fas fa-rocket text-6xl text-slate-700"></i>`;
}

function launchButtons(item) {
  const favorite = getFavorites(STORAGE_KEYS.launches).includes(item.id);

  return `
    <div class="flex gap-2 pt-4 border-t border-slate-700">
      <button type="button" data-details="${escapeHTML(item.id)}"
        class="flex-1 px-4 py-2 bg-slate-700 rounded-lg hover:bg-slate-600 text-sm font-semibold">
        Details
      </button>
      <button type="button" data-favorite="${escapeHTML(item.id)}" aria-label="Toggle favorite"
        class="px-3 py-2 bg-slate-700 rounded-lg hover:bg-slate-600">
        ${heartIcon(favorite)}
      </button>
    </div>`;
}

function launchInfo(item) {
  const rows = [
    ["building", item.agency],
    ["calendar", formatDate(item.date)],
    ["clock", formatTime(item.date)],
    ["rocket", item.rocket],
    ["map-marker-alt", item.location],
    ["globe", item.country],
  ];

  return rows
    .map(
      ([icon, text]) => `
        <div class="flex items-center gap-2 text-sm text-slate-300">
          <i class="fas fa-${icon} text-slate-500 w-4"></i>
          <span>${escapeHTML(text)}</span>
        </div>`
    )
    .join("");
}

function statusBadge(item) {
  return `<span class="px-3 py-1 rounded-full text-xs font-semibold ${statusClasses(item.status)}">
    ${escapeHTML(item.status)}</span>`;
}

function featuredTemplate(item) {
  const days = Math.max(0, Math.ceil((new Date(item.date) - Date.now()) / 86400000));

  return `
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 p-5 md:p-8 bg-slate-800/30 border border-slate-700 rounded-3xl">
      <div class="space-y-4">
        <span class="text-blue-400 font-semibold"><i class="fas fa-star"></i> Featured Launch</span>
        ${statusBadge(item)}
        <h3 class="text-2xl md:text-3xl font-bold">${escapeHTML(item.name)}</h3>
        <p class="text-2xl font-bold text-blue-400">${days} Days Until Launch</p>
        <div class="space-y-2">${launchInfo(item)}</div>
        <p class="text-slate-300 leading-relaxed">${escapeHTML(item.description)}</p>
        ${launchButtons(item)}
      </div>
      <div class="min-h-[300px] flex items-center justify-center rounded-2xl overflow-hidden bg-slate-900/50">
        ${launchImage(item, "w-full h-full object-cover")}
      </div>
    </div>`;
}

function cardTemplate(item) {
  return `
    <article class="bg-slate-800/50 border border-slate-700 rounded-2xl overflow-hidden hover:border-blue-500/30">
      <div class="h-48 flex items-center justify-center bg-slate-900/50">
        ${launchImage(item, "w-full h-full object-cover")}
      </div>
      <div class="p-5 space-y-3">
        ${statusBadge(item)}
        <h4 class="font-bold text-lg line-clamp-2">${escapeHTML(item.name)}</h4>
        <div class="space-y-2">${launchInfo(item)}</div>
        ${launchButtons(item)}
      </div>
    </article>`;
}

function renderLaunches() {
  const [featured, ...others] = launches;
  $("#featured-launch").innerHTML = featuredTemplate(featured);
  $("#launches-grid").innerHTML = others.map(cardTemplate).join("");
  setText("#launches-count", `${launches.length} Launches`);
  setText("#launches-count-mobile", launches.length);
}

async function initLaunches() {
  $("#launches").addEventListener("click", (event) => {
    const favorite = event.target.closest("[data-favorite]");
    const details = event.target.closest("[data-details]");

    if (favorite) {
      toggleFavorite(STORAGE_KEYS.launches, favorite.dataset.favorite);
      if (launches.length) renderLaunches();
    } else if (details) {
      const item = launches.find((x) => x.id === details.dataset.details);
      if (item) alert(`${item.name}\n\n${item.description}`);
    }
  });

  try {
    const data = await fetchJSON(API.launches);
    if (!data.results?.length) throw new Error("No launches returned");
    launches = data.results.map(parseLaunch);
    renderLaunches();
  } catch (error) {
    console.error("Launches Error:", error);
    showNotice($("#launches-grid"), "launches-notice", "Upcoming launches could not be loaded.");
  }
}


let planets = [];
let selectedPlanet = "earth";

const planetName = (planet) => String(planet.englishName || "").toLowerCase();

const bigValue = (value, exponent) =>
  value === undefined || exponent === undefined ? null : value * 10 ** exponent;

const getMass = (planet) => bigValue(planet?.mass?.massValue, planet?.mass?.massExponent);

const scientific = (value, unit) =>
  value ? `${value.toExponential(2).replace("e+", " × 10^")} ${unit}` : "N/A";

const planetButton = () => $("#planet-detail-name").parentElement.querySelector("button");

function updateFavoriteButton() {
  const favorite = getFavorites(STORAGE_KEYS.planets).includes(selectedPlanet);
  planetButton().innerHTML = heartIcon(favorite);
}

function showPlanet(name) {
  const planet = planets.find((item) => planetName(item) === name);
  if (!planet) return;
  selectedPlanet = name;

  $("#planet-detail-image").src = `./assets/images/${name}.png`;
  $("#planet-detail-image").alt = `${name} planet`;

  const volume = bigValue(planet.vol?.volValue, planet.vol?.volExponent);

  const details = {
    name: planet.englishName,
    description: PLANETS[name][1],
    distance: withUnit(planet.semimajorAxis, "km"),
    radius: withUnit(planet.meanRadius, "km"),
    mass: scientific(getMass(planet), "kg"),
    density: withUnit(planet.density, "g/cm³"),
    "orbital-period": withUnit(planet.sideralOrbit, "days"),
    rotation: withUnit(planet.sideralRotation, "hours"),
    moons: planet.moons?.length || 0,
    gravity: withUnit(planet.gravity, "m/s²"),
    discoverer: planet.discoveredBy || "Known since antiquity",
    "discovery-date": planet.discoveryDate || "Ancient",
    "body-type": planet.bodyType || "Planet",
    volume: scientific(volume, "km³"),
    perihelion: withUnit(planet.perihelion, "km"),
    aphelion: withUnit(planet.aphelion, "km"),
    eccentricity: formatNumber(planet.eccentricity, 6),
    inclination: withUnit(planet.inclination, "°", 4),
    "axial-tilt": withUnit(planet.axialTilt, "°"),
    temp: planet.avgTemp ? withUnit(planet.avgTemp - 273.15, "°C") : "N/A",
    escape: planet.escape ? withUnit(planet.escape / 1000, "km/s") : "N/A",
  };

  Object.entries(details).forEach(([key, value]) => {
    const id = ["name", "description"].includes(key) ? `#planet-detail-${key}` : `#planet-${key}`;
    setText(id, value);
  });

  $$(".planet-card").forEach((card) => {
    const active = card.dataset.planetId === name;
    card.classList.toggle("ring-2", active);
    card.classList.toggle("ring-blue-400", active);
  });

  updateFavoriteButton();
}

function renderComparison() {
  const earthMass = getMass(planets.find((p) => planetName(p) === "earth"));
  const cell = "px-4 md:px-6 py-3 text-slate-300 text-sm whitespace-nowrap";

  $("#planet-comparison-tbody").innerHTML = planets
    .map((planet) => {
      const name = planetName(planet);
      const mass = getMass(planet);
      const values = [
        formatNumber(planet.semimajorAxis / AU_IN_KM),
        formatNumber(planet.meanRadius * 2, 0),
        mass && earthMass ? formatNumber(mass / earthMass, 3) : "N/A",
        withUnit(planet.sideralOrbit, "days"),
        planet.moons?.length || 0,
        planet.bodyType || "Planet",
      ];

      return `
        <tr data-planet-id="${name}" class="hover:bg-slate-800/30 cursor-pointer">
          <td class="${cell} sticky left-0 bg-slate-800 font-semibold">
            <span class="inline-block w-6 h-6 rounded-full align-middle mr-2"
              style="background-color:${PLANETS[name][0]}"></span>
            ${escapeHTML(planet.englishName)}
          </td>
          ${values.map((v) => `<td class="${cell}">${escapeHTML(v)}</td>`).join("")}
        </tr>`;
    })
    .join("");
}

async function initPlanets() {
  const select = (event) => {
    const item = event.target.closest("[data-planet-id]");
    if (item) showPlanet(item.dataset.planetId);
  };

  $("#planets-grid").addEventListener("click", select);
  $("#planet-comparison-tbody").addEventListener("click", select);
  planetButton().addEventListener("click", () => {
    toggleFavorite(STORAGE_KEYS.planets, selectedPlanet);
    updateFavoriteButton();
  });

  const grid = $("#planets-grid");

  if (!SOLAR_SYSTEM_API_TOKEN) {
    showNotice(grid, "planets-notice", "Add your Solar System API token to load live data.");
    return;
  }

  try {
    const data = await fetchJSON(API.planets, {
      Authorization: `Bearer ${SOLAR_SYSTEM_API_TOKEN}`,
    });

    planets = data.bodies
      .filter((p) => p.isPlanet && PLANETS[planetName(p)])
      .sort((a, b) => a.semimajorAxis - b.semimajorAxis);

    if (!planets.length) throw new Error("No planet data");

    renderComparison();
    showPlanet("earth");
  } catch (error) {
    console.error("Planets Error:", error);
    showNotice(grid, "planets-notice", "Planet data could not be loaded. Check your token.");
  }
}


document.addEventListener("DOMContentLoaded", () => {
  initNavigation();
  initAPOD();
  initLaunches();
  initPlanets();
});
