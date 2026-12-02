
import express from "express";
import cors from "cors";
import multer from "multer";
import fs from "fs";

const app = express();

app.use(cors());
app.use(express.json());

const DATA_FILE = "characters.json";
const LOCATIONS_FILE = "locations.json";
const UPLOAD_DIR = "uploads";

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR);
}

if (!fs.existsSync(DATA_FILE)) {
  fs.writeFileSync(DATA_FILE, "[]");
}

if (!fs.existsSync(LOCATIONS_FILE)) {
  fs.writeFileSync(LOCATIONS_FILE, "[]");
}

app.use("/uploads", express.static(UPLOAD_DIR));

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    const uniqueName =
      Date.now() + "-" +
      file.originalname.replace(/[^a-zA-Z0-9.-]/g, "_");
    cb(null, uniqueName);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith("image/")) {
      cb(null, true);
    } else {
      cb(new Error("Only image files are allowed"));
    }
  }
});

// DATA FUNCTIONS

function readData(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function saveData(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

function getCharacters() {
  return readData(DATA_FILE);
}

function saveCharacters(data) {
  saveData(DATA_FILE, data);
}

function getLocations() {
  return readData(LOCATIONS_FILE);
}

function saveLocations(data) {
  saveData(LOCATIONS_FILE, data);
}

// HOME

app.get("/", (req, res) => {
  res.send("AB BOSS AI STATION Backend is running!");
});

app.get("/health", (req, res) => {
  res.json({
    status: "online",
    app: "AB BOSS AI STATION"
  });
});

// CHARACTERS API

app.get("/api/characters", (req, res) => {
  res.json(getCharacters());
});

app.post("/api/characters", upload.single("image"), (req, res) => {
  const { name, description, identityLock } = req.body;

  if (!name || !description) {
    return res.status(400).json({
      error: "Character name and description are required"
    });
  }

  const characters = getCharacters();

  const character = {
    id: Date.now().toString(),
    name,
    description,
    identityLock: identityLock || "",
    image: req.file ? `/uploads/${req.file.filename}` : null,
    createdAt: new Date().toISOString()
  };

  characters.push(character);
  saveCharacters(characters);

  res.status(201).json({
    message: "Character saved successfully",
    character
  });
});

app.patch("/api/characters/:id", (req, res) => {
  const characters = getCharacters();

  const character = characters.find(
    item => item.id === req.params.id
  );

  if (!character) {
    return res.status(404).json({
      error: "Character not found"
    });
  }

  const { name, description, identityLock } = req.body;

  if (name !== undefined) character.name = name;
  if (description !== undefined) character.description = description;
  if (identityLock !== undefined) character.identityLock = identityLock;

  saveCharacters(characters);

  res.json({
    message: "Character updated successfully",
    character
  });
});

app.delete("/api/characters/:id", (req, res) => {
  const characters = getCharacters();

  const updated = characters.filter(
    item => item.id !== req.params.id
  );

  if (updated.length === characters.length) {
    return res.status(404).json({
      error: "Character not found"
    });
  }

  saveCharacters(updated);

  res.json({
    message: "Character deleted successfully"
  });
});

// LOCATIONS API

// Get all locations or filter by project
app.get("/api/locations", (req, res) => {
  const locations = getLocations();
  const { project } = req.query;

  if (project) {
    return res.json(
      locations.filter(
        item => item.project.toLowerCase() === project.toLowerCase()
      )
    );
  }

  res.json(locations);
});

// Add a new location
app.post("/api/locations", upload.single("image"), (req, res) => {
  const { name, description, identityLock, project } = req.body;

  if (!name || !description || !project) {
    return res.status(400).json({
      error: "Location name, description and project are required"
    });
  }

  const locations = getLocations();

  const location = {
    id: Date.now().toString(),
    name,
    description,
    identityLock: identityLock || "",
    project,
    image: req.file ? `/uploads/${req.file.filename}` : null,
    createdAt: new Date().toISOString()
  };

  locations.push(location);
  saveLocations(locations);

  res.status(201).json({
    message: "Location saved successfully",
    location
  });
});

// Update a location
app.patch("/api/locations/:id", (req, res) => {
  const locations = getLocations();

  const location = locations.find(
    item => item.id === req.params.id
  );

  if (!location) {
    return res.status(404).json({
      error: "Location not found"
    });
  }

  const { name, description, identityLock, project } = req.body;

  if (name !== undefined) location.name = name;
  if (description !== undefined) location.description = description;
  if (identityLock !== undefined) location.identityLock = identityLock;
  if (project !== undefined) location.project = project;

  saveLocations(locations);

  res.json({
    message: "Location updated successfully",
    location
  });
});

// Delete a location
app.delete("/api/locations/:id", (req, res) => {
  const locations = getLocations();

  const updated = locations.filter(
    item => item.id !== req.params.id
  );

  if (updated.length === locations.length) {
    return res.status(404).json({
      error: "Location not found"
    });
  }

  saveLocations(updated);

  res.json({
    message: "Location deleted successfully"
  });
});

// ERROR HANDLER

app.use((err, req, res, next) => {
  res.status(400).json({
    error: err.message
  });
});

// START SERVER

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
           
