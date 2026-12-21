/*
 * 返却期限アンソロジー - games/registry.js
 * 収録作品の一覧。UI は order 順にタイトル画面へ並べる。
 *
 * 契約:
 * - UMD 風。ブラウザでは globalThis.RETURN_DEADLINE_GAME_LIST、Node では module.exports。
 * - 各要素は { id, order, title: { ja, en }, tagline: { ja, en }, theme: { accent } }。
 * - id はデータパック RETURN_DEADLINE_GAME_PACKS[id] のキーと一致する。
 */
(function (root) {
  "use strict";

  var games = [
    {
      id: "return-deadline",
      order: 1,
      title: { ja: "返却期限", en: "Return Deadline" },
      tagline: { ja: "返却期限は、過ぎても消えない。", en: "The due date never fades." },
      theme: { accent: "#8fe3c0" }
    },
    {
      id: "closing-time",
      order: 2,
      title: { ja: "閉店ガラガラ", en: "Closing Time" },
      tagline: { ja: "三度目の来店で、客の顔は棚のものになる。", en: "On the third visit, the shelves wear the customers' faces." },
      theme: { accent: "#e8c56a" }
    },
    {
      id: "spin-cycle",
      order: 3,
      title: { ja: "洗濯機は止まらない", en: "The Spin Cycle" },
      tagline: { ja: "乾燥機から出てくるのは、まだ濡れた誰かの記憶。", en: "The dryer returns memories that are still wet." },
      theme: { accent: "#9aa7d8" }
    },
    {
      id: "caretaker",
      order: 4,
      title: { ja: "管理人室の鍵", en: "The Caretaker" },
      tagline: { ja: "空室の物音が、毎夜名前を変える。", en: "Every night, the empty rooms change their names." },
      theme: { accent: "#c9a273" }
    },
    {
      id: "night-shift-tower",
      order: 5,
      title: { ja: "団地の夜間警備", en: "Tower Watch" },
      tagline: { ja: "四階はない。給水塔の中にだけ、名前が溜まる。", en: "No fourth floor. The water tower keeps the names." },
      theme: { accent: "#8ab4d8" }
    },
    {
      id: "last-bath",
      order: 6,
      title: { ja: "最終湯", en: "Last Bath" },
      tagline: { ja: "湯は抜かない。数えるたび、客が一人増える。", en: "The water is never drained. Every count adds a guest." },
      theme: { accent: "#d98fb0" }
    },
    {
      id: "rail-crossing",
      order: 7,
      title: { ja: "踏切の音", en: "The Crossing" },
      tagline: { ja: "警報は、列車のために鳴らない。", en: "The warning bell doesn't ring for the train." },
      theme: { accent: "#e0705e" }
    },
    {
      id: "photo-studio",
      order: 8,
      title: { ja: "現像液", en: "Developing" },
      tagline: { ja: "現像するたび、写真の中の私が増える。", en: "Every print develops one more of me." },
      theme: { accent: "#b98fd9" }
    },
    {
      id: "midnight-gym",
      order: 9,
      title: { ja: "二十四時のトレッドミル", en: "Midnight Gym" },
      tagline: { ja: "誰も乗っていないトレッドミルが、カロリーを燃やし続ける。", en: "An empty treadmill keeps burning calories." },
      theme: { accent: "#9fd97f" }
    }
  ];

  games.sort(function (a, b) { return a.order - b.order; });
  root.RETURN_DEADLINE_GAME_LIST = games;
  if (typeof module !== "undefined" && module.exports) module.exports = games;
})(typeof globalThis !== "undefined" ? globalThis : this);
