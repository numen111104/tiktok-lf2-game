(function () {

    if (document.getElementById('flf-config')) {
        var flf_config = document.getElementById('flf-config').innerHTML;
        flf_config = JSON.parse(flf_config);
        requirejs.config({
            baseUrl: flf_config.root || '',
            paths: {},
            config: {}
        });
    }

    requirejs(
      [
        "core/support",
        "LF/loader!" + flf_config.package,
        "LF/manager",
        "LF/util",
        "./buildinfo.js",
        "core/css!LF/application.css",
        "LF/tiktok-integration",
        "game/autostart-config",
      ],
      function (
        Fsupport,
        package,
        Manager,
        util,
        buildinfo,
        TikTokIntegration,
        autostartConfig
      ) {
        if (typeof console === "undefined") {
          console = {};
          console.log =
            console.error =
            console.info =
            console.debug =
            console.warn =
            console.trace =
            console.dir =
            console.dirxml =
            console.group =
            console.groupEnd =
            console.time =
            console.timeEnd =
            console.assert =
            console.profile =
              function () {};
        }

        console.log(util.div("projectFmessage").innerHTML);

        if (flf_config.package.indexOf("http") === 0) {
          package.path = flf_config.package;
          package.location = flf_config.package;
        } else {
          package.path = util.normalize_path(flf_config.package);
          package.location = util.normalize_path(
            flf_config.root + flf_config.package
          );
        }

        //analytics
        if (window.location.href.indexOf("http") === 0) {
          (function (c, l, a, r, i, t, y) {
            c[a] =
              c[a] ||
              function () {
                (c[a].q = c[a].q || []).push(arguments);
              };
            t = l.createElement(r);
            t.async = 1;
            t.src = "https://www.clarity.ms/tag/" + i;
            y = l.getElementsByTagName(r)[0];
            y.parentNode.insertBefore(t, y);
          })(window, document, "clarity", "script", "7e9t7td3ig");
        }

        util.div("window_caption_title").innerHTML = buildinfo.version;

        var manager = new Manager(package, buildinfo);

        // TikTok Live Mode: Auto-start game
        // Enabled by default, disable with #notiktok in URL
        const tiktokMode = window.location.hash !== "#notiktok";

        if (tiktokMode) {
          console.log("TikTok Live Mode: Enabled");

          // Wait for manager to be fully initialized
          setTimeout(function () {
            console.log("Starting TikTok Live match...");

            try {
              // Ensure data is loaded
              if (!package.data || !package.data.object) {
                console.error("Package data not loaded yet!");
                return;
              }

              // Start match with empty arena
              console.log("Starting TikTok Live match...");
              const match = manager.start_match({
                players: [],
                options: {
                  background: -1,
                  difficulty: 2,
                },
              });

              // Set TikTok mode flag IMMEDIATELY
              match.tiktok_mode = true;
              console.log("[Game] TikTok mode flag set:", match.tiktok_mode);

              console.log("Match started successfully with empty arena!");
              manager.match = match; // Assign the created match to manager.match

              // Initialize TikTok integration after match is created
              setTimeout(function () {
                if (manager.match) {
                  // Get the TikTokIntegration constructor from the module
                  require(["LF/tiktok-integration"], function (
                    TikTokIntegration
                  ) {
                    window.tiktokIntegration = new TikTokIntegration({
                      match: manager.match,
                      enabled: true,
                      serverUrl: "http://localhost:3000",
                    });
                    window.tiktokIntegration.connect();
                    console.log("TikTok integration initialized and connected");
                  });
                } else {
                  console.error("Match not created!");
                }
              }, 1000);
            } catch (error) {
              console.error("Error starting match:", error);
              console.error("Stack:", error.stack);
            }
          }, 2000); // Increased delay to ensure data is loaded
        } else {
          console.log("TikTok Live Mode: Disabled (normal mode)");
        }
      }
    );

}());
