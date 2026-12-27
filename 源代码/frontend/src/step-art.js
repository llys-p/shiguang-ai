export function stepArt(label) {
  const kind = /炒|爆香|下锅|回锅|看火候|下蛋|炝|煸/.test(label) ? 'wok'
    : /备虾|切|拆|修|去皮|改刀|配料|备料|备葱|备洋|备肉|备虾|择|分小|撕|叠|平面/.test(label) ? 'cut'
    : /入锅|汤|煮|焖|蒸|炖|盖|水|焯|撇|烫|捞|洗|炖盅/.test(label) ? 'pot'
    : /搅|蛋液|打蛋|调|拌|裹|铺|汁|淋|勾|酱|挂|酒/.test(label) ? 'mix'
    : /装|盘|盛|收尾|成品|成菜|配饭|配蛋|起锅/.test(label) ? 'serve' : 'wok'
  return '/static/tutorial/' + kind + '.svg'
}
