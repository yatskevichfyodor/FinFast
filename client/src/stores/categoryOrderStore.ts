import type { Category } from "@/types/category";
import { useCategoryStore, useExpenseStore } from ".";
import type { Expense } from "@/types/expense";
import { createUserEntryStorage } from "@/utils/localStorage";

export type CategoryOrderStore = ReturnType<typeof createCategoryOrderStore>;

const CATEGORY_ORDER_STORAGE_KEY = "finfast-category-order";
const CATEGORY_ORDER_REFRESH_INTERVAL_MS = 24 * 60 * 60 * 1000;

export interface StoredCategoryOrder {
  categoryIds: string[];
  updatedAt: number;
}

function calculatePopularCategoryIdsOrder(
  expenses: Expense[],
  availableCategories: Category[],
): string[] {
  const categoryCounts = new Map<string, number>();

  for (const expense of expenses) {
    if (expense.deletedAt) continue;

    const effectiveCategoryId =
      expense.customCategoryId ?? expense.categoryId;
    if (!effectiveCategoryId) continue;

    categoryCounts.set(
      effectiveCategoryId,
      (categoryCounts.get(effectiveCategoryId) ?? 0) + 1,
    );
  }

  const defaultOrder = new Map(
    availableCategories.map((category, index) => [category.id, index]),
  );

  return [...availableCategories]
    .sort((a, b) => {
      const countDifference =
        (categoryCounts.get(b.id) ?? 0) -
        (categoryCounts.get(a.id) ?? 0);
      if (countDifference !== 0) return countDifference;

      return (defaultOrder.get(a.id) ?? 0) -
        (defaultOrder.get(b.id) ?? 0);
    })
    .map((category) => category.id);
}

export function createCategoryOrderStore(userId: string) {
  const expenseStore = useExpenseStore().value!;
  const categoryStore = useCategoryStore().value!;
  const categoryOrderStorage = createUserEntryStorage<string>(
    CATEGORY_ORDER_STORAGE_KEY,
    userId,
  );

  function getCategoryOrder(): string[] {
    const storedCategoryOrder = readCategoryOrderFromStorage();

    if (
      !storedCategoryOrder ||
      Date.now() - storedCategoryOrder.updatedAt >=
        CATEGORY_ORDER_REFRESH_INTERVAL_MS
    ) {
      const categoryIds = calculatePopularCategoryIdsOrder(
        expenseStore.expenses,
        categoryStore.availableCategories,
      );

      saveCategoryOrderToStorage({
        categoryIds,
        updatedAt: Date.now(),
      });

      return categoryIds;
    }

    return storedCategoryOrder.categoryIds;
  }

  function readCategoryOrderFromStorage(): StoredCategoryOrder | null {
    try {
      const rawValue = categoryOrderStorage.get();
      if (!rawValue) return null;

      const parsedValue = JSON.parse(rawValue) as StoredCategoryOrder | null;
      if (
        !parsedValue ||
        !Array.isArray(parsedValue.categoryIds) ||
        typeof parsedValue.updatedAt !== "number"
      ) {
        return null;
      }

      return parsedValue;
    } catch (error) {
      console.warn("Failed to read category order from localStorage", error);
      return null;
    }
  }

  function saveCategoryOrderToStorage(categoryOrder: StoredCategoryOrder) {
    try {
      categoryOrderStorage.save(JSON.stringify(categoryOrder));
    } catch (error) {
      console.warn("Failed to save category order to localStorage", error);
    }
  }

  return {
    getCategoryOrder,
  };
}
