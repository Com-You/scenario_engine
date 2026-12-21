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
    }
  ];

  games.sort(function (a, b) { return a.order - b.order; });
  root.RETURN_DEADLINE_GAME_LIST = games;
  if (typeof module !== "undefined" && module.exports) module.exports = games;
})(typeof globalThis !== "undefined" ? globalThis : this);
