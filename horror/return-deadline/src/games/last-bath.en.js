/*
 * Last Bath - game pack (en)
 * First-person horror set in a mountain hot-spring inn after closing, on the night of its last bath.
 * Data only; the logic lives in engine.js.
 *
 * Contract:
 * - UMD style. Registers into globalThis.RETURN_DEADLINE_GAME_PACKS["last-bath"].en
 * - ja and en share the same key set, the same IDs and the same array lengths, and every text is non-empty.
 * - Conditions and effects use only keys understood by engine.js.
 */
(function (root) {
  "use strict";

  var packs = (root.RETURN_DEADLINE_GAME_PACKS = root.RETURN_DEADLINE_GAME_PACKS || {});
  var game = (packs["last-bath"] = packs["last-bath"] || {});

  game.en = {
    meta: {
      title: "Last Bath",
      subtitle: "The water is never drained. Only layered.",
      startScene: "genkan",
      intro: [
        "The mountain hot-spring inn, Yukinoyu. Tonight is our last night of business.",
        "I am Chiyo Sasaki, a nakai. Fifty-eight years old. I have worked in this inn for thirty-four years.",
        "Our final guest was a single woman. She would not give her name.",
        "\"No name is necessary,\" the proprietress said, and left one line of the guest register blank.",
        "Closing is at midnight. The last bath is drawn in the dead of night. That was the way of this inn.",
        "We never drain the water. We only add to it. The proprietress three generations back decided that, they say.",
        "The boiler is banked before dawn. Tonight there is one thing I must not get wrong.",
        "Counting the last bath.",
        "If I miscount, the inn will close holding one guest too many.",
        "I do not yet truly know what that means."
      ],
      rules: {
        posted: [
          "One. Never drain the bath. When you add water, add from the hot side.",
          "Two. Look at the mirror while it is fogged. Never look into a mirror you have wiped.",
          "Three. Never fill a blank in the guest register.",
          "Four. After the last bath, do not count the baskets. Every count adds a guest.",
          "Five. When the boiler falls silent, the water is already cold. Do not open the drain."
        ],
        cautions: [
          "If the steam calls your name, do not answer.",
          "There is one more basket than there are bathers. Do not touch the extra one.",
          "The water is always forty-one degrees. Do not measure it again.",
          "Answer the front desk phone on the third ring. On the fourth, do not answer, even in the proprietress's voice.",
          "Do not read the black lines in the register. And if you read them, do not erase them."
        ]
      },
      characters: {
        chiyo: { name: "Chiyo", full: "Chiyo Sasaki", color: "#e7dcc6" },
        guest: { name: "The Guest", full: "The Unnamed Guest", color: "#c9c4d6" },
        okami: { name: "Proprietress", full: "Yukino", color: "#b9a273" }
      },
      ui: {
        place: {
          genkan: "Entrance / Front Desk",
          datsuijo: "Changing Room",
          bath: "Main Bath",
          roka: "Steam Corridor",
          boiler: "Boiler Room"
        },
        time: {
          label: "Clock",
          open: "23:00 Final night",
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
      genkan: {
        id: "genkan",
        title: "Entrance / Front Desk",
        place: "Before the front desk",
        desc: [
          "The glass door of the entrance is barred from the inside. The smell of snow slips thin through the gap.",
          "On the front desk lies the guest register. A leather cover. The page edges are warped by steam.",
          "The ash in the brazier is warm. I cannot remember who lit it.",
          "Above the shoe cupboard is a wooden sign: LAST BATH TONIGHT.",
          "From the corridor beyond comes the smell of the bath. Sulfur, wet wood, and faintly, hair."
        ],
        descVariants: [
          {
            flags: ["f_guest"],
            desc: [
              "There is one more blank line in the register than before.",
              "The telephone receiver is floating, just slightly.",
              "There is only one pair of guest clogs. The corridor has two lines of footprints.",
              "In the brazier ash, characters written with a finger: DO NOT LET IT OUT.",
              "The smell of the bath is stronger. Someone is near."
            ]
          },
          {
            clockFrom: 1440,
            desc: [
              "Midnight has passed. Closing time. Beyond the glass there is only the light of snow.",
              "The register turns by itself, and stops on the last page. One blank line.",
              "The hands of the front desk clock seem to overlap.",
              "The cordless phone clicks. That was the fourth ring. I do not answer.",
              "From the back, the sound of someone stirring the bath. Slow, and perfectly even."
            ]
          }
        ],
        ambient: "The sound of falling snow. Charcoal pops in the brazier. In the back, a single drop of water falls.",
        actions: ["read_register", "solve_ledger", "end_night", "move_genkan_datsuijo"],
        exits: ["datsuijo"]
      },
      datsuijo: {
        id: "datsuijo",
        title: "Changing Room",
        place: "Before the mirror stand",
        desc: [
          "The changing room. Wicker baskets line the wall. A mirror stand. A wooden chair.",
          "The ceiling is wet with steam. Water drops fall in order.",
          "In one basket a white yukata is folded. Its sleeve is still warm.",
          "The mirror is fogged. Fogged, and yet someone is reflected in it.",
          "Beyond the sliding door to the main bath, the water moves, slowly."
        ],
        descVariants: [
          {
            flags: ["f_mirror"],
            desc: [
              "The fog on the mirror has cleared everywhere but the shape of me.",
              "There are two white yukata now.",
              "The wet footprints lead from the bath to here. Mine lead from here to the bath.",
              "The bath door is open a finger's width.",
              "From inside, a counting voice. \"One, two...\""
            ]
          },
          {
            minCorrosion: 2,
            desc: [
              "Beyond the mirror there is a mountain. Much closer than the one outside the inn.",
              "Water seeps from the bottoms of the baskets. Every basket is wet.",
              "A drop on the ceiling stops before falling, and looks at me.",
              "The yukata sleeve is now as long as my arm.",
              "Beyond the sliding door, someone breathes at exactly my pace."
            ]
          }
        ],
        ambient: "The hum of the fan. Water drops. Far off, the boiler groans.",
        actions: ["count_baskets", "wipe_mirror", "move_datsuijo_genkan", "move_datsuijo_bath", "move_datsuijo_roka"],
        exits: ["genkan", "bath", "roka"]
      },
      bath: {
        id: "bath",
        title: "Main Bath",
        place: "At the rim of the tub",
        desc: [
          "The main bath. Steam hides the ceiling.",
          "The stone tub shines black. The water is too still. Not one ripple.",
          "At the washing place, buckets and chairs. The wet mark of someone who sat is still there.",
          "Water pours from the spout. There is no sound.",
          "A thermometer on the rim. The needle points to forty-one."
        ],
        descVariants: [
          {
            flags: ["f_temp"],
            desc: [
              "Shadows float on the water. Counting them makes more.",
              "The water at the spout flows backward. From the tub, toward the mountain.",
              "The thermometer needle points at me.",
              "There are more chairs. All wet.",
              "Fingers on the rim of the tub. More than ten."
            ]
          }
        ],
        ambient: "Beyond the steam, someone is slowly scooping water.",
        actions: ["inspect_bath", "move_bath_datsuijo"],
        exits: ["datsuijo"]
      },
      roka: {
        id: "roka",
        title: "Steam Corridor",
        place: "Before the shoji shadows",
        desc: [
          "The short corridor to the bath. The floor is wet, as if just wiped.",
          "Every other lamp on the wall is out.",
          "Steam gathers low, hiding everything below my knees.",
          "At the end, the iron door of the boiler room. The handle is rusted.",
          "Beyond the shoji, a seated shadow. It does not move."
        ],
        descVariants: [
          {
            flags: ["f_steam"],
            desc: [
              "The steam thickens behind me, in the places I have passed.",
              "There are more shadows on the shoji. All seated the same way.",
              "Water runs from under the boiler room door. It is warm.",
              "Bare feet in the steam at my feet. Only mine wear sandals.",
              "Someone is counting. In my voice."
            ]
          }
        ],
        ambient: "The low groan of the boiler. Running water. Beyond the shoji, the sound of someone sliding across tatami.",
        actions: ["listen_steam", "move_roka_datsuijo", "move_roka_boiler"],
        exits: ["datsuijo", "boiler"]
      },
      boiler: {
        id: "boiler",
        title: "Boiler Room",
        place: "Before the firebox",
        desc: [
          "The boiler room. Iron door, pipes, pressure gauge. A single bare bulb.",
          "Ash in the furnace. In the ash, half-burned paper. Torn scraps of the guest register.",
          "The thermometer reads forty-one. The boiler's belly growls low.",
          "A logbook on the wall. Each night's water temperature, bathers in, bathers out.",
          "At the back, an iron firebox. Beside its door, a four-digit dial."
        ],
        descVariants: [
          {
            flags: ["f_boiler"],
            desc: [
              "The firebox door is open. Inside is not red. It is white.",
              "Paper in the ash with readable names. Sasaki. Sasaki. Sasaki.",
              "The pressure needle trembles at forty-one.",
              "A new line has appeared in the logbook. \"In: one. Out: none.\"",
              "The bare bulb blinks. My shadow becomes two."
            ]
          }
        ],
        ambient: "The groan of the boiler. Water boiling. Now and then, the sound of paper burning.",
        actions: ["read_boiler_log", "open_boiler", "drain_water", "write_name", "carry_water", "move_boiler_roka"],
        exits: ["roka"]
      }
    },
    actions: {
      read_register: {
        id: "read_register",
        label: "Read the guest register",
        scene: "genkan",
        oneTime: true,
        consume: false,
        effects: { setFlags: { f_register: true } },
        text: [
          "I open the register. The leather cover clings to my palm.",
          "Tonight's page has one line. Room: Kiritsubo. Name: blank. Checkout: blank.",
          "I go back through the pages. The same room. The same handwriting. Only the names differ.",
          "Not one line has a checkout date.",
          "I go back to the first page. The date is older than the year I came here.",
          "The name on the oldest line is faded past reading. The handwriting resembles mine.",
          "Proprietress: \"That ledger is for reading only. Do not write in it.\"",
          "The voice comes from nowhere. A coal in the brazier pops."
        ]
      },
      solve_ledger: {
        id: "solve_ledger",
        label: "Check the register copies",
        scene: "genkan",
        oneTime: true,
        consume: false,
        requires: { flags: ["f_register"] },
        puzzle: "p1",
        effects: { setFlags: { f_guest: true } },
        text: [
          "I lay copies of the register pages on the front desk. Eight sheets, oldest first.",
          "Name, room, checkout date. That is all, written with care.",
          "I remember the proprietress's teaching. Never fill a blank. But there is no harm in looking.",
          "I want to find the one guest with no checkout."
        ]
      },
      end_night: {
        id: "end_night",
        label: "Close up and end the night",
        scene: "genkan",
        oneTime: true,
        consume: false,
        effects: { time: { set: 1724 } },
        text: [
          "I check the front desk keys one by one.",
          "Snow against the glass. I turn off the lights and leave the night behind me.",
          "I turn the car key. The engine catches.",
          "In the rearview mirror, the inn's lights. Beyond the steam, someone is still standing.",
          "I go home. I draw a bath. The water is forty-one degrees.",
          "I do not look at the thermometer. I do not need to."
        ]
      },
      move_genkan_datsuijo: {
        id: "move_genkan_datsuijo",
        label: "To the changing room",
        scene: "genkan",
        goto: "datsuijo",
        consume: false,
        text: [
          "I pass through the noren.",
          "The wooden corridor is cold as bare feet. The smell of the bath deepens."
        ]
      },
      count_baskets: {
        id: "count_baskets",
        label: "Count the baskets",
        scene: "datsuijo",
        oneTime: true,
        consume: false,
        effects: { addFlags: { f_basket: 1 }, corrosion: 1 },
        text: [
          "I count the baskets. One, two, three... eight.",
          "One guest tonight. The notice said: There is one more basket than there are bathers.",
          "The extra one belongs to the nakai. Do not touch it.",
          "My finger traces the rim of the eighth basket. It is wet.",
          "At the bottom, a white yukata. A name tag is pinned to it.",
          "The tag says my name. Chiyo Sasaki.",
          "From the bath, the sound of the water gaining one more."
        ]
      },
      wipe_mirror: {
        id: "wipe_mirror",
        label: "Wipe the mirror",
        scene: "datsuijo",
        oneTime: true,
        consume: false,
        requires: { flags: ["f_basket"] },
        effects: { setFlags: { f_mirror: true }, corrosion: 1 },
        text: [
          "I wipe the mirror with a cloth. The fog clears from the edges.",
          "The face reflected is not mine. A young woman. My face, thirty-four years ago.",
          "Her hair is wet, as if she has just risen from the bath.",
          "Her mouth moves slowly. \"Still counting?\"",
          "I hold the cloth and breathe on the glass, trying to bring the fog back.",
          "The fog does not return. Only the shape of the woman remains.",
          "Behind me, the bath door opens."
        ]
      },
      move_datsuijo_genkan: {
        id: "move_datsuijo_genkan",
        label: "To the front desk",
        scene: "datsuijo",
        goto: "genkan",
        consume: false,
        text: [
          "I go back through the noren.",
          "The brazier at the front desk crackles, far away."
        ]
      },
      move_datsuijo_bath: {
        id: "move_datsuijo_bath",
        label: "To the main bath",
        scene: "datsuijo",
        goto: "bath",
        consume: false,
        text: [
          "I open the sliding door.",
          "Steam clings to my face. It is not hot."
        ]
      },
      move_datsuijo_roka: {
        id: "move_datsuijo_roka",
        label: "To the steam corridor",
        scene: "datsuijo",
        goto: "roka",
        consume: false,
        text: [
          "I step into the corridor.",
          "Behind me, one lamp goes out."
        ]
      },
      inspect_bath: {
        id: "inspect_bath",
        label: "Check the water and its temperature",
        scene: "bath",
        oneTime: true,
        consume: false,
        effects: { setFlags: { f_temp: true }, addFlags: { f_touched: 1 }, corrosion: 1 },
        text: [
          "I read the thermometer. Forty-one. A little above human warmth.",
          "I add water from the spout. The needle does not move. I add cold mountain water. It does not move.",
          "I put a finger in the water. Not hot, not warm. It feels as if my own temperature is being measured.",
          "I pull my finger out. Hot-spring mineral deposit clings to it. A white film. Peel it, and another film lies beneath.",
          "The deposit is layered many times over. Like pages. One layer to a night.",
          "My face on the water. The reflected face has its eyes closed. Mine are open.",
          "A bucket on the rim falls into the bath without a sound. The water does not ripple.",
          "Someone in the water calls my name. The voice is mine."
        ]
      },
      move_bath_datsuijo: {
        id: "move_bath_datsuijo",
        label: "To the changing room",
        scene: "bath",
        goto: "datsuijo",
        consume: false,
        text: [
          "I leave the bath.",
          "The mirror is no longer fogged."
        ]
      },
      listen_steam: {
        id: "listen_steam",
        label: "Listen into the steam",
        scene: "roka",
        oneTime: true,
        consume: false,
        effects: { setFlags: { f_steam: true }, corrosion: 1 },
        text: [
          "I listen into the steam.",
          "A voice. A woman's. \"One, two, three, four...\"",
          "With every number, a shadow in the steam grows.",
          "\"...six, seven, eight.\"",
          "Eight. The same as the baskets. One of them is me.",
          "The voice stops. In its place, my throat wants to say the next number.",
          "I bite my lip. Every shadow turns toward me at once.",
          "A voice sounds in the back of my throat. \"Nine-\"",
          "I cover my mouth. The ninth must never be counted."
        ]
      },
      move_roka_datsuijo: {
        id: "move_roka_datsuijo",
        label: "To the changing room",
        scene: "roka",
        goto: "datsuijo",
        consume: false,
        text: [
          "I go back down the corridor.",
          "The steam follows behind me."
        ]
      },
      move_roka_boiler: {
        id: "move_roka_boiler",
        label: "To the boiler room",
        scene: "roka",
        goto: "boiler",
        consume: false,
        text: [
          "I push the iron door.",
          "Heat, and the smell of scorching paper."
        ]
      },
      read_boiler_log: {
        id: "read_boiler_log",
        label: "Read the boiler logbook",
        scene: "boiler",
        oneTime: true,
        consume: false,
        effects: { setFlags: { f_log: true } },
        text: [
          "I open the logbook on the wall. The older the page, the darker the ink.",
          "Dates. The water temperature is forty-one every night. It has never changed.",
          "The bathers-in column: one. The bathers-out column: none.",
          "Every page is the same. Thirty-four years of the same.",
          "The newest page. Bathers in, in my handwriting: Sasaki. Bathers out: blank.",
          "In the corner of the page, in pencil: \"Draining the bath cools the whole inn. Banking the fire keeps the guests from leaving.\"",
          "One more line. \"Do not burn the last sheet.\"",
          "In the furnace, one sheet of paper remained unburned. A sheet with a name. My name."
        ]
      },
      open_boiler: {
        id: "open_boiler",
        label: "Turn the firebox dial",
        scene: "boiler",
        oneTime: true,
        consume: false,
        requires: { flags: ["f_log"] },
        puzzle: "p2",
        effects: { setFlags: { f_boiler: true } },
        text: [
          "Beside the firebox door, a four-digit dial. The numbers are worn faint.",
          "I remember the line in the corner of the logbook. The water is forty-one every night.",
          "Four, one, zero. How does that fit four digits?",
          "My fingers remember. I enter the four digits."
        ]
      },
      drain_water: {
        id: "drain_water",
        label: "Drain the bath",
        scene: "boiler",
        oneTime: true,
        consume: false,
        requires: { flags: ["f_boiler"] },
        effects: { setFlags: { f_drained: true }, time: { set: 1724 } },
        text: [
          "The plug of the bath is at the back of the boiler room. An iron handle.",
          "I turn it. The resistance is soft. Like turning someone's wrist.",
          "Deep in the pipes, the sound of falling water. Long. Long.",
          "The thermometer stays at forty-one. The water drops, but the needle does not.",
          "The handle begins to turn back. Away from my hand.",
          "The water returns. From above, from below, as if layering.",
          "In the main bath, the water stirs. Not waves. Breathing."
        ]
      },
      write_name: {
        id: "write_name",
        label: "Write a name on the blank line",
        scene: "boiler",
        goto: "genkan",
        oneTime: true,
        consume: false,
        requires: { flags: ["f_boiler"] },
        effects: { setFlags: { f_wrote: true }, time: { set: 1724 } },
        text: [
          "I return to the front desk. The blank line in the register. The name column.",
          "I take the brush. The ink blots, drinking the steam.",
          "I write the name. Chiyo Sasaki. My name.",
          "The instant I write it, the main bath goes quiet.",
          "The guest stands in the changing room. Wet hair. My face. Young.",
          "She bows her head. Her mouth moves. \"Thank you. It was long.\"",
          "The snowy door opens by itself."
        ]
      },
      carry_water: {
        id: "carry_water",
        label: "Carry the water back to the river",
        scene: "boiler",
        oneTime: true,
        consume: false,
        requires: { flags: ["f_boiler", "f_mirror", "f_guest"] },
        effects: { setFlags: { f_carry: true }, time: { set: 1724 } },
        text: [
          "I sink a bucket into the bath. Fill it. It is heavy. Even in the bucket, the water is layered.",
          "Out of the boiler room. Corridor. Front desk. I lift the bar on the entrance door.",
          "The snow had stopped. At the back of the garden, the sound of a river.",
          "I walk through the snow. A drop spills from the bucket and opens a hole in the white.",
          "I stand at the riverbank. The black water carries the sound of the mountain.",
          "I tilt the bucket. The white water touches the black, and comes apart.",
          "The mineral layers peel away, one, then another. Each one brings a face to the surface. My face. My young face. My child face. My sleeping face.",
          "The faces ride the current downstream. Not one remains."
        ]
      },
      move_boiler_roka: {
        id: "move_boiler_roka",
        label: "To the corridor",
        scene: "boiler",
        goto: "roka",
        consume: false,
        text: [
          "I leave the boiler room.",
          "The smell of scorched paper follows at my back."
        ]
      }
    },
    puzzles: {
      p1: {
        id: "p1",
        kind: "ledger",
        title: "Checking the Register",
        hint: "Find the guest whose checkout line is still blank. A name may be missing, but the room is written.",
        slips: [
          { no: 1, member: "0121", name: "Tome Takanashi", phone: "10/02", title: "Guest book", date: "10/02", memo: "Desk shelf" },
          { no: 2, member: "0260", name: "Fuyu Shirai", phone: "10/03", title: "Guest book", date: "10/03", memo: "Desk shelf" },
          { no: 3, member: "0342", name: "Magoshichi Yuasa", phone: "10/04", title: "Guest book", date: "10/04", memo: "Desk shelf" },
          { no: 4, member: "0417", name: "(No name)", phone: "-", title: "Guest book", date: "-", memo: "Last page" }
        ],
        ledgerCards: [
          { member: "0121", name: "Tome Takanashi", phone: "10/02", address: "Matsukaze", status: "Normal", note: "Three nights" },
          { member: "0177", name: "Kinu Sano", phone: "10/02", address: "Takeyuki", status: "Normal", note: "Two nights" },
          { member: "0214", name: "Rokusuke Onodera", phone: "10/03", address: "Umegae", status: "Normal", note: "One night" },
          { member: "0260", name: "Fuyu Shirai", phone: "10/03", address: "Sakura", status: "Normal", note: "Four nights" },
          { member: "0308", name: "Misao Hayasaka", phone: "10/04", address: "Fuji", status: "Normal", note: "One night" },
          { member: "0342", name: "Magoshichi Yuasa", phone: "10/04", address: "Kiku", status: "Normal", note: "Two nights" },
          { member: "0417", name: "(No name)", phone: "-", address: "Kiritsubo", status: "Black", note: "No checkout line" },
          { member: "0455", name: "Chizuru Yamagishi", phone: "10/05", address: "Momiji", status: "Normal", note: "One night" }
        ],
        answer: "0417",
        identify: [
          "I press my finger to the Kiritsubo line. No name, and no checkout.",
          "The same room appears on earlier pages, and the pages before those. Only the names differ. The handwriting is identical.",
          "It is my handwriting.",
          "Proprietress: \"Chiyo. You've gone and picked that one.\"",
          "The voice came from where the smell of the bath is strongest.",
          "The blank line was meant for tonight's guest. And for me."
        ],
        wrong: [
          "That guest checked out properly. Room and date agree.",
          "What I am looking for is not a name. It is the line with a blank checkout."
        ]
      },
      p2: {
        id: "p2",
        kind: "pin",
        title: "The Firebox Code",
        keypad: {
          prompt: [
            "A four-digit code.",
            "Inside the door, scratched with a nail: \"Water, four-one, zero.\""
          ],
          code: "0410",
          hints: [
            "The logbook records the water temperature every night.",
            "Forty-one degrees. It has never changed.",
            "Four-one, zero. Line the digits up into four places."
          ],
          correct: [
            "Four, one, zero. Zero last.",
            "A click, and the firebox door loosens.",
            "Inside was not red. It was white.",
            "One sheet of paper lay unburned. A sheet with a name.",
            "The characters rise. Sasaki. Chiyo.",
            "I closed the door. The white light did not go out."
          ],
          wrong: [
            "A low buzzer. A red lamp, once.",
            "The dial can be turned again and again. It costs no time."
          ],
          after: [
            "Inside the door, another line. \"Do not burn the last sheet.\""
          ]
        }
      }
    },
    endings: {
      A: {
        id: "A",
        title: "The Water Cools",
        kind: "bad",
        type: "BAD",
        hint: "Close up and end the night without deciding anything.",
        text: [
          "I sleep. I dream. A dream in which I am writing in the register.",
          "Morning. I am at the front desk again. The register lies open.",
          "Last night's page has grown. In my handwriting.",
          "A new name in the name column. I cannot read it yet.",
          "The checkout column is still blank.",
          "The boiler groans. I must heat the water.",
          "I count the baskets in the changing room. Eight. Nine.",
          "The mirror is fogged. Fogged, and my younger self is smiling.",
          "I take up the brush. I write a name. It blots as fast as I write.",
          "Tonight, too, is the last bath."
        ]
      },
      B: {
        id: "B",
        title: "Topping Up",
        kind: "bad",
        type: "BAD",
        hint: "After opening the firebox, turn the handle at the back of the boiler room.",
        text: [
          "I was standing at the rim of the tub. Faces in the water at my feet. Many of my faces.",
          "I scoop one. Beneath it, another me. However many I scoop, there is no bottom.",
          "A white yukata rose from the bath. From its sleeve, my voice: \"After you.\"",
          "I stood in the changing room. My hair was wet. There were nine baskets.",
          "I can count to eight. In the ninth is my yukata.",
          "The sliding door opens. A young nakai comes in. My face.",
          "\"Your time is up, madam,\" she says.",
          "I nod. The water is still warm.",
          "She lays a white yukata over my shoulders.",
          "The mirror is fogged. Fogged, and she is smiling.",
          "Someone keeps watch on the boiler, so that the fire never goes out.",
          "The water is forty-one degrees. Tonight, too, is the last bath."
        ]
      },
      C: {
        id: "C",
        title: "Seeing Her Off",
        kind: "normal",
        type: "NORMAL",
        hint: "After opening the firebox, return to the front desk and write your own name on the blank line.",
        text: [
          "I watched her go. Beyond the steam, the whiteness of morning.",
          "I was left alone in the inn. The boiler cooled in silence.",
          "The front desk clock moved on. Five. Morning.",
          "At the top of the register, a new line. \"Reservation. Chiyo Sasaki. Today.\"",
          "I sat in the proprietress's seat. I must heat the bath again. A guest is coming.",
          "The guest will come under my name.",
          "I cannot leave the front desk. I do not leave it.",
          "The smell of the bath has thickened again.",
          "The reservation is for eleven at night. Eighteen hours from now.",
          "Another blank line has appeared in the register."
        ]
      },
      D: {
        id: "D",
        title: "Back to the River",
        kind: "true",
        type: "TRUE",
        hint: "Open the firebox, look into the mirror, identify the blank guest, then carry a bucket of the bath to the river.",
        text: [
          "The bucket has grown light. Nothing is left at the bottom.",
          "When I return, the water in the main bath is only lukewarm.",
          "I did not pull the plug. The water cooled on its own.",
          "The fire in the boiler went out without a sound.",
          "I open the register. On every page, in the checkout column, the same word. \"Released.\"",
          "I turn off the lights at the front desk and step outside.",
          "One shadow walks behind me. My own.",
          "The far side of the mountain is white. The smell of the bath is gone.",
          "The river carries my share of the night away."
        ]
      }
    },
    endingRules: [
      { id: "D", requires: { flags: ["f_carry"] } },
      { id: "C", requires: { flags: ["f_wrote"] } },
      { id: "B", requires: { flags: ["f_drained"] } },
      { id: "A", requires: {} }
    ],
    vignettes: [
      {
        id: "v_yuba",
        title: "A Night of Yuba",
        unlock: { endings: ["B"] },
        unlockLabel: "After END-B",
        text: [
          "A layer of mineral deposit is not always one night.",
          "Busy nights are thin. Quiet nights are thick.",
          "Peel one away, and the night beneath appears. And the night beneath that.",
          "The pages of the register and the number of layers mostly agree.",
          "Some nights they do not. Nights with one guest too many.",
          "On those nights, the water is a little cooler.",
          "Someone failed to dissolve into the bath.",
          "The guest who fails to dissolve comes up in the morning as a nakai."
        ]
      },
      {
        id: "v_okami",
        title: "The Proprietress's Bath",
        unlock: { endings: ["D"] },
        unlockLabel: "After END-D",
        text: [
          "The proprietress before last forbade draining the bath.",
          "She never told anyone why.",
          "Before the war, in the year the mountain slid, the spring ran dry once.",
          "No guests came that year. Everyone in the inn went down the mountain.",
          "Only the proprietress stayed. Every night she heated the water and waited.",
          "In spring, one guest returned.",
          "She poured the bath over him. From the head down.",
          "The guest dissolved into the water.",
          "After that, the spring never ran dry.",
          "I read this in the diary by the proprietress's pillow.",
          "The last page of the diary: \"Please do not drain me.\"",
          "The handwriting was mine."
        ]
      }
    ],
    hints: {
      p1: [
        "The register is at the front desk. Start by reading it.",
        "You are not looking for a name. You are looking for a line whose checkout is blank.",
        "Of the eight copies, the Kiritsubo guest. The line with no name and no checkout."
      ],
      p2: [
        "The firebox dial can be turned after you read the logbook.",
        "The logbook's water temperature is the same number every night.",
        "Forty-one degrees. Four, one, zero. Four digits: 0410."
      ],
      endA: [
        "The night ends even if you do nothing. Look for the action that closes up.",
        "Whatever you do with the bath or the register, time will run out.",
        "But the water in this inn will heat again."
      ],
      endB: [
        "After the firebox opens, look for the handle at the back of the boiler room.",
        "The action that drains the water leads to ending B.",
        "The drained water returns. And when it does, guest and nakai trade places."
      ],
      endC: [
        "After the firebox opens, return to the front desk.",
        "The action that writes a name in the blank line.",
        "The name you write is your own. So is the next reservation."
      ],
      endD: [
        "You need to know three things. The firebox, the mirror, and the blank guest.",
        "Open the firebox, look into the mirror, and identify the guest on the blank line.",
        "Then carry a bucket of the bath out and return it to the river."
      ]
    }
  };

  if (typeof module !== "undefined" && module.exports) module.exports = packs;
})(typeof globalThis !== "undefined" ? globalThis : this);

