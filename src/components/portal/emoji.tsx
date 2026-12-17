"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { ISearch, ISmile } from "./icons";
import { Popover } from "./popover";

/** Quick reactions shown on posts, comments, messages and stories. */
export const QUICK_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏", "🔥", "👏"] as const;

const CATEGORIES: { key: string; label: string; icon: string; emojis: string }[] = [
  {
    key: "smileys",
    label: "Ekspresi",
    icon: "😀",
    emojis:
      "😀 😃 😄 😁 😆 😅 🤣 😂 🙂 🙃 😉 😊 😇 🥰 😍 🤩 😘 😗 😚 😙 🥲 😋 😛 😜 🤪 😝 🤑 🤗 🤭 🤫 🤔 🤐 🤨 😐 😑 😶 😏 😒 🙄 😬 😮‍💨 🤥 😌 😔 😪 🤤 😴 😷 🤒 🤕 🤢 🤮 🥵 🥶 🥴 😵 🤯 🤠 🥳 🥸 😎 🤓 🧐 😕 😟 🙁 😮 😯 😲 😳 🥺 😦 😧 😨 😰 😥 😢 😭 😱 😖 😣 😞 😓 😩 😫 🥱 😤 😡 😠 🤬 😈 💀 💩 🤡 👻 👽 🤖 😺 😸 😹 😻 😼 🙈 🙉 🙊",
  },
  {
    key: "gestures",
    label: "Gestur",
    icon: "👍",
    emojis:
      "👍 👎 👏 🙌 👐 🤲 🤝 🙏 ✌️ 🤞 🤟 🤘 👌 🤌 🤏 👈 👉 👆 👇 ☝️ ✋ 🤚 🖐️ 🖖 👋 🤙 💪 🦾 ✍️ 🤳 💅 👀 👁️ 🧠 🫶 🫡 🫠 🫣 🫢 🙋 🙆 🙅 🤷 🤦 🙇 💁 🧑‍💻 👨‍💼 👩‍💼 🧑‍🤝‍🧑 👪 🏃 🚶 💃 🕺",
  },
  {
    key: "hearts",
    label: "Hati",
    icon: "❤️",
    emojis: "❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💟 ♥️ 😻 💋 💌 🌹 💐 🌸 🌺 🌻 🌷 ✨ 🌟 ⭐ 💫 🔥 💯 🎉 🎊 🥂 🍾",
  },
  {
    key: "work",
    label: "Kerja",
    icon: "💼",
    emojis:
      "💼 📦 📫 📬 📮 🧾 💳 💰 💵 💸 🪙 📈 📉 📊 📋 📌 📍 📎 🖇️ ✂️ 🗂️ 📁 📂 🗓️ 📅 📆 🗒️ 📝 ✏️ 🖊️ 🖋️ 📏 📐 💻 🖥️ ⌨️ 🖱️ 📱 ☎️ 📞 📠 📷 📸 🎥 🔍 🔎 💡 🔑 🔒 🔓 🛒 🛍️ 🏷️ 🎁 ⏰ ⏳ ⌛ ✅ ☑️ ✔️ ❌ ❗ ❓ ⚠️ 🚀 🏆 🥇 🎯 🧩",
  },
  {
    key: "food",
    label: "Makanan",
    icon: "🍜",
    emojis:
      "☕ 🍵 🧋 🥤 🧃 🍺 🍻 🍰 🎂 🧁 🍩 🍪 🍫 🍬 🍭 🍦 🍨 🍧 🍉 🍊 🍋 🍌 🍍 🥭 🍎 🍓 🍒 🍑 🥥 🥑 🍆 🌶️ 🌽 🥕 🍞 🥐 🥨 🧀 🍳 🥞 🧇 🥓 🍔 🍟 🍕 🌭 🥪 🌮 🌯 🥗 🍝 🍜 🍲 🍛 🍣 🍱 🥟 🍤 🍙 🍚 🍘 🍢 🍡 🥮",
  },
  {
    key: "travel",
    label: "Perjalanan",
    icon: "✈️",
    emojis:
      "✈️ 🛫 🛬 🛩️ 🚀 🚁 🚢 ⛴️ 🚤 🚗 🚕 🚙 🚌 🚚 🚛 🏍️ 🛵 🚲 🛴 🚆 🚄 🚇 🚉 🗺️ 🧭 🏝️ 🏖️ ⛱️ 🏔️ 🗻 🏙️ 🌆 🌃 🌉 🗼 🗽 🏯 🏰 🎡 🎢 🌏 🌍 🌎 🧳 🛂 🛃 🛄 ⛅ 🌤️ ☀️ 🌧️ ⛈️ 🌈 ❄️ 🌊 🇮🇩 🇸🇬 🇹🇼 🇦🇺 🇭🇰 🇯🇵",
  },
  {
    key: "symbols",
    label: "Simbol",
    icon: "💯",
    emojis:
      "💯 ✅ ❎ ➕ ➖ ✖️ ➗ ♾️ ‼️ ⁉️ 〰️ 💲 ©️ ®️ ™️ 🔴 🟠 🟡 🟢 🔵 🟣 ⚫ ⚪ 🟤 🔺 🔻 🔸 🔹 🔶 🔷 ⬆️ ⬇️ ⬅️ ➡️ ↗️ ↘️ ↙️ ↖️ 🔄 🔁 🔂 ▶️ ⏸️ ⏹️ ⏺️ ⏭️ ⏮️ 🔔 🔕 📣 📢 💬 💭 🗯️ ♻️ 🆗 🆕 🆒 🆓 🆙 🔝",
  },
];

// Indonesian + English words for the search box.
const KEYWORDS: Record<string, string> = {
  "😀": "senyum smile happy senang",
  "😂": "ketawa tawa lol laugh ngakak",
  "🤣": "ngakak laugh rofl",
  "😍": "suka cinta love jatuh cinta",
  "🥰": "sayang love",
  "😘": "cium kiss",
  "😎": "keren cool",
  "🤔": "mikir think hmm",
  "😭": "nangis sedih cry",
  "😢": "sedih sad cry",
  "😡": "marah angry",
  "😱": "kaget shock",
  "😮": "wow kaget",
  "🥳": "pesta party ulang tahun",
  "😴": "tidur ngantuk sleep",
  "🙏": "terima kasih makasih tolong please thanks pray",
  "👍": "oke ok setuju like bagus jempol",
  "👎": "tidak dislike jelek",
  "👏": "tepuk tangan clap mantap",
  "🙌": "hore yay",
  "💪": "semangat kuat strong",
  "🤝": "deal salaman kerja sama",
  "👌": "oke ok pas",
  "❤️": "hati cinta love merah",
  "🔥": "api mantap fire hot",
  "🎉": "selamat congrats party",
  "✨": "kilau sparkle",
  "💯": "seratus perfect sempurna",
  "✅": "selesai done cek",
  "❌": "batal salah no",
  "⚠️": "peringatan warning",
  "🚀": "roket launch cepat",
  "📦": "paket package kiriman",
  "✈️": "pesawat plane terbang",
  "🛍️": "belanja shopping",
  "🛒": "keranjang cart belanja",
  "💰": "uang money duit",
  "💸": "uang money bayar",
  "🎂": "ulang tahun kue birthday",
  "☕": "kopi coffee",
  "🍜": "mie bakso noodle",
  "🙈": "malu shy",
  "🤗": "peluk hug",
  "🫶": "love sayang",
  "🫡": "siap salute hormat",
  "👀": "lihat lihat-lihat look",
  "💡": "ide idea",
  "📈": "naik grafik growth",
  "🏆": "juara winner trophy",
  "🇮🇩": "indonesia",
  "🇸🇬": "singapura singapore",
  "🇹🇼": "taiwan",
  "🇦🇺": "australia",
  "🇭🇰": "hong kong",
  "🇯🇵": "jepang japan",
};

const RECENT_KEY = "bl-portal-recent-emoji";

function readRecent(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 24) : [];
  } catch {
    return [];
  }
}

export function rememberEmoji(emoji: string) {
  try {
    const next = [emoji, ...readRecent().filter((e) => e !== emoji)].slice(0, 24);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // Private mode: no recents.
  }
}

/** Grid of emoji with categories, search and recently used. */
export function EmojiGrid({ onPick }: { onPick: (emoji: string) => void }) {
  const [query, setQuery] = useState("");
  const [recent] = useState(readRecent);
  const [active, setActive] = useState(recent.length ? "recent" : "smileys");
  const all = useMemo(() => CATEGORIES.flatMap((c) => c.emojis.split(" ")), []);
  const q = query.trim().toLowerCase();
  const results = q ? all.filter((e) => KEYWORDS[e]?.includes(q)) : null;
  const tabs = [...(recent.length ? [{ key: "recent", label: "Terakhir", icon: "🕘", emojis: recent.join(" ") }] : []), ...CATEGORIES];
  const current = tabs.find((t) => t.key === active) ?? tabs[0];
  const list = results ?? current.emojis.split(" ");

  return (
    <div className="w-[300px] p-2">
      <div className="relative mb-2">
        <ISearch className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-silver-500" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari emoji (mis. senang, oke)"
          className="h-9 w-full rounded-xl bg-silver-100 pr-3 pl-8 text-sm text-ink-800 outline-none placeholder:text-silver-500 focus:ring-2 focus:ring-brand-200"
          autoFocus
        />
      </div>
      {!results && (
        <div className="mb-1 flex gap-0.5 border-b border-silver-100 pb-1">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              title={t.label}
              onClick={() => setActive(t.key)}
              className={`flex h-8 flex-1 items-center justify-center rounded-lg text-base transition ${
                current.key === t.key ? "bg-silver-100" : "opacity-60 hover:opacity-100"
              }`}
            >
              {t.icon}
            </button>
          ))}
        </div>
      )}
      <p className="px-1 pt-1 pb-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-silver-500">
        {results ? `Hasil (${results.length})` : current.label}
      </p>
      <div className="grid h-52 grid-cols-8 content-start gap-0.5 overflow-y-auto" data-lenis-prevent>
        {list.map((e, i) => (
          <button
            key={`${e}-${i}`}
            type="button"
            onClick={() => {
              rememberEmoji(e);
              onPick(e);
            }}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[22px] transition hover:scale-110 hover:bg-silver-100"
          >
            {e}
          </button>
        ))}
        {results?.length === 0 && <p className="col-span-8 py-6 text-center text-xs text-silver-500">Tidak ditemukan.</p>}
      </div>
    </div>
  );
}

/** Smiley button that opens the emoji grid. */
export function EmojiButton({
  onPick,
  className = "",
  label = "Emoji",
  closeOnPick = false,
  children,
}: {
  onPick: (emoji: string) => void;
  className?: string;
  label?: string;
  closeOnPick?: boolean;
  children?: ReactNode;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        ref={ref}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={label}
        title={label}
        className={
          className ||
          "flex h-9 w-9 items-center justify-center rounded-full text-silver-600 transition hover:bg-silver-100 hover:text-ink-900"
        }
      >
        {children ?? <ISmile className="h-5 w-5" />}
      </button>
      <Popover anchor={ref} open={open} onClose={() => setOpen(false)}>
        <EmojiGrid
          onPick={(e) => {
            onPick(e);
            if (closeOnPick) setOpen(false);
          }}
        />
      </Popover>
    </>
  );
}

/** Row of quick reactions plus "more". */
export function ReactionPicker({ current, onPick }: { current?: string | null; onPick: (emoji: string) => void }) {
  const [more, setMore] = useState(false);
  if (more) {
    return (
      <EmojiGrid
        onPick={(e) => {
          onPick(e);
        }}
      />
    );
  }
  return (
    <div className="flex items-center gap-0.5 p-1.5">
      {QUICK_REACTIONS.map((e) => (
        <button
          key={e}
          type="button"
          onClick={() => onPick(e)}
          className={`flex h-10 w-10 items-center justify-center rounded-full text-[24px] transition duration-200 hover:-translate-y-1 hover:scale-125 ${
            current === e ? "bg-brand-50 ring-2 ring-brand-200" : "hover:bg-silver-100"
          }`}
        >
          {e}
        </button>
      ))}
      <button
        type="button"
        onClick={() => setMore(true)}
        className="ml-0.5 flex h-10 w-10 items-center justify-center rounded-full text-lg font-bold text-silver-600 hover:bg-silver-100"
        aria-label="Emoji lain"
      >
        +
      </button>
    </div>
  );
}

/** Text is only emoji (1–3): shown big in chat and comments. */
export function isEmojiOnly(text: string): boolean {
  const t = text.trim();
  if (!t || t.length > 24) return false;
  return /^(\p{Extended_Pictographic}|\p{Emoji_Component}|\u200d|\ufe0f|\s)+$/u.test(t) && !/^[0-9#*\s]+$/.test(t);
}
