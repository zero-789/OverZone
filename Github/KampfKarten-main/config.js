// Verfügbare Maps mit ihren Objekttypen
var AVAILABLE_MAPS = [
  {
    id: "map01",
    name: "Erangel",
    markerTypes: ["glider", "secret_room", "revive_station", "gas_station", "boat", "garage", "car_fixed", "bunker"],
    active: true,
  },
  {
    id: "map02",
    name: "Miramar",
    markerTypes: ["glider", "revive_station", "gas_station", "garage", "car_fixed", "bunker"],
    active: true,
  },
  {
    id: "map03",
    name: "Vikendi",
    markerTypes: ["glider", "revive_station", "bunker", "bear_cave", "garage", "lab_camp", "gas_station", "crowbar"],
    active: true,
  },
  {
    id: "map04",
    name: "Taego",
    markerTypes: ["glider", "secret_room", "revive_station", "garage"],
    active: true,
  },
  {
    id: "map05",
    name: "Deston",
    markerTypes: ["glider", "secret_room", "gas_station", "revive_station", "jump_tower"],
    active: true,
  },
  {
    id: "map06",
    name: "Rondo",
    markerTypes: ["glider", "secret_room", "revive_station", "garage", "gas_station", "car_fixed"],
    active: true,
  },
  {
    id: "map07",
    name: "Sanhok",
    markerTypes: [],
    active: true,
  },
  {
    id: "map08",
    name: "Karakin",
    markerTypes: [],
    active: true,
  },
  {
    id: "map09",
    name: "Paramo",
    markerTypes: ["secret_room"],
    active: true,
  },
  {
    id: "map10",
    name: "Haven",
    markerTypes: [],
    active: false,
  },
];

// Zentrale Definition der Marker-Typen mit ihren Eigenschaften
var markerTypes = {
  glider: {
    color: "#E6C400", // Gelb
    defaultVisible: true,
  },
  secret_room: {
    color: "#8E44AD", // Violett
    defaultVisible: true,
  },
  revive_station: {
    color: "#0048AA", // Blau
    defaultVisible: false,
  },
  gas_station: {
    color: "#FF8E91", // Lachs
    defaultVisible: true,
  },
  bunker: {
    color: "#889D00", // Militärgrün
    defaultVisible: true,
  },
  garage: {
    color: "#AC0022", // Rot
    defaultVisible: false,
  },
  bear_cave: {
    color: "#AD5B00", // Braun
    defaultVisible: true,
  },
  lab_camp: {
    color: "#8EC1FF", // Eis-Blau
    defaultVisible: false,
  },
  jump_tower: {
    color: "#FF8709", // Orange
    defaultVisible: false,
  },
  crowbar: {
    color: "#9582cb", // Violet
    defaultVisible: false,
  },
  shop: {
    color: "#60874b", // Hellgrün
    defaultVisible: false,
  },
  safe: {
    color: "#dd1783", // Hot Pink
    defaultVisible: false,
  },
  car_fixed: {
    color: "#318821", // Neutral Green
    defaultVisible: true,
  },
  boat: {
    color: "#10ABB7", // Blau
    defaultVisible: true,
  },
};

// Zusätzliche Overlay-Einstellungen (nicht-POI Layer)
var overlaySettings = {
  ziplines: {
    color: "#B31717",
    weight: 2,
    defaultVisible: true,
  },
};

// Standardeinstellungen
var defaultSettings = {
  selectedMap: AVAILABLE_MAPS[0].id,
  zoom: 1,
  center: [0, 0],
  showObjects: Object.fromEntries(
    Object.entries(markerTypes).map(([key, value]) => [
      key,
      value.defaultVisible,
    ]),
  ),
};
