// Each row-major group corresponds to a 3 × 3 WebP in public/menu.
const sheets = {
  south: [
    "Mysore Masala Dosa",
    "Chettinad Chicken",
    "Rava Upma",
    "Idli Sambar",
    "Medu Vada",
    "Masala Dosa",
    "Lemon Rice",
    "Aloo Paratha",
    "Chole Bhature",
  ],
  rice: [
    "Hyderabadi Chicken Biryani",
    "Egg Biryani",
    "Paneer Biryani",
    "Mutton Biryani",
    "Veg Dum Biryani",
    "Jeera Rice",
    "Butter Chicken",
    "Kadai Paneer",
    "Dal Makhani",
  ],
  street: [
    "Bhel Puri",
    "Dabeli",
    "Chicken Kathi Roll",
    "Pani Puri",
    "Pav Bhaji",
    "Vada Pav",
    "Fish Fry",
    "Prawn Curry",
    "Crab Masala",
  ],
  mains: [
    "Chilli Paneer",
    "Egg Fried Rice",
    "Kung Pao Chicken",
    "Schezwan Fried Rice",
    "Veg Hakka Noodles",
    "Veg Manchurian",
    "Paneer Butter Masala",
    "Rogan Josh",
    "Veg Thali",
  ],
  sweets: [
    "Grilled Chicken Bowl",
    "Millet Khichdi",
    "Paneer Tikka Salad",
    "Quinoa Salad",
    "Sprouts Chaat",
    "Chocolate Brownie",
    "Fruit Custard",
    "Gulab Jamun",
    "Peanut Chikki",
  ],
  specials: [
    "Rasmalai",
    "Mysore Masala Dosa",
    "Rava Upma",
    "Idli Sambar",
    "Medu Vada",
    "Masala Dosa",
    "Lemon Rice",
    "Chettinad Chicken",
    "Veg Thali (Coastal)",
  ],
};
const photos = new Map<string, Photo[]>();
for (const [sheet, names] of Object.entries(sheets)) {
  names.forEach((name, tile) => {
    photos.set(name, [...(photos.get(name) ?? []), { sheet, tile }]);
  });
}

export function withPhotos<T>(items: T[], nameOf: (item: T) => string) {
  const seen = new Map<string, number>();
  return items.map((item) => {
    const base = nameOf(item).replace(
      / \((Regular|Large|Special|Combo)\)$/,
      "",
    );
    const options = photos.get(base);
    const index = seen.get(base) ?? 0;
    seen.set(base, index + 1);
    return { item, photo: options?.[index % options.length] };
  });
}
export type Photo = { sheet: string; tile: number };
