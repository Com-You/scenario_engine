/*
 * The Caretaker - English game pack
 * Static data only. Logic lives in engine.js.
 * Registers at RETURN_DEADLINE_GAME_PACKS["caretaker"].en
 * Contract: docs/tasks/horror-trilogy/README.md
 */
(function (root) {
  "use strict";

  var packs = (root.RETURN_DEADLINE_GAME_PACKS = root.RETURN_DEADLINE_GAME_PACKS || {});
  var game = (packs["caretaker"] = packs["caretaker"] || {});

  game.en = {
    meta: {
      title: "The Caretaker",
      subtitle: "One nameplate changes every night.",
      intro: [
        "Tokoyo Hall. A wooden two-story apartment, twenty minutes up the hill from the station.",
        "Forty years old. Eight rooms. Three tenants.",
        "Last night a letter came to my room. Addressed to me. No stamp.",
        "Inside were a key ring and one line: \"Please wait in the caretaker's office for a single night. Your payment is your name.\"",
        "The sender: Shozo Mamiya, caretaker of Tokoyo Hall.",
        "I came to take my name back. I don't even know which name that is.",
        "23:00. One lamp burns at the gate. Only the caretaker's office window is bright.",
        "Eight keys on the ring. Which key fits which door is something only the nameplates know."
      ],
      rules: {
        posted: [
          "One. Before midnight, check every nameplate. On any night when the plates outnumber the tenants, begin again.",
          "Two. Return delivered mail to the room it is addressed to. Mail with no address goes to the basement mailboxes.",
          "Three. No one lives in Room 201. If you hear a sound, do not answer.",
          "Four. Once you have read the caretaker's diary, resume from the same page. Do not turn the added pages.",
          "Five. Trust a visitor's name only as they give it. Do not open the door to anyone who calls you by a name that is not on the plates.",
          "Six. By 4:44 in the morning, every key must be back in the caretaker's office. If even one is missing, morning will not come."
        ],
        cautions: [
          "Do not look into the office mirror before you have checked the nameplates.",
          "On a night when the rooftop water tank makes no sound, do not go up to the roof.",
          "If a piece of mail is addressed to you, do not go to that room.",
          "If the hallway lights blink three times, stop walking.",
          "If someone calls your name, turn around first, and only then answer."
        ]
      },
      characters: {
        watashi: { name: "Shizuka", full: "Shizuka Kiryu", color: "#e7dcc6" },
        mamiya: { name: "Mamiya", full: "Shozo Mamiya", color: "#b9a273" },
        tsukamoto: { name: "Tsukamoto", full: "Yone Tsukamoto", color: "#8fa99b" },
        saeki: { name: "Saeki", full: "Jun Saeki", color: "#a9b8c9" },
        madoka: { name: "Madoka", full: "Madoka", color: "#e0b39c" }
      },
      ui: {
        place: {
          parking: "Bicycle Lot",
          office: "Caretaker's Office",
          corridor: "Hallway",
          room201: "Vacant Room 201",
          tenant: "Room 202 - Tsukamoto",
          mailroom: "Basement Mailboxes",
          basement: "Basement Boiler Room",
          rooftop: "Rooftop"
        },
        time: {
          label: "Time",
          open: "23:00 - rounds begin",
          closed: "Night rounds",
          deadline: "Keys due 04:44"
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
          title: "To Title"
        },
        messages: {
          saved: "Saved.",
          loaded: "Loaded.",
          saveFailed: "Could not save.",
          autoSaved: "Auto-saved.",
          itemAdded: "Obtained - {item}",
          itemFull: "You cannot carry more. Put something down first.",
          corrosionUp: "Something inside you turns rough.",
          corrosionDown: "Your breath comes back, a little.",
          wrong: "...Wrong.",
          solved: "Something clicks into place.",
          endingNew: "Ending collected.",
          endingSeen: "This ending is already collected.",
          vignetteNew: "A short side story opened.",
          locked: "???",
          noSlot: "Empty slot.",
          overwrite: "Overwrite?",
          wrongPin: "Wrong code. You can try again.",
          workDone: "{done} checks tonight",
          noItem: "You don't have that."
        }
      }
    },

    scenes: {
      parking: {
        id: "parking",
        title: "Bicycle Lot",
        place: "Before the gate",
        desc: [
          "Tokoyo Hall. A wooden two-story apartment, twenty minutes up the hill from the station.",
          "The paint is peeling and the gutter is bent. Forty years old. Eight rooms. Three tenants.",
          "Three bicycles in the lot. All rusted, each saddle wrapped in plastic.",
          "One lamp at the gate. The second-floor windows are shut. Only the caretaker's office is bright.",
          "A large moth circles the mailbox again and again."
        ],
        ambient: "A train somewhere far off. The gate lamp hums.",
        actions: ["arrive_office"],
        exits: ["office"]
      },
      office: {
        id: "office",
        title: "Caretaker's Office",
        place: "Before the key cabinet",
        desc: [
          "A six-mat caretaker's office. Desk, sofa set, key cabinet, mirror. No window; the vent fan turns.",
          "Eight hooks in the key cabinet. Seven keys, and on the eighth only a nameplate. \"201\".",
          "The caretaker's diary lies on the desk. The fan stirs its page corners.",
          "Only the frame of the wall mirror remains. The glass is still clouded.",
          "The intercom's main unit is lit, though no one pressed it."
        ],
        descVariants: [
          {
            flags: ["f_diary"],
            desc: [
              "The caretaker's office. The diary on the desk is still open.",
              "The same page seems to be stacked thicker than before.",
              "The hooks of the key cabinet. Only the empty nameplate, \"201\", is swinging.",
              "The mirror is still clouded. In the fog, a finger-written trace: 'give it back'.",
              "The intercom lamp goes on and off by itself."
            ]
          },
          {
            flags: ["f_pin"],
            desc: [
              "The caretaker's office. The diary is closed. One page shows from the edge anyway.",
              "Eight hooks in the key cabinet. ...One more key than before.",
              "Which one was added, the nameplates do not say.",
              "The mirror's fog has thinned. What it shows is my back.",
              "The intercom gives a short ring. Toward an empty hallway."
            ]
          }
        ],
        ambient: "The low drone of the vent fan. A key rings once inside the cabinet.",
        actions: ["read_diary", "order_diary", "check_keys", "coffee_rest", "hide_closet", "end_dawn", "move_office_corridor"],
        exits: ["parking", "corridor"]
      },
      corridor: {
        id: "corridor",
        title: "Hallway",
        place: "Before the nameplate board",
        desc: [
          "The first-floor hallway. Stairs at the far end. Every other ceiling light is on.",
          "The nameplate board by the entrance. Plates for eight rooms in small frames.",
          "102 Tsukamoto. 103 Saeki. The other frames hold no names.",
          "In the 201 frame, the plate is half out, showing a white edge.",
          "From the far end, the sound of running water. It does not stop."
        ],
        descVariants: [
          {
            flags: ["f_nameplate"],
            desc: [
              "The hallway. Back before the nameplate board.",
              "102 Tsukamoto. 103 Saeki. Six empty frames.",
              "But there is one more empty frame than before.",
              "The white edge of the 201 frame has widened a little.",
              "The water has not stopped."
            ]
          },
          {
            flags: ["f_girl"],
            desc: [
              "The hallway. Before the nameplate board.",
              "101 Kiryu. 102 Kiryu. 103 Kiryu. 104 Kiryu.",
              "201 Kiryu. 202 Kiryu. 203 Kiryu. 204 Kiryu.",
              "All of them, my name. I never put them there.",
              "The water sounds like singing. A child's song."
            ]
          }
        ],
        ambient: "The hum of fluorescent lights. Somewhere, a drip.",
        actions: ["check_nameplates", "inspect_board", "knock_201", "restore_nameplate", "move_corridor_office", "move_corridor_201", "move_corridor_tenant", "move_corridor_mailroom", "move_corridor_rooftop"],
        exits: ["office", "room201", "tenant", "mailroom", "rooftop"]
      },
      room201: {
        id: "room201",
        title: "Vacant Room 201",
        place: "Before the closet",
        desc: [
          "Room 201. The key would not turn. When I pushed, the door opened from the inside.",
          "Six mats and a kitchen. Outside the window is the neighbor's wall; dark even at noon.",
          "The tatami is dry. Yet the soles of my feet grow damp.",
          "The closet door is half open. Inside, a small key box.",
          "In a corner of the ceiling, a stain the height of a child. It has the shape of a reaching hand."
        ],
        descVariants: [
          {
            flags: ["f_pin"],
            desc: [
              "Room 201. The key box in the closet stands open.",
              "One shoe lies on its side. The mud on it is not dry.",
              "On the window glass, letters written by a finger: 'thank you'.",
              "The ceiling stain has shrunk a little.",
              "The kitchen drip has stopped."
            ]
          },
          {
            flags: ["f_girl"],
            desc: [
              "Room 201. A girl stands in the corner.",
              "She is see-through, yet her feet cast a shadow on the tatami.",
              "The height marks on the wall have grown from five to six.",
              "Beside the top line, a name I can read this time: 'Madoka'.",
              "The wall beyond the window is a little brighter."
            ]
          }
        ],
        ambient: "A child's song, somewhere. It stops, then starts again.",
        actions: ["examine_201", "read_201_slot", "open_closet_pin", "talk_girl", "move_201_corridor"],
        exits: ["corridor"]
      },
      tenant: {
        id: "tenant",
        title: "Room 202",
        place: "Tsukamoto's doorway",
        desc: [
          "Room 202. The third chime of the bell opened the door.",
          "Inside: cardboard boxes, and a small altar with a green cover. The smell of incense.",
          "Tsukamoto stands clear of the mail piled at the step, careful not to tread on it.",
          "The clock in the living room has stopped. The hands read 4:44.",
          "On the far sliding door, a child-height scar. The name is worn away."
        ],
        descVariants: [
          {
            flags: ["f_met_yone"],
            desc: [
              "Room 202. Tsukamoto poured me tea.",
              "A photo on the altar. A young woman holding a child.",
              "The clock is still stopped. 4:44.",
              "The mail at the step has grown since I came in.",
              "The scar on the sliding door is a little higher."
            ]
          }
        ],
        ambient: "The kettle. It will not stop its small, endless sound.",
        actions: ["talk_yone", "read_tenant_mail", "give_keys_yone", "move_tenant_corridor"],
        exits: ["corridor"]
      },
      mailroom: {
        id: "mailroom",
        title: "Basement Mailboxes",
        place: "Before the mailbox wall",
        desc: [
          "Down the stairs, the mailbox wall. Eight boxes in room-number order.",
          "A red label on the slots: 'Do not return undeliverable mail.'",
          "Only the 201 box hangs open. Empty inside. Its back partition is gone.",
          "From the ceiling, the mail chute pipe. It leads to the slots above.",
          "A letter lies on the floor. Sealed."
        ],
        descVariants: [
          {
            flagsMin: { f_slips: 7 },
            desc: [
              "The mailbox wall. Seven pieces of mail in my hands.",
              "Every slot is shut. Only 201 stays open.",
              "Something slides inside the pipe. From above to below.",
              "The letter on the floor was picked up. An identical one has fallen again.",
              "The label reads a little differently: 'Return it and the addressees multiply.'"
            ]
          },
          {
            flags: ["f_member"],
            desc: [
              "The mailbox wall. After reading the register.",
              "The 201 slot. Something is wedged inside.",
              "I reach in. The back is missing. My arm goes in to the shoulder.",
              "Beyond the wall it is cold. Someone's hand touches my fingers.",
              "I pull back. Red ink on my fingertips."
            ]
          }
        ],
        ambient: "Wind through the pipes. Now and then, the sound of a letter falling.",
        actions: ["inspect_boxes", "take_mail_floor", "read_register", "end_return", "move_mailroom_corridor", "move_mailroom_basement"],
        exits: ["corridor", "basement"]
      },
      basement: {
        id: "basement",
        title: "Basement Boiler Room",
        place: "Before the boiler",
        desc: [
          "The boiler room. Boiler, pipes, an old cot. The bulb hangs bare.",
          "The boiler is cold. Yet the pressure gauge is pinned past its limit.",
          "A folding cot at the back. A folded blanket, and by the pillow a nameplate: 'Mamiya'.",
          "The mail chute's receiving tray is fixed to the wall. Two letters in it.",
          "A register of names on the wall. Thick as an old address book."
        ],
        descVariants: [
          {
            flagsMin: { f_tape: 3 },
            desc: [
              "The boiler room. After the last page of the diary was read.",
              "The pressure gauge trembles, pinned past its limit.",
              "The blanket on the cot is unfolded. As if someone just got up.",
              "A new letter in the tray. Addressed to me.",
              "The register lies open on its own."
            ]
          }
        ],
        ambient: "Water climbing inside the pipes. The boiler coughs, once.",
        actions: ["inspect_boiler", "take_mail_tray", "read_ledger", "end_last_page", "move_basement_mailroom"],
        exits: ["mailroom"]
      },
      rooftop: {
        id: "rooftop",
        title: "Rooftop",
        place: "Below the water tank",
        desc: [
          "Out onto the roof. The water tank stands black under the moon.",
          "Its legs are rusted; the ladder has a padlock.",
          "Rows of laundry poles. Nothing hangs from any of them.",
          "Beyond the ridge, the town lights. Tokoyo Hall alone has so few.",
          "A child's boot, one of a pair, in the drain. Dry."
        ],
        descVariants: [
          {
            flags: ["f_pin"],
            desc: [
              "The rooftop. The ladder's padlock hangs open.",
              "Water falls inside the tank.",
              "There are two pairs of boots now.",
              "The town lights are closer than before.",
              "Something is wedged in the tank's inspection hatch. A letter."
            ]
          }
        ],
        ambient: "Water falling inside the tank. There is no one below.",
        actions: ["take_mail_tank", "move_rooftop_corridor"],
        exits: ["corridor"]
      }
    },

    actions: {
      arrive_office: {
        id: "arrive_office",
        label: "Head for the office",
        scene: "parking",
        goto: "office",
        consume: false,
        text: [
          "Through the gate. One lamp. The shadow of the mailbox stretches at my feet.",
          "A figure in the office window. Small, and seated.",
          "Before I could press the bell, the door opened. A key turned from inside.",
          "A hoarse voice from within. 'I have been waiting for you.'",
          "I tightened my grip on the key ring. Eight keys rang at once."
        ]
      },
      read_diary: {
        id: "read_diary",
        label: "Open the caretaker's diary",
        scene: "office",
        oneTime: true,
        consume: false,
        effects: { setFlags: { f_diary: true } },
        text: [
          "The diary on the desk. The leather cover shines black with hand grease.",
          "Open, the same page lies stacked many times over. Only the dates differ, a little.",
          "'March 3. Room 201, vacated. Name taken into custody. No prospect of return.'",
          "'March 4. Room 201, vacated. Name taken into custody. No prospect of return.'",
          "'March 5. Room 201, vacated. Name taken into custody. No prospect of return.'",
          "At the bottom of each page, an old stamp. Times, it seems. 03:00, 07:00, 11:00.",
          "Past a point, the pages are blank. Even blank pages carry the stamp.",
          "Mamiya: If you take them out of order, the diary grows. Do not read the pages that grow.",
          "Mamiya: There is a clock on the wall. Set its hands to the stamps in order. When they match, the diary closes."
        ]
      },
      order_diary: {
        id: "order_diary",
        label: "Set the clock to the stamps",
        scene: "office",
        consume: true,
        requires: { flags: ["f_diary"], flagsMax: { f_tape: 2 } },
        puzzle: "p_diary",
        effects: { addFlags: { f_tape: 1 } },
        text: [
          "I set the clock's hands to the stamps in order.",
          "Fast-forward to advance, rewind to go back. One minute at a time.",
          "The moment they matched, a page of the diary turned.",
          "The turned page did not multiply. It vanished."
        ]
      },
      check_keys: {
        id: "check_keys",
        label: "Check the key cabinet",
        scene: "office",
        oneTime: true,
        consume: false,
        effects: { addFlags: { f_slips: 1 } },
        text: [
          "Before the key cabinet. Eight hooks, seven keys.",
          "On the empty hook, only a nameplate. \"201\".",
          "I take one key. A small envelope was tucked beneath it.",
          "Addressed to 'the next caretaker'. From Shozo Mamiya.",
          "The flap is open. Inside, an old photo. The girl in it has a face like mine.",
          "Mamiya: That was mail meant for you.",
          "Mamiya: Its address had gone missing."
        ]
      },
      coffee_rest: {
        id: "coffee_rest",
        label: "Drink a can of coffee",
        scene: "office",
        oneTime: true,
        consume: false,
        effects: { corrosion: -1 },
        text: [
          "A can of coffee at the corner of the desk. Still warm.",
          "One sip. Sweet, and old.",
          "When I finish it, there are two empty cans.",
          "...Mine is still half full."
        ]
      },
      hide_closet: {
        id: "hide_closet",
        label: "Hide in the storage closet",
        scene: "office",
        consume: false,
        effects: { setFlags: { f_hide: true }, setTime: 1724 },
        text: [
          "I fold myself into the storage closet at the back of the office.",
          "Cleaning supplies, an old umbrella. I shut the door from inside.",
          "Footsteps outside. Slow, careful steps on the floor.",
          "A knock. Three times. A pause. Three more.",
          "'I have come for your name.' The voice was mine.",
          "The handle turns. It does not turn. ...The door was locked from outside.",
          "I held my breath. I held it, and morning did not come."
        ]
      },
      end_dawn: {
        id: "end_dawn",
        label: "Return every key and wait for dawn",
        scene: "office",
        consume: false,
        requires: { flags: ["f_diary"] },
        effects: { setFlags: { f_clockout: true }, setTime: 1724 },
        text: [
          "I put the key ring back in the cabinet. Eight keys on eight hooks.",
          "The last key came from under the 201 nameplate.",
          "The wall clock reads 4:44. The hands had moved on their own.",
          "I open the office door. The hallway lights go out one by one.",
          "A new page in the diary on the desk. Tonight's date.",
          "'April 1. New caretaker in post. Name taken into custody. No prospect of return.'",
          "Mamiya: Good work. I will take it from here.",
          "Mamiya was smiling. At the wall where the mirror should be."
        ]
      },
      move_office_corridor: {
        id: "move_office_corridor",
        label: "Step into the hallway",
        scene: "office",
        goto: "corridor",
        consume: false,
        text: [
          "I step out of the office.",
          "A key rings once in the cabinet."
        ]
      },
      check_nameplates: {
        id: "check_nameplates",
        label: "Check the nameplates",
        scene: "corridor",
        consume: false,
        effects: { setFlags: { f_nameplate: true } },
        descVariants: [
          {
            flags: ["f_nameplate"],
            desc: [
              "I read the board.",
              "101 empty. 102 Tsukamoto. 103 Saeki. 104 empty.",
              "201 empty. 202 empty. 203 empty. 204 empty.",
              "The same as before. But one more empty frame, I think.",
              "The 201 plate is half pulled out."
            ]
          },
          {
            flags: ["f_girl"],
            desc: [
              "I read the board.",
              "101 Kiryu. 102 Kiryu. 103 Kiryu. 104 Kiryu.",
              "201 Kiryu. 202 Kiryu. 203 Kiryu. 204 Kiryu.",
              "Every one is my name.",
              "Only the 201 frame floats free. Not pasted, and yet there."
            ]
          }
        ],
        text: [
          "I read the board. Four plates in the 100s, four in the 200s.",
          "101 empty. 102 Tsukamoto. 103 Saeki. 104 empty.",
          "201 empty. 202 empty. 203 empty. 204 empty.",
          "...Tsukamoto lives in 202, Saeki in 203. I am sure of it.",
          "The plates do not match the tenants. A name shows faintly through an empty frame.",
          "I remember what the caretaker told me: 'One plate changes every night.'"
        ]
      },
      inspect_board: {
        id: "inspect_board",
        label: "Look behind the nameplate board",
        scene: "corridor",
        consume: false,
        requires: { flags: ["f_nameplate"] },
        effects: { addFlags: { f_slips: 1 }, setFlags: { f_shelf: true } },
        text: [
          "The back of the nameplate board. The frames are nailed on.",
          "I pull one frame loose. An old plate was wedged behind it.",
          "'201 Kiryu Shizuka.' My name. The ink is fresh.",
          "Behind the other frames, the same plate. Eight of them, all my name.",
          "An envelope falls from behind the plates. No stamp. Addressed to Room 201.",
          "The sender is 'Caretaker, Tokoyo Hall'. The letter is blank. Only the postmark: tomorrow's date."
        ]
      },
      knock_201: {
        id: "knock_201",
        label: "Knock on the door of 201",
        scene: "corridor",
        consume: true,
        requires: { notFlags: ["f_knocked201"] },
        effects: { setFlags: { f_knocked201: true } },
        text: [
          "I knock three times on the door of 201.",
          "No answer. Instead, the door opens from inside.",
          "No one there. It is not locked.",
          "Rule three on the board: 'If you hear a sound, do not answer.'",
          "I did not answer. Only the door invites me in.",
          "...I have to go in. The hallway lights blink three times."
        ]
      },
      restore_nameplate: {
        id: "restore_nameplate",
        label: "Put the nameplates back",
        scene: "corridor",
        consume: false,
        requires: { flags: ["f_shelf", "f_member", "f_girl"], items: ["201の名札"], flagsMin: { f_slips: 7 } },
        effects: { setFlags: { f_true_name: true }, setTime: 1724 },
        text: [
          "I stand before the nameplate board. Eight frames.",
          "Into the 201 frame, I put the plate from the closet.",
          "'Madoka.' That is all it says.",
          "I take down every plate with my name. Eight of them. Into the mailbox slot.",
          "One by one, the frames return to their right names.",
          "101 empty. 102 Tsukamoto. 103 Saeki. ...201 Madoka.",
          "Last, I put the caretaker's key into the 201 mailbox.",
          "The wall clock reads 4:44. For the first time, its hands point to the right time."
        ]
      },
      move_corridor_office: {
        id: "move_corridor_office",
        label: "Return to the office",
        scene: "corridor",
        goto: "office",
        consume: false,
        text: [
          "Back to the caretaker's office.",
          "The diary on the desk lies open to a different page."
        ]
      },
      move_corridor_201: {
        id: "move_corridor_201",
        label: "Enter Room 201",
        scene: "corridor",
        goto: "room201",
        consume: false,
        requires: { flags: ["f_knocked201"] },
        text: [
          "I step into Room 201.",
          "The door closes behind me. There is no sound of a lock."
        ]
      },
      move_corridor_tenant: {
        id: "move_corridor_tenant",
        label: "Visit Room 202",
        scene: "corridor",
        goto: "tenant",
        consume: false,
        text: [
          "I ring the bell of Room 202.",
          "At the third chime, the door opens."
        ]
      },
      move_corridor_mailroom: {
        id: "move_corridor_mailroom",
        label: "Go down to the basement mailboxes",
        scene: "corridor",
        goto: "mailroom",
        consume: false,
        text: [
          "Down the stairs at the end of the hallway.",
          "The deeper I go, the stronger the smell of mail ink."
        ]
      },
      move_corridor_rooftop: {
        id: "move_corridor_rooftop",
        label: "Go up to the roof",
        scene: "corridor",
        goto: "rooftop",
        consume: false,
        text: [
          "Up the fire stairs to the roof.",
          "The shadow of the water tank stands before the moon."
        ]
      },
      examine_201: {
        id: "examine_201",
        label: "Look around the room",
        scene: "room201",
        oneTime: true,
        consume: true,
        effects: { corrosion: 1, setFlags: { f_room201: true } },
        text: [
          "I step onto the tatami. It is dry, yet my soles grow damp.",
          "The kitchen tap is shut, yet water drips.",
          "The closet. Behind the sliding door, a space the height of a child.",
          "Pencil lines on the wall. Height marks. Five. The lowest at my waist.",
          "Beside the lines, a name. Unreadable. Erased over and over.",
          "The ceiling stain has the shape of a reaching hand.",
          "On the window glass, breath-written letters: 'give it back'."
        ]
      },
      read_201_slot: {
        id: "read_201_slot",
        label: "Check the mail slot on the door",
        scene: "room201",
        oneTime: true,
        consume: false,
        requires: { flags: ["f_room201"] },
        effects: { addFlags: { f_slips: 1 } },
        text: [
          "Inside the door, a mail slot.",
          "One envelope inside. Addressed to Room 201.",
          "From Yone Tsukamoto. Stamped in red: 'Do not forward'.",
          "Inside, an old photo. Two children before Tokoyo Hall.",
          "One is me. The other is Madoka. I remember her name.",
          "...Why do I remember it?"
        ]
      },
      open_closet_pin: {
        id: "open_closet_pin",
        label: "Open the key box in the closet",
        scene: "room201",
        consume: false,
        requires: { flags: ["f_member"], notFlags: ["f_pin"] },
        puzzle: "p_pin",
        effects: { setFlags: { f_pin: true }, addItems: ["日誌の抜けページ"] },
        text: [
          "A small key box at the back of the closet. A four-digit keypad.",
          "The room number is the code, the diary said.",
          "Four digits. Leading zero."
        ]
      },
      talk_girl: {
        id: "talk_girl",
        label: "Talk to the child",
        scene: "room201",
        oneTime: true,
        consume: false,
        requires: { flags: ["f_pin"] },
        effects: { setFlags: { f_girl: true }, addItems: ["201の名札"] },
        text: [
          "The owner of the shoe stood in the corner of the room.",
          "A girl. About eight. Thin arms and legs, and only her face is clear.",
          "Madoka: You finally came.",
          "Shizuka: ...Do you know me?",
          "Madoka: You only lent out your name. Of course you don't remember.",
          "Madoka: I stay in 201. No nameplate, so no one calls me.",
          "Madoka: My sister's name is everywhere. Eight of them.",
          "Shizuka: ...Eight?",
          "Madoka pointed toward the hallway with the nameplate board. Her fingertip was faintly transparent."
        ]
      },
      move_201_corridor: {
        id: "move_201_corridor",
        label: "Return to the hallway",
        scene: "room201",
        goto: "corridor",
        consume: false,
        text: [
          "I leave 201.",
          "Behind me, a child's footstep sounds once."
        ]
      },
      talk_yone: {
        id: "talk_yone",
        label: "Talk to Tsukamoto",
        scene: "tenant",
        oneTime: true,
        consume: false,
        effects: { setFlags: { f_met_yone: true } },
        text: [
          "Tsukamoto smiled a little as soon as she saw my face.",
          "Tsukamoto: Mamiya told me. The one-night caretaker.",
          "Tsukamoto: Mail piles up in this building. Mail with no address.",
          "Tsukamoto: Don't return it to the basement boxes. They say a room appears for every piece you return.",
          "Tsukamoto: 201 upstairs has been empty forever. It makes noise, but no one lives there.",
          "Shizuka: Do you know a child named Madoka?",
          "Tsukamoto's hand stopped. Until the tea leaves settled in her cup.",
          "Tsukamoto: ...I don't. There is no such child in this building."
        ]
      },
      read_tenant_mail: {
        id: "read_tenant_mail",
        label: "Pick up the mail at the door",
        scene: "tenant",
        oneTime: true,
        consume: false,
        requires: { flags: ["f_met_yone"] },
        effects: { addFlags: { f_slips: 1 } },
        text: [
          "Mail piled at the entry step.",
          "Tsukamoto had been stepping around it.",
          "The top envelope. Addressed to 'Yone Tsukamoto'. But the room number has been rewritten to '201'.",
          "The sender is Tsukamoto herself. Posted ten years ago.",
          "Tsukamoto: It came back. I sent it, and it came back.",
          "Tsukamoto: So I don't send it anymore. Not even to the post office."
        ]
      },
      give_keys_yone: {
        id: "give_keys_yone",
        label: "Hand the keys to Tsukamoto",
        scene: "tenant",
        consume: false,
        requires: { flags: ["f_met_yone"] },
        effects: { setFlags: { f_key_given: true }, setTime: 1724 },
        text: [
          "I set the key ring before Tsukamoto.",
          "Tsukamoto: ...Are you sure?",
          "Shizuka: I was asked for one night. I'm not a tenant.",
          "Tsukamoto checked each key. Last, she lifted the 201 nameplate.",
          "Tsukamoto: The 201 key is never here. It never is.",
          "Outside the window, dawn was starting. The living-room clock had come to 4:44 without my noticing.",
          "Tsukamoto: I'll do the rounds tonight. She stepped outside, keys ringing.",
          "The footsteps beyond the door slowly became my own."
        ]
      },
      move_tenant_corridor: {
        id: "move_tenant_corridor",
        label: "Step into the hallway",
        scene: "tenant",
        goto: "corridor",
        consume: false,
        text: [
          "I take my leave of 202.",
          "Tsukamoto stayed bowed at the door, not moving."
        ]
      },
      inspect_boxes: {
        id: "inspect_boxes",
        label: "Inspect the mailbox wall",
        scene: "mailroom",
        consume: false,
        text: [
          "Eight mailboxes. 101 through 204.",
          "Every slot holds envelopes. Thin ones, thick ones.",
          "Only the 201 slot hangs open. I look inside. Empty. The back partition is gone.",
          "Mail that goes into this slot never reaches a room. It falls below, they say.",
          "The mail chute in the ceiling. Mail from upstairs drops all the way down here.",
          "A notice on the wall: 'Do not return undeliverable mail. Every return makes an addressee.'",
          "Under the red label, in small writing: 'Caretaker's Association, Tokoyo Hall'."
        ]
      },
      take_mail_floor: {
        id: "take_mail_floor",
        label: "Pick up the envelope on the floor",
        scene: "mailroom",
        oneTime: true,
        consume: false,
        effects: { addFlags: { f_slips: 1 } },
        text: [
          "An envelope on the floor. No footprint on it. It fell just now, it seems.",
          "No address. There is a stamp. The picture on it is this apartment.",
          "Me, in the stamp's frame. I am the only one in the picture.",
          "The envelope is crisp inside. I start to open it, then stop.",
          "The postal-code box on the front. Six digits, all the same: '444444'."
        ]
      },
      read_register: {
        id: "read_register",
        label: "Match the register against the mail",
        scene: "mailroom",
        consume: false,
        requires: { flagsMin: { f_slips: 7 }, notFlags: ["f_member"] },
        puzzle: "p_register",
        effects: { setFlags: { f_member: true } },
        text: [
          "The register on the wall is a ring-bound address book. Tenant cards inside.",
          "I lay the seven pieces of mail against the cards.",
          "Six match, by name and room number.",
          "The last one. Its address is smeared; only the room number can be read. '201'."
        ]
      },
      end_return: {
        id: "end_return",
        label: "Return the 201 mail to its address",
        scene: "mailroom",
        consume: false,
        requires: { flags: ["f_member"] },
        effects: { setFlags: { f_name_returned: true }, setTime: 1724 },
        text: [
          "I feed the 201 mail into the slot it belongs to.",
          "A soft fall. The sound of the back partition sliding home.",
          "The wall clock reads 4:44.",
          "Every mailbox slot shut at once.",
          "Only 201 stayed open. From inside, a child's voice: 'Thank you.'",
          "I climb the stairs. There is one footstep too many."
        ]
      },
      move_mailroom_corridor: {
        id: "move_mailroom_corridor",
        label: "Return to the hallway",
        scene: "mailroom",
        goto: "corridor",
        consume: false,
        text: [
          "Up the stairs.",
          "Above me, the sound of someone dropping mail."
        ]
      },
      move_mailroom_basement: {
        id: "move_mailroom_basement",
        label: "Go on into the boiler room",
        scene: "mailroom",
        goto: "basement",
        consume: false,
        text: [
          "Behind the mailbox wall.",
          "The boiler-room door opened at a push."
        ]
      },
      inspect_boiler: {
        id: "inspect_boiler",
        label: "Look at the boiler",
        scene: "basement",
        consume: true,
        effects: { corrosion: 1 },
        text: [
          "The boiler is cold. Yet the pressure needle is pinned.",
          "Along the pipes, the sound of water. Climbing, climbing.",
          "A basin full of water. The ceiling reflected on its surface.",
          "In the reflected ceiling, a hole. A hole shaped like a reaching hand.",
          "I look up. The ceiling is an ordinary ceiling."
        ]
      },
      take_mail_tray: {
        id: "take_mail_tray",
        label: "Check the chute's receiving tray",
        scene: "basement",
        oneTime: true,
        consume: false,
        effects: { addFlags: { f_slips: 1 } },
        text: [
          "The tray on the wall. The outlet of the mail chute.",
          "Two letters. One addressed to Room 203. Sender, Jun Saeki. Inside, a notice of departure.",
          "Posted ten years ago.",
          "The other has no address. Only my name on the front.",
          "...A letter with only a name. That's a first."
        ]
      },
      read_ledger: {
        id: "read_ledger",
        label: "Read the register of names",
        scene: "basement",
        consume: true,
        effects: { corrosion: 1 },
        text: [
          "A thick address book. On the cover: 'Register of Names, Tokoyo Hall'.",
          "I turn the pages. Names of residents, in order of the years.",
          "Yone Tsukamoto. Jun Saeki. Shozo Mamiya.",
          "...Shizuka Kiryu. Twenty years ago, with a red line drawn through.",
          "On the same page, Madoka. Room 201. No line drawn.",
          "The last page. In the caretaker column, my name. I never wrote it.",
          "In the margin: 'A name is safer left in custody.'"
        ]
      },
      end_last_page: {
        id: "end_last_page",
        label: "Read the diary's last page",
        scene: "basement",
        consume: false,
        requires: { flagsMin: { f_tape: 3 } },
        effects: { setFlags: { f_followed: true }, setTime: 1724 },
        text: [
          "The added pages of the diary. Do not read them, it said.",
          "I turn them. The same page. The same page. The same page.",
          "Only the last one is different.",
          "'April 1. I became the caretaker. Name taken into custody. No prospect of return.'",
          "The handwriting is mine. The ink is wet.",
          "The date is tonight. The time has not come yet.",
          "At the bottom of the page, a stamp. 04:44.",
          "The wall clock pointed to 4:44. The hands had turned by themselves."
        ]
      },
      move_basement_mailroom: {
        id: "move_basement_mailroom",
        label: "Return to the mailboxes",
        scene: "basement",
        goto: "mailroom",
        consume: false,
        text: [
          "I leave the boiler room.",
          "Behind me, the boiler coughs once."
        ]
      },
      take_mail_tank: {
        id: "take_mail_tank",
        label: "Check the tank ladder",
        scene: "rooftop",
        oneTime: true,
        consume: false,
        requires: { flags: ["f_nameplate"] },
        effects: { addFlags: { f_slips: 1 } },
        text: [
          "The ladder to the water tank. A padlock.",
          "The lock hung open. The dial read 02-1. Someone had opened it first.",
          "Up the ladder. An envelope wedged in the tank's inspection hatch.",
          "Addressed to 'Caretaker's Office'. Sender: 'Shizuka Kiryu'.",
          "Inside, the office key and a note: 'One night only. If there is no answer, I will come again.'",
          "My handwriting. I never wrote it.",
          "Water sounds inside the tank. I look down. One face on the surface. Mine. Two.",
          "...Down. Quickly."
        ]
      },
      move_rooftop_corridor: {
        id: "move_rooftop_corridor",
        label: "Return to the hallway",
        scene: "rooftop",
        goto: "corridor",
        consume: false,
        text: [
          "I leave the roof.",
          "Beyond the door, the water in the tank falls silent."
        ]
      }
    },
    puzzles: {
      p_diary: {
        id: "p_diary",
        kind: "tape",
        title: "Page Order of the Caretaker's Diary",
        targets: ["03:00", "07:00", "11:00"],
        step: "01:00",
        max: "12:00",
        controls: { fastForward: "Fast-forward", rewind: "Rewind" },
        success: {
          "03:00": [
            "The hands stop at 03:00. A page of the diary turns.",
            "'March 3. Room 201, vacated. Name taken into custody. No prospect of return.'",
            "'Custody receipts go to the mailboxes. Do not write an address.'",
            "At the bottom of the page, another hand: 'Madoka is still here.'"
          ],
          "07:00": [
            "07:00. The second page turns.",
            "'July. Rotate the nameplates. The tenants number one fewer than the plates.'",
            "'The extra goes to 201. 201 is vacant.'",
            "'The code of the vacant room is the room number. Four digits. Leading zero.'"
          ],
          "11:00": [
            "11:00. The third page.",
            "'November. Mail undeliverable. Addressees go below.'",
            "'No address below. Every return makes an addressee.'",
            "'Write new addressees on plates. When the plates run short, use my name.'",
            "The last line stops in the middle."
          ]
        },
        fail: [
          "The hands stop somewhere else.",
          "I check the diary stamps again."
        ],
        complete: [
          "Three stamps, three pages.",
          "The diary is shut. Yet I still hear a page turning."
        ]
      },
      p_register: {
        id: "p_register",
        kind: "ledger",
        title: "Tenant Register and Mail",
        answer: "201",
        ledgerCards: [
          { member: "101", name: "--", phone: "-", address: "101", status: "Vacant", note: "No mail" },
          { member: "102", name: "Yone Tsukamoto", phone: "0266-47-0182", address: "102", status: "Regular", note: "Resident 40 years" },
          { member: "103", name: "Jun Saeki", phone: "0266-47-0331", address: "103", status: "Regular", note: "Departure notice, 10 years ago" },
          { member: "104", name: "--", phone: "-", address: "104", status: "Vacant", note: "-" },
          { member: "201", name: "--", phone: "-", address: "201", status: "Vacant", note: "Mail: do not return" },
          { member: "202", name: "Yone Tsukamoto", phone: "0266-47-0182", address: "202", status: "Regular", note: "Mismatch with plate" },
          { member: "203", name: "Jun Saeki", phone: "0266-47-0331", address: "203", status: "Regular", note: "Mismatch with plate" },
          { member: "204", name: "--", phone: "-", address: "204", status: "Vacant", note: "-" }
        ],
        hint: "Match the mail's address against the name column.",
        identify: [
          "I turn the cards one by one.",
          "102 Yone Tsukamoto. 202 Yone Tsukamoto. ...One name, two rooms.",
          "103 Jun Saeki. 203 Jun Saeki. The same again.",
          "201. The name column is blank. In the notes: 'Mail: do not return'.",
          "A vacant room that mail keeps reaching.",
          "The room number will serve as the code. Four digits. Leading zero."
        ],
        wrong: [
          "The card and the envelope do not match.",
          "Look only at the addresses again."
        ]
      },
      p_pin: {
        id: "p_pin",
        kind: "pin",
        title: "The Key Box in the Closet",
        keypad: {
          prompt: [
            "A four-digit code.",
            "The diary said: 'Room number. Four digits. Leading zero.'"
          ],
          code: "0201",
          correct: [
            "0, 2, 0, 1.",
            "Beep, beep, beep, beep.",
            "The key box swings open.",
            "Inside, the diary's missing page. And a child's shoe. Just one.",
            "There is mud on the shoe. Not dry."
          ],
          wrong: [
            "A low buzz. A red lamp blinks once.",
            "...Wrong. But it costs no time."
          ],
          hints: [
            "Four digits. Leading zero.",
            "The number of the vacant room.",
            "If it is 201, then 0201."
          ]
        }
      }
    },
    endings: {
      A: {
        id: "A",
        title: "The Dawn Rounds",
        kind: "bad",
        type: "BAD",
        priority: 6,
        hint: "Do nothing in particular, return the keys, and wait for morning.",
        text: [
          "Every key returned. 4:44 in the morning.",
          "A new page has appeared in the diary on the desk.",
          "'April 1. New caretaker in post. Name taken into custody. No prospect of return.'",
          "Mamiya was gone.",
          "In his place I stood before the key cabinet. Every plate bore my name.",
          "The intercom rings. A woman I have never seen stands outside.",
          "She holds the same letter I did.",
          "I opened the door from the inside.",
          "'I have been waiting for you.'",
          "The voice was Mamiya's."
        ]
      },
      B: {
        id: "B",
        title: "The Caretaker's Room",
        kind: "bad",
        type: "BAD",
        priority: 3,
        requires: { flags: ["f_hide"] },
        hint: "Hide in the storage closet and wait for morning.",
        text: [
          "In the storage closet, I held my breath.",
          "The knock came three times. A pause. Three more.",
          "'I have come for your name.'",
          "From outside, the sound of a lock.",
          "Morning did not come.",
          "After a while, my name was added to the Caretaker's Association roster.",
          "'April 1. Caretaker missing. Name stored in the office.'",
          "The next night, someone new will come.",
          "I knock from the inside of the door.",
          "Three times. A pause. Three more."
        ]
      },
      C: {
        id: "C",
        title: "Address Below",
        kind: "bad",
        type: "BAD",
        priority: 2,
        requires: { any: [{ flags: ["f_followed"] }, { minCorrosion: 5 }] },
        hint: "Read the diary's added pages to the very end.",
        text: [
          "I read the last page.",
          "The wall clock points to 4:44.",
          "The mailbox wall comes closer.",
          "The 201 slot hangs open. The back partition is gone.",
          "I put one envelope into the slot.",
          "An envelope with only my own name.",
          "Deep in the slot, the partition slides back.",
          "My body is thin. Light.",
          "Someone's hand picks me up. It reads the address.",
          "'Madoka, Room 201, Tokoyo Hall.'",
          "...No. My address is further down.",
          "I fall through the chute. As mail without an address."
        ]
      },
      D: {
        id: "D",
        title: "Returned",
        kind: "normal",
        type: "NORMAL",
        priority: 5,
        requires: { flags: ["f_name_returned"] },
        hint: "Return the 201 mail to its address.",
        text: [
          "I returned the 201 mail to the room it belonged to.",
          "Into the mailbox slot. A soft fall.",
          "The wall clock reads 4:44.",
          "Out in the hallway, the door of 201 stands open.",
          "No one inside. The tatami was dry.",
          "The 201 frame on the board. No name.",
          "...I could swear it said Madoka a moment ago.",
          "I cannot remember. Not the child's name, not the face in the photo.",
          "In my pocket, a single shoe. I don't know whose.",
          "I left the apartment. One lamp at the gate.",
          "When I turned, a child stood in a second-floor window, waving.",
          "I waved back. Without calling a name."
        ]
      },
      E: {
        id: "E",
        title: "Hand Delivery",
        kind: "normal",
        type: "NORMAL",
        priority: 4,
        requires: { flags: ["f_key_given"] },
        hint: "Hand the key ring to Tsukamoto.",
        text: [
          "I handed the key ring to Tsukamoto.",
          "She checked each key.",
          "Tsukamoto: The 201 key is never here. It never is.",
          "The clock read 4:44.",
          "She stepped outside. Behind her, the hallway lights came on.",
          "I stayed in Room 202. The living-room clock had still stopped.",
          "After a while, the intercom rang. In Tsukamoto's voice: 'Your turn.'",
          "I was standing before the key cabinet. Eight keys in my hand.",
          "...How did I even get here?",
          "On the nameplate board, only my name. Tsukamoto's mixed in with it."
        ]
      },
      F: {
        id: "F",
        title: "The Caretaker's Key",
        kind: "true",
        type: "TRUE",
        priority: 1,
        requires: { flags: ["f_true_name"] },
        hint: "Seven pieces of mail, the plate anomaly, the register, the girl. Gather them all and restore the plates.",
        text: [
          "I put the plates back. Madoka's name settles into the 201 frame.",
          "The plates with my name I return to the mailbox. All eight.",
          "The caretaker's key goes into the 201 slot.",
          "The wall clock reads 4:44.",
          "The whole apartment lets out a single breath.",
          "The hallway lights go out. Beyond the windows, the sky pales.",
          "A presence at my back. I turn. Madoka stands there.",
          "Madoka: Thank you. You gave my sister's name back.",
          "Shizuka: ...Sister?",
          "Madoka: You were the only one who remembered my name.",
          "The girl walked toward the light. There were two sets of footsteps.",
          "I left the apartment. Every lamp at the gate was out.",
          "I am not carrying the key ring. Yet my pocket is heavy.",
          "A nameplate inside. 'Caretaker's Office.' On the back, in my hand: 'Returned.'",
          "The sky is bright. I feel my name being called. I will turn around, and then answer."
        ]
      }
    },
    endingRules: [
      { id: "F", requires: { flags: ["f_true_name"] } },
      { id: "C", requires: { flags: ["f_followed"] } },
      { id: "C", requires: { minCorrosion: 5 } },
      { id: "B", requires: { flags: ["f_hide"] } },
      { id: "E", requires: { flags: ["f_key_given"] } },
      { id: "D", requires: { flags: ["f_name_returned"] } },
      { id: "A", requires: {} }
    ],
    vignettes: [
      {
        id: "v_mamiya",
        title: "Mamiya's Forty Years",
        unlock: { loopMin: 2 },
        unlockLabel: "Second loop onward",
        text: [
          "Shozo Mamiya became caretaker of Tokoyo Hall forty years ago.",
          "The one before him said, handing over the keys: 'A name is something you leave in custody.'",
          "That night, he wrote his own name in the register of names. In the caretaker column.",
          "The name was taken into custody. No return date was written.",
          "After that, he aged very little.",
          "Every night he changed one nameplate and returned one piece of mail.",
          "Now and then he hired a caretaker for a single night. To leave a name in custody.",
          "In the caretaker column, his name and mine are still written over each other."
        ]
      },
      {
        id: "v_yone",
        title: "How Tsukamoto Counts",
        unlock: { endings: ["E"] },
        unlockLabel: "After END-E",
        text: [
          "Yone Tsukamoto has lived in this apartment for forty years.",
          "She counts the mail. Every night, the pile at the door.",
          "On nights when the count was wrong, she wrapped the key ring in red cloth and left it on the desk.",
          "She did the same for the caretaker before.",
          "'The 201 key is never here. It never is.'",
          "She knows where the 201 key is.",
          "But she does not say. Saying it would make another room appear.",
          "Tonight she is counting the mail again, filling the missing piece with her own name."
        ]
      },
      {
        id: "v_girl",
        title: "Madoka's Summer",
        unlock: { endings: ["F"] },
        unlockLabel: "After END-F",
        text: [
          "Summer, twenty years ago. Madoka was eight and lived in Room 201.",
          "The tank ladder had no lock then.",
          "It was hot, and the water on the roof was warm.",
          "Shizuka was there too. Ten years old, and hating to hear her name called.",
          "Madoka fell into the tank. Her hand still reaching.",
          "Mamiya filed no report. He took her name into custody from the register.",
          "A name in custody is treated as mail. Mail without an address goes below.",
          "Since then, Madoka has stayed in 201. Without a nameplate.",
          "Shizuka does not remember that summer. She remembers only that her name was given back."
        ]
      },
      {
        id: "v_room201",
        title: "The Tenant of Room 201",
        unlock: { endings: ["D"] },
        unlockLabel: "After END-D",
        text: [
          "A new tenant moved into Room 201.",
          "Kotoha, twenty-eight. On top of her moving boxes she set an old photo.",
          "In it, two girls laughing in front of Tokoyo Hall.",
          "She cannot recall one of the faces.",
          "At the back of the closet was a small key box. Open. Empty.",
          "On the window glass, letters written by a finger: 'Thank you.'",
          "Kotoha looked at them and cried a little. She does not know why.",
          "On the 201 plate, her name. The frame does not rattle anymore."
        ]
      }
    ],
    hints: {
      p_mail: [
        "There are seven pieces of mail. Scattered through the hallway, office, 201, 202, basement and roof.",
        "When you have them all, match them against the register downstairs. Look for the vacant room that mail keeps reaching.",
        "The answer is 201. The name column is blank; the note reads 'Mail: do not return'."
      ],
      p_diary: [
        "The diary has three stamps. 03:00, 07:00, 11:00. Set the clock hands to match.",
        "Fast-forward advances, rewind goes back. One minute per press.",
        "From 0:00, go to 3:00, 7:00, 11:00 in order. If you overshoot, rewind."
      ],
      p_pin: [
        "The closet key box takes four digits. The diary says: 'Room number. Four digits. Leading zero.'",
        "Use the number of the room you found in the register. 201.",
        "201 as four digits is 0201. You can try as often as you like."
      ],
      endB: [
        "The storage closet in the office is always available.",
        "Once you hide, it locks from outside.",
        "Pass 4:44 while hidden and you get END-B."
      ],
      endC: [
        "Match all three diary stamps and the last page can be read.",
        "Read the last page in the boiler room.",
        "Reading it sets the time to 4:44 and gives END-C. Not reading it leaves another morning."
      ],
      endD: [
        "Collect the mail addressed to 201 and check the address in the basement register.",
        "At the basement mailboxes, put the 201 mail back into the slot.",
        "Returning it erases Madoka from memory. END-D."
      ],
      endE: [
        "Talk to Tsukamoto, then hand her the key ring, and she takes over the rounds.",
        "Hand over the keys in Room 202, before Tsukamoto.",
        "END-E. You give away the keys, but you stay in the office."
      ],
      endF: [
        "Seven pieces of mail, the anomaly behind the board, the register match, and meeting the girl.",
        "The closet code is 0201. The girl is in 201.",
        "At the hallway board, restore the plates. 'Madoka' to 201. Your own plates to the mailbox."
      ]
    }
  };

  if (typeof module !== "undefined" && module.exports) module.exports = packs;
})(typeof globalThis !== "undefined" ? globalThis : this);
