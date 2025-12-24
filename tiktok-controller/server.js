const express = require("express");
const http = require("http");
const socketIO = require("socket.io");
const path = require("path");
let WebcastPushConnection;
try {
  WebcastPushConnection =
    require("tiktok-live-connector").WebcastPushConnection;
} catch (e) {
  console.warn(
    "tiktok-live-connector not installed. Please run 'npm install tiktok-live-connector'"
  );
}

const app = express();
const server = http.createServer(app);
const io = socketIO(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
  },
});

const PORT = 3000;

// Gift to Character mapping
const GIFT_MAPPING = {
  Rosa: "Bandit",
  "Tiny Diny": "Deep",
  "Pumpkin Latte": "John",
  Gutab: "Henry",
  "Fruit Plate": "Rudolf",
  "Heart Gaze": "Louis",
  "Tiny Diny in Love": "Firen",
  Perfume: "Freeze",
  "S Flowers": "Dennis",
  "Tiny Diny Hotdog": "Woody",
  Dombra: "Davis",
};

const NAME_TO_ID = {
  Bandit: 30,
  Deep: 1,
  John: 2,
  Henry: 4,
  Rudolf: 5,
  Louis: 6,
  Firen: 7,
  Freeze: 8,
  Dennis: 9,
  Woody: 10,
  Davis: 11,
};

// Like Spawn Sequence (Bandit, Deep, John, Henry, ...)
const LIKE_SPAWN_SEQUENCE = [30, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11];

// Serve static files from public directory
app.use(express.static(path.join(__dirname, "public")));

let tiktokConnection = null;
let likeAccumulator = 0;
let commentCounters = {}; // { "Bandit": 0, "Deep": 5, ... }

function spawnFromLikes(prevCount, newCount, username) {
  // Thresholds: 25, 35, 45, 55, ...
  // Formula: 25 + (i * 10)

  for (let i = 0; i < LIKE_SPAWN_SEQUENCE.length * 2; i++) {
    // Start looping if we run out of sequence
    const seqIndex = i % LIKE_SPAWN_SEQUENCE.length;

    let threshold = 25 + i * 10;

    if (prevCount < threshold && newCount >= threshold) {
      const charId = LIKE_SPAWN_SEQUENCE[seqIndex];
      console.log(
        `[TikTok] Like Threshold ${threshold} reached by ${username}! Spawning ID ${charId}`
      );
      io.emit("tiktok_spawn", {
        id: charId,
        username: username || "TikTok Likes",
      });
    }
  }
}

function processCommentSpawn(comment, username) {
  const lowerComment = comment.toLowerCase();

  Object.keys(NAME_TO_ID).forEach((charName) => {
    if (lowerComment.includes(charName.toLowerCase())) {
      if (!commentCounters[charName]) commentCounters[charName] = 0;
      commentCounters[charName]++;

      console.log(
        `[TikTok] Comment mention: ${charName} (${commentCounters[charName]}/10)`
      );

      if (commentCounters[charName] >= 10) {
        commentCounters[charName] = 0; // Reset after spawn
        const charId = NAME_TO_ID[charName];
        console.log(
          `[TikTok] Comment Threshold reached for ${charName}! Spawning ID ${charId}`
        );
        io.emit("tiktok_spawn", {
          id: charId,
          username: username || "TikTok Chat",
        });
      }
    }
  });
}

// Socket.IO connection handling
io.on("connection", (socket) => {
  console.log("Client connected:", socket.id);

  // Handle gift events from the controller UI (Manual Test)
  socket.on("send_gift", (data) => {
    const { gift_name, username } = data;
    console.log(`Manual Gift: ${gift_name} from ${username || "Anonymous"}`);
    io.emit("tiktok_gift", {
      gift_name: gift_name,
      username: username || null,
    });
  });

  // Handle TikTok Connection request
  socket.on("connect_tiktok", (username) => {
    if (!WebcastPushConnection) {
      socket.emit("tiktok_status", {
        status: "error",
        message: "Library missing",
      });
      return;
    }

    if (tiktokConnection) {
      try {
        tiktokConnection.disconnect();
      } catch (e) {}
    }

    console.log(`Connecting to TikTok Live: @${username}`);
    tiktokConnection = new WebcastPushConnection(username);
    likeAccumulator = 0;
    commentCounters = {}; // Reset counters on new connection

    tiktokConnection
      .connect()
      .then((state) => {
        console.info(`Connected to roomId ${state.roomId}`);
        socket.emit("tiktok_status", {
          status: "connected",
          username: username,
        });

        // Debug spawn to confirm connection
        // io.emit("tiktok_spawn", { id: 30, username: "System" });
      })
      .catch((err) => {
        console.error("Failed to connect", err);
        socket.emit("tiktok_status", { status: "error", message: err.message });
      });

    // Events
    tiktokConnection.on("gift", (data) => {
      // console.log(`[TikTok] Gift: ${data.giftName} x${data.repeatCount} from ${data.uniqueId}`);
      if (data.giftType === 1 && !data.repeatEnd) {
        // Streak handling optimization could go here
      }

      io.emit("tiktok_gift", {
        gift_name: data.giftName,
        username: data.uniqueId,
        amount: data.repeatCount,
      });
    });

    tiktokConnection.on("like", (data) => {
      const likes = data.likeCount; // Likes in this batch
      // const total = data.totalLikeCount;

      const prev = likeAccumulator;
      likeAccumulator += likes;
      spawnFromLikes(prev, likeAccumulator, data.uniqueId);

      io.emit("tiktok_like", {
        count: likes,
        total: likeAccumulator,
        username: data.uniqueId,
      });
    });

    tiktokConnection.on("chat", (data) => {
      io.emit("tiktok_chat", {
        message: data.comment,
        username: data.uniqueId,
      });
      processCommentSpawn(data.comment, data.uniqueId);
    });

    tiktokConnection.on("share", (data) => {
      console.log(`[TikTok] Share from ${data.uniqueId}`);
      // Every share -> Spawn Rudolf (ID 5)
      io.emit("tiktok_spawn", { id: 5, username: data.uniqueId });
    });
  });

  socket.on("disconnect", () => {
    console.log("Client disconnected:", socket.id);
  });
});

// API endpoint to get available gifts
app.get("/api/gifts", (req, res) => {
  res.json({
    gifts: Object.keys(GIFT_MAPPING),
    mapping: GIFT_MAPPING,
  });
});

server.listen(PORT, () => {
  console.log(`TikTok Controller Server running on http://localhost:${PORT}`);
  console.log("Waiting for connections...");
});
