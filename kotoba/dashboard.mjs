import { byId, make } from "kotoba/dom.mjs";
import { icon } from "kotoba/icons.mjs";
import { phrases, topicLabels } from "kotoba/lesson.mjs";
import { activeUnit, availableStop, drills, loadStudy, nextStop, stages, streak, units } from "kotoba/path-model.mjs";
import { studyAside } from "kotoba/path-ui.mjs";
import { picture } from "kotoba/pictures.mjs";

const dates = ["dec10", "dec03"].map(id => {
  const [date, title] = topicLabels[id].split(" · ");
  return {id, date, title, count: phrases.filter(p => p.topic === id).length};
});

export function link(text, href, style, name) {
  const a = make("a", style, text);
  a.href = href;
  if (name) a.setAttribute("aria-label", name);
  return a;
}
export function arrow(direction = "right") {
  const a = make("span", "arrow " + direction);
  a.setAttribute("aria-hidden", "true");
  return a;
}
export function setupNavigation() {
  for (const item of document.querySelectorAll(".site-header [data-pic]")) item.prepend(picture(item.dataset.pic));
  for (const item of document.querySelectorAll(".site-header [data-icon]")) item.prepend(icon(item.dataset.icon));
  for (const [target, quiz] of [["practice", true], ["phrases", false]]) {
    const box = byId(target).querySelector(".date-links");
    for (const {date,id} of dates) {
      const item = make("div","date-set");
      const notes = link(date, "#phrases/" + id, "date-notes", date + " lesson notes");
      const start = link(quiz ? date : "Quiz", "#practice/" + id, "date-quiz", "Practise the " + date + " lesson");
      if (quiz) { notes.textContent = "Notes"; notes.setAttribute("aria-label","Review the " + date + " phrases"); }
      item.append(...(quiz ? [start,notes] : [notes,start]));
      box.append(item);
    }
  }
}
export function updateStudyHeader() {
  const state = loadStudy();
  const days = streak(state);
  byId("header-xp").textContent = state.xp + " XP";
  byId("header-streak").textContent = days + (days === 1 ? " day" : " days");
  byId("header-streak").title = days + "-day streak";
  byId("header-streak").dataset.count = days;
  const hash = location.hash || "#home";
  for (const a of document.querySelectorAll(".resources a, .date-set a")) {
    if (a.hash === hash || (a.hash === "#course" && /^#course\/(\d+|review-|final)/.test(hash))) a.setAttribute("aria-current","page");
    else a.removeAttribute("aria-current");
  }
}
export function openProgress() {
  const dialog = make("dialog", "progress-dialog");
  dialog.setAttribute("aria-labelledby","progress-title");
  const head = make("header");
  const title = make("h2", "", "Your progress");
  title.id = "progress-title";
  const close = make("button", "progress-close");
  close.type = "button";
  close.setAttribute("aria-label","Close progress");
  close.append(icon("close"));
  const dismiss = () => dialog.close();
  close.addEventListener("click", dismiss);
  dialog.addEventListener("click", event => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dismiss();
  });
  head.append(title, close);
  dialog.append(head, studyAside(loadStudy()));
  document.body.append(dialog);
  dialog.addEventListener("close", () => {
    window.removeEventListener("hashchange", dismiss);
    dialog.remove();
    if (!document.body.classList.contains("in-round")) {
      const goal = document.querySelector(".study-aside .goal-card");
      if (goal && Number(goal.querySelector("select").value) !== loadStudy().goal) {
        goal.replaceWith(studyAside(loadStudy()).querySelector(".goal-card"));
      }
    }
  }, { once: true });
  window.addEventListener("hashchange", dismiss);
  dialog.showModal();
}
function sectionHeading(label, action, href) {
  const heading = make("div","section-heading");
  const more = link(action,href,"text-link");
  more.append(arrow());
  heading.append(make("h2","",label),more);
  return heading;
}
function chapter(state) {
  const unit = activeUnit(state), stop = nextStop(unit,state);
  const ready = stop && availableStop(stop,state);
  const stage = ready ? state.steps[stop.id] || 0 : 0;
  const hero = make("section","chapter-banner");
  const heading = make("h1","",ready ? stop.title : "Review your course");
  heading.tabIndex = -1;
  const tag = link("Unit " + (unit+1) + (stop?.chapter ? "   ·   Chapter " + stop.id : ""), "#learn/" + (unit+1), "banner-tag");
  tag.prepend(icon("flag"));
  tag.title = units[unit];
  const description = ready ? (stop.chapter ? stages[stage] + "  ·  Round " + (stage+1) + " of 3" : "5 questions") : units[unit];
  const label = !ready ? "Learning path" : state.runs[stop.id]?.reward === null ? "Resume round" : stage ? "Continue lesson" : stop.chapter ? "Start lesson" : "Start checkpoint";
  const start = link(label, ready ? "#play/"+stop.id : "#learn", "game-button banner-start");
  start.append(arrow());
  const copy = make("div","chapter-copy");
  const subtitle=make("p","banner-description");
  description.split("  ·  ").forEach(text=>subtitle.append(make("span","",text)));
  copy.append(tag,heading,subtitle,start);
  const scene = make("div","scene");
  scene.setAttribute("aria-hidden","true");
  scene.append(make("span","mascot"));
  hero.append(copy,scene);
  return hero;
}

export function recentLessons() {
  const section = make("section","recent-lessons");
  section.append(sectionHeading("Class notes","Phrasebook","#phrases"));
  const list=make("div","notes-list");
  for (const {date,id,title,count} of dates) {
    const row=make("article","notes-row");
    const badge=make("span","date-badge");
    badge.setAttribute("aria-hidden","true");
    badge.append(make("span","","Dec"),make("strong","",date.split(" ")[0]));
    const notes=link("", "#phrases/"+id,"notes-link",date+" lesson notes");
    const body=make("span","notes-copy");
    body.append(make("strong","",title),make("span","",date+" · "+count+" phrases"));
    notes.append(badge,body);
    const quiz=link("Quiz","#practice/"+id,"quiz-link","Practise the "+date+" lesson");
    quiz.append(arrow());
    row.append(notes,quiz);
    list.append(row);
  }
  section.append(list);
  return section;
}
export function renderDashboard(root, focus) {
  const state=loadStudy();
  const layout=make("div","study-layout dashboard");
  const main=make("div","study-column");
  const quick=make("section","quick-start");
  const list=make("div","quick-grid");
  for (const [id,name,art] of [["mixed","Quick mix","xp"],["listening","Listening","headphones"],["tiles","Sentence builder","tiles"]]) {
    const card=link("", "#play/"+id, "quick-tile quick-"+id, drills[id]);
    card.append(picture(art),make("strong","",name),arrow());
    list.append(card);
  }
  quick.append(sectionHeading("Quick practice","View all","#train"),list);
  main.append(chapter(state),quick,recentLessons());
  layout.append(main,studyAside(state));
  root.replaceChildren(layout);
  if(focus) {root.querySelector("h1").focus({preventScroll:true});window.scrollTo(0,0);}
}
