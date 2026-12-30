// This file was basically fully written by an LLM ("AI"). Do not treat this as good code! It just works.
// Also the code comments are in german. ¯\_(ツ)_/¯

document.addEventListener("DOMContentLoaded", () => {
  // Speicherung der Benutzereinstellungen
  const STORAGE_KEY = "kampfkarten_map_settings";

  // Definiere Zoomstufen Bereich
  const MAX_ZOOM = 5;
  const MIN_ZOOM = 1;

  // Definiere SVG Icon Größen
  const SVG_ICON_SIZE = 20;
  const SVG_ICON_ANCHOR = 10;

  // Lade gespeicherte Einstellungen oder verwende Standardeinstellungen
  function loadSettings() {
    const savedSettings = localStorage.getItem(STORAGE_KEY);
    if (savedSettings) {
      const parsed = JSON.parse(savedSettings);
      // Migration: Falls kein per-Map-Speicher vorhanden ist, aus altem Schema übernehmen
      if (!parsed.showObjectsByMap) {
        parsed.showObjectsByMap = {};
        if (parsed.selectedMap && parsed.showObjects) {
          parsed.showObjectsByMap[parsed.selectedMap] = parsed.showObjects;
        }
      }
      // Check if the map exists in AVAILABLE_MAPS
      if (AVAILABLE_MAPS.some((map) => map.id === parsed.selectedMap)) {
        return parsed;
      }
      return parsed; // auch wenn selectedMap nicht mehr existiert, gib zurück für Datenrettung
    }
    // Fallback auf Defaults; stelle sicher, dass showObjectsByMap existiert
    const defaults = { ...defaultSettings };
    if (!defaults.showObjectsByMap) defaults.showObjectsByMap = {};
    return defaults;
  }

  // Speichere aktuelle Einstellungen (per Karte)
  function saveSettings() {
    const currentMapData = AVAILABLE_MAPS.find((map) => map.id === currentMap);
    const showObjectsForMap = {};

    if (currentMapData) {
      currentMapData.markerTypes.forEach((type) => {
        const checkbox = document.getElementById(getCheckboxIdForType(type));
        if (checkbox) {
          showObjectsForMap[type] = checkbox.checked;
        }
      });
    }

    // Bestehende Settings laden und mergen
    const existing = loadSettings();
    const namesCheckbox = document.getElementById(getNamesCheckboxId());
    const ziplinesCheckbox = document.getElementById(getZiplinesCheckboxId());
    const ziplinesVisible = ziplinesCheckbox != null
      ? ziplinesCheckbox.checked
      : (existing.showZiplinesByMap?.[currentMap] ?? ((typeof overlaySettings !== 'undefined' && overlaySettings.ziplines?.defaultVisible) !== false));
    const next = {
      selectedMap: currentMap,
      zoom: map.getZoom(),
      center: [map.getCenter().lat, map.getCenter().lng],
      showObjectsByMap: {
        ...(existing.showObjectsByMap || {}),
        [currentMap]: showObjectsForMap,
      },
      showNamesByMap: {
        ...(existing.showNamesByMap || {}),
        [currentMap]: namesCheckbox != null
          ? namesCheckbox.checked
          : (existing.showNamesByMap?.[currentMap] ?? true),
      },
      showZiplinesByMap: {
        ...(existing.showZiplinesByMap || {}),
        [currentMap]: ziplinesVisible,
      },
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    // In-Memory aktualisieren
    settings = next;
  }

  // Initialisiere die Karte
  const map = L.map("map", {
    minZoom: MIN_ZOOM,
    maxZoom: MAX_ZOOM,
    zoomControl: true,
    attributionControl: true,
    zoomSnap: 1,
    crs: L.CRS.EPSG3857,
  });

  // Erzeuge einen separaten Pane für Ortsnamen unterhalb der Marker
  map.createPane("labelsPane");
  const labelsPane = map.getPane("labelsPane");
  if (labelsPane) {
    labelsPane.style.zIndex = 500; // unterhalb markerPane (600)
    labelsPane.style.pointerEvents = "none";
  }
  // Renderer für Vektorobjekte im Labels-Pane (für Polylines etc.)
  const labelsRenderer = L.svg({ pane: "labelsPane" });

  // Koordinaten-Anzeige (jetzt statisch im HTML)
  const coordinatesDisplay = document.getElementById("coordinates-display");
  let lastCoordinates = "0, 0";

  // Event-Listener für Mausbewegung auf der Karte
  map.on("mousemove", (e) => {
    const lat = e.latlng.lat;
    const lng = e.latlng.lng;
    const x = Math.round(((lng + 180) / 360) * 8192);
    const y = Math.round(((90 - lat) / 180) * 8192);
    lastCoordinates = `${x}, ${y}`;
    coordinatesDisplay.textContent = lastCoordinates;
  });

  // Event-Listener für Clicks (Kopieren in Zwischenablage)
  map.on("click", (e) => {
    const lat = e.latlng.lat;
    const lng = e.latlng.lng;
    const x = Math.round(((lng + 180) / 360) * 8192);
    const y = Math.round(((90 - lat) / 180) * 8192);
    const coordinates = `${x}, ${y}`;
    navigator.clipboard.writeText(coordinates).then(() => {
      coordinatesDisplay.textContent = `Copied.`;
      setTimeout(() => {
        coordinatesDisplay.textContent = lastCoordinates;
      }, 1000);
    });
  });

  // Karten-Grenzen
  const bounds = L.latLngBounds(L.latLng(-90, -180), L.latLng(90, 180));

  // Funktion zum Erstellen eines TileLayers
  function createTileLayer(mapName) {
    // Extrahiere den Basisnamen der Karte (z.B. 'map01' aus 'map01_Erangel')
    const baseMapName = mapName.split("_")[0];
    return L.tileLayer(`tiles/${baseMapName}/{z}/{x}/{y}.webp`, {
      minZoom: MIN_ZOOM,
      maxZoom: MAX_ZOOM,
      tileSize: 256,
      attribution: "© KRAFTON, INC.",
      noWrap: true,
      bounds: bounds,
    });
  }

  // Erstelle die TileLayers für alle Karten
  const mapLayers = {};
  AVAILABLE_MAPS.forEach((map) => {
    const fullMapName = `${map.id}_${map.name}`;
    mapLayers[map.id] = createTileLayer(fullMapName);
  });

  // Lade gespeicherte Einstellungen
  let settings = loadSettings();

  // Finde eine aktive Karte als Fallback
  const getFirstActiveMap = () => {
    const firstActiveMap = AVAILABLE_MAPS.find((map) => map.active);
    return firstActiveMap ? firstActiveMap.id : AVAILABLE_MAPS[0].id;
  };

  // Extrahiere den Kartennamen aus dem URL-Parameter (z.B. ?map=Miramar)
  const urlParams = new URLSearchParams(window.location.search);
  const mapParam = urlParams.get('map');
  let currentMapFromUrlId = null;

  if (mapParam) {
    const mapFromUrl = AVAILABLE_MAPS.find(map => map.name.toLowerCase() === mapParam.toLowerCase());
    if (mapFromUrl && mapFromUrl.active) {
      currentMapFromUrlId = mapFromUrl.id;
    }
  }

  // Bestimme die initiale Karte: URL > gespeicherte Einstellungen > erste aktive Karte
  let currentMap = currentMapFromUrlId || settings.selectedMap;

  // Überprüfe, ob die aktuell gewählte Karte (aus URL oder Einstellungen) gültig und aktiv ist.
  // Falls nicht, greife auf die erste aktive Karte zurück.
  let currentMapData = AVAILABLE_MAPS.find((map) => map.id === currentMap);
  if (!currentMapData || !currentMapData.active) {
    currentMap = getFirstActiveMap();
    currentMapData = AVAILABLE_MAPS.find((map) => map.id === currentMap); // Re-fetch data for the now selected fallback map
  }

  // Sicherstellen, dass die gefundene Karte tatsächlich existiert und geladen werden kann.
  // Dies sollte nach den obigen Fallbacks selten erreicht werden, dient aber als letzte Sicherung.
  if (!mapLayers[currentMap] || !currentMapData) {
    console.warn("Konnte keine gültige Karte initialisieren. Fallback auf die erste verfügbare Karte.");
    currentMap = AVAILABLE_MAPS[0].id;
    currentMapData = AVAILABLE_MAPS[0];
  }
  // Add the determined map layer to the map
  mapLayers[currentMap].addTo(map);

  // Set the view based on whether the selected map came from settings and was valid
  const useSettingsView = (currentMap === settings.selectedMap) && currentMapData?.active;
  if (useSettingsView) {
    map.setView(settings.center, settings.zoom);
  } else {
    map.setView(bounds.getCenter(), 1); // Default view for URL-selected or fallback maps
  }

  // Aktualisiere den aktiven Button
  const activeButton = document.querySelector(
    `.map-button[data-map="${currentMap}"]`,
  );
  if (activeButton) {
    activeButton.classList.add("active");
  }

  // Aktualisiere die Zoomstufen-Anzeige
  const zoomLevelElement = document.getElementById("zoom-level");
  function updateZoomLevel() {
    zoomLevelElement.textContent = map.getZoom();
    // Setze CSS-Klasse auf dem Leaflet-Container für zoomabhängige Styles
    const container = map.getContainer();
    if (container && container.classList) {
      // Entferne alte zoom-* Klassen
      [1,2,3,4,5,6].forEach((z) => container.classList.remove(`zoom-${z}`));
      const z = Math.round(map.getZoom());
      container.classList.add(`zoom-${z}`);
    }
  }
  map.on("zoomend", updateZoomLevel);
  updateZoomLevel();

  // Layer für verschiedene Objekttypen
  const objectLayers = {};
  // Zähler für Objekte pro Typ
  const objectCounts = {};

  // Layer für Ortsnamen
  const nameLabelsLayer = L.featureGroup();
  // Layer für Linien
  const lineLayer = L.featureGroup();
  // Zähler für Ziplines (Linien)
  let ziplinesCount = 0;
  // Verfügbarkeit von Ortsnamen pro Map
  const namesAvailableByMap = {};

  // Funktion zum Konvertieren von Pixel-Koordinaten in geografische Koordinaten
  function pixelToLatLng(x, y) {
    const lat = 90 - (y / 8192) * 180;
    const lng = (x / 8192) * 360 - 180;
    return [lat, lng];
  }

  // Escape potenziell gefährlicher Zeichen für sichere HTML-Injektion
  function escapeHTML(value) {
    if (value === undefined || value === null) return "";
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  // Ersetzt Newlines (\n) durch <br/> zur HTML-Anzeige
  function convertNewlinesToBr(value) {
    if (value === undefined || value === null) return "";
    return String(value).replace(/\n/g, "<br />");
  }

  // Sichere Identifier (IDs) erzeugen: nur a-z, 0-9, _, -
  function sanitizeIdentifier(value) {
    return String(value)
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, "-");
  }

  function getCheckboxIdForType(type) {
    return `show-${sanitizeIdentifier(type)}`;
  }

  function getNamesCheckboxId() {
    return "show-place-names";
  }

  function getZiplinesCheckboxId() {
    return "show-ziplines";
  }

  // Nur HEX-Farben erlauben (3- oder 6-stellig), sonst auf sicheren Default zurückfallen
  function sanitizeColor(value) {
    const hex = String(value || "").trim();
    if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(hex)) return hex;
    return "#999999";
  }

  // Sicheren Fragment für CSS-Klassen erzeugen
  function sanitizeCssClassFragment(value) {
    return String(value).replace(/[^a-zA-Z0-9_-]/g, "-");
  }

  // Icon-Registry für erweiterte Icon-Unterstützung
  const iconRegistry = {
    // Standard-Icons mit spezifischen Eigenschaften
    'icon_glider': {
      size: [SVG_ICON_SIZE, SVG_ICON_SIZE],
      anchor: [SVG_ICON_ANCHOR, SVG_ICON_ANCHOR]
    },
    // Weitere Icons können hier hinzugefügt werden
    // 'icon_helicopter': {
    //   size: [26, 26],
    //   anchor: [13, 13]
    // }
  };

  // Funktion zum Erstellen von benutzerdefinierten Icons
  function createCustomIcon(iconName, rotation = null, fallbackColor = "#999999", typeClass = "") {
    const iconConfig = iconRegistry[iconName] || {
      size: [SVG_ICON_SIZE, SVG_ICON_SIZE],
      anchor: [SVG_ICON_ANCHOR, SVG_ICON_ANCHOR]
    };

    // Rotation nur auf das innere img-Element anwenden, nicht auf den Container
    const rotationStyle = rotation ? `transform: rotate(${rotation}deg);` : '';

    return L.divIcon({
      className: `map-object-icon ${typeClass}`.trim(),
      html: `<div class="object-icon custom-icon" style="background-color: transparent; border-radius: 50%;">
        <img src="assets/${iconName}.svg" alt="${iconName}" onerror="this.style.display='none'; this.parentElement.style.background='${fallbackColor}'; this.parentElement.style.border='2px solid var(--text-color-main)';" style="width: 100%; height: 100%; object-fit: contain; ${rotationStyle}" />
      </div>`,
      iconSize: iconConfig.size,
      iconAnchor: iconConfig.anchor,
    });
  }

  // Funktion zum Ein-/Ausblenden der Objekte
  function toggleObjects() {
    const currentMapData = AVAILABLE_MAPS.find((map) => map.id === currentMap);
    if (currentMapData) {
      currentMapData.markerTypes.forEach((type) => {
        const checkbox = document.getElementById(getCheckboxIdForType(type));
        if (checkbox && objectLayers[type]) {
          if (checkbox.checked) {
            map.addLayer(objectLayers[type]);
          } else {
            map.removeLayer(objectLayers[type]);
          }
        }
      });
    }
    saveSettings();
  }

  // Ein-/Ausblenden der Ortsnamen
  function togglePlaceNames() {
    const checkbox = document.getElementById(getNamesCheckboxId());
    if (checkbox && nameLabelsLayer) {
      if (checkbox.checked) {
        map.addLayer(nameLabelsLayer);
      } else {
        map.removeLayer(nameLabelsLayer);
      }
    }
    saveSettings();
  }

  // Funktion zum Laden der Objekte aus der JSON-Datei
  async function loadObjects(mapId) {
    try {
      const currentMapData = AVAILABLE_MAPS.find((map) => map.id === mapId);
      if (!currentMapData) return;

      const mapNameWithoutPrefix = currentMapData.name
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, "");
      const response = await fetch(`maps/objects_${mapNameWithoutPrefix}.json`);

      // Entferne alte Layer
      Object.values(objectLayers).forEach((layer) => {
        map.removeLayer(layer);
      });
      Object.keys(objectLayers).forEach((key) => {
        delete objectLayers[key];
      });
      // Entferne bestehende Linien (Layer bleibt auf der Karte)
      lineLayer.clearLayers();
      ziplinesCount = 0;

      // Stelle sicher, dass die Controls sichtbar sind (auch wenn es keine POIs gibt)
      const objectControlsDiv = document.querySelector(".object-controls");
      objectControlsDiv.style.display = "block";

      if (!response.ok) return;

      const data = await response.json();

      if (!data || !data.objects || data.objects.length === 0) {
        // Auch ohne POIs die Controls aktualisieren (Location names / Ziplines)
        updateObjectTypeCheckboxes(mapId);
        return;
      }

      // Erstelle neue Layer für jeden Objekttyp und initialisiere Zähler
      currentMapData.markerTypes.forEach((type) => {
        objectLayers[type] = L.featureGroup();
        objectCounts[type] = 0;
      });

      // Füge Objekte zu den entsprechenden Layern hinzu und zähle sie
      data.objects.forEach((obj) => {
        if (
          !obj ||
          !Array.isArray(obj.coordinates) ||
          obj.coordinates.length !== 2
        ) {
          return;
        }
        const x = Number(obj.coordinates[0]);
        const y = Number(obj.coordinates[1]);
        if (
          !Number.isFinite(x) ||
          !Number.isFinite(y) ||
          x < 0 ||
          x > 8192 ||
          y < 0 ||
          y > 8192
        ) {
          return;
        }
        if (typeof obj.type !== "string") {
          return;
        }
        const [lat, lng] = pixelToLatLng(x, y);

        // Prüfe ob markerTypes verfügbar ist und hole die Farbe
        let markerColor;
        try {
          markerColor = markerTypes[obj.type].color;
        } catch (e) {
          markerColor = "#999999"; // Fallback-Farbe
        }
        const safeMarkerColor = sanitizeColor(markerColor);
        const safeTypeClass = sanitizeCssClassFragment(obj.type);

        // Icon-System: Verwende benutzerdefiniertes Icon oder Standard-Kreis
        let markerIcon;

        if (obj.icon) {
          // Benutzerdefiniertes SVG-Icon verwenden (mit Fallback-Farbe auf Typ-Farbe)
          markerIcon = createCustomIcon(
            obj.icon,
            obj.rotation,
            safeMarkerColor,
            safeTypeClass
          );
        } else {
          // Standard-Kreis-Icon verwenden
          markerIcon = L.divIcon({
            className: `map-object-icon ${safeTypeClass}`,
            html: `<div class="object-icon" style="background-color: ${safeMarkerColor}"></div>`,
            iconSize: [20, 20],
            iconAnchor: [10, 10],
          });
        }

        const marker = L.marker([lat, lng], {
          icon: markerIcon,
        });

        const safeName = escapeHTML(obj.name);
        const safeDescription = escapeHTML(
          obj.description ? obj.description : "",
        );
        const safeNameHtml = convertNewlinesToBr(safeName);
        const safeDescriptionHtml = convertNewlinesToBr(safeDescription);
        const safeId = escapeHTML(obj.id ? obj.id : "");
        const safeType = escapeHTML(obj.type).replace(/_/g, " ");

        marker.bindPopup(`
                    <div class="object-popup">
                        <p><span class="object-type" style="background-color: ${safeMarkerColor}">${safeType}</span></p>
                        <p>${safeNameHtml}</p>
                        <p>${safeDescriptionHtml}</p>
                        <p>${safeId}</p>
                    </div>
                `);

        if (objectLayers[obj.type]) {
          marker.addTo(objectLayers[obj.type]);
          // Zähle das Objekt
          if (objectCounts[obj.type] !== undefined) {
            objectCounts[obj.type]++;
          }
        }
      });

      // Linien hinzufügen (nicht interaktiv)
      if (Array.isArray(data.lines)) {
        data.lines.forEach((line) => {
          if (!Array.isArray(line.coordinates) || line.coordinates.length < 2) return;
          const latlngs = [];
          for (const pair of line.coordinates) {
            if (!Array.isArray(pair) || pair.length !== 2) continue;
            const x = Number(pair[0]);
            const y = Number(pair[1]);
            if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 8192 || y < 0 || y > 8192) continue;
            const [lat, lng] = pixelToLatLng(x, y);
            latlngs.push([lat, lng]);
          }
          if (latlngs.length >= 2) {
            const color = sanitizeColor((typeof overlaySettings !== 'undefined' && overlaySettings.ziplines?.color) || "#ff0000");
            const weight = Number((typeof overlaySettings !== 'undefined' && overlaySettings.ziplines?.weight)) || 2;
            const poly = L.polyline(latlngs, {
              color,
              weight,
              pane: "labelsPane", // unter Marker
              renderer: labelsRenderer,
              interactive: false,
            });
            poly.addTo(lineLayer);
            ziplinesCount++;
          }
        });
      }

      // Aktualisiere die Sichtbarkeit basierend auf den Checkbox-Status
      toggleObjects();

      // Aktualisiere die Checkboxen mit den neuen Zählern
      updateObjectTypeCheckboxes(mapId);
    } catch (error) {
      console.error("Error while loading the objects:", error);
    }
  }

  // Ortsnamen laden
  async function loadPlaceNames(mapId) {
    try {
      const currentMapData = AVAILABLE_MAPS.find((map) => map.id === mapId);
      if (!currentMapData) return;

      const mapNameWithoutPrefix = currentMapData.name
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, "");
      const response = await fetch(`maps/names_${mapNameWithoutPrefix}.json`);

      // Bestehende Labels entfernen
      nameLabelsLayer.clearLayers();
      namesAvailableByMap[mapId] = false;

      if (!response.ok) {
        // Datei fehlt: still ignorieren und Labels-Layer geleert lassen
        updateObjectTypeCheckboxes(mapId);
        return;
      }

      const data = await response.json();
      if (!data || !Array.isArray(data.objects)) {
        updateObjectTypeCheckboxes(mapId);
        return;
      }

      data.objects.forEach((obj) => {
        if (!obj || !Array.isArray(obj.coordinates) || obj.coordinates.length !== 2) return;
        const x = Number(obj.coordinates[0]);
        const y = Number(obj.coordinates[1]);
        if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 8192 || y < 0 || y > 8192) return;

        const [lat, lng] = pixelToLatLng(x, y);
        const safeText = escapeHTML(obj.name_official || obj.name || "");
        const safeTextHtml = convertNewlinesToBr(safeText);
        const idClass = sanitizeCssClassFragment(obj.id || "");
        const baseScale = Math.max(0.25, Math.min(3, Number(obj.scale) || 1));

        const marker = L.marker([lat, lng], {
          pane: "labelsPane",
          icon: L.divIcon({
            className: `map-place-label ${idClass ? `place-` + idClass : ""}`.trim(),
            html: `<span class="place-label-text" style="transform: translate(-50%, -50%) scale(${baseScale})"><span class="place-label-zoom">${safeTextHtml}</span></span>`,
            iconSize: null,
          }),
          keyboard: false,
          opacity: 1,
        });
        nameLabelsLayer.addLayer(marker);
      });

      // Markiere Verfügbarkeit und UI aktualisieren
      namesAvailableByMap[mapId] = (nameLabelsLayer.getLayers().length > 0);
      updateObjectTypeCheckboxes(mapId);
      // Sichtbarkeit an aktuellen Toggle anpassen
      togglePlaceNames();
    } catch (error) {
      console.error("Error while loading place names:", error);
    }
  }

  // Funktion zum Aktualisieren der Objekttyp-Checkboxen
  function updateObjectTypeCheckboxes(mapId) {
    const objectControlsDiv = document.querySelector(".object-controls");
    const currentMapData = AVAILABLE_MAPS.find((map) => map.id === mapId);

    objectControlsDiv.innerHTML = "";

    // Sammelaktionen (am Ende einfügen, aber hier vorbereitet)
    const bulkControls = document.createElement("div");
    bulkControls.className = "object-bulk-controls";
    bulkControls.innerHTML = `
            <button type="button" class="selection-button toggle-all-on">Select all</button>
            <button type="button" class="selection-button toggle-all-off">Select none</button>
        `;

    const handleToggleAll = (checked) => {
      if (!currentMapData) return;
      // Toggle all POI types
      currentMapData.markerTypes.forEach((type) => {
        const checkbox = document.getElementById(getCheckboxIdForType(type));
        if (checkbox) {
          checkbox.checked = checked;
        }
      });
      // Also toggle Location names
      const namesCheckbox = document.getElementById(getNamesCheckboxId());
      if (namesCheckbox) namesCheckbox.checked = checked;
      // Update layers and persist
      toggleObjects();
      togglePlaceNames();
      saveSettings();
    };

    bulkControls
      .querySelector(".toggle-all-on")
      .addEventListener("click", () => handleToggleAll(true));
    bulkControls
      .querySelector(".toggle-all-off")
      .addEventListener("click", () => handleToggleAll(false));

    if (currentMapData) {
      // 1) POI checkboxes first
      currentMapData.markerTypes.forEach((type) => {
        const div = document.createElement("div");
        div.className = "object-type-control";

        // Hole die Farbe für den Objekttyp
        const markerColor = sanitizeColor(
          markerTypes[type]?.color || "#999999",
        );
        const checkboxId = getCheckboxIdForType(type);
        const displayName = String(type).split("_").join(" ");
        const safeDisplayName = escapeHTML(displayName);

        // Hole die Anzahl der Objekte für diesen Typ
        const count = objectCounts[type] || 0;

        div.innerHTML = `
                    <input type="checkbox" id="${checkboxId}" checked>
                    <label for="${checkboxId}" class="object-type-label"><span>${safeDisplayName}</span>
                    <span class="object-count">(${count})</span></label>
                    <div class="color-sample" style="background-color: ${markerColor}"></div>
                `;
        objectControlsDiv.appendChild(div);

        const checkbox = div.querySelector(`#${checkboxId}`);
        if (checkbox) {
          // Setze den Checkbox-Status basierend auf den per-Map gespeicherten Einstellungen
          const stored = settings.showObjectsByMap?.[mapId]?.[type];
          checkbox.checked = stored !== false; // Standard: an, außer explizit false
          checkbox.addEventListener("change", toggleObjects);
        }
      });
      // 2) Location names next (only if available for this map)
      if (namesAvailableByMap[mapId]) {
        const namesDiv = document.createElement("div");
        namesDiv.className = "object-type-control";
        const namesCheckboxId = getNamesCheckboxId();
        namesDiv.innerHTML = `
                      <input type="checkbox" id="${namesCheckboxId}" checked>
                      <label for="${namesCheckboxId}" class="object-type-label"><span>Location names</span></label>
                  `;
        objectControlsDiv.appendChild(namesDiv);
        const namesCheckbox = namesDiv.querySelector(`#${namesCheckboxId}`);
        if (namesCheckbox) {
          const storedNames = settings.showNamesByMap?.[mapId];
          const defaultVisible = true;
          namesCheckbox.checked = storedNames !== undefined ? storedNames : defaultVisible;
          namesCheckbox.addEventListener("change", togglePlaceNames);
        }
      }

      // 3) Ziplines toggle only if there are any lines
      if (ziplinesCount > 0) {
        const zipDiv = document.createElement("div");
        zipDiv.className = "object-type-control";
        const zipCheckboxId = getZiplinesCheckboxId();
        const zipColor = sanitizeColor((typeof overlaySettings !== 'undefined' && overlaySettings.ziplines?.color) || "#999999");
        zipDiv.innerHTML = `
                    <input type="checkbox" id="${zipCheckboxId}" checked>
                    <label for="${zipCheckboxId}" class="object-type-label"><span>Ziplines</span>
                    <span class="object-count">(${ziplinesCount})</span></label>
                    <div class="color-sample" style="background-color: ${zipColor}"></div>
                `;
        objectControlsDiv.appendChild(zipDiv);
        const zipCheckbox = zipDiv.querySelector(`#${zipCheckboxId}`);
        if (zipCheckbox) {
          const storedZip = settings.showZiplinesByMap?.[mapId];
          const defaultVisible = (typeof overlaySettings !== 'undefined' && overlaySettings.ziplines?.defaultVisible) !== false;
          zipCheckbox.checked = storedZip !== undefined ? storedZip : defaultVisible;
          zipCheckbox.addEventListener("change", () => {
            if (zipCheckbox.checked) {
              map.addLayer(lineLayer);
            } else {
              map.removeLayer(lineLayer);
            }
            // Persist only the ziplines state immediately
            const existing = loadSettings();
            const next = {
              ...existing,
              showZiplinesByMap: {
                ...(existing.showZiplinesByMap || {}),
                [mapId]: zipCheckbox.checked,
              },
            };
            localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
            settings = next;
          });
        }
      }

      // 4) Finally the bulk select controls
      objectControlsDiv.appendChild(bulkControls);
    }
  }

  // Füge Checkboxen für Objekttypen hinzu
  const controlsDiv = document.querySelector(".map-controls");
  const objectControlsDiv = document.createElement("div");
  objectControlsDiv.className = "object-controls";
  document.getElementById("map").appendChild(objectControlsDiv);

  // (Location names checkbox is rendered inside updateObjectTypeCheckboxes at the top of .object-controls)

  // Initialisiere die Checkboxen für die aktuelle Karte
  updateObjectTypeCheckboxes(currentMap);

  // Lade Ortsnamen für die aktuelle Karte (setzt namesAvailableByMap und rendert Controls danach)
  loadPlaceNames(currentMap).then(() => {
    // Danach Objekte laden (POI + Linien), damit ziplinesCount vor dem Rendern vorhanden ist
    loadObjects(currentMap);
    // Wende Ziplines-Initialzustand an
    const zipInitCb = document.getElementById(getZiplinesCheckboxId());
    const storedZip = settings.showZiplinesByMap?.[currentMap];
    const defaultVisible = (typeof overlaySettings !== 'undefined' && overlaySettings.ziplines?.defaultVisible) !== false;
    const isVisible = zipInitCb ? zipInitCb.checked : (storedZip !== undefined ? storedZip : defaultVisible);
    if (isVisible) {
      map.addLayer(lineLayer);
    } else {
      map.removeLayer(lineLayer);
    }
  });
  // Ziplines-Layer wird nach Initialisierung der Checkbox unten gesetzt

  // Initialisiere die Layer basierend auf den Einstellungen
  const mapTypesList =
    AVAILABLE_MAPS.find((map) => map.id === currentMap)?.markerTypes || [];
  mapTypesList.forEach((type) => {
    const checkbox = document.getElementById(getCheckboxIdForType(type));
    if (checkbox) {
      const stored = settings.showObjectsByMap?.[currentMap]?.[type];
      checkbox.checked = stored !== false;
    }
  });
  toggleObjects();
  // Ziplines initial basierend auf gespeicherten Einstellungen
  const zipInitCb = document.getElementById(getZiplinesCheckboxId());
  if (zipInitCb) {
    const storedZip = settings.showZiplinesByMap?.[currentMap];
    const defaultVisible = (typeof overlaySettings !== 'undefined' && overlaySettings.ziplines?.defaultVisible) !== false;
    const isVisible = storedZip !== undefined ? storedZip : defaultVisible;
    zipInitCb.checked = isVisible;
    if (isVisible) {
      map.addLayer(lineLayer);
    } else {
      map.removeLayer(lineLayer);
    }
  }

  // Map-Auswahl implementieren
  document.querySelectorAll(".map-button").forEach((button) => {
    const mapId = button.dataset.map;
    const mapData = AVAILABLE_MAPS.find((map) => map.id === mapId);

    // Deaktiviere Button wenn die Karte nicht aktiv ist
    if (!mapData?.active) {
      button.classList.add("inactive");
      button.style.opacity = "0.5";
      button.style.cursor = "not-allowed";
      button.title = "This map has been disabled.";
    }

    button.addEventListener("click", function () {
      const newMap = this.dataset.map;
      const newMapData = AVAILABLE_MAPS.find((map) => map.id === newMap);

      // Prüfe ob die Karte aktiv ist
      if (!newMapData?.active) {
        return; // Ignoriere Klick auf inaktive Karten
      }

      if (newMap !== currentMap) {
        // Entferne alte Karte und alle Layer
        if (mapLayers[currentMap]) {
          map.removeLayer(mapLayers[currentMap]);
        }
        Object.values(objectLayers).forEach((layer) => {
          map.removeLayer(layer);
        });
        Object.keys(objectLayers).forEach((key) => {
          delete objectLayers[key];
        });
        // Entferne Ortsnamen-Layer
        map.removeLayer(nameLabelsLayer);
        nameLabelsLayer.clearLayers();
        // Entferne Linien-Layer
        map.removeLayer(lineLayer);
        lineLayer.clearLayers();

        // Lösche alte Objekt-Zähler
        Object.keys(objectCounts).forEach((key) => {
          delete objectCounts[key];
        });

        // Füge neue Karte hinzu
        map.addLayer(mapLayers[newMap]);
        currentMap = newMap;
        // Aktualisiere die URL in der Adresszeile
        history.pushState(null, '', `?map=${newMapData.name.toLowerCase()}`);

        // Aktualisiere UI
        // Lade aktuelle Settings neu, um frische per-Map-Werte zu erhalten
        settings = loadSettings();
        updateObjectTypeCheckboxes(newMap);
        map.setView(map.getCenter(), 1);

        // Setze den Names-Toggle gemäß gespeicherten Einstellungen
        const namesCb = document.getElementById(getNamesCheckboxId());
        if (namesCb) {
          const storedNames = settings.showNamesByMap?.[newMap];
          namesCb.checked = storedNames !== false; // default: an
        }

        document.querySelectorAll(".map-button").forEach((btn) => {
          btn.classList.remove("active");
        });
        this.classList.add("active");

        // Lade neue Objekte
        loadObjects(newMap);
        // Lade neue Ortsnamen
        loadPlaceNames(newMap);
        // Füge Linien-Layer wieder hinzu, falls aktiv
        (function () {
          const storedZip = settings.showZiplinesByMap?.[newMap];
          const defaultVisible = (typeof overlaySettings !== 'undefined' && overlaySettings.ziplines?.defaultVisible) !== false;
          const isVisible = storedZip !== undefined ? storedZip : defaultVisible;
          const zipCb = document.getElementById(getZiplinesCheckboxId());
          if (zipCb) zipCb.checked = isVisible;
          if (isVisible) {
            map.addLayer(lineLayer);
          }
        })();
        saveSettings();
      }
    });
  });

  // Reset-Button implementieren
  document.getElementById("reset-view").addEventListener("click", () => {
    map.setView(bounds.getCenter(), 1);
    map.fitBounds(bounds);

    const mapTypesList =
      AVAILABLE_MAPS.find((map) => map.id === currentMap)?.markerTypes || [];
    mapTypesList.forEach((type) => {
      const checkbox = document.getElementById(getCheckboxIdForType(type));
      if (checkbox) {
        // Setze anhand der Voreinstellung in config.js (defaultVisible)
        // Fallback: wenn kein Eintrag vorhanden ist, aktiviere standardmäßig
        const isDefaultVisible = markerTypes?.[type]?.defaultVisible;
        checkbox.checked = isDefaultVisible !== false;
      }
    });

    // Ortsnamen standardmäßig aktivieren
    const namesCb = document.getElementById(getNamesCheckboxId());
    if (namesCb) namesCb.checked = true;

    toggleObjects();
    togglePlaceNames();
    // Ziplines Sichtbarkeit anwenden
    const ziplinesCb = document.getElementById(getZiplinesCheckboxId());
    if (ziplinesCb) {
      if (ziplinesCb.checked) {
        map.addLayer(lineLayer);
      } else {
        map.removeLayer(lineLayer);
      }
    }
    saveSettings();
  });

  // Verhindere weiteres Herauszoomen
  map.on("zoomend", () => {
    if (map.getZoom() < MIN_ZOOM) {
      map.setZoom(MIN_ZOOM);
    } else if (map.getZoom() > MAX_ZOOM) {
      map.setZoom(MAX_ZOOM);
    }
    saveSettings();
  });

  // Speichere Position bei Bewegung
  map.on("moveend", saveSettings);

  // (saveSettings is defined earlier and already persists all toggles including names and ziplines)

  // --- Map-Rotation: Passe die Button-Namen an ---
  async function updateMapButtonNamesWithRotation() {
    try {
      const response = await fetch("maps/rotation_eu.json");
      if (!response.ok) throw new Error("Error while loading the map rotation data.");
      const data = await response.json();
      const today = new Date();
      let rotationMaps = [];
      for (const entry of data) {
        const dateStart = new Date(entry.period.start);
        const dateEnd = new Date(entry.period.end);
        dateEnd.setHours(23, 59, 59, 999);
        if (today >= dateStart && today <= dateEnd) {
          rotationMaps = entry.maps || [];
          break;
        }
      }
      // Passe die Button-Namen an
      document.querySelectorAll(".map-button").forEach((btn) => {
        // Ursprünglichen Namen aus data-map extrahieren
        const originalName = btn.dataset.map.replace(/^map\d+_/, "");
        // Finde den Klartextnamen (wie im Button-Text)
        let displayName = btn.textContent.replace(/ \*$/, "");
        // Wenn der Name in der Rotation ist, * anhängen
        if (rotationMaps.includes(displayName)) {
          btn.textContent = displayName + " *";
        } else {
          btn.textContent = displayName;
        }
      });
    } catch (e) {
      // Im Fehlerfall keine Änderung
    }
  }
  updateMapButtonNamesWithRotation();
  // Nach jedem Klick auf einen Map-Button erneut ausführen (falls dynamisch nötig)
  document.querySelectorAll(".map-button").forEach((btn) => {
    btn.addEventListener("click", updateMapButtonNamesWithRotation);
  });

  // --- Sidebar Menü-Logik ---
  const sidebar = document.getElementById("sidebar");
  const menuToggle = document.getElementById("menuToggle");
  function openSidebar() {
    sidebar.classList.remove("collapsed");
    sidebar.classList.add("open");
  }
  function closeSidebar() {
    sidebar.classList.add("collapsed");
    sidebar.classList.remove("open");
  }
  function toggleSidebar() {
    if (sidebar.classList.contains("collapsed")) {
      openSidebar();
    } else {
      closeSidebar();
    }
  }
  menuToggle.addEventListener("click", toggleSidebar);
  // Schließe Sidebar beim Klick außerhalb auf kleinen Bildschirmen
  document.addEventListener("click", function (e) {
    if (window.innerWidth <= 900) {
      if (!sidebar.contains(e.target) && !menuToggle.contains(e.target)) {
        closeSidebar();
      }
    }
  });
  // Standardmäßig Sidebar auf Mobil zu
  if (window.innerWidth <= 900) {
    closeSidebar();
  } else {
    sidebar.classList.remove("collapsed");
  }
  window.addEventListener("resize", function () {
    if (window.innerWidth <= 900) {
      closeSidebar();
    } else {
      sidebar.classList.remove("collapsed");
    }
  });

  // Navigation für Overlay-Seiten (About, Links)
  document.querySelectorAll(".nav-link").forEach((link) => {
    link.addEventListener("click", (e) => {
      const href = link.getAttribute("href");
      // Nur Overlay öffnen, wenn href="#"
      if (href === "#" || href === null || href === "") {
        e.preventDefault();
        const targetPage = link.getAttribute("data-page");
        if (targetPage) {
          document.querySelectorAll(".overlay-page").forEach((page) => {
            page.classList.remove("active");
          });
          const overlay = document.getElementById(`${targetPage}-page`);
          if (overlay) {
            overlay.classList.add("active");
            // Lade Changelog dynamisch, sobald das Changelog-Overlay geöffnet wird
            if (targetPage === "changelog") {
              loadChangelog();
            }
          }
        }
        // Sidebar auf Mobil schließen
        if (window.innerWidth <= 900) {
          closeSidebar();
        }
      } else {
        // Für echte Links Standardverhalten beibehalten
        // Sidebar auf Mobil schließen, wenn im selben Tab geöffnet wird
        if (window.innerWidth <= 900 && link.target !== "_blank") {
          closeSidebar();
        }
      }
    });
  });

  // Schließen-Button für Overlays
  document.querySelectorAll(".close-overlay").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      // Overlay schließen
      const page = btn.getAttribute("data-close");
      const overlay = document.getElementById(`${page}-page`);
      if (overlay) {
        overlay.classList.remove("active");
      }
    });
  });

  // Overlay schließen, wenn außerhalb des Inhalts geklickt wird
  document.querySelectorAll(".overlay-page").forEach((overlay) => {
    overlay.addEventListener("mousedown", function (e) {
      // Prüfe, ob auf das Overlay selbst (nicht auf den Inhalt) geklickt wurde
      if (e.target === overlay) {
        overlay.classList.remove("active");
      }
    });
  });

  // Overlay mit Escape-Taste schließen
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      document.querySelectorAll(".overlay-page").forEach((overlay) => {
        if (overlay.classList.contains("active")) {
          overlay.classList.remove("active");
        }
      });
    }
  });

  // --- Changelog dynamisch laden ---
  let changelogLoaded = false;
  async function loadChangelog() {
    const container = document.getElementById("changelog-content");
    if (!container) return;
    if (
      changelogLoaded &&
      container.textContent &&
      container.textContent.length > 0
    )
      return;
    container.textContent = "Loading changelog…";
    try {
      const response = await fetch("CHANGELOG.md", { cache: "no-store" });
      if (!response.ok) throw new Error("Couldn't load CHANGELOG.md");
      let text = await response.text();
      // Entferne die erste Überschrift "# Changelog" für eine schönere Anzeige
      text = text.replace(/^#\s*Changelog\s*\n?/i, "");
      container.textContent = text.trim();
      changelogLoaded = true;
    } catch (err) {
      container.textContent = "Error while loading the changelog.";
      console.error(err);
    }
  }
}); // End of DOMContentLoaded event listener
