// backend/clarifaiLiveness.js
const axios = require("axios");

const {
  CLARIFAI_PAT,
  CLARIFAI_USER_ID,
  CLARIFAI_APP_ID,
  CLARIFAI_MODEL_ID,
} = process.env;

// Call Clarifai silent-face-anti-spoofing model
async function checkLivenessWithClarifai(imageBuffer) {
  if (!CLARIFAI_PAT) {
    throw new Error("CLARIFAI_PAT not set");
  }

  const base64 = imageBuffer.toString("base64");

  const url = `https://api.clarifai.com/v2/users/${CLARIFAI_USER_ID}/apps/${CLARIFAI_APP_ID}/models/${CLARIFAI_MODEL_ID}/outputs`;

  const payload = {
    inputs: [
      {
        data: {
          image: {
            base64,
          },
        },
      },
    ],
  };

  const res = await axios.post(url, payload, {
    headers: {
      Authorization: "Key " + CLARIFAI_PAT,
      "Content-Type": "application/json",
    },
  });

  const outputs = res.data.outputs;
  if (!outputs || !outputs.length) {
    throw new Error("No outputs from Clarifai");
  }

  const concepts = outputs[0]?.data?.concepts || [];

  //console.log(concepts);

  // 🔍 IMPORTANT: log once to see exact labels from Clarifai
  // console.dir(concepts, { depth: null });

  // Example logic (you MUST adjust names after you see real response):
  let liveScore = 0;
  let spoofScore = 0;

  for (const c of concepts) {
    const name = (c.name || c.id || "").toLowerCase();
    if (name.includes("real") || name.includes("live")) {
      liveScore = Math.max(liveScore, c.value);
    }
    if (name.includes("spoof") || name.includes("fake")) {
      spoofScore = Math.max(spoofScore, c.value);
    }
  }

  // Threshold – tune by experimentation
  const LIVE_THRESHOLD = 0.7;
  const isLive = liveScore >= LIVE_THRESHOLD && liveScore >= spoofScore;

  return {
    isLive,
    liveScore,
    spoofScore,
    rawConcepts: concepts,
  };
}

module.exports = { checkLivenessWithClarifai };
