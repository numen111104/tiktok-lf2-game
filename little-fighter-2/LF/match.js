/*\
 * match
 * a match hosts a game.
 * a match is a generalization above game modes (e.g. VSmode, stagemode, battlemode)
\*/

define([
  "core/util",
  "core/controller",
  "LF/sprite-select",
  "LF/network",
  "LF/factories",
  "LF/scene",
  "LF/background",
  "LF/AI",
  "third_party/random",
  "LF/util",
  "LF/global",
], function (
  Futil,
  Fcontroller,
  Fsprite,
  network,
  factory,
  Scene,
  Background,
  AI,
  Random,
  util,
  Global
) {
  const GA = Global.application;
  /*\
     * match
     [ class ]
     |  config =
     |  {
     |  manager,//the game manager
     |  state,  //the state machine handling various events in a match
     |  package //the content package
     |  }
    \*/
  function match(config) {
    const $ = this;
    $.manager = config.manager;
    $.state = config.state;
    $.data = config.package.data;
    $.sound = config.manager.sound;
    $.spec = $.data.properties.data;
    $.time;
  }

  match.prototype.create = function (setting) {
    const $ = this;
    // Preload special attack IDs (200-215) + basic IDs (0,1,300,301,320)
    let object_ids = [
      0, 1, 300, 301, 320, 200, 201, 202, 203, 204, 205, 206, 207, 208, 209,
      210, 211, 212, 213, 214, 215,
    ];
    const AI_ids = [];
    for (var i = 0; i < setting.player.length; i++) {
      // (lazy) now load all characters and associated data files
      object_ids.push(setting.player[i].id);
      object_ids = object_ids.concat(
        Futil.extract_array(
          util.select_from($.data.object, { id: setting.player[i].id }).pack,
          "id"
        ).id
      );
      for (index in $.data.object) {
        if (
          $.data.object[index].id == setting.player[i].id &&
          $.data.object[index].AI
        ) {
          AI_ids.push($.data.object[index].AI);
        }
      }
      if (setting.player[i].controller.type === "AIscript") {
        AI_ids.push(setting.player[i].controller.id);
      }
    }
    if (!setting.set) {
      setting.set = {};
    }

    $.gameover_state = false;
    $.randomseed = $.new_randomseed();
    $.create_scenegraph();
    $.control = $.create_controller(setting.control);
    $.functionkey_control = setting.control;
    if ($.functionkey_control && $.functionkey_control.restart) {
      $.functionkey_control.restart();
    }
    if ($.manager.panel_layer) {
      $.panel = [];
      for (var i = 0; i < 8; i++) $.panel[i] = {};
    }
    $.overlay_message("loading");
    $.tasks = []; // pending tasks
    $.AIscript = [];
    if ($.manager.summary) {
      $.manager.summary.hide();
    }
    $.manager.canvas.render();

    let already = false;
    this.data.load(
      {
        object: object_ids,
        background: setting.background ? [setting.background.id] : [],
        AI: AI_ids,
      },
      function () {
        // when all necessary data files are loaded
        $.create_background(setting.background);
        $.create_effects();
        if (setting.player) {
          $.create_characters(setting.player, { pane: true });
        }
        if (setting.set.weapon) {
          $.drop_weapons(setting.set.weapon);
        }

        Fsprite.masterconfig_set("onready", onready);
        setTimeout(function () {
          onready();
        }, 8000); // assume it is ready after 8 seconds
      }
    );
    function onready() {
      if (!already) {
        // all loading finished
        already = true;
        if ($.manager.overlay_mess) {
          $.manager.overlay_mess.hide();
        }
        if (setting.set.demo_mode) {
          $.demo_mode = true;
          $.overlay_message("demo");
        }
        $.create_timer();
      }
    }
  };

  match.prototype.destroy = function () {
    const $ = this;
    $.time.paused = true;
    $.destroyed = true;
    network.clearInterval($.time.timer);

    // destroy all objects
    $.for_all("destroy");
    $.background.destroy();
    if ($.panel) {
      for (let i = 0; i < $.panel.length; i++) {
        if ($.panel[i].hp) {
          $.panel[i].hp.remove();
          $.panel[i].hp_bound.remove();
          $.panel[i].mp.remove();
          $.panel[i].mp_bound.remove();
          $.panel[i].spic.remove();
        }
      }
    }
  };

  match.prototype.log = function (mes) {
    console.log(this.time.t + ": " + mes);
  };

  match.prototype.create_non_player_characters = function (players) {
    const $ = this;
    $.tasks.push({
      task: "create_non_player_characters",
      players,
    });
  };

  match.prototype.create_transform_character = function (player) {
    const $ = this;
    $.tasks.push({
      task: "create_transform_character",
      player,
    });
  };

  /**
   * Spawn an AI-controlled character dynamically (for TikTok integration)
   * @param {number} characterId - The character ID to spawn
   * @param {string} username - The username to display as a label
   */
  match.prototype.spawn_ai_character = function (characterId, username) {
    const $ = this;

    console.log(
      `[Match] spawn_ai_character called: ID=${characterId}, username="${username}"`
    );

    // Check if character data is loaded
    const player_obj = util.select_from($.data.object, { id: characterId });

    if (!player_obj) {
      console.error(`[Match] Character ID ${characterId} not found!`);
      return;
    }

    // If data is lazy, force load it
    if (player_obj.data === "lazy") {
      console.log(
        `[Match] Data for ${player_obj.name} is lazy, loading from ${player_obj.file}...`
      );

      // Data files are in LF2_19 directory, need to go up from game/
      // Current: little-fighter-2/game/game.html
      // Target: LF2_19/data/deep.js
      const dataPath = "../../LF2_19/" + player_obj.file;

      console.log(`[Match] Loading from path: ${dataPath}`);

      // Use requirejs to load the character data
      require([dataPath], function (characterData) {
        console.log(
          `[Match] Data loaded for ${player_obj.name}, spawning now...`
        );

        // Set the loaded data
        player_obj.data = characterData;

        // Now spawn with loaded data
        $.spawn_ai_character(characterId, username);
      });
      return;
    }

    console.log(
      `[Match] Data ready for ${player_obj.name}, proceeding with spawn...`
    );

    // Create AI controller directly
    const aiController = new AI.controller();
    console.log(`[Match] AI controller created for ${player_obj.name}`);
    // Generate unique team number for each spawned character
    // This makes them independent and they will attack each other
    // Assign team based on username
    // Same username = same team. Different username = different team.
    if (!$.tiktok_user_teams) {
      $.tiktok_user_teams = {};
      $.tiktok_team_counter = 10; // Start from 10 to avoid conflict with standard teams
    }

    let uniqueTeam;
    if (username && $.tiktok_user_teams[username]) {
      uniqueTeam = $.tiktok_user_teams[username];
      console.log(
        `[Match] Assigning existing team ${uniqueTeam} for user ${username}`
      );
    } else {
      $.tiktok_team_counter++;
      uniqueTeam = $.tiktok_team_counter;
      if (username) {
        $.tiktok_user_teams[username] = uniqueTeam;
        console.log(
          `[Match] Assigning NEW team ${uniqueTeam} for user ${username}`
        );
      }
    }

    // Create player configuration
    const player = {
      id: characterId,
      team: uniqueTeam, // Unique team = independent, will attack everyone
      controller: aiController,
      spec: {
        display_name: username || "Anonymous",
      },
    };

    console.log(`[Match] Player config created:`, player);
    console.log(
      `[Match] Assigned to team ${uniqueTeam} (independent) - should attack all other teams`
    );
    console.log(`[Match] Total spawned characters: ${$.tiktok_spawn_counter}`);

    // Add to task queue for spawning
    $.tasks.push({
      task: "spawn_ai_character",
      player: player,
    });

    console.log(`[Match] Task added to queue. Total tasks: ${$.tasks.length}`);
  };

  match.prototype.create_multiple_objects = function (
    opoint,
    parent,
    number,
    vz
  ) {
    const $ = this;
    $.tasks.push({
      task: "create_multiple_objects",
      number: number,
      parent: parent,
      opoint: opoint,
      team: parent.team,
      pos: parent.mech.make_point(opoint),
      z: parent.ps.z,
      dir: parent.ps.dir,
      dvz: parent.dirv() * 2,
      vz: vz,
    });
  };

  match.prototype.create_object = function (opoint, parent) {
    const $ = this;
    $.tasks.push({
      task: "create_object",
      parent: parent,
      opoint: opoint,
      team: parent.team,
      pos: parent.mech.make_point(opoint),
      z: parent.ps.z,
      dir: parent.ps.dir,
      dvz: parent.dirv() * 2,
    });
  };

  match.prototype.destroy_object = function (obj) {
    const $ = this;
    $.tasks.push({
      task: "destroy_object",
      obj: obj,
    });
  };

  // all methods below are considered private

  match.prototype.create_scenegraph = function () {
    const $ = this;
    $.scene = new Scene();
    for (const objecttype in factory) {
      $[objecttype] = {};
    }
  };

  match.prototype.create_timer = function () {
    const $ = this;
    $.time = {
      t: 0,
      paused: false,
      timer: null,
      $fps: util.div("fps"),
    };
    if (!$.time.$fps) $.calculate_fps = function () {};
    $.time.timer = network.setInterval(function () {
      return $.frame();
    }, 1000 / Global.gameplay.framerate);
  };

  match.prototype.frame = function () {
    const $ = this;
    if ($.control) {
      $.control.fetch();
    }
    if (!$.time.paused || $.time.paused === "F2") {
      for (const i in $.character) {
        $.character[i].con.fetch();
        $.character[i].combodec.frame();
      }
      if ($.destroyed) {
        return;
      }
      $.TU_trans();

      // Update TikTok AI instances
      if ($.tiktok_ai_instances) {
        for (let i = 0; i < $.tiktok_ai_instances.length; i++) {
          const ai = $.tiktok_ai_instances[i];
          // Challangar AI uses TU() method, Simple AI uses update()
          if (ai.TU) {
            ai.TU();
          } else if (ai.update) {
            ai.update();
          }
        }
      }

      if ($.time.t === 0) {
        $.match_event("start");
      }
      $.time.t++;
      $.manager.canvas.render();

      // Render labels on top of everything
      if ($.tiktok_ai_instances) {
        for (let i = 0; i < $.tiktok_ai_instances.length; i++) {
          const char = $.tiktok_ai_instances[i].character;
          // Note: tiktok_ai_instances holds AI controller?
          // Wait, AI instances are controllers. They have .character property?
          // Let's check how AI is structured.
          if (char && char.render_label) {
            char.render_label();
          }
        }
      }

      // Also render for players if needed, or iterate all Living Objects?
      // $.character is map of UID -> object
      for (const uid in $.character) {
        if ($.character[uid].render_label) {
          $.character[uid].render_label();
        }
      }
      $.calculate_fps();

      if ($.time.paused === "F2") {
        $.time.paused = true;
      }
    } else {
      if ($.time.$fps) {
        $.time.$fps.value = "paused";
      }
    }
    return $.game_state();
  };

  match.prototype.game_state = function () {
    const $ = this;
    const d = {};
    d.time = $.time.t;
    for (const i in $.character) {
      const c = $.character[i];
      d[i] = [c.ps.x, c.ps.y, c.ps.z, c.health.hp, c.health.mp];
    }
    return d;
  };

  match.prototype.TU_trans = function () {
    const $ = this;
    $.emit_event("transit");
    $.process_tasks();
    $.emit_event("TU");
    $.background.TU();
    $.sound.TU();
    $.show_hp();
    $.check_gameover();
    const AI_frameskip = 3; // AI script runs at a lower framerate, and is still very reactive
    if ($.time.t % AI_frameskip === 0) {
      for (let i = 0; i < $.AIscript.length; i++) {
        $.AIscript[i].TU();
      }
    }
  };

  match.prototype.match_event = function (E) {
    const $ = this;
    if ($.state && $.state.event) $.state.event.call(this, E);
  };

  match.prototype.emit_event = function (E) {
    const $ = this;
    $.match_event(E);
    $.for_all(E);
  };

  match.prototype.for_all = function (oper) {
    const $ = this;
    for (const objecttype in factory) {
      for (const i in $[objecttype]) {
        $[objecttype][i][oper]();
      }
    }
  };

  match.prototype.process_tasks = function () {
    const $ = this;
    for (let i = 0; i < $.tasks.length; i++) {
      $.process_task($.tasks[i]);
    }
    $.tasks.length = 0;
  };
  match.prototype.process_task = function (T) {
    const $ = this;
    switch (T.task) {
      case "create_object":
        if (T.opoint.oid) {
          const OBJ = util.select_from($.data.object, { id: T.opoint.oid });
          if (!OBJ) {
            console.error("Object", T.opoint.oid, "not exists");
            break;
          }
          // Safety check for object data
          if (!OBJ.data || (OBJ.type !== "control" && !OBJ.data.bmp)) {
            console.warn(
              `[Match] Object data invalid for oid ${T.opoint.oid}`,
              OBJ
            );
            break;
          }
          const config = {
            match: $,
            team: T.team,
          };
          var obj = new factory[OBJ.type](config, OBJ.data, T.opoint.oid);
          obj.init(T);
          var uid = $.scene.add(obj);
          $[obj.type][uid] = obj;
        }
        break;
      case "create_multiple_objects":
        let vz_array = [];
        let max_number = 0;
        max_number = Math.floor(T.number / 2);
        if (T.number % 2 == 1) {
          // calculate array of vz for ajusting ninja star or arrow's z coord
          for (let temp1 = -1 * max_number; temp1 <= max_number; temp1++) {
            vz_array.push(temp1 * T.vz);
          }
        } else {
          for (let temp1 = -1 * max_number; temp1 <= max_number; temp1++) {
            if (temp1 != 0) {
              vz_array.push(temp1 * T.vz);
            }
          }
        }
        for (vz of vz_array) {
          if (T.opoint.oid) {
            const OBJ = util.select_from($.data.object, {
              id: T.opoint.oid,
            });
            if (!OBJ) {
              console.error("Object", T.opoint.oid, "not exists");
              break;
            }
            const config = {
              match: $,
              team: T.team,
            };
            var obj = new factory[OBJ.type](config, OBJ.data, T.opoint.oid);
            obj.init(T);
            obj.ps.vz = vz;
            if (T.dir === "left") {
              obj.ps.vx += Math.abs(vz);
            } else {
              obj.ps.vx -= Math.abs(vz);
            }
            var uid = $.scene.add(obj);
            $[obj.type][uid] = obj;
          }
        }
        break;
      case "create_non_player_characters":
        $.create_characters(T.players, { pane: false });
        break;
      case "create_transform_character":
        $.create_characters([T.player], { replace: true });
        break;
      case "spawn_ai_character":
        // Handle dynamic AI character spawning (TikTok integration)
        $.create_characters([T.player], { pane: false });
        break;
      case "destroy_object":
        var obj = T.obj;
        obj.destroy();
        var uid = $.scene.remove(obj);
        delete $[obj.type][uid];
        break;
    }
  };

  match.prototype.calculate_fps = function () {
    const $ = this;
    const mul = 10;
    if ($.time.t % mul === 0) {
      const ot = $.time.time;
      $.time.time = new Date().getTime();
      const diff = $.time.time - ot;
      $.time.$fps.value = Math.round((1000 / diff) * mul) + "fps";
    }
  };

  match.prototype.transform_panel = function (from_uid, to_uid) {
    const $ = this;
    // ==========panel==========
    let from_index = -1;
    let to_index = -1;
    for (index in $.panel) {
      if (from_uid) {
        if ($.panel[index].uid === from_uid) {
          from_index = index;
        }
      }
      if (to_uid) {
        if ($.panel[index].uid === to_uid) {
          to_index = index;
        }
      }
    }
    if (from_index == -1) {
      return;
    }
    if (to_index != -1) {
      $.panel[from_index].spic.temp_img = {
        0: $.panel[from_index].spic.img[0],
      };
      $.panel[from_index].spic.img[0] = $.panel[to_index].spic.img[0];
    } else {
      $.panel[from_index].spic.img = $.panel[from_index].spic.temp_img;
    }
  };

  match.prototype.create_characters = function (players, option) {
    const $ = this;
    const char_config = {
      match: $,
      controller: null,
      team: 0,
    };
    for (let i = 0; i < players.length; i++) {
      var player = players[i];
      const player_obj = util.select_from($.data.object, { id: player.id });

      // Validate player_obj exists
      if (!player_obj) {
        console.error(`[Match] Character ID ${player.id} not found in data!`);
        console.error(
          "[Match] Available IDs:",
          $.data.object.map((o) => o.id)
        );
        continue; // Skip this player
      }

      var pdata = player_obj.data;

      // Validate pdata exists and is loaded (not lazy)
      if (!pdata || pdata === "lazy") {
        console.error(
          `[Match] Character data for ID ${player.id} not loaded yet!`
        );
        console.log(
          `[Match] Attempting to load data for ${player_obj.name}...`
        );

        // Try to access the pack to trigger loading
        if (player_obj.pack && player_obj.pack[0]) {
          pdata = player_obj.pack[0].data;
          if (pdata === "lazy" || !pdata) {
            console.error(
              `[Match] Failed to load data for ID ${player.id}, skipping...`
            );
            continue; // Skip this player
          }
        } else {
          console.error(
            `[Match] No pack data available for ID ${player.id}, skipping...`
          );
          continue; // Skip this player
        }
      }

      preload_pack_images(player_obj);
      if (option.replace) {
        player.controller.child.length = 0;
      }
      const controller = setup_controller(player);

      // Debug logging
      console.log(`[Match] Creating character ID ${player.id}:`, {
        player_obj: player_obj,
        pdata: pdata,
        has_bmp: pdata && pdata.bmp,
        bmp_name: pdata && pdata.bmp && pdata.bmp.name,
        team: player.team,
      });

      // create character
      const char = new factory.character(char_config, pdata, player.id);

      // Verify team assignment
      console.log(
        `[Match] Character ${char.name} created with team: ${char.team}`
      );

      // Attach controller to character
      char.con = controller;
      console.log(`[Match] Controller attached to ${char.name}`);

      // Random AI selection - all types enabled with safety checks
      const AI_TYPES = [
        { name: "Challangar", path: "LF/AI-Challangar" },
        { name: "Crusher", path: "LF/AI-Crusher" },
        { name: "Ninja", path: "LF/AI-Ninja" },
        { name: "Dumbass", path: "LF/AI-Dumbass" },
      ];

      const randomAI = AI_TYPES[Math.floor(Math.random() * AI_TYPES.length)];
      console.log(`[Match] Selected ${randomAI.name} AI for ${char.name}`);

      // Initialize selected AI
      require([randomAI.path], function (AIClass) {
        try {
          console.log(
            `[Match] Creating ${randomAI.name} AI for ${char.name}, team: ${char.team}`
          );
          const ai = new AIClass(char, $, controller);

          // Store AI instance
          if (!$.tiktok_ai_instances) {
            $.tiktok_ai_instances = [];
          }
          $.tiktok_ai_instances.push(ai);

          console.log(
            `[Match] ${randomAI.name} AI initialized successfully for ${char.name}`
          );
          console.log(
            `[Match] Character ${char.name} - Team: ${char.team}, HP: ${char.health.hp}`
          );
        } catch (error) {
          console.error(
            `[Match] Failed to initialize ${randomAI.name} AI:`,
            error
          );
          console.error("[Match] Error stack:", error.stack);
          // Fallback to simple AI
          require(["LF/simple-ai"], function (SimpleAI) {
            const ai = new SimpleAI(char, $, controller);
            if (!$.tiktok_ai_instances) {
              $.tiktok_ai_instances = [];
            }
            $.tiktok_ai_instances.push(ai);
            console.log(
              `[Match] Fallback Simple AI initialized for ${char.name}`
            );
          });
        }
      });

      // Handle AI controller setup
      if (
        controller.type === "AIcontroller" ||
        controller.type === "AIscript"
      ) {
        // Only show warning if not in TikTok mode (we use custom AI)
        if (!$.tiktok_mode && player.controller.id !== undefined) {
          const AI_data = util.select_from($.data.AI, {
            id: player.controller.id,
          });
          if (!AI_data) {
            console.warn(
              `[Match] AI controller ${player.controller.id} not found in data`
            );
          }
        }

        // Only run standard AI setup if NOT in TikTok mode
        // In TikTok mode, we manually initialized the AI above
        if (!$.tiktok_mode && player.controller.id !== undefined) {
          const AIcontroller = util.select_from($.data.AI, {
            id: player.controller.id,
          });

          if (AIcontroller) {
            console.log(
              `[Match] Loading AI: ${AIcontroller.name} (id: ${player.controller.id}) for ${char.name}`
            );

            // Check if AI data is loaded
            if (AIcontroller.data && typeof AIcontroller.data === "function") {
              // AI script is loaded, instantiate it
              $.AIscript.push(new AIcontroller.data(char, $, controller));
              console.log(`[Match] AI script instantiated successfully`);
            } else if (AIcontroller.data === "lazy") {
              // AI script needs to be loaded
              console.log(
                `[Match] AI script is lazy, will be loaded by controller`
              );
            } else {
              console.error(
                `[Match] AI script data not available for ${AIcontroller.name}`
              );
            }
          } else {
            console.error(
              `[Match] AI controller ${player.controller.id} not found in data`
            );
          }
        }
      }
      // spec
      if (player.spec) {
        for (let I in player.spec) {
          // assign each spec into character
          assign_character_spec(char, player.spec, I);
        }
      }
      // outside spec
      // positioning
      if (player.pos) {
        char.set_pos(player.pos.x, player.pos.y, player.pos.z);
      } else {
        const pos = $.background.get_pos($.random(), $.random());
        char.set_pos(pos.x, pos.y, pos.z);
      }
      // option
      var uid;
      if (option.replace) {
        uid = $.scene.replace(player.spec.replace_from, char);
        char.uid = uid;
        player.spec.replace_from.destroy();
      } else {
        uid = $.scene.add(char);
      }

      $.character[uid] = char;
      // pane
      if ($.panel && option.pane) {
        create_pane(i);
      }
    }
    function preload_pack_images(char) {
      for (let j = 0; j < char.pack.length; j++) {
        const obj = char.pack[j].data;
        if (obj.bmp && obj.bmp.file) {
          for (let k = 0; k < obj.bmp.file.length; k++) {
            const file = obj.bmp.file[k];
            for (const m in file) {
              if (typeof file[m] === "string" && m.indexOf("file") === 0) {
                Fsprite.preload_image(file[m]);
              }
            }
          }
        }
      }
    }
    function setup_controller(player) {
      let controller;
      switch (player.controller.type) {
        case "AIscript":
          controller = new AI.controller();
          break;
        case "computer":
          controller = new AI.controller();
          break;
        case "demo":
          controller = new AI.controller();
          break;
        default:
          controller = player.controller;
          if (controller.child) {
            controller.child.push($);
          }
      }
      char_config.controller = controller;
      char_config.team = player.team;
      controller.sync = true;
      return controller;
    }
    function create_pane(i) {
      const X = $.data.UI.data.panel.pane_width * (i % 4);
      const Y = $.data.UI.data.panel.pane_height * Math.floor(i / 4);
      const spic = new Fsprite({
        canvas: $.manager.panel_layer,
        img: pdata.bmp.small,
        xy: {
          x: X + $.data.UI.data.panel.x,
          y: Y + $.data.UI.data.panel.y,
        },
        wh: "fit",
      });
      $.panel[i].uid = uid;
      $.panel[i].name = player.name;
      $.panel[i].spic = spic;
      $.panel[i].hp_bound = new Fsprite({ canvas: $.manager.panel_layer });
      $.panel[i].hp_bound.set_x_y(
        X + $.data.UI.data.panel.hpx,
        Y + $.data.UI.data.panel.hpy
      );
      $.panel[i].hp_bound.set_w_h(
        $.data.UI.data.panel.hpw,
        $.data.UI.data.panel.hph
      );
      $.panel[i].hp_bound.set_bgcolor($.data.UI.data.panel.hp_dark);
      $.panel[i].hp = new Fsprite({ canvas: $.manager.panel_layer });
      $.panel[i].hp.set_x_y(
        X + $.data.UI.data.panel.hpx,
        Y + $.data.UI.data.panel.hpy
      );
      $.panel[i].hp.set_w_h($.data.UI.data.panel.hpw, $.data.UI.data.panel.hph);
      $.panel[i].hp.set_bgcolor($.data.UI.data.panel.hp_bright);
      $.panel[i].mp_bound = new Fsprite({ canvas: $.manager.panel_layer });
      $.panel[i].mp_bound.set_x_y(
        X + $.data.UI.data.panel.mpx,
        Y + $.data.UI.data.panel.mpy
      );
      $.panel[i].mp_bound.set_w_h(
        $.data.UI.data.panel.mpw,
        $.data.UI.data.panel.mph
      );
      $.panel[i].mp_bound.set_bgcolor($.data.UI.data.panel.mp_dark);
      $.panel[i].mp = new Fsprite({ canvas: $.manager.panel_layer });
      $.panel[i].mp.set_x_y(
        X + $.data.UI.data.panel.mpx,
        Y + $.data.UI.data.panel.mpy
      );
      $.panel[i].mp.set_w_h($.data.UI.data.panel.mpw, $.data.UI.data.panel.mph);
      $.panel[i].mp.set_bgcolor($.data.UI.data.panel.mp_bright);
    }
    function assign_character_spec(char, spec, index) {
      switch (index) {
        case "is_npc":
          char.is_npc = spec[index];
          break;
        case "health":
          for (var I in spec[index]) {
            char.health[I] = spec[index][I];
          }
          break;
        case "dir":
          char.switch_dir(spec[index]);
          break;
        case "stat":
          for (var J in spec[index]) {
            char.stat[J] = spec[index][J];
          }
          break;
        case "parent":
          char.parent = spec[index];
          break;
        case "display_name":
          char.display_name = spec[index];
          break;
        case "transform_character":
          if (!char.transform_character) {
            char.transform_character = {};
          }
          for (var L in spec[index]) {
            char.transform_character[L] = spec[index][L];
          }
          break;
      }
    }
  };

  match.prototype.show_hp = function () {
    const $ = this;
    if ($.panel) {
      for (let i = 0; i < $.panel.length; i++) {
        if ($.panel[i].uid !== undefined) {
          const ch = $.character[$.panel[i].uid];
          let hp = Math.floor(
            (ch.health.hp / ch.health.hp_full) * $.data.UI.data.panel.hpw
          );
          hp_bound = Math.floor(
            (ch.health.hp_bound / ch.health.hp_full) * $.data.UI.data.panel.hpw
          );
          if (hp < 0) {
            hp = 0;
          }
          if (hp_bound < 0) {
            hp_bound = 0;
          }
          $.panel[i].hp.set_w(hp);
          $.panel[i].hp_bound.set_w(hp_bound);
          $.panel[i].mp.set_w(
            Math.floor(
              (ch.health.mp / ch.health.mp_full) * $.data.UI.data.panel.mpw
            )
          );
          if (ch.effect.heal && ch.effect.heal > 0 && $.time.t % 3 == 0) {
            $.panel[i].hp.set_bgcolor($.data.UI.data.panel.hp_light);
          } else {
            $.panel[i].hp.set_bgcolor($.data.UI.data.panel.hp_bright);
          }
        }
      }
    }
  };

  match.prototype.check_gameover = function () {
    const $ = this;

    // Skip gameover check in TikTok mode (continuous spawning)
    if ($.tiktok_mode) {
      return;
    }

    const teams = {};
    if (!$.panel) {
      return;
    }
    for (let i = 0; i < $.panel.length; i++) {
      if ($.panel[i].uid !== undefined) {
        const ch = $.character[$.panel[i].uid];
        if (ch.health.hp > 0) {
          teams[ch.team] = true;
        }
      }
    }
    if (Object.keys(teams).length < 2) {
      if (!$.gameover_state) {
        $.gameover_state = $.time.t;
      } else {
        if ($.time.t == $.gameover_state + 30) {
          $.gameover();
        }
      }
    } else {
      if ($.gameover_state) {
        $.gameover_state = false;
        $.gameover();
      }
    }
  };

  match.prototype.gameover = function () {
    const $ = this;
    if ($.gameover_state) {
      const info = [];
      const teams = {};
      for (var i = 0; i < $.panel.length; i++) {
        if ($.panel[i].uid !== undefined) {
          var ch = $.character[$.panel[i].uid];
          if (ch.health.hp > 0) {
            teams[ch.team] = true;
          }
        }
      }
      for (var i = 0; i < $.panel.length; i++) {
        if ($.panel[i].uid !== undefined) {
          var ch = $.character[$.panel[i].uid];
          const alive = ch.health.hp > 0;
          const win = teams[ch.team];
          // [ Icon, Name, Kill, Attack, HP Lost, MP Usage, Picking, Status ]
          info.push([
            ch.data.bmp.small,
            $.panel[i].name,
            ch.stat.kill,
            ch.stat.attack,
            ch.health.hp_lost,
            ch.health.mp_usage,
            ch.stat.picking,
            (win ? "Win" : "Lose") + " (" + (alive ? "Alive" : "Dead") + ")",
          ]);
        }
      }
      $.manager.summary.set_info(info);
      const dur = $.time.t / Global.gameplay.framerate;
      $.manager.summary.set_time(
        new Date(dur * 1000).toISOString().substr(14, 5)
      );
      $.manager.summary.show();
      $.manager.sound.play("1/m_end");
    } else {
      $.manager.summary.hide();
    }
  };

  match.prototype.key = function (K, down) {
    const $ = this;
    if ($.gameover_state) {
      if (down) {
        if ($.time.t > $.gameover_state + 60) {
          if (K === "att" || K === "jump") {
            $.F4();
          }
        }
      }
    }
  };

  match.prototype.create_effects = function (config) {
    const $ = this;
    const effects = Futil.extract_array(
      util.selectA_from($.data.object, { type: "effect" }),
      ["data", "id"]
    );
    const broken = util.select_from($.data.object, { type: "broken" });
    $.broken_list = Futil.group_elements(broken.data.broken_list, "id");
    $.visualeffect = $.effect[0] = new factory.effect(
      { match: $, stage: $.stage },
      effects.data,
      effects.id
    );
    $.brokeneffect = $.effect[1] = new factory.effect(
      { match: $, stage: $.stage, broken_list: $.broken_list },
      broken.data,
      broken.id
    );
  };

  match.prototype.drop_weapons = function (setup) {
    const $ = this;
    const num = 5;
    const weapon_list = util.selectA_from($.data.object, function (o) {
      return o.id >= 100 && o.id < 200;
    });
    for (let i = 0; i < num; i++) {
      const O = $.background.get_pos($.random(), $.random());
      O.y = -800;
      $.create_weapon(
        weapon_list[Math.floor(weapon_list.length * $.random())].id,
        O
      );
    }
  };

  match.prototype.destroy_weapons = function () {
    const $ = this;
    for (var i in $.lightweapon) {
      $.lightweapon[i].health.hp = 0;
    }
    for (var i in $.heavyweapon) {
      $.heavyweapon[i].health.hp = 0;
    }
  };

  match.prototype.create_weapon = function (id, pos) {
    const $ = this;
    const weapon = id < 150 ? "lightweapon" : "heavyweapon";
    const wea_config = {
      match: $,
    };
    const object = util.select_from($.data.object, { id: id });
    const wea = new factory[weapon](wea_config, object.data, object.id);
    wea.set_pos(pos.x, pos.y, pos.z);
    const uid = $.scene.add(wea);
    $[weapon][uid] = wea;
  };

  match.prototype.create_background = function (bg) {
    const $ = this;
    if (bg) {
      const bgdata = util.select_from($.data.background, {
        id: bg.id,
      }).data;
      $.background = new Background(
        {
          layers: $.manager.background_layer,
          scrollbar: $.manager.gameplay,
          camerachase: { character: $.character },
          onscroll: function () {
            $.manager.canvas.render();
          },
        },
        bgdata,
        bg.id
      );
      $.stage = $.background.floor;
    } else {
      $.background = new Background(null); // create an empty background
      $.stage = $.manager.canvas;
    }
  };

  match.prototype.F4 = function () {
    const $ = this;

    console.log("[Match] F4 pressed, tiktok_mode:", $.tiktok_mode);

    // Disable F4 in TikTok mode
    if ($.tiktok_mode) {
      console.log("[Match] F4 disabled in TikTok mode");
      return;
    }

    $.destroy();
    $.manager.match_end();
  };

  match.prototype.F7 = function () {
    const $ = this;
    for (const i in $.character) {
      const ch = $.character[i];
      ch.health.hp =
        ch.health.hp_full =
        ch.health.hp_bound =
          ch.proper("hp") || Global.gameplay.default.health.hp_full;
      ch.health.mp = ch.health.mp_full;
    }
  };

  match.prototype.new_randomseed = function () {
    const rand = new Random();
    rand.seed(this.manager.random());
    return rand;
  };

  match.prototype.random = function () {
    return this.randomseed.next();
  };

  match.prototype.overlay_message = function (mess) {
    const $ = this;
    if ($.manager.overlay_mess) {
      $.manager.overlay_mess.show();
      const item = $.data.UI.data.message_overlay[mess];
      $.manager.overlay_mess.set_img_x_y(-item[0], -item[1]);
      $.manager.overlay_mess.set_w_h(item[2], item[3]);
    }
  };

  match.prototype.create_controller = function (funcon) {
    const $ = this;
    function show_pause() {
      if (!$) return;
      if ($.time.paused) {
        $.overlay_message("pause");
      }
    }
    if (funcon) {
      funcon.sync = true;
      funcon.child.push({
        key: function (I, down) {
          const opaused = $.time.paused; // original pause state
          if (down) {
            switch (I) {
              case "F1":
                if (!$.time.paused) {
                  $.time.paused = true;
                } else {
                  $.time.paused = false;
                }
                break;

              case "F2":
                $.time.paused = "F2";
                break;

              case "esc":
              case "F4":
                $.F4();
                break;

              case "F6":
                if (!$.F6_mode) {
                  $.F6_mode = true;
                } else {
                  $.F6_mode = false;
                }
                break;

              case "F7":
                $.F7();
                break;

              case "F8":
                $.drop_weapons();
                break;

              case "F9":
                $.destroy_weapons();
                break;
            }
            if ((I === "F1" || I === "F2") && $.time.paused) {
              $.manager.overlay_mess.hide();
              setTimeout(show_pause, 4); // so that the 'pause' message blinks
            } else if (!$.time.paused) {
              $.manager.overlay_mess.hide();
            }
            if (opaused !== $.time.paused) {
              // state change
              if ($.time.paused) {
                if (funcon.paused) {
                  funcon.paused(true);
                }
              } else {
                if (funcon.paused) {
                  funcon.paused(false);
                }
              }
            }
          }
        },
      });
      return funcon;
    }
  };

  match.prototype.get_living_object = function () {
    const $ = this;
    var temp = {};
    for (a in $.scene.live) {
      if ($.scene.live[a].health.hp > 0) {
        if ($.scene.live[a].type == "character") {
          if ($.scene.live[a].counter.disappear_count == -1) {
            temp[a] = $.scene.live[a];
          }
        } else {
          temp[a] = $.scene.live[a];
        }
      }
    }
    return temp;
  };

  return match;
});
