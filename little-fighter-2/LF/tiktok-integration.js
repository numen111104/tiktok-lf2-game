/**
 * TikTok Integration Module
 * Handles Socket.IO connection and translates gift events to character spawns
 */

define(["LF/AI"], function (AI) {
  const GIFT_TO_CHARACTER = {
    Rosa: 30, // Bandit
    "Tiny Diny": 1, // Deep
    "Pumpkin Latte": 2, // John
    Gutab: 4, // Henry
    "Fruit Plate": 5, // Rudolf
    "Heart Gaze": 6, // Louis
    "Tiny Diny in Love": 7, // Firen
    Perfume: 8, // Freeze
    "S Flowers": 9, // Dennis
    "Tiny Diny Hotdog": 10, // Woody
    Dombra: 11, // Davis
  };

  function TikTokIntegration(config) {
    this.match = config.match;
    this.socket = null;
    this.enabled = config.enabled !== false;
    this.serverUrl = config.serverUrl || "http://localhost:3000";
  }

  TikTokIntegration.prototype.connect = function () {
    if (!this.enabled || !window.io) {
      console.log("TikTok integration disabled or Socket.IO not available");
      return;
    }

    const self = this;

    try {
      this.socket = io(this.serverUrl);

      this.socket.on("connect", function () {
        console.log("Connected to TikTok controller");
      });

      this.socket.on("disconnect", function () {
        console.log("Disconnected from TikTok controller");
      });

      this.socket.on("tiktok_gift", function (data) {
        self.handleGiftEvent(data);
      });
      
      this.socket.on("tiktok_spawn", function (data) {
        self.handleSpawnEvent(data);
      });
    } catch (error) {
      console.error("Failed to connect to TikTok controller:", error);
    }
  };
  
  TikTokIntegration.prototype.handleSpawnEvent = function (data) {
    const charId = data.id;
    const username = data.username || "System";
    console.log(`[TikTok] Spawn Event: ID ${charId} for ${username}`);

    if (this.match && this.match.spawn_ai_character && charId) {
      this.match.spawn_ai_character(charId, username);
    }
  };

  TikTokIntegration.prototype.handleGiftEvent = function (data) {
    const giftName = data.gift_name;
    const username = data.username || "Anonymous";

    console.log(`[TikTok] Gift received: ${giftName} from ${username}`);

    const characterId = GIFT_TO_CHARACTER[giftName];

    if (!characterId) {
      console.warn(`[TikTok] Unknown gift: ${giftName}`);
      return;
    }

    console.log(`[TikTok] Mapping ${giftName} -> Character ID ${characterId}`);

    // Spawn character via match
    if (this.match && this.match.spawn_ai_character) {
      console.log(
        `[TikTok] Calling spawn_ai_character(${characterId}, "${username}")`
      );
      this.match.spawn_ai_character(characterId, username);
      console.log(`[TikTok] Spawn request sent successfully`);
    } else {
      console.error(
        "[TikTok] Match instance not available or spawn method missing"
      );
      console.error("[TikTok] Match:", this.match);
      console.error(
        "[TikTok] spawn_ai_character:",
        this.match ? this.match.spawn_ai_character : "N/A"
      );
    }
  };

  TikTokIntegration.prototype.disconnect = function () {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  };

  return TikTokIntegration;
});
