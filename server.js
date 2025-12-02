// backend/server.js
require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");
const multer = require("multer");
const cors = require("cors");
const { checkLivenessWithClarifai } = require("./clarifaiLiveness");

const app = express();
app.use(cors());
app.use(express.json());

// ---- MongoDB connection ----
// ---- MongoDB connection ----
mongoose
  .connect("mongodb://localhost:27017/photo-app") // <--- SIMPLIFIED CONNECTION
  .then(() => console.log("MongoDB connected"))
  .catch((err) => console.error("MongoDB connection error:", err));

// ---- Mongoose schema ----
const userImageSchema = new mongoose.Schema(
  {
    // you could later add "userId", "name", "email", etc.
    idImage: {
      data: Buffer,
      contentType: String,
    },
    liveImage: {
      data: Buffer,
      contentType: String,
    },
  },
  { timestamps: true }
);

const UserImage = mongoose.model("UserImage", userImageSchema);

// ---- Multer setup (in-memory) ----
const storage = multer.memoryStorage();
const upload = multer({ storage });

// ---- Routes ----

// POST /api/photos : upload ID photo + live photo
app.post(
  "/api/photos",
  upload.fields([
    { name: "idImage", maxCount: 1 },
    { name: "liveImage", maxCount: 1 },
  ]),
  async (req, res) => {
    try {
      if (!req.files || !req.files.idImage || !req.files.liveImage) {
        return res.status(400).json({ message: "Both images are required" });
      }

      const idFile = req.files.idImage[0];
      const liveFile = req.files.liveImage[0];

      // 1️⃣ Call Clarifai liveness API for the live image
      let liveness;
      try {
        liveness = await checkLivenessWithClarifai(liveFile.buffer);
      } catch (err) {
        console.error("Liveness API error:", err.message || err);
        return res
          .status(502)
          .json({ message: "Liveness service failed", error: err.message });
      }

      if (!liveness.isLive) {
        return res.status(400).json({
          message:
            "Liveness check failed. Please show your real face, not a printed or screen photo.",
          liveScore: liveness.liveScore,
          spoofScore: liveness.spoofScore,
        });
      }

      // 2️⃣ Only if liveness is OK, save to MongoDB
      const doc = new UserImage({
        idImage: {
          data: idFile.buffer,
          contentType: idFile.mimetype,
        },
        liveImage: {
          data: liveFile.buffer,
          contentType: liveFile.mimetype,
        },
      });

      const saved = await doc.save();

      res.status(201).json({
        message: "Images stored successfully (liveness passed)",
        id: saved._id,
        liveScore: liveness.liveScore,
        spoofScore: liveness.spoofScore,
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ message: "Server error" });
    }
  }
);

// GET /api/photos/:id : get both images (base64 encoded)
app.get("/api/photos/:id", async (req, res) => {
  try {
    const doc = await UserImage.findById(req.params.id);

    if (!doc) {
      return res.status(404).json({ message: "Not found" });
    }

    const idImageBase64 = doc.idImage.data.toString("base64");
    const liveImageBase64 = doc.liveImage.data.toString("base64");

    res.json({
      id: doc._id,
      idImage: {
        contentType: doc.idImage.contentType,
        data: idImageBase64,
      },
      liveImage: {
        contentType: doc.liveImage.contentType,
        data: liveImageBase64,
      },
      createdAt: doc.createdAt,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

const PORT = 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
