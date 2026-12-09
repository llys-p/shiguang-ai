export const ingredientCategories = [
  { id: 'vegetables', label: '蔬菜', ids: [1, 3, 7, 8, 9, 10, 12, 13, 14, 15, 16, 21, 23, 27, 29, 31, 32, 36, 38, 43, 50] },
  { id: 'staples', label: '主食和薯类', ids: [6, 11, 19, 20, 25, 26, 30, 35, 49, 52, 53, 55] },
  { id: 'protein', label: '蛋、豆、肉和海鲜', ids: [2, 4, 17, 18, 34, 37, 40] },
  { id: 'fungi', label: '菌菇和海藻', ids: [5, 22, 24, 28, 46, 47] },
  { id: 'dairy', label: '奶制品', ids: [48] },
  { id: 'seasonings', label: '调味', ids: [39, 41, 42, 44, 45, 51] },
  { id: 'other', label: '其他', ids: [33, 54] },
]

const categoryById = new Map(ingredientCategories.flatMap(group => group.ids.map(id => [id, group.id])))

export function groupIngredients(items) {
  return ingredientCategories.map(group => ({ id: group.id, label: group.label,
    items: items.filter(item => (categoryById.get(item.id) || 'other') === group.id) }))
    .filter(group => group.items.length)
}
