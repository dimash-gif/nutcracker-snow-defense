// Story cutscenes in the style of a painted story mode: full-screen pictures that
// slowly zoom or pan, cross-fade into each other, with the narration as subtitles.
//
// Pictures live in the story/ folder.
//
// pan: "in" (slow zoom in), "out" (slow zoom out), "left", "right" (slow pan).
// Kazakh text falls back to Russian until it is written.

import { muted, toggleMute } from "./sound.js";
import { TEXT } from "./text.js";

export const STORY = {
  intro: [
    { img: "intro-01.webp", pan: "in",
      ru: "Новогоднее утро. Астану замело так, что машины на улице утонули в сугробах.",
      en: "New Year's morning. Astana was buried so deep in snow that the cars vanished under the drifts." },
    { img: "intro-02.webp", pan: "left",
      ru: "По новостям объявили сильный буран и попросили не выходить из дома. А Мари так хотела слепить снеговика…",
      en: "The news warned of a fierce buran and told everyone to stay home. And Marie had so wanted to build a snowman…" },
    { img: "intro-03.webp", pan: "in",
      ru: "— Надеюсь, буран не откроет окно, — пошутил отец. — А то проснёмся, а вместо зала — снежное королевство.",
      en: "“Let's hope the buran doesn't open the window,” Father joked. “Or we'll wake up to a snow kingdom instead of a living room.”" },
    { img: "intro-04.webp", pan: "out",
      ru: "Перед сном Мари оставила под ёлкой тарелку сладостей — спасибо Аяз-ата за подарки.",
      en: "Before bed, Marie left a plate of sweets under the tree: a thank-you to Ayaz Ata for the presents." },
    { img: "intro-05.webp", pan: "right",
      ru: "А по телевизору говорили о воре в плаще, который уносит из домов подарки и сладости. Но этого уже никто не услышал.",
      en: "Meanwhile the TV spoke of a cloaked thief who steals presents and sweets from homes. But no one was listening anymore." },
    { img: "intro-06.webp", pan: "in",
      ru: "Дом уснул.",
      en: "The house fell asleep." },
    { img: "intro-07.webp", pan: "in",
      ru: "И вдруг в камин что-то упало.",
      en: "Then something fell down the chimney." },
    { img: "intro-08.webp", pan: "out",
      ru: "Это был Мышиный король. — Забрать все подарки и сладости! — приказал он.",
      en: "It was the Mouse King. “Take every present and every sweet!” he commanded." },
    { img: "intro-09.webp", pan: "in",
      ru: "Но едва мыши бросились к ёлке, окно распахнулось, и в комнату ворвался буран.",
      en: "But as the mice rushed to the tree, the window burst open and the buran swept into the room." },
    { img: "intro-10.webp", pan: "left",
      ru: "— Вперёд! — закричал король. — Нас не остановит какой-то снег!",
      en: "“Forward!” the King shouted. “A little snow won't stop us!”" },
    { img: "intro-11.webp", pan: "in",
      ru: "Но деревянная рука схватила мышь и отбросила её прочь. Это был Щелкунчик.",
      en: "But a wooden hand grabbed a mouse and flung it away. It was the Nutcracker." },
    { img: "intro-12.webp", pan: "right",
      ru: "Он щёлкал мышей, как орехи. Но их становилось всё больше…",
      en: "He cracked the mice like nuts. But more and more kept coming…" },
    { img: "intro-13.webp", pan: "out",
      ru: "А буран тем временем превратил зал в настоящее снежное королевство. Шутка отца сбылась.",
      en: "Meanwhile the buran had turned the room into a real snow kingdom. Father's joke had come true." },
    { img: "intro-14.webp", pan: "in",
      ru: "Щелкунчик посмотрел на снег под ногами и слепил первый ком. Помоги ему, юный герой!",
      en: "The Nutcracker looked at the snow beneath his feet and rolled his first snowball. Help him, young hero!" },
  ],
  stage2: [
    { img: "stage2-01.webp", pan: "in",
      ru: "Король разозлился. — Ещё солдат! Быстрее! — и из камина хлынула новая армия.",
      en: "The King was furious. “More soldiers! Faster!” And a new army poured out of the fireplace." },
  ],
  stage3: [
    { img: "stage3-01.webp", pan: "right",
      ru: "— Генерал! Ореховая гвардия! — король бросил в бой своих лучших солдат.",
      en: "“General! Walnut Guard!” The King sent his best soldiers into battle." },
    { img: "stage3-02.webp", pan: "in",
      ru: "А потом Мышиный король сам обнажил шпагу.",
      en: "And then the Mouse King drew his own sword." },
  ],
  ending: [
    { img: "ending-01.webp", pan: "out",
      ru: "Мыши разбежались: кто через камин, кто через окно.",
      en: "The mice fled, some up the chimney and some out the window." },
    { img: "ending-02.webp", pan: "in",
      ru: "Щелкунчик вернулся на своё место под ёлкой и стал ждать утра.",
      en: "The Nutcracker returned to his place under the tree and waited for morning." },
    { img: "ending-03.webp", pan: "left",
      ru: "Утром Мари и отец проснулись от холода и не могли понять, откуда он.",
      en: "In the morning, Marie and Father woke up shivering, with no idea why it was so cold." },
    { img: "ending-04.webp", pan: "in",
      ru: "А в зале их ждало настоящее снежное королевство.",
      en: "And in the living room, a real snow kingdom was waiting for them." },
    { img: "ending-05.webp", pan: "right",
      ru: "Отец бросился закрывать окно и уже готов был взорваться от злости…",
      en: "Father rushed to shut the window, ready to explode with anger…" },
    { img: "ending-06.webp", pan: "out",
      ru: "…но, увидев, как счастлива дочь, взял снег и стал лепить снеговика вместе с ней. С Новым годом!",
      en: "…but seeing how happy his daughter was, he scooped up some snow and built a snowman with her. Happy New Year!" },
  ],
};

const UI = {
  ru: { skip: "Пропустить ▸▸", next: "Клик или Пробел — дальше" },
  kk: { skip: "Өткізу ▸▸", next: "Шерту немесе Бос орын — әрі қарай" },
  en: { skip: "Skip ▸▸", next: "Click or Space to continue" },
};

const FADE = 900;   // ms, cross-fade between pictures

let root = null;

function build() {
  root = document.createElement("div");
  root.id = "story";
  root.hidden = true;
  root.innerHTML = `
    <div class="story-pic"></div>
    <div class="story-pic"></div>
    <div class="story-bar top"></div>
    <div class="story-bar bottom"><p class="story-text"></p><small class="story-next"></small></div>
    <div class="story-controls">
      <button class="story-sound" type="button"></button>
      <button class="story-skip" type="button"></button>
    </div>`;
  document.getElementById("stage").appendChild(root);
}

// Plays one named cutscene, then calls onDone. Click / Space / Enter: next slide; Escape or the button: skip all.
export function playStory(name, lang, onDone) {
  const slides = STORY[name];
  if (!slides || slides.length === 0) { onDone(); return; }
  if (!root) build();
  const pics = root.querySelectorAll(".story-pic");
  const text = root.querySelector(".story-text");
  const skip = root.querySelector(".story-skip");
  const sound = root.querySelector(".story-sound");
  const ui = UI[lang] || UI.ru;
  skip.textContent = ui.skip;
  sound.setAttribute("aria-label", (TEXT[lang] || TEXT.ru).sound);
  root.querySelector(".story-next").textContent = ui.next;

  // Preload every picture of this cutscene.
  for (const s of slides) new Image().src = `story/${s.img}`;

  let index = -1;
  let front = 0;
  let timer = 0;
  let finished = false;

  function updateSound() {
    sound.textContent = muted ? "🔇" : "🔊";
    sound.setAttribute("aria-pressed", String(!muted));
  }

  function changeSound() {
    toggleMute();
    updateSound();
  }

  function show(i) {
    const s = slides[i];
    const words = s[lang] || s.ru;
    front = 1 - front;
    const pic = pics[front];
    const old = pics[1 - front];
    pic.className = "story-pic";
    pic.style.backgroundImage = `url("story/${s.img}")`;
    // Restart the slow pan/zoom animation.
    void pic.offsetWidth;
    pic.classList.add(`pan-${s.pan || "in"}`);
    pic.classList.add("on");
    old.classList.remove("on");
    text.classList.remove("on");
    setTimeout(() => { if (!finished && index === i) { text.textContent = words; text.classList.add("on"); } }, 350);
    clearTimeout(timer);
    // Long enough to read the line: about 4 s plus a little per character.
    timer = setTimeout(next, 4200 + words.length * 55);
  }

  function next() {
    if (finished) return;
    index += 1;
    if (index >= slides.length) return end();
    show(index);
  }

  function end() {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    window.removeEventListener("keydown", onKey, true);
    root.removeEventListener("pointerdown", onClick);
    skip.onclick = null;
    sound.onclick = null;
    root.classList.remove("open");
    setTimeout(() => {
      root.hidden = true;
      for (const p of pics) { p.classList.remove("on"); p.style.backgroundImage = ""; }
      text.textContent = "";
      onDone();
    }, FADE / 2);
  }

  function onKey(e) {
    // The cutscene owns the keyboard while it plays, so the game does not react.
    if (e.code === "Tab") return;
    e.stopImmediatePropagation();
    const confirm = e.code === "Space" || e.code === "Enter";
    if (confirm && (e.target === skip || e.target === sound) && !e.repeat) return;
    e.preventDefault();
    if (e.repeat) return;
    if (e.code === "Escape") end();
    else if (e.code === "KeyM") changeSound();
    else if (confirm || e.code === "ArrowRight") next();
  }

  function onClick(e) {
    if (e.target === skip || e.target === sound) return;
    next();
  }

  window.addEventListener("keydown", onKey, true);
  root.addEventListener("pointerdown", onClick);
  skip.onclick = end;
  sound.onclick = changeSound;
  updateSound();
  root.hidden = false;
  void root.offsetWidth;
  root.classList.add("open");
  next();
}
