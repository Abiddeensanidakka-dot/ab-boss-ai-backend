
import express from "express";
import cors from "cors";

const app = express();

app.use(cors());
app.use(express.json());

app.get("/", (req, res) => {
  res.send("AB BOSS AI STATION Backend is running!");
});

app.get("/health", (req, res) => {
  res.json({
    status: "online",
    app: "AB BOSS AI STATION"
  });
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
           
