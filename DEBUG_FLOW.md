# Flow Analysis: Character Selection Issue

## Problem

Game keeps returning to character selection screen even in TikTok mode.

## Triggers Found

### 1. `manager.match_end()`

**Location**: `/LF/manager.js` line ~1398
**Calls**: `this.switch_UI('character_selection')`
**Fixed**: Added TikTok mode check ✅

### 2. `match.gameover()`

**Location**: `/LF/match.js` line ~900
**Triggers**: When less than 2 teams alive
**Fixed**: Added TikTok mode check in `check_gameover()` ✅

### 3. Other potential triggers to check:

- `match.F4()` - F4 key handler
- Network game events
- Match destroy events
- Summary dialog close events

## Next Steps

1. Add console logging to track which function triggers switch_UI
2. Check if there are other paths to character_selection
3. Verify TikTok mode flag is properly set and persists
