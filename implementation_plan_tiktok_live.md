# TikTok Live Integration Implementation Plan

## Overview
This plan details the implementation of real-time TikTok Live integration for Little Fighter 2. The system uses a dedicated Node.js controller (`tiktok-controller`) to connect to TikTok Live, process events (Gifts, Likes, Shares, Comments), and emit spawn commands to the game via Socket.IO.

## Components

### 1. Controller Server (`tiktok-controller/server.js`)
- **Libraries**: `express`, `http`, `socket.io`, `tiktok-live-connector`.
- **Purpose**: Connects to TikTok Live, listens for events, and broadcasts them to the game client.
- **Event Handling**:
    - **Gifts**: Translates specific gifts to character spawns (handled by game client via `tiktok_gift` event).
    - **Likes**: Tracks cumulative likes.
        - **Logic**:
            - 25 Likes: Spawn Bandit (ID 30)
            - 35 Likes: Spawn Deep (ID 1)
            - Every +10 Likes: Spawn next character in sequence [30, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11].
        - **Event**: Emits `tiktok_spawn` with `{ id: charId }`.
    - **Shares**:
        - **Logic**: Every Share spawns Rudolf (ID 5).
        - **Event**: Emits `tiktok_spawn` with `{ id: 5 }`.
    - **Comments**:
        - **Logic**: Counts mentions of character names in comments.
        - **Threshold**: Every 10 comments mentioning a specific character name -> Spawn that character.
        - **Event**: Emits `tiktok_spawn` with `{ id: charId }`.

### 2. Game Client Integration (`LF/tiktok-integration.js`)
- **Purpose**: Listens for Socket.IO events from the controller and triggers game actions.
- **Events**:
    - `tiktok_gift`: Mapped to `spawn_ai_character` based on gift name.
    - `tiktok_spawn`: Directly calls `spawn_ai_character` with the provided ID.

## Setup Instructions

1.  **Install Dependencies**:
    ```bash
    cd tiktok-controller
    npm install
    npm install tiktok-live-connector
    ```

2.  **Start Controller**:
    ```bash
    node server.js
    ```

3.  **Connect to Live**:
    - Open `http://localhost:3000` in a browser.
    - Enter the TikTok username (must be currently live).
    - Click "Connect Live".

4.  **Launch Game**:
    - Open the game (e.g., via `http://localhost:8000/game/game.html`).
    - The game will automatically connect to the controller.

## Logic Details

### Name to ID Mapping
```javascript
const NAME_TO_ID = {
  "Bandit": 30, "Deep": 1, "John": 2, "Henry": 4, 
  "Rudolf": 5, "Louis": 6, "Firen": 7, "Freeze": 8, 
  "Dennis": 9, "Woody": 10, "Davis": 11
};
```

### Like Sequence
`[30, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11]` (Bandit -> Deep -> John -> ...)
Thresholds: 25, 35, 45, 55, ...

### Share Logic
One share = One Rudolf (ID 5).

### Comment Logic
Counters per character. Reset to 0 after reaching 10 and spawning.
