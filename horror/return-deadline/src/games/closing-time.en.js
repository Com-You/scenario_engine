/*
 * Closing Time - game pack (en)
 * First-person horror set in a late-night convenience store. Data only; the logic lives in engine.js.
 *
 * Contract:
 * - UMD style. Registers into globalThis.RETURN_DEADLINE_GAME_PACKS["closing-time"].en
 * - ja and en share the same key set, the same IDs and the same array lengths, and every text is non-empty.
 * - Conditions and effects use only keys understood by engine.js.
 */
(function (root) {
  "use strict";

  var packs = (root.RETURN_DEADLINE_GAME_PACKS = root.RETURN_DEADLINE_GAME_PACKS || {});
  var game = (packs["closing-time"] = packs["closing-time"] || {});

  game.en = {
    meta: {
      title: "Closing Time",
      subtitle: "Please do not remember the customers' faces.",
      intro: [
        "A convenience store at midnight. Mart Tsubame, a too-bright box along the highway.",
        "Tonight is my first night shift. Saki Sakura, twenty. I need the money for tuition.",
        "At the end of the handover, the manager, Mr. Tsuzuki, said in a low voice, \"You don't need to look at the faces on the shelves.\"",
        "Before I could ask what he meant, he closed the office door.",
        "23:00. The automatic doors shut, and only the mercury lamp in the parking lot stays white.",
        "Beside the register, an old notice. Five rules.",
        "Do not look at the face of a customer on their third visit.",
        "I don't understand what that means. Not yet."
      ],
      rules: {
        posted: [
          "One. Do not look at the face of a customer on their third visit. The faces on the shelves are not theirs.",
          "Two. If a discard sticker's date is later than today, do not return that product to the floor.",
          "Three. Do not move before the version of you on the security monitor does.",
          "Four. The walk-in fridge in the back room is not opened from the outside. Only the after-hours you knows the code.",
          "Five. When you hear the closing rattle, do not turn around."
        ],
        cautions: [
          "If the in-store announcement calls your name, do not answer.",
          "Wipe the mirror before you look. Do not look into a mirror you have wiped.",
          "Do not count the change. It grows by whatever you count.",
          "Do not hand the coat customer an umbrella. If you must, close your eyes.",
          "Do not shine a light into the back of the fridge."
        ]
      },
      characters: {
        saki: { name: "Saki", full: "Saki Sakura", color: "#e7dcc6" },
        tsuzuki: { name: "Tsuzuki", full: "Seiichi Tsuzuki", color: "#b9a273" },
        customer: { name: "Coat Customer", full: "The Coat Customer", color: "#c9c4d6" },
        mina: { name: "Mina", full: "Mina", color: "#8fa99b" }
      },
      ui: {
        place: {
          parking: "Parking Lot",
          sales: "Sales Floor",
          register: "Register",
          backroom: "Back Room",
          fridge: "Walk-in Fridge",
          toilet: "Restroom",
          office: "Office"
        },
        time: {
          label: "Clock",
          open: "23:00 Shift start",
          closed: "After closing",
          deadline: "Dawn 04:44"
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
          map: "Map",
          back: "Back",
          close: "Close",
          next: "Next",
          hint: "Hint",
          retry: "Retry",
          title: "Title"
        },
        messages: {
          saved: "Saved.",
          loaded: "Loaded.",
          saveFailed: "Could not save.",
          autoSaved: "Autosaved.",
          itemAdded: "Obtained - {item}",
          itemFull: "You can't carry any more. Put something down first.",
          corrosionUp: "Something inside your chest turns rough.",
          corrosionDown: "Your breath comes back, just a little.",
          wrong: "...That's not it.",
          solved: "Something clicks into place.",
          endingNew: "Ending collected.",
          endingSeen: "This ending has already been collected.",
          vignetteNew: "A short side story has opened.",
          locked: "???",
          noSlot: "Empty slot.",
          overwrite: "Overwrite?",
          wrongPin: "Wrong code. You can try as many times as you like.",
          workDone: "Shift duties {done}/6",
          noItem: "You don't have that."
        }
      }
    },
    scenes: {
      parking: {
        id: "parking",
        title: "Parking Lot",
        place: "Under the mercury lamp",
        desc: [
          "A parking lot at midnight. The white lines are worn thin, and only the mercury lamp gives any color, a pale blue-white.",
          "Beside my little hatchback sits a black sedan. The engine is off, but the hood is warm.",
          "The sign reads MART TSUBAME. The windows are bright, yet there is no sign of anyone inside.",
          "Three commercial dumpsters by the trash area. Exactly one lid hangs open.",
          "Above the automatic doors, the red lamp of a security camera blinks on and off."
        ],
        descVariants: [
          {
            clockFrom: 1440,
            desc: [
              "The parking lot after closing time. The mercury lamp looks lower than before.",
              "The black sedan's window is cracked open. It is dark inside.",
              "Half of the word TSUBAME is gone from the sign.",
              "All three dumpster lids are open now.",
              "The camera's red lamp looked at me and came on."
            ]
          },
          {
            minCorrosion: 3,
            desc: [
              "Under the mercury lamp. The white lines feel like they go on forever.",
              "Every digit on the black sedan's plate looks the same.",
              "My back is reflected in the store window. Even though I'm facing this way.",
              "A clear plastic case is peeking out of one dumpster.",
              "The automatic doors keep opening and closing, just for me."
            ]
          }
        ],
        ambient: "A truck passes on the highway far away. The mercury lamp hums.",
        actions: ["clock_in", "inspect_car", "work_trash", "move_parking_sales"],
        exits: ["sales"]
      },
      sales: {
        id: "sales",
        title: "Sales Floor",
        place: "Between the shelves",
        desc: [
          "Neat shelves under the fluorescent lights. Rice balls, bread, magazines, household goods.",
          "A handwritten sign at the end of an aisle: \"Night rounds go as far as the mirror.\"",
          "A faint crackle from the ceiling speaker. No music is playing.",
          "Beyond the register counter, a four-way security monitor.",
          "Outside the automatic doors it is dark. Dark, and yet someone seems to be standing there."
        ],
        descVariants: [
          {
            clockFrom: 1440,
            desc: [
              "The sales floor after closing. Half the fluorescent lights are on.",
              "The goods on the shelves are arranged a little differently than before.",
              "I think I heard my name inside the crackle from the speaker.",
              "One of the four monitor feeds is showing static.",
              "Whatever is outside the doors is one step closer."
            ]
          },
          {
            minCorrosion: 3,
            desc: [
              "The lights go out behind me as I pass.",
              "The products seem to have faces. The rice balls. The bread.",
              "The announcement keeps repeating the same phrase: \"Welcome.\"",
              "On the monitor, I am turning around.",
              "Whatever was outside the doors is inside now."
            ]
          },
          {
            flagsMin: { f_face: 1 },
            desc: [
              "Where the coat customer stood, there is nothing. Only the coat, on the floor.",
              "Every face on the shelves is turned toward me.",
              "Through the film on a rice ball, something meets my eyes.",
              "The announcement says, \"Thank you for visiting us today.\"",
              "The automatic doors do not open."
            ]
          }
        ],
        ambient: "The hum of the fluorescent lights. Somewhere on the shelves, plastic film rustles.",
        actions: ["read_notice", "work_returns", "work_stock", "serve_coat_1", "serve_coat_2", "serve_coat_3", "read_shelf_face", "give_umbrella", "end_shift", "move_sales_parking", "move_sales_register", "move_sales_toilet"],
        exits: ["parking", "register", "toilet"]
      },
      register: {
        id: "register",
        title: "Register",
        place: "Behind the counter",
        desc: [
          "The register, the change tray, the barcode scanner.",
          "A black rotary phone. The dial feels strangely familiar under my finger.",
          "A small safe below the register. Someone's fingerprints on the dial.",
          "A radio beside it. It isn't plugged in.",
          "A long receipt hangs from the spike on the counter."
        ],
        descVariants: [
          {
            flags: ["f_match"],
            desc: [
              "The discard stickers I matched are lined up on the counter.",
              "The receiver of the black phone floats a little above its cradle.",
              "The receipt is longer than before. Item names I never bought.",
              "The safe dial has turned by one notch.",
              "A single breath of sound from the radio."
            ]
          },
          {
            minCorrosion: 4,
            desc: [
              "The counter looks longer than my arm.",
              "Every digit on the phone dial looks like a 4.",
              "The receipt reaches the floor and loops back into itself.",
              "Something knocks from inside the safe.",
              "The radio is off, yet a man's voice says, \"We're closed.\""
            ]
          }
        ],
        ambient: "The red light of the scanner slides across the counter with nobody holding it.",
        actions: ["work_register", "work_phone", "move_register_sales", "move_register_backroom"],
        exits: ["sales", "backroom"]
      },
      backroom: {
        id: "backroom",
        title: "Back Room",
        place: "Before the cardboard",
        desc: [
          "Cardboard boxes, the discard bin, the heavy door to the walk-in fridge.",
          "A four-way monitor on the wall. Cameras one through four.",
          "A stack of printed discard stickers on a shelf.",
          "A keypad beside the fridge door. The digits glow faintly.",
          "The office door at the far end. Through its glass, a desk lamp is lit."
        ],
        descVariants: [
          {
            flagsMin: { f_tape: 1 },
            desc: [
              "One of the monitor feeds is frozen on a single image.",
              "In that image, I am still standing where I was before.",
              "The stickers in the discard bin now show a newer date.",
              "One key on the fridge keypad lights and fades.",
              "A can is set down somewhere beyond the office door."
            ]
          },
          {
            flags: ["f_fridge"],
            desc: [
              "The fridge door looks half transparent. The other side is dark.",
              "All four monitor feeds show the same image now. My back.",
              "A cold draft comes out of the discard bin.",
              "The keypad display has reset to 0000.",
              "The office door is open. Who opened it?"
            ]
          }
        ],
        ambient: "The fridge compressor grumbles low. The monitor whines.",
        actions: ["work_discard", "watch_camera", "read_stickers", "match_stickers", "open_fridge", "hide_backroom", "move_backroom_register", "move_backroom_fridge", "move_backroom_office"],
        exits: ["register", "fridge", "office"]
      },
      fridge: {
        id: "fridge",
        title: "Walk-in Fridge",
        place: "Inside the cold",
        desc: [
          "A commercial walk-in fridge. Milk, sandwiches, pickles, white bags on the shelves.",
          "My breath is white. Sound dies here, as if swallowed.",
          "The aisle runs deeper, dark past where the light reaches.",
          "Wet footprints on the floor. A little smaller than my shoe size.",
          "A uniform sleeve hangs from the furthest shelf."
        ],
        descVariants: [
          {
            minCorrosion: 3,
            desc: [
              "There are more shelves in the fridge than before.",
              "Behind a milk carton, someone's eye.",
              "The dark at the far end has come a little closer.",
              "The footprints continue behind me now.",
              "The uniform sleeve sways in time with my own."
            ]
          }
        ],
        ambient: "The compressor groans. The shelves creak.",
        actions: ["peer_dark", "talk_mina", "move_fridge_backroom"],
        exits: ["backroom"]
      },
      toilet: {
        id: "toilet",
        title: "Restroom",
        place: "Before the mirror",
        desc: [
          "One white fluorescent tube. A sink, a mirror, an empty towel rail.",
          "A cleaning cloth on the edge of the mirror. It is dry.",
          "Signs on the stall doors: OCCUPIED and VACANT.",
          "An old flip phone on the floor. Still on its charger, screen glowing.",
          "The vent fan turns slowly overhead."
        ],
        descVariants: [
          {
            flagsMin: { f_tape: 2 },
            desc: [
              "Before the mirror. The fog is gone.",
              "My reflection is still standing in the doorway. I am standing here.",
              "A wet towel hangs on the rail now.",
              "Both stall signs read OCCUPIED.",
              "On the phone screen, a picture of my back."
            ]
          }
        ],
        ambient: "A drop of water falls. The vent fan hums.",
        actions: ["mirror_deep", "move_toilet_sales"],
        exits: ["sales"]
      },
      office: {
        id: "office",
        title: "Office",
        place: "Before the desk",
        desc: [
          "A desk, an ashtray, a mountain of paperwork. No windows.",
          "A labor-cost chart and an old shift roster on the wall.",
          "Two cans of coffee on the desk. One of them is warm.",
          "The phone handset. Its answering-machine light blinks on and off.",
          "Every cigarette butt in the ashtray is broken to the same length."
        ],
        descVariants: [
          {
            flags: ["f_diary"],
            desc: [
              "The duty log lies open on the desk.",
              "My name has grown to three lines on the roster.",
              "There are three cans of coffee now.",
              "The answering-machine light is stuck on.",
              "The cigarette butts in the ashtray point at me."
            ]
          },
          {
            minCorrosion: 4,
            desc: [
              "The office walls are getting narrower.",
              "Every number on the roster is a 4.",
              "The coffee in the can reflects me like a mirror.",
              "I can hear my own breathing from the answering machine.",
              "The cigarette butts have grown longer without breaking."
            ]
          }
        ],
        ambient: "The fridge's hum comes through the wall. The handset clicks now and then.",
        actions: ["read_logbook", "read_roster", "talk_tsuzuki", "give_manager", "coffee", "move_office_backroom"],
        exits: ["backroom"]
      }
    },
    actions: {
      clock_in: {
        id: "clock_in",
        label: "Clock in",
        scene: "parking",
        goto: "sales",
        oneTime: true,
        consume: false,
        text: [
          "I punch the time clock. The stamp reads INVENTORY, for some reason.",
          "The side door beside the automatic doors opens by itself.",
          "The air inside is a little colder than outside.",
          "\"Welcome,\" says the announcement. There is nobody here.",
          "I take a deep breath and step onto the floor."
        ]
      },
      inspect_car: {
        id: "inspect_car",
        label: "Look at the black sedan",
        scene: "parking",
        oneTime: true,
        consume: false,
        effects: { addItems: ["Customer's Umbrella"] },
        text: [
          "I approach the black sedan. Its window is open by a finger's width.",
          "Nobody in the driver's seat. Only the cushion, sunken in someone's shape.",
          "A clear vinyl umbrella on the passenger seat. The store's price tag is still on the handle.",
          "The tag is dated today. Why would something for sale be out here?",
          "When I pick it up, the umbrella is wet. It isn't raining.",
          "I take the umbrella and step away from the car."
        ]
      },
      work_trash: {
        id: "work_trash",
        label: "Take out the trash",
        scene: "parking",
        oneTime: true,
        consume: true,
        effects: { work: "trash" },
        text: [
          "I lift two trash bags. They are light. Far too light.",
          "A clear plastic case pokes from one bag's mouth. It is empty.",
          "I close the dumpster lid. It's still open.",
          "Something scratches from inside the third bin.",
          "I walk back toward the store, bags still in hand.",
          "Behind me, a lid opens."
        ]
      },
      move_parking_sales: {
        id: "move_parking_sales",
        label: "Go inside",
        scene: "parking",
        goto: "sales",
        consume: false,
        text: [
          "The automatic doors open, but only for me.",
          "Once I'm inside, the outside sounds fall far away."
        ]
      },
      read_notice: {
        id: "read_notice",
        label: "Read the notice",
        scene: "sales",
        consume: false,
        text: [
          "The notice by the register. Five rules. The paper is yellow and curling at the corners.",
          "One. Do not look at the face of a customer on their third visit.",
          "Two. If a discard sticker's date is later than today, do not return the product to the floor.",
          "Three. Do not move before the version of you on the security monitor does.",
          "Four. The fridge is not opened from outside. Five. Do not turn around at the closing rattle.",
          "At the bottom, in pencil: \"the night people come even when nobody calls them.\"",
          "The handwriting looks a little like mine."
        ]
      },
      work_returns: {
        id: "work_returns",
        label: "Process a return",
        scene: "sales",
        oneTime: true,
        consume: true,
        effects: { work: "returns" },
        text: [
          "Returns processing. A single item in the basket.",
          "No receipt. The item is still cold.",
          "I scan the barcode. It beeps, but no product name appears.",
          "Instead, a customer name appears. Mine.",
          "I return the return. When I press the button, the basket is empty.",
          "At the bottom of the basket, a wet mark. The shape of my hand."
        ]
      },
      work_stock: {
        id: "work_stock",
        label: "Stock the shelves",
        scene: "sales",
        oneTime: true,
        consume: true,
        effects: { work: "stock" },
        text: [
          "I stock the shelves. Rice balls, bread, magazines.",
          "The same spots empty out as soon as I fill them.",
          "The third time I return to the same shelf, the products are facing me.",
          "My eyes are reflected in the film of a rice ball.",
          "I let go. The product turns itself back around.",
          "From the back room, a voice counts the shelves: \"One, two, three...\""
        ]
      },
      serve_coat_1: {
        id: "serve_coat_1",
        label: "Serve the coat customer (first visit)",
        scene: "sales",
        oneTime: true,
        consume: false,
        requires: { notFlags: ["f_visit"] },
        effects: { addFlags: { f_visit: 1 } },
        text: [
          "The automatic doors open. A person in a long coat is standing there.",
          "The face is deep in the hood. Only the voice comes out, polite: \"Do you still have it?\"",
          "I couldn't ask what. \"...I'm sorry, what are you looking for?\"",
          "\"Do you still have it?\" The same voice.",
          "I pointed at the shelves. The customer walked slowly toward them without touching a thing.",
          "After a while, the doors close. Nothing was purchased. Nothing made a sound."
        ]
      },
      serve_coat_2: {
        id: "serve_coat_2",
        label: "Serve the coat customer (second visit)",
        scene: "sales",
        oneTime: true,
        consume: false,
        requires: { flagsMin: { f_visit: 1 } },
        effects: { addFlags: { f_visit: 1 } },
        text: [
          "The doors again. The same coat. The same way of standing.",
          "\"Do you still have it?\"",
          "The hem of the coat is wet. It isn't raining outside.",
          "When I reach for the register, the customer raises a hand. The palm is white.",
          "\"Do you still have it?\" For the third time.",
          "Before I can answer, the customer vanishes into the shelves. Not the body, just the light, dragging a brief band behind it.",
          "The register history stays at zero."
        ]
      },
      serve_coat_3: {
        id: "serve_coat_3",
        label: "Serve the coat customer (third visit)",
        scene: "sales",
        oneTime: true,
        consume: false,
        requires: { flagsMin: { f_visit: 2 } },
        effects: { addFlags: { f_visit: 1 }, setFlags: { f_face: true } },
        text: [
          "The automatic doors, a third time. The coat customer.",
          "\"Do you still have it?\"",
          "The hood lifts, just slightly.",
          "There was a face. But it was not a face.",
          "Rice-ball film. Bread expiry labels. A magazine cover. All arranged in the shape of a face.",
          "\"You do,\" says the customer. In my voice.",
          "Every product on the shelves turns toward me at once.",
          "I close my eyes. Even with them closed, I can still see the face."
        ]
      },
      read_shelf_face: {
        id: "read_shelf_face",
        label: "Look at the shelf faces",
        scene: "sales",
        oneTime: true,
        consume: false,
        requires: { flags: ["f_face"] },
        effects: { corrosion: 1 },
        text: [
          "I stand before the shelves.",
          "Every product has a face. Faces I know. Regulars, the delivery man, Mr. Tsuzuki.",
          "On the front shelf, my own face.",
          "The same face, three, four times. All of them with their eyes open.",
          "Further back, an empty space. Exactly one product wide.",
          "I step away. All of my faces close their eyes at once."
        ]
      },
      give_umbrella: {
        id: "give_umbrella",
        label: "Hand the umbrella to the coat customer",
        scene: "sales",
        oneTime: true,
        consume: false,
        requires: { items: ["Customer's Umbrella"] },
        effects: { setFlags: { f_gave_midori: true }, removeItems: ["Customer's Umbrella"] },
        text: [
          "The coat customer stands before the automatic doors.",
          "I hold out the umbrella, handle first.",
          "Close your eyes when you hand it over. That was what the notice said.",
          "I close my eyes. Cold fingers take the umbrella from my palm.",
          "\"Thank you,\" says the customer. A little lower than my voice.",
          "I open my eyes. Nobody is there. A coat lies on the floor.",
          "My umbrella is in the stand. I never brought an umbrella like that."
        ]
      },
      end_shift: {
        id: "end_shift",
        label: "End the shift",
        scene: "sales",
        consume: false,
        requires: { workDoneMin: 6, clockFrom: 1440 },
        effects: { time: 1440 },
        text: [
          "I check the clock. It's time to go.",
          "I turn off the lights one by one.",
          "Before the last one goes out, I step through the automatic doors.",
          "The doors rattle as they close.",
          "I don't turn around. The notice told me not to.",
          "Behind me, the night makes a sound like ending."
        ]
      },
      move_sales_parking: {
        id: "move_sales_parking",
        label: "To the parking lot",
        scene: "sales",
        goto: "parking",
        consume: false,
        text: [
          "Out through the automatic doors, into the lot.",
          "The mercury lamp is white, as if it had been waiting for me."
        ]
      },
      move_sales_register: {
        id: "move_sales_register",
        label: "To the register",
        scene: "sales",
        goto: "register",
        consume: false,
        text: [
          "Over to the register counter.",
          "The red scanner light crosses my fingertips."
        ]
      },
      move_sales_toilet: {
        id: "move_sales_toilet",
        label: "To the restroom",
        scene: "sales",
        goto: "toilet",
        consume: false,
        text: [
          "I open the restroom door.",
          "White light falls on the floor in a square."
        ]
      },
      work_register: {
        id: "work_register",
        label: "Close out the register",
        scene: "register",
        oneTime: true,
        consume: true,
        effects: { work: "register", addItems: ["Office Key"] },
        text: [
          "I close the register and count the take. Far more than expected.",
          "A convenience store at midnight shouldn't sell this much.",
          "On a ten-yen coin in the change tray, a year I've never seen.",
          "I turn the safe dial. The combination comes from working backward from the change.",
          "Inside, a key. A wooden tag reads OFFICE.",
          "Tsuzuki: Good work. Hold on to the office key for me."
        ]
      },
      work_phone: {
        id: "work_phone",
        label: "Answer the phone",
        scene: "register",
        oneTime: true,
        consume: true,
        effects: { work: "phone" },
        text: [
          "The black phone rings. One. Two.",
          "On the third ring I pick up.",
          "Saki: Mart Tsubame, how can I help?",
          "The other end is silent. A faraway sound, like sand.",
          "Saki: ...Hello?",
          "It clicks off. Right after, the handset in the back room starts ringing.",
          "I don't answer. Not on the fourth ring."
        ]
      },
      move_register_sales: {
        id: "move_register_sales",
        label: "To the sales floor",
        scene: "register",
        goto: "sales",
        consume: false,
        text: [
          "Back to the sales floor.",
          "The crackle from the speaker is closer now."
        ]
      },
      move_register_backroom: {
        id: "move_register_backroom",
        label: "To the back room",
        scene: "register",
        goto: "backroom",
        consume: false,
        text: [
          "I duck through the curtain behind the register.",
          "The back room is a little colder."
        ]
      },
      work_discard: {
        id: "work_discard",
        label: "Process the discards",
        scene: "backroom",
        oneTime: true,
        consume: true,
        effects: { work: "discard" },
        text: [
          "Discard duty. Unsold stock into the bag, sticker on top.",
          "The dates printed on the stickers are tomorrow. The day after.",
          "Some are next month. On products that were never even put out.",
          "At the bottom of the bag, my hand meets a palm. Cold.",
          "I peel one sticker off and tuck it into my pocket.",
          "The discard bin lid pushes up from inside. I lean my weight on it until it shuts."
        ]
      },
      watch_camera: {
        id: "watch_camera",
        label: "Operate the security monitor",
        scene: "backroom",
        consume: true,
        puzzle: "p1",
        effects: { addFlags: { f_tape: 1 } },
        text: [
          "I stand before the four-way monitor.",
          "Camera one is the lot. Two is the register. Three is the floor. Four is... not showing.",
          "The timestamp in the corner is today's date. But the seconds lag behind.",
          "Fast-forward and rewind buttons. I line the counter up.",
          "I already know where to line it up. 02:22, 03:33, 04:44."
        ]
      },
      read_stickers: {
        id: "read_stickers",
        label: "Gather the discard stickers",
        scene: "backroom",
        oneTime: true,
        consume: false,
        effects: { addItems: ["Discard Sticker Bundle"] },
        text: [
          "A bundle of stickers is stuck to the rim of the discard bin.",
          "I peel them off one by one. Every printed date is later than today.",
          "Only four are legible: 04/04, 04/04, 04/05, 04/06.",
          "At the bottom, one more with a date I can't read. The ink has bled.",
          "I gather the bundle into my pocket. It is cold.",
          "From inside the bin, the sound of stickers being peeled comes back at me."
        ]
      },
      match_stickers: {
        id: "match_stickers",
        label: "Cross-check with the product ledger",
        scene: "backroom",
        oneTime: true,
        consume: false,
        requires: { items: ["Discard Sticker Bundle"] },
        puzzle: "p2",
        effects: { setFlags: { f_match: true } },
        text: [
          "I lay the stickers on the counter and bring the old ledger from the shelf.",
          "The headings say MEMBER and PHONE. The contents have been overwritten with product names and expiry dates.",
          "Three of the stickers match the ledger exactly.",
          "On the last one, the expiry field in the ledger is blacked out.",
          "I squint at the smudged date on the sticker.",
          "Saki: ...This isn't today. This day hasn't come yet."
        ]
      },
      open_fridge: {
        id: "open_fridge",
        label: "Use the fridge keypad",
        scene: "backroom",
        oneTime: true,
        consume: false,
        requires: { flags: ["f_match"] },
        puzzle: "p3",
        effects: { setFlags: { f_fridge: true } },
        text: [
          "A keypad beside the fridge door. Four digits.",
          "The display reads 0000. When I reach out, one digit lights up on its own.",
          "I remember the fourth rule on the notice. Only the after-hours me knows the code.",
          "I press four digits."
        ]
      },
      hide_backroom: {
        id: "hide_backroom",
        label: "Hide in the locker",
        scene: "backroom",
        oneTime: true,
        consume: false,
        requires: { clockFrom: 1440 },
        effects: { setFlags: { f_hide: true } },
        text: [
          "I fold myself into the locker in the back room.",
          "I hug my knees so I won't knock over the cleaning bucket.",
          "Footsteps approach. The floor is stepped on politely, evenly.",
          "\"Customer,\" a voice says. It is not my voice.",
          "The footsteps stop right in front of the locker.",
          "I hold my breath."
        ]
      },
      move_backroom_register: {
        id: "move_backroom_register",
        label: "To the register",
        scene: "backroom",
        goto: "register",
        consume: false,
        text: [
          "Back to the register.",
          "The black phone's receiver was floating, just a little."
        ]
      },
      move_backroom_fridge: {
        id: "move_backroom_fridge",
        label: "To the fridge",
        scene: "backroom",
        goto: "fridge",
        consume: false,
        requires: { flags: ["f_fridge"] },
        text: [
          "I open the fridge door.",
          "Cold air wraps around my ankles."
        ]
      },
      move_backroom_office: {
        id: "move_backroom_office",
        label: "To the office",
        scene: "backroom",
        goto: "office",
        consume: false,
        requires: { items: ["Office Key"] },
        text: [
          "I unlock the office door.",
          "Canned coffee and stale cigarette smoke."
        ]
      },
      peer_dark: {
        id: "peer_dark",
        label: "Look into the back of the fridge",
        scene: "fridge",
        consume: true,
        effects: { corrosion: 1 },
        text: [
          "I strain my eyes into the back of the fridge.",
          "The light doesn't reach. And yet I can feel how far it goes.",
          "The shelves pull away as much as I step forward.",
          "My breath is white. The white drifts deeper, as if inhaled.",
          "Saki: ...Is someone there?",
          "Instead of an answer, my own white breath comes back.",
          "Slightly more of it than I let out."
        ]
      },
      talk_mina: {
        id: "talk_mina",
        label: "Speak to the girl at the back",
        scene: "fridge",
        oneTime: true,
        consume: false,
        effects: { setFlags: { f_mina: true } },
        text: [
          "A girl sits before the furthest shelf. A uniform. The same as mine.",
          "Mina: Hey. What's your name?",
          "I almost answer and clap a hand over my mouth. The notice said not to answer to my name.",
          "Mina: Oh. You're not answering. That's good.",
          "Mina: My name isn't anywhere anymore. I put it out on the shelves.",
          "The girl smiles. A small price tag sways where her face should be.",
          "Mina: There's nothing beyond the fridge. There's just more."
        ]
      },
      move_fridge_backroom: {
        id: "move_fridge_backroom",
        label: "Back to the back room",
        scene: "fridge",
        goto: "backroom",
        consume: false,
        text: [
          "I step out of the fridge.",
          "The cold air follows at my back."
        ]
      },
      mirror_deep: {
        id: "mirror_deep",
        label: "Look in the mirror",
        scene: "toilet",
        oneTime: true,
        consume: false,
        requires: { flagsMin: { f_tape: 2 } },
        effects: { setFlags: { f_mirror_name: true } },
        text: [
          "I stand before the mirror.",
          "One of the fluorescent tubes goes out behind me.",
          "My reflection is taking off its name tag. The tag bears my name.",
          "In the mirror, the store beyond is full of names displayed like merchandise. Mine is at the very front. The price tag is dated today.",
          "My reflection holds the name tag out to me.",
          "I take it. It is cold.",
          "On the back, in small letters: RECEIVED.",
          "What gets returned isn't a name. I will not return my name.",
          "My reflection looks relieved."
        ]
      },
      move_toilet_sales: {
        id: "move_toilet_sales",
        label: "To the sales floor",
        scene: "toilet",
        goto: "sales",
        consume: false,
        text: [
          "I wash my hands and head back to the floor.",
          "I managed not to look at the mirror."
        ]
      },
      read_logbook: {
        id: "read_logbook",
        label: "Read the duty log",
        scene: "office",
        oneTime: true,
        consume: false,
        effects: { setFlags: { f_diary: true } },
        text: [
          "The duty log on the desk. Pages and pages in the manager's hand.",
          "Sales, customers, weather. The same day, written over and over.",
          "April fourth: \"Reset fridge code to 0404. Don't forget.\"",
          "The next day is April fourth again: \"Fridge, 0404.\"",
          "April fourth goes on for pages.",
          "On the last page, one line in a different hand: \"Please do not return it. Not like me.\"",
          "The handwriting looks like mine."
        ]
      },
      read_roster: {
        id: "read_roster",
        label: "Read the shift roster",
        scene: "office",
        consume: false,
        effects: { setFlags: { f_roster: true } },
        text: [
          "The roster on the wall. Torn papers pinned over one another.",
          "In the name column, my name appears many times. Saki Sakura, Saki Sakura, Saki Sakura.",
          "Three on the same day. Every shift from 23:00 to 04:44.",
          "Mr. Tsuzuki's name is only on the oldest page. His end time is blank.",
          "On the bottom sheet, in pencil: \"There is no fourth time.\"",
          "Saki: ...Fourth time at what?"
        ]
      },
      talk_tsuzuki: {
        id: "talk_tsuzuki",
        label: "Talk to Mr. Tsuzuki",
        scene: "office",
        oneTime: true,
        consume: false,
        text: [
          "Mr. Tsuzuki sits in his chair and doesn't look at me.",
          "Tsuzuki: Did you see the faces on the shelves?",
          "Saki: ...I did. What are they?",
          "Tsuzuki: Customers. On their third visit.",
          "Tsuzuki: This store is that kind of place. For people who need somewhere to return things.",
          "Saki: What am I supposed to return?",
          "Tsuzuki: Not you. Your name is what gets returned.",
          "Mr. Tsuzuki sets down his can of coffee. The pull tab is already open."
        ]
      },
      give_manager: {
        id: "give_manager",
        label: "Hand Mr. Tsuzuki over to the customer",
        scene: "office",
        oneTime: true,
        consume: false,
        requires: { flags: ["f_roster", "f_face"] },
        effects: { setFlags: { f_manager_given: true } },
        text: [
          "The coat customer stands outside the office door.",
          "Mr. Tsuzuki turns and looks at me for the first time.",
          "Tsuzuki: ...Ah. Is it that time already?",
          "Saki: I'm sorry. I don't want to return my name.",
          "Mr. Tsuzuki is quiet for a moment, then smiles. \"That's all right. I'll go instead.\"",
          "The merchandise on the customer's face flares all at once.",
          "Mr. Tsuzuki takes one step toward the customer.",
          "The door closes. Only the can of coffee is left in the office.",
          "It's warm. Warmer than before."
        ]
      },
      coffee: {
        id: "coffee",
        label: "Drink the canned coffee",
        scene: "office",
        oneTime: true,
        consume: false,
        effects: { corrosion: -1 },
        text: [
          "I open one can of coffee from the desk.",
          "It's warm. Just the right weight in my hand.",
          "I take a sip. Sweet.",
          "An empty can appears on the desk. I haven't finished mine."
        ]
      },
      move_office_backroom: {
        id: "move_office_backroom",
        label: "To the back room",
        scene: "office",
        goto: "backroom",
        consume: false,
        text: [
          "I leave the office.",
          "I turn the key twice behind me."
        ]
      }
    },
    puzzles: {
      p1: {
        id: "p1",
        kind: "tape",
        title: "Fast-forwarding the security camera",
        memo: [
          "An old note is taped under the monitor.",
          "\"02:22 -- the other one appears\"",
          "\"03:33 -- the fridge door opens\"",
          "\"04:44 -- everything ends\"",
          "On the back of the note, one more line: \"Don't move before you do.\""
        ],
        targets: ["02:22", "03:33", "04:44"],
        controls: { fastForward: "Fast-forward", rewind: "Rewind" },
        success: {
          "02:22": [
            "The counter reads 02:22.",
            "Camera two, the register. I am standing there.",
            "On screen, I turn a beat late. I've already turned.",
            "The me on screen looks at me. Through the camera.",
            "My arm moves before my arm does. I move the way it moved.",
            "The footage starts playing again."
          ],
          "03:33": [
            "03:33.",
            "Camera four. On a screen that shouldn't show anything, the fridge door.",
            "The door opens from the inside.",
            "Nobody is pushing it.",
            "White breath spills out. The monitor audio is muted, yet I can hear the breathing.",
            "It is my breath. Exactly as many breaths as I am taking now."
          ],
          "04:44": [
            "04:44.",
            "The counter stops.",
            "The timestamp on the monitor has stopped too.",
            "All four feeds show the same image now. My back.",
            "My back says, \"Good work tonight.\"",
            "The screen crumbles into static."
          ]
        },
        fail: [
          "The counter stops in the wrong place.",
          "Something on the screen feels like it's watching me.",
          "Fast-forward or rewind, and line it up again."
        ],
        complete: [
          "Three times, three images.",
          "The counter stays at 04:44, unmoving.",
          "I decide not to watch it again."
        ]
      },
      p2: {
        id: "p2",
        kind: "ledger",
        title: "Matching the discard dates",
        hint: "Match the ledger's expiry column against the sticker dates. Find the product whose expiry can't be read.",
        slips: [
          { no: 1, member: "0148", name: "Salmon rice ball", phone: "04/04", title: "Rice ball", date: "04/04", memo: "New-release shelf" },
          { no: 2, member: "0187", name: "Egg sandwich", phone: "04/04", title: "Sandwich", date: "04/04", memo: "Wagon by the register" },
          { no: 3, member: "0210", name: "Milk", phone: "04/05", title: "Milk", date: "04/05", memo: "In front of the fridge" },
          { no: 4, member: "0333", name: "Pudding", phone: "04/06", title: "Pudding", date: "04/06", memo: "Bottom of the discard bin" }
        ],
        ledgerCards: [
          { member: "0148", name: "Salmon rice ball", phone: "04/04", address: "Shelf A-1", status: "Normal", note: "(none)" },
          { member: "0187", name: "Egg sandwich", phone: "-", address: "Shelf A-3", status: "Black", note: "The expiry field is blacked out" },
          { member: "0210", name: "Milk", phone: "04/05", address: "Cold shelf B-2", status: "Normal", note: "(none)" },
          { member: "0333", name: "Pudding", phone: "04/06", address: "Cold shelf B-4", status: "Normal", note: "(none)" },
          { member: "0051", name: "Bread", phone: "04/07", address: "Shelf C-1", status: "Normal", note: "(none)" },
          { member: "0092", name: "Cup noodles", phone: "04/09", address: "Shelf D-2", status: "Normal", note: "Overdue 2" },
          { member: "0256", name: "Batteries", phone: "05/01", address: "Shelf E-3", status: "Normal", note: "(none)" },
          { member: "0301", name: "Magazine", phone: "05/02", address: "Shelf F-1", status: "Normal", note: "(none)" }
        ],
        answer: "0187",
        identify: [
          "I lay the four stickers over the ledger cards.",
          "Three match on both product name and expiry.",
          "The last one. Egg sandwich. The sticker says 04/04.",
          "The expiry field for the same product in the ledger is blacked out.",
          "It isn't only ink. The paper is dented. Something written and erased many times.",
          "Saki: ...This date hasn't happened yet. Today isn't April fourth.",
          "Under the sticker, another sticker. They were layered. The older date is seven years back.",
          "Saki: Has this sandwich been here since seven years ago...?"
        ],
        wrong: [
          "The product you picked matches its sticker and expiry.",
          "...Look again for the product whose expiry in the ledger can't be read."
        ]
      },
      p3: {
        id: "p3",
        kind: "pin",
        title: "Fridge code",
        keypad: {
          prompt: [
            "A four-digit code.",
            "Above the keys, in small print: \"The code is a date.\""
          ],
          code: "0404",
          hints: [
            "The log in the office mentions the code.",
            "The date in the log was the same day, over and over.",
            "April fourth. As digits, 0404."
          ],
          correct: [
            "0, 4, 0, 4.",
            "Beep, beep, beep, beep.",
            "A pause, then a heavy click.",
            "The fridge door opens by itself.",
            "Cold air rises from the floor.",
            "Saki: ...It's open."
          ],
          wrong: [
            "A low error tone. A red lamp flashes once.",
            "...Wrong. But it costs no time. Try again."
          ],
          after: [
            "Inside the door, another sticker: \"Change the code weekly. Record every change in the log.\"",
            "Only the April fourth line is left in the log."
          ]
        }
      }
    },
    endings: {
      A: {
        id: "A",
        title: "Clocked Out",
        kind: "bad",
        hint: "Finish every duty and end the night shift as usual.",
        text: [
          "The shift is over.",
          "I kill the lights on the floor and step out through the automatic doors.",
          "The doors rattle shut behind me.",
          "I don't turn around. The notice told me not to.",
          "The lot is dark. I can see my little car.",
          "I turn the key. The engine won't catch.",
          "In the rearview mirror, the store lights are glowing.",
          "Inside that light, shelves. Shelves going on and on.",
          "Someone is sitting in the passenger seat. In a uniform.",
          "The face is mine.",
          "\"Good work tonight,\" I say.",
          "It was me who got returned."
        ]
      },
      B: {
        id: "B",
        title: "Locked In",
        kind: "bad",
        hint: "After closing, hide in the locker and wait out the night.",
        text: [
          "I hold my breath inside the locker.",
          "Footsteps circle the back room. Polite steps, checking one shelf at a time.",
          "\"Customer,\" says a voice.",
          "The locker door opens quietly from outside.",
          "There is no face. I don't think a face would be something I could remember.",
          "\"This is a reminder about your overdue item. I can extend the deadline once, free of charge.\"",
          "A red line is drawn through my row. In some ledger, somewhere.",
          "The deadline is extended. To 04:44 tomorrow.",
          "Tomorrow and the day after, the same procedure waits.",
          "Overdue forever, I kept working at the store."
        ]
      },
      C: {
        id: "C",
        title: "Fast Forward",
        kind: "bad",
        hint: "Fast-forward the security monitor all the way to 04:44.",
        text: [
          "I fast-forward the monitor to the end.",
          "04:44. The counter stops.",
          "All four feeds now match the sales floor as it is.",
          "The same shelves, the same lights, the same notice.",
          "The me on the monitor is facing this way.",
          "I am facing the monitor, and yet the me inside was facing me.",
          "The me inside says, \"The fast-forward is finished.\"",
          "The screen turns to static.",
          "Out of the static, in my voice: \"Good work tonight.\"",
          "I was still being fast-forwarded."
        ]
      },
      E: {
        id: "E",
        title: "Handed Over",
        kind: "normal",
        hint: "Give the umbrella you found in the parking lot to the coat customer.",
        text: [
          "I hand over the umbrella. Eyes closed.",
          "Cold fingers in my palm.",
          "\"Thank you,\" says the customer. In a low voice.",
          "When I open my eyes, nobody is there. A coat lies on the floor.",
          "My umbrella is in the stand. I never brought an umbrella like that.",
          "The register history is still zero.",
          "Morning comes. I clock out as usual and walk to the lot.",
          "The black sedan is gone.",
          "The TSUBAME on the sign looks a little more whole than before.",
          "At home, I open the umbrella.",
          "The smell of the coat comes out.",
          "I close it and never open it again."
        ]
      },
      F: {
        id: "F",
        title: "The Handover",
        kind: "bad",
        hint: "Hear Tsuzuki out in the office, then hand him to the coat customer.",
        text: [
          "I handed Mr. Tsuzuki over to the customer.",
          "Tsuzuki: Ah. Is it that time already?",
          "He pressed the roster into my hands and walked out the door.",
          "The merchandise on the customer's face vanished all at once.",
          "In the quiet office, I opened the roster.",
          "At the top, my name. The end-time column is blank.",
          "The next night, a new kid came in for the shift.",
          "I said, \"You don't need to look at the faces on the shelves.\"",
          "The voice was Mr. Tsuzuki's.",
          "The store opens again tomorrow."
        ]
      },
      G: {
        id: "G",
        title: "Received",
        kind: "true",
        hint: "Advance the security monitor at least twice, then look in the restroom mirror.",
        text: [
          "I stand before the mirror.",
          "My name tag is handed to me by my reflection.",
          "It is cold. On the back, in small letters: RECEIVED.",
          "The sales floor shows in the mirror. Names displayed like merchandise.",
          "Mine at the very front. The price tag is dated today.",
          "I peel the tag off. The name doesn't vanish from the shelf.",
          "It stays, but it has no price anymore.",
          "My reflection nods.",
          "Back in the back room, the monitor is static. The fridge door won't open again.",
          "Out through the automatic doors. The lot. The mercury lamp. The black sedan is gone.",
          "The sky is a faint gray. Morning is close.",
          "I hold the name tag in my pocket. The name is still mine.",
          "The store lights fall behind me.",
          "Someone's deadline was extended by a day. Just extended."
        ]
      }
    },
    endingRules: [
      { id: "G", requires: { flags: ["f_mirror_name"], flagsMin: { f_tape: 2 } } },
      { id: "E", requires: { flags: ["f_gave_midori"] } },
      { id: "F", requires: { flags: ["f_manager_given"] } },
      { id: "C", requires: { flagsMin: { f_tape: 3 } } },
      { id: "C", requires: { minCorrosion: 5 } },
      { id: "B", requires: { flags: ["f_hide"] } },
      { id: "A", requires: {} }
    ],
    vignettes: [
      {
        id: "v_clerk",
        title: "The Night Clerk Before Me",
        unlock: { loopMin: 2 },
        unlockLabel: "Second loop onward",
        text: [
          "The clerk before me was named Mina.",
          "I met her exactly once. Inside the fridge.",
          "Mina had laid her own name out on the shelves.",
          "Once your name is displayed, you can leave the store. In exchange, nobody calls you by it again.",
          "I still remember her name.",
          "Maybe that is why she is still in the fridge.",
          "If I forget her name, she disappears. I don't know whether that would be kind."
        ]
      },
      {
        id: "v_customer",
        title: "The Coat Customer",
        unlock: { endings: ["E"] },
        unlockLabel: "After END-E",
        text: [
          "The coat customer comes every night.",
          "Their face is made of merchandise from the shelves.",
          "Whatever didn't sell that day.",
          "So the face changes daily. The voice never does.",
          "\"Do you still have it?\"",
          "The customer doesn't know what they are looking for.",
          "Not knowing, on the third visit, they come to return the face.",
          "A customer with no face left leaves only the coat.",
          "Best not to count how many coats hang in the black sedan in the lot."
        ]
      },
      {
        id: "v_fridge",
        title: "Beyond the Fridge",
        unlock: { endings: ["C"] },
        unlockLabel: "After END-C",
        text: [
          "There is no wall at the back of the fridge.",
          "Only shelves. Shelves that pull away as I approach.",
          "Shine a light and you still see nothing. The light stops before it gets there.",
          "Mina said it: \"There's just more.\"",
          "Not nothing. Just more.",
          "Maybe everything on the shelves is just more of someone.",
          "I closed the fridge door. The cold didn't stop."
        ]
      },
      {
        id: "v_name",
        title: "The Name Tag",
        unlock: { endings: ["G"] },
        unlockLabel: "After END-G",
        text: [
          "The name tag holds a name and a small number.",
          "They say the number is your hire date.",
          "The number on mine is April fourth.",
          "I was hired today. It isn't April fourth.",
          "Mr. Tsuzuki's tag has an older date, and the color there is different.",
          "Mina has no tag. Only a price tag on a shelf.",
          "Those who return their names lose their tags.",
          "Those who receive a name keep one.",
          "I have only received mine so far."
        ]
      }
    ],
    hints: {
      p1: [
        "The security monitor is in the back room. Line up the fast-forward counter.",
        "There are three targets, in order: 02:22, 03:33, 04:44.",
        "The note under the monitor is the answer. Set the counter to each time. For big jumps, use the one-minute buttons."
      ],
      p2: [
        "The discard stickers are in the discard bin in the back room.",
        "Match the sticker product names and dates against the ledger cards. Three line up.",
        "The odd one out is the egg sandwich. Its expiry field is blacked out in the ledger. Choose the black card."
      ],
      p3: [
        "The fridge keypad works after the cross-check.",
        "Four digits. The hint is a date. Read the log in the office.",
        "The log is full of April fourth. 0404."
      ],
      endG: [
        "The mirror is in the restroom. Looking at it normally does nothing.",
        "First advance the security monitor at least twice. Match two timestamps.",
        "Then look in the mirror. Once you have the name tag, end the night."
      ],
      hide: [
        "The only hiding place is the locker in the back room.",
        "Hide after closing, once the clock passes midnight.",
        "Once hidden, let the night run out. Even if you hide until morning, the store never closes."
      ],
      manager: [
        "Mr. Tsuzuki is in the office. Read the roster before you talk to him.",
        "He won't say anything useful until you have seen the coat customer's face.",
        "Hand him to the customer in the office, and you are the one who stays."
      ],
      customer: [
        "The coat customer appears on the sales floor three times.",
        "The face changes on the first, second, and third visits. Look at the shelves after the third.",
        "Handing over the umbrella changes one ending. Do it with your eyes closed."
      ]
    }
  };

  if (typeof module !== "undefined" && module.exports) module.exports = packs;
})(typeof globalThis !== "undefined" ? globalThis : this);
