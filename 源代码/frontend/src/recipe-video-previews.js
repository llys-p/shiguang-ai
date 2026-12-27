// H5 video is bundled under static/web, which uni-app omits from MP builds.
// Mini-program users see the storyboard until an approved HTTPS video host exists.
// Keep the title check so a renamed/custom recipe cannot inherit this video.
const previews = {
  22: {
    title: '白萝卜丝清汤',
    h5Src: '/static/web/recipe-videos/22.mp4',
    frames: [
      { start: 0, tip: '先切薄片，再叠起来切成细丝。粗细尽量一致，下锅后才会一起煮软。', label: '切配萝卜', src: '/static/recipe-video-frames/22-01-first-frame.jpg' },
      { start: 5, tip: '把萝卜丝拨进冷水里，用勺背轻轻推开粘在一起的细丝。', label: '冷水下锅', src: '/static/recipe-video-frames/22-02-cold-water.jpg' },
      { start: 12, tip: '挑一根较粗的萝卜丝试试，能弯下来、中心透亮，就可以准备出锅了。', label: '煮至软透', src: '/static/recipe-video-frames/22-03-gentle-simmer.jpg' },
      { start: 21, tip: '先盛萝卜丝，再添清汤。尝过汤的咸淡，再决定要不要补盐。', label: '盛出成品', src: '/static/recipe-video-frames/22-04-served.jpg' },
    ],
  },
}

export function recipeVideoPreview(id, title) {
  const preview = previews[Number(id)]
  return preview?.title === title ? preview : null
}
