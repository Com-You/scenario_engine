/*
 * The Crossing - game pack (en)
 * First-person horror set at a midnight rail crossing and an unmanned station. Data only; the logic lives in engine.js.
 *
 * Contract:
 * - UMD style. Registers into globalThis.RETURN_DEADLINE_GAME_PACKS["rail-crossing"].en
 * - ja and en share the same key set, the same IDs and the same array lengths, and every text is non-empty.
 * - Conditions and effects use only keys understood by engine.js.
 */
(function (root) {
  "use strict";

  var packs = (root.RETURN_DEADLINE_GAME_PACKS = root.RETURN_DEADLINE_GAME_PACKS || {});
  var game = (packs["rail-crossing"] = packs["rail-crossing"] || {});

  game.en = {
    meta: {
      startScene: "crossing",
      title: "The Crossing",
      subtitle: "The warning bell doesn't ring for the train.",
      intro: [
        "Unoki: an unmanned station in the mountains, one track and one platform, due to close next spring.",
        "I'm Akari Takase, twenty-seven. For the next week I'm posted here as a relief station attendant for the railway company.",
        "The last train left just before eleven. The next one is at five in the morning. That's what the timetable says.",
        "And yet, in the middle of that timetable, a single row is covered with white correction fluid.",
        "1:47 a.m. That one line, painted over completely.",
        "The crossing beside the station has its barrier down, and its warning bell has not stopped ringing.",
        "No train comes. The bell rings anyway.",
        "Eighteen years ago, my little brother Minato disappeared at this crossing. He was seven. I was nine, and I let go of his hand.",
        "No one believed me. I didn't want to believe it either.",
        "Tonight I'm holding the keys to this station. In the handover folder there was one line:",
        "\"There is a staff member in the roster with no clock-out record. If you find him, open the control panel in the office.\"",
        "The warning bell is ringing as if it's calling me."
      ],
      rules: {
        posted: [
          "One: while the bell rings, do not cross the tracks, even if no train is coming. Those who cross are entered on the timetable.",
          "Two: you may read the blank in the timetable. You must never fill it in.",
          "Three: the ticket machine does not choose a destination. The only ticket it issues is for this station.",
          "Four: do not look at the clock-out column of the office roster first. Those who do will start searching for their own.",
          "Five: if you see the house beyond the tracks, do not count the lit windows. For every light you count, one more waits."
        ],
        cautions: [
          "Do not try to silence the bell yourself. Only those who can clock out are allowed to stop it.",
          "If your name is called at the end of the platform, do not turn around. The voice may be your own.",
          "If the correction fluid on the timetable is dry, then the night is already over.",
          "Those who come back from beyond the tracks walk differently. Even so, do not mention it.",
          "The code for the manual bell is the hour of dawn. Look for it in the last line of the logbook."
        ]
      },
      characters: {
        akari: { name: "Akari", full: "Akari Takase", color: "#d8cdb8" },
        minato: { name: "Minato", full: "Minato Takase", color: "#9fb4c7" },
        nagura: { name: "Nagura", full: "Gonzo Nagura", color: "#b9a273" }
      },
      ui: {
        place: {
          crossing: "Rail Crossing",
          station: "Station Front",
          office: "Station Office",
          platform: "Platform",
          house: "The House Beyond the Tracks"
        },
        time: {
          label: "Time",
          open: "23:00 After the last train",
          closed: "Overnight layover",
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
          title: "To Title"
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
      crossing: {
        id: "crossing",
        title: "The Crossing",
        place: "Under the barrier",
        desc: [
          "The crossing. The black-and-white barrier is down and motionless.",
          "The bell repeats two short beats. Clang, clang, clang, clang.",
          "One track. It runs straight into the mountain and straight back into town.",
          "Beyond the barrier there is no one. And yet it feels wrong to cross.",
          "Past the tracks, through a gap in the bamboo grove, I can see a house with its lights on. No such house is on any map."
        ],
        descVariants: [
          {
            flags: ["f_bell"],
            desc: [
              "The bell sounds a beat later than before. As if matching my heart.",
              "The barrier arm is trembling. There is no wind.",
              "The lights in the house beyond the tracks are closer than before.",
              "I look again at the handprint under the bell. Five fingers. Much smaller than mine.",
              "Clang, clang, clang, clang. The sound doesn't hurry me. It waits."
            ]
          },
          {
            flags: ["f_crossed"],
            desc: [
              "The crossing again, after going over and back. The bell is still ringing.",
              "There is one more light in the house beyond the tracks than before.",
              "They told me not to count. I have counted already.",
              "The barrier arm sways as if seeing me off.",
              "The station's light looks very far away."
            ]
          }
        ],
        ambient: "Clang, clang, clang. Only the sound returning from the mountain is a little late.",
        actions: ["hear_bell", "cross_tracks", "move_crossing_station"],
        exits: ["station", "house"]
      },
      station: {
        id: "station",
        title: "Station Front",
        place: "The unmanned gate",
        desc: [
          "Unoki Station. A tiny wooden station house with no automatic gate.",
          "The ticket box is open like a mouth. Closer to a postbox than a collector.",
          "One ticket machine. One button.",
          "A timetable on the pillar, a notice board, and a glass door leading to the office.",
          "At the top of the stairs to the platform, one fluorescent light is out."
        ],
        descVariants: [
          {
            flags: ["f_blank"],
            desc: [
              "I've looked at the blank in the timetable again.",
              "My fingerprint is left in the correction fluid.",
              "The ticket machine display is lit. It shows no destination.",
              "Beyond the office door a light came on. A moment ago it was off.",
              "The warning bell comes down the stairs to meet me."
            ]
          },
          {
            minCorrosion: 3,
            desc: [
              "The wood of the station house is older than before. I can see every knot.",
              "There are two buttons on the ticket machine now. Neither has been pressed.",
              "Every notice on the board looks like the same sheet of paper.",
              "I see myself in the glass door. The me in the glass has missed the train.",
              "A pair of shoes at the bottom of the stairs. Wet."
            ]
          }
        ],
        ambient: "The ticket machine's motor turns now and then. No ticket comes out.",
        actions: ["read_timetable", "buy_ticket", "read_board", "move_station_crossing", "move_station_office", "move_station_platform"],
        exits: ["crossing", "office", "platform"]
      },
      office: {
        id: "office",
        title: "Station Office",
        place: "Before the desk and the control panel",
        desc: [
          "The office. A logbook on the desk, a roster cabinet on the wall, a control panel at the back.",
          "The clock has stopped at 1:47 a.m. Only the second hand trembles.",
          "Two teacups on the desk. One is cold. One is warm.",
          "The roster cabinet is half open.",
          "A keypad is set into the iron door of the control panel. It's the size of a fist, and only the numbers are lit."
        ],
        descVariants: [
          {
            flags: ["f_member"],
            desc: [
              "The desk where I went through the roster. One card lies face down on it.",
              "Steam rises from the warm cup. Who drank from it?",
              "The second hand moves forward and back around 1:47 a.m.",
              "Only the 4 on the control panel is lit.",
              "The chair at the back has been pulled out a little."
            ]
          },
          {
            flags: ["f_pin"],
            desc: [
              "The control panel stands open. The manual release lever points its red handle at me.",
              "The keypad display is frozen at 0444.",
              "The roster on the desk has been closed. I didn't close it.",
              "There are three teacups now.",
              "The second hand has moved at last. Tick."
            ]
          }
        ],
        ambient: "The fluorescent light buzzes. The old clock does not tick.",
        actions: ["read_logbook", "check_roster", "open_control", "pull_manual", "move_office_station"],
        exits: ["station"]
      },
      platform: {
        id: "platform",
        title: "Platform",
        place: "Inside the white line",
        desc: [
          "A single-track platform. The roof covers half of it; the rest is open sky.",
          "One cushion on the bench. Still warm.",
          "Across the tracks: bamboo grass and wire mesh. Beyond the mesh, houses with no lights.",
          "At the end of the platform, a signal. Its blue lamp blinks far away.",
          "The timetable pillar. I can see the white blank from here too."
        ],
        descVariants: [
          {
            flags: ["f_ticket"],
            desc: [
              "The ticket in my pocket is cold. Its destination is this station.",
              "The signal at the end of the platform tips from blue toward yellow.",
              "There are two cushions on the bench now.",
              "The lights in the house beyond the tracks sway, one for each window.",
              "The blank in the timetable is whiter than before."
            ]
          },
          {
            minCorrosion: 3,
            desc: [
              "The white line on the platform is growing thicker.",
              "A jacket in the same color as my uniform hangs on the bench.",
              "There are four signal lamps now. All blue. All looking at me.",
              "A voice from across the tracks calls my name. In my voice.",
              "The dark at the end of the platform is one step closer."
            ]
          }
        ],
        ambient: "Clang, clang, from beyond the tracks. The wind licks along the platform.",
        actions: ["look_dark", "board_train", "move_platform_station"],
        exits: ["station"]
      },
      house: {
        id: "house",
        title: "The House Beyond the Tracks",
        place: "At the entry step",
        desc: [
          "A house standing in a gap in the bamboo grove. Its windows are lit.",
          "The front door is half open.",
          "Shoes are lined up. From children's to the elderly's, all neatly paired.",
          "In the inner room, people are sitting. Facing the tracks.",
          "The house is warmer than outside. Warm, and yet cold rises from the floor."
        ],
        descVariants: [
          {
            flags: ["f_house_seen"],
            desc: [
              "I stand at the entry step. One cushion is empty.",
              "There is one more back in the inner room. Seven before. Eight now.",
              "The tickets on their laps are all white. The same as the one in my pocket.",
              "The small back is looking at me.",
              "Outside the door the bell rings. Inside the house it sounds a little late."
            ]
          }
        ],
        ambient: "From inside the house, the sound of clocks. All keeping the same beat.",
        actions: ["enter_house", "stay_house", "move_house_crossing"],
        exits: ["crossing"]
      }
    },
    actions: {
      hear_bell: {
        id: "hear_bell",
        label: "Listen to the warning bell",
        scene: "crossing",
        oneTime: true,
        consume: false,
        effects: { setFlags: { f_bell: 1 } },
        text: [
          "I listen. Clang, clang, clang, clang.",
          "The bell stands beside the barrier: a black box with a rusted ladder.",
          "There's a small window in the side of the box. Two red lamps inside.",
          "The lamps are lit. Lit, and yet no train light shows down the track.",
          "Wind comes from the mountain. The bell rides it past me.",
          "The sound rings again behind my back. I don't turn.",
          "Under the bell, a handprint. Five thin fingers pressed into the rust."
        ]
      },
      cross_tracks: {
        id: "cross_tracks",
        label: "Cross the tracks",
        scene: "crossing",
        goto: "house",
        consume: true,
        requires: { flags: ["f_bell"] },
        effects: { setFlags: { f_crossed: true } },
        text: [
          "I duck under the barrier. Bent double, I hear the bell above my head.",
          "Over the first rail. The steel is lower than I expected.",
          "On the second rail, my feet stop.",
          "The lights in the house beyond the tracks are one more than before.",
          "Don't count, the notice said. I remember after I've counted.",
          "Three. There were two.",
          "I hurry across. Behind me, the bell rings on."
        ]
      },
      move_crossing_station: {
        id: "move_crossing_station",
        label: "To the station",
        scene: "crossing",
        goto: "station",
        consume: false,
        text: [
          "I leave the crossing and walk toward the station.",
          "The bell is still ringing. Under the station lights, the same interval."
        ]
      },
      read_timetable: {
        id: "read_timetable",
        label: "Read the timetable",
        scene: "station",
        oneTime: true,
        consume: false,
        effects: { setFlags: { f_blank: 1 } },
        text: [
          "The timetable is pasted to the platform pillar. Up and down trains, from five in the morning to eleven at night.",
          "In the middle, white correction fluid. A whole row painted out.",
          "1:47 a.m. Only the covered time field feels damp under my finger.",
          "Over the correction fluid, faint pencil marks. Erased.",
          "I angle it to the light and read: \"It won't come.\"",
          "Below that, another line: \"Waiting.\"",
          "At the bottom of the timetable, small print: \"Tickets sold at this station are for this station.\"",
          "Inside my pocket, my fingers have gone cold."
        ]
      },
      buy_ticket: {
        id: "buy_ticket",
        label: "Use the ticket machine",
        scene: "station",
        oneTime: true,
        consume: true,
        effects: { addItems: ["White Ticket"], setFlags: { f_ticket: true } },
        text: [
          "The ticket machine. One button. No destination written anywhere.",
          "I press it. The motor turns, and with a clack, a ticket comes out.",
          "A white ticket. In the destination field, just two words: Unoki.",
          "The fare field is blank. The time of issue is 1:47 a.m.",
          "It's barely past eleven.",
          "I turn the ticket over. On the back, a faint fingerprint. A child's.",
          "From the change slot, another sound. I don't look. I walk to the office."
        ]
      },
      read_board: {
        id: "read_board",
        label: "Read the notices",
        scene: "station",
        oneTime: true,
        consume: false,
        effects: { setFlags: { f_rules: 1 } },
        text: [
          "The notice board by the gate. Old sheets pinned one over another.",
          "On top, the station's five rules. Handwritten, in careful characters.",
          "At the bottom, a different sheet. Dense with small print.",
          "\"Clock-out at this station is complete upon confirmation of the roster.\"",
          "\"Staff with a blank clock-out column are considered on duty.\"",
          "\"Do not call the names of on-duty staff at night.\"",
          "\"Staff who are called must not answer.\"",
          "The last line has been erased in pencil. \"Until a replacement comes.\""
        ]
      },
      move_station_crossing: {
        id: "move_station_crossing",
        label: "To the crossing",
        scene: "station",
        goto: "crossing",
        consume: false,
        text: [
          "Out of the station front, back to the crossing.",
          "The bell is closer than before."
        ]
      },
      move_station_office: {
        id: "move_station_office",
        label: "To the office",
        scene: "station",
        goto: "office",
        consume: false,
        text: [
          "I open the glass door and step into the office.",
          "Inside is quieter than outside, and colder."
        ]
      },
      move_station_platform: {
        id: "move_station_platform",
        label: "To the platform",
        scene: "station",
        goto: "platform",
        consume: false,
        text: [
          "Up the stairs to the platform.",
          "I stand behind the white line. The track is closer than I expected."
        ]
      },
      read_logbook: {
        id: "read_logbook",
        label: "Read the logbook",
        scene: "office",
        oneTime: true,
        consume: false,
        effects: { setFlags: { f_log: 1 } },
        text: [
          "The logbook on the desk. Its cover is warped where it got wet and dried.",
          "I open it near the end.",
          "\"1:47 a.m. Switched the bell to manual. Awaiting arrival of the train.\"",
          "The same line continues. The next day, the next month, the next year.",
          "The next page has a different line: \"4:44 a.m. Deadhead train passed. No passengers. Bell returned to automatic.\"",
          "The handwriting shifts by degrees. At first round and childlike. Then an adult's.",
          "Then round again.",
          "The newest line is shaky but still careful: \"Please let it come tonight.\"",
          "I close the logbook. There's ink on my finger. As if my own print pressed it there."
        ]
      },
      check_roster: {
        id: "check_roster",
        label: "Go through the staff roster",
        scene: "office",
        consume: false,
        requires: { notFlags: ["f_member"] },
        puzzle: "p1",
        effects: { setFlags: { f_member: true } },
        text: [
          "I pull the roster from the cabinet. Seven cards.",
          "All of them old. Their corners curled into the shape of fingers.",
          "I look at them one by one."
        ]
      },
      open_control: {
        id: "open_control",
        label: "Enter the code on the control panel",
        scene: "office",
        consume: false,
        requires: { flags: ["f_member"], notFlags: ["f_pin"] },
        puzzle: "p2",
        effects: { setFlags: { f_pin: true } },
        text: [
          "The control panel on the wall. A keypad set into the iron door.",
          "Manual bell release, barrier raise and lower, emergency telephone.",
          "Above the keypad, a label: \"The code is the hour of dawn.\"",
          "I press four digits."
        ]
      },
      pull_manual: {
        id: "pull_manual",
        label: "Stop the manual bell",
        scene: "office",
        consume: false,
        requires: { flags: ["f_pin"] },
        effects: { setFlags: { f_released: true }, time: { set: 1724 } },
        text: [
          "I open the door of the control panel. Inside it's newer than I expected.",
          "The manual release lever. The red handle shines with the grease of hands.",
          "I pull it.",
          "The bell stops.",
          "It was so quiet. I am learning for the first time how quiet.",
          "The barrier rises, slow. Its black-and-white arm points at the sky.",
          "One light goes out in the house beyond the tracks.",
          "Then another. The windows darken in order.",
          "Far off, the sound of rails. A train is coming.",
          "A white light passes over the blank in the timetable. It does not stop. A deadhead run. No passengers aboard.",
          "Before the last window goes dark, someone stands behind it. A hand raised.",
          "A small hand. It stays raised as the window dims.",
          "I open the roster. In the clock-out column, I write a time. 1:47 a.m.",
          "The pen glides. The blank is filled.",
          "There is a blank on my card too. I don't fill it. Not yet."
        ]
      },
      move_office_station: {
        id: "move_office_station",
        label: "Back to the station",
        scene: "office",
        goto: "station",
        consume: false,
        text: [
          "I leave the office. I close the glass door softly.",
          "The bell is still ringing."
        ]
      },
      look_dark: {
        id: "look_dark",
        label: "Look into the dark at the platform's end",
        scene: "platform",
        consume: true,
        effects: { corrosion: 1 },
        text: [
          "The end of the platform. The track is swallowed by the darkness of the mountain.",
          "The blue signal lamp is painfully far.",
          "As I stare, the darkness comes closer.",
          "Something stands on the rails. White clothes.",
          "When I don't look away, it turns slightly sideways.",
          "The height of a child. Nothing above the neck.",
          "The bell swells once. I lower my eyes."
        ]
      },
      board_train: {
        id: "board_train",
        label: "Board the train",
        scene: "platform",
        consume: false,
        requires: { items: ["White Ticket"] },
        effects: { setFlags: { f_boarded: true }, time: { set: 1724 } },
        text: [
          "Two lights at the end of the track. They come slowly closer.",
          "The train glides into the platform. Without a sound.",
          "The doors open. Inside, it's bright.",
          "I hold the white ticket in my palm. Destination: Unoki. This station.",
          "And still, I get on.",
          "The car is empty. Empty, and yet someone is seated in every seat.",
          "All of them face the windows. I see only their backs.",
          "The conductor comes and punches my ticket. Without a word.",
          "I look at it. Destination: Unoki. And in the fare field, one number.",
          "My age."
        ]
      },
      move_platform_station: {
        id: "move_platform_station",
        label: "Back to the station",
        scene: "platform",
        goto: "station",
        consume: false,
        text: [
          "Down the stairs to the station front.",
          "Above me on the platform, the bell rings once, louder."
        ]
      },
      enter_house: {
        id: "enter_house",
        label: "Go into the house",
        scene: "house",
        consume: false,
        effects: { setFlags: { f_house_seen: true } },
        text: [
          "The door of the house was not locked.",
          "Shoes are lined up in the entry. Children's shoes. An old person's sandals. All neatly paired.",
          "One cushion at the step. No one sits on it.",
          "In the inner room, people are sitting. Facing the tracks.",
          "Three clocks on the pillar. All of them read 1:47 a.m.",
          "The calendar on the wall stopped in August, eighteen years ago.",
          "Five backs. Six. Seven. I stop counting.",
          "On every lap, a ticket. A white ticket. The same as mine.",
          "The nearest back is small. A navy summer kimono, a white sash.",
          "Festival clothes. I wore them too. Eighteen summers ago.",
          "Only that one turns toward me.",
          "I remember the face. Small, about to cry, and smiling anyway.",
          "\"Big sister,\" he says. \"It's not coming yet.\""
        ]
      },
      stay_house: {
        id: "stay_house",
        label: "Sit down",
        scene: "house",
        consume: false,
        requires: { flags: ["f_house_seen"] },
        effects: { setFlags: { f_house: true }, time: { set: 1724 } },
        text: [
          "One cushion is empty.",
          "My knees fold on their own.",
          "Seated, I can see the tracks well. The bell of the crossing is not far.",
          "The child beside me sets a ticket on my knee. One for me, too.",
          "No destination is written on it. Only a time. 1:47 a.m.",
          "I try to stand again, and realize my legs won't answer.",
          "Two lights at the end of the track. Coming slowly closer.",
          "No one stands. I don't stand either."
        ]
      },
      move_house_crossing: {
        id: "move_house_crossing",
        label: "Back to the crossing",
        scene: "house",
        goto: "crossing",
        consume: false,
        text: [
          "I stand. My feet follow a moment late.",
          "Out the door. Across the tracks. The bell is still ringing.",
          "When I turn back, the house has one more light than before.",
          "I stop counting. For every light you count, one more waits."
        ]
      }
    },
    puzzles: {
      p1: {
        id: "p1",
        kind: "ledger",
        title: "The Roster's Missing Number",
        hint: "Find the staff member whose clock-out is blank. His contact details are gone too.",
        slips: [
          { no: 1, member: "0101", name: "Gonzo Nagura", phone: "Ext. 12", title: "First stationmaster", date: "21:10", memo: "Retired. Clocked out." },
          { no: 2, member: "0103", name: "Minoru Hasegawa", phone: "Ext. 21", title: "Assistant", date: "22:40", memo: "Transferred. Clocked out." },
          { no: 3, member: "0124", name: "Sachi Oba", phone: "Ext. 24", title: "Ticket window", date: "23:02", memo: "Closure prep. Clocked out." },
          { no: 4, member: "0147", name: "Minato Takase", phone: "-", title: "Night duty", date: "-", memo: "No clock-out. On duty at the same hour for eighteen years." }
        ],
        ledgerCards: [
          { member: "0101", name: "Gonzo Nagura", phone: "Ext. 12", address: "Office", status: "Retired", note: "Clock-out 21:10" },
          { member: "0102", name: "Fumi Nagura", phone: "Ext. 13", address: "Kiosk", status: "Retired", note: "Clock-out 20:48" },
          { member: "0103", name: "Minoru Hasegawa", phone: "Ext. 21", address: "Office", status: "Transferred", note: "Clock-out 22:40" },
          { member: "0124", name: "Sachi Oba", phone: "Ext. 24", address: "Ticket window", status: "Retired", note: "Clock-out 23:02" },
          { member: "0133", name: "Jun Yuki", phone: "Ext. 33", address: "Track maintenance", status: "Transferred", note: "Clock-out 19:15" },
          { member: "0147", name: "Minato Takase", phone: "-", address: "Night duty", status: "On duty", note: "No clock-out record" },
          { member: "0150", name: "Akari Takase", phone: "Ext. 50", address: "Relief", status: "On duty", note: "Clock-out - (tonight)" }
        ],
        answer: "0147",
        identify: [
          "0147. Minato Takase.",
          "My finger stops on one card.",
          "Hired eighteen years ago. Clock-out: blank.",
          "In the phone column there is only a dash.",
          "The roster erases the contact details of anyone who can't clock out, the first page of the logbook said.",
          "Someone has been working at this station for eighteen years.",
          "Since the night my little brother disappeared.",
          "Beneath the card, an old ticket. A white ticket. Destination: Unoki.",
          "Issued at 1:47 a.m.",
          "The same time as the ticket in my pocket."
        ],
        wrong: [
          "I turn the cards. Every one still has contact details.",
          "This one went home properly.",
          "...Let me look again for the one whose contact is gone."
        ]
      },
      p2: {
        id: "p2",
        kind: "pin",
        title: "The Control Panel Code",
        keypad: {
          prompt: [
            "The keypad on the control panel. Four digits.",
            "A small label: \"The code is the hour of dawn.\"",
            "The hour of dawn is in the last line of the logbook."
          ],
          code: "0444",
          hints: [
            "The hour of dawn is written in the office logbook.",
            "The hour the deadhead passes and the hour the bell is returned are the same.",
            "4:44 a.m. As digits: 0444."
          ],
          correct: [
            "0, 4, 4, 4.",
            "Beep, beep, beep, beep.",
            "A pause, then a click. The display stops at 0444.",
            "The iron door opens with only the pressure of my fingers.",
            "Inside the panel, a manual lever. A red handle.",
            "Beside it, an old photograph taped to the metal.",
            "A photo taken in front of the station. Me, Minato, and the bell.",
            "Minato holds a red flag. He's waving it.",
            "On the back, in pencil: \"Big sister and the station work.\"",
            "I put my hand on the lever."
          ],
          wrong: [
            "A low buzz. The display doesn't light.",
            "I read the label again. \"The code is the hour of dawn.\"",
            "I can press as many times as I like. It costs no time."
          ],
          after: [
            "Another label inside the door: \"Manual release stands in place of clocking out.\"",
            "Beneath it, small: \"Stop it, and it comes back.\""
          ]
        }
      }
    },
    endings: {
      A: {
        id: "A",
        title: "On Schedule",
        kind: "bad",
        type: "BAD",
        hint: "Do nothing until dawn.",
        text: [
          "The night ends.",
          "The platform clock says 4:44. An hour that appears nowhere on any timetable.",
          "The bell has stopped.",
          "The barrier rises. No one crosses.",
          "I go back into the office. The roster lies open.",
          "My card is on top. Akari Takase. Hired eighteen years ago.",
          "No. I started last week.",
          "The clock-out column is white. The correction fluid is still wet.",
          "The timetable is open too. The blank in the middle has been filled.",
          "1:47 a.m. Local train. Terminating at Unoki.",
          "Beneath it, the driver's name. Akari Takase.",
          "The morning train arrives. I stand on the platform and watch it go by.",
          "There are no passengers inside. There is no one in the driver's seat.",
          "After the train leaves, the bell begins to ring.",
          "In my pocket. In my chest. Clang, clang, clang, clang.",
          "It will ring until the next replacement comes."
        ]
      },
      B: {
        id: "B",
        title: "Company",
        kind: "bad",
        type: "BAD",
        hint: "Sit down in the house beyond the tracks.",
        text: [
          "I sit on the cushion until the night ends.",
          "Inside the house it stays half dark. The only light is outside the windows.",
          "The child beside me holds out a ticket.",
          "\"This one's yours, big sister.\"",
          "I take it. No destination. Only a time. 1:47 a.m.",
          "Two lights at the end of the track. Coming closer.",
          "No one stands.",
          "The train passes the crossing. A white light sweeps the window.",
          "I think it has passed. But the light stays, motionless, inside the glass.",
          "I hear the front door open. Someone comes in.",
          "A new white ticket. Another cushion.",
          "\"How many next, do you think?\" says the child.",
          "I don't answer. If I answer, I feel my role would change.",
          "I keep sitting facing the tracks. Waiting for a train that will never come."
        ]
      },
        C: {
        id: "C",
        title: "Last Train",
        kind: "normal",
        type: "NORMAL",
        hint: "Take the white ticket and board the train at the platform.",
        text: [
          "The train runs quietly.",
          "Outside the window it is always the station. The same platform, the same clock, the same bell.",
          "The conductor comes again. He punches the ticket again.",
          "\"Next stop, Unoki.\"",
          "I get off.",
          "The platform is in morning light. An ordinary morning.",
          "The warning bell at the crossing has stopped.",
          "I leave the station and go home. I climb the stairs of my apartment.",
          "On the desk lies a white ticket. I don't remember putting it in my pocket.",
          "Destination: Unoki. Issued at 1:47 a.m.",
          "The date is tomorrow.",
          "That night I wake in bed.",
          "Clang, clang, clang, clang.",
          "Through the wall I hear the crossing. There is no mountain and no track in this room.",
          "I pull the blanket over my head. The sound doesn't stop until morning."
        ]
      },
      D: {
        id: "D",
        title: "Deadhead",
        kind: "true",
        type: "TRUE",
        hint: "Open the control panel with the hour of dawn, then stop the manual bell.",
        text: [
          "After the bell stopped, the night said nothing for a long while.",
          "The barrier stayed up. I felt it would never come down again.",
          "The house beyond the tracks thins, as if breathed away.",
          "A deadhead train passes through the platform. Its windows are dark.",
          "In the last window, a hand. Not a small hand. An adult's. And yet it waves the way a child does.",
          "I open the roster.",
          "Minato Takase. Clock-out, 1:47 a.m.",
          "As I write, the card goes light in my fingers.",
          "Morning comes. The station clock moves for the first time.",
          "I leave the station. The barrier holds its white arm up to the sky.",
          "Next spring this station will be gone. The track will remain.",
          "In the office roster there is a card with my name. Its clock-out column is empty.",
          "I will fill it someday. Someday, until someone comes.",
          "On the way home, wind comes down from the mountain.",
          "There is no warning bell.",
          "Instead, far down the rail, a small clang.",
          "In answer, another clang.",
          "Both my hands are in my pockets."
        ]
      }
    },
    endingRules: [
      { id: "D", requires: { flags: ["f_released"] } },
      { id: "C", requires: { flags: ["f_boarded"] } },
      { id: "B", requires: { flags: ["f_house"] } },
      { id: "A", requires: {} }
    ],
    vignettes: [
      {
        id: "v_keeper",
        title: "The Missing Staff Member",
        unlock: { endings: ["A"] },
        unlockLabel: "After ending A",
        text: [
          "For eighteen years, 0147 has never collected a wage.",
          "Since he never collects it, he doesn't exist in accounting. Since he doesn't exist, no one can process his retirement.",
          "The station's electricity is still paid from 0147's account. The balance never falls.",
          "Last year, the company sent a confirmation form. Just once.",
          "\"Please confirm whether you are currently employed.\"",
          "It came back in a child's handwriting: \"Still waiting.\"",
          "The form was put back in the cabinet with its clock-out column still blank.",
          "The roster's missing number is not a vacancy. He simply hasn't come back yet."
        ]
      },
      {
        id: "v_ticket",
        title: "The White Ticket",
        unlock: { endings: ["C"] },
        unlockLabel: "After ending C",
        text: [
          "The ticket machine has one button because there is only one destination.",
          "This station. Nothing else is sold.",
          "Over the years, many people bought it. The tickets are gathered on laps in the house.",
          "Every ticket bears the same time. 1:47 a.m.",
          "Once, a ticket came out with a different destination.",
          "The name of the town where its buyer was born.",
          "That person tore it up, left it at the station, and went home.",
          "The next morning, the same ticket lay before the machine. The tear had folded itself back together.",
          "Since then the machine has never broken. There is no one left to fix it."
        ]
      }
    ],
    hints: {
      p1: [
        "Go through the roster in the office. There are seven cards.",
        "The one with no clock-out record has no contact details either. Look at the phone column.",
        "Choose the card whose phone column is a dash. The staff number is 0147."
      ],
      p2: [
        "Open the control panel only after searching the roster.",
        "The code is four digits: the hour of dawn, in the last line of the logbook.",
        "4:44 a.m. That is 0444."
      ],
      endB: [
        "Cross the tracks only after hearing the bell.",
        "You can go into the house beyond the tracks. You can also come back.",
        "Sitting down in the house ends the night. If you want to return, do it before you sit."
      ],
      endD: [
        "Read the logbook and roster in the office, then open the control panel.",
        "The code is the hour of dawn. Look at the last line of the logbook.",
        "0444. Pull the lever and the night ends."
      ]
    }
  };

  if (typeof module !== "undefined" && module.exports) module.exports = packs;
})(typeof globalThis !== "undefined" ? globalThis : this);
