import express from "express";
import cors from "cors";
import multer from "multer";
import fs from "fs";

const app = express();

app.use(cors());
app.use(express.json());

const DATA_FILE = "characters.json";
const LOCATIONS_FILE = "locations.json";
const PROJECTS_FILE = "projects.json";
const UPLOAD_DIR = "uploads";

// INITIALIZE DATABASE FILES

for (const file of [
  DATA_FILE,
  LOCATIONS_FILE,
  PROJECTS_FILE
]) {
  if (!fs.existsSync(file)) {
    fs.writeFileSync(file, "[]");
  }
}

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

app.use("/uploads", express.static(UPLOAD_DIR));

// IMAGE UPLOAD CONFIGURATION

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

  limits: {
    fileSize: 5 * 1024 * 1024
  },

  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith("image/")) {
      cb(null, true);
    } else {
      cb(new Error("Only image files are allowed"));
    }
  }
});

// DATABASE FUNCTIONS

function readData(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function saveData(file, data) {
  fs.writeFileSync(
    file,
    JSON.stringify(data, null, 2)
  );
}

// CHARACTERS DATABASE

function getCharacters() {
  return readData(DATA_FILE);
}

function saveCharacters(data) {
  saveData(DATA_FILE, data);
}

// LOCATIONS DATABASE

function getLocations() {
  return readData(LOCATIONS_FILE);
}

function saveLocations(data) {
  saveData(LOCATIONS_FILE, data);
}

// PROJECTS DATABASE

function getProjects() {
  return readData(PROJECTS_FILE);
}

function saveProjects(data) {
  saveData(PROJECTS_FILE, data);
}

// HOME ROUTE

app.get("/", (req, res) => {
  res.send("AB BOSS AI STATION Backend is running!");
});

// HEALTH CHECK

app.get("/health", (req, res) => {
  res.json({
    status: "online",
    app: "AB BOSS AI STATION"
  });
});

// ======================================
// PROJECTS API
// ======================================

// GET ALL PROJECTS

app.get("/api/projects", (req, res) => {
  res.json(getProjects());
});

// GET ONE PROJECT

app.get("/api/projects/:id", (req, res) => {
  const projects = getProjects();

  const project = projects.find(
    item => item.id === req.params.id
  );

  if (!project) {
    return res.status(404).json({
      error: "Project not found"
    });
  }

  res.json(project);
});

// CREATE PROJECT WITH COVER IMAGE

app.post(
  "/api/projects",
  upload.single("image"),
  (req, res) => {

    const { name, description } = req.body;

    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof description !== "string" ||
      !description.trim()
    ) {
      return res.status(400).json({
        error: "Project name and description are required"
      });
    }

    const projects = getProjects();

    const exists = projects.some(
      item =>
        item.name.toLowerCase() === name.trim().toLowerCase()
    );

    if (exists) {
      return res.status(409).json({
        error: "Project already exists"
      });
    }

    const project = {
      id: Date.now().toString(),
      name: name.trim(),
      description: description.trim(),

      image: req.file
        ? `/uploads/${req.file.filename}`
        : null,

      createdAt: new Date().toISOString()
    };

    projects.push(project);
    saveProjects(projects);

    res.status(201).json({
      message: "Project saved successfully",
      project
    });
  }
);

// UPDATE PROJECT AND COVER IMAGE

app.patch(
  "/api/projects/:id",
  upload.single("image"),
  (req, res) => {

    const projects = getProjects();

    const project = projects.find(
      item => item.id === req.params.id
    );

    if (!project) {
      return res.status(404).json({
        error: "Project not found"
      });
    }

    const { name, description } = req.body;

    if (name !== undefined) {
      if (
        typeof name !== "string" ||
        !name.trim()
      ) {
        return res.status(400).json({
          error: "Project name cannot be empty"
        });
      }

      const duplicate = projects.some(
        item =>
          item.id !== project.id &&
          item.name.toLowerCase() === name.trim().toLowerCase()
      );

      if (duplicate) {
        return res.status(409).json({
          error: "Another project already uses this name"
        });
      }

      const oldName = project.name;
      project.name = name.trim();

      // UPDATE LINKED CHARACTERS

      const characters = getCharacters();

      characters.forEach(item => {
        if (
          item.project?.toLowerCase() === oldName.toLowerCase()
        ) {
          item.project = project.name;
        }
      });

      saveCharacters(characters);

      // UPDATE LINKED LOCATIONS

      const locations = getLocations();

      locations.forEach(item => {
        if (
          item.project?.toLowerCase() === oldName.toLowerCase()
        ) {
          item.project = project.name;
        }
      });

      saveLocations(locations);
    }

    if (description !== undefined) {
      project.description = description;
    }

    if (req.file) {
      project.image = `/uploads/${req.file.filename}`;
    }

    project.updatedAt = new Date().toISOString();

    saveProjects(projects);

    res.json({
      message: "Project updated successfully",
      project
    });
  }
);

// DELETE PROJECT

app.delete("/api/projects/:id", (req, res) => {
  const projects = getProjects();

  const project = projects.find(
    item => item.id === req.params.id
  );

  if (!project) {
    return res.status(404).json({
      error: "Project not found"
    });
  }

  const characters = getCharacters();
  const locations = getLocations();

  const hasCharacters = characters.some(
    item =>
      item.project?.toLowerCase() === project.name.toLowerCase()
  );

  const hasLocations = locations.some(
    item =>
      item.project?.toLowerCase() === project.name.toLowerCase()
  );

  if (hasCharacters || hasLocations) {
    return res.status(409).json({
      error: "Cannot delete project while characters or locations are linked to it"
    });
  }

  saveProjects(
    projects.filter(item => item.id !== req.params.id)
  );

  res.json({
    message: "Project deleted successfully"
  });
});

// ======================================
// CHARACTERS API
// ======================================

// GET CHARACTERS

app.get("/api/characters", (req, res) => {
  const characters = getCharacters();
  const { project } = req.query;

  if (project) {
    return res.json(
      characters.filter(
        item =>
          item.project?.toLowerCase() === project.toLowerCase()
      )
    );
  }

  res.json(characters);
});

// CREATE CHARACTER

app.post(
  "/api/characters",
  upload.single("image"),
  (req, res) => {

    const {
      name,
      description,
      identityLock,
      project
    } = req.body;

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
      project: project || "",

      image: req.file
        ? `/uploads/${req.file.filename}`
        : null,

      createdAt: new Date().toISOString()
    };

    characters.push(character);
    saveCharacters(characters);

    res.status(201).json({
      message: "Character saved successfully",
      character
    });
  }
);

// UPDATE CHARACTER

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

  const {
    name,
    description,
    identityLock,
    project
  } = req.body;

  if (name !== undefined) character.name = name;
  if (description !== undefined) character.description = description;
  if (identityLock !== undefined) character.identityLock = identityLock;
  if (project !== undefined) character.project = project;

  saveCharacters(characters);

  res.json({
    message: "Character updated successfully",
    character
  });
});

// DELETE CHARACTER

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

// ======================================
// LOCATIONS API
// ======================================

// GET LOCATIONS

app.get("/api/locations", (req, res) => {
  const locations = getLocations();
  const { project } = req.query;

  if (project) {
    return res.json(
      locations.filter(
        item =>
          item.project?.toLowerCase() === project.toLowerCase()
      )
    );
  }

  res.json(locations);
});

// CREATE LOCATION

app.post(
  "/api/locations",
  upload.single("image"),
  (req, res) => {

    const {
      name,
      description,
      identityLock,
      project
    } = req.body;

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

      image: req.file
        ? `/uploads/${req.file.filename}`
        : null,

      createdAt: new Date().toISOString()
    };

    locations.push(location);
    saveLocations(locations);

    res.status(201).json({
      message: "Location saved successfully",
      location
    });
  }
);

// UPDATE LOCATION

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

  const {
    name,
    description,
    identityLock,
    project
  } = req.body;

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

// DELETE LOCATION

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

// ======================================
// ERROR HANDLER
// ======================================

app.use((err, req, res, next) => {
  res.status(400).json({
    error: err.message
  });
});

// ======================================
// START SERVER
// ======================================

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
           
