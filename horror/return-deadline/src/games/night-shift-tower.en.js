/*
 * Tower Watch - game pack (en)
 * First-person horror set in an old housing complex on a night watch. Data only; the logic lives in engine.js.
 *
 * Contract:
 * - UMD style. Registers into globalThis.RETURN_DEADLINE_GAME_PACKS["night-shift-tower"].en
 * - ja and en share the same key set, the same IDs and the same array lengths, and every text is non-empty.
 * - Conditions and effects use only keys understood by engine.js.
 */
(function (root) {
  "use strict";

  var packs = (root.RETURN_DEADLINE_GAME_PACKS = root.RETURN_DEADLINE_GAME_PACKS || {});
  var game = (packs["night-shift-tower"] = packs["night-shift-tower"] || {});

  game.en = {
    meta: {
      title: "Tower Watch",
      subtitle: "There is no fourth floor. It exists only inside the water tower.",
      intro: [
        "Asagiri Housing Complex, Building Four. Fifty-seven years old, five floors, twenty units. The same name is on the bus stop down the hill.",
        "I am a night guard dispatched by a security company. Toru Kogure, thirty-eight. One night only.",
        "The guard before me, Mr. Tomioka, has not been reachable since the day before yesterday. All he left on the desk in the guardroom was a handover note.",
        "The note lists six rules for the rounds. At the bottom, in pencil: \"When it turns 4:44, sign the log and go home. Do not think about why.\"",
        "23:00. The gate light is out. Only one window in the whole building is lit.",
        "The fluorescent in the guardroom is only half on.",
        "The roster says six. I count five. Every one of them moved in decades ago.",
        "I do not yet know what this building has been collecting."
      ],
      rules: {
        posted: [
          "One. Four rounds: 23:00, midnight, 2:00, 4:00. On the 4:00 round, always check the rooftop water tower.",
          "Two. Count the names on the roster, then count the lit windows. On a night when they do not match, stop the rounds and wait in the guardroom until morning.",
          "Three. Do not take the elevator to the fourth floor. There is no business on the fourth floor.",
          "Four. Do not knock on the water tower. It will answer from inside.",
          "Five. In the underground parking, even if you see your own car, do not go near it.",
          "Six. At 4:44, when the phone rings, sign the patrol log and go home. Do not look back."
        ],
        cautions: [
          "Do not open the taps. On a night when water comes out, do not count it.",
          "Do not read the mailbox names aloud.",
          "Do not look into the elevator mirror on the fourth floor.",
          "Do not salute anyone who introduces himself as Tomioka.",
          "Do not drink the water tower's water. Drink the names."
        ]
      },
      characters: {
        watashi: { name: "Toru", full: "Toru Kogure", color: "#e7dcc6" },
        toki: { name: "Toki", full: "Toki Onodera", color: "#8fa99b" },
        tomioka: { name: "Tomioka", full: "Osamu Tomioka", color: "#b9a273" }
      },
      ui: {
        place: {
          guardroom: "Guardroom",
          corridor: "Shared Corridor",
          elevator: "Elevator",
          rooftop: "Rooftop / Water Tower",
          parking: "Underground Parking",
          archive: "Residents' Association Room"
        },
        time: {
          label: "Clock",
          open: "23:00 Rounds begin",
          closed: "Late rounds",
          deadline: "Sign by 04:44"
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
          title: "Title"
        },
        messages: {
          saved: "Saved.",
          loaded: "Loaded.",
          saveFailed: "Could not save.",
          autoSaved: "Autosaved.",
          itemAdded: "Obtained: {item}",
          itemFull: "You cannot carry any more. Put something down first.",
          corrosionUp: "Something inside your chest turned rough.",
          corrosionDown: "Your breath came back, a little.",
          wrong: "...That is not it.",
          solved: "Something clicked into place.",
          endingNew: "Ending collected.",
          endingSeen: "This ending is already collected.",
          vignetteNew: "A short side story has opened.",
          locked: "???",
          noSlot: "Empty slot.",
          overwrite: "Overwrite?",
          wrongPin: "Wrong code. You can try as many times as you like.",
          workDone: "Checks tonight: {done}",
          noItem: "You don't have that."
        }
      }
    },

    startScene: "guardroom",

    initialFlags: {
      f_keys: false,
      f_rules: false,
      f_roster: false,
      f_board: false,
      f_mail: false,
      f_door: false,
      f_toki: false,
      f_elev: false,
      f_four: false,
      f_climbed: false,
      f_hatch: false,
      f_tags: false,
      f_tag: false,
      f_tank: false,
      f_car: false,
      f_stone: false,
      f_minutes: false,
      f_member: false,
      f_returned: false,
      f_signed: false
    },

    scenes: {
      guardroom: {
        id: "guardroom",
        title: "Guardroom",
        place: "Entrance of Building Four",
        desc: [
          "The guardroom of Building Four. Six tatami mats, an iron desk, a black rotary phone, a key cabinet. A roster on the wall.",
          "One of the two fluorescents is on. Even that one is shivering.",
          "Hooks line the key cabinet. 101, 102 ... 404, 405. Only the 404 hook is without a key.",
          "On the desk, a handover note. The fountain-pen writing turns into pencil halfway down.",
          "Outside the window, the gate light is out. Only one window in the building is lit.",
          "The wall calendar is stopped on April 4th. The paper is too yellow to tell which year."
        ],
        descVariants: [
          {
            flags: ["f_keys"],
            desc: [
              "The key ring hangs at my hip. It rings with every step.",
              "It rings one more time than there are keys.",
              "The 404 hook is still empty. Only the shadow of a key hangs on it.",
              "The flashlight beam grazes the 404 row on the roster. Vacant, it says.",
              "One lit window. The same one as before."
            ]
          },
          {
            clockFrom: 1440,
            desc: [
              "Midnight has passed. The second hand of the guardroom clock has stopped.",
              "The receiver of the black phone floats a little above its cradle.",
              "The 404 row on the roster has been rubbed white.",
              "One more window is lit. Second floor, far left. It was dark before.",
              "There is a key on the 405 hook now. I did not return it."
            ]
          }
        ],
        ambient: "A faraway water sound from inside the black phone. The fluorescent hums.",
        actions: ["take_keys", "read_roster", "read_rules", "sign_log"],
        exits: ["corridor"]
      },
      corridor: {
        id: "corridor",
        title: "Shared Corridor",
        place: "Before the Mailboxes",
        desc: [
          "The shared corridor. The smell of oil and old tile. Three fluorescents along a long passage. Only one is on.",
          "Mailboxes on the left. A noticeboard on the right. At the far end, the elevator.",
          "Twenty mailboxes. Six plates with names.",
          "The notices on the board have faded colorless. They all look like the same date.",
          "The tiles underfoot still show a wiped trail. Still wet. Who, and when.",
          "At the far end, the elevator lit up by itself. Nobody called it."
        ],
        descVariants: [
          {
            flags: ["f_mail"],
            desc: [
              "In front of the mailboxes. The 404 plate is still face down.",
              "The metal on its back is oddly new. Every other plate is black with grime.",
              "Light from Miss Onodera's room spills into the corridor.",
              "There is one more notice on the board. \"Night guard, replacement.\" It was not there before.",
              "The elevator doors are stopped open."
            ]
          },
          {
            minCorrosion: 3,
            desc: [
              "The corridor is a little longer. The elevator feels three steps farther away.",
              "I walk three steps. It is exactly that much farther.",
              "All the mailbox plates look like the same handwriting.",
              "The notices on the board are watching me. The paper has creases shaped like eyes.",
              "The wiped trail on the floor follows my shoes."
            ]
          }
        ],
        ambient: "Fluorescent hum. Somewhere, water moving through a pipe.",
        actions: ["read_board", "check_boxes", "look_404", "talk_toki"],
        exits: ["guardroom", "elevator", "parking"]
      },
      elevator: {
        id: "elevator",
        title: "Elevator",
        place: "A Four-Person Box",
        desc: [
          "The elevator. Mirror doors. The mirror is fogged.",
          "The buttons are B1, 1, 2, 3, 5. Only the 4 is covered by a metal plate. Two screws.",
          "The inspection sticker. \"Last inspection, April, Showa 44.\" The letters are faded blue.",
          "It says four-person capacity. Over the fourth person's mark, a strip of white tape.",
          "The ceiling light is always a little late. While I wait for it, in the mirror, someone lights it first."
        ],
        descVariants: [
          {
            flags: ["f_four"],
            desc: [
              "The mirror is clear. It was fogged a moment ago.",
              "I am not in it. Only the fog on the door keeps my shape.",
              "The floor is wet. Water runs inward from the edge of my shoes.",
              "Only the 4 stays lit red. It will not go back out.",
              "The floor display is stuck on 4. The doors are closed."
            ]
          },
          {
            minCorrosion: 3,
            desc: [
              "In the mirror, I am taking off my name badge. The badge is still on my chest.",
              "The inspection sticker now bears this year. The month and day are today.",
              "The words four-person bleed at the fourth mark and read five-person.",
              "The ceiling light lags only over my head.",
              "From beyond the door, water. There is water under this elevator."
            ]
          }
        ],
        ambient: "The groan of cables. A quiet like someone waiting outside the doors.",
        actions: ["ride_up", "press_four"],
        exits: ["corridor", "rooftop"]
      },
      rooftop: {
        id: "rooftop",
        title: "Rooftop",
        place: "Below the Water Tower",
        desc: [
          "The rooftop. Wire mesh on all four sides. The smell of rust and night wind.",
          "The water tower stands here. Four round iron legs. Its belly shines white in the moonlight.",
          "A rusted staircase climbs along the tower. Partway up, a hatch.",
          "On the hatch, a small keypad. Four digits.",
          "On one leg of the tower, a plate: \"Asagiri Housing, Building Four, Water Tower - Tank No. 4.\"",
          "Tank No. 4. Then where are tanks one through three?",
          "From inside the tower, a low sound: gohhh. For moving water, it is too slow."
        ],
        descVariants: [
          {
            flags: ["f_hatch"],
            desc: [
              "The hatch is open. Warm air pours from its mouth.",
              "The smell of iron and old paper. Somewhere in it, the smell of the guardroom.",
              "Inside the tower's belly, paper shifts. The tags are turning.",
              "The night wind stirs my sleeve. In the sound of the sleeve, there is a gap the size of one name.",
              "Beyond the tower, the city lights sway like water."
            ]
          },
          {
            minCorrosion: 4,
            desc: [
              "The water tower has stretched taller. Taller than before.",
              "Four legs on the tower. I have four legs too. In shadow.",
              "\"Tank No. 4\" reads \"Burial No. 4.\"",
              "The keypad is covered in fingerprints that are already mine. I have not touched it.",
              "The moonlight is the color of water."
            ]
          }
        ],
        ambient: "The low sound of circulating water. Wind crossing the wire mesh.",
        actions: ["climb_tank", "open_hatch", "look_inside", "take_own_tag", "enter_tank"],
        exits: ["elevator"]
      },
      parking: {
        id: "parking",
        title: "Underground Parking",
        place: "Before the Space Numbers",
        desc: [
          "Underground parking. Fluorescents at even intervals on the low concrete ceiling.",
          "Cars line the spaces. All dusty, all with tires half sunk into the concrete.",
          "On the wall, a cornerstone. Gold letters on white stone.",
          "At the back, the door to the Residents' Association room. A sign hangs on it.",
          "Oil stains underfoot. They are regular, and every fourth one is larger.",
          "Water runs in the drain. A thin, endless trickle. I cannot see where it goes."
        ],
        descVariants: [
          {
            flags: ["f_car"],
            desc: [
              "The hood of the black sedan is still warm.",
              "Only the paint on space 404 is new.",
              "The drain sounds closer than before. Right under where I stand.",
              "Light leaks from the door of the association room. Nobody went in.",
              "The letters on the cornerstone are slightly wet. As if the stone were sweating."
            ]
          },
          {
            flags: ["f_stone"],
            desc: [
              "Before the cornerstone. I trace the letters. Under the gold leaf, older letters.",
              "\"Former Asagiri Waterworks, Taisho 9.\"",
              "I trace the thin pipe under the stone. It is warm.",
              "The pipe climbs the wall, crosses the ceiling, and heads toward the water tower.",
              "The water in the drain is flowing backward. The stain spreads in a circle, avoiding my shoes."
            ]
          }
        ],
        ambient: "The hum of fluorescents. Far off, the pump stops once, then starts again.",
        actions: ["inspect_car", "read_stone"],
        exits: ["corridor", "archive"]
      },
      archive: {
        id: "archive",
        title: "Residents' Association Room",
        place: "Before the Partition Shelves",
        desc: [
          "The association room. A folding table, chairs. On the wall, group photos by year.",
          "Every photo has the same faces. Every photo has exactly one empty chair.",
          "At the back, a wooden partition shelf. Twenty small boxes. Numbers from 101 to 405.",
          "Envelopes in the boxes. Not names on the envelopes. Dates.",
          "A ledger on the table, and a dim lamp. The lamp cord does not end in this room. It goes into the wall.",
          "Under the photos, a small frame. \"Association founded, April 4, Showa 44.\""
        ],
        descVariants: [
          {
            flags: ["f_minutes"],
            desc: [
              "The record book lies open. Its leather cover is swollen into the shape of a hand.",
              "One envelope on the shelf is half out. The box at my shoulder height. 404.",
              "In the photos, only today's has two empty chairs.",
              "The lamp is a little brighter. I have two shadows.",
              "My fingerprints are already on the ledger, before I have touched it."
            ]
          },
          {
            clockFrom: 1440,
            desc: [
              "Midnight in the association room. Every face in the photos is looking down.",
              "The envelopes on the shelf all tremble at once.",
              "Only the \"44\" in the framed date has lost its gold.",
              "A page of the ledger turns by itself.",
              "From the drain outside the door, water. It becomes the sound of footsteps coming up."
            ]
          }
        ],
        ambient: "The low hum of the lamp. The dry rustle of envelopes.",
        actions: ["read_minutes", "match_roster", "return_tags"],
        exits: ["parking"]
      }
    },
    actions: {
      take_keys: {
        id: "take_keys",
        label: "Take the keys and the flashlight",
        scene: "guardroom",
        oneTime: true,
        consume: false,
        effects: { addItems: ["Flashlight"], setFlags: { f_keys: true } },
        text: [
          "I take the key ring from the cabinet. Heavy. Tags with room numbers.",
          "101, 102 ... 403. Only the 404 tag is blank.",
          "There is no key on the hook. When I touch the hook, it is slightly warm.",
          "A flashlight in the desk drawer. The batteries still work. I switch it on: an orange beam.",
          "Dust wheels slowly in the light. Its turning is regular, like a fan.",
          "I hang the keys at my hip. They ring. One more key than the hooks had."
        ]
      },
      read_roster: {
        id: "read_roster",
        label: "Read the resident roster",
        scene: "guardroom",
        consume: false,
        effects: { setFlags: { f_roster: true } },
        text: [
          "The roster on the wall. The heading: \"Asagiri Housing, Building Four - Resident Roster.\"",
          "101: Toki Onodera. Moved in Showa 40.",
          "203: Genzo Hayase. Moved in Showa 44.",
          "302: Kiyo Mimura. Moved in Heisei 2.",
          "401: Teru Oba. Moved in Heisei 12.",
          "403: Minoru Hasegawa. Moved in Heisei 30.",
          "404: Vacant. 405: Vacant.",
          "At the top: \"Residents: six.\" I count five names.",
          "There is no sixth row. But the paper holds the impression of a sixth name, written over and over from above."
        ]
      },
      read_rules: {
        id: "read_rules",
        label: "Read the handover rules",
        scene: "guardroom",
        consume: false,
        effects: { setFlags: { f_rules: true } },
        text: [
          "Mr. Tomioka's note. The fountain-pen writing turns to pencil halfway.",
          "\"Four rounds. 23:00, midnight, 2:00, 4:00. At 4:00, the roof. Watch the water tower.\"",
          "\"Count the roster, count the lit windows. If they do not match, wait in the guardroom until morning.\"",
          "\"Do not go to the fourth floor of the elevator. There is no business on the fourth floor.\"",
          "\"Do not knock on the water tower. It answers from inside.\"",
          "\"In the basement, even if you see your own car, do not approach.\"",
          "\"At 4:44, when the phone rings, sign and go home. Do not think about why.\"",
          "On the back of the note, one more line. \"Do not open the taps.\""
        ]
      },
      sign_log: {
        id: "sign_log",
        label: "Sign the patrol log",
        scene: "guardroom",
        consume: false,
        effects: { setFlags: { f_signed: true }, time: 1724 },
        text: [
          "The patrol log. The date column has held the same date for decades. April 4.",
          "Only the \"No abnormalities\" column is new each day.",
          "I write my name in the name column. The pen is a little heavy.",
          "The moment I finish, the black phone rings. One ring.",
          "I look at the clock. 4:44. A moment ago it was another time.",
          "Outside the window, the fog thickens slightly.",
          "I close the log. I do not look back."
        ]
      },
      read_board: {
        id: "read_board",
        label: "Read the noticeboard",
        scene: "corridor",
        consume: false,
        effects: { setFlags: { f_board: true } },
        text: [
          "The noticeboard. Association notices pinned in layers.",
          "\"April 4: Association meeting.\" \"April 4: Water tower cleaning.\" \"April 4: Night guard replacement.\"",
          "All dated this year, yet every sheet is faded.",
          "The newest-looking sheet: \"The fourth floor is not in use. No entry.\"",
          "Under it, in pencil: \"There is no fourth floor. Only water.\"",
          "An arrow points to the elevator. The tip of the arrow is wet."
        ]
      },
      check_boxes: {
        id: "check_boxes",
        label: "Check the mailboxes",
        scene: "corridor",
        oneTime: true,
        consume: false,
        effects: { addItems: ["The 404 Nameplate"], setFlags: { f_mail: true } },
        text: [
          "Mailboxes. 101 through 405.",
          "Six plates with names. Onodera, Hayase, Mimura, Oba, Hasegawa ... and one more.",
          "Only the 404 plate is face down. The dust around it has been wiped away.",
          "I turn the plate up. The fluorescent goes out.",
          "In the dark, letters brush the pad of my thumb. Engraved. Careful, formal characters.",
          "The next light comes on. The plate is still face down. I pick it up. Cold. Thick.",
          "I have to check it against the guardroom roster. The note said there is a table for that in the association room."
        ]
      },
      look_404: {
        id: "look_404",
        label: "Look at unit 404",
        scene: "corridor",
        oneTime: true,
        consume: false,
        requires: { flags: ["f_mail"] },
        effects: { setFlags: { f_door: true } },
        text: [
          "The door of unit 404. Old. The paint is newer than on the other units.",
          "A newspaper is stuck in the mail slot. April 4, Showa 44.",
          "Light leaks from the peephole. Someone is inside.",
          "I put my ear to the door. Water. Not a tap. Something thicker.",
          "Thump. From the inside. At the height of my ear.",
          "I do not answer. I think the note said not to.",
          "Back in the corridor, I turn around. The peephole is stopped from the outside. With a round, damp fingerprint."
        ]
      },
      talk_toki: {
        id: "talk_toki",
        label: "Speak to the woman on the chair",
        scene: "corridor",
        oneTime: true,
        consume: false,
        effects: { setFlags: { f_toki: true }, corrosion: -1 },
        text: [
          "A folding chair in front of the mailboxes. An old woman with a bent back sits there. An umbrella in her lap.",
          "Toki: So you are tonight's guard.",
          "Toru: ...Miss Onodera. You're in unit 101, aren't you?",
          "Toki: You read the roster well. But my room isn't 101. The roster just says it is.",
          "Toki: This building collects names. In the water tower. Once you leave your name here, you cannot leave your room.",
          "Toki: Fifty years ago, I left mine too. I forgot to ever come and take it back.",
          "Toki: Your name is already here, isn't it?",
          "Toru: ...",
          "Toki: Don't look like that. You can get it back. If you return all of it.",
          "Toki: But someone who returns all of it returns their own name too. If you can bear that.",
          "Toki: Tea? It's warm.",
          "I take the cup. It has just the right weight in my hand.",
          "Toki: I'll be waiting here. I have waited fifty years for the names to come back.",
          "There is no shadow under her chair."
        ]
      },
      ride_up: {
        id: "ride_up",
        label: "Ride up to the fifth floor",
        scene: "elevator",
        consume: true,
        effects: { setFlags: { f_elev: true } },
        text: [
          "I press 5. The doors close. In the mirror, I close a beat late.",
          "Second floor. Third. The number turns to 4.",
          "I did not press it. Yet the elevator stops on the fourth floor.",
          "The doors open. A corridor. The same corridor.",
          "Mailboxes, a noticeboard, and the still-wet wiping trail on the tiles underfoot.",
          "What is different is the board. Every notice is dated today. \"April 4: Association meeting.\" \"April 4: The clearance rite.\" \"April 4: Night guard replacement.\"",
          "At the far end of the corridor, a person stands. Facing the wall. Not moving.",
          "They are wearing the same uniform as me.",
          "The doors close. We go to the fifth floor. The display stays on 4.",
          "The doors open on five. Only the stair light is on."
        ]
      },
      press_four: {
        id: "press_four",
        label: "Unscrew the cover over the 4 button",
        scene: "elevator",
        oneTime: true,
        consume: true,
        requires: { flags: ["f_elev"] },
        effects: { setFlags: { f_four: true }, corrosion: 1 },
        text: [
          "I turn the screws of the metal cover with a coin. Two of them. The cover falls.",
          "The 4 button. I press it. It glows red.",
          "The elevator does not rise or fall. It moves as if sinking.",
          "The numbers vanish from the display. The mirror turns gritty and clouded.",
          "The doors open.",
          "It is not a corridor. A round room of tile. The ceiling is low. Water covers half the floor.",
          "The water is black. White paper floats in it. Name tags. Hundreds.",
          "One drifts over and presses itself against the mirror.",
          "\"Toru Kogure.\"",
          "The doors close. The sound of water goes on behind them for a while.",
          "Back on the first floor, the floor is wet. It smells of iron."
        ]
      },
      climb_tank: {
        id: "climb_tank",
        label: "Climb the water tower stairs",
        scene: "rooftop",
        consume: false,
        effects: { setFlags: { f_climbed: true } },
        text: [
          "I climb. Each step rings. It sounds like someone climbing down.",
          "I stand before the hatch. A thin film covers the keypad. Someone has touched it many times.",
          "I put my hand on the tower's belly. Warm. As warm as bathwater at night.",
          "I press my ear to it. Ripples inside. Between the ripples, voices. Many voices, saying names.",
          "I cannot make them out. I cannot make them out, yet I feel called.",
          "I think I would recognize my own name. I don't want to."
        ]
      },
      open_hatch: {
        id: "open_hatch",
        label: "Work the hatch keypad",
        scene: "rooftop",
        oneTime: true,
        consume: false,
        requires: { flags: ["f_climbed"] },
        puzzle: "p1",
        effects: { setFlags: { f_hatch: true } },
        text: [
          "The keypad. Four digits. Under the grime, small carved letters. \"The founding day.\"",
          "I enter four digits."
        ]
      },
      look_inside: {
        id: "look_inside",
        label: "Look inside the hatch",
        scene: "rooftop",
        oneTime: true,
        consume: true,
        requires: { flags: ["f_hatch"] },
        effects: { addItems: ["Bundle of Name Tags"], setFlags: { f_tags: true }, corrosion: 1 },
        text: [
          "I look in through the hatch. Dark. I lower the flashlight.",
          "Water. Black water, filling the tower's belly.",
          "White paper floats on the surface. Name tags. Hundreds. Thousands.",
          "I pick one up. \"Genzo Hayase.\" A Showa 44 stamp at the edge.",
          "Another. \"Kiyo Mimura.\" \"Teru Oba.\" \"Minoru Hasegawa.\" All names from the roster.",
          "The water does not ripple. No wind, yet the tags turn slowly.",
          "I point the light down. There is a face at the bottom of the water. Looking up. My face. Younger.",
          "I look away. I scoop a handful of tags. The water will not let go of my fingers. I pull, and it stretches like thread, and snaps.",
          "I pocket the bundle. It is warm, though it is not wet."
        ]
      },
      take_own_tag: {
        id: "take_own_tag",
        label: "Pull out my own name tag",
        scene: "rooftop",
        oneTime: true,
        consume: false,
        requires: { flags: ["f_tags"] },
        effects: { setFlags: { f_tag: true }, addItems: ["My Name Tag"] },
        text: [
          "One tag in the bundle is dry.",
          "\"Toru Kogure.\" The date field says today.",
          "When I pull, the bundle resists. A name stretches.",
          "It comes free. The bundle is suddenly light.",
          "I put my tag in my inner pocket. Cold against my chest.",
          "The sound of water inside the tower stops. As if I have stopped being the listener.",
          "I can never return all of them now. One is missing from the bundle."
        ]
      },
      enter_tank: {
        id: "enter_tank",
        label: "Enter the water",
        scene: "rooftop",
        oneTime: true,
        consume: false,
        requires: { flags: ["f_hatch"] },
        effects: { setFlags: { f_tank: true }, time: 1724 },
        text: [
          "I grip the rim of the hatch. The water is still as a mirror.",
          "I put a foot in. Warm. Not cold.",
          "The water does not reach my chest. It is as shallow as the number of names.",
          "The floating tags gather around me. They cling to my arms like film.",
          "The face at the bottom smiles. With my face.",
          "I try to turn back. My feet kick the water. There is no sound.",
          "Outside the tower, the pump starts. The sound of 4:44.",
          "They took my name back. Which name it was, I no longer know."
        ]
      },
      inspect_car: {
        id: "inspect_car",
        label: "Look at the car in space 404",
        scene: "parking",
        oneTime: true,
        consume: true,
        effects: { setFlags: { f_car: true } },
        text: [
          "I read the space numbers before I can stop myself. 101, 203 ... 404.",
          "One car in 404. A black sedan.",
          "A parking slip under the windshield wipers. \"Toru Kogure.\" My name.",
          "I came by bicycle. I don't own a car.",
          "I go closer. I shouldn't have. The hood is warm.",
          "I look into the driver's seat. Nobody. The cushion is pressed into my shape.",
          "A security uniform on the passenger seat. The same cut as the one I wear.",
          "A can of tea on the dashboard. Not a cup. A can.",
          "Fingerprints on the wheel. The fingers are the same length as mine.",
          "The dashboard clock moves. It reads 4:43. It is not that time yet.",
          "I step away from the car. Behind me, the door locks click open."
        ]
      },
      read_stone: {
        id: "read_stone",
        label: "Read the cornerstone",
        scene: "parking",
        consume: false,
        effects: { setFlags: { f_stone: true } },
        text: [
          "The cornerstone. Gold letters on white stone.",
          "\"Asagiri Housing, Building Four. Completed April 4, Showa 44.\"",
          "\"Erected by the Asagiri Housing Association.\"",
          "A thin pipe comes out beneath the stone. It climbs the wall toward the water tower.",
          "I put my ear to the pipe. Water. And in it, names. A voice reading the name of 101.",
          "The voice is mine.",
          "On the back of the stone, carved marks. Old letters. \"Former Asagiri Waterworks, Taisho 9.\"",
          "Since Taisho 9, this has been a place of water.",
          "In Showa 44, they built a housing complex on top of it."
        ]
      },
      read_minutes: {
        id: "read_minutes",
        label: "Read the association record book",
        scene: "archive",
        oneTime: true,
        consume: true,
        effects: { setFlags: { f_minutes: true } },
        text: [
          "The association record book. Leather cover, swollen into the shape of a hand.",
          "The oldest page. \"April 4, Showa 44. Building Four completed. On the same day, the water tower is renamed Tank No. 4. The fourth floor is made the interior of the tank.\"",
          "\"Those who dwell on the fourth floor shall leave their name tags in the tank. With tags, the building answers, and the water never fails.\"",
          "\"The names left in trust are exchanged, one each year. The incoming keeper consents by signing the patrol log.\"",
          "I turn pages. Every year, April 4. The same words. Only the names accumulate.",
          "\"The clearance rite. Return the name tags of every unit to its box. The last tag goes to unit 404. The one who returns them loses their name. The building becomes quiet.\"",
          "\"Those who choose not to return them will receive the next keeper. The next keeper also has a name tag.\"",
          "The newest page. Ink still wet. \"April 4. Night guard, Toru Kogure. Handover.\"",
          "My name, written before I arrived."
        ]
      },
      match_roster: {
        id: "match_roster",
        label: "Check the nameplate against the roster",
        scene: "archive",
        oneTime: true,
        consume: true,
        requires: { items: ["The 404 Nameplate"], flags: ["f_roster"] },
        puzzle: "p2",
        effects: { setFlags: { f_member: true } },
        text: [
          "I open the ledger and lay out the plates.",
          "One by one, against the guardroom roster.",
          "101, 203, 302, 401, 403. Five of them match the roster, letter for letter.",
          "The 404 plate. On the roster, 404 is vacant.",
          "The letters on the plate. \"Toru Kogure.\"",
          "There is an impression in the 404 column of the ledger. A name written and erased, over and over.",
          "Eraser crumbs between the pages. Fresh ones."
        ]
      },
      return_tags: {
        id: "return_tags",
        label: "Return every name tag to its owner",
        scene: "archive",
        oneTime: true,
        consume: false,
        requires: { items: ["Bundle of Name Tags"], flags: ["f_minutes"], notFlags: ["f_tag"] },
        effects: { setFlags: { f_returned: true }, removeItems: ["Bundle of Name Tags"], time: 1724 },
        text: [
          "I stand before the partition shelf. The boxes are numbered 101 through 405.",
          "One tag at a time from the bundle.",
          "Mr. Hayase goes to 203. Ms. Mimura goes to 302.",
          "With every tag, somewhere in the building, one tap closes.",
          "Mr. Oba. Mr. Hasegawa. Miss Onodera's tag goes to 101.",
          "Last, 404. The box is empty, with fresh eraser crumbs at the bottom.",
          "I put my own tag in. My hand hesitates, once.",
          "In the last line of the record book, I write: \"April 4. All units cleared.\" I seal it with the association's stamp, not my signature.",
          "The moment the stamp lands, the pump on the roof stops.",
          "Quiet. For the first time, no water.",
          "I look at the clock. 4:44. When did that happen.",
          "In the corridor, Miss Onodera stands with her umbrella. The chair is folded.",
          "Toki: ...Ah. At last. Fifty years is a long time.",
          "She bows to me and goes down the stairs. The tip of her umbrella thins, a step at a time."
        ]
      }
    },
    puzzles: {
      p1: {
        id: "p1",
        kind: "pin",
        title: "The Water Tower Hatch",
        keypad: {
          prompt: [
            "Four-digit code.",
            "Small letters carved into the rim of the hatch: \"The founding day.\""
          ],
          code: "0404",
          hints: [
            "The key to the water tower comes from the association's founding day.",
            "The association's records are in the underground association room.",
            "April 4, Showa 44. Two digits each for month and day: 0404."
          ],
          correct: [
            "0, 4, 0, 4.",
            "Beep, beep, beep, beep.",
            "Inside the hatch, a latch lets go.",
            "The heavy cover lifts by itself.",
            "Warm air pours out. The smell of iron, and old paper."
          ],
          wrong: [
            "A low buzz.",
            "For a moment, every character on the keypad looks like a 4.",
            "...Wrong. I can try again. It costs no time."
          ],
          after: [
            "On the inside of the hatch, one more line. \"Do not drink the water. Drink the names.\""
          ]
        }
      },
      p2: {
        id: "p2",
        kind: "ledger",
        title: "Checking the Nameplates",
        hint: "Roster excerpt: 101 Toki Onodera / 203 Genzo Hayase / 302 Kiyo Mimura / 401 Teru Oba / 403 Minoru Hasegawa / 404 vacant. Among the plates, choose the unit that is not on the roster.",
        ledgerCards: [
          { member: "101", name: "Toki Onodera", phone: "Resident since Showa 40" },
          { member: "203", name: "Genzo Hayase", phone: "Resident since Showa 44" },
          { member: "302", name: "Kiyo Mimura", phone: "Resident since Heisei 2" },
          { member: "401", name: "Teru Oba", phone: "Resident since Heisei 12" },
          { member: "403", name: "Minoru Hasegawa", phone: "Resident since Heisei 30" },
          { member: "404", name: "Toru Kogure", phone: "Resident since this year" },
          { member: "405", name: "―", phone: "―" }
        ],
        answer: "404",
        identify: [
          "The 404 plate turns by itself on the ledger.",
          "404 is vacant on the roster. Yet the plate has a name.",
          "Toru Kogure. Me.",
          "I trace the impression with my finger. The letters of the name are pressed into the paper in the shape of a finger.",
          "Someone wrote this and erased it, many times. Only the first stroke, which could never be erased, is dark.",
          "I came to this building tonight for the first time. For the first time. Surely.",
          "A photograph is tucked under the ledger's edge. A group photo. One empty chair. On the floor before it, two shadows."
        ],
        wrong: [
          "I compare the plates with the roster again.",
          "Five of them match, letter for letter.",
          "I should choose the unit that is not on the roster."
        ]
      }
    },
    endings: {
      A: {
        id: "A",
        title: "Patrol Log",
        kind: "bad",
        hint: "Sign the patrol log and end the night.",
        text: [
          "I close the log and leave the guardroom. I do not return the keys. I no longer know which hook they belong to.",
          "Corridor. Mailboxes. The name plates have multiplied. Six have become twenty.",
          "All of them say \"Toru Kogure.\" The handwriting differs. A child's hand, brush strokes, my hand, my hand, my hand.",
          "I pass the elevator. In the mirror, a man in uniform. Older than me.",
          "The man says, \"Good work tonight. I'll take it from here.\"",
          "Outside, fog. The gate light is on. It was out before.",
          "The black sedan is in the parking lot. The engine is running.",
          "I get in. Somehow I know where the key goes.",
          "In the rearview mirror, the water tower. In one of its windows, somebody waves. Wearing my uniform.",
          "I pull out. Asagiri Housing shrinks into the fog.",
          "At home, the nameplate on my door says \"Osamu Tomioka.\"",
          "I try to remember my own name. What comes is \"404.\"",
          "The next night, a new handover note lies on the guardroom desk. In my handwriting. \"Four rounds. Do not go to the fourth floor.\""
        ]
      },
      B: {
        id: "B",
        title: "Water Tower",
        kind: "bad",
        hint: "Open the hatch and go into the water.",
        text: [
          "Inside the water, it is quiet. Not cold, not hard to breathe.",
          "Name tags circle my face. All of them say my name.",
          "The face at the bottom looks up at me. A younger me. From before I knew my name.",
          "\"I'm returning it,\" says the face.",
          "I returned it. What it was, I do not know.",
          "The pump turns. The tags flow into the pipes.",
          "The taps of 101. The taps of 203. Out of every tap, I go out.",
          "In the morning, the residents run the water. It tastes faintly of iron.",
          "Nobody drinks it. The water nobody drinks keeps calling a name through the pipes.",
          "The hatch of the water tower is shut. Nobody can open it from the inside."
        ]
      },
      C: {
        id: "C",
        title: "Name Tag",
        kind: "normal",
        hint: "Pull only your own tag from the bundle, then end the night.",
        text: [
          "I go back to the guardroom with my tag against my chest.",
          "I sign the log. The pen resists, then writes obediently.",
          "The phone does not ring. The clock says 4:44, but there is no bell.",
          "Outside, the fog is thin. The gate light burns in the distance.",
          "Miss Onodera is in front of the mailboxes. Her umbrella on her knees.",
          "Toki: You're taking it home.",
          "Toki: Mine is fine now. I waited fifty years.",
          "I nod. I despise myself a little for nodding.",
          "I ride my bicycle. The pedals are terribly light.",
          "At home, I set the tag on my desk. There is my name. \"Toru Kogure.\"",
          "I wake in the middle of the night. There are more tags on the desk. Two. Three.",
          "All of them are my name. One for every room in the building.",
          "Tomorrow, the dispatch call will come again. Asagiri Housing, Building Four. One vacancy."
        ]
      },
      D: {
        id: "D",
        title: "Clearance",
        kind: "true",
        hint: "Return every name tag to its owner's box, including your own. Do not pull yours out first.",
        text: [
          "The last tag settles into its box. 404.",
          "I press the seal into the record book. The pump on the roof stops.",
          "Quiet. For the first time, no water.",
          "The corridor. Miss Onodera stands with her umbrella. The chair is folded.",
          "Toki: Fifty years I waited. It was long.",
          "Toki: You left your name in 404. ...A shame to waste it.",
          "I laughed. With no name, I could laugh. With a name, I don't think I could have.",
          "At the entrance, Miss Onodera dissolved into the fog. It looked as if the fog had come for her.",
          "The key cabinet in the guardroom is empty. The roster is blank. The black phone's cord is unplugged.",
          "Outside, every window of Asagiri Housing is dark. For the first time in fifty years, all of them.",
          "The elevator display is stuck on 4. The doors are open. An empty box, open.",
          "I ride my bicycle. The pedals turn slowly.",
          "At the bus stop down the hill, a person is waiting. They look at me and say good morning. Without a name.",
          "I say good morning back.",
          "A morning without a name is, unexpectedly, quiet."
        ]
      }
    },
    endingRules: [
      { id: "D", requires: { flags: ["f_returned"] } },
      { id: "B", requires: { flags: ["f_tank"] } },
      { id: "C", requires: { flags: ["f_tag"] } },
      { id: "A", requires: {} }
    ],
    vignettes: [
      {
        id: "v_tomioka",
        title: "Tomioka's Last Night",
        unlock: { endings: ["A"] },
        unlockLabel: "After END-A",
        text: [
          "Half of Mr. Tomioka's note was fountain pen, half pencil.",
          "The fountain pen stops at April 4 of last year. The pencil goes on every day after.",
          "\"Went to the fourth floor. Water. I saw the names.\"",
          "\"Pulled one out. Just one. Put it in 404.\"",
          "\"After that, the water rose. By the weight of my name.\"",
          "\"I can't pull anymore. The name is heavier than I am.\"",
          "The last page is blank. Only the pencil is left, worn short, on the desk.",
          "Ten fingernail marks on the inside of the hatch. From the inside."
        ]
      },
      {
        id: "v_toki",
        title: "The First Resident",
        unlock: { endings: ["D"] },
        unlockLabel: "After END-D",
        text: [
          "Toki Onodera came to Building Four in Showa 40, at twenty-two.",
          "The water tower was finished four years later. She was asked to mind the water.",
          "\"Only for a year,\" they said. The year became fifty.",
          "Her name was in box 101. But the boxes are exchanged every year.",
          "To get a name back, someone had to return all of them.",
          "She waited. For someone to come. For someone who would not begrudge their own name.",
          "This year, someone came.",
          "She walked into the fog. For the first time in fifty years, to a place where no one calls her name."
        ]
      }
    ],
    hints: {
      p1: [
        "The keypad is on the water tower hatch on the roof. Four digits.",
        "The carved words say \"the founding day.\" The date is in the association records.",
        "April 4, Showa 44. Month and day only: 0404. Leave out the era."
      ],
      p2: [
        "The 404 plate is in the mailbox in the corridor. Face down.",
        "Check it against the guardroom roster. 404 is vacant on the roster.",
        "The unit that is not on the roster is 404. The name on the plate is yours."
      ],
      endC: [
        "If you pull your own tag from the bundle, you can no longer return all of them.",
        "End the night by signing the patrol log while you still hold your own tag.",
        "Hold on to your name, and the building waits for the next person. Whether that is wrong, I can't say."
      ],
      endD: [
        "The clearance rite is written in the association records. Return every tag to its box.",
        "To return them, you need the bundle of tags and to have read the records.",
        "The last tag goes to 404. Yours too. If you pull yours out first, it can't be undone."
      ]
    }
  };

  if (typeof module !== "undefined" && module.exports) module.exports = packs;
})(typeof globalThis !== "undefined" ? globalThis : this);
