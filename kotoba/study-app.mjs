import { openReading } from "kotoba/reading.mjs";
import { examples, phrases, topicLabels } from "kotoba/lesson.mjs";
import { topic as december3 } from "kotoba/recording-dec03.mjs";
import { topic as december10 } from "kotoba/recording-dec10.mjs";
import { availableQuestionCount, generateRound } from "kotoba/quiz.mjs";
import { byId, make, readingDetails } from "kotoba/dom.mjs";
import { renderMinnaCourse } from "kotoba/course-ui.mjs";
import { closeBookReader } from "kotoba/book-reader.mjs";
import { portableBook } from "kotoba/book-notes.mjs";
import { listenButton, stopJapanese } from "kotoba/pronunciation.mjs";
import { icon } from "kotoba/icons.mjs";
import { renderStudy } from "kotoba/path-ui.mjs";
import { renderDashboard, updateStudyHeader, openProgress, setupNavigation } from "kotoba/dashboard.mjs";
import { finishFreeRound, phraseQuestion, startNextAttempt } from "kotoba/path-model.mjs";

const course = byId("course");
const practice = byId("practice");
const library = byId("phrases");
const quizTopic = byId("quiz-topic");
const quizMode = byId("quiz-mode");
const libraryTopic = byId("library-topic");
const phraseSearch = byId("phrase-search");
const answerOptions = byId("answer-options");
const feedback = byId("answer-feedback");
const nextQuestion = byId("next-question");
const progressKey = "kotoba-practice-progress-v1";
const recordingTopics = new Set([december3, december10]);

const round = { questions: [], answers: [], position: 0, topic: "all", mode: "mixed" };
let page = "learn";
let totals = readProgress();

function populateTopics(select) {
  for (const [id, label] of Object.entries(topicLabels)) {
    const short = { dec10:"10 Dec · Directions", dec03:"3 Dec · Introductions" };
    const option = make("option", "", short[id] || label);
    option.title = label;
    option.value = id;
    select.append(option);
  }
}

function readProgress() {
  try {
    const data = JSON.parse(localStorage.getItem(progressKey));
    if (data && Number.isSafeInteger(data.answered) && Number.isSafeInteger(data.correct)
        && data.correct >= 0 && data.answered >= data.correct) return data;
  } catch {
    byId("storage-status").textContent = "Progress is available for this session.";
  }
  return { answered: 0, correct: 0 };
}

function updateProgress(correct) {
  totals = { answered: totals.answered + 1, correct: totals.correct + Number(correct) };
  try {
    localStorage.setItem(progressKey, JSON.stringify(totals));
  } catch {
    byId("storage-status").textContent = "Progress is available for this session.";
  }
  renderProgress();
}

function renderProgress() {
  byId("study-answered").textContent = totals.answered;
  byId("study-accuracy").textContent = totals.answered
    ? Math.round(totals.correct / totals.answered * 100) + "%"
    : "—";
}

function showPage(focus = false) {
  const hash = window.location.hash || (portableBook ? "#course/book" : "#home");
  const readingBook = /^#course\/(?:book|\d+\/textbook)(?:\/|$)/.test(hash);
  document.body.classList.toggle("reading-book", readingBook);
  if (!readingBook) closeBookReader();
  const [route, topic, extra] = hash.slice(1).split("/");
  const recordingTopic = !extra && recordingTopics.has(topic) ? topic : null;
  page = ["home", "play", "train", "course", "practice", "phrases"].includes(route) ? route : "learn";
  document.body.dataset.page = page;
  updateStudyHeader();
  const studyView = ["home", "learn", "train", "play"].includes(page);
  const study = byId("study");
  study.hidden = !studyView;
  course.hidden = page !== "course";
  practice.hidden = page !== "practice";
  library.hidden = page !== "phrases";
  document.body.classList.toggle("in-round", page === "play");
  const activeLink = page === "practice" ? "train" : page === "play" ? "learn" : page;
  for (const id of ["home", "learn", "train", "course", "phrases"]) {
    const link = byId(id + "-link");
    if (activeLink === id && (page !== "course" || readingBook || matchMedia("(max-width: 760px)").matches)) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  stopJapanese();
  if (page === "home") {
    renderDashboard(study, focus);
    return;
  }
  if (studyView) {
    renderStudy(study, hash, focus);
    return;
  }
  if (page === "course") {
    renderMinnaCourse(hash, focus);
    return;
  }
  if (page === "phrases") {
    if (recordingTopic || (hash === "#phrases" && recordingTopics.has(libraryTopic.value))) {
      libraryTopic.value = recordingTopic || "all";
      phraseSearch.value = "";
    }
    renderLibrary();
    renderExamples();
  }
  if (page === "practice" && recordingTopic && (quizTopic.value !== recordingTopic || round.topic !== recordingTopic)) {
    quizTopic.value = recordingTopic;
    updateRoundSize();
    newRound({ first: true });
  }
  if (focus) {
    const heading = page === "practice" ? byId("practice-title") : byId("library-title");
    heading.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
}

function updateRoundSize() {
  const count = availableQuestionCount(quizTopic.value, quizMode.value);
  byId("round-size").textContent = count + (count === 1 ? " question per round" : " questions per round");
  byId("quiz-form").querySelector("button").disabled = count === 0;
}

function newRound({ first = false, onlyIds } = {}) {
  const topic = onlyIds ? round.topic : quizTopic.value;
  const mode = onlyIds ? round.mode : quizMode.value;
  const previousIds = round.questions.map(({ phrase }) => phrase.id);
  const questions = generateRound({ topic, mode, previousIds, onlyIds, first });
  if (!questions.length) return;

  Object.assign(round, { questions, answers: [], position: 0, topic, mode });
  byId("results-view").hidden = true;
  byId("question-view").hidden = false;
  renderQuestion(!first);
}

function renderQuestion(focus) {
  const question = round.questions[round.position];
  const heading = byId("question-caption");
  const prompt = byId("question-prompt");
  const hint = byId("question-hint");
  const progress = byId("round-progress");
  byId("question-position").textContent = "Question " + (round.position + 1) + " of " + round.questions.length;
  byId("question-type").textContent = question.label;
  byId("question-topic").textContent = topicLabels[question.phrase.topic];
  heading.textContent = question.instruction;
  prompt.textContent = question.prompt;
  prompt.lang = question.promptLanguage;
  prompt.classList.toggle("is-long", question.mode === "context" || question.prompt.length > 23);
  hint.textContent = question.hint;
  hint.hidden = !question.hint;
  progress.max = round.questions.length;
  progress.value = round.answers.length;
  feedback.hidden = true;
  nextQuestion.hidden = true;
  byId("keyboard-hint").hidden = false;

  answerOptions.replaceChildren(...question.choices.map((choice, index) => {
    const button = make("button", "answer-option");
    button.type = "button";
    const key = make("span", "answer-key", index + 1);
    key.setAttribute("aria-hidden", "true");
    const label = make("span", "answer-label", choice.label);
    label.lang = question.mode === "reading" ? "ja-Latn" : choice.language;
    label.classList.toggle("romaji-text", question.mode === "reading");
    button.append(key, label);
    button.addEventListener("click", () => chooseAnswer(index));
    return button;
  }));
  if (focus) {
    heading.focus({preventScroll:true});
    if (byId("round-board").getBoundingClientRect().top < 0) byId("round-board").scrollIntoView({block:"start"});
    enter(byId("question-view"));
  }
}

function chooseAnswer(index) {
  if (round.answers.length !== round.position) return;
  const question = round.questions[round.position];
  const choice = question.choices[index];
  if (!choice) return;
  const correctChoice = question.choices.find((option) => option.correct);
  round.answers.push({ phrase: question.phrase, question: phraseQuestion(question), correct: choice.correct });
  updateProgress(choice.correct);
  byId("round-progress").value = round.answers.length;

  [...answerOptions.children].forEach((button, i) => {
    const option = question.choices[i];
    button.setAttribute("aria-disabled", "true");
    if (option.correct) {
      button.classList.add("is-correct");
      const mark = make("span", "choice-mark", "✓");
      mark.setAttribute("aria-label", "Correct answer");
      button.append(mark);
    } else if (i === index) {
      button.classList.add("is-incorrect");
      const mark = make("span", "choice-mark", "×");
      mark.setAttribute("aria-label", "Your answer");
      button.append(mark);
    }
  });

  feedback.hidden = false;
  feedback.classList.toggle("is-incorrect", !choice.correct);
  byId("feedback-title").textContent = choice.correct ? "Correct" : "Correct answer";
  const phrase = question.phrase;
  const answerLine = byId("feedback-answer");
  const japanese = make("p", "feedback-japanese", question.mode === "context" ? correctChoice.label : phrase.japanese);
  japanese.lang = "ja";
  answerLine.replaceChildren(japanese);
  if (question.mode === "context") {
    answerLine.append(make("p", "feedback-meaning", question.hint));
  } else {
    answerLine.append(readingDetails(phrase.kana, phrase.romaji), make("p", "feedback-meaning", phrase.meaning));
  }
  const note = byId("feedback-note");
  note.textContent = question.note || "";
  note.hidden = !question.note;
  byId("keyboard-hint").hidden = true;
  nextQuestion.textContent = round.position + 1 === round.questions.length ? "See results" : "Next question";
  nextQuestion.hidden = false;
  nextQuestion.focus({ preventScroll: true });
  nextQuestion.scrollIntoView({block:"nearest"});
}

function showResults() {
  if (byId("question-view").hidden) return;
  finishFreeRound(round.answers);
  const missed = round.answers.filter((answer) => !answer.correct);
  const correct = round.questions.length - missed.length;
  byId("question-view").hidden = true;
  byId("results-view").hidden = false;
  byId("results-score").textContent = correct + " of " + round.questions.length + " correct";
  byId("missed-panel").hidden = missed.length === 0;
  byId("retry-mistakes").hidden = missed.length === 0;
  byId("missed-phrases").replaceChildren(...missed.map(({ phrase }) => {
    const row = make("li");
    const word = make("strong", "", phrase.japanese);
    word.lang = "ja";
    const romaji = make("span", "romaji-text", phrase.romaji);
    romaji.lang = "ja-Latn";
    row.append(word, " · ", romaji, " · ", phrase.meaning);
    return row;
  }));
  byId("results-title").focus();
}

function advance() {
  if (round.answers.length !== round.position + 1) return;
  if (round.position + 1 === round.questions.length) {
    showResults();
  } else {
    round.position += 1;
    renderQuestion(true);
  }
}

const longVowels = { ā: "a", ē: "e", ī: "i", ō: "o", ū: "u" };
const doubledVowels = { ā: "aa", ē: "ee", ī: "ii", ō: "ou", ū: "uu" };

function searchable(value, vowels = longVowels) {
  return value.toLowerCase().normalize("NFKC")
    .replace(/[āēīōū]/g, (letter) => vowels[letter])
    .replace(/[()（）～]/g, "");
}

const libraryIndex = phrases.map((phrase) => ({
  phrase,
  searchableText: searchable([
    phrase.japanese, phrase.kana, phrase.kana.replace(/\s+/gu, ""), phrase.romaji, phrase.meaning, phrase.cantonese,
  ].join(" ")),
  expandedRomaji: searchable(phrase.romaji, doubledVowels),
}));

function phraseCard(phrase) {
  const card = make("article", "panel phrase-card");
  const label = make("p", "phrase-topic", topicLabels[phrase.topic]);
  const word = make("h2", "phrase-word", phrase.japanese);
  word.lang = "ja";
  const english = make("p", "phrase-english", phrase.meaning);
  const cantonese = make("p", "phrase-cantonese", phrase.cantonese);
  cantonese.lang = "yue-Hant";
  const clip = make("div", "phrase-foot");
  const source = phrase.source || "Audio " + phrase.clip;
  const chapter = /^Chapter (\d+)$/.exec(source);
  const reference = make(chapter ? "a" : "p", "phrase-clip", source);
  if (chapter) reference.href = "#course/" + chapter[1];
  clip.append(reference,
    listenButton(phrase.japanese.split("／")[0].replace(/[～（）]/g, "")));
  card.append(label, word, readingDetails(phrase.kana, phrase.romaji), english, cantonese);
  if (phrase.note) card.append(make("p", "phrase-note", phrase.note));
  card.append(clip);
  return card;
}

function renderLibrary() {
  const tokens = searchable(phraseSearch.value).trim().split(/\s+/).filter(Boolean);
  const topic = libraryTopic.value;
  const matches = libraryIndex.filter(({ phrase, searchableText, expandedRomaji }) =>
    (topic === "all" || phrase.topic === topic)
    && tokens.every((token) => searchableText.includes(token) || expandedRomaji.includes(token))
  );
  byId("library-count").textContent = matches.length + (matches.length === 1 ? " phrase" : " phrases");
  byId("phrase-list").replaceChildren(...matches.map(({ phrase }) => phraseCard(phrase)));
  byId("library-empty").hidden = matches.length !== 0;
}

function renderExamples() {
  const topic = libraryTopic.value;
  const relevant = examples.filter(example => topic === "all"
    || (example.topic ? example.topic === topic : !recordingTopics.has(topic)));
  const cards = relevant.map((example) => {
    const card = make("article", "panel example-card");
    card.append(make("h3", "", example.title));
    for (const sentence of example.sentences) {
      const text = make("div", "example-sentence");
      const japanese = make("p", "example-japanese", sentence.japanese);
      japanese.lang = "ja";
      const header = make("div", "sample-heading");
      header.append(japanese, listenButton(sentence.japanese));
      const [english, chinese] = sentence.meaning.split(" ／ ");
      text.append(header, readingDetails(null, sentence.romaji), make("p", "example-meaning", english));
      if (chinese) { const line = make("p", "example-cantonese", chinese); line.lang="yue-Hant"; text.append(line); }
      card.append(text);
    }
    return card;
  });
  byId("example-list").replaceChildren(...cards);
}

byId("quiz-form").addEventListener("submit", (event) => {
  event.preventDefault();
  newRound();
});
byId("another-round").addEventListener("click", () => newRound());
byId("retry-mistakes").addEventListener("click", () => {
  const onlyIds = round.answers.filter(({ correct }) => !correct).map(({ phrase }) => phrase.id);
  if (onlyIds.length) newRound({ onlyIds });
});
quizTopic.addEventListener("change", () => {
  const topic = location.hash.split("/")[1];
  if (recordingTopics.has(topic) && quizTopic.value !== topic) {
    const hash = recordingTopics.has(quizTopic.value) ? "#practice/" + quizTopic.value : "#practice";
    history.replaceState(null, "", hash);
  }
  updateStudyHeader();
  updateRoundSize();
});
quizMode.addEventListener("change", updateRoundSize);
nextQuestion.addEventListener("click", advance);
phraseSearch.addEventListener("input", renderLibrary);
libraryTopic.addEventListener("change", () => {
  const topic = libraryTopic.value;
  history.replaceState(null, "", recordingTopics.has(topic) ? "#phrases/" + topic : "#phrases");
  updateStudyHeader();
  renderLibrary();
  renderExamples();
});
setupNavigation();
window.addEventListener("kotoba:reward",updateStudyHeader);
byId("open-reading").addEventListener("click", openReading);
byId("open-progress").addEventListener("click", openProgress);
byId("study").addEventListener("click", (event) => {
  const link = event.target.closest('a[href^="#play/"]');
  if (link && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
    startNextAttempt(link.hash.slice(6));
  }
});
document.querySelector(".skip-link").addEventListener("click", (event) => {
  event.preventDefault();
  byId("content").focus();
});
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
function enter(element) {
  if (element && !reduced.matches && element.animate) {
    element.animate([{opacity:.52, transform:"translateY(7px)"},{opacity:1, transform:"translateY(0)"}],
      {duration:190, easing:"cubic-bezier(.2,.8,.3,1)"});
  }
}
window.addEventListener("hashchange", () => {
  const wasReader = document.body.classList.contains("reading-book");
  showPage(true);
  const inReader = document.body.classList.contains("reading-book");
  // Paging reuses the current paper, including the caret and annotation layer.
  if (wasReader && inReader) return;
  const current = document.querySelector("main > section:not([hidden])");
  if (page !== "play") enter(current);
  const tab = current?.querySelector('.course-tab[aria-current="page"]');
  if (tab && tab.parentNode.scrollWidth > tab.parentNode.clientWidth) {
    const rail = tab.parentNode;
    rail.scrollLeft = tab.offsetLeft - rail.offsetLeft - (rail.clientWidth - tab.offsetWidth) / 2;
  }
});
byId("reset-search").addEventListener("click", () => {
  phraseSearch.value = "";
  libraryTopic.value = "all";
  libraryTopic.dispatchEvent(new Event("change"));
  phraseSearch.focus();
});
document.addEventListener("pointerdown",event=>{
  if (reduced.matches || event.button !== 0) return;
  const hit = event.target.closest(".game-button, .button.primary, .answer-option, .game-choice, .word-tile, .listen-button, .quick-tile, .drill-tile");
  if (!hit || hit.matches(":disabled,[aria-disabled=true]")) return;
  const box=hit.getBoundingClientRect();
  hit.style.setProperty("--tap-x",(event.clientX-box.left)+"px");
  hit.style.setProperty("--tap-y",(event.clientY-box.top)+"px");
  const spark=make("i","press-spark");
  spark.setAttribute("aria-hidden","true");
  hit.append(spark);
  setTimeout(()=>spark.remove(),420);
},{passive:true});

window.addEventListener("pageshow", (event) => { if (event.persisted) showPage(); });
window.addEventListener("storage", (event) => {
  if (event.key === "kotoba-learning-path-v1" && ["home", "learn", "train", "play"].includes(page)) showPage();
});
window.addEventListener("keydown", (event) => {
  if (page === "play" && event.key === "Enter" && !event.repeat && !event.isComposing
      && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey
      && event.target.matches?.('.game-choice[aria-pressed="true"]:not(:disabled)')) {
    const check = byId("study").querySelector(".game-check:not(:disabled)");
    if (check) { event.preventDefault(); check.click(); }
    return;
  }
  if (page === "play" && !event.repeat && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey
      && !event.target.matches?.("input, textarea, select, [contenteditable]") && /^[1-4]$/.test(event.key)) {
    const option = byId("study").querySelector('.game-choice[data-choice="' + (Number(event.key) - 1) + '"]:not(:disabled)');
    if (option) { event.preventDefault(); option.focus(); option.click(); }
    return;
  }
  if (page !== "practice" || byId("question-view").hidden || event.repeat
      || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
      || event.target.matches?.("input, textarea, select, [contenteditable]")
      || !/^[1-4]$/.test(event.key)) return;
  event.preventDefault();
  chooseAnswer(Number(event.key) - 1);
});

populateTopics(quizTopic);
populateTopics(libraryTopic);
updateRoundSize();
renderProgress();
newRound({ first: true });
showPage();
