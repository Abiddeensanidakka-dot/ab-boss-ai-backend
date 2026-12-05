
import express from "express";
import cors from "cors";
import multer from "multer";
import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";
import { createClient } from "@supabase/supabase-js";

const app = express();

const BASE_DIR = process.cwd();
// ======================================
// SUPABASE CONNECTION
// ======================================

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY;

if (!supabaseUrl || !supabaseSecretKey) {
  throw new Error("Missing Supabase environment variables");
}

const supabase = createClient(supabaseUrl, supabaseSecretKey);

// ======================================
// APP CONFIGURATION
// ======================================

app.use(cors());
app.use(express.json({ limit: "10mb" }));

const DATA_FILE = path.join(BASE_DIR, "characters.json");
const LOCATIONS_FILE = path.join(BASE_DIR, "locations.json");
const PROJECTS_FILE = path.join(BASE_DIR, "projects.json");
const SCENES_FILE = path.join(BASE_DIR, "scenes.json");
const EPISODES_FILE = path.join(BASE_DIR, "episodes.json");
const UPLOAD_DIR = path.join(BASE_DIR, "uploads");
// ======================================
// INITIALIZE DATABASE
// ======================================
for (const file of [
  DATA_FILE,
  LOCATIONS_FILE,
  PROJECTS_FILE,
  SCENES_FILE,
  EPISODES_FILE
]) {

  if (!fs.existsSync(file)) {
    fs.writeFileSync(file, "[]");
  }
}

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

app.use("/uploads", express.static(UPLOAD_DIR));

// ======================================
// IMAGE UPLOAD CONFIGURATION
// ======================================

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOAD_DIR);
  },

  filename: (req, file, cb) => {
    const extension = path.extname(file.originalname)
      .toLowerCase()
      .replace(/[^.a-z0-9]/g, "");

    cb(null, randomUUID() + extension);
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

// ======================================
// DATABASE FUNCTIONS
// ======================================

function readData(file) {
  const data = JSON.parse(
    fs.readFileSync(file, "utf8")
  );

  if (!Array.isArray(data)) {
    throw new Error(`Invalid database format: ${file}`);
  }

  return data;
}

function saveData(file, data) {
  const temporaryFile = file + "." + randomUUID() + ".tmp";

  fs.writeFileSync(
    temporaryFile,
    JSON.stringify(data, null, 2)
  );

  fs.renameSync(temporaryFile, file);
}
// ======================================
// EPISODES DATABASE
// ======================================

function getEpisodes() {
  return readData(EPISODES_FILE);
}

function saveEpisodes(data) {
  saveData(EPISODES_FILE, data);
    }
// ======================================
// SCENES DATABASE
// ======================================

function getScenes() {
  return readData(SCENES_FILE);
}

function saveScenes(data) {
  saveData(SCENES_FILE, data);
    }

// ======================================
// CHARACTERS DATABASE
// ======================================

function getCharacters() {
  return readData(DATA_FILE);
}

function saveCharacters(data) {
  saveData(DATA_FILE, data);
}

// ======================================
// LOCATIONS DATABASE
// ======================================

function getLocations() {
  return readData(LOCATIONS_FILE);
}

function saveLocations(data) {
  saveData(LOCATIONS_FILE, data);
}

// ======================================
// PROJECTS DATABASE
// ======================================

function getProjects() {
  return readData(PROJECTS_FILE);
}

function saveProjects(data) {
  saveData(PROJECTS_FILE, data);
}

// ======================================
// HELPER FUNCTIONS
// ======================================

function normalize(value) {
  return String(value || "").trim().toLowerCase();
}

function projectExists(name) {
  return getProjects().some(
    item => normalize(item.name) === normalize(name)
  );
}

function createId() {
  return randomUUID();
}

// ======================================
// HOME ROUTE
// ======================================

app.get("/", (req, res) => {
  res.send("AB BOSS Ai STATION Backend is running!");
});

// ======================================
// HEALTH CHECK
// ======================================

app.get("/health", (req, res) => {
  res.json({
    status: "online",
    app: "AB BOSS Ai STATION"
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

// CREATE PROJECT

app.post(
  "/api/projects",
  upload.single("image"),
  (req, res) => {

    const name = req.body.name?.trim();
    const description = req.body.description?.trim();

    if (!name || !description) {
      return res.status(400).json({
        error: "Project name and description are required"
      });
    }

    const projects = getProjects();

    const exists = projects.some(
      item => normalize(item.name) === normalize(name)
    );

    if (exists) {
      return res.status(409).json({
        error: "Project already exists"
      });
    }

    const project = {
      id: createId(),
      name,
      description,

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

// UPDATE PROJECT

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
      if (typeof name !== "string" || !name.trim()) {
        return res.status(400).json({
          error: "Project name cannot be empty"
        });
      }

      const duplicate = projects.some(
        item =>
          item.id !== project.id &&
          normalize(item.name) === normalize(name)
      );

      if (duplicate) {
        return res.status(409).json({
          error: "Another project already uses this name"
        });
      }

      const oldName = project.name;
      const newName = name.trim();

      project.name = newName;

      // UPDATE LINKED CHARACTERS

      const characters = getCharacters();

      characters.forEach(item => {
        if (normalize(item.project) === normalize(oldName)) {
          item.project = newName;
        }
      });

      saveCharacters(characters);

      // UPDATE LINKED LOCATIONS

      const locations = getLocations();

      locations.forEach(item => {
        if (normalize(item.project) === normalize(oldName)) {
          item.project = newName;
        }
      });

      saveLocations(locations);
    }

    if (description !== undefined) {
      if (typeof description !== "string") {
        return res.status(400).json({
          error: "Invalid project description"
        });
      }

      project.description = description.trim();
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
  const scenes = getScenes();

  const hasCharacters = characters.some(
    item => normalize(item.project) === normalize(project.name)
  );

  const hasLocations = locations.some(
    item => normalize(item.project) === normalize(project.name)
  );

  const hasScenes = scenes.some(
    item => normalize(item.project) === normalize(project.name)
  );

  if (hasCharacters || hasLocations || hasScenes) {
    return res.status(409).json({
      error: "Cannot delete project while characters, locations or scenes are linked to it"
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

// GET ALL CHARACTERS

app.get("/api/characters", (req, res) => {
  const characters = getCharacters();
  const { project } = req.query;

  if (project) {
    return res.json(
      characters.filter(
        item => normalize(item.project) === normalize(project)
      )
    );
  }

  res.json(characters);
});

// GET ONE CHARACTER

app.get("/api/characters/:id", (req, res) => {
  const characters = getCharacters();

  const character = characters.find(
    item => item.id === req.params.id
  );

  if (!character) {
    return res.status(404).json({
      error: "Character not found"
    });
  }

  res.json(character);
});

// CREATE CHARACTER

app.post(
  "/api/characters",
  upload.single("image"),
  (req, res) => {

    const {
      name,
      description,
      project,
      species,
      role,
      appearance,
      outfit,
      identityLock
    } = req.body;

    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof project !== "string" ||
      !project.trim()
    ) {
      return res.status(400).json({
        error: "Character name and project are required"
      });
    }

    if (!projectExists(project)) {
      return res.status(404).json({
        error: "Project not found"
      });
    }

    const characters = getCharacters();

    const character = {
      id: createId(),
      name: name.trim(),
      description: description || "",
      project: project.trim(),
      species: species || "",
      role: role || "",
      appearance: appearance || "",
      outfit: outfit || "",
      identityLock: identityLock || "",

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

app.patch(
  "/api/characters/:id",
  upload.single("image"),
  (req, res) => {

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
      project,
      species,
      role,
      appearance,
      outfit,
      identityLock
    } = req.body;

    if (name !== undefined) {
      if (typeof name !== "string" || !name.trim()) {
        return res.status(400).json({
          error: "Character name cannot be empty"
        });
      }

      character.name = name.trim();
    }

    if (project !== undefined) {
      if (!projectExists(project)) {
        return res.status(404).json({
          error: "Project not found"
        });
      }

      character.project = project.trim();
    }

    if (description !== undefined) character.description = description;
    if (species !== undefined) character.species = species;
    if (role !== undefined) character.role = role;
    if (appearance !== undefined) character.appearance = appearance;
    if (outfit !== undefined) character.outfit = outfit;
    if (identityLock !== undefined) character.identityLock = identityLock;

    if (req.file) {
      character.image = `/uploads/${req.file.filename}`;
    }

    character.updatedAt = new Date().toISOString();

    saveCharacters(characters);

    res.json({
      message: "Character updated successfully",
      character
    });
  }
);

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

// GET ALL LOCATIONS

app.get("/api/locations", (req, res) => {
  const locations = getLocations();
  const { project } = req.query;

  if (project) {
    return res.json(
      locations.filter(
        item => normalize(item.project) === normalize(project)
      )
    );
  }

  res.json(locations);
});

// GET ONE LOCATION

app.get("/api/locations/:id", (req, res) => {
  const locations = getLocations();

  const location = locations.find(
    item => item.id === req.params.id
  );

  if (!location) {
    return res.status(404).json({
      error: "Location not found"
    });
  }

  res.json(location);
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

    if (
      !name ||
      !description ||
      !project
    ) {
      return res.status(400).json({
        error: "Location name, description and project are required"
      });
    }

    if (!projectExists(project)) {
      return res.status(404).json({
        error: "Project not found"
      });
    }

    const locations = getLocations();

    const location = {
      id: createId(),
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

app.patch(
  "/api/locations/:id",
  upload.single("image"),
  (req, res) => {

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

    if (project !== undefined) {
      if (!projectExists(project)) {
        return res.status(404).json({
          error: "Project not found"
        });
      }

      location.project = project.trim();
    }

    if (req.file) {
      location.image = `/uploads/${req.file.filename}`;
    }

    location.updatedAt = new Date().toISOString();

    saveLocations(locations);

    res.json({
      message: "Location updated successfully",
      location
    });
  }
);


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

 // GET ONE SCENE

app.get("/api/scenes/:id", (req, res) => {
  const scenes = getScenes();

  const scene = scenes.find(
    item => item.id === req.params.id
  );

  if (!scene) {
    return res.status(404).json({
      error: "Scene not found"
    });
  }

  res.json(scene);
});

 // CREATE SCENE

app.post("/api/scenes", (req, res) => {
  const {
    project,
    episodeNumber,
    sceneNumber,
    title,
    duration,
    visual,
    action,
    dialogue,
    sfx,
    continuity
  } = req.body;

  if (
    typeof project !== "string" ||
    !project.trim() ||
    !projectExists(project)
  ) {
    return res.status(400).json({
      error: "Valid project is required"
    });
  }

  const scene = {
    id: createId(),
    project: project.trim(),
    episodeNumber: episodeNumber || "",
    sceneNumber: sceneNumber || "",
    title: title || "",
    duration: duration || "",
    visual: visual || "",
    action: action || "",
    dialogue: dialogue || "",
    sfx: sfx || "",
    continuity: continuity || "",
    createdAt: new Date().toISOString()
  };

  const scenes = getScenes();
  scenes.push(scene);
  saveScenes(scenes);

  res.status(201).json({
    message: "Scene saved successfully",
    scene
  });
});

 // UPDATE SCENE

app.patch("/api/scenes/:id", (req, res) => {
  const scenes = getScenes();

  const scene = scenes.find(
    item => item.id === req.params.id
  );

  if (!scene) {
    return res.status(404).json({
      error: "Scene not found"
    });
  }

  const {
    project,
    episodeNumber,
    sceneNumber,
    title,
    duration,
    visual,
    action,
    dialogue,
    sfx,
    continuity
  } = req.body;

  if (project !== undefined) {
    if (
      typeof project !== "string" ||
      !project.trim() ||
      !projectExists(project)
    ) {
      return res.status(400).json({
        error: "Valid project is required"
      });
    }

    scene.project = project.trim();
  }

  if (episodeNumber !== undefined) scene.episodeNumber = episodeNumber;
  if (sceneNumber !== undefined) scene.sceneNumber = sceneNumber;
  if (title !== undefined) scene.title = title;
  if (duration !== undefined) scene.duration = duration;
  if (visual !== undefined) scene.visual = visual;
  if (action !== undefined) scene.action = action;
  if (dialogue !== undefined) scene.dialogue = dialogue;
  if (sfx !== undefined) scene.sfx = sfx;
  if (continuity !== undefined) scene.continuity = continuity;

  scene.updatedAt = new Date().toISOString();

  saveScenes(scenes);

  res.json({
    message: "Scene updated successfully",
    scene
  });
}); 
 
 // DELETE SCENE

app.delete("/api/scenes/:id", (req, res) => {
  const scenes = getScenes();

  const updated = scenes.filter(
    item => item.id !== req.params.id
  );

  if (updated.length === scenes.length) {
    return res.status(404).json({
      error: "Scene not found"
    });
  }

  saveScenes(updated);

  res.json({
    message: "Scene deleted successfully"
  });
});
  

// ======================================
// SCENES API
// ======================================

// GET ALL SCENES

app.get("/api/scenes", (req, res) => {
  const scenes = getScenes();
  const { project } = req.query;

  if (project) {
    return res.json(
      scenes.filter(
        item => normalize(item.project) === normalize(project)
      )
    );
  }

  res.json(scenes);
});
// ======================================
// EPISODES API
// ======================================

// GET ALL EPISODES

app.get("/api/episodes", (req, res) => {
  let episodes = getEpisodes();

  if (req.query.project) {
    episodes = episodes.filter(
      item => normalize(item.project) === normalize(req.query.project)
    );
  }

  if (req.query.seasonNumber) {
    episodes = episodes.filter(
      item => String(item.seasonNumber) === String(req.query.seasonNumber)
    );
  }

  res.json(episodes);
});

// GET SINGLE EPISODE

app.get("/api/episodes/:id", (req, res) => {
  const episode = getEpisodes().find(
    item => item.id === req.params.id
  );

  if (!episode) {
    return res.status(404).json({
      error: "Episode not found"
    });
  }

  res.json(episode);
});

// CREATE EPISODE

app.post("/api/episodes", (req, res) => {
  const {
    project,
    seasonNumber,
    episodeNumber,
    title,
    description
  } = req.body;

  if (!project || !projectExists(project)) {
    return res.status(400).json({
      error: "Valid project is required"
    });
  }

  if (!seasonNumber || !episodeNumber || !title) {
    return res.status(400).json({
      error: "Season number, episode number and title are required"
    });
  }

  const episodes = getEpisodes();

  const duplicate = episodes.some(
    item =>
      normalize(item.project) === normalize(project) &&
      String(item.seasonNumber) === String(seasonNumber) &&
      String(item.episodeNumber) === String(episodeNumber)
  );

  if (duplicate) {
    return res.status(409).json({
      error: "Episode already exists in this season"
    });
  }

  const episode = {
    id: createId(),
    project: project.trim(),
    seasonNumber: String(seasonNumber),
    episodeNumber: String(episodeNumber),
    title: title.trim(),
    description: description || "",
    createdAt: new Date().toISOString()
  };

  episodes.push(episode);
  saveEpisodes(episodes);

  res.status(201).json({
    message: "Episode saved successfully",
    episode
  });
});

// UPDATE EPISODE

app.patch("/api/episodes/:id", (req, res) => {
  const episodes = getEpisodes();

  const index = episodes.findIndex(
    item => item.id === req.params.id
  );

  if (index === -1) {
    return res.status(404).json({
      error: "Episode not found"
    });
  }

  const {
    seasonNumber,
    episodeNumber,
    title,
    description
  } = req.body;

  const updated = {
    ...episodes[index],
    ...(seasonNumber !== undefined && {
      seasonNumber: String(seasonNumber)
    }),
    ...(episodeNumber !== undefined && {
      episodeNumber: String(episodeNumber)
    }),
    ...(title !== undefined && {
      title: String(title).trim()
    }),
    ...(description !== undefined && {
      description: String(description)
    }),
    updatedAt: new Date().toISOString()
  };

  if (
    !updated.seasonNumber ||
    !updated.episodeNumber ||
    !updated.title
  ) {
    return res.status(400).json({
      error: "Season number, episode number and title are required"
    });
  }

  const duplicate = episodes.some(
    (item, i) =>
      i !== index &&
      normalize(item.project) === normalize(updated.project) &&
      String(item.seasonNumber) === String(updated.seasonNumber) &&
      String(item.episodeNumber) === String(updated.episodeNumber)
  );

  if (duplicate) {
    return res.status(409).json({
      error: "Episode already exists in this season"
    });
  }

  episodes[index] = updated;
  saveEpisodes(episodes);

  res.json({
    message: "Episode updated successfully",
    episode: updated
  });
});

// DELETE EPISODE

app.delete("/api/episodes/:id", (req, res) => {
  const episodes = getEpisodes();

  const episode = episodes.find(
    item => item.id === req.params.id
  );

  if (!episode) {
    return res.status(404).json({
      error: "Episode not found"
    });
  }

  const remaining = episodes.filter(
    item => item.id !== req.params.id
  );

  saveEpisodes(remaining);

  res.json({
    message: "Episode deleted successfully"
  });
});

// ======================================
// NOT FOUND HANDLER
// ======================================

app.use((req, res) => {
  res.status(404).json({
    error: "API endpoint not found"
  });
});

// ======================================
// ERROR HANDLER
// ======================================

app.use((err, req, res, next) => {

  if (res.headersSent) {
    return next(err);
  }

  const status = err instanceof multer.MulterError
    ? err.code === "LIMIT_FILE_SIZE" ? 413 : 400
    : 400;

  res.status(status).json({
    error: err.message || "Something went wrong"
  });
});

// ======================================
// START SERVER
// ======================================

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`AB BOSS Ai STATION running on port ${PORT}`);
});
                      
