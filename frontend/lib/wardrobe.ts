// Wardrobe (/wardrobe on the backend): the clothing catalogue and the user's own wardrobe.
import { api } from "@/lib/api";

export interface Colour {
  name: string;
  hex: string;
}

export interface CatalogueProduct {
  product_id: number;
  brand: string;
  name: string;
  category: string;
  product_type: string | null;
  buy_link: string | null;
  colours: Colour[];
}

export interface WardrobeItem {
  item_id: number;
  product_id: number | null; // null for the user's own pieces
  name: string;
  category: string;
  colour_name: string | null;
  colour_hex: string;
  added_at: string;
}

// From the catalogue: product_id + colour. Own piece: name + category + colour.
export type NewWardrobeItem =
  | { product_id: number; colour_name: string; colour_hex: string }
  | { name: string; category: string; colour_name?: string; colour_hex: string };

export const wardrobeApi = {
  categories: () => api<string[]>("/wardrobe/categories", { auth: true }),
  catalogue: (category?: string) =>
    api<CatalogueProduct[]>(
      `/wardrobe/catalogue${category ? `?category=${encodeURIComponent(category)}` : ""}`,
      { auth: true }
    ),
  list: () => api<WardrobeItem[]>("/wardrobe", { auth: true }),
  add: (item: NewWardrobeItem) => api<WardrobeItem>("/wardrobe", { body: item, auth: true }),
  remove: (itemId: number) => api<unknown>(`/wardrobe/${itemId}`, { method: "DELETE", auth: true }),
};
