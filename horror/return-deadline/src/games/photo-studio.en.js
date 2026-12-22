/*
 * Developing - game pack (en)
 * First-person horror set in an old photo studio and its darkroom. Data only; the logic lives in engine.js.
 *
 * Contract:
 * - UMD style. Registers into globalThis.RETURN_DEADLINE_GAME_PACKS["photo-studio"].en
 * - ja and en share the same key set, the same IDs and the same array lengths, and every text is non-empty.
 * - Conditions and effects use only keys understood by engine.js.
 * - Item strings (e.g. "ネガ") are logical IDs shared with the ja pack (they live in saves and in
 *   requires/effects), so they stay identical across languages. All prose refers to them in English
 *   ("the negative"); only the ID itself is untranslated.
 */
(function (root) {
  "use strict";

  var packs = (root.RETURN_DEADLINE_GAME_PACKS = root.RETURN_DEADLINE_GAME_PACKS || {});
  var game = (packs["photo-studio"] = packs["photo-studio"] || {});

  game.en = {
    meta: {
      title: "Developing",
      subtitle: "The person in the photograph is always me.",
      startScene: "counter",
      intro: [
        "Koyo Photo Studio stands at the far end of the shopping arcade. Only the two characters for \"photographs\" on the yellow sign are still new.",
        "I'm Mio Hayase, twenty-four. I can't build a darkroom in my apartment, so I rent the one here.",
        "Tonight the owner, Mr. Fukase, called me in. He handed me a small steel canister with a single roll of film inside.",
        "\"Please develop just this one. It's yours, after all.\"",
        "\"When you're done, open the door to the back room. The code is in the ledger.\"",
        "That was all he said before he left. As I saw him out, I thought his shadow split in two.",
        "23:00. The red safelight is on. The smell is vinegar, old paper, and something faintly sweet.",
        "I open the canister. The film has already been exposed."
      ],
      rules: {
        posted: [
          "One. When the red light goes out, keep your eyes closed and face the wall.",
          "Two. Do not bring your face close to the developer. The surface always shows one more face than your own.",
          "Three. Do not count the prints on the drying line. They multiply by whatever you count.",
          "Four. Do not look through the enlarger lens with your own face.",
          "Five. Once the back room door is opened, it will not open from the inside."
        ],
        cautions: [
          "Do not let anyone sit in the studio chair. Photograph only the empty chair.",
          "Do not rewrite the last page of the ledger.",
          "Look at the envelopes in the film rack by name. If you find your own name, do not call it.",
          "Do not dry prints in front of a mirror.",
          "At 4:44, stop every development."
        ]
      },
      characters: {
        mio: { name: "Mio", full: "Mio Hayase", color: "#e7dcc6" },
        fukase: { name: "Fukase", full: "Koyo Fukase", color: "#b9a273" },
        copy: { name: "The Other", full: "The Other Me", color: "#c9c4d6" }
      },
      ui: {
        place: {
          counter: "Front Desk",
          studio: "Studio",
          archive: "Film Rack",
          darkroom: "Darkroom",
          backroom: "Back Room"
        },
        time: {
          label: "Clock",
          open: "23:00 Development begins",
          closed: "Darkroom",
          deadline: "Development ends 04:44"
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
          corrosionUp: "Something grates behind your ribs.",
          corrosionDown: "Your breath comes back, a little.",
          wrong: "…Wrong.",
          solved: "Something clicks into place.",
          endingNew: "Ending collected.",
          endingSeen: "This ending is already collected.",
          vignetteNew: "A short side story has opened.",
          locked: "???",
          noSlot: "Empty slot.",
          overwrite: "Overwrite?",
          wrongPin: "Wrong code. You can try as many times as you like.",
          workDone: "Tonight's developments {done}/6",
          noItem: "You don't have that."
        }
      }
    },
    scenes: {
      counter: {
        id: "counter",
        title: "Front Desk",
        place: "Before the glass case",
        desc: [
          "The reception counter. Sample photographs fill the glass case: children in formal wear, first days of school, weddings. Every face resembles mine, just a little.",
          "At the edge of the case, an old call bell. The brass is blackened with the grease of hands.",
          "On the counter, a portrait ledger. Its leather cover curls upward.",
          "On the wall, a portrait of the owner. Koyo Fukase, the caption reads. The man in the photograph is far younger than he is now.",
          "Two ways lead inward. The door to the studio, and the curtain to the film rack.",
          "One fluorescent tube is half dead. It blinks on, blinks off."
        ],
        descVariants: [
          {
            flags: ["f_shelf"],
            desc: [
              "Back at the counter. There is one more sample photograph than before.",
              "The new one is a picture of me. I'm standing at the counter, looking this way.",
              "The last page of the ledger has turned with no wind.",
              "I think the portrait of Mr. Fukase on the wall just smiled.",
              "Beyond the curtain, an envelope falls."
            ]
          },
          {
            minCorrosion: 2,
            desc: [
              "Every face in the sample photographs is turned toward me.",
              "The child in formal wear, the wedding couple - all my face.",
              "The call bell is shaking by itself. It makes no sound.",
              "The pages of the ledger turn quickly. There are no fingers to be seen.",
              "The fluorescent lights go out ahead of me, one by one."
            ]
          }
        ],
        ambient: "The call bell rings, faintly. No one has touched it.",
        actions: ["read_notice", "read_ledger", "eat_candy", "move_counter_studio", "move_counter_archive"],
        exits: ["studio", "archive"]
      },
      studio: {
        id: "studio",
        title: "Studio",
        place: "Before the backdrop",
        desc: [
          "The studio. A backdrop with painted clouds. A wooden chair. A large bellows camera on a tripod.",
          "The camera always points at the chair. No one is sitting in it.",
          "Two flash umbrellas. Inside one, a handprint.",
          "On the floor, a rectangular mark where a carpet used to be. There was a bigger desk here once, apparently.",
          "A black focusing cloth hangs over the back of the camera."
        ],
        descVariants: [
          {
            flags: ["f_shot"],
            desc: [
              "The studio. The seat of the chair is dented.",
              "No one sat there, and yet the dent does not rise.",
              "The focusing cloth lies on the floor. It was hanging when I arrived.",
              "One of the flash umbrellas fires. Soundlessly.",
              "The print on the floor is already dry."
            ]
          }
        ],
        ambient: "The shutter travels halfway, then returns, by itself.",
        actions: ["photograph_chair", "move_studio_counter"],
        exits: ["counter"]
      },
      archive: {
        id: "archive",
        title: "Film Rack",
        place: "The wall of envelopes",
        desc: [
          "The film rack. Floor-to-ceiling shelves, packed with brown envelopes.",
          "Each envelope has a name and a year written on it in pencil.",
          "The air smells of vinegar. Mr. Fukase told me old film turns sour.",
          "A step stool under the shelves. One leg is a folded wad of paper.",
          "At the far end, the darkroom door. A small red lamp below its handle."
        ],
        descVariants: [
          {
            flags: ["f_shelf"],
            desc: [
              "The shelf I took my envelope from. The gap, a finger wide, is still there.",
              "The envelopes on either side lean toward me, little by little.",
              "The smell of vinegar thickens.",
              "The red lamp on the darkroom door blinks.",
              "Deep in the shelves, someone breathes a short 'ah.'"
            ]
          }
        ],
        ambient: "The envelopes rustle, dry. I hold my breath so no one calls my name.",
        actions: ["search_shelf", "move_archive_counter", "move_archive_darkroom"],
        exits: ["counter", "darkroom"]
      },
      darkroom: {
        id: "darkroom",
        title: "Darkroom",
        place: "Inside the red light",
        desc: [
          "The darkroom. A red safelight. Three trays. An enlarger. A drying line.",
          "The trays hold developer, stop bath, fixer. None of the surfaces move.",
          "Under the enlarger, the easel. The timer hand rests at zero.",
          "On the drying line, a single print. Pure white.",
          "A heavy door in the far wall. Beside the handle, a four-digit keypad.",
          "On the light switch, a note. \"Do not turn on.\""
        ],
        descVariants: [
          {
            flagsMin: { f_tape: 1 },
            desc: [
              "There are more prints on the drying line.",
              "On the floor, shoes. A row of them, the same shape as mine.",
              "All three trays ripple in the same shape.",
              "The enlarger timer advances by one second, by itself.",
              "Only the '4' on the back door keypad is lit."
            ]
          },
          {
            minCorrosion: 2,
            desc: [
              "The red light is deeper than before.",
              "A face rises in the developer. Mine, and another.",
              "The other face blinks first.",
              "The drying line hangs down to the top of my head.",
              "The smell of fixer drifts in from behind the back door."
            ]
          },
          {
            flags: ["f_pin"],
            desc: [
              "The back door stands open. The note said it would not open from the inside.",
              "The '4' on the keypad is no longer lit.",
              "The trays are still. Only my own face in them.",
              "…That face moves before I do.",
              "Every print on the drying line has been turned face down."
            ]
          }
        ],
        ambient: "The developer ripples by itself. One of the trays has no one touching it.",
        actions: ["run_enlarger", "read_memo", "open_backdoor", "hide_under_sink", "move_darkroom_archive", "move_darkroom_backroom"],
        exits: ["archive", "backroom"]
      },
      backroom: {
        id: "backroom",
        title: "Back Room",
        place: "Before the projection",
        desc: [
          "The back room. Narrow. A low ceiling. All four walls are white.",
          "On the white wall, an image. The darkroom, upside down.",
          "The red light inside the image. The trays. The enlarger. And my back.",
          "One wall is covered with frames. Every one holds the same person.",
          "At the center of the room, a huge enlarger. Its lens points at the wall.",
          "On a stand, a single tray. A sheet of paper is submerged in it."
        ],
        descVariants: [
          {
            flags: ["f_truth"],
            desc: [
              "The projection moves slowly. I am not moving anymore.",
              "There are three of me in the projected darkroom. There is one of me here.",
              "The eyes in every framed portrait are turned toward the wall.",
              "The image in the tray is sharpening. Me, standing.",
              "The door rattles from the inside. A hand on the handle."
            ]
          }
        ],
        ambient: "Beyond the door, the keypad chimes once.",
        actions: ["see_projection", "fix_print", "leave_with_envelope", "watch_forever"],
        exits: ["darkroom"]
      }
    },
    actions: {
      read_notice: {
        id: "read_notice",
        label: "Read the notice",
        scene: "counter",
        oneTime: true,
        consume: false,
        text: [
          "A notice at the end of the counter. It has yellowed.",
          "Five rules. House rules for the darkroom, apparently.",
          "One. When the red light goes out, keep your eyes closed and face the wall.",
          "Two. Do not bring your face close to the developer. The surface always shows one more face than your own.",
          "Three. Do not count the prints on the drying line. They multiply by whatever you count.",
          "Four. Do not look through the enlarger lens with your own face.",
          "Five. Once the back room door is opened, it will not open from the inside.",
          "At the bottom, in pencil: \"At 4:44, stop every development.\"",
          "The handwriting is young for Mr. Fukase. It looks a little like mine."
        ]
      },
      read_ledger: {
        id: "read_ledger",
        label: "Read the portrait ledger",
        scene: "counter",
        oneTime: true,
        consume: false,
        text: [
          "The portrait ledger. The leather is dry and has drunk the oil of fingers.",
          "The first page is dated before the war. The name column is filled in neat handwriting.",
          "I turn pages. The same name appears again and again.",
          "The last page.",
          "0430 Chiyo Sanjo - March 1983",
          "0431 Mio Hayase - March 1992",
          "     Mio Hayase - today",
          "0433 Mio Hayase - February 2026",
          "The age column reads 24 on every row.",
          "…I wasn't born yet in 1992.",
          "At the bottom of the page, in the owner's hand: \"Numbers follow the order of sittings. We never leave a gap.\""
        ]
      },
      eat_candy: {
        id: "eat_candy",
        label: "Suck on a candy",
        scene: "counter",
        oneTime: true,
        consume: false,
        effects: { corrosion: -1 },
        text: [
          "Behind the glass case, a jar of candy. The lid is rusted.",
          "I put one in my mouth. Plum.",
          "It tastes a little like the candy my grandmother gave me.",
          "I check the jar. The number of candies hasn't changed.",
          "The candy in my mouth hasn't shrunk."
        ]
      },
      photograph_chair: {
        id: "photograph_chair",
        label: "Photograph the chair",
        scene: "studio",
        oneTime: true,
        consume: true,
        effects: { corrosion: 1, setFlags: { f_shot: true } },
        text: [
          "I duck under the cloth and look at the ground glass.",
          "The chair appears upside down. No one is sitting in it.",
          "…Someone is sitting in it. In the glass.",
          "I look up. The chair is empty. I look again. Someone is sitting there.",
          "I pull the shutter cable.",
          "The shutter clicks and the flash fires. The white vanishes in an instant.",
          "I pull the film holder. It is empty. Instead, a sheet of print paper slides from the hem of the cloth.",
          "It is still wet. It shows me, sitting in the chair. I am standing."
        ]
      },
      move_counter_studio: {
        id: "move_counter_studio",
        label: "To the studio",
        scene: "counter",
        goto: "studio",
        consume: false,
        text: [
          "I open the studio door.",
          "The camera lens was pointing at me."
        ]
      },
      move_studio_counter: {
        id: "move_studio_counter",
        label: "Back to the front desk",
        scene: "studio",
        goto: "counter",
        consume: false,
        text: [
          "I return to the counter.",
          "Behind me, the shutter closes halfway."
        ]
      },
      move_counter_archive: {
        id: "move_counter_archive",
        label: "To the film rack",
        scene: "counter",
        goto: "archive",
        consume: false,
        text: [
          "I pass through the curtain.",
          "The vinegar smell clings to my face."
        ]
      },
      move_archive_counter: {
        id: "move_archive_counter",
        label: "Back to the front desk",
        scene: "archive",
        goto: "counter",
        consume: false,
        text: [
          "I part the curtain again.",
          "One of the envelopes starts to say my name, then thinks better of it."
        ]
      },
      move_archive_darkroom: {
        id: "move_archive_darkroom",
        label: "To the darkroom",
        scene: "archive",
        goto: "darkroom",
        consume: false,
        text: [
          "I open the darkroom door.",
          "The red light slowly becomes something my eyes can bear."
        ]
      },
      move_darkroom_archive: {
        id: "move_darkroom_archive",
        label: "To the film rack",
        scene: "darkroom",
        goto: "archive",
        consume: false,
        text: [
          "I step out of the darkroom.",
          "Behind the door, the timer chimes once."
        ]
      },
      move_darkroom_backroom: {
        id: "move_darkroom_backroom",
        label: "Open the back door",
        scene: "darkroom",
        goto: "backroom",
        consume: false,
        requires: { flags: ["f_pin"] },
        text: [
          "I push the back door. The hinges do not creak.",
          "Beyond it is darker than the darkroom. The red light does not reach.",
          "Behind me, the door closes on its own. I turn the handle. It does not turn."
        ]
      },
      search_shelf: {
        id: "search_shelf",
        label: "Search for the envelope with my name",
        scene: "archive",
        oneTime: true,
        consume: true,
        effects: { addItems: ["ネガ"], setFlags: { f_shelf: true, f_own: true } },
        text: [
          "The envelopes are in numerical order. 0430, 0431 - I follow them with a finger.",
          "Between 0431 and 0433, one envelope. No number.",
          "On the front, in pencil: \"Mio Hayase.\" The year column is empty.",
          "The envelope is warm. Every other envelope on the shelf is cold.",
          "Inside, a print. It shows my back at the front desk.",
          "Behind me in the picture, another me.",
          "Under the print, a strip of negatives. Six frames, cut apart.",
          "I put the negative in my pocket. The envelope goes inside my coat. The gap on the shelf does not close."
        ]
      },
      run_enlarger: {
        id: "run_enlarger",
        label: "Make a print on the enlarger",
        scene: "darkroom",
        consume: true,
        requires: { flagsMax: { f_tape: 2 } },
        puzzle: "p_enlarger",
        effects: { addFlags: { f_tape: 1 } },
        text: [
          "I set the negative in the carrier. The first of six frames drops into the window.",
          "I stop down the lens and lay a sheet of paper on the easel.",
          "I turn the dial to set the timer.",
          "The seconds from the memo. 13, 26, 39.",
          "As the dial catches, the red light brightens, just a little."
        ]
      },
      read_memo: {
        id: "read_memo",
        label: "Read the memo",
        scene: "darkroom",
        oneTime: true,
        consume: false,
        text: [
          "A memo taped to the enlarger column.",
          "Develop 13 seconds. Stop 26. Fix 39.",
          "In the corners, small writing: \"Don't count.\" \"Don't lean in.\" \"Stop before 4:44.\"",
          "On the back: \"The back door code is the file number of tonight's last customer.\"",
          "The last customer tonight can only be me.",
          "I remember the last page of the ledger. Every row had a number but mine."
        ]
      },
      open_backdoor: {
        id: "open_backdoor",
        label: "Press the back door keypad",
        scene: "darkroom",
        consume: false,
        requires: { notFlags: ["f_pin"] },
        puzzle: "p_backdoor",
        effects: { setFlags: { f_pin: true } },
        text: [
          "I stand before the back door.",
          "Four digits on the keypad. Only the '4' is worn smooth.",
          "I remember the last page of the ledger.",
          "Only my row had no number."
        ]
      },
      hide_under_sink: {
        id: "hide_under_sink",
        label: "Hide under the sink",
        scene: "darkroom",
        oneTime: true,
        consume: false,
        effects: { setFlags: { f_hide: true }, setTime: 1724 },
        text: [
          "I fold myself under the sink. A bucket and an old rag.",
          "The red light leaks through the gap at my feet.",
          "The timer starts turning by itself. Click. Click. Click.",
          "Footsteps. Bare feet. One, two, three.",
          "The prints on the drying line curl up.",
          "The white light comes on, slowly. I close my eyes. Even closed, the inside of my lids is bright."
        ]
      },
      see_projection: {
        id: "see_projection",
        label: "Look at the projection",
        scene: "backroom",
        oneTime: true,
        consume: true,
        effects: { corrosion: 1, setFlags: { f_truth: true } },
        text: [
          "I look at the image on the wall.",
          "The darkroom, upside down. The red light. The trays. The enlarger.",
          "And my back.",
          "I am facing this way, and yet the me in the image faces the wall.",
          "The door in the image opens. I walk in.",
          "…There are two of me walking in. Three.",
          "I look at the frames along the wall. All my face. All different ages.",
          "The tray on the stand. The image in the paper is still swaying.",
          "It has the same shape as the place where I stand.",
          "I take a step sideways. The image steps too. A moment late."
        ]
      },
      fix_print: {
        id: "fix_print",
        label: "Fix the print",
        scene: "backroom",
        oneTime: true,
        consume: false,
        requires: { flags: ["f_truth"], items: ["ネガ"], flagsMin: { f_tape: 3 } },
        effects: { setFlags: { f_fixed: true }, setTime: 1724 },
        text: [
          "I set the negative into the carrier of the great enlarger.",
          "I turn the lens toward the wall. The projection shakes white.",
          "I slide the print into the fixer.",
          "I pull the cord of the white lamp.",
          "White light.",
          "The image on the wall stops.",
          "The faces in the frames go out, one by one.",
          "From the darkroom, the sound of paper falling. The drying line grows lighter.",
          "I take the negative from the drawer. It is empty now.",
          "I put my own print in my pocket. It is dry."
        ]
      },
      leave_with_envelope: {
        id: "leave_with_envelope",
        label: "Leave the shop with the envelope",
        scene: "backroom",
        oneTime: true,
        consume: false,
        requires: { flags: ["f_truth", "f_shelf"] },
        effects: { setFlags: { f_envelope: true }, setTime: 1724 },
        text: [
          "I hold the envelope to my chest.",
          "There is no exit from the back room. The door does not open from the inside.",
          "But in the image on the wall, there is a door. The door in the image is open.",
          "I walk toward the wall.",
          "Cold. Thin. And a dry sound.",
          "When I come to, I am standing at the front desk.",
          "The call bell rings by itself.",
          "I step outside. It is still too dark to call it morning. A single streetlamp is lit.",
          "The envelope in my pocket is lighter than before."
        ]
      },
      watch_forever: {
        id: "watch_forever",
        label: "Keep watching the projection",
        scene: "backroom",
        oneTime: true,
        consume: false,
        requires: { flags: ["f_truth"] },
        effects: { setTime: 1724 },
        text: [
          "I sit in the chair. It is dark here, but the image is bright.",
          "The me in the image sits in a chair, too.",
          "I am shown. The image of me is shown. The image of that image is shown.",
          "A new frame appears on the wall. It is still white inside.",
          "The red light grows stronger. Too late to close my eyes."
        ]
      }
    },
    puzzles: {
      p_enlarger: {
        id: "p_enlarger",
        kind: "tape",
        title: "The enlarger timer",
        memo: [
          "A memo beside the timer.",
          "\"Develop 13 seconds\"",
          "\"Stop 26\"",
          "\"Fix 39\"",
          "\"Match them in order. When they are all matched, the prints will stop.\"",
          "On the back, one more line: \"The back door code is the file number of tonight's last customer.\""
        ],
        targets: ["00:13", "00:26", "00:39"],
        step: "00:01",
        max: "01:00",
        controls: { fastForward: "Forward", rewind: "Rewind" },
        success: {
          "00:13": [
            "The hand stops at thirteen seconds.",
            "In the developer, the paper turns from white to gray, slowly.",
            "The image comes up. The darkroom. The enlarger. Me, standing there.",
            "…That's right. There's only me.",
            "But in the photograph, my hands are at my sides. I am touching the enlarger right now.",
            "I let go. In the photograph, my hand rises."
          ],
          "00:26": [
            "Twenty-six seconds.",
            "The second image comes up. The same darkroom. The same me.",
            "Behind me stands a woman. She carries the red light on her back. I can't see her face.",
            "I turn. No one.",
            "I look back at the print. The woman is closer than before.",
            "There is one more print on the drying line."
          ],
          "00:39": [
            "Thirty-nine seconds.",
            "The third sheet.",
            "There are three of me in the photograph. One at the enlarger. One at the trays. One at the door.",
            "There is only one of me in this room.",
            "The liquid in the trays ripples. All three at once.",
            "The one at the door isn't facing me. She faces the door.",
            "One button on the keypad lights up."
          ]
        },
        fail: [
          "The hand stops at the wrong second.",
          "The image in the liquid wavers and goes out.",
          "I check the memo and set the dial again."
        ],
        complete: [
          "The timer stays at thirty-nine seconds. It does not return.",
          "Three prints on the drying line.",
          "Three pairs of shoes on the floor. All shaped like mine."
        ]
      },
      p_backdoor: {
        id: "p_backdoor",
        kind: "pin",
        title: "The back door code",
        keypad: {
          prompt: [
            "A four-digit code.",
            "On the last page of the ledger, only my file number was blank."
          ],
          code: "0432",
          hints: [
            "Four digits. The ledger, or the envelopes in the film rack.",
            "Only my row has no number. The rows on either side are 0431 and 0433.",
            "The number between them is 0432. Try as often as you like."
          ],
          correct: [
            "Zero, four, three, two.",
            "A short beep, and the sound of a lock dropping.",
            "The door opens inward, just a little.",
            "Red light spills out. Deeper red than this room.",
            "And the smell of fixer."
          ],
          wrong: [
            "A low buzz. The '4' key is warm.",
            "…Wrong. It costs no time. Again."
          ],
          after: [
            "On the inside of the door, pencil: \"Open it and it closes.\"",
            "…It is already closed."
          ]
        }
      }
    },
    endings: {
      A: {
        id: "A",
        title: "Developing",
        kind: "bad",
        type: "BAD",
        hint: "Choose nothing, and let the night run out.",
        text: [
          "The timer stops at 4:44.",
          "I start to count the prints on the drying line, then stop.",
          "Counting makes them multiply, the notice said.",
          "I don't count, and they multiply anyway. The line runs out of the room.",
          "A face rises in the developer. Mine, and another.",
          "The other face blinks first.",
          "The enlarger lamp comes on. A fresh sheet on the easel.",
          "The lens is photographing me.",
          "The image comes up. A back. My back.",
          "There is a face on that back. It is looking at me.",
          "The development does not end."
        ]
      },
      B: {
        id: "B",
        title: "Exposed",
        kind: "bad",
        type: "BAD",
        hint: "Hide under the sink and wait for the red light to go out.",
        text: [
          "The white light comes on.",
          "Behind my eyelids, red turns to white.",
          "The trays of developer sound at once. All three.",
          "I am lying on a sheet of printing paper. On my back.",
          "My body grows thin. It dries.",
          "The last thing I see is the drying line through the gap at my feet.",
          "A new print on the line. It shows me, lying under the sink.",
          "Someone's hand pinches the corner of the paper.",
          "The fixer. A clock clicks.",
          "A new frame on the wall of the front desk.",
          "The label reads: \"Mio Hayase 0432, age 24.\"",
          "The next number is still empty."
        ]
      },
      C: {
        id: "C",
        title: "Collection",
        kind: "normal",
        type: "NORMAL",
        hint: "Take your envelope from the film rack, see the projection, and leave with the envelope.",
        text: [
          "I leave the shop with the envelope against my chest.",
          "It is still too dark to call it morning. One streetlamp is lit.",
          "I see myself in a shop window.",
          "I walk. The me in the glass walks half a step behind.",
          "I stop. The reflection walks on, then comes back.",
          "I check the envelope. One print.",
          "It shows me at the front desk. No one behind me.",
          "…There should be no one.",
          "I go home. I shower. I sleep.",
          "The next morning, I am still twenty-four.",
          "The year after, too. And the next.",
          "Whenever I pass the photo studio, I am in the window.",
          "The me in the window waves. I don't wave back.",
          "The shop light is on every night."
        ]
      },
      D: {
        id: "D",
        title: "Fixed",
        kind: "true",
        type: "TRUE",
        hint: "Match the three timer marks, bring negative and projection together, and fix the print in the back room.",
        text: [
          "In the white light, the image stops.",
          "The faces in the frames go out. One. Another.",
          "The last is the smallest frame. Inside it, me.",
          "The face fades, slowly.",
          "From the darkroom, three sounds of paper falling.",
          "Dry sounds. The line no longer creaks.",
          "I carry the blank negative back to the front desk.",
          "The ledger is open with no wind. The last page.",
          "My row. In the number column: 0432.",
          "Under it, in pencil: \"Developed.\"",
          "The call bell rings. No one is there.",
          "I leave the shop. The characters on the sign are almost gone.",
          "I left the light on.",
          "For whoever comes looking for their number.",
          "I suspect I am no longer twenty-four. I didn't check."
        ]
      }
    },
    endingRules: [
      { id: "D", requires: { flags: ["f_fixed"] } },
      { id: "C", requires: { flags: ["f_envelope"] } },
      { id: "B", requires: { flags: ["f_hide"] } },
      { id: "A", requires: {} }
    ],
    vignettes: [
      {
        id: "v_fukase",
        title: "Fukase's Time",
        unlock: { loopMin: 2 },
        unlockLabel: "From the second loop",
        text: [
          "Koyo Fukase has been in this shop since 1955.",
          "His portrait hangs at the counter. He looks far younger than he does now.",
          "On the first page of the ledger is his name. File number 0001.",
          "Under 0001, a small stamp: \"In custody.\"",
          "He was a customer. He was photographed, and he stayed.",
          "That is why he never closes the shop. If it closed, the time he keeps would have nowhere to go.",
          "Every night he hands someone a negative. To find his own number.",
          "The night he finds it, the shop light will go out. It has not gone out yet."
        ]
      },
      {
        id: "v_line",
        title: "The Length of the Drying Line",
        unlock: { endings: ["B"] },
        unlockLabel: "After END-B",
        text: [
          "The drying line is longer than it looks.",
          "It passes through the darkroom wall, behind the film rack, across the ceiling of the front desk, behind the studio backdrop.",
          "Every print hanging there is someone's \"in the middle.\"",
          "When they are fully dry, they go into the frames on the wall.",
          "Counting halfway makes them dry faster. So I don't count.",
          "I counted. Once.",
          "Since that night, my face has been mixed in among the ones hanging on the line."
        ]
      }
    ],
    hints: {
      p_enlarger: [
        "The timer in the darkroom. Match the seconds in the memo.",
        "13, 26, 39, in that order.",
        "It moves one second at a time. 00:13 → 00:26 → 00:39."
      ],
      p_backdoor: [
        "Four digits. Look at the last page of the ledger.",
        "Only my row has no number. The rows around it are 0431 and 0433.",
        "The number between them is 0432. Try as often as you like."
      ],
      endB: [
        "You can hide under the sink in the darkroom.",
        "You will be waiting for the red light to go out.",
        "If you hide, morning does not come. END-B."
      ],
      endC: [
        "Take your envelope from the film rack.",
        "See the projection in the back room.",
        "With the envelope in hand, walk into the door in the image. END-C."
      ],
      endD: [
        "Match all three marks on the enlarger timer.",
        "Take the negative and see the projection.",
        "Fix the print in the back room and turn on the white light. END-D."
      ]
    }









  };

  if (typeof module !== "undefined" && module.exports) module.exports = packs;
})(typeof globalThis !== "undefined" ? globalThis : this);
