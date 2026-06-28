import { apiRequest } from "@/config/api";
import type { ProductCard } from "@/types";

export type ProductSearchIntent = "fungicide" | "insecticide" | "herbicide" | "fertilizer";

export async function searchProductCards(query: string, limit = 4, intent?: ProductSearchIntent) {
  const params = new URLSearchParams({
    q: query,
    limit: String(limit),
  });
  if (intent) params.set("intent", intent);
  return apiRequest<ProductCard[]>(`/content/products/search?${params.toString()}`);
}
