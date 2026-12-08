// Local storyboard previews are shown until a real video is supplied.
// Keep the title check so a renamed/custom recipe cannot inherit this video.
const previews = {
  22: {
    title: '白萝卜丝清汤',
    // Set this to a direct HTTPS MP4 URL after the finished video is hosted.
    // A platform page URL (Bilibili, Douyin, etc.) is not a playable video src.
    src: '',
    frames: [
      { label: '切配萝卜', src: '/static/recipe-video-frames/22-01-first-frame.jpg' },
      { label: '冷水下锅', src: '/static/recipe-video-frames/22-02-cold-water.jpg' },
      { label: '煮至软透', src: '/static/recipe-video-frames/22-03-gentle-simmer.jpg' },
      { label: '盛出成品', src: '/static/recipe-video-frames/22-04-served.jpg' },
    ],
  },
}

export function recipeVideoPreview(id, title) {
  const preview = previews[Number(id)]
  return preview?.title === title ? preview : null
}
