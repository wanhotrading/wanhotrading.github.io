import { make, readingDetails } from "kotoba/dom.mjs";
import { icon } from "kotoba/icons.mjs";

const key = "kotoba-reading-v1";
const groups = [
  ["scale", "Japanese text size", [["normal","Standard"],["large","Large"],["larger","Extra large"]]],
  ["stroke", "Japanese weight", [["normal","Regular"],["strong","Bold"]]],
  ["spacing", "Kana word spacing", [["natural","Natural"],["normal","Standard"],["wide","Wide"]]],
];
const prefs = {scale:"normal",stroke:"normal",spacing:"normal"};
try {
  const saved = JSON.parse(localStorage.getItem(key));
  for (const [id,, options] of groups) {
    if (options.some(([v]) => v === saved?.[id])) prefs[id] = saved[id];
  }
} catch {}
function apply() {
  for (const [id,value] of Object.entries(prefs)) document.documentElement.dataset[id] = value;
}
apply();

export function openReading() {
  const dialog = make("dialog","progress-dialog reading-dialog");
  const top = make("header");
  const heading = make("h2","","Reading settings");
  heading.id = "reading-title";
  dialog.setAttribute("aria-labelledby",heading.id);
  const close = make("button","progress-close");
  close.type = "button";
  close.setAttribute("aria-label","Close reading settings");
  close.append(icon("close"));
  close.addEventListener("click",()=>dialog.close());
  top.append(heading,close);
  const preview = make("div","type-preview");
  preview.setAttribute("aria-label","Japanese text preview");
  const line = make("p","course-sample-japanese","私は学生です。");
  line.lang = "ja";
  preview.append(line,readingDetails("わたし は がくせい です。","Watashi wa gakusei desu."));
  dialog.append(top,preview);
  const note = make("p","secondary-text","Textbook scans keep their original print.");
  note.setAttribute("role","status");
  const fields = [];
  const refresh = () => {
    apply();
    for (const button of fields) button.setAttribute("aria-pressed", String(prefs[button.name]===button.value));
    try { localStorage.setItem(key, JSON.stringify(prefs)); }
    catch { note.textContent="Reading settings apply for this session."; }
  };
  for (const [id,title,options] of groups) {
    const field = make("fieldset");
    const row = make("div","segments");
    field.append(make("legend","",title),row);
    for (const [value,label] of options) {
      const choice = make("button","",label);
      choice.type = "button";
      choice.name = id;
      choice.value = value;
      choice.setAttribute("aria-pressed",String(prefs[id]===value));
      choice.addEventListener("click",()=>{ prefs[id]=value; refresh(); });
      fields.push(choice);
      row.append(choice);
    }
    dialog.append(field);
  }
  const reset = make("button","text-link","Reset to defaults");
  reset.type = "button";
  reset.addEventListener("click",()=>{ for(const [id] of groups) prefs[id]="normal"; refresh(); });
  const bottom = make("div","reading-actions");
  const done = make("button","button primary","Done");
  done.type = "button";
  done.addEventListener("click",()=>dialog.close());
  bottom.append(reset,done);
  dialog.append(note,bottom);
  const dismiss = ()=>dialog.close();
  dialog.addEventListener("click",event=>{
    const box = dialog.getBoundingClientRect();
    if(event.target === dialog && (event.clientX<box.left || event.clientX>box.right || event.clientY<box.top || event.clientY>box.bottom)) dismiss();
  });
  dialog.addEventListener("close",()=>{window.removeEventListener("hashchange",dismiss);dialog.remove();},{once:true});
  window.addEventListener("hashchange",dismiss);
  document.body.append(dialog);
  dialog.showModal();
}
