/*
 * The Spin Cycle - English data pack
 * Static data only. Registers into RETURN_DEADLINE_GAME_PACKS in UMD style.
 */
(function (root) {
  "use strict";

  var packs = (root.RETURN_DEADLINE_GAME_PACKS = root.RETURN_DEADLINE_GAME_PACKS || {});
  var game = (packs["spin-cycle"] = packs["spin-cycle"] || {});

  game.en = {
    meta: {
      title: "The Spin Cycle",
      subtitle: "Never open it while it is spinning.",
      intro: [
        "It was past eleven at night when I came to the laundromat.",
        "\"White Laundry.\" A small glass-fronted shop, with one fluorescent tube still on.",
        "I move tomorrow. Before that, there is something I want washed.",
        "I stand in the parking lot with my laundry basket. It is not raining, yet the asphalt is wet.",
        "One dryer is running. There is nobody here.",
        "I open the washing machine lid. Inside, the suds are still warm.",
        "Never open it while it is spinning. That is the first rule of this shop."
      ],
      rules: {
        posted: [
          "1. Do not open the door while the machine is spinning.",
          "2. If the clothes from the dryer are wet, do not dry them yet.",
          "3. A coin on the floor is counted only after it is picked up.",
          "4. Do not count the hair in the drain.",
          "5. When the closing announcement sounds twice, do not look in the mirror."
        ],
        cautions: [
          "Do not ask the names of late-night customers.",
          "Machine 3 is under inspection. Turn the dial to match the number.",
          "Lost property goes to locker 7. If you leave no contact number, the attendant keeps it.",
          "Always take your laundry home. What is left behind will be washed again.",
          "If the coins multiply, do not panic. They do not multiply unless counted."
        ]
      },
      characters: {
        watashi: { name: "Me", full: "Late-night customer", color: "#e7dcc6" },
        babaa: { name: "Old woman", full: "Elderly woman by the vending machine", color: "#8fa99b" },
        araijo: { name: "Washerwoman", full: "The woman beyond the glass door", color: "#c9c4d6" },
        kanrinin: { name: "Attendant", full: "Attendant of the laundry", color: "#b9a273" }
      },
      ui: {
        place: {
          parking: "Parking Lot",
          entrance: "Entrance / Glass Door",
          washers: "Washer Corner",
          dryers: "Dryer Corner",
          washstand: "Washstand",
          vending: "Vending Machines",
          backroom: "Back Room",
          toilet: "Restroom"
        },
        time: {
          label: "Time",
          open: "Open 24 hours",
          closed: "Late night",
          deadline: "Last wash 04:44"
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
          map: "Floor Plan",
          back: "Back",
          close: "Close",
          next: "Next",
          hint: "Hint",
          retry: "Retry",
          title: "Title Screen"
        },
        messages: {
          saved: "Saved.",
          loaded: "Loaded.",
          saveFailed: "Could not save.",
          autoSaved: "Autosaved.",
          itemAdded: "Acquired - {item}",
          itemFull: "You cannot carry any more. Put something down first.",
          corrosionUp: "Something inside your chest turned rough.",
          corrosionDown: "Your breath came back, a little.",
          wrong: "...That's not it.",
          solved: "Something clicked into place.",
          endingNew: "Ending collected.",
          endingSeen: "This ending is already collected.",
          vignetteNew: "A short side story opened.",
          locked: "???",
          noSlot: "Empty slot.",
          overwrite: "Overwrite?",
          wrongPin: "Wrong code. You can try as many times as you like.",
          workDone: "Tonight's chores {done}/6",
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
          "A parking lot at midnight. The mercury lamp buzzes, jij, jij.",
          "My old compact car, and one other. A black wagon. Its windows are fogged from the inside.",
          "The sign for \"White Laundry.\" Open 24 hours, it says. Only the 24 looks like it was pasted over.",
          "In the basket at my feet, the laundry shifts by itself.",
          "Beyond the glass door, one fluorescent tube flickers on and off."
        ],
        descVariants: [
          {
            flags: ["f_child_dress"],
            desc: [
              "A parking lot at midnight. The mercury lamp buzzes, jij, jij.",
              "The fog on the black wagon's windows is thicker than before.",
              "The red child's dress in my basket has turned its collar toward me.",
              "For a moment, the \"24\" on the sign looked like \"04.\"",
              "Beyond the glass door, the fluorescent tube flickers on and off again."
            ]
          }
        ],
        ambient: "A car passes on the highway, far away. The smell of wet laundry pools under the mercury lamp.",
        actions: ["check_basket", "coin_parking", "move_parking_entrance"],
        exits: ["entrance"]
      },
      entrance: {
        id: "entrance",
        title: "Entrance / Glass Door",
        place: "Before the glass door",
        desc: [
          "The glass door. A wet handprint on the handle.",
          "Notices outside. The five rules, and a few cautions beneath them.",
          "The shoe mat is soaked. Nobody has stepped on it.",
          "Beyond the door, rows of washing machines. Dryers beyond those. At the very back, a staff door.",
          "In the glass, behind my reflection, there is a second shadow. I turn around. The parking lot is empty."
        ],
        descVariants: [
          {
            flags: ["f_gave_midori"],
            desc: [
              "The glass door. The handprint on the handle has become two. One inside, one outside.",
              "The words on the notices have faded, a little.",
              "The shoe mat is dry. Who dried it?",
              "Beyond the door, the rows of washers are quieter than before.",
              "Behind my reflection in the glass, there is no shadow."
            ]
          }
        ],
        ambient: "The automatic door motor groans low, though it is not moving. Somewhere inside, a washer turns.",
        actions: ["read_rules", "knock_glass", "give_coat", "leave_store", "move_entrance_parking", "move_entrance_washers"],
        exits: ["parking", "washers"]
      },
      washers: {
        id: "washers",
        title: "Washer Corner",
        place: "Before machine 3",
        desc: [
          "Ten washing machines in two rows. Half are empty.",
          "Only machine 3 is running. In its round glass window, suds coil into a vortex.",
          "A floor drain. The tiles around it are a little wet.",
          "The price list on the wall. Thirty minutes wash, two hundred yen. Drying, one hundred yen per ten minutes.",
          "The change box is empty, and rattling."
        ],
        descVariants: [
          {
            flagsMin: { f_tape: 2 },
            desc: [
              "Ten washing machines. Only machine 3 is running.",
              "A handprint clings to the window glass. On the inside.",
              "The tiles around the drain are wetter than before.",
              "Every number on the price list looks like \"444.\"",
              "The change box is full of coins. Who put them there?"
            ]
          }
        ],
        ambient: "The washer motors sing low. The sound of suds. Now and then, a coin hits the floor.",
        actions: ["start_washer", "watch_drum", "coin_washer", "move_washers_entrance", "move_washers_dryers", "move_washers_washstand", "move_washers_vending"],
        exits: ["entrance", "dryers", "washstand", "vending"]
      },
      dryers: {
        id: "dryers",
        title: "Dryer Corner",
        place: "Before the dryers",
        desc: [
          "Five dryers. Only one is running.",
          "I put my hand to the window. Warm. Inside, the laundry swells and shrinks.",
          "In the lint tray, fluff, and a single strand of hair. Long hair. Longer than mine.",
          "The next machine has its door half open. Inside is dark.",
          "On top of the dryer, one folded set of clothes. Still warm."
        ],
        ambient: "The sound of warm air. Clothes tumbling. Now and then the laundry strikes the window, ton.",
        actions: ["open_dryer", "pocket_search", "dryer_second", "coin_dryer", "move_dryers_washers"],
        exits: ["washers"]
      },
      washstand: {
        id: "washstand",
        title: "Washstand",
        place: "Before the mirror",
        desc: [
          "Two sinks. Two mirrors.",
          "Hair clogs the drain under the faucet. Black, and long.",
          "The mirror is fogged. There are words written in it with a finger: \"give it back.\"",
          "On the soap dish, someone's ring.",
          "The me in the mirror is still standing at the entrance. But I am here."
        ],
        descVariants: [
          {
            flags: ["f_mirror"],
            desc: [
              "Two sinks. Two mirrors.",
              "The fogged words have changed. \"give it back\" looks like \"welcome back,\" if you read it upside down.",
              "The hair in the drain is dry. It was wet a moment ago.",
              "There is one more ring on the soap dish. The same shape.",
              "At last, the me in the mirror has turned to face me."
            ]
          }
        ],
        ambient: "A drop of water falls deep in the pipes. The low hum of the vent fan.",
        actions: ["mirror_washstand", "clean_drain", "coin_washstand", "move_washstand_washers", "move_washstand_toilet"],
        exits: ["washers", "toilet"]
      },
      vending: {
        id: "vending",
        title: "Vending Machines",
        place: "Before the vending machine",
        desc: [
          "Two vending machines. One has lost its power.",
          "A chair sits before the other. The old woman is in it. She is not looking at what is for sale.",
          "Coins are jammed in the change slot. Ten, fifty, a hundred, five hundred.",
          "A lost-child poster on the wall. The date is ten years old. The photograph is rubbed white.",
          "The old woman holds laundry in her lap. A child's dress, dry."
        ],
        descVariants: [
          {
            flags: ["f_babaa"],
            desc: [
              "Two vending machines. One has lost its power.",
              "There is one more piece of laundry in the old woman's lap than before.",
              "The coins in the change slot have multiplied. The same kinds.",
              "A little more of the photograph on the lost-child poster has come back. She is smiling.",
              "The old woman looks at me. Her eyes are soft, like laundry."
            ]
          }
        ],
        ambient: "The cold breath of the vending machine. Fluorescent hum. Dry cloth rasping in the old woman's lap.",
        actions: ["talk_babaa", "buy_drink", "coin_return", "read_poster", "move_vending_washers", "move_vending_backroom"],
        exits: ["washers", "backroom"]
      },
      backroom: {
        id: "backroom",
        title: "Back Room",
        place: "Before the shelf of kept things",
        desc: [
          "Behind the staff door. A shelf of detergent, a ledger, lockers, and a whole wall of things kept for safekeeping.",
          "From the speaker comes the attendant's voice. A polite voice, counting something.",
          "The shelf of kept things. Paper bags, baskets, laundry knotted shut in bags. Every one has a name tag.",
          "The row of lockers. Only locker 7 stands a little open.",
          "On the desk at the back, an old ledger. Its page edges are warped with water."
        ],
        descVariants: [
          {
            flags: ["f_shelf"],
            desc: [
              "The back room. Every paper bag on the shelf faces me.",
              "Every tag seems to carry the same name.",
              "Locker 7 is open. There is nothing inside but a dry basket.",
              "A page of the ledger turns, though there is no wind.",
              "The attendant's faint counting from the speaker. \"Six, five, four, three...\""
            ]
          }
        ],
        ambient: "The buzz of the speaker. The smell of detergent. The ledger pages stir now and then.",
        actions: ["read_ledger", "shelf_unclaimed", "hide_locker", "return_key", "take_it_home", "move_backroom_vending"],
        exits: ["vending"]
      },
      toilet: {
        id: "toilet",
        title: "Restroom",
        place: "Before the mirror",
        desc: [
          "Only one white fluorescent tube is lit.",
          "A sign on the stall door. The front says \"Occupied.\" The back says \"Washing.\"",
          "On the tank lid, a folded towel. It is wet.",
          "The vent fan hums low. Behind it, the sound of a washing machine. It should be far away, but it is very close.",
          "Barefoot prints on the floor. Small. A child's feet. They lead from where I stand to the mirror."
        ],
        ambient: "The sound of pipes. The vent fan. Distant washer rotation.",
        actions: ["read_cubicle", "move_toilet_washstand"],
        exits: ["washstand"]
      }
    }
  };

  game.en.actions = {
    check_basket: {
      id: "check_basket",
      label: "Check the basket",
      scene: "parking",
      oneTime: true,
      consume: false,
      effects: { setFlags: { f_child_dress: true } },
      text: [
        "I go through the basket from the top. Towels, shirts, trousers.",
        "At the very bottom, a red child's dress.",
        "It is thin cotton. It should have dried on the line. It is soaking wet.",
        "Inside the collar, a name embroidered: \"Natsuki.\"",
        "It is not mine. But it smells familiar.",
        "Washing powder, fabric softener, and one other thing. The smell of a front hall on a rainy day."
      ]
    },
    coin_parking: {
      id: "coin_parking",
      label: "Pick up the coin in the puddle",
      scene: "parking",
      oneTime: true,
      consume: false,
      effects: { addFlags: { f_slips: 1 } },
      text: [
        "A ten-yen coin at the bottom of a puddle.",
        "I pick it up and put it in my pocket.",
        "The moment I do, another coin rings against the asphalt underneath.",
        "I crouch. The puddle holds only my face.",
        "I reach in. My fingertips close on two coins. There are more than before.",
        "Me: ...They're multiplying."
      ]
    },
    move_parking_entrance: {
      id: "move_parking_entrance",
      label: "Go to the entrance",
      scene: "parking",
      goto: "entrance",
      consume: false,
      text: [
        "I walk to the entrance. The mercury light stretches long behind me.",
        "Beyond the glass door, a fluorescent tube comes on."
      ]
    },
    read_rules: {
      id: "read_rules",
      label: "Read the notices",
      scene: "entrance",
      oneTime: true,
      consume: false,
      effects: { setFlags: { f_rules: true } },
      text: [
        "I read the notices from the top.",
        "The five rules. Traced over and over again with a thick pen.",
        "Under them, in pencil, small: \"the night people come even if you don't call them.\"",
        "Below that, in another hand: \"Washing is for giving things back.\"",
        "Me: ...Giving what back?",
        "The handwriting looked a little like mine."
      ]
    },
    knock_glass: {
      id: "knock_glass",
      label: "Knock on the glass",
      scene: "entrance",
      oneTime: true,
      consume: false,
      effects: { corrosion: 1, addFlags: { f_slips: 1 } },
      text: [
        "I knock twice with my fingertip, at the shadow beyond the glass.",
        "Knock, knock.",
        "The shadow turns toward me. Its face is blurred by the white light.",
        "I turn away, then knock once more. This time the shadow knocks first. Twice.",
        "At my feet, a coin rolls out. From under the mat.",
        "I pick it up, and only then notice. The handprint is on the inside of the glass."
      ]
    },
    give_coat: {
      id: "give_coat",
      label: "Hand over the damp coat",
      scene: "entrance",
      oneTime: true,
      consume: false,
      requires: { flags: ["f_coat"] },
      effects: { setFlags: { f_gave_midori: true, f_coat: false } },
      text: [
        "A woman stands before the glass door. The woman who was a shadow a moment ago.",
        "She holds out a wet hand.",
        "I press the coat from the dryer against the glass.",
        "It vanishes into the other side, as if inhaled.",
        "Washerwoman: ...It's warm. Thank you. Don't come back now.",
        "For one moment, her face is the same as mine.",
        "There is my handprint on the glass. Inside, hers. The same size."
      ]
    },
    leave_store: {
      id: "leave_store",
      label: "Take the laundry and leave",
      scene: "entrance",
      consume: false,
      effects: { setTime: 1724 },
      text: [
        "I lift the basket. The laundry has dried without my noticing.",
        "I push the glass door. Outside is still dark.",
        "I turn the key. Before the engine catches, the sky begins to pale.",
        "The time is 04:44 before I know it.",
        "I drive away from the shop.",
        "In the rearview mirror, the shop lights turn like a washing machine.",
        "I should keep my eyes on them until they stop."
      ]
    },
    move_entrance_parking: {
      id: "move_entrance_parking",
      label: "To the parking lot",
      scene: "entrance",
      goto: "parking",
      consume: false,
      text: [
        "I go back to the parking lot. The black wagon is still shut off.",
        "Behind its windshield, something moves. It smells of laundry."
      ]
    },
    move_entrance_washers: {
      id: "move_entrance_washers",
      label: "Go inside",
      scene: "entrance",
      goto: "washers",
      consume: false,
      text: [
        "I pass through the glass door. The automatic door does not open. The side gate opens by itself.",
        "The smell of washing machines welcomes me, warm."
      ]
    }
  };

  Object.assign(game.en.actions, {
    start_washer: {
      id: "start_washer",
      label: "Load machine 3",
      scene: "washers",
      oneTime: true,
      consume: true,
      effects: { setFlags: { f_started: true } },
      text: [
        "I open machine 3. The inside is still warm.",
        "I load the laundry from the basket. For some reason my hands will not let go of the red child's dress.",
        "So I leave the red dress in the basket.",
        "I drop in a hundred-yen coin. One I do not remember having is already between my fingers.",
        "Start. Water. The drum begins to turn, slowly.",
        "Numbers surface in the display window. 03:33. Not time remaining. Some kind of counter.",
        "The numbers are stopped. Only the drum is turning."
      ]
    },
    watch_drum: {
      id: "watch_drum",
      label: "Match the numbers on the display",
      scene: "washers",
      consume: false,
      requires: { flags: ["f_started"] },
      puzzle: "p1",
      effects: { addFlags: { f_tape: 1 } },
      text: [
        "I put my hand to the window glass. The drum turns.",
        "The number on the display moves on, by one.",
        "From inside the machine, a small sound, like a sigh."
      ]
    },
    coin_washer: {
      id: "coin_washer",
      label: "Reach under the washers",
      scene: "washers",
      oneTime: true,
      consume: false,
      effects: { addFlags: { f_slips: 1 } },
      text: [
        "I reach under the washing machine. Dust, detergent powder, coins.",
        "One ten-yen coin in my palm.",
        "Another, and another. I stop counting.",
        "When I pull my hand out, only my handprint is left in the dust. It has six fingers."
      ]
    },
    move_washers_entrance: {
      id: "move_washers_entrance",
      label: "To the entrance",
      scene: "washers",
      goto: "entrance",
      consume: false,
      text: [
        "Back to the entrance. Beyond the glass door, the mercury lamp in the parking lot.",
        "The mat is beginning to dry."
      ]
    },
    move_washers_dryers: {
      id: "move_washers_dryers",
      label: "To the dryer corner",
      scene: "washers",
      goto: "dryers",
      consume: false,
      text: [
        "Past the rows of washers, to the dryer corner.",
        "The smell of warm air thickens."
      ]
    },
    move_washers_washstand: {
      id: "move_washers_washstand",
      label: "To the washstand",
      scene: "washers",
      goto: "washstand",
      consume: false,
      text: [
        "To the washstand. The mirror's light reaches the end of the aisle.",
        "The drain smells faintly sour."
      ]
    },
    move_washers_vending: {
      id: "move_washers_vending",
      label: "To the vending machines",
      scene: "washers",
      goto: "vending",
      consume: false,
      text: [
        "To the vending machine corner. The cold light of the display.",
        "I hear a chair creak, once."
      ]
    },
    open_dryer: {
      id: "open_dryer",
      label: "Open the running dryer",
      scene: "dryers",
      oneTime: true,
      consume: true,
      effects: { setFlags: { f_key: true } },
      text: [
        "I open the running dryer's door. The rule said not to open it while it spins.",
        "My hand opened it anyway.",
        "The laundry tumbles out in a rush.",
        "It is all my own clothes. Every piece familiar.",
        "But it is still wet. Sopping, inside a dryer.",
        "Something hard presses my finger through a coat pocket. A key, with a wooden tag: \"7.\"",
        "On the back of the tag, in small letters: \"Please give it back.\""
      ]
    },
    pocket_search: {
      id: "pocket_search",
      label: "Match the pocket's contents to the ledger",
      scene: "dryers",
      oneTime: true,
      consume: false,
      requires: { flags: ["f_ledger", "f_key"] },
      puzzle: "p2",
      effects: { setFlags: { f_pocket: true } },
      text: [
        "I trace the entry for locker 7 in the ledger.",
        "Kashiwagi Natsuki. Only the contact number has been inked out.",
        "Me: ...The key belongs to this person.",
        "The hand holding it trembles, a little. The name felt familiar."
      ]
    },
    dryer_second: {
      id: "dryer_second",
      label: "Look inside the half-open dryer",
      scene: "dryers",
      oneTime: true,
      consume: true,
      effects: { setFlags: { f_coat: true }, corrosion: 1 },
      text: [
        "The next dryer. The door half open. Dark inside.",
        "I reach in. Warm. Dark, and warm.",
        "A coat, balled up. I take it out. It is heavy and damp.",
        "I grip the cuff. It keeps a shape, as if someone is still wearing it.",
        "A small voice from inside the dryer. A child's voice. \"Aren't you coming home yet?\"",
        "I close the door. It is closed, and yet the voice goes on. \"Aren't you coming home yet?\""
      ]
    },
    coin_dryer: {
      id: "coin_dryer",
      label: "Check the lint tray",
      scene: "dryers",
      oneTime: true,
      consume: false,
      effects: { addFlags: { f_slips: 1 } },
      text: [
        "I open the lint tray. White fluff, and long hair.",
        "And a hundred-yen coin.",
        "As I pick it up, a dryer stops. One that was not running.",
        "From the stopped machine comes the sound of folding laundry."
      ]
    },
    move_dryers_washers: {
      id: "move_dryers_washers",
      label: "To the washer corner",
      scene: "dryers",
      goto: "washers",
      consume: false,
      text: [
        "Back to the washer corner. Machine 3 is a little louder than before."
      ]
    }
  });

  Object.assign(game.en.actions, {
    mirror_washstand: {
      id: "mirror_washstand",
      label: "Look in the mirror",
      scene: "washstand",
      oneTime: true,
      consume: false,
      effects: { setFlags: { f_mirror: true }, corrosion: 1 },
      text: [
        "I wipe the fog from the mirror with my palm.",
        "The words \"give it back\" disappear.",
        "Instead, my reflection is moving its mouth. I cannot hear it.",
        "Reading its lips, I make out: \"Twenty-four hours. Still turning.\"",
        "Behind my reflection are rows of dryers. Behind the actual washstand there is only a wall.",
        "I turn my back on the mirror. My back is still cold."
      ]
    },
    clean_drain: {
      id: "clean_drain",
      label: "Pull the hair from the drain",
      scene: "washstand",
      oneTime: true,
      consume: false,
      effects: { setFlags: { f_drain: true }, corrosion: 1 },
      text: [
        "Hair is clogged in the drain.",
        "I pinch it and pull. It keeps coming. Still coming.",
        "The hair I pull up does not wash away when it falls to the floor.",
        "I had decided not to count, but my eyes measured the length. It is the same as mine.",
        "From deep in the drain, the sound of a washing machine turning. There are no washers on this side of the shop."
      ]
    },
    coin_washstand: {
      id: "coin_washstand",
      label: "Check under the soap",
      scene: "washstand",
      oneTime: true,
      consume: false,
      effects: { addFlags: { f_slips: 1 } },
      text: [
        "I lift the soap dish. A ring is left behind on a dry mark.",
        "Under it, a coin. Fifty yen.",
        "There is a name engraved inside the ring. I cannot read it. My finger slips whenever I try.",
        "I put only the coin in my pocket."
      ]
    },
    move_washstand_washers: {
      id: "move_washstand_washers",
      label: "To the washer corner",
      scene: "washstand",
      goto: "washers",
      consume: false,
      text: [
        "Back to the washer corner. The mirror's light narrows behind me."
      ]
    },
    move_washstand_toilet: {
      id: "move_washstand_toilet",
      label: "To the restroom",
      scene: "washstand",
      goto: "toilet",
      consume: false,
      text: [
        "To the restroom. White light falls in a square on the floor.",
        "The sound of the vent fan draws closer."
      ]
    },
    talk_babaa: {
      id: "talk_babaa",
      label: "Speak to the old woman",
      scene: "vending",
      oneTime: true,
      consume: false,
      effects: { setFlags: { f_babaa: true } },
      text: [
        "I stand beside the old woman. The dry child's dress in her arms is pure white.",
        "Me: It's late for you to be out.",
        "Old woman: Yes. But I like coming to wash. It makes me feel she is still here.",
        "Me: Whose laundry is it?",
        "Old woman: My daughter's. For ten years now. She disappeared from this shop.",
        "Old woman: You have the face of someone who lost something too.",
        "I could not answer. The laundry basket felt suddenly heavier."
      ]
    },
    buy_drink: {
      id: "buy_drink",
      label: "Buy a drink",
      scene: "vending",
      oneTime: true,
      consume: false,
      effects: { corrosion: -1, addFlags: { f_slips: 1 } },
      text: [
        "I feed a hundred-yen coin into the machine. I press the button.",
        "A bottle of ramune drops. Cold.",
        "I take a sip. The fizz pops at the back of my throat.",
        "Coins come back from the change slot. I put in one hundred-yen coin. Two come back.",
        "Both carry the same year. This year."
      ]
    },
    coin_return: {
      id: "coin_return",
      label: "Count the coins in the change slot",
      scene: "vending",
      oneTime: true,
      consume: false,
      puzzle: "p3",
      effects: { setFlags: { f_change: true } },
      text: [
        "I take the coins from the change slot and line them up by kind.",
        "One five-hundred. Two hundreds. Three fifties. Four tens.",
        "Letters appear on the display, as if they were always there. \"Enter the code, please.\"",
        "A four-digit keypad lights up."
      ]
    },
    read_poster: {
      id: "read_poster",
      label: "Read the lost-child poster",
      scene: "vending",
      consume: false,
      text: [
        "The lost-child poster on the wall. Its date is ten years old.",
        "\"Kashiwagi Natsuki, age seven. Missing from the coin laundry late at night.\"",
        "The face in the photo is rubbed white. As if someone erased it with a finger.",
        "Under the contact number, added in ballpoint pen: \"In locker 7, a coat and her usual clothes.\"",
        "The handwriting is the old woman's."
      ]
    },
    move_vending_washers: {
      id: "move_vending_washers",
      label: "To the washer corner",
      scene: "vending",
      goto: "washers",
      consume: false,
      text: [
        "Back to the washer corner. The old woman's gaze stays on my back."
      ]
    },
    move_vending_backroom: {
      id: "move_vending_backroom",
      label: "To the staff door",
      scene: "vending",
      goto: "backroom",
      consume: false,
      text: [
        "To the staff door beside the vending machines.",
        "It has no lock. It opens at a push. The smell of detergent comes out."
      ]
    }
  });

  Object.assign(game.en.actions, {
    read_ledger: {
      id: "read_ledger",
      label: "Read the kept-things ledger",
      scene: "backroom",
      oneTime: true,
      consume: false,
      effects: { setFlags: { f_ledger: true } },
      text: [
        "I open the ledger. Its page edges are warped with water.",
        "A list of things kept for safekeeping. Number, name, contact, goods.",
        "Locker 7. \"Kashiwagi Natsuki.\" The contact field is inked out.",
        "The goods field: \"Red child's dress, key.\"",
        "Below it, in another hand: \"Washed. No return needed.\"",
        "Me: ...No return needed."
      ]
    },
    shelf_unclaimed: {
      id: "shelf_unclaimed",
      label: "Look at the shelf of kept things",
      scene: "backroom",
      oneTime: true,
      consume: false,
      effects: { setFlags: { f_shelf: true } },
      text: [
        "I check the paper bags on the shelf, one end to the other.",
        "Every one has a name tag.",
        "\"Kashiwagi Natsuki.\" \"Kashiwagi Natsuki.\" \"Kashiwagi Natsuki.\"",
        "All the same name. All the way to the back of the shelf.",
        "At the very front, a new bag. The tag is dated today. The name field is still wet and unreadable.",
        "Something falls out of the bag. A red child's dress. The same as the one I did not wash tonight."
      ]
    },
    hide_locker: {
      id: "hide_locker",
      label: "Hide in a locker",
      scene: "backroom",
      oneTime: true,
      consume: false,
      effects: { setFlags: { f_hide: true }, setTime: 1724 },
      text: [
        "I squeeze into an empty locker beside number 7.",
        "Footsteps outside. Careful steps, one tile at a time.",
        "Attendant: \"Customer. Your wash is finished.\"",
        "The voice stops in front of the door.",
        "I hold my breath.",
        "Laundry is pushed in through the gap in the door. Still warm.",
        "Attendant: \"I'm returning this. It's yours.\""
      ]
    },
    return_key: {
      id: "return_key",
      label: "Return the key to locker 7",
      scene: "backroom",
      oneTime: true,
      consume: false,
      requires: { flags: ["f_key"] },
      effects: { setFlags: { f_sister_returned: true, f_key: false }, setTime: 1724 },
      text: [
        "I put the key into the lock of locker 7.",
        "I turn it. A light click.",
        "Inside are small shoes, a red child's dress, and a folded towel.",
        "The towel is dry. As if it had dried for the first time in ten years.",
        "Behind me, the old woman's voice.",
        "Old woman: ...Natsuki.",
        "I do not turn around. If I turn around, I know I will answer her.",
        "I lock the door and leave the shop. Morning was close."
      ]
    },
    take_it_home: {
      id: "take_it_home",
      label: "Put the laundry back in my own basket",
      scene: "backroom",
      oneTime: true,
      consume: false,
      requires: { minLoop: 3, flags: ["f_pocket"], flagsMin: { f_slips: 7 } },
      effects: { setFlags: { f_shelf: true }, setTime: 1724 },
      text: [
        "I take one paper bag down from the shelf.",
        "The name on the tag is mine. A name that would not wash out.",
        "I put it in the basket. The red dress, the key, the towel, the coat. All of it was mine.",
        "I count the coins in my pocket. Seven. However many times I count, seven.",
        "The attendant's counting voice stops on the speaker.",
        "I look into the mirror inside the locker door. A seven-year-old's face with my present face laid over it.",
        "I lift my laundry.",
        "Me: ...I'm taking it home.",
        "Every washing machine stops at once."
      ]
    },
    move_backroom_vending: {
      id: "move_backroom_vending",
      label: "To the vending machines",
      scene: "backroom",
      goto: "vending",
      consume: false,
      text: [
        "I leave the back room. The cold breath of the vending machines waits outside."
      ]
    },
    read_cubicle: {
      id: "read_cubicle",
      label: "Read the stall sign and scrawl",
      scene: "toilet",
      oneTime: true,
      consume: false,
      effects: { addFlags: { f_slips: 1 } },
      text: [
        "I flip the stall sign. The front says \"Occupied.\" The back says \"Washing.\"",
        "Scrawl on the wall: \"Don't spin me. I don't want to go back yet.\"",
        "Under it, another hand: \"Washing makes you clean.\"",
        "Under that, small: \"Say welcome home.\"",
        "Below the mirror, a photograph taped down. The shop, ten years ago.",
        "The little girl in the photo looks like me. I cannot say that.",
        "A coin lies on the floor. As I pick it up, the girl in the photo gains a hand."
      ]
    },
    move_toilet_washstand: {
      id: "move_toilet_washstand",
      label: "To the washstand",
      scene: "toilet",
      goto: "washstand",
      consume: false,
      text: [
        "I wash my hands and return to the washstand. I managed not to look in the mirror."
      ]
    }
  });

  game.en.puzzles = {
    p1: {
      id: "p1",
      kind: "tape",
      title: "Spin Count",
      tape: "Machine 3 display",
      memo: [
        "A soggy note in the pocket of the red child's dress.",
        "\"03:33 - the hair grows longer\"",
        "\"06:06 - the daughter laughs\"",
        "\"04:44 - the washing ends\"",
        "Turn the dial to match. Once matched, do not open the window.",
        "One line on the back: \"No one who matched all three has come home yet.\""
      ],
      targets: ["03:33", "06:06", "04:44"],
      controls: { fastForward: "Fast forward", rewind: "Rewind" },
      success: {
        "03:33": [
          "The display stops at 03:33.",
          "The hair inside the washer grows by one lock.",
          "The same length as the hair in the drain.",
          "A woman's hand presses against the inside of the window.",
          "The hand has my shape."
        ],
        "06:06": [
          "06:06.",
          "The suds in the drum laugh.",
          "A child's voice: \"Aren't you coming home yet?\"",
          "From the dryer, the same voice answers. \"Aren't you coming home yet?\"",
          "I hear it from inside my own mouth as well."
        ],
        "04:44": [
          "04:44.",
          "The display stops. The drum stops.",
          "There is not a single piece of laundry inside.",
          "My face is reflected in the empty drum.",
          "My face is not turned toward me.",
          "Only my back is facing me."
        ]
      },
      fail: [
        "The display stops on a different number.",
        "Beyond the window, the woman shakes her head.",
        "Fast forward or rewind, and match it again."
      ],
      complete: [
        "Three numbers, three windows.",
        "The washing machine has gone quiet.",
        "Quiet only. It has not opened.",
        "The display stays at 04:44 and will not go out."
      ]
    }
  };

  Object.assign(game.en.puzzles, {
    p2: {
      id: "p2",
      kind: "ledger",
      title: "The Pocket of Lost Things",
      answer: "7",
      hint: "Match the goods on the ticket against the goods field of the ledger.",
      slips: [
        { no: 1, member: "?7?", name: "(smudged)", phone: "(none)", title: "Key", date: "Tonight", memo: "From the pocket. Half the tag number has bled away" },
        { no: 2, member: "(unknown)", name: "(none)", phone: "(none)", title: "Red child's dress", date: "Ten years ago", memo: "Bottom of the basket. Embroidered collar" },
        { no: 3, member: "(unknown)", name: "(none)", phone: "(none)", title: "Wet towel", date: "(none)", memo: "On the restroom tank" },
        { no: 4, member: "(unknown)", name: "(none)", phone: "(none)", title: "Lost-child poster", date: "Ten years ago", memo: "Wall beside the vending machine" }
      ],
      ledgerCards: [
        { member: "2", name: "Mikami Hiroshi", phone: "0266-47-1145", address: "Higashicho 2", status: "Normal", note: "Kept: umbrella" },
        { member: "3", name: "Satomi Satsuki", phone: "0266-47-2210", address: "Higashicho 3", status: "Normal", note: "Kept: handbag" },
        { member: "5", name: "Toyama Osamu", phone: "0266-47-3088", address: "Higashicho 5", status: "Normal", note: "Overdue 2" },
        { member: "6", name: "Kawase Kaoru", phone: "0266-47-4010", address: "Higashicho 6", status: "Normal", note: "Kept: coat" },
        { member: "7", name: "Kashiwagi Natsuki", phone: "(inked out)", address: "Higashicho 7", status: "Black", note: "Kept: red child's dress, key" },
        { member: "9", name: "Omori Miwako", phone: "0266-47-5012", address: "Higashicho 9", status: "Normal", note: "Kept: hot water pot" }
      ],
      identify: [
        "I lay the ticket against the cards in the ledger, one at a time.",
        "The number on the ticket has bled. Only one digit is legible.",
        "The goods field says \"red child's dress.\" Only one card in the ledger keeps that item.",
        "Locker 7. Kashiwagi Natsuki.",
        "The contact field alone is blank. Inked out.",
        "Who inked it out? The ink is still wet.",
        "Me: ...Locker 7. This key is for 7."
      ],
      wrong: [
        "The ticket and the card do not match.",
        "Don't search by number. Search the goods field."
      ]
    },
    p3: {
      id: "p3",
      kind: "pin",
      title: "The Change-Slot Code",
      keypad: {
        prompt: [
          "A four-digit code.",
          "One line on the display: \"In order: five hundred, hundred, fifty, ten - the count of each.\"",
          "Count again and there are more. Enter the first count."
        ],
        code: "1234",
        correct: [
          "1, 2, 3, 4.",
          "Beep, beep, beep, beep.",
          "The change slot opens with a dry sound.",
          "What comes out is not a coin, but one wet scrap of paper.",
          "\"Well counted. Your change is for next time.\"",
          "More coins are in my palm again.",
          "I did not count them."
        ],
        wrong: [
          "A low beep.",
          "Another coin seems to have appeared in the change slot.",
          "You can press as often as you like. If you do not count again."
        ],
        hints: [
          "Line the coins up by kind.",
          "Five hundred, hundred, fifty, ten. The count of each makes four digits.",
          "The first count is correct. After that, the coins have multiplied."
        ]
      }
    }
  });

  game.en.endings = {
    A: {
      id: "A",
      title: "Closing Time",
      kind: "bad",
      type: "BAD",
      priority: 6,
      hint: "Take your laundry and leave without doing anything special.",
      text: [
        "The fluorescent tubes go out, one by one.",
        "I fold my laundry and put it in the basket.",
        "With each fold, a little warmth leaves it.",
        "I step out through the glass door. The parking lot is dry.",
        "I pull out. The shop shows in the rearview mirror. The \"24\" on the sign has become \"04.\"",
        "At home, I open the basket.",
        "All of it is mine. Except that every name embroidered on it now reads \"Natsuki.\"",
        "Shirts, socks, the same name.",
        "My phone rings. The display says it is the old woman.",
        "I never saved her number.",
        "When I answer, I hear a washing machine. Turning. All night.",
        "\"Aren't you coming home yet?\""
      ]
    },
    B: {
      id: "B",
      title: "Inside the Locker",
      kind: "bad",
      type: "BAD",
      priority: 5,
      requires: { flags: ["f_hide"] },
      hint: "Try hiding in the locker in the back room.",
      text: [
        "The locker door opens quietly from outside.",
        "The attendant has no face. Only a voice, polite.",
        "Attendant: \"I'll take custody of this.\"",
        "I am packed into a basket like laundry.",
        "It is warm. Soft. It smells of fabric softener.",
        "The basket has a tag: \"Kashiwagi Natsuki.\"",
        "Attendant: \"I will let you know when your wash is finished.\"",
        "The door closes. The drum begins to turn.",
        "I still think I am myself.",
        "With each turn, that is a little thinner.",
        "Until the door opens again, I will not know whose laundry I am.",
        "I decided that was fine. It is warm."
      ]
    },
    C: {
      id: "C",
      title: "Spin Dry",
      kind: "bad",
      type: "BAD",
      priority: 4,
      requires: { any: [{ flagsMin: { f_tape: 3 } }, { minCorrosion: 5 }] },
      hint: "Match every number on the washer, or let the corrosion reach five.",
      text: [
        "The washing machine begins to spin.",
        "The display reads 04:44. The drum turns with a sound like screaming.",
        "My face shows in the window. Each turn stretches it.",
        "It will not stop. The lid will not open.",
        "I am turning with the laundry.",
        "In the suds, my name comes loose.",
        "\"Natsuki\" peels away.",
        "Under it, another name. Unreadable.",
        "Under that, another name.",
        "The spin falls away.",
        "What is left is one white cloth. Nothing written on it.",
        "The dryer takes it."
      ]
    }
  };

  Object.assign(game.en.endings, {
    D: {
      id: "D",
      title: "Left in Custody",
      kind: "normal",
      type: "NORMAL",
      priority: 3,
      requires: { flags: ["f_sister_returned"] },
      hint: "Return the lost key to locker 7.",
      text: [
        "When I come out, the old woman is standing by the vending machine.",
        "Old woman: Thank you. It dried.",
        "Me: What did?",
        "Old woman: My child's laundry. It wouldn't dry for ten years.",
        "She peeks into my basket.",
        "Old woman: ...Yours still has your face on it. That's good.",
        "I nod and get into the car.",
        "At home, I open the basket. All my clothes.",
        "Except one red child's dress, mixed in.",
        "A dress that dried without ever being worn.",
        "I put it at the back of the dresser.",
        "I did not look at the embroidery. I knew without looking.",
        "The next morning I passed the old woman's house, following the address in the ledger. A child's dress hung on the line. Dry, and yet it swayed, though there was no wind."
      ]
    },
    E: {
      id: "E",
      title: "Handed Over",
      kind: "normal",
      type: "NORMAL",
      priority: 2,
      requires: { flags: ["f_gave_midori"] },
      hint: "Give the damp coat to the woman beyond the glass door.",
      text: [
        "I gave the woman the coat.",
        "Beyond the glass, she put it on slowly.",
        "Washerwoman: I washed something here, long ago. I wanted to forget it.",
        "Washerwoman: Once I forgot, I forgot the way back too.",
        "Her face becomes a seven-year-old's. Then the old woman's. At last, mine.",
        "Washerwoman: Thank you. Next time I'll dry it before I give it back.",
        "She vanishes. Two handprints remain on the glass. One inside, one outside.",
        "I left the shop. The black wagon was gone from the parking lot.",
        "The next night I passed the shop again. The old woman stood outside with her laundry.",
        "Old woman: I hope it dries today.",
        "I did not answer. If I answered, the handing over might end."
      ]
    },
    H: {
      id: "H",
      title: "I'm Home",
      kind: "true",
      type: "TRUE",
      priority: 1,
      requires: { flags: ["f_shelf"], flagsMin: { f_slips: 7 }, minLoop: 3 },
      hint: "From the third loop on, with seven coins and the shelf's anomaly, put the laundry back in your own basket.",
      text: [
        "It was the third night.",
        "My name was written on the shelf tags, on the washer lid, and behind the mirror.",
        "I am taking it home. My own things, in my own basket.",
        "Outside, the old woman stood in the parking lot, holding a dry child's dress.",
        "Old woman: ...Natsuki.",
        "I answered.",
        "Me: I'm home.",
        "She did not cry. She put the laundry into my basket.",
        "It was dry. Drier than it had been in ten years.",
        "The mercury lamp goes out. Morning comes.",
        "The shop shows in the rearview mirror. On its sign: \"Washing complete today.\"",
        "I drive away. No deadline is written anywhere anymore.",
        "At home, I hang the laundry out. The wind blows.",
        "The next time I passed the shop, there was no one behind the glass.",
        "Only a chair by the vending machine. It was still warm."
      ]
    }
  });

  game.en.endingRules = [
    { id: "H", requires: { flags: ["f_shelf"], flagsMin: { f_slips: 7 }, minLoop: 3 } },
    { id: "E", requires: { flags: ["f_gave_midori"] } },
    { id: "D", requires: { flags: ["f_sister_returned"] } },
    { id: "C", requires: { flagsMin: { f_tape: 3 } } },
    { id: "C", requires: { minCorrosion: 5 } },
    { id: "B", requires: { flags: ["f_hide"] } },
    { id: "A", requires: {} }
  ];

  game.en.vignettes = [
    {
      id: "v_babaa",
      title: "The Old Woman's Ten Years",
      unlock: { endings: ["D"] },
      unlockLabel: "After END-D",
      text: [
        "Kashiwagi Natsuki vanished from this shop one winter, ten years ago.",
        "Her mother went to the police every day for the first year. The next year, she put up posters.",
        "From the year after that, she washed clothes.",
        "Every wash thinned her daughter's scent. She knew that, and washed anyway.",
        "She was afraid of losing the scent if she stopped.",
        "The child's dress from ten years ago will not dry. However long it sits in a dryer, it stays damp.",
        "Every night she wept before the dryer. When the weeping ended, she washed again.",
        "Tonight it dried. She still does not know why.",
        "As she gathered the laundry, she said, very quietly, \"Welcome home.\""
      ]
    },
    {
      id: "v_manager",
      title: "The Attendant's Notebook",
      unlock: { endings: ["B"] },
      unlockLabel: "After END-B",
      text: [
        "In the attendant's notebook, every customer's name is written.",
        "Each page records the number of washes. The number of returns.",
        "One field alone is blank: \"Owner.\"",
        "A name can be washed again and again. Once the owner's field is erased, it does not come back.",
        "My page. The name field is blacked out.",
        "In the owner field, faint letters: \"Kashiwagi Natsuki.\"",
        "Below, a note in the attendant's hand: \"Washed. No return needed. Except when the person comes to claim it.\"",
        "\"When the person comes to claim it, return it.\"",
        "The attendant rereads this line every night. Until the one who will claim it arrives."
      ]
    },
    {
      id: "v_coins",
      title: "The Multiplying Coins",
      unlock: { loopMin: 2 },
      unlockLabel: "From loop 2",
      text: [
        "The shop drops the coins. Not the customers.",
        "It drops as much as was washed. It multiplies as much as was washed away.",
        "Each coin bears a year. None of them has arrived yet.",
        "Someone is borrowing ahead, even against the future.",
        "When seven coins gather in your pocket, the shop begins to return your change.",
        "The change is memory. It comes back from dried memory.",
        "If you refuse to accept it, simply do not count.",
        "But whoever does count will, in the end, press their own number."
      ]
    },
    {
      id: "v_mirror",
      title: "Behind the Mirror",
      unlock: { endings: ["H"] },
      unlockLabel: "After END-H",
      text: [
        "The washstand mirror was taken down once, ten years ago.",
        "On its back, words in pencil.",
        "\"To Natsuki. Waiting here. Mom.\"",
        "The old woman did not write them. The one who took the mirror down was the attendant.",
        "He did not erase the words. I think he could not.",
        "When the mirror went back, the words stuck to the wall. The words inside the mirror were always backwards.",
        "So the \"give it back\" on the far side of the mirror is the \"welcome back\" on this side.",
        "Until someone notices and reads it. Until the one who reads comes home."
      ]
    }
  ];

  game.en.hints = {
    p1: [
      "The display on machine 3 is a counter. Fast forward raises it, rewind lowers it.",
      "There are three targets. Match 03:33, then 06:06, then 04:44. If you overshoot, rewind.",
      "Matching all three ends the wash. ...If you don't want it to end, stop just short of 04:44."
    ],
    p2: [
      "Match the ticket from the pocket against the ledger in the back room.",
      "The ticket number has bled. Search by the goods field.",
      "\"Red child's dress\" belongs to locker 7. Kashiwagi Natsuki. Only the contact field is erased."
    ],
    p3: [
      "Count the coins by kind. Five hundred, hundred, fifty, ten.",
      "In that order, the counts make four digits.",
      "The first count is correct. Once you recount, the coins have multiplied, so later counts will not work."
    ],
    endD: [
      "Open locker 7 with the key you found.",
      "The key was in the dryer's pocket.",
      "Return it and it dries. Dried, and then forgotten. You cannot choose which comes first."
    ],
    endE: [
      "A woman appears before the glass door.",
      "Take the coat from the half-open dryer.",
      "Give it to her. Once you do, there will be two handprints."
    ],
    endH: [
      "From loop 3 on, gather seven coins. Coins carry across loops.",
      "Look at the shelf of kept things in the back room. Every name becomes the same.",
      "In that state, put the laundry back into your own basket."
    ],
    hide: [
      "The place to hide is the locker in the back room.",
      "Hold your breath inside. Make no sound.",
      "Hide completely, and you become something kept. Your name will be washed again."
    ],
    mirror: [
      "The mirror at the washstand is fogged.",
      "Wipe it with your palm and read.",
      "After you read it, wipe again. The words change."
    ]
  };

  if (typeof module !== "undefined" && module.exports) module.exports = packs;
})(typeof globalThis !== "undefined" ? globalThis : this);
