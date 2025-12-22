/**
 * Simple AI for TikTok spawned characters
 * Makes characters find and attack enemies
 */

define(function () {
  function SimpleAI(character, match, controller) {
    this.char = character;
    this.match = match;
    this.controller = controller;
    this.target = null;
    this.attackCooldown = 0;
    this.updateInterval = 5; // Update every 5 frames for responsiveness
    this.frameCount = 0;
    this.state = "idle";
    this.stateTimer = 0;
  }

  SimpleAI.prototype.update = function () {
    this.frameCount++;

    // Only update AI logic every N frames
    if (this.frameCount % this.updateInterval !== 0) {
      return;
    }

    const char = this.char;
    const con = this.controller;

    // Skip if character is dead
    if (char.health.hp <= 0) {
      return;
    }

    // Decrease cooldowns
    if (this.attackCooldown > 0) {
      this.attackCooldown--;
    }
    if (this.stateTimer > 0) {
      this.stateTimer--;
    }

    // Find nearest enemy
    this.findTarget();

    if (!this.target || this.target.health.hp <= 0) {
      // No target, clear keys
      this.clearAllKeys();
      return;
    }

    // Calculate distance to target
    const dx = this.target.ps.x - char.ps.x;
    const dz = this.target.ps.z - char.ps.z;
    const distance = Math.sqrt(dx * dx + dz * dz);

    // Decision making based on distance
    if (distance < 50) {
      // Very close - attack!
      this.doAttack();
    } else if (distance < 150) {
      // Medium range - approach and attack
      this.approachTarget(dx, dz);
      if (this.attackCooldown === 0 && Math.random() < 0.3) {
        this.doAttack();
      }
    } else {
      // Far away - run toward
      this.runToTarget(dx, dz);
    }
  };

  SimpleAI.prototype.findTarget = function () {
    const char = this.char;
    let nearestDist = Infinity;
    let nearestEnemy = null;

    // Search through all living objects
    for (let uid in this.match.scene.live) {
      const obj = this.match.scene.live[uid];

      // Check if it's an enemy character
      if (
        obj.type === "character" &&
        obj.team !== char.team &&
        obj.health.hp > 0 &&
        obj.uid !== char.uid
      ) {
        const dx = obj.ps.x - char.ps.x;
        const dz = obj.ps.z - char.ps.z;
        const dist = Math.sqrt(dx * dx + dz * dz);

        if (dist < nearestDist) {
          nearestDist = dist;
          nearestEnemy = obj;
        }
      }
    }

    this.target = nearestEnemy;
  };

  SimpleAI.prototype.approachTarget = function (dx, dz) {
    const con = this.controller;

    // Move toward target
    if (Math.abs(dx) > 10) {
      if (dx > 0) {
        con.key("right", 1);
        con.key("left", 0);
      } else {
        con.key("left", 1);
        con.key("right", 0);
      }
    }

    if (Math.abs(dz) > 10) {
      if (dz > 0) {
        con.key("down", 1);
        con.key("up", 0);
      } else {
        con.key("up", 1);
        con.key("down", 0);
      }
    }
  };

  SimpleAI.prototype.runToTarget = function (dx, dz) {
    // Just move toward for now - running requires double-tap which is complex
    this.approachTarget(dx, dz);
  };

  SimpleAI.prototype.doAttack = function () {
    if (this.attackCooldown > 0) {
      return;
    }

    const con = this.controller;
    const rand = Math.random();

    // Clear movement keys before attacking
    con.key("left", 0);
    con.key("right", 0);
    con.key("up", 0);
    con.key("down", 0);

    if (rand < 0.4) {
      // Normal punch
      con.key("att", 1);
      this.attackCooldown = 10;
      setTimeout(() => con.key("att", 0), 100);
    } else if (rand < 0.6) {
      // Jump attack
      con.key("jump", 1);
      setTimeout(() => {
        con.key("jump", 0);
        con.key("att", 1);
        setTimeout(() => con.key("att", 0), 100);
      }, 150);
      this.attackCooldown = 20;
    } else if (rand < 0.8) {
      // Defend
      con.key("def", 1);
      setTimeout(() => con.key("def", 0), 200);
      this.attackCooldown = 15;
    } else {
      // Super punch (D>A)
      con.key("def", 1);
      setTimeout(() => {
        con.key("def", 0);
        setTimeout(() => {
          con.key("att", 1);
          setTimeout(() => con.key("att", 0), 100);
        }, 50);
      }, 100);
      this.attackCooldown = 25;
    }
  };

  SimpleAI.prototype.clearAllKeys = function () {
    const con = this.controller;
    con.key("left", 0);
    con.key("right", 0);
    con.key("up", 0);
    con.key("down", 0);
    con.key("att", 0);
    con.key("jump", 0);
    con.key("def", 0);
  };

  return SimpleAI;
});
