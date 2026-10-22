// Image helpers. All photography is served from the Unsplash CDN (free licence).
// Each id below was checked by eye against the product it illustrates.

export const unsplash = (id, w = 1200, h) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}${h ? `&h=${h}` : ''}&q=80`

// Named photo ids, grouped by what they show.
export const PHOTOS = {
  // Campaign / editorial
  heroStreet: 'photo-1532332248682-206cc786359f', // man in oversized grey jacket, white wall
  heroBack: 'photo-1722625957003-4f1f1f6942e3', // back view, oversized jacket + denim, white wall
  bwCapTee: 'photo-1635650804263-1a1941e14df5', // B&W, oversized white tee + cap
  bwHood: 'photo-1508216310976-c518daae0cdc', // hood, white wall
  sculptBlack: 'photo-1603189343302-e603f7add05a', // black sculptural sleeves on white
  bwTailoring: 'photo-1613915617430-8ab0fd7c6baf', // B&W blazer + trousers
  beigeCoatWoman: 'photo-1668952135120-7d997b1b3778', // long beige coat
  blackTopGrey: 'photo-1645996830718-127f7e4f74fc', // black top, grey trousers
  bridgeKnitCap: 'photo-1612029938221-a01e8c947edb', // grey jacket, knit cap
  duoEditorial: 'photo-1643646018270-3e47f410521a', // two models, white studio
  whiteSuitBW: 'photo-1659522761084-79196b64abe4', // B&W white look
  trenchWoman: 'photo-1633821879282-0c4e91f96232', // beige trench, warm wall
  blackTechwear: 'photo-1761064921803-d5c538da717a', // black technical jacket
  oliveJacketWoman: 'photo-1544022613-e87ca75a784a', // olive jacket, denim
  greyHoodie: 'photo-1556821840-3a63f95609a7', // grey hoodie

  // Tees
  blackTeeModel: 'photo-1502389614483-e475fc34407e',
  blackTeeStreet: 'photo-1726140872004-850c80900ae3',
  blackTeeBack: 'photo-1611903331415-3128a335fc05',
  blackTeeHanging: 'photo-1610502778270-c5c6f4c7d575',
  blackLongSleeve: 'photo-1618354691551-44de113f0164',
  whiteTeeHanger: 'photo-1778671394516-8270eac13c42',
  whiteTeeModel: 'photo-1521572163474-6864f9cf17ab',
  whiteTeeModel2: 'photo-1661181475147-bbd20ef65781',

  // Bottoms
  beigeCargoTeal: 'photo-1681483570508-e88d43762d7e',
  beigeCargoWoman: 'photo-1718431672925-5ed7773cce80',
  beigeCargoDetail: 'photo-1699970219211-d078d26f93c0',
  brownTrousersRoad: 'photo-1617747935924-9c8b5daccb09',
  oliveCargoMan: 'photo-1625622885449-eb5f44a84794',
  oliveCargoWalk: 'photo-1545272957-4a9a90740ce1',
  oliveCargoDetail: 'photo-1548883354-7622d03aca27',
  charcoalWideJeans: 'photo-1742980511651-b845fa826f33',
  charcoalJeansFolded: 'photo-1718252540558-7b383b52642e',
  blackJeansFlat: 'photo-1718252540511-e958742e4165',
  blackJeansWhite: 'photo-1718252540617-6ecda2b56b57',
  lightDenimModel: 'photo-1683126257977-5142e52acc7e',
  lightDenimHanger: 'photo-1602293589930-45aad59ba3ab',
  lightDenimLegs: 'photo-1629045246540-16a761db8b35',

  // Shirts
  whiteOxfordModel: 'photo-1612541122840-bf7071c968a2',
  whiteOxfordCollar: 'photo-1603252109612-24fa03d145c8',
  navyOvershirt: 'photo-1740711152088-88a009e877bb',
  creamLinen: 'photo-1713881587420-113c1c43e28a',
  paleBlueLinen: 'photo-1713881842156-3d9ef36418cc',

  // Outerwear
  denimJacket: 'photo-1611312449408-fcece27cdbb7',
  denimJacketModel: 'photo-1555583743-991174c11425',
  navyZipJacket: 'photo-1624548140129-74786c5f1279',
  rustBomber: 'photo-1591047139829-d91aecb6caea',
  leatherJacket: 'photo-1602525582399-7ef5f604ff7e',
  greenUtility: 'photo-1594587639708-095eb3778067',
  camelCoatMan: 'photo-1619603364904-c0498317e145',

  // Knitwear
  brownKnitHanger: 'photo-1773747310662-e7cc9e681226',
  rustKnitFlat: 'photo-1773747203295-dc002c421c33',
  oatmealKnit: 'photo-1631541909061-71e349d1f203',
  knitStack: 'photo-1601379327928-bedfaf9da2d0',
  greyCardigan: 'photo-1579206464424-7e43a81cadc1',

  // Shoes
  blackBoot: 'photo-1605732440685-d0654d81aa30',
  tanBoots: 'photo-1605733160314-4fc7dac4bb16',
  brownWorkBoots: 'photo-1608256246200-53e635b5b65f',

  // Accessories
  canvasTote: 'photo-1574365569389-a10d488ca3fb',
  juteTote: 'photo-1544816155-12df9643f363',
  blackTote: 'photo-1578237493287-8d4d2b03591a',
  whiteCap: 'photo-1691256676359-20e5c6d4bc92',
  greyCap: 'photo-1521369909029-2afed882baee',
}

export const img = (key, w, h) => unsplash(PHOTOS[key] ?? key, w, h)

// Library offered to brand owners when they add a product without uploading.
export const DEMO_IMAGE_LIBRARY = [
  { key: 'blackTeeHanging', label: 'Black tee' },
  { key: 'whiteTeeHanger', label: 'White tee' },
  { key: 'blackLongSleeve', label: 'Long sleeve' },
  { key: 'creamLinen', label: 'Linen shirt' },
  { key: 'paleBlueLinen', label: 'Blue shirt' },
  { key: 'navyZipJacket', label: 'Zip jacket' },
  { key: 'rustBomber', label: 'Bomber' },
  { key: 'greenUtility', label: 'Utility jacket' },
  { key: 'brownKnitHanger', label: 'Knit' },
  { key: 'blackJeansWhite', label: 'Black jeans' },
  { key: 'lightDenimHanger', label: 'Light denim' },
  { key: 'blackBoot', label: 'Boot' },
  { key: 'canvasTote', label: 'Tote' },
  { key: 'whiteCap', label: 'Cap' },
]

// Resolves a product image source: a PHOTOS key, a full URL, or an uploaded data URL.
export const resolveImage = (src, w = 1200, h) => {
  if (!src) return ''
  // Stored Unsplash URLs (from the database) are re-sized to the width this slot needs
  if (src.startsWith('https://images.unsplash.com/')) return unsplash(src.split('?')[0].replace('https://images.unsplash.com/', ''), w, h)
  if (src.startsWith('data:') || src.startsWith('http') || src.startsWith('/')) return src
  return img(src, w, h)
}
