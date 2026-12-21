/*
 * Return by Deadline - return-deadline.en.js
 * English data pack. Static data only; no logic.
 *
 * Contract:
 * - UMD style. Registers into RETURN_DEADLINE_GAME_PACKS["return-deadline"].en.
 * - Each array element is one paragraph. The UI renders each element on its own line.
 * - Dialogue uses "Speaker: text".
 * - Same key set, IDs and array lengths as the Japanese pack.
 */
(function (root) {
  "use strict";

  var packs = (root.RETURN_DEADLINE_GAME_PACKS = root.RETURN_DEADLINE_GAME_PACKS || {});
  var game = (packs["return-deadline"] = packs["return-deadline"] || {});

  game.en = {
    meta: {
      title: "Return by Deadline",
      subtitle: "If you don't return it, you never leave.",
      intro: [
        "Winter, 2004. The store sits at the edge of a town tucked between mountains.",
        "A video rental shop called Return by Deadline. My sister worked here until seven years ago.",
        "Tonight I start my first night shift. Because I'm broke. As for any other reason, I couldn't really explain it myself.",
        "23:00. The Closed sign flips over, and only the mercury lamp in the parking lot is left burning white.",
        "The return slot's mouth hangs open in the dark.",
        "Return by Deadline. The store's name is a reminder to customers, and a warning to the staff.",
        "And something has already been returned inside."
      ],
      rules: {
        posted: [
          "1. Always rewind a tape before shelving it. Whatever appears while a tape rewinds does not belong to the customer.",
          "2. Answer reservation calls on the third ring. Never answer the fourth.",
          "3. After closing, do not look at Camera 4. After cleaning the restroom mirror, hang a towel over it.",
          "4. Do not read the red entries in the overdue ledger. And do not erase them, even if you do.",
          "5. If a \"hand delivery\" customer comes to the slot, do not meet their eyes. Bring it out from the back."
        ],
        cautions: [
          "After closing, do not open the front glass doors.",
          "The store phone cannot call outside. (Someone has penciled beneath it: \"Only 187.\")",
          "Do not ask late-night visitors their names.",
          "Do not linger too long in the viewing booths.",
          "If you feel unwell, rest with the radio or a canned coffee."
        ]
      },
      characters: {
        chinatsu: { name: "Chinatsu", full: "Chinatsu Kuramori", color: "#e7dcc6" },
        manager: { name: "Manager", full: "Omori Makoto", color: "#b9a273" },
        midori: { name: "Midori", full: "Kondo Midori", color: "#8fa99b" },
        collector: { name: "Collector", full: "Collector", color: "#c9c4d6" },
        akari: { name: "Akari", full: "Akari Kuramori", color: "#e0b39c" }
      },
      ui: {
        place: {
          parking: "Parking Lot",
          entrance: "Entrance / Return Slot",
          sales: "Sales Floor",
          register: "Register",
          booth: "Viewing Booths",
          backroom: "Back Room",
          toilet: "Restroom",
          basement: "Basement Storage",
          managerRoom: "Manager's Office",
          incinerator: "Incinerator"
        },
        time: {
          label: "Time",
          open: "23:00 Closing",
          closed: "After Hours",
          deadline: "Return Deadline 04:44"
        },
        buttons: {
          start: "New Game",
          continue: "Continue",
          gallery: "Gallery",
          settings: "Settings",
          save: "Save",
          load: "Load",
          backlog: "Backlog",
          skip: "Skip",
          auto: "Auto",
          mute: "Mute",
          map: "Floor Map",
          back: "Back",
          close: "Close",
          next: "Next",
          hint: "Hint",
          retry: "Retry",
          title: "Title Screen"
        },
        messages: {
          saved: "Game saved.",
          loaded: "Game loaded.",
          saveFailed: "Could not save.",
          autoSaved: "Autosaved.",
          itemAdded: "Obtained - {item}",
          itemFull: "I can't carry any more. Better put something down first.",
          corrosionUp: "Something inside my chest goes rough.",
          corrosionDown: "My breath comes back, just a little.",
          wrong: "...That's not it.",
          solved: "Something clicks into place.",
          endingNew: "Ending collected.",
          endingSeen: "This ending has already been collected.",
          vignetteNew: "A short side story has opened.",
          locked: "???",
          noSlot: "Empty slot.",
          overwrite: "Overwrite?",
          wrongPin: "Wrong PIN. You can try as many times as you like.",
          workDone: "Tonight's duties {done}/6",
          noItem: "I don't have that."
        }
      }
    },

    scenes: {
      parking: {
        id: "parking",
        title: "Parking Lot",
        place: "Under the mercury lamp",
        desc: [
          "A parking lot under a mercury lamp, its white lines worn faint.",
          "Two cars. My old kei car, and a black wagon whose plate I can't read.",
          "Half the store sign is dead. I can only make out \"RETURN BY DEAD\".",
          "Each time the wind blows, a plastic bag caught in the fence rustles.",
          "Past the garbage area, the incinerator's chimney juts up against the sky."
        ],
        descVariants: [
          {
            minCorrosion: 3,
            desc: [
              "A parking lot under a mercury lamp, its white lines worn faint.",
              "The black wagon's windows look darker than before.",
              "A figure is reflected in the glass. It isn't me.",
              "I turn around. No one there.",
              "Only the incinerator chimney points at the sky."
            ]
          }
        ],
        ambient: "A single truck passes on the highway far off. The mercury lamp buzzes.",
        actions: ["clock_in", "inspect_wagon", "work_trash", "move_parking_entrance", "move_parking_incinerator"],
        exits: ["entrance", "incinerator"]
      },
      entrance: {
        id: "entrance",
        title: "Entrance / Return Slot",
        place: "In front of the automatic doors",
        desc: [
          "A strip of yellow tape across the automatic doors: \"Front entrance closed until opening.\"",
          "Beside it, the return slot. Its black mouth hangs open.",
          "The doormat is damp, though nobody has wiped their feet.",
          "A pink flyer is stuck to the outside of the glass. The date is seven years old, and every digit of the phone number is the same.",
          "An emergency exit beside the door. Only the dust on its push bar has been wiped clean."
        ],
        descVariants: [
          {
            clockFrom: 1440,
            desc: [
              "Outside the automatic doors it's dark. The yellow tape lifts a little in the wind.",
              "A faint light leaks from the return slot.",
              "The pink flyer's phone number has one more digit than before.",
              "There's a handprint on the emergency push bar.",
              "It's the size of my hand."
            ]
          },
          {
            flags: ["f_exit"],
            desc: [
              "The emergency exit is half open.",
              "Fluorescent light spills through the gap.",
              "I can see rows of shelves. Stretching back, and back.",
              "Someone must have come in this way. Like me."
            ]
          }
        ],
        ambient: "The automatic door motor growls low, though it isn't moving.",
        actions: ["work_returns", "read_notice", "read_blank_paper", "handover_knock", "exit_emergency", "clock_out", "move_entrance_parking", "move_entrance_sales"],
        exits: ["parking", "sales"]
      },
      sales: {
        id: "sales",
        title: "Sales Floor",
        place: "Between the VHS shelves",
        desc: [
          "VHS spines line both sides of the aisle. Under the fluorescent lights, every faded title looks the same color.",
          "Handwritten shelf tags. \"New releases: date undecided.\" \"Horror corner: far back.\" The handwriting is the manager's.",
          "A mournful ballad plays from the ceiling speaker. Only the lyrics come through strangely clear.",
          "At the far end, three viewing booths. All three curtains are closed.",
          "Beyond the register counter, the light of a four-way monitor flickers."
        ],
        descVariants: [
          {
            clockFrom: 1440,
            desc: [
              "The sales floor after closing. Only half the fluorescent lights are on.",
              "The ballad repeats the same verse as before.",
              "I feel like someone just walked past the shelves.",
              "Three booth curtains. All three closed.",
              "Only the monitor's glow is watching me."
            ]
          },
          {
            minCorrosion: 3,
            desc: [
              "VHS spines on both sides. All the same color, all the same title.",
              "The handwritten tags look a little different. Only the word \"back\" in \"Horror corner: far back\" has bled.",
              "I could swear the ballad is singing my name.",
              "The booth curtains. All three closed.",
              "Beyond the register counter, the monitor is showing me."
            ]
          },
          {
            flags: ["f_shelf"],
            desc: [
              "Every spine label on the shelves is my name.",
              "As far as I can see.",
              "The tape in my hand has my name too.",
              "A gap in the shelf. Exactly one tape wide.",
              "I step quietly away from the shelf."
            ]
          }
        ],
        ambient: "Fluorescent hum. The speaker's ballad. Now and then, a tape spinning loose.",
        actions: ["work_rewind", "work_shelve", "read_pop", "listen_wired", "slip_sales_a", "slip_sales_b", "slip_sales_c", "shelf_search", "lights_out", "talk_midori", "give_tape_midori", "move_sales_entrance", "move_sales_register", "move_sales_booth", "move_sales_toilet"],
        exits: ["entrance", "register", "booth", "toilet"]
      },
      register: {
        id: "register",
        title: "Register",
        place: "Behind the counter",
        desc: [
          "The barcode reader's red line slides across the counter. Nobody is holding it.",
          "An old black rotary phone beside the register. Its dial only goes from 1 to 4.",
          "The ledger is thick, its corners rounded. The bookmark ribbon is red.",
          "The radio is off. But sometimes it crackles.",
          "A safe under the register. Only its dial is free of rust."
        ],
        descVariants: [
          {
            flags: ["f_member"],
            desc: [
              "The barcode reader's red line slides across the counter.",
              "The black phone's receiver is floating, just slightly.",
              "The ledger lies open to card 187.",
              "The radio crackles once. In my voice, it says \"Hello?\"",
              "One click of the safe's dial."
            ]
          },
          {
            minCorrosion: 4,
            desc: [
              "The red barcode line lies on the floor.",
              "Every digit on the black phone's dial looks like a 4.",
              "The ledger's pages turn by themselves.",
              "The safe's dial is turning.",
              "Will I ever leave this store?"
            ]
          }
        ],
        ambient: "Now and then the barcode scanner beeps, though nobody is holding it.",
        actions: ["work_register", "work_phone", "read_ledger", "identify_187", "radio", "open_safe", "call_187", "check_change", "slip_register", "move_register_sales", "move_register_backroom"],
        exits: ["sales", "backroom"]
      },
      booth: {
        id: "booth",
        title: "Viewing Booths",
        place: "Behind the curtains",
        desc: [
          "Three booths. Small CRT screens, and headphones with red foam pads.",
          "Only the farthest booth has its chair pulled out.",
          "A counter display in the dust on the floor. It's stopped at 0000.",
          "Thin white light from the sales floor leaks through the curtain gap.",
          "A small song leaks from one earpiece. The same ballad as the store radio."
        ],
        descVariants: [
          {
            flagsMin: { f_tape: 2 },
            desc: [
              "Three booths. Only the farthest CRT still glows blue.",
              "The counter display remembers the last number.",
              "The song in the headphones is a little closer.",
              "Someone seems to stand outside the curtain. I open it. No one.",
              "The ballad has moved on to the second verse."
            ]
          }
        ],
        ambient: "The whine of CRT scanlines. The curtain rings rattle now and then.",
        actions: ["play_tape", "check_curtains", "linger_booth", "mirror_booth_plain", "mirror_booth_deep", "move_booth_sales"],
        exits: ["sales"]
      },
      backroom: {
        id: "backroom",
        title: "Back Room",
        place: "Before the mountain of tapes",
        desc: [
          "A mountain of returned tapes. Some tied in bundles, some not.",
          "The wall clock is running out of battery. The second hand stalls at twelve, then moves again.",
          "The four-way monitor stand. Cameras 1 through 4. Date and time in the corner.",
          "Three cans of coffee on a folding table. One is still warm.",
          "Two doors at the back. The manager's office, and one leading down to the basement. A small keypad beside the basement door."
        ],
        descVariants: [
          {
            flagsMin: { f_cam: 1 },
            desc: [
              "The tape mountain has slumped a little since before.",
              "On the monitor, the bottom-right quadrant shows static.",
              "The second hand stops. After a while, it moves again.",
              "There are only two cans of coffee now. I don't remember drinking one.",
              "The keypad by the basement door glows faintly."
            ]
          }
        ],
        ambient: "The monitor's scan whine. The tape bindings creak now and then.",
        actions: ["read_diary", "watch_camera", "rest_coffee", "slip_backroom_a", "slip_backroom_b", "hide_closet", "use_keypad", "move_backroom_register", "move_backroom_basement", "move_backroom_manager"],
        exits: ["register", "basement", "managerRoom"]
      },
      toilet: {
        id: "toilet",
        title: "Restroom",
        place: "Before the mirror",
        desc: [
          "Only one white fluorescent tube is lit. The other is dead.",
          "Wipe marks spiral across the mirror over the sink.",
          "The towel rack is empty. Nobody obeys the notice: \"After cleaning, hang a towel.\"",
          "A handwritten sign on the far stall door. One side says Occupied, the other Vacant.",
          "An old flip phone under the mirror. Still plugged into its charger, screen lit."
        ],
        descVariants: [
          {
            flags: ["f_shelf"],
            desc: [
              "Only one white fluorescent tube is lit.",
              "My reflection is still standing in the doorway. Even though I'm here.",
              "A wet towel hangs on the rack. Who hung it there?",
              "Both sides of the stall sign now read Occupied.",
              "My back is reflected in the flip phone's screen."
            ]
          }
        ],
        ambient: "A drop of water falls deep in the pipes. The low drone of the vent fan.",
        actions: ["mirror_toilet", "read_cubicle_sign", "save_point", "move_toilet_sales"],
        exits: ["sales"]
      },
      basement: {
        id: "basement",
        title: "Basement Storage",
        place: "Before Shelf Zero",
        desc: [
          "With every step down, the cold air thickens.",
          "The shelves are mostly empty. Only dust outlines remain, packed tight.",
          "At the back, a mound of tapes that were never returned. Each one tied carefully with string.",
          "Farthest back, a single shelf with no number.",
          "A bare bulb sways. In a basement where no wind should reach."
        ],
        descVariants: [
          {
            flags: ["f_box"],
            desc: [
              "The cardboard box is open. The folded uniform has shifted slightly.",
              "Footprints in the dust before Shelf Zero. A little smaller than mine.",
              "One string on the tape mound has come loose.",
              "The bare bulb sways. This time it stops, sharply.",
              "Someone is standing at the top of the stairs. I can feel it."
            ]
          }
        ],
        ambient: "A basement with no ventilation. The bare bulb buzzes.",
        actions: ["examine_mound", "shelf_zero", "listen_stairs", "open_box", "find_sister_tape", "return_sister_tape", "take_sister_tape", "meet_collector", "give_manager", "move_basement_backroom"],
        exits: ["backroom"]
      },
      managerRoom: {
        id: "managerRoom",
        title: "Manager's Office",
        place: "Before the desk",
        desc: [
          "A desk, an ashtray, a mountain of papers. No windows.",
          "The overdue ledger hangs on the wall. Each new page seems to have been layered over the last.",
          "A photo frame on the desk. In front of the store, a younger manager and a woman in uniform. Their faces are washed out white by sun damage.",
          "The phone handset. The answering machine light blinks on and off.",
          "Every cigarette butt in the ashtray is broken to the same length."
        ],
        descVariants: [
          {
            flags: ["f_receipt"],
            desc: [
              "A desk, an ashtray, a mountain of papers. No windows.",
              "The top page of the ledger has turned. I can see my name.",
              "Fingerprints on the photo glass. They're mine.",
              "The answering machine light is on, and staying on.",
              "There's one more cigarette butt in the ashtray."
            ]
          }
        ],
        ambient: "The vent fan. The phone handset clicks now and then.",
        actions: ["read_roster", "read_receipt", "talk_manager", "look_photo", "read_payroll", "slip_manager", "move_manager_backroom"],
        exits: ["backroom"]
      },
      incinerator: {
        id: "incinerator",
        title: "Incinerator",
        place: "The concrete shed",
        desc: [
          "A concrete shed in the corner of the parking lot. Only the chimney points at the sky.",
          "A padlock on the furnace door. The chain is rusted red.",
          "Ash at my feet. Inside it, a half-melted tape reel.",
          "Chalk numbers on the inside of the door. Seven of them.",
          "There's no smell of smoke. The furnace went cold long ago."
        ],
        descVariants: [
          {
            flags: ["f_burn"],
            desc: [
              "The furnace door is half open.",
              "The ash is whiter than before.",
              "There's one more tape reel.",
              "Now there are eight chalk numbers.",
              "From inside the furnace, the faint sound of rewinding."
            ]
          }
        ],
        ambient: "Wind through the chimney. The ash shifts with a dry sound.",
        actions: ["burn_tape", "count_chalk", "move_incinerator_parking"],
        exits: ["parking"]
      }
    },

    actions: {
      clock_in: {
        id: "clock_in",
        label: "Clock In",
        scene: "parking",
        goto: "entrance",
        oneTime: true,
        consume: false,
        text: [
          "I walk around to the front of the store. A tape lies at my feet, just returned.",
          "When I pick it up, the case is warm.",
          "Chinatsu: ...Someone drop this?",
          "I leave it beside the return slot and head inside.",
          "The automatic doors don't open. The side door swings open by itself."
        ]
      },
      work_returns: {
        id: "work_returns",
        label: "Process Returns",
        scene: "entrance",
        oneTime: true,
        consume: true,
        effects: { work: "returns", addItems: ["テープ#0"] },
        text: [
          "When I reach into the slot, plastic cases are stacked inside.",
          "I scan them one by one. Beep, beep, beep.",
          "The last one has no barcode. No spine label either. Only a fingerprint of grease on the clear window.",
          "In the return-date field, today's date and a date from seven years ago seem to overlap.",
          "Chinatsu: ...Whose is this?",
          "The slot stays dark behind it."
        ]
      },
      work_rewind: {
        id: "work_rewind",
        label: "Rewind a Tape",
        scene: "sales",
        oneTime: true,
        consume: true,
        effects: { work: "rewind" },
        text: [
          "I feed a returned tape into the rewinder on the counter.",
          "The motor whirs.",
          "A blue screen races past the viewing window. Partway through, a woman is standing there.",
          "Before I can hit stop, she walks deeper into the frame and disappears.",
          "Chinatsu: ...I don't look at what belongs to customers.",
          "I read the posted rule aloud. My voice shakes a little."
        ]
      },
      work_shelve: {
        id: "work_shelve",
        label: "Shelve Tapes",
        scene: "sales",
        oneTime: true,
        consume: true,
        effects: { work: "shelve" },
        text: [
          "I put the tapes back. The spines are ordered by symbols, not numbers.",
          "One case, then another. Three copies of the same title, for some reason.",
          "At the end of the shelf, an empty gap. Exactly one tape wide.",
          "Chinatsu: ...What used to be in this spot?",
          "A handwritten tag: \"Double-check every tape you shelve.\"",
          "I check. Every spine label is facing me."
        ]
      },
      work_register: {
        id: "work_register",
        label: "Close the Register",
        scene: "register",
        oneTime: true,
        consume: true,
        effects: { work: "register" },
        text: [
          "I close out the register. The takings are higher than I expected, though we can't have been open that late.",
          "I rubber-band the stack of ten-thousand-yen notes. They smell like an old library.",
          "At the bottom of the change tray, a coin I don't recognize. A year that hasn't come yet.",
          "Manager: Oh, that's a big help. And you can open the safe, by the way.",
          "Chinatsu: What's the combination?",
          "Manager: Once you've closed out, you'll know."
        ]
      },
      work_trash: {
        id: "work_trash",
        label: "Take Out the Trash",
        scene: "parking",
        oneTime: true,
        consume: true,
        effects: { work: "trash" },
        text: [
          "I lift two trash bags. They're light. Too light.",
          "A tape reel peeks halfway out of one bag.",
          "I pass the incinerator. The furnace is cold. Only the ash stirs in the wind.",
          "When I come back after dumping them, the black wagon's window is open a crack."
        ]
      },
      work_phone: {
        id: "work_phone",
        label: "Answer a Reservation Call",
        scene: "register",
        oneTime: true,
        consume: true,
        effects: { work: "phone" },
        text: [
          "The phone rings. One ring, two rings.",
          "I reach for the black phone. On the third ring, I pick up.",
          "Chinatsu: Hello, Return by Deadline.",
          "Silence on the line. A distant, sandy sound.",
          "Chinatsu: ...Hello?",
          "A fourth ring sounds. I didn't answer it, yet my own voice comes out of the receiver: \"Hello?\""
        ]
      },
      move_parking_entrance: {
        id: "move_parking_entrance",
        label: "To the Storefront",
        scene: "parking",
        goto: "entrance",
        consume: false,
        text: ["I round the building to the front. Behind me, the mercury lamp buzzes.", "The black wagon's window seemed to shift with my movement."]
      },
      move_parking_incinerator: {
        id: "move_parking_incinerator",
        label: "To the Incinerator",
        scene: "parking",
        goto: "incinerator",
        consume: false,
        text: ["I head for the incinerator. No smoke rises from the chimney."]
      },
      move_entrance_parking: {
        id: "move_entrance_parking",
        label: "To the Parking Lot",
        scene: "entrance",
        goto: "parking",
        consume: false,
        text: ["Back to the parking lot. The black wagon is still sitting with its engine off."]
      },
      move_entrance_sales: {
        id: "move_entrance_sales",
        label: "Inside",
        scene: "entrance",
        goto: "sales",
        consume: false,
        text: ["Through the side door, into the store.", "One fluorescent light comes on a moment late."]
      },
      move_sales_entrance: {
        id: "move_sales_entrance",
        label: "To the Entrance",
        scene: "sales",
        goto: "entrance",
        consume: false,
        text: ["Back to the entrance. The return slot looks a little wider open than before."]
      },
      move_sales_register: {
        id: "move_sales_register",
        label: "To the Register",
        scene: "sales",
        goto: "register",
        consume: false,
        text: ["To the register counter. The red barcode line slides across my fingers."]
      },
      move_sales_booth: {
        id: "move_sales_booth",
        label: "To the Viewing Booths",
        scene: "sales",
        goto: "booth",
        consume: false,
        text: ["To the booths. Three curtains, all three closed.", "From the farthest booth, a curtain ring rattles."]
      },
      move_sales_toilet: {
        id: "move_sales_toilet",
        label: "To the Restroom",
        scene: "sales",
        goto: "toilet",
        consume: false,
        text: ["To the restroom. White light falls in a square on the floor.", "The mirror's glow reaches the end of the aisle."]
      },
      move_register_sales: {
        id: "move_register_sales",
        label: "To the Sales Floor",
        scene: "register",
        goto: "sales",
        consume: false,
        text: ["Out onto the sales floor. The ballad is singing a verse it wasn't before."]
      },
      move_register_backroom: {
        id: "move_register_backroom",
        label: "To the Back Room",
        scene: "register",
        goto: "backroom",
        consume: false,
        text: ["Through the curtain behind the register. The back room is a little warmer.", "The wall clock's second hand stops when it sees me."]
      },
      move_booth_sales: {
        id: "move_booth_sales",
        label: "Back to the Sales Floor",
        scene: "booth",
        goto: "sales",
        consume: false,
        text: ["I step out of the booth. The curtain closes behind me."]
      },
      move_backroom_register: {
        id: "move_backroom_register",
        label: "To the Register",
        scene: "backroom",
        goto: "register",
        consume: false,
        text: ["Back to the register. The black phone's receiver is floating, just slightly."]
      },
      move_backroom_basement: {
        id: "move_backroom_basement",
        label: "Down to the Basement",
        scene: "backroom",
        goto: "basement",
        consume: false,
        requires: { flags: ["f_pin"] },
        text: ["I open the basement door and start down the stairs.", "With every step, the cold air thickens."]
      },
      move_backroom_manager: {
        id: "move_backroom_manager",
        label: "To the Manager's Office",
        scene: "backroom",
        goto: "managerRoom",
        consume: false,
        requires: { items: ["店長室鍵"] },
        text: ["I unlock the manager's office.", "Out comes the smell of canned coffee and old cigarettes.", "Through the gap, I can see the pages of the ledger."]
      },
      move_basement_backroom: {
        id: "move_basement_backroom",
        label: "Back Upstairs",
        scene: "basement",
        goto: "backroom",
        consume: false,
        text: ["I climb the stairs. The feeling of being watched follows me up.", "I climb softly, so my footsteps don't become two."]
      },
      move_manager_backroom: {
        id: "move_manager_backroom",
        label: "To the Back Room",
        scene: "managerRoom",
        goto: "backroom",
        consume: false,
        text: ["I leave the manager's office. I turn the key twice."]
      },
      move_toilet_sales: {
        id: "move_toilet_sales",
        label: "To the Sales Floor",
        scene: "toilet",
        goto: "sales",
        consume: false,
        text: ["I wash my hands and go back to the sales floor. I managed not to look at the mirror."]
      },
      move_incinerator_parking: {
        id: "move_incinerator_parking",
        label: "To the Parking Lot",
        scene: "incinerator",
        goto: "parking",
        consume: false,
        text: ["Back to the parking lot. The mercury lamp seems a little dimmer."]
      },
      read_notice: {
        id: "read_notice",
        label: "Read the Notices",
        scene: "entrance",
        consume: false,
        text: [
          "I read the notices. They're yellowed, oldest first.",
          "At the top, the store rules. Five of them.",
          "Underneath, in small pencil: \"Night people come even when no one calls them.\"",
          "Chinatsu: ...Who wrote that?",
          "The handwriting looks a little like mine."
        ]
      },
      read_blank_paper: {
        id: "read_blank_paper",
        label: "Look at the Blank Notice",
        scene: "entrance",
        consume: false,
        text: [
          "The third notice is completely blank.",
          "Up close, letters surface in the light. Someone erased them.",
          "I can only make out the last line: \"Even so, please return it.\"",
          "Chinatsu: ...Return what?"
        ]
      },
      exit_emergency: {
        id: "exit_emergency",
        label: "Open the Emergency Exit",
        scene: "entrance",
        consume: false,
        oneTime: true,
        effects: { setFlags: { f_exit: true } },
        text: [
          "I press the emergency push bar. A heavy thunk.",
          "The door opens halfway and stops.",
          "Outside should be the dark parking lot.",
          "Instead, through the gap: endless shelves. Tape spines stretching on and on.",
          "Chinatsu: ...That's not outside.",
          "I close the door. And though I closed it, I hear a lock turn."
        ]
      },
      clock_out: {
        id: "clock_out",
        label: "Clock Out",
        scene: "entrance",
        consume: false,
        requires: { workDoneMin: 6 },
        effects: { setFlags: { f_clockout: true } },
        text: [
          "All six duties done. It's still early, by the clock.",
          "Chinatsu: Thanks for the hard work. I'm heading home.",
          "Only my own voice, in the empty store.",
          "I punch the time card. For some reason, the machine stamps it \"RETURNED\".",
          "The automatic doors open.",
          "Outside isn't the parking lot. It's shelves."
        ]
      },
      slip_sales_a: {
        id: "slip_sales_a",
        label: "Look for a Reservation Slip (Behind New Releases)",
        scene: "sales",
        oneTime: true,
        consume: false,
        effects: { addFlags: { f_slips: 1 } },
        text: [
          "A pink slip of paper behind the new-release shelf.",
          "A reservation slip. The ink has faded blue.",
          "Member 0112. Name: Chizuru Komiya. A phone number has been added by hand.",
          "Chinatsu: ...Why would this be here?",
          "On the back, in the manager's hand, just one word: \"Hold.\""
        ]
      },
      slip_sales_b: {
        id: "slip_sales_b",
        label: "Look for a Reservation Slip (Horror Corner)",
        scene: "sales",
        oneTime: true,
        consume: false,
        effects: { addFlags: { f_slips: 1 } },
        text: [
          "The second slip, behind the horror corner tag.",
          "Member 01??. The last two digits are smudged beyond reading.",
          "Name: Kondo. Title: Untitled. Reserved today.",
          "Only the phone number is clear: 0266-47-1870.",
          "Chinatsu: 187...?"
        ]
      },
      slip_sales_c: {
        id: "slip_sales_c",
        label: "Look for a Reservation Slip (Overdue Box)",
        scene: "sales",
        oneTime: true,
        consume: false,
        effects: { addFlags: { f_slips: 1 } },
        text: [
          "At the bottom of the Overdue box by the register.",
          "The third slip came back laminated.",
          "Member 0163. Ippei Tadokoro.",
          "The reserved title is The Swamp. In the return-deadline field, a date from seven years ago.",
          "Chinatsu: ...Has this been overdue this whole time?"
        ]
      },
      shelf_search: {
        id: "shelf_search",
        label: "Check the Shelves End to End",
        scene: "sales",
        oneTime: true,
        consume: false,
        requires: { clockFrom: 1440 },
        effects: { setFlags: { f_shelf: true } },
        text: [
          "I check the shelves from one end. The order of the spines keeps shifting.",
          "I pick one up. The spine label is my own name.",
          "\"Chinatsu Kuramori.\"",
          "The next one, and the next. Every tape on the shelf bears my name.",
          "Chinatsu: ...No. I don't remember being put on a shelf.",
          "But the labels are neatly applied. Pressed by hand, without a wrinkle."
        ]
      },
      lights_out: {
        id: "lights_out",
        label: "Check the Lights Going Out",
        scene: "sales",
        oneTime: true,
        consume: false,
        requires: { clockFrom: 1440 },
        effects: { corrosion: 1 },
        text: [
          "The fluorescent tubes go out one by one.",
          "Pop. Pop. Pop.",
          "Darkness spreads from the back of the store forward.",
          "The last one left is directly above me.",
          "It goes out too.",
          "In the dark, I hear a tape slide off a shelf. My hands haven't touched anything."
        ]
      },
      talk_midori: {
        id: "talk_midori",
        label: "Talk to the Fast-Forward Woman",
        scene: "sales",
        oneTime: true,
        consume: false,
        text: [
          "The fast-forward woman -- Midori -- stands in front of the horror corner. A tape in her hand. Fast-forwarded, maybe. Not rewound.",
          "Midori: ...You're Akari's little sister?",
          "Chinatsu: You knew my sister?",
          "Midori: Knew her? I just haven't gotten my son back.",
          "Midori: You've got that look. The one that says \"give it back.\" My boy's in the member ledger. In black ink.",
          "She walks toward the back of the store without waiting for an answer. Like a tape on fast-forward, not swaying at all."
        ]
      },
      give_tape_midori: {
        id: "give_tape_midori",
        label: "Hand Over the Untitled Tape",
        scene: "sales",
        oneTime: true,
        consume: false,
        requires: { items: ["テープ#0"] },
        effects: { setFlags: { f_gave_midori: true }, removeItems: ["テープ#0"] },
        text: [
          "I hold out the untitled tape to Midori. Chinatsu: I think this has to be returned. I don't really understand it.",
          "Midori: ...You're sure?",
          "Chinatsu: You know better than I do what needs returning.",
          "She looks at the tape for a while. Then she takes it with both hands.",
          "Midori: Thank you. ...Now I can see my boy.",
          "She walks toward the return slot. She doesn't come back."
        ]
      },
      read_ledger: {
        id: "read_ledger",
        label: "Read the Member Ledger",
        scene: "register",
        consume: false,
        text: [
          "I open the ledger. Member cards strung on rings.",
          "I turn them one by one. Name, address, phone number, overdue column.",
          "Every card is written in the same hand. The manager's.",
          "Only one card is stained red. Member 187.",
          "The phone number field is blacked out with ink.",
          "Chinatsu: ...Someone erased it?"
        ]
      },
      identify_187: {
        id: "identify_187",
        label: "Cross-Check the Slips Against the Ledger",
        scene: "register",
        oneTime: true,
        consume: false,
        requires: { flagsMin: { f_slips: 7 } },
        puzzle: "p2",
        effects: { setFlags: { f_member: true } },
        text: [
          "I line up the seven slips on the counter and match them to ledger cards, one by one.",
          "Six match on both number and phone.",
          "The last one. Its number is smudged; only the final two digits are legible.",
          "There's only one Kondo in the ledger. Member 187. The phone field is blacked out.",
          "The handwritten number on the slip is the only thing that fills that erased field.",
          "Chinatsu: Number 187... Shota Kondo. Midori's son."
        ]
      },
      radio: {
        id: "radio",
        label: "Turn On the Radio",
        scene: "register",
        oneTime: true,
        consume: false,
        effects: { corrosion: -1 },
        text: [
          "I turn the radio knob.",
          "Static. Then the same ballad as the store radio.",
          "The grating in my chest eases, just a little."
        ]
      },
      open_safe: {
        id: "open_safe",
        label: "Open the Safe",
        scene: "register",
        oneTime: true,
        consume: false,
        requires: { workDone: ["register"] },
        effects: { addItems: ["店長室鍵"] },
        text: [
          "The safe dial. I worked the combination backward from the register's change.",
          "A click. The door swings open.",
          "Inside, a long, narrow key. A wooden tag: \"Manager's Office.\"",
          "Beneath it, a scrap of an old roster. Only my row has been cut out.",
          "Chinatsu: ...Why just mine?"
        ]
      },
      call_187: {
        id: "call_187",
        label: "Call Number 187",
        scene: "register",
        oneTime: true,
        consume: false,
        requires: { flags: ["f_member"] },
        effects: { setFlags: { f_phone: true } },
        text: [
          "I turn the black phone's dial. 0-2-6-6... My fingers remember the number. One ring. Two.",
          "On the third ring, the answering machine picks up.",
          "A machine voice says: \"You have a message.\"",
          "The voice that plays is mine.",
          "From the speaker, my voice: \"Hello? ...The PIN can be the usual date.\"",
          "Beep. The tape ends."
        ]
      },
      slip_register: {
        id: "slip_register",
        label: "Look for a Reservation Slip (Ledger Bookmark)",
        scene: "register",
        oneTime: true,
        consume: false,
        effects: { addFlags: { f_slips: 1 } },
        text: [
          "The fourth slip, tucked behind the ledger's bookmark.",
          "Member 0031. Hiroshi Mikami.",
          "The phone number matches the ledger card.",
          "Chinatsu: ...At least this one is real."
        ]
      },
      play_tape: {
        id: "play_tape",
        label: "Play the Untitled Tape",
        scene: "booth",
        consume: true,
        requires: { items: ["テープ#0"] },
        puzzle: "p1",
        effects: { addFlags: { f_tape: 1 } },
        text: [
          "I load the untitled tape into the deck with the counter.",
          "I put on the headphones, one ear only.",
          "Play. A blue screen. Static.",
          "The counter starts climbing from 0000.",
          "Match the values with fast-forward and rewind. ...No one told me to. I just knew I had to."
        ]
      },
      linger_booth: {
        id: "linger_booth",
        label: "Sit for a While",
        scene: "booth",
        consume: false,
        effects: { corrosion: 1 },
        text: [
          "I sink deep into the chair.",
          "The ballad in the headphones draws closer.",
          "The singer's voice sounds like a woman's.",
          "I realize I'm staring at the screen. My own back is on it.",
          "I turn around. No one.",
          "The back on the screen is still sitting."
        ]
      },
      mirror_booth_plain: {
        id: "mirror_booth_plain",
        label: "Look in the Mirror",
        scene: "booth",
        consume: false,
        requires: { notFlags: ["f_shelf"] },
        effects: { corrosion: 1 },
        text: [
          "A small, fogged mirror at the back of the booth. For touching up makeup.",
          "My reflection blinks a moment late.",
          "The me in the mirror looks away first.",
          "Chinatsu: ...I'm just tired."
        ]
      },
      mirror_booth_deep: {
        id: "mirror_booth_deep",
        label: "Look in the Mirror (Every Spine Label Is My Name)",
        scene: "booth",
        oneTime: true,
        consume: false,
        requires: { flags: ["f_shelf"], flagsMin: { f_tape: 2 } },
        effects: { setFlags: { f_mirror_name: true } },
        text: [
          "I look in the mirror.",
          "Every spine label on the shelves is my name. In the mirror, the same.",
          "The reflection isn't wearing the uniform. It's my clothes from seven years ago.",
          "On the other side of the glass, someone counts down. \"Three, two, one.\"",
          "Before they finish, I close my eyes.",
          "Behind my eyelids, a tape rewinds."
        ]
      },
      mirror_toilet: {
        id: "mirror_toilet",
        label: "Look in the Mirror",
        scene: "toilet",
        consume: false,
        text: [
          "I look in the mirror.",
          "I draw a circle on the fogged glass with one finger.",
          "My reflection's lips are moving. Miming the song, or counting.",
          "I turn the faucet. Red water runs out, then clears.",
          "There's no towel. The notice is being ignored.",
          "I hang a towel over the mirror. Then I remember why: the notice said to."
        ]
      },
      save_point: {
        id: "save_point",
        label: "Open the Flip Phone",
        scene: "toilet",
        consume: false,
        text: [
          "The flip phone on the sink. Still charging, screen bright.",
          "The screen says SAVE. I touch it, and a single button appears.",
          "Chinatsu: ...Here, of all places.",
          "What exactly gets saved? My time? My memory?",
          "When I press it, the phone gives a small beep."
        ]
      },
      read_diary: {
        id: "read_diary",
        label: "Read the Work Log",
        scene: "backroom",
        oneTime: true,
        consume: false,
        effects: { setFlags: { f_diary: true } },
        text: [
          "The work log is in the desk drawer. I flip through it. Returns, customers, weather. The manager's handwriting.",
          "My hand stops on a page from seven years ago.",
          "\"March 3. Akari clocked out. Hand-delivery customer at the slot. Give it from the back. Do not look at the name.\"",
          "Beneath it, in another hand, one line: \"March 3. 0333. Don't forget.\"",
          "Chinatsu: ...March 3.",
          "After that, several pages are blank."
        ]
      },
      watch_camera: {
        id: "watch_camera",
        label: "Watch the Four-Way Monitor",
        scene: "backroom",
        consume: true,
        requires: { clockFrom: 1440 },
        puzzle: "p3",
        effects: { addFlags: { f_cam: 1 } },
        text: [
          "I stand before the four-way monitor.",
          "Camera 1 is the parking lot. 2 the register. 3 the sales floor. 4 is... a hallway.",
          "The date in the corner reads 2004/12/20. Today is the 21st.",
          "The controls are old VHS-style. I press fast-forward."
        ]
      },
      rest_coffee: {
        id: "rest_coffee",
        label: "Drink a Canned Coffee",
        scene: "backroom",
        oneTime: true,
        consume: false,
        effects: { corrosion: -1 },
        text: [
          "I open one of the canned coffees.",
          "It's warm. Much warmer than when I touched it.",
          "One sip. Sweet. Convenience-store sweet.",
          "An empty can appears on the table. I haven't finished mine."
        ]
      },
      slip_backroom_a: {
        id: "slip_backroom_a",
        label: "Look for a Reservation Slip (Tape Bundles)",
        scene: "backroom",
        oneTime: true,
        consume: false,
        effects: { addFlags: { f_slips: 1 } },
        text: [
          "I untie a bundle of returned tapes. The fifth slip.",
          "Member 0058. Satsuki Satomi.",
          "The title is Cursed Video. The reservation date is my birthday.",
          "Chinatsu: ...Coincidence."
        ]
      },
      slip_backroom_b: {
        id: "slip_backroom_b",
        label: "Look for a Reservation Slip (Behind the Monitor Stand)",
        scene: "backroom",
        oneTime: true,
        consume: false,
        effects: { addFlags: { f_slips: 1 } },
        text: [
          "Behind the monitor stand, in a dusty gap.",
          "The sixth. Member 0077. Osamu Toyama.",
          "The pen pressed hard enough to tear the paper.",
          "Scrawled on the back: \"Return it soon.\""
        ]
      },
      hide_closet: {
        id: "hide_closet",
        label: "Hide in the Locker",
        scene: "backroom",
        oneTime: true,
        consume: false,
        requires: { clockFrom: 1440 },
        effects: { setFlags: { f_hide: true } },
        text: [
          "I squeeze into the supply locker.",
          "I hug my knees so I won't knock over the bucket.",
          "Footsteps outside. Careful steps, measuring the floor.",
          "Collector: \"Dear customer. It is time for your return.\"",
          "The voice stops right in front of the door.",
          "I hold my breath."
        ]
      },
      use_keypad: {
        id: "use_keypad",
        label: "Use the Keypad by the Basement Door",
        scene: "backroom",
        oneTime: true,
        consume: false,
        requires: { flags: ["f_phone"] },
        puzzle: "p4",
        effects: { setFlags: { f_pin: true } },
        text: [
          "The keypad by the basement door. Four digits.",
          "With wet fingers, I press the numbers.",
          "Beep. Beep. Beep. Beep."
        ]
      },
      examine_mound: {
        id: "examine_mound",
        label: "Look at the Mound of Tapes",
        scene: "basement",
        consume: false,
        text: [
          "A mound of tapes that were never returned.",
          "I won't untie them. I remember the notice: do not read, do not erase.",
          "But I can see the spine labels.",
          "They all bear the same name.",
          "\"Akari Kuramori\"",
          "Chinatsu: ...Why is my sister's name on them?"
        ]
      },
      shelf_zero: {
        id: "shelf_zero",
        label: "Look at Shelf Zero",
        scene: "basement",
        consume: false,
        text: [
          "The shelf with no number.",
          "A faint round mark on the board. Something sat here a long time.",
          "Only one case remains. The spine label says Zero.",
          "I pick it up. The case is empty. Only the tape has been taken out.",
          "Chinatsu: ...It came back, but there's nothing inside.",
          "A greasy fingerprint on the window. The same shape as mine."
        ]
      },
      listen_stairs: {
        id: "listen_stairs",
        label: "Listen at the Stairs",
        scene: "basement",
        consume: false,
        text: [
          "I listen to the presence at the top of the stairs.",
          "No footsteps. But the handrail creaks.",
          "Someone steps on one stair.",
          "Chinatsu: ...Manager?",
          "No answer. Instead, a beep from the keypad.",
          "The door is shut. No one pressed anything."
        ]
      },
      open_box: {
        id: "open_box",
        label: "Open the Cardboard Box",
        scene: "basement",
        oneTime: true,
        consume: false,
        effects: { setFlags: { f_box: true } },
        text: [
          "A cardboard box under the shelf. Crushed, repaired with tape.",
          "On the side, in marker: \"OVERDUE - Akari Kuramori.\"",
          "I open it. A folded uniform. The smell of an ashtray. One half-rewound tape.",
          "In the uniform pocket, the store key and a photo.",
          "The photo shows me and my sister, seven years ago. Neither of us is smiling.",
          "Chinatsu: ...I don't remember this photo."
        ]
      },
      find_sister_tape: {
        id: "find_sister_tape",
        label: "Take the Tape from the Bottom of the Box",
        scene: "basement",
        oneTime: true,
        consume: false,
        requires: { flags: ["f_box"] },
        effects: { addItems: ["姉のテープ"] },
        text: [
          "One tape at the bottom of the box.",
          "No spine label. On the case window, in my sister's small handwriting: \"Don't return it.\"",
          "On the back, a counter value: 04:44.",
          "Chinatsu: ...She watched it. My sister watched this too.",
          "I put the tape in the case. My hands are shaking a little."
        ]
      },
      return_sister_tape: {
        id: "return_sister_tape",
        label: "Return My Sister's Tape to the Shelf",
        scene: "basement",
        oneTime: true,
        consume: false,
        requires: { items: ["姉のテープ"] },
        effects: { setFlags: { f_sister_returned: true }, removeItems: ["姉のテープ"] },
        text: [
          "I put my sister's tape back on Shelf Zero.",
          "Spine label facing out.",
          "I stamp it RETURNED. A small beep.",
          "Deep in the shelves, someone exhales.",
          "Chinatsu: ...Goodnight, sis."
        ]
      },
      take_sister_tape: {
        id: "take_sister_tape",
        label: "Take My Sister's Tape Out",
        scene: "basement",
        oneTime: true,
        consume: false,
        requires: { items: ["姉のテープ"], minLoop: 3 },
        text: [
          "I take the tape and head for the stairs.",
          "I won't erase my row in the ledger. I'll leave it in red.",
          "Chinatsu: I'm not returning it. I'm borrowing it.",
          "Behind me, the shelves creak.",
          "But nothing follows."
        ]
      },
      meet_collector: {
        id: "meet_collector",
        label: "Turn Toward the Presence",
        scene: "basement",
        oneTime: true,
        consume: false,
        text: [
          "The bare bulb stops swaying. Someone is standing at the top of the stairs.",
          "Collector: \"Dear customer. This is a notice about your return deadline.\" A polite, saleslike tone. I can't see a face in the dark.",
          "Collector: \"Today, 23:59. We offer one extension, free of charge.\"",
          "Chinatsu: ...Who are you?",
          "Collector: \"I handle collections.\"",
          "He won't appear on any monitor. There's no camera here, but I know it."
        ]
      },
      give_manager: {
        id: "give_manager",
        label: "Hand the Manager Over to the Collector",
        scene: "basement",
        oneTime: true,
        consume: false,
        effects: { setFlags: { f_manager_given: true } },
        text: [
          "The manager comes down the stairs, still holding his canned coffee. Manager: My, you've come all the way down here. That's a problem.",
          "Chinatsu: My name was in the ledger.",
          "Manager: ...I'd imagine so. It was the same with Akari.",
          "Chinatsu: Did you return my sister?",
          "Manager: I did. That's why the store stays open.",
          "Collector: \"Then I'll take the replacement.\" I step back. The manager steps forward. Manager: Ah, well. Nothing to be done."
        ]
      },
      read_roster: {
        id: "read_roster",
        label: "Read the Overdue Ledger",
        scene: "managerRoom",
        consume: false,
        text: [
          "The overdue ledger. Page layered on page until the wall is thick. The top page is full of red entries.",
          "\"Shota Kondo - Today 23:59\"",
          "And below it, another: \"Chinatsu Kuramori - Today 23:59\"",
          "Chinatsu: ...My name.",
          "The ledger goes on below. I shouldn't look. But I catch the last line anyway.",
          "\"Omori Makoto - No deadline\""
        ]
      },
      read_receipt: {
        id: "read_receipt",
        label: "Look at the Receipt on the Desk",
        scene: "managerRoom",
        oneTime: true,
        consume: false,
        effects: { setFlags: { f_receipt: true } },
        text: [
          "A receipt on the desk. Dated seven years ago.",
          "The item line reads: \"Return - one person.\"",
          "The total is 0 yen.",
          "On the back, in the manager's hand: \"Received.\"",
          "Chinatsu: ...This one's my sister's."
        ]
      },
      talk_manager: {
        id: "talk_manager",
        label: "Talk to the Manager",
        scene: "managerRoom",
        oneTime: true,
        consume: false,
        text: [
          "The manager stays in his chair, not looking at me. Manager: Akari was a good kid. Serious. Careful.",
          "Chinatsu: Did you return my sister? ...My name is in the overdue ledger.",
          "Manager: Everyone has a return deadline. Me. You. Yes, and I've had mine since seven years ago.",
          "Chinatsu: Seven years ago... what did I return?",
          "Manager: That's not mine to say. The store remembers.",
          "He sets down his canned coffee. The pull tab is already open."
        ]
      },
      look_photo: {
        id: "look_photo",
        label: "Look at the Photo Frame",
        scene: "managerRoom",
        consume: false,
        text: [
          "The photo frame. In front of the store: a younger manager and a woman in uniform.",
          "The woman is my sister.",
          "Behind them is one more person. A little girl. Me.",
          "Only my face is washed out white.",
          "Not from sun damage. Just that part has been carefully rubbed away."
        ]
      },
      read_payroll: {
        id: "read_payroll",
        label: "Look at the Pay Stubs",
        scene: "managerRoom",
        consume: false,
        text: [
          "A stack of pay stubs in the corner of the desk.",
          "Every name is the same: \"Omori Makoto.\"",
          "Every amount is 0 yen. The note reads: \"Settled in-store.\"",
          "Only the oldest stub has a real amount. Dated March 3, seven years ago.",
          "Chinatsu: ...That day. The same as the work log."
        ]
      },
      slip_manager: {
        id: "slip_manager",
        label: "Look for a Reservation Slip (Paper Mountain)",
        scene: "managerRoom",
        oneTime: true,
        consume: false,
        effects: { addFlags: { f_slips: 1 } },
        text: [
          "The seventh slip, from the pile of papers in the office.",
          "Member 0149. Miwako Omori.",
          "...Same surname as the manager.",
          "In the notes, in the manager's hand: \"Family. Priority.\"",
          "Chinatsu: The manager's... wife?"
        ]
      },
      burn_tape: {
        id: "burn_tape",
        label: "Unlock the Incinerator",
        scene: "incinerator",
        oneTime: true,
        consume: true,
        requires: { flagsMin: { f_slips: 7 } },
        effects: { setFlags: { f_burn: true } },
        text: [
          "I slide the reservation slips through the padlock, one by one. Seven of them, and it opens.",
          "I open the furnace door. A gust of ash smell.",
          "I toss in the untitled tape. No fire.",
          "Instead, the tape starts rewinding itself. Whirr, whirr.",
          "From the ash, someone's voice: \"Don't return it.\"",
          "I shut the furnace door."
        ]
      },
      inspect_wagon: {
        id: "inspect_wagon",
        label: "Look at the Black Wagon",
        scene: "parking",
        consume: false,
        text: [
          "I approach the black wagon. Its plate is smeared with mud.",
          "I hold my hand to the glass. Cold. Yet one spot is warm, though the engine is off.",
          "A hollow in the driver's seat. Someone sat there a long time.",
          "On the dashboard, a black slot just like the return post.",
          "Chinatsu: ...This car feels like part of the store.",
          "As I step away, the headlights flash once. Then vanish, as if they'd never been on."
        ]
      },
      read_pop: {
        id: "read_pop",
        label: "Read the Handwritten Tags",
        scene: "sales",
        consume: false,
        text: [
          "I read the handwritten tags.",
          "\"New releases: date undecided.\"",
          "\"Horror corner: far back.\"",
          "\"Returns at the counter. Hand deliveries from the back.\"",
          "The last tag shakes: \"Don't leave me alone at night.\"",
          "I thought it was the manager's writing. Looking closer, it's like mine."
        ]
      },
      listen_wired: {
        id: "listen_wired",
        label: "Listen to the Store Radio",
        scene: "sales",
        consume: false,
        text: [
          "I listen to the store radio.",
          "A ballad. One I don't know.",
          "The lyrics urge you to return: \"If you don't return it, you can't go home.\"",
          "I've never heard this song.",
          "A tape reel lies under the speaker. So the radio is running off tapes."
        ]
      },
      check_curtains: {
        id: "check_curtains",
        label: "Check the Curtains",
        scene: "booth",
        consume: false,
        text: [
          "I check the three curtains in order.",
          "One: closed. Two: closed. Three: closed.",
          "But when I pull one open, the CRT inside is on.",
          "It was closed. So how was I seeing it?"
        ]
      },
      read_cubicle_sign: {
        id: "read_cubicle_sign",
        label: "Read the Stall Sign",
        scene: "toilet",
        consume: false,
        text: [
          "I flip the stall sign. Occupied on one side, Vacant on the other.",
          "When I flip it, the back becomes the front. The word \"Vacant\" bleeds.",
          "A sheet of paper slides out from inside.",
          "\"To overdue customers: after cleaning the restroom mirror, please hang a towel over it.\"",
          "Below, in small letters: \"It reflects anyway.\""
        ]
      },
      handover_knock: {
        id: "handover_knock",
        label: "Check the Sound at the Slot",
        scene: "entrance",
        consume: false,
        text: [
          "A shadow appears outside the automatic doors.",
          "Three knocks. Polite, evenly spaced.",
          "Chinatsu: ...We're closed.",
          "No answer. The shadow doesn't move.",
          "I remember the five rules. Hand-delivery customers: don't meet their eyes, bring it from the back.",
          "But a hand comes through the return slot. A return tag hangs from its wrist. I look away."
        ]
      },
      check_change: {
        id: "check_change",
        label: "Count the Change",
        scene: "register",
        consume: false,
        text: [
          "I count the change. Ten-yen coins, fifty, a hundred.",
          "When I finish, I count again.",
          "The total goes up by one each time.",
          "Chinatsu: ...I'm seeing things.",
          "Every coin is stamped 2004. This year."
        ]
      },
      count_chalk: {
        id: "count_chalk",
        label: "Count the Chalk Numbers",
        scene: "incinerator",
        consume: false,
        text: [
          "I count the chalk numbers inside the door.",
          "One, two, three, four, five, six, seven.",
          "Only the seventh has been rewritten.",
          "Below it, a small name. I wanted not to read it. I read it.",
          "\"Akari Kuramori\""
        ]
      }
    },

    puzzles: {
      p1: {
        id: "p1",
        title: "VHS Counter",
        tape: "Untitled (no spine label)",
        memo: [
          "A note tucked inside the case.",
          "\"17:43 -- the woman turns around.\"",
          "\"23:45 -- the lights go out.\"",
          "\"04:44 -- everything ends.\"",
          "Below the numbers, small: \"Rewinding won't take you back.\"",
          "On the back, one more line: \"0000 is the beginning. 04:44 is the end. Do not count the in-between.\""
        ],
        targets: ["17:43", "23:45", "04:44"],
        controls: { fastForward: "Fast-forward", rewind: "Rewind" },
        success: {
          "17:43": [
            "The counter reads 17:43.",
            "The woman on screen turns around.",
            "She has no face.",
            "She's wearing the same uniform as me.",
            "The picture starts rolling again."
          ],
          "23:45": [
            "23:45.",
            "The lights on the sales floor go out one by one.",
            "The store on the tape is laid out just like this one.",
            "Someone stands before the counter. Their back looks like mine.",
            "Without turning, the back says: \"You don't have to return it yet.\""
          ],
          "04:44": [
            "04:44.",
            "The counter stops.",
            "The clock on screen has stopped too.",
            "A voice says: it's all over.",
            "The tape begins rewinding on its own.",
            "I take off the headphones. Even so, I can still hear the song."
          ]
        },
        fail: [
          "The counter stopped at the wrong value.",
          "I feel the woman on screen watching me.",
          "Adjust it with fast-forward or rewind."
        ],
        complete: [
          "Three numbers, three scenes.",
          "The tape has run all the way through.",
          "The counter rests at 04:44, and won't move."
        ]
      },
      p2: {
        id: "p2",
        title: "Reservation Slips and the Member Ledger",
        slips: [
          { no: 1, member: "0112", name: "Chizuru Komiya", phone: "0266-47-4551", title: "School Ghost Story", date: "12/20", memo: "Behind the new-release shelf" },
          { no: 2, member: "01??", name: "Kondo", phone: "0266-47-1870", title: "Untitled", date: "12/21", memo: "Horror corner. Number illegible from smudging" },
          { no: 3, member: "0163", name: "Ippei Tadokoro", phone: "0266-47-6620", title: "The Swamp", date: "12/09", memo: "Bottom of the overdue box. Laminated. Seven-year-old date" },
          { no: 4, member: "0031", name: "Hiroshi Mikami", phone: "0266-47-1145", title: "Midnight Visitor", date: "12/19", memo: "Bookmark in the ledger" },
          { no: 5, member: "0058", name: "Satsuki Satomi", phone: "0266-47-2210", title: "Cursed Video", date: "12/19", memo: "Bundle of returned tapes" },
          { no: 6, member: "0077", name: "Osamu Toyama", phone: "0266-47-3088", title: "The Scarlet Room", date: "12/19", memo: "Behind the monitor stand. On the back: \"Return it soon\"" },
          { no: 7, member: "0149", name: "Miwako Omori", phone: "0266-47-5012", title: "Family", date: "12/20", memo: "Manager's office. Note: \"Family. Priority\"" }
        ],
        ledgerCards: [
          { member: "0031", name: "Hiroshi Mikami", phone: "0266-47-1145", address: "2-chome, Machida", status: "normal", note: "" },
          { member: "0058", name: "Satsuki Satomi", phone: "0266-47-2210", address: "3-chome, Machida", status: "normal", note: "" },
          { member: "0077", name: "Osamu Toyama", phone: "0266-47-3088", address: "3-chome, Machida", status: "normal", note: "Overdue 2" },
          { member: "0104", name: "Kaoru Kawase", phone: "0266-47-4010", address: "4-chome, Machida", status: "normal", note: "" },
          { member: "0112", name: "Chizuru Komiya", phone: "0266-47-4551", address: "4-chome, Machida", status: "normal", note: "" },
          { member: "0149", name: "Miwako Omori", phone: "0266-47-5012", address: "1-chome, Machida", status: "normal", note: "Manager's family" },
          { member: "0163", name: "Ippei Tadokoro", phone: "0266-47-6620", address: "5-chome, Machida", status: "normal", note: "Overdue 7" },
          { member: "0187", name: "Shota Kondo", phone: "", address: "5-chome, Machida", status: "black", note: "Phone number field blacked out in ink" },
          { member: "0201", name: "Shin Kawai", phone: "0266-47-7003", address: "1-chome, Machida", status: "normal", note: "" }
        ],
        identify: [
          "I lay out the seven slips and check them against the ledger cards by number, name and phone.",
          "Six match perfectly.",
          "The last one. Its member number is smudged; only the final two digits are legible. The name is Kondo.",
          "There's only one Kondo in the ledger. Member 187, Shota Kondo.",
          "The phone field is blacked out.",
          "But the slip has a handwritten number: 0266-47-1870.",
          "Chinatsu: ...So that's the number that was erased.",
          "The overdue column reads, in red: \"Today 23:59.\"",
          "Midori's son.",
          "The address matches too. 5-chome, Machida. Same neighborhood as Midori.",
          "The black stain on the ledger wasn't an erasure. It was ink soaked in."
        ],
        wrong: [
          "Six match. But the last one doesn't.",
          "...I'll go through the ledger again."
        ]
      },
      p3: {
        id: "p3",
        title: "Four-Way Monitor",
        dateNote: [
          "The date in the corner of the monitor is 2004/12/20. Today is 12/21.",
          "It's one day behind."
        ],
        footage: {
          "2:22": [
            "Fast-forward. The timestamp stops at 2:22.",
            "Camera 3, an aisle on the sales floor.",
            "Someone is standing there.",
            "Uniform. Back turned. Hair the same length as mine.",
            "They don't turn their face toward me.",
            "A flash of static.",
            "When the picture returns, they're one aisle over.",
            "The camera hasn't moved. And I haven't looked away.",
            "But they moved one aisle.",
            "I feel like someone told me once: they only move when you look away."
          ],
          "3:33": [
            "Fast-forward again. 3:33.",
            "Camera 4, the hallway down to the basement.",
            "The basement door swings open.",
            "No one pushed it.",
            "Footsteps descend the stairs beyond it. Even though the monitor's audio is off.",
            "At the last moment, just before the door closes, someone glances at me. Once.",
            "No face.",
            "But there was a hand. Nails shaped like mine."
          ]
        },
        success: {
          "2:22": [
            "I looked at Camera 4.",
            "The notice said not to.",
            "The figure with its back turned is gone."
          ],
          "3:33": [
            "The footage of the basement door crumbles into static.",
            "The date in the corner returns to today.",
            "...It just went back. Nothing has changed."
          ]
        },
        static: [
          "The screen turns to static.",
          "For an instant, my face appears in it.",
          "The face wasn't looking at me."
        ],
        afterword: [
          "By morning, the monitor's recording was gone. I don't remember erasing it.",
          "Dust coats the lens of Camera 4. Even though it was showing something just moments ago."
        ]
      },
      p4: {
        id: "p4",
        title: "Answering Machine and PIN",
        answeringMachine: [
          "A machine voice says: \"Answering service. You have a message.\"",
          "Beep.",
          "From the speaker, my voice: \"Hello? The PIN can be the usual date.\"",
          "My voice: \"...You know the one. Not my birthday.\"",
          "My voice: \"The return date.\"",
          "Beep. The tape switches.",
          "The machine voice: \"That was your last message.\""
        ],
        diary: [
          "The March 3 entry in the work log.",
          "\"March 3. Akari clocked out. Hand-delivery customer at the slot. Give it from the back. Do not look at the name.\"",
          "Beneath, in another hand: \"March 3. 0333. Don't forget.\"",
          "The keypad takes four digits. My fingers are already pressing them."
        ],
        keypad: {
          prompt: [
            "A four-digit PIN.",
            "The voice said: the date."
          ],
          code: "0333",
          correct: [
            "0, 3, 3, 3.",
            "Beep, beep, beep, beep.",
            "A pause. Then a heavy click.",
            "The basement door opens by itself.",
            "Cold air climbs the stairs.",
            "Chinatsu: ...It's open."
          ],
          wrong: [
            "A low buzz. A red lamp flashes once.",
            "...Wrong. But it costs nothing to try again."
          ],
          after: [
            "Another sticker inside the door: \"Change the PIN weekly. Log every change in the work log.\"",
            "Only the March 3 line remains in the log."
          ]
        }
      }
    },

    endings: {
      A: {
        id: "A",
        title: "On-Time Clock-Out",
        kind: "bad",
        hint: "The ending you reach naturally when every duty is finished before the deadline.",
        text: [
          "I finished all six duties on time.",
          "I punched \"RETURNED\" on the time card and left the store.",
          "Beyond the automatic doors wasn't the parking lot.",
          "It was shelves.",
          "Tapes packed shoulder to shoulder. Every spine label read the same: \"Chinatsu Kuramori.\"",
          "A hand lands on my shoulder. I turn. It's me, wearing the store uniform.",
          "I'm slotted into the empty gap. Exactly one tape wide.",
          "Deep in the shelves, someone says, \"Welcome.\"",
          "It was my voice.",
          "The thing being returned was me."
        ]
      },
      B: {
        id: "B",
        title: "Overdue",
        kind: "bad",
        hint: "Try hiding in the locker after closing and waiting until morning.",
        text: [
          "Even after the closing announcement, I stayed in the locker.",
          "Footsteps circle the sales floor. Patiently checking each shelf.",
          "Collector: \"Dear customer. This is a notice of your overdue status.\"",
          "The locker door opens quietly from outside.",
          "There was no face. Even if there were, I don't think I could remember it.",
          "Collector: \"I will extend your deadline once. Free of charge.\"",
          "A red line is drawn across my row in the ledger.",
          "The deadline moved. To tomorrow, 23:59.",
          "Tomorrow, and the day after, the same procedure waits.",
          "Overdue forever, I kept working at the store."
        ]
      },
      C: {
        id: "C",
        title: "Fast-Forward",
        kind: "bad",
        hint: "Play the untitled tape all the way to its final value, 04:44.",
        text: [
          "I played the tape to the end.",
          "04:44. The counter stops.",
          "The store on screen is exactly like this one now.",
          "The same shelves, the same fluorescent lights, the same overdue ledger.",
          "The booth curtain sways, only inside the screen.",
          "What's showing is my back.",
          "I'm facing the screen, yet my back is facing me.",
          "My back says: \"Fast-forward has ended.\"",
          "Inside the headphones, I'm laughing.",
          "The tape begins to rewind. I'm still stuck on fast-forward."
        ]
      },
      D: {
        id: "D",
        title: "Returned",
        kind: "normal",
        hint: "Find your sister's tape and put it back on the shelf.",
        text: [
          "I returned my sister's tape to Shelf Zero.",
          "I stamp it RETURNED. A small beep.",
          "When I leave, only my kei car is in the lot.",
          "Dawn is close. The sky is a faint gray.",
          "Life went on.",
          "The next week, I turned down the night shift. I had stopped thinking much about my sister.",
          "Months later, cleaning my room, I found an old rental receipt.",
          "Item: \"Return - one person.\" Dated seven years ago.",
          "I threw it away.",
          "The store was still there. So I could always go back and return it."
        ]
      },
      E: {
        id: "E",
        title: "Hand Delivery",
        kind: "normal",
        hint: "Talk to Midori, then try handing her the untitled tape.",
        text: [
          "I gave Midori the untitled tape.",
          "She took it with both hands.",
          "Midori: Thank you. ...Now I can see my boy.",
          "She walked to the return slot.",
          "She fed the tape in. Clunk.",
          "Her back began to fast-forward.",
          "An instant later, only the shelves and I were left on the sales floor.",
          "The store would open again tomorrow.",
          "In the parking lot, a boy was watching the store.",
          "Though no one said his name, I felt I knew his mother."
        ]
      },
      F: {
        id: "F",
        title: "Closing Time",
        kind: "bad",
        hint: "In the basement, try handing the manager over to the Collector.",
        text: [
          "I handed the manager over to the Collector.",
          "Manager: Ah, well. Nothing to be done.",
          "He shoved the ledger into my hands and went up the stairs.",
          "Collector: \"Then, for the successor. The key, and the ledger.\"",
          "I took the key. My hand moved on its own.",
          "The store remained.",
          "The fluorescent lights went out, then came back on.",
          "The next night, a new kid came for the shift.",
          "I said: \"Rewind the tapes before shelving. And don't answer the fourth ring.\"",
          "My voice was the manager's."
        ]
      },
      G: {
        id: "G",
        title: "Rewind",
        kind: "hidden",
        hint: "Look at the booth mirror while every spine label bears your name.",
        text: [
          "I looked in the mirror.",
          "Every spine label was my name.",
          "The counter numbers began running backward. 04:44, 23:45, 17:43, 0000.",
          "The lights came on one by one. And in that order, time went back.",
          "I came to myself standing in front of the store, still in uniform.",
          "My kei car in the lot. The mercury lamp. 23:00.",
          "The automatic doors open.",
          "Someone comes out.",
          "Akari: Chinatsu? You're late. Night shift from today, right?",
          "I nodded. This time, I was the one waiting."
        ]
      },
      H: {
        id: "H",
        title: "On Loan",
        kind: "true",
        hint: "On the third loop or later, with all seven slips and the shelf anomaly, carry your sister's tape out.",
        text: [
          "I won't erase my row in the ledger.",
          "Left in red. Today, 23:59.",
          "With my sister's tape, I climb out of the basement.",
          "Beyond the automatic doors, the parking lot was really there.",
          "Under the mercury lamp, the black wagon started its engine.",
          "Its window rolled down. From inside, my voice said: \"See you next week.\"",
          "I didn't answer.",
          "I check the tape in my pocket. Inside the case, it's turning, just a little.",
          "On loan. No deadline written.",
          "Behind me, the store lights went out. The town's deadline was pushed back a day. Only a day."
        ]
      }
    },

    endingRules: [
      { id: "H", requires: { flags: ["f_shelf"], flagsMin: { f_slips: 7 }, minLoop: 3 } },
      { id: "G", requires: { flags: ["f_mirror_name"], flagsMin: { f_tape: 2 } } },
      { id: "E", requires: { flags: ["f_gave_midori"] } },
      { id: "D", requires: { flags: ["f_sister_returned"] } },
      { id: "F", requires: { flags: ["f_manager_given"] } },
      { id: "C", requires: { flagsMin: { f_tape: 3 } } },
      { id: "C", requires: { minCorrosion: 5 } },
      { id: "B", requires: { flags: ["f_hide"] } },
      { id: "A", requires: {} }
    ],

    vignettes: [
      {
        id: "v_lamp",
        title: "Akari's Last Shift",
        unlock: { loopMin: 2 },
        unlockLabel: "2nd playthrough onward",
        text: [
          "On her last night shift, Akari didn't write her name in the log.",
          "Instead, she wrote \"sorry\" in small letters behind the return slot.",
          "It's still there. Faint, under the paint.",
          "Chinatsu hasn't noticed. Tonight, reaching into the slot, her fingertips brushed it and nothing more.",
          "Akari's locker is still empty. Inside hangs a uniform. Freshly laundered.",
          "Under the \"sorry\" behind the slot, one more line: \"Return it properly, okay?\""
        ]
      },
      {
        id: "v_midori",
        title: "Midori's Son",
        unlock: { endings: ["E"] },
        unlockLabel: "After collecting END-E",
        text: [
          "Last summer, Shota Kondo came to the store to return a tape.",
          "The tape had his own name recorded on it.",
          "He said, \"Please erase it.\" The manager took it, and entered him in the ledger.",
          "Not to erase him. As overdue.",
          "Every night since, Midori has come. So her son's name won't turn red.",
          "Midori never says her son's name. If she calls, he might answer.",
          "Shota's tape is still under the counter. The spine label says Midori."
        ]
      },
      {
        id: "v_manager",
        title: "The Manager's First Night",
        unlock: { endings: ["F"] },
        unlockLabel: "After collecting END-F",
        text: [
          "Omori Makoto became manager twenty-five years ago.",
          "Handing him the ledger, his predecessor said: \"You don't have to meet the deadline. Become the one who enforces it.\"",
          "That night, he wrote his own name in the ledger.",
          "\"Omori Makoto - No deadline\"",
          "The moment he wrote it, the row was blacked out.",
          "He hasn't aged since. Or rather, he only looks like he ages.",
          "Every night he adds a page to the ledger. Usually, someone else's rows.",
          "The last row still reads \"No deadline.\" No one knows how to erase it."
        ]
      },
      {
        id: "v_collector",
        title: "The Collector's Notebook",
        unlock: { endings: ["B"] },
        unlockLabel: "After collecting END-B",
        text: [
          "The Collector carries a notebook.",
          "Its pages hold every name in town, and every deadline.",
          "Every night he makes his rounds, one at a time. Polite. Salesmanlike.",
          "He has never hurried. The deadline always comes.",
          "Only one row has an empty deadline.",
          "\"Chinatsu Kuramori.\" The note says, \"On loan.\"",
          "Only that row's ink is fresh.",
          "The manager's name is in the notebook too. His deadline is still blank."
        ]
      },
      {
        id: "v_camera4",
        title: "Camera 4",
        unlock: { endings: ["C"] },
        unlockLabel: "After collecting END-C",
        text: [
          "Camera 4 never existed to begin with.",
          "The night seven years ago, someone needed to watch Akari go down into the basement.",
          "The manager added a camera. Three became four.",
          "Camera 4 shows what must never be shown.",
          "The Collector is one of them.",
          "That's why a rule was added to the notice: \"Do not look at Camera 4.\"",
          "Who installed it? The manager says he doesn't remember. He says Camera 4 was always there.",
          "No matter how often the footage is erased, by morning it's back.",
          "Anyone who looks at Camera 4 leaves a name behind. That's why everyone has forgotten theirs."
        ]
      },
      {
        id: "v_store",
        title: "How Return by Deadline Began",
        unlock: { loopMin: 3 },
        unlockLabel: "3rd playthrough onward",
        text: [
          "This store's predecessor was a rest stop on the mountain road.",
          "A hut where the village below left what it could not return.",
          "What was left stayed until its deadline came.",
          "What had no deadline stayed forever.",
          "It continued after the store was built.",
          "The video rental shop was a convenient excuse. So that a place to return things would exist in daily life.",
          "A town with nowhere left to return things eventually returns the whole store.",
          "That's why the store sits on the highway. So anyone can come return something, any time.",
          "Behind the store is a small shrine. No one cleans it, yet the flowers are fresh."
        ]
      }
    ],

    hints: {
      p1: [
        "The three numbers on the note are the counter's targets. Fast-forward increases it, rewind decreases it.",
        "Start from 17:43, then match 23:45 and 04:44 in order. If you overshoot, rewind.",
        "Match the last one, 04:44, and the tape ends. ...If you don't want it to end, stop before that."
      ],
      p2: [
        "There are seven slips, scattered across the sales floor, register, back room and manager's office.",
        "Match the ledger cards by number, name and phone. Six will agree.",
        "The last slip is Kondo. Member 187. The ledger's phone field is blacked out. The slip has the number handwritten."
      ],
      p3: [
        "The monitor in the back room only works after closing. Its date is one day off.",
        "Fast-forward to find 2:22 and 3:33. The notice says not to look at Camera 4. If you do, be ready.",
        "2:22 shows the figure in the aisle; 3:33 shows the basement door. Each raises f_cam."
      ],
      p4: [
        "Once you identify member 187, call it on the black phone. Answer on the third ring.",
        "The answering machine's voice is your own. It says the PIN is \"the usual date.\" Check the work log.",
        "The March 3 entry in the log says 0333. The keypad takes four digits. You can try as often as you like."
      ],
      endG: [
        "The mirror is in the viewing booth. An ordinary mirror does nothing.",
        "Find the shelf anomaly first. Every spine label becomes your name.",
        "Advance the tape twice or more, then look at the booth mirror in that state."
      ],
      endH: [
        "Three conditions: the shelf anomaly, seven slips, and the third loop or later.",
        "The third loop begins after you've collected two endings and start a shift again.",
        "Leave the store with your sister's tape. And don't erase your row in the ledger."
      ],
      midori: [
        "The same woman stands in the horror corner every night.",
        "Talk to her and she speaks of her son.",
        "If you carry the untitled tape, you can give it to her. But giving it is a point of no return."
      ],
      manager: [
        "After closing the register, the safe opens. Inside is the manager's office key.",
        "Read the ledger in the office, and look at the photo on the desk.",
        "Once you reach the basement, you can hand the manager over to the Collector. The store remains."
      ],
      hide: [
        "After closing, the place to hide is the locker in the back room.",
        "Hold your breath inside. Make no sound.",
        "Staying hidden all the way locks in the overdue ending. Even if you hide until morning, the store doesn't close."
      ]
    }
  };

  if (typeof module !== "undefined" && module.exports) module.exports = packs;
})(typeof globalThis !== "undefined" ? globalThis : this);
