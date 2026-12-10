// Vocabulary and original exercises from the 10 December review of Chapter 3.
export const topic = "dec10";
export const topicLabel = "10 December · Directions, floors & shopping";

function entry(id, japanese, kana, romaji, meaning, cantonese, note, source = "Chapter 3") {
  return { id: "dec10-" + id, topic, source, japanese, kana, romaji, meaning, cantonese, note };
}

export const phrases = [
  entry("koko", "ここ", "ここ", "koko", "Here, near the speaker", "這裡（近說話者）", "Use ここ for a place. これ points to a thing."),
  entry("soko", "そこ", "そこ", "soko", "There, near the listener", "那裡（近聽話者）", "Use it for a place on the other person's side."),
  entry("asoko", "あそこ", "あそこ", "asoko", "Over there, away from both people", "那邊（離雙方都遠）", "Point to a place away from you and the listener."),
  entry("doko", "どこ", "どこ", "doko", "Where", "哪裡", "Put どこ before ですか to ask for the location of a place or person."),
  entry("kochira", "こちら", "こちら", "kochira", "This way (polite)", "這邊、請往這邊", "A receptionist can say こちらです while leading a visitor."),
  entry("sochira", "そちら", "そちら", "sochira", "That way, near you (polite)", "您那邊", "The そ form points toward the listener in this use."),
  entry("achira", "あちら", "あちら", "achira", "Over that way (polite)", "那邊（禮貌說法）", "A polite way to indicate a location away from both of you."),
  entry("dochira", "どちら", "どちら", "dochira", "Which way / where (polite)", "哪邊、哪裡（禮貌說法）", "It can ask about a direction, or a country or organisation when the topic makes that clear."),
  entry("sumimasen", "すみません", "すみません", "sumimasen", "Excuse me", "不好意思、唔該借問", "Use it to get someone's attention before a question. After receiving help, ありがとうございます expresses thanks clearly."),
  entry("doko-ni-imasu", "どこにいますか", "どこ に います か", "doko ni imasu ka", "Where are you?", "您在哪裡？", "に marks a location with います. An existing topic can be left out.", "Conversation extension"),
  entry("dining", "食堂", "しょくどう", "shokudō", "Cafeteria / dining hall", "飯堂、食堂", "Keep the final どう long."),
  entry("lift", "エレベーター", "えれべーたー", "erebētā", "Elevator", "升降機、電梯", "Both ー marks extend the preceding vowel."),
  entry("restroom", "トイレ", "といれ", "toire", "Restroom", "洗手間、廁所", "Open with すみません when you need to ask for directions."),
  entry("meeting", "会議室", "かいぎしつ", "kaigishitsu", "Meeting room", "會議室", "会議 is a meeting. 室 means room here."),
  entry("office", "事務所", "じむしょ", "jimusho", "Office", "辦事處、辦公室", "Read しょ as one beat."),
  entry("reception", "受付", "うけつけ", "uketsuke", "Reception desk", "接待處、服務台", "You may see 受付 on a sign in a building."),
  entry("vending", "自動販売機", "じどうはんばいき", "jidō hanbaiki", "Vending machine", "自動販賣機", "自動 means automatic. 販売 means selling."),
  entry("country", "お国", "おくに", "okuni", "Your country (polite)", "貴國、您的國家", "The お is used when asking about the other person's country."),
  entry("origin", "どこの", "どこ の", "doko no", "From where / of what place", "哪裡的、哪裡出產的", "Add の and a noun to ask the origin of an item."),
  entry("section", "売り場", "うりば", "uriba", "Sales section / counter", "售賣區、專櫃", "Use an item with の売り場 to ask where that item is sold."),
  entry("wine", "ワイン", "わいん", "wain", "Wine", "葡萄酒", "The final ン takes one beat."),
  entry("basement", "地下１階", "ちか いっかい", "chika ikkai", "First basement level (B1)", "地庫一層（B1）", "Say いっかい, with a beat for the small っ."),
  entry("floor", "何階", "なんかい", "nankai", "Which floor", "哪一層、幾樓", "Use 階 for floors of a building. 何回, meaning ‘how many times’, sounds the same."),
  entry("clock", "時計", "とけい", "tokei", "Clock / watch", "時鐘、手錶", "時計 can refer to either a clock or a watch."),
  entry("watch", "腕時計", "うでどけい", "udedokei", "Wristwatch", "手錶、腕錶", "Use 腕時計 to specify something worn on the wrist. 時計 becomes どけい in this compound.", "Conversation extension"),
  entry("price", "いくら", "いくら", "ikura", "How much (price)", "多少錢", "Ask the price with いくらですか. Use 円 (えん) when stating an amount in yen."),
  entry("yen", "円", "えん", "en", "Yen", "日圓", "Put 円 directly after the amount. 4,000 円 is よんせんえん."),
  entry("show", "見せてください", "みせて ください", "misete kudasai", "Please show me", "請給我看看", "Mark the item you want to see with を."),
  entry("buy", "これをください", "これ を ください", "kore o kudasai", "This one, please", "請給我這個、我要這個", "Use it when you choose an item. を is pronounced o."),
  entry("welcome", "いらっしゃいませ", "いらっしゃいませ", "irasshaimase", "Welcome (said by staff)", "歡迎光臨（店員用語）", "Listen for it when you enter a shop."),
];

export const examples = [
  { topic, title: "Ask for a room at a community centre", sentences: [
    { japanese: "すみません、受付はどこですか。", romaji: "Sumimasen, uketsuke wa doko desu ka.", meaning: "Excuse me, where is reception? ／ 不好意思，接待處在哪裡？" },
    { japanese: "入り口の右です。", romaji: "Iriguchi no migi desu.", meaning: "It’s to the right of the entrance. ／ 在入口右邊。" },
  ] },
  { topic, title: "Find the stationery department", sentences: [
    { japanese: "文房具の売り場は何階ですか。", romaji: "Bunbōgu no uriba wa nankai desu ka.", meaning: "Which floor is the stationery department on? ／ 文具部在幾樓？" },
    { japanese: "４階です。エレベーターはこちらです。", romaji: "Yonkai desu. Erebētā wa kochira desu.", meaning: "It’s on the fourth floor. The elevator is this way. ／ 在四樓。請往這邊搭升降機。" },
  ] },
  { topic, title: "Ask to see a small bag", sentences: [
    { japanese: "その小さいかばんを見せてください。", romaji: "Sono chiisai kaban o misete kudasai.", meaning: "Please show me that small bag. ／ 請給我看看那個小袋子。" },
    { japanese: "ありがとうございます。これをください。", romaji: "Arigatō gozaimasu. Kore o kudasai.", meaning: "Thank you. I’ll take this one. ／ 謝謝，我要這個。" },
  ] },
  { topic, title: "Ask about origin and price", sentences: [
    { japanese: "これはどこのお茶ですか。", romaji: "Kore wa doko no ocha desu ka.", meaning: "Where is this tea from? ／ 這是哪裡的茶？" },
    { japanese: "静岡のお茶です。１袋８００円です。", romaji: "Shizuoka no ocha desu. Hitofukuro happyaku en desu.", meaning: "It’s tea from Shizuoka. It’s 800 yen a bag. ／ 這是靜岡的茶。一袋八百日圓。" },
  ] },
];

export const contexts = {
  "dec10-koko": { prompt: "地図を見て「＿＿は駅の入り口です」。", hint: "You’re standing at the station entrance. ／ 你正站在車站入口。", answer: "ここ", distractors: ["どこ", "それ", "この"] },
  "dec10-doko": { prompt: "「すみません、会議室は＿＿ですか。」「２階です。」", hint: "Ask where the meeting room is. ／ 問會議室在哪裡。", answer: "どこ", distractors: ["だれ", "いつ", "いくら"] },
  "dec10-kochira": { prompt: "案内係「エレベーターは＿＿です。ご案内します。」", hint: "The attendant is politely leading the visitor this way. ／ 接待員客氣地請訪客往這邊。", answer: "こちら", distractors: ["どちら", "だれ", "いくら"] },
  "dec10-origin": { prompt: "「これは＿＿のジャムですか。」「長野のです。」", hint: "Ask where the jam comes from. ／ 問果醬的產地。", answer: "どこ", distractors: ["どれ", "どちらも", "どなた"] },
  "dec10-floor": { prompt: "「本の売り場は＿＿ですか。」「５階です。」", hint: "Ask which floor the books are sold on. ／ 問賣書的地方在幾樓。", answer: "何階", distractors: ["何時", "何語", "何人"] },
  "dec10-price": { prompt: "「この傘は＿＿ですか。」「１２００円です。」", hint: "Ask the price of an umbrella. ／ 問雨傘多少錢。", answer: "いくら", distractors: ["だれ", "いくつ", "どこ"] },
  "dec10-show": { prompt: "「レジの後ろの財布を＿＿ください。」", hint: "Ask the clerk to show you the wallet behind the till. ／ 請店員給你看收銀機後面的錢包。", answer: "見せて", distractors: ["見て", "読んで", "書いて"] },
  "dec10-buy": { prompt: "「どれになさいますか。」「これ＿＿ください。」", hint: "You’ve chosen this item. ／ 你選了這件商品。", answer: "を", distractors: ["に", "で", "へ"] },
};
