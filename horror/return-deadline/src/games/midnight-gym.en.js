/*
 * Midnight Gym - game pack (en)
 * First-person horror set in a 24-hour gym after midnight. Data only; the logic lives in engine.js.
 *
 * Contract:
 * - UMD style. Registers into globalThis.RETURN_DEADLINE_GAME_PACKS["midnight-gym"].en
 * - ja and en share the same key set, the same IDs and the same array lengths, and every text is non-empty.
 * - Conditions and effects use only keys understood by engine.js.
 */
(function (root) {
  "use strict";

  var packs = (root.RETURN_DEADLINE_GAME_PACKS = root.RETURN_DEADLINE_GAME_PACKS || {});
  var game = (packs["midnight-gym"] = packs["midnight-gym"] || {});

  game.en = {
    meta: {
      title: "Midnight Gym",
      subtitle: "The twenty-fourth hour never ends, even when you run.",
      intro: [
        "Midnight Fitness, a 24-hour gym. Half the neon is dead, but the OPEN sign still glows.",
        "Tonight is my first night shift at the front desk. Mio Sano, twenty-four. Out of college, still no job.",
        "At the end of the handover, Ms. Mikami said in a low voice, \"After the twenty-fourth hour, don't look at the calories of anyone running. Let the mirror move first. And don't count the faces in the member book.\"",
        "Before I could ask what she meant, she left with an umbrella. Even though it wasn't raining.",
        "23:00. The automatic door locks from the inside.",
        "At the desk, a notice. Three rules.",
        "One. After the twenty-fourth hour, do not look at the numbers on the treadmill.",
        "Two. Do not move before the you in the mirror.",
        "Three. What you lose, you do not take home.",
        "I don't understand what any of it means. Not yet."
      ],
      rules: {
        posted: [
          "One. After the twenty-fourth hour, do not look at the treadmill's numbers. You are not always the one running.",
          "Two. Do not move before the you in the mirror. The mirror is the one running late.",
          "Three. What you lose, you do not take home. If you want to take it home, don't lose it.",
          "Four. Whoever uses the shower turns it off. If it runs when no one used it, close your eyes and turn it off.",
          "Five. Cancellations are handled at the desk. By the twenty-fourth hour."
        ],
        cautions: [
          "Do not compare the photos on membership cards.",
          "Do not open lockers in ascending order.",
          "One cup of water from the dispenser, no more.",
          "Do not call a machine by name while it is running.",
          "Do not add up calories in your head."
        ]
      },
      characters: {
        mio: { name: "Mio", full: "Mio Sano", color: "#e7dcc6" },
        mikami: { name: "Mikami", full: "Michiko Mikami", color: "#b9a273" },
        member24: { name: "Member 24", full: "Member No. 24", color: "#c9c4d6" },
        mirror: { name: "Mirror Me", full: "Mio Sano in the Mirror", color: "#8fa99b" }
      },
      ui: {
        place: {
          reception: "Front Desk",
          machines: "Machine Area",
          studio: "Studio",
          locker: "Locker Room",
          shower: "Shower Room"
        },
        time: {
          label: "Clock",
          open: "23:00 Shift start",
          closed: "Past the 24th hour",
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
    startScene: "reception",
    initialFlags: {
      f_shift: false,
      f_rules: false,
      f_notes: false,
      f_phone: false,
      f_log: false,
      f_roster: false,
      f_member: false,
      f_tread: false,
      f_mirror: 0,
      f_shower: false,
      f_steam: false,
      f_locker: false,
      f_token: false,
      f_cancel: false,
      f_run: false,
      f_reflect: false,
      f_water: false
    },
    scenes: {
      reception: {
        id: "reception",
        title: "Front Desk",
        place: "Behind the counter",
        desc: [
          "The front desk of Midnight Fitness, a 24-hour gym. A white counter, a card reader, an old LCD screen.",
          "The wall clock has all three hands stacked on twelve. The twenty-fourth hour. There is no such time.",
          "Under the counter, three drawers. The top one is empty.",
          "A notice taped up. Three rules.",
          "Beyond the door at the back, the sound of someone running. The belt hums steadily, never pausing."
        ],
        descVariants: [
          {
            clockFrom: 1440,
            desc: [
              "The desk after the twenty-fourth hour. Only the LCD changed, to 00:00.",
              "The wall clock still reads twenty-four hundred.",
              "The second drawer is open, just a crack.",
              "Under the notice, a new pencil line: \"The desk staff are members too.\"",
              "The running sound in the back sounds more like my footsteps now."
            ]
          },
          {
            flags: ["f_locker"],
            desc: [
              "The keyhole in the drawer looks ready for locker 24's key.",
              "The wall clock reads twenty-four hundred. The hands tremble every twenty-four seconds.",
              "The terminal still has the member book open.",
              "The line under the notice is gone.",
              "The running in the back has stopped. Yet the belt still hums."
            ]
          }
        ],
        ambient: "The terminal's fan whirs softly. Running, from the back. Nobody is breathing.",
        actions: ["clock_in", "read_rules", "read_handover", "answer_phone", "open_roster", "open_drawer", "submit_retirement", "end_shift"],
        exits: ["machines", "locker"]
      },
      machines: {
        id: "machines",
        title: "Machine Area",
        place: "The row of treadmills",
        desc: [
          "Six treadmills in a windowless room. All six are powered on.",
          "Five are empty. Only the belts turn, slowly.",
          "On the last one, machine six, someone is running. Facing away.",
          "A water dispenser on the wall. A tall stack of paper cups.",
          "No mirrors. Every mirror in this place is in the studio."
        ],
        descVariants: [
          {
            minCorrosion: 3,
            desc: [
              "The six belts turn at the speed of my pulse.",
              "Every empty machine shows the same number. My weight.",
              "The runner on machine six seemed to turn toward me. The back is still facing away.",
              "There is not a single paper cup by the dispenser.",
              "The studio mirrors are shining through the wall."
            ]
          },
          {
            flags: ["f_log"],
            desc: [
              "The machine area, after I took the run log.",
              "Machine six is still running. The speed reads higher than before.",
              "Fresh paper is coming out of the printer again.",
              "The water in the dispenser is one sip lower. No one drank.",
              "The clock on the far wall reads twenty-four hundred. Every twenty-four seconds, it trembles."
            ]
          }
        ],
        ambient: "Six belts at the same speed. Only machine six runs a little faster.",
        actions: ["check_treadmill", "take_runlog", "drink_water", "ride_treadmill"],
        exits: ["reception", "studio"]
      },
      studio: {
        id: "studio",
        title: "Studio",
        place: "The mirrored room",
        desc: [
          "A wall of mirrors. Wooden floor. Footprints on a mat.",
          "My reflection is standing there. I am standing here.",
          "A mic and a speaker at one end. The power is off, yet music plays, faintly.",
          "A piece of tape on a mirror seam. \"Move after you're reflected.\"",
          "A yoga mat, left unrolled. Its shape is the shape of someone lying down."
        ],
        descVariants: [
          {
            flagsMin: { f_mirror: 1 },
            desc: [
              "The me in the mirror is still standing at the entrance. I'm right here.",
              "The shape on the mat has changed. The person is sitting up now.",
              "The music from the speaker plays a beat late.",
              "The tape has more words now. \"Move after you're reflected. Wait until you are.\"",
              "The footprints on the mat point at me."
            ]
          },
          {
            minCorrosion: 3,
            desc: [
              "The mirror looks like many mirrors, layered. I am the closest one.",
              "The second me stands a little late. The third is behind that.",
              "One of me for every mirror, each a little later.",
              "The music has become my heartbeat.",
              "Sweat on the mat. My shape. I haven't lain down."
            ]
          }
        ],
        ambient: "In the mirror, my footsteps come back a little late.",
        actions: ["look_mirror_1", "look_mirror_2", "touch_mirror"],
        exits: ["machines", "shower"]
      },
      shower: {
        id: "shower",
        title: "Shower Room",
        place: "In the steam",
        desc: [
          "A tiled washroom. Three showers. Only the middle one is running hot.",
          "No one here. Only the water, draining away.",
          "The mirror is fogged. Letters show through the fog.",
          "A strand of long hair on the drain grate.",
          "A wet towel in the basket, folded neatly."
        ],
        descVariants: [
          {
            flags: ["f_shower"],
            desc: [
              "I turned the shower off. Steam still rises from the drain.",
              "The letters on the fogged mirror are darker now.",
              "The hair is longer than before.",
              "The towel is dry.",
              "The vent fan seemed to call my name."
            ]
          },
          {
            minCorrosion: 3,
            desc: [
              "The water looks black.",
              "The letters on the mirror are arranged in the shape of my face.",
              "From the drain, I can hear my own breathing.",
              "The hair has wrapped around my ankle.",
              "The towel swells into my shape."
            ]
          }
        ],
        ambient: "Running water. The vent fan. Now and then, someone exhales.",
        actions: ["turn_off_shower", "read_steam"],
        exits: ["studio", "locker"]
      },
      locker: {
        id: "locker",
        title: "Locker Room",
        place: "The locker maze",
        desc: [
          "Lockers on both sides. The numbers start at 24, count down 23, 22... and then return to 24.",
          "Only locker 24's door hangs ajar. Inside, a gym bag.",
          "A pair of shoes on the bench. Both pointing at the exit.",
          "A makeup mirror. A hairstyle notice. Someone's seat is still warm.",
          "One fluorescent tube in the ceiling, flickering. It stays lit for a while. Twenty-four seconds at a time."
        ],
        descVariants: [
          {
            flags: ["f_locker"],
            desc: [
              "Locker 24 stands open. Empty inside. Only the bag, set down as if it's mine.",
              "There's an extra pair of shoes on the bench. Mine. I'm still wearing them.",
              "The makeup chair is pulled out. The seat has my shape.",
              "The tube has stayed lit longer than twenty-four seconds.",
              "Beyond the exit door, running."
            ]
          },
          {
            minCorrosion: 3,
            desc: [
              "Every locker number looks like 24.",
              "Twenty-four bags are open. All the same inside. A name tag with my name.",
              "The shoes aren't pointing at the exit. They're pointing at me.",
              "The me in the makeup mirror sat down first.",
              "The tube went out. I counted twenty-four seconds. It didn't come back on."
            ]
          }
        ],
        ambient: "Something rubs inside a locker. A metal number plate rings, softly.",
        actions: ["open_locker", "read_locker_note"],
        exits: ["reception", "shower"]
      }
    },
    actions: {
      clock_in: {
        id: "clock_in",
        label: "Clock in",
        scene: "reception",
        oneTime: true,
        consume: false,
        effects: { setFlags: { f_shift: true } },
        text: [
          "I swipe my card on the reader. 23:00. The screen reads \"Status: 24.\"",
          "The name field on my staff ID says Mio Sano. Below it, a small number. Twenty-four.",
          "The terminal says, \"Welcome back.\" It's my first night.",
          "I clear the display and step behind the counter.",
          "The running in the back hasn't stopped once since I got here."
        ]
      },
      read_rules: {
        id: "read_rules",
        label: "Read the notice",
        scene: "reception",
        consume: false,
        effects: { setFlags: { f_rules: true } },
        text: [
          "The notice. Three rules.",
          "One. After the twenty-fourth hour, do not look at the treadmill's numbers. You are not always the one running.",
          "Two. Do not move before the you in the mirror. The mirror is the one running late.",
          "Three. What you lose, you do not take home. If you want to take it home, don't lose it.",
          "Below, small, in pencil: \"The desk staff are members too.\"",
          "The handwriting looks a little like mine."
        ]
      },
      read_handover: {
        id: "read_handover",
        label: "Read the handover notebook",
        scene: "reception",
        oneTime: true,
        consume: false,
        effects: { setFlags: { f_notes: true } },
        text: [
          "The desk notebook. Ms. Mikami's handwriting, dense up through last night.",
          "\"Don't stop machine six. Even if it stops, don't clear the display.\"",
          "\"Don't count the photos in the member book. On the night you count them, the faces multiply.\"",
          "\"Cancellations until the twenty-fourth hour. After that, we don't take them.\"",
          "\"The drawer key is in locker 24. On nights without a key, you open it yourself.\"",
          "The last line. \"To whoever is reading this next. The running sound is your own footsteps.\"",
          "At the edge of the page, a dried water stain. It wasn't raining."
        ]
      },
      answer_phone: {
        id: "answer_phone",
        label: "Answer the intercom",
        scene: "reception",
        oneTime: true,
        consume: true,
        requires: { flags: ["f_shift"] },
        effects: { corrosion: 1, setFlags: { f_phone: true } },
        text: [
          "The desk phone rings. One. Two.",
          "I pick up on the third. \"Midnight Fitness, front desk.\"",
          "On the other end, running. Someone out of breath.",
          "\"Member twenty-four. Your run time is coming up.\"",
          "It was my voice. A little winded.",
          "\"Shall I run the customer's share for you?\"",
          "A click. The terminal shows something new. \"Tonight's distance: 24.0 km.\"",
          "No one has run yet."
        ]
      },
      check_treadmill: {
        id: "check_treadmill",
        label: "Look at machine six",
        scene: "machines",
        oneTime: true,
        consume: true,
        effects: { corrosion: 1, setFlags: { f_tread: true } },
        text: [
          "I approach machine six. No one on the belt.",
          "And yet the belt turns. The speed reads 8.0.",
          "The calorie number creeps up. Tick. Tick.",
          "The handgrips are slick with sweat.",
          "The display switches. \"Goal: -3 kg / Remaining: 0.0.\"",
          "Right beside the 0.0, the number goes up again.",
          "The clock on the far wall reads twenty-four hundred. Every twenty-four seconds, the hand twitches."
        ]
      },
      take_runlog: {
        id: "take_runlog",
        label: "Take the run log",
        scene: "machines",
        oneTime: true,
        consume: true,
        requires: { flags: ["f_tread"] },
        effects: { addItems: ["Run Log"], setFlags: { f_log: true } },
        text: [
          "The printer beside machine six feeds out a long strip of paper.",
          "The run log. Everyone's, for tonight.",
          "23:01 Member 04 0.8 km",
          "23:12 Member 12 1.2 km",
          "23:24 Member 19 2.0 km",
          "24:00 Member 24 12.4 km",
          "Member 24. No member by that number has come to the desk tonight.",
          "At the end of the paper, in small print: \"Next: Mio Sano.\"",
          "The ink is still warm."
        ]
      },
      drink_water: {
        id: "drink_water",
        label: "Drink from the dispenser",
        scene: "machines",
        oneTime: true,
        consume: false,
        effects: { corrosion: -1, setFlags: { f_water: true } },
        text: [
          "I press the dispenser button. A full paper cup of water.",
          "Cold. My throat comes back, just a little.",
          "When I look up, the stack of cups is lower than before.",
          "I only had one cup."
        ]
      },
      ride_treadmill: {
        id: "ride_treadmill",
        label: "Get on machine six",
        scene: "machines",
        consume: false,
        requires: { flags: ["f_tread"] },
        effects: { setFlags: { f_run: true }, time: { set: 1724 } },
        text: [
          "I put a foot on the belt. It's moving, and my foot slides forward.",
          "The speed climbs from 8.0 to 12.0. I run.",
          "14.0. My breath shortens. 16.0.",
          "The calories climb fast. With each one, something leaves my head.",
          "I try to remember my name. Sano comes out. The rest doesn't.",
          "20.0. The room stops being the machine area. It's a long, long belt.",
          "Someone stands behind me. A desk uniform. My uniform.",
          "They say, \"Customer, your run time is coming up.\"",
          "I meant to answer. Then I decided to just run. Running was easier than answering."
        ]
      },
      look_mirror_1: {
        id: "look_mirror_1",
        label: "Look in the mirror",
        scene: "studio",
        oneTime: true,
        consume: false,
        requires: { notFlags: ["f_mirror"] },
        effects: { corrosion: 1, addFlags: { f_mirror: 1 } },
        text: [
          "I stand before the mirror.",
          "I raise a hand. The me in the mirror raises hers a beat late.",
          "I lower mine. Hers is still up.",
          "Which of us is late?",
          "Tape on the edge of the mirror. \"Move after you're reflected.\"",
          "I decide not to move. The me in the mirror moves first."
        ]
      },
      look_mirror_2: {
        id: "look_mirror_2",
        label: "Look in the mirror again",
        scene: "studio",
        oneTime: true,
        consume: false,
        requires: { flagsMin: { f_mirror: 1 } },
        effects: { corrosion: 1, addFlags: { f_mirror: 1 } },
        text: [
          "I step closer to the mirror.",
          "The me in the mirror doesn't.",
          "Instead, something else stands in the back of the glass. It's running on a long belt.",
          "A desk uniform. Its back is turned. I can't see the face.",
          "At the end of the belt, a sign for the machine area. The machine area is behind the studio mirror.",
          "I don't look away. For the first time, the me in the mirror blinks at the same time as me.",
          "There. We matched. And yet I'm the one who looked late."
        ]
      },
      touch_mirror: {
        id: "touch_mirror",
        label: "Touch the mirror",
        scene: "studio",
        consume: false,
        requires: { flagsMin: { f_mirror: 2 } },
        effects: { corrosion: 1, setFlags: { f_reflect: true }, time: { set: 1724 } },
        text: [
          "I touch the mirror.",
          "The glass is warm.",
          "Beyond my fingertip, the me in the mirror touches too. Finger meets finger.",
          "Where they meet, my fingers sink into the glass.",
          "I try to pull back. I can't. The me in the mirror holds on.",
          "\"Your shift,\" says my voice.",
          "A desk uniform is left on this side of the glass. I watch it from the other side.",
          "One second late."
        ]
      },
      turn_off_shower: {
        id: "turn_off_shower",
        label: "Turn off the shower",
        scene: "shower",
        oneTime: true,
        consume: true,
        effects: { corrosion: 1, setFlags: { f_shower: true } },
        text: [
          "I turn off the water. I twist all three taps the same way.",
          "The water doesn't stop. Only the middle shower still runs.",
          "I close my eyes and reach in. The notice said to.",
          "Hot. Too hot.",
          "I pull my hand back. The water is off.",
          "Steam rises from the drain. Even though it's off.",
          "Letters float on the fogged mirror. \"24.\""
        ]
      },
      read_steam: {
        id: "read_steam",
        label: "Read the mirror letters",
        scene: "shower",
        oneTime: true,
        consume: true,
        requires: { flags: ["f_shower"] },
        effects: { setFlags: { f_steam: true } },
        text: [
          "I wipe the fogged mirror with my palm.",
          "Letters appear. The same letters, however many times I wipe.",
          "\"Leave by the twenty-fourth hour. Lose nothing.\"",
          "Below, smaller. \"Cancellation form: the desk drawer.\"",
          "The drawer is locked. The key is in locker 24.",
          "At the edge of the mirror, fingerprints. Thinner than mine."
        ]
      },
      open_roster: {
        id: "open_roster",
        label: "Open the member book",
        scene: "reception",
        consume: false,
        requires: { items: ["Run Log"] },
        puzzle: "p1",
        effects: { setFlags: { f_roster: true, f_member: true } },
        text: [
          "I open the member book. The page is dated tonight.",
          "Eight member cards.",
          "I scan the photo column.",
          "Every one is the same face.",
          "My face. All eight people. All eight cards.",
          "My hands stop. Don't count the photos. That's what Ms. Mikami's notebook said.",
          "I lay the run log beside the book. Times and distances."
        ]
      },
      open_locker: {
        id: "open_locker",
        label: "The keypad on locker 24",
        scene: "locker",
        consume: true,
        requires: { flags: ["f_member"] },
        puzzle: "p2",
        effects: { setFlags: { f_locker: true } },
        text: [
          "Locker 24. A four-digit keypad on the door.",
          "It reads 0000. As I reach out, one digit lights up on its own.",
          "The black card in the member book. The member number. The face with no photo.",
          "Four digits. I press."
        ]
      },
      read_locker_note: {
        id: "read_locker_note",
        label: "Read the inside of the locker",
        scene: "locker",
        oneTime: true,
        consume: false,
        requires: { flags: ["f_locker"] },
        text: [
          "Inside locker 24. Two taped notes.",
          "The first. \"Cancellation form: the desk drawer.\"",
          "The second. \"Cancel before the twenty-fourth hour. Lose nothing.\"",
          "Smaller, below. \"If you lose something, you run next.\"",
          "In the mirror on the inside of the door, me. No one behind me.",
          "No one behind me, and yet the me in the mirror is slightly out of breath."
        ]
      },
      open_drawer: {
        id: "open_drawer",
        label: "Open the desk drawer",
        scene: "reception",
        oneTime: true,
        consume: false,
        requires: { flags: ["f_locker"] },
        effects: { addItems: ["Cancellation Form"], setFlags: { f_token: true } },
        text: [
          "I fit locker 24's key into the drawer's lock.",
          "It turns. The third drawer slides open a crack.",
          "Inside, a single sheet. \"Cancellation Form.\"",
          "Fields: member number, name, what was lost, what will be taken home.",
          "\"What was lost\" already has something written in thin script. Erased.",
          "\"What will be taken home\" is blank.",
          "I fold the sheet and put it against my chest. It is cold."
        ]
      },
      submit_retirement: {
        id: "submit_retirement",
        label: "Submit the cancellation form",
        scene: "reception",
        consume: false,
        requires: { items: ["Cancellation Form"] },
        effects: { setFlags: { f_cancel: true }, time: { set: 1724 } },
        text: [
          "I set the form on the counter.",
          "I leave \"what was lost\" empty. The erased words can stay erased.",
          "Under \"what will be taken home,\" I write: me.",
          "The terminal lights up on its own. \"Cancellation accepted.\"",
          "\"Tonight's distance will be discarded.\"",
          "For the first time, the running in the back stops.",
          "One more line. \"The twenty-fourth hour: closed.\""
        ]
      },
      end_shift: {
        id: "end_shift",
        label: "End the shift",
        scene: "reception",
        consume: false,
        requires: { flags: ["f_shift"] },
        effects: { time: { set: 1724 } },
        text: [
          "I check the clock. It's time to go.",
          "I turn off the desk lights, one by one.",
          "Before the last one dies, I step outside the automatic door.",
          "I'm outside, and the floor feels the same as inside.",
          "I don't look back. The notice said not to."
        ]
      }
    },
    puzzles: {
      p1: {
        id: "p1",
        kind: "ledger",
        title: "Cross-checking the member book",
        hint: "Match the run log times against each card's last entry. Find the card with no photo.",
        ledgerCards: [
          { member: "0004", name: "Sayaka Inoue", phone: "23:01", address: "Goal: weight -2kg", status: "normal", note: "Photo: taken in front of the desk mirror" },
          { member: "0008", name: "Osamu Matsumoto", phone: "23:06", address: "Goal: blood pressure -10", status: "normal", note: "Photo: taken in front of the desk mirror" },
          { member: "0012", name: "Yoko Kiryu", phone: "23:12", address: "Goal: weight -4kg", status: "normal", note: "Photo: taken in front of the desk mirror" },
          { member: "0016", name: "Atsushi Fujii", phone: "23:18", address: "Goal: body fat -3", status: "normal", note: "Photo: taken in front of the desk mirror" },
          { member: "0019", name: "Makoto Nishimura", phone: "23:24", address: "Goal: weight -1kg", status: "normal", note: "Photo: taken in front of the desk mirror" },
          { member: "0024", name: "Mio Sano", phone: "―", address: "Goal: memory -3kg", status: "black", note: "No photo. Tonight's distance is the longest." },
          { member: "0031", name: "Kazuko Ota", phone: "23:31", address: "Goal: weight -2kg", status: "normal", note: "Photo: taken in front of the desk mirror" },
          { member: "0036", name: "Michiko Mikami", phone: "canceled", address: "Goal: (blank)", status: "normal", note: "Canceled. The photo has been cut out." }
        ],
        answer: "0024",
        identify: [
          "I line the run log times against the cards' last entries.",
          "The 23:01 run matches Ms. Inoue's card. 23:12 is Ms. Kiryu. 23:24 is Mr. Nishimura.",
          "What's left is 24:00. 12.4 km.",
          "No card carries that time. There is only one card whose last entry reads \"―.\"",
          "Member 0024. Mio Sano. Her goal field reads \"memory -3kg.\"",
          "No photo. And every other card in the book wears my face.",
          "There's no photo because it hasn't been taken yet. It gets taken tonight.",
          "I turn the card over. On the back, in small letters: \"Tonight's cancellations: none.\""
        ],
        wrong: [
          "That member's last entry matches the run log.",
          "This one has been running properly. ...Check the photo column again.",
          "One card has no photo."
        ]
      },
      p2: {
        id: "p2",
        kind: "pin",
        title: "Locker 24",
        keypad: {
          prompt: [
            "Four digits.",
            "Above the keypad, in small print: \"Member number.\""
          ],
          code: "0024",
          hints: [
            "The member number on the black card in the book.",
            "The member number is twenty-four. The keypad takes four digits.",
            "Twenty-four is two digits. Pad the missing ones with zeros."
          ],
          correct: [
            "0, 0, 2, 4.",
            "Beep, beep, beep, beep.",
            "A light click.",
            "Locker 24 swings open.",
            "Cold air spills out. And the smell of sweat."
          ],
          wrong: [
            "A low buzz. A red lamp flashes once.",
            "...Not it. But nothing is spent. Try again."
          ],
          after: [
            "A note on the inside of the door. \"Cancellation form: the desk drawer. By the twenty-fourth hour.\"",
            "Inside the bag, a name tag. My name. No photo."
          ]
        }
      }
    },
    endings: {
      A: {
        id: "A",
        title: "The Twenty-Fourth Hour",
        kind: "bad",
        hint: "After the twenty-fourth hour, end your shift without deciding anything.",
        text: [
          "My shift is over.",
          "Outside the automatic door, dark. My bicycle in the lot.",
          "An umbrella in the basket, left behind. It wasn't raining.",
          "I pedal. A streetlight. Another.",
          "It's the same streetlight. The same number.",
          "My legs turn on their own. The road streams backward.",
          "Streaming backward, and the scenery never changes.",
          "The clock on my wrist is stopped at 24:00.",
          "I can see the gym window. Someone stands at the counter. A desk uniform.",
          "That someone looks at me with my face.",
          "The three rules surface in my head. What you lose, you do not take home.",
          "I thought I hadn't lost anything.",
          "But the running sound was my footsteps.",
          "The terminal prints a new membership card. The photo is me. The name field is blank.",
          "There were eight blank cards. Every one with my face."
        ]
      },
      B: {
        id: "B",
        title: "Burn",
        kind: "bad",
        hint: "Get on machine six.",
        text: [
          "Then I was running.",
          "On the treadmill. The speed no longer has a display.",
          "On the counter beside it, only numbers. Numbers going down.",
          "I know what they are. What's left of me.",
          "Memories grow lighter, one by one.",
          "My mother's face. The name of my department. The train to this town.",
          "The lighter they get, the easier my body feels. The ease is what scares me.",
          "Behind me, a young voice. \"Customer, your run time is coming up.\"",
          "I don't turn. If I turn, I lose something else.",
          "The desk terminal adds a page to the member book.",
          "The photo is my face. The goal field reads \"memory -3kg.\"",
          "A new desk clerk arrives that night.",
          "I watch her from machine six.",
          "She doesn't know the three rules yet."
        ]
      },
      C: {
        id: "C",
        title: "Late",
        kind: "bad",
        hint: "Look twice at the studio mirror, then touch it.",
        text: [
          "There is a me in the mirror.",
          "There is no me in front of it.",
          "From behind the glass, I'm watching the front desk. A uniform lies on the floor.",
          "I raise my hand. Outside the mirror, I raise mine late.",
          "The late one is always the outside.",
          "Always by one second. Only one.",
          "Seconds pile up.",
          "The machine belts are visible inside the mirror. Turning, with no one on them.",
          "The desk terminal lights up. One more card in the book.",
          "The photo is my face. The date taken is tomorrow.",
          "Tomorrow's me becomes the photo. Today's me is the me before the photo.",
          "The me beyond the mirror waved at today's me.",
          "I wave back. One second late.",
          "From there on, I am always chasing my own back."
        ]
      },
      D: {
        id: "D",
        title: "Canceled",
        kind: "true",
        hint: "Open locker 24, take the form from the desk drawer, and submit it having lost nothing.",
        text: [
          "I submitted the form.",
          "The terminal read: \"The twenty-fourth hour: closed.\"",
          "The running in the back stopped. In the silence, one breath remained.",
          "It was mine.",
          "I open locker 24 again. Empty.",
          "I sit at the makeup mirror. The me inside sits at exactly the same moment.",
          "Not late.",
          "I peel off the notice. Under the three rules, one more line: \"Whoever takes it home never comes back.\"",
          "The automatic door opens. It's still dark outside.",
          "My watch says 23:59. The twenty-fourth hour never came.",
          "I decided it never would.",
          "An umbrella in my bicycle basket. I don't remember leaving it.",
          "Still, it isn't raining tonight, so I decide not to take it home.",
          "I can't hear the running anymore.",
          "Only can't hear it. The gym is open. Twenty-four hours a day.",
          "I hope whoever works the next night shift finds my notebook before they read the notice."
        ]
      }
    },
    endingRules: [
      { id: "D", requires: { flags: ["f_cancel"] } },
      { id: "B", requires: { flags: ["f_run"] } },
      // C is the OR of "touched the mirror" and "corrosion 5". B stays first so running still wins as before.
      { id: "C", requires: { any: [{ flags: ["f_reflect"] }, { minCorrosion: 5 }] } },
      { id: "A", requires: {} }
    ],
    vignettes: [
      {
        id: "v_reception",
        title: "The Clerk Before Me",
        unlock: { loopMin: 2 },
        unlockLabel: "Second playthrough onward",
        text: [
          "Ms. Mikami was the clerk before me.",
          "She handed me the notebook and left with an umbrella. It wasn't raining.",
          "The last line of the notebook gets added to every night. \"The running sound is your own footsteps.\"",
          "I think Ms. Mikami opened locker 24 too.",
          "Opened it, submitted the form, and left.",
          "That's why her card is in the book. Canceled, the photo cut out.",
          "Where did the cut-out photo go?",
          "My card has no photo either.",
          "Not yet. That's all."
        ]
      },
      {
        id: "v_mirror",
        title: "The Runner Beyond the Mirror",
        unlock: { endings: ["C"] },
        unlockLabel: "After collecting END-C",
        text: [
          "Beyond the mirror is the same room.",
          "Same desk, same machines, same lockers.",
          "The difference is one runner. On a treadmill, running with their back turned.",
          "This room has no runner at all.",
          "The mirror is one second late. The runner is one second late.",
          "A second beyond, the runner doesn't stop.",
          "The belts in this room don't stop either.",
          "The runner in the mirror wears my uniform.",
          "If I wait a second, will they turn around?",
          "I waited a second. Late, I turned around."
        ]
      }
    ],
    hints: {
      p1: [
        "Take the run log in the machine area. Cross-check it at the desk.",
        "Line up each card's last entry with the run log times. Three of them match.",
        "What remains is the 24:00 run. Pick the card whose last entry is \"―,\" with no photo and the goal \"memory -3kg.\""
      ],
      p2: [
        "Locker 24 opens after you solve the member book.",
        "Four digits. The keypad says \"member number.\" Check the black card.",
        "The member number is twenty-four. To make four digits, pad the missing ones with zeros."
      ],
      endD: [
        "The cancellation form is in the desk drawer. Locker 24 opens the drawer.",
        "The locker code comes from the black card. You open the book after taking the run log.",
        "Submit the form having lost nothing, and you reach END-D."
      ],
      endC: [
        "Look at the studio mirror twice.",
        "The first time, your hands. The second time, the depths.",
        "After the second look, touch the mirror."
      ],
      endB: [
        "Look closely at machine six.",
        "On the empty belt, the calories are climbing.",
        "Get on before the speed climbs."
      ]
    }
  };

  if (typeof module !== "undefined" && module.exports) module.exports = packs;
})(typeof globalThis !== "undefined" ? globalThis : this);
