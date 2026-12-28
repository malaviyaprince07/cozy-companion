/** First-launch door & adoption basket flow. */

import { CONFIG } from "./config.js";
import { createAudio } from "./audio.js";

const tauriCore = window.__TAURI__?.core || null;
const audio = createAudio(() => false);

const doorScene = document.getElementById("door-scene");
const basketScene = document.getElementById("basket-scene");
const doorBtn = document.getElementById("door-btn");
const nameInput = document.getElementById("pet-name");
const bringBtn = document.getElementById("bring-btn");
const choices = [...document.querySelectorAll(".choice")];

let selectedType = "dog";

doorBtn.addEventListener("click", () => {
  audio.doorCreak();
  doorScene.classList.add("hidden");
  basketScene.classList.remove("hidden");
  nameInput.focus();
});

choices.forEach((btn) => {
  btn.addEventListener("click", () => {
    selectedType = btn.dataset.type === "cat" ? "cat" : "dog";
    choices.forEach((c) => c.classList.toggle("selected", c === btn));
    if (
      !nameInput.value.trim() ||
      nameInput.value === CONFIG.defaults.dogName ||
      nameInput.value === CONFIG.defaults.catName
    ) {
      nameInput.value =
        selectedType === "cat" ? CONFIG.defaults.catName : CONFIG.defaults.dogName;
    }
  });
});

bringBtn.addEventListener("click", async () => {
  const defaultName =
    selectedType === "cat" ? CONFIG.defaults.catName : CONFIG.defaults.dogName;
  const name =
    nameInput.value.trim().slice(0, CONFIG.defaults.maxNameLen) || defaultName;
  const profile = { pet_type: selectedType, name, affection: 0 };
  audio.happyChirp(selectedType);

  if (tauriCore?.invoke) {
    await tauriCore.invoke("adopt_pet", { profile });
  } else {
    // Browser preview fallback
    window.location.href = "index.html";
  }
});
