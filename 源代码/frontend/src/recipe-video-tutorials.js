// Independent video references for selected built-in recipes. These are not
// the sources of the project's ingredients, quantities, steps, or calories.
const videos = {
  28: {
    title: '紫菜蛋花汤视频教程',
    author: '超子美食',
    url: 'https://www.bilibili.com/video/BV1ct4y1H7sh/',
  },
  30: {
    title: '酸辣土豆丝视频教程',
    author: '美食强',
    url: 'https://www.bilibili.com/video/BV16Z4y1r7MT/',
  },
}

export function recipeVideoTutorial(id) {
  return videos[id] || null
}
