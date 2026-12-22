import type { Category, CategoryKind } from '@/types/finance'

/**
 * The full category list as it will read back once `orderedIds` is saved for one
 * kind. Matches Dexie's `orderBy('sortOrder')`, which breaks ties by id.
 */
export function withKindOrder(
  categories: ReadonlyArray<Category>,
  kind: CategoryKind,
  orderedIds: ReadonlyArray<string>,
): Category[] {
  const position = new Map(orderedIds.map((id, index) => [id, index]))
  return categories
    .map((category) =>
      category.kind === kind ? { ...category, sortOrder: position.get(category.id) ?? category.sortOrder } : category,
    )
    .sort((a, b) => a.sortOrder - b.sortOrder || (a.id < b.id ? -1 : 1))
}
