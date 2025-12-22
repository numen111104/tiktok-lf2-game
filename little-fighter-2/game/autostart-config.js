/**
 * Auto-start configuration for TikTok Live mode
 * Provides default game settings to skip the menu and start immediately
 */

define([], function() {
  return {
    // Background selection
    background: {
      id: 4 // HK Coliseum
    },
    
    // Initial player (optional - can start with no players and spawn via TikTok)
    player: [],
    
    // Game settings
    set: {
      demo_mode: false
    },
    
    // Control settings
    control: null
  };
});
