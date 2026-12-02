import express from "express";
import cors from "cors";
import multer from "multer";
import fs from "fs";
import path from "path";

const app = express();

app.use(cors());
app.use(express.json());

const DATA_FILE = "characters.json";
const UPLOAD_DIR = "uploads";

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR);
}

if (!fs.existsSync(DATA_FILE)) {
  fs.writeFileSync(DATA_FILE, "[]");
}

app.use("/uploads", express.static(UPLOAD_DIR));

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    const uniqueName = Date.now() + "-" + file.originalname.replace(/[^a-zA-Z0-9.-]/g, "_");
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

function getCharacters() {
  return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
}

function saveCharacters(characters) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(characters, null, 2));
}

app.get("/", (req, res) => {
  res.send("AB BOSS AI STATION Backend is running!");
});

app.get("/health", (req, res) => {
  res.json({
    status: "online",
    app: "AB BOSS AI STATION"
  });
});

// Get all characters
app.get("/api/characters", (req, res) => {
  res.json(getCharacters());
});

// Add a new character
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
// Update an existing character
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
// Delete a character
app.delete("/api/characters/:id", (req, res) => {
  const characters = getCharacters();
  const updated = characters.filter(
    character => character.id !== req.params.id
  );

  if (updated.length === characters.length) {
    return res.status(404).json({ error: "Character not found" });
  }

  saveCharacters(updated);
  res.json({ message: "Character deleted successfully" });
});

app.use((err, req, res, next) => {
  res.status(400).json({ error: err.message });
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
             
