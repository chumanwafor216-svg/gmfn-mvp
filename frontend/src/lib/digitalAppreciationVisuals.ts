import roseImageUrl from "../assets/digital-appreciation/gift-rose.png";
import yamImageUrl from "../assets/digital-appreciation/gift-yam.png";
import calabashImageUrl from "../assets/digital-appreciation/gift-calabash.png";
import heartImageUrl from "../assets/digital-appreciation/gift-heart.png";
import palmWineImageUrl from "../assets/digital-appreciation/gift-palm-wine.png";
import celebrationCakeImageUrl from "../assets/digital-appreciation/gift-celebration-cake.png";
import africanWrapperImageUrl from "../assets/digital-appreciation/gift-african-wrapper.png";
import wineBottleImageUrl from "../assets/digital-appreciation/gift-wine-bottle.png";
import goatImageUrl from "../assets/digital-appreciation/gift-goat.png";
import fruitBasketImageUrl from "../assets/digital-appreciation/gift-fruit-basket.png";
import drinksCrateImageUrl from "../assets/digital-appreciation/gift-drinks-crate.png";
import roseGoldImageUrl from "../assets/digital-appreciation/gift-rose-gold.png";
import cattleImageUrl from "../assets/digital-appreciation/gift-cattle.png";
import horseImageUrl from "../assets/digital-appreciation/gift-horse.png";
import crownImageUrl from "../assets/digital-appreciation/gift-crown.png";
import goldenTrophyImageUrl from "../assets/digital-appreciation/gift-golden-trophy.png";
import houseImageUrl from "../assets/digital-appreciation/gift-house.png";
import diamondImageUrl from "../assets/digital-appreciation/gift-diamond.png";
import lionImageUrl from "../assets/digital-appreciation/gift-lion.png";
import elephantImageUrl from "../assets/digital-appreciation/gift-elephant.png";

export const DIGITAL_APPRECIATION_IMAGE_URLS: Record<string, string> = {
  rose: roseImageUrl,
  yam: yamImageUrl,
  calabash: calabashImageUrl,
  heart: heartImageUrl,
  palm_wine: palmWineImageUrl,
  celebration_cake: celebrationCakeImageUrl,
  african_wrapper: africanWrapperImageUrl,
  wine_bottle: wineBottleImageUrl,
  goat: goatImageUrl,
  fruit_basket: fruitBasketImageUrl,
  drinks_crate: drinksCrateImageUrl,
  rose_gold: roseGoldImageUrl,
  cattle: cattleImageUrl,
  horse: horseImageUrl,
  crown: crownImageUrl,
  golden_trophy: goldenTrophyImageUrl,
  house: houseImageUrl,
  diamond: diamondImageUrl,
  lion: lionImageUrl,
  elephant: elephantImageUrl,
};

export function digitalAppreciationImage(code: string): string | null {
  return DIGITAL_APPRECIATION_IMAGE_URLS[code] || null;
}
