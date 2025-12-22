const express = require("express");
const http = require("http");
const socketIO = require("socket.io");
const path = require("path");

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

// Serve static files from public directory
app.use(express.static(path.join(__dirname, "public")));

// Socket.IO connection handling
io.on("connection", (socket) => {
  console.log("Client connected:", socket.id);

  // Handle gift events from the controller UI
  socket.on("send_gift", (data) => {
    const { gift_name, username } = data;
    console.log(`Gift received: ${gift_name} from ${username || "Anonymous"}`);

    // Broadcast to all connected game clients
    io.emit("tiktok_gift", {
      gift_name: gift_name,
      username: username || null,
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
  console.log(`Available gifts: ${Object.keys(GIFT_MAPPING).join(", ")}`);
});
