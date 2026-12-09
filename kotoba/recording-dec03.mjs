// Original teaching notes and exercises. Chapter numbers refer to the textbook.
export const topic = "dec03";
export const topicLabel = "3 December · Introductions & objects";

function entry(id, unit, japanese, kana, romaji, meaning, cantonese, note) {
  return { id: "dec03-" + id, topic, source: unit ? "Chapter " + unit : "Conversation extension",
    japanese, kana, romaji, meaning, cantonese, note };
}

export const phrases = [
  entry("greeting", 1, "初めまして", "はじめまして", "hajimemashite", "Nice to meet you for the first time", "初次見面", "Use this when you first introduce yourself."),
  entry("origin", 1, "から", "から", "kara", "From (a starting point)", "從、由（起點）", "Place + から + 来ました tells someone where you came from."),
  entry("came", 1, "来ました", "きました", "kimashita", "Came", "來了", "The polite past of 来ます is 来ました. Listen for ki at the beginning."),
  entry("regards", 1, "よろしくお願いします", "よろしくおねがいします", "yoroshiku onegai shimasu", "I look forward to getting along with you", "請多多指教", "A conventional closing to an introduction. Its English wording depends on the occasion."),
  entry("excuse", 1, "失礼ですが", "しつれいですが", "shitsurei desu ga", "Excuse me, but …", "不好意思，請問……", "The final が softens the lead-in. Compare か at the end of a question."),
  entry("name", 1, "お名前", "おなまえ", "onamae", "Your name (polite)", "您的名字", "お makes the question polite. Use 名前 for your own name."),
  entry("kore", 2, "これ", "これ", "kore", "This one near me", "這個（近說話者）", "Stands on its own. In これは何ですか, は is pronounced wa."),
  entry("sore", 2, "それ", "それ", "sore", "That one near you", "那個（近聽話者）", "If a listener passes the object to you, your choice of demonstrative can change."),
  entry("are", 2, "あれ", "あれ", "are", "That one over there", "那個（離雙方都遠）", "Use it when both speakers are away from the object."),
  entry("kono", 2, "この", "この", "kono", "This … (before a noun)", "這個……（後接名詞）", "Keep the noun after この, as in このノート. その and あの follow the same pattern."),
  entry("whose", 2, "だれの", "だれの", "dare no", "Whose", "誰的", "Ask about ownership. If both people know the item, 私の can stand for ‘mine’."),
  entry("dictionary", 2, "辞書", "じしょ", "jisho", "Dictionary", "字典", "しょ is one beat. Compare じ・しょ with じ・し・よ."),
  entry("planner", 2, "手帳", "てちょう", "techō", "Pocket planner", "記事簿、手帳", "Hold the final vowel for two beats."),
  entry("card", 2, "名刺", "めいし", "meishi", "Business card", "名片、卡片", "Listen for the long first vowel. A 名刺 introduces a person or their work."),
  entry("paper", 2, "新聞", "しんぶん", "shinbun", "Newspaper", "報紙", "For the news on television, use ニュース."),
  entry("ballpen", 2, "ボールペン", "ぼーるぺん", "bōrupen", "Ballpoint pen", "原子筆", "The long mark in ボー extends the vowel."),
  entry("notebook", 2, "ノート", "のーと", "nōto", "Notebook", "筆記簿", "Hold ノー for two beats. Compare ノート with 手帳."),
  entry("bag", 2, "かばん", "かばん", "kaban", "Bag", "手提包、袋", "Use の to connect a bag to its owner."),
  entry("magazine", 2, "雑誌", "ざっし", "zasshi", "Magazine", "雜誌", "Allow one beat for the small っ. In this word the sh sound is held."),
  entry("key", 2, "鍵", "かぎ", "kagi", "Key", "鎖匙、鑰匙", "かぎ has a voiced g. The similar-sounding かき is a different word."),
  entry("kind", 2, "何の", "なんの", "nan no", "What kind of / about what", "哪一類的、關於甚麼的", "何の雑誌 asks what the magazine is about. だれの雑誌 asks who owns it."),
  entry("visitor", 2, "どなた", "どなた", "donata", "Who (polite)", "哪位", "どなたですか is a polite way to ask who is there."),
  entry("neighbor", 2, "お世話になります", "おせわになります", "osewa ni narimasu", "I look forward to your help", "今後請多關照", "A conventional greeting when starting a relationship with a neighbour or colleague."),
  entry("likewise", 2, "こちらこそ", "こちらこそ", "kochira koso", "Likewise / the pleasure is mine", "彼此彼此、我才要謝謝您", "Use this to return another person’s thanks or greeting."),
  entry("fine", 0, "大丈夫です", "だいじょうぶです", "daijōbu desu", "I’m fine / No thanks", "我沒事／不用了，謝謝", "After an offer it can signal a polite refusal. When asked about your condition, it can reassure."),
  entry("points", 0, "ポイントカード", "ぽいんとかーど", "pointo kādo", "Loyalty card", "積分卡", "A shop may ask whether you have one."),
  entry("interpreting", 0, "通訳", "つうやく", "tsūyaku", "Interpreting spoken language", "口譯", "翻訳（ほんやく） is commonly used for translating written material."),
];

export const examples = [
  { topic, title: "Introduce yourself at a class", sentences: [
    { japanese: "台北から来ました。", romaji: "Taihoku kara kimashita.", meaning: "I came from Taipei. ／ 我從台北來。" },
    { japanese: "失礼ですが、お名前をもう一度お願いします。", romaji: "Shitsurei desu ga, onamae o mō ichido onegai shimasu.", meaning: "Excuse me, could you tell me your name again? ／ 不好意思，可以再說一次您的名字嗎？" },
  ] },
  { topic, title: "Find the owner of a planner", sentences: [
    { japanese: "この手帳はだれのですか。", romaji: "Kono techō wa dare no desu ka.", meaning: "Whose planner is this? ／ 這本手帳是誰的？" },
    { japanese: "姉のです。私のは青いです。", romaji: "Ane no desu. Watashi no wa aoi desu.", meaning: "It’s my older sister’s. Mine is blue. ／ 是我姊姊的。我的那本是藍色的。" },
  ] },
  { topic, title: "Point out a notebook across the room", sentences: [
    { japanese: "あれは日本語のノートですか。", romaji: "Are wa Nihongo no nōto desu ka.", meaning: "Is that a Japanese-language notebook over there? ／ 那邊那本是日文筆記簿嗎？" },
    { japanese: "いいえ、英語のノートです。", romaji: "Iie, Eigo no nōto desu.", meaning: "No, it’s an English-language notebook. ／ 不是，那是英文筆記簿。" },
  ] },
];

export const contexts = {
  "dec03-origin": { prompt: "大阪＿＿来ました。", hint: "I came from Osaka. ／ 我從大阪來。", answer: "から", distractors: ["まで", "の", "を"] },
  "dec03-excuse": { prompt: "失礼です＿＿、お名前をもう一度お願いします。", hint: "Soften the introduction to a request. ／ 客氣地引出請求。", answer: "が", distractors: ["を", "に", "の"] },
  "dec03-kore": { prompt: "＿＿は私の手帳です。", hint: "You are holding the planner. ／ 手帳在你自己手上。", answer: "これ", distractors: ["この", "その", "あの"] },
  "dec03-kono": { prompt: "＿＿ノートは私のです。", hint: "You are touching the notebook. ／ 你指着自己手邊的筆記簿。", answer: "この", distractors: ["これ", "それ", "あれ"] },
  "dec03-whose": { prompt: "このかばんは＿＿のですか。", hint: "Ask who owns this bag. ／ 問袋的主人是誰。", answer: "だれ", distractors: ["いつ", "いくら", "どう"] },
  "dec03-paper": { prompt: "毎朝、紙の＿＿を読みます。", hint: "I read the print newspaper every morning. ／ 我每天早上看報紙。", answer: "新聞", distractors: ["かばん", "ボールペン", "ポイントカード"] },
  "dec03-kind": { prompt: "「＿＿の雑誌ですか。」「料理の雑誌です。」", hint: "Ask about the subject of a magazine. ／ 問雜誌的主題。", answer: "何", distractors: ["だれ", "いつ", "いくら"] },
  "dec03-visitor": { prompt: "玄関で「失礼ですが、＿＿ですか。」", hint: "Politely ask a visitor who they are. ／ 禮貌地問門外是哪位。", answer: "どなた", distractors: ["どれ", "いつ", "いくら"] },
};
