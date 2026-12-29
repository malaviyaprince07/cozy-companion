/** Lightweight image preloader for Cozy Companion & Little Life PNG character assets. */

const IMAGE_MANIFEST = {
  pets: "assets/pets.png",
  house: "assets/house.png",
  houseSleepDog: "assets/house_sleep_dog.png",
  houseSleepCat: "assets/house_sleep_cat.png",
  couch: "assets/couch.png",
  lampOff: "assets/lamp_off.png",
  lampOn: "assets/lamp_on.png",
  bowlFood: "assets/bowl_food.png",
  bowlWater: "assets/bowl_water.png",
  toyBone: "assets/toy_bone.png",
  toyBall: "assets/toy_ball.png",
  toyBear: "assets/toy_bear.png",
  heart: "assets/heart.png",
  zzz: "assets/zzz.png",

  // Little Life — Buddy (dog) PNG sprites
  buddy_idle_0: "assets/little_life/buddy/idle_0.png",
  buddy_idle_1: "assets/little_life/buddy/idle_1.png",
  buddy_idle_2: "assets/little_life/buddy/idle_2.png",
  buddy_idle_3: "assets/little_life/buddy/idle_3.png",
  buddy_walk_0: "assets/little_life/buddy/walk_0.png",
  buddy_walk_1: "assets/little_life/buddy/walk_1.png",
  buddy_walk_2: "assets/little_life/buddy/walk_2.png",
  buddy_walk_3: "assets/little_life/buddy/walk_3.png",
  buddy_run_0: "assets/little_life/buddy/run_0.png",
  buddy_run_1: "assets/little_life/buddy/run_1.png",
  buddy_run_2: "assets/little_life/buddy/run_2.png",
  buddy_play_0: "assets/little_life/buddy/play_0.png",
  buddy_play_1: "assets/little_life/buddy/play_1.png",
  buddy_play_2: "assets/little_life/buddy/play_2.png",
  buddy_sleep: "assets/little_life/buddy/sleep.png",
  buddy_eat_0: "assets/little_life/buddy/eat_0.png",
  buddy_eat_1: "assets/little_life/buddy/eat_1.png",
  buddy_drink_0: "assets/little_life/buddy/drink_0.png",
  buddy_drink_1: "assets/little_life/buddy/drink_1.png",
  buddy_sit_look: "assets/little_life/buddy/sit_look.png",
  buddy_happy: "assets/little_life/buddy/happy.png",
  buddy_react: "assets/little_life/buddy/react.png",
  buddy_sad: "assets/little_life/buddy/sad.png",
  buddy_alert: "assets/little_life/buddy/alert.png",
  buddy_bark: "assets/little_life/buddy/bark.png",
  buddy_affection: "assets/little_life/buddy/affection.png",

  // Little Life — Miso (cat) PNG sprites (48x36 nearest-neighbor pixel art)
  miso_idle: "assets/little_life/cat_idle.png",
  miso_sleep: "assets/little_life/cat_sleep.png",
};

function loadOne(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function loadAssets() {
  const entries = await Promise.all(
    Object.entries(IMAGE_MANIFEST).map(async ([key, src]) => [key, await loadOne(src)])
  );
  return Object.fromEntries(entries);
}
