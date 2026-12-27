import annotated from './creator-recipes.json'
import originals from './creator-originals.json'

// Original videos share the dish guide, never another author's chapter timestamps.
export default annotated.map(recipe => ({
  ...recipe,
  videos: recipe.videos.concat((originals[recipe.id] || []).map(video => ({ ...video, originalOnly: true })))
}))
