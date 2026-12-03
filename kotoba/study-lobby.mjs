import { byId, make } from "kotoba/dom.mjs";
import { icon } from "kotoba/icons.mjs";
import { courseReviews } from "kotoba/minna-course.mjs";
import { studyAside } from "kotoba/path-ui.mjs";
import { activeUnit, availableStop, drills, loadStudy, nextStop, streak, units } from "kotoba/path-model.mjs";

const practiceModes = [
  ["mixed", "Five questions from your current unit."],
  ["listening", "Hear Japanese and choose its meaning."],
  ["tiles", "Build a sentence from kana tiles."],
  ["phrases", "Review phrases from your recorded lesson."],
];

function link(href, className) {
  const el = make("a", className);
  el.href = href;
  return el;
}

function action(label, href, symbol, primary = false) {
  const el = link(href, "lobby-action" + (primary ? " primary-action" : ""));
  const arrow = make("span", "end-arrow", "↗");
  arrow.setAttribute("aria-hidden", "true");
  el.append(icon(symbol), make("span", "", label), arrow);
  return el;
}

function tools(label, toolsList) {
  const rail = make("nav", "lobby-tools");
  rail.setAttribute("aria-label", label);
  for (const [text, href, symbol] of toolsList) {
    const hit = link(href, "lobby-tool");
    const stamp = make("span", "tool-symbol");
    stamp.append(icon(symbol));
    hit.append(stamp, make("span", "", text));
    rail.append(hit);
  }
  return rail;
}

export function updateStudyHeader() {
  const state = loadStudy();
  byId("header-xp").textContent = state.xp + " XP";
  byId("header-streak").textContent = streak(state) + "-day streak";
}

export function openProgress() {
  const dialog = make("dialog", "progress-dialog");
  dialog.setAttribute("aria-labelledby", "progress-title");
  const head = make("header");
  const title = make("h2", "", "Your progress");
  title.id = "progress-title";
  const close = make("button", "progress-close");
  close.type = "button";
  close.setAttribute("aria-label", "Close progress");
  close.append(icon("close"));
  const dismiss = () => dialog.close();
  close.addEventListener("click", dismiss);
  head.append(title, close);
  dialog.append(head, studyAside(loadStudy()));
  document.body.append(dialog);
  dialog.addEventListener("close", () => {
    window.removeEventListener("hashchange", dismiss);
    dialog.remove();
  }, { once: true });
  window.addEventListener("hashchange", dismiss);
  dialog.showModal();
}

export function renderLobby(root, practice, focus) {
  const state = loadStudy();
  const currentUnit = activeUnit(state);
  const stop = nextStop(currentUnit, state);
  const scene = make("div", "lobby");
  const heading = make("header", "lobby-title");
  const title = make("h1", "", practice ? "Practice studio" : "Study lobby");
  title.tabIndex = -1;
  heading.append(make("p", "lobby-kicker", "Minna no Nihongo I"), title);

  const reference = tools("Reference tools", [
    ["Kana chart", "#course/sounds", "sound"], ["Grammar", "#course/reference", "book"],
  ]);
  const training = tools("Practice shortcuts", [
    ["Listening", "#play/listening", "headphones"], ["Sentence builder", "#play/tiles", "tiles"],
  ]);
  reference.classList.add("left-tools");
  training.classList.add("right-tools");

  let index = practice ? 0 : currentUnit;
  const count = practice ? practiceModes.length : units.length;
  const feature = make("section", "lobby-feature");
  feature.id = "lobby-feature";
  const info = make("div", "feature-info");
  info.setAttribute("aria-live", "polite");
  info.setAttribute("aria-atomic", "true");
  const position = make("p", "lobby-kicker");
  const name = make("h2");
  const detail = make("p", "feature-detail");
  const open = link("#learn", "feature-open");
  info.append(position, name, detail);
  feature.append(info, open);
  function select(indexToShow) {
    index = (indexToShow + count) % count;
    position.textContent = (practice ? "Practice mode " : "Unit ") + String(index + 1).padStart(2, "0") + " / " + String(count).padStart(2, "0");
    if (practice) {
      const [mode, description] = practiceModes[index];
      name.textContent = drills[mode];
      detail.textContent = description;
      open.href = "#play/" + mode;
      open.textContent = "Start round";
    } else {
      name.textContent = units[index];
      const group = courseReviews[index];
      detail.textContent = "Chapters " + group.first + "–" + group.last;
      open.href = "#learn/" + (index + 1);
      open.textContent = "Explore unit";
    }
  }
  function step(delta) {
    const btn = make("button", "scene-step " + (delta < 0 ? "previous" : "next"));
    btn.type = "button";
    btn.setAttribute("aria-label", (delta < 0 ? "Previous " : "Next ") + (practice ? "practice mode" : "unit"));
    btn.setAttribute("aria-controls", feature.id);
    btn.addEventListener("click", () => select(index + delta));
    return btn;
  }
  select(index);
  const actions = make("div", "lobby-actions");
  if (!practice && stop && availableStop(stop, state)) {
    const label = state.runs[stop.id]?.reward === null ? "Resume round" : stop.chapter ? "Start lesson" : "Start checkpoint";
    actions.append(action(label, "#play/" + stop.id, "flag", true));
  } else actions.append(action("Learning path", "#learn", "path", true));
  actions.append(practice ? action("All practice modes", "#train/drills", "tiles") : action("Quick practice", "#play/mixed", "bolt"));
  scene.append(heading, reference, training, step(-1), step(1), feature, actions);
  root.replaceChildren(scene);
  if (focus) { title.focus({preventScroll:true}); window.scrollTo(0, 0); }
}
