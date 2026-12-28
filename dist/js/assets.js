/** Lightweight image preloader for Cozy Companion assets. */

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
