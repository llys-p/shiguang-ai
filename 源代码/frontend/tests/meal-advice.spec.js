const {test,expect}=require('@playwright/test')
const get=(p,k)=>p.evaluate(k=>JSON.parse(localStorage.getItem('sg.'+k))?.data,k)
async function seed(p,blocked=false) {
  await p.goto('/index.html#/pages/personal')
  await p.evaluate(blocked=>{
    const put=(key,data)=>localStorage.setItem('sg.'+key,JSON.stringify({type:'object',data}))
    const date=n=>{const d=new Date();d.setDate(d.getDate()-n);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
    const detail={dish:{id:1,title:'番茄炒蛋',intro:'家常',minutes:12},ingredients:[{id:1,name:'番茄',grams:300},{id:2,name:'鸡蛋',grams:200}],steps:['炒熟'],tools:[],servings:2}
    put('household',{stock:{},cooked:['original']})
    put('mealPlan',[{key:'original',date:date(1),meal:'dinner',detail}])
    put('leftovers',[{key:'original',title:detail.dish.title,date:date(0),amount:0.5}])
    put('actualMeals',[1,3,4].map(i=>({key:'ate'+i,date:date(i),meal:'lunch',dishId:1,title:'番茄炒蛋',servings:1,ingredients:detail.ingredients})))
    if(blocked)put('profile',{allergies:[2]})
  },blocked)
}
test('半份留餐确认后加入计划，不产生采购、扣库存或自动记吃',async({page:p})=>{
  await seed(p)
  await p.goto('/index.html#/pages/ai-meal?meal=lunch')
  await p.locator('.saved-meal .small').click()
  await p.locator('.uni-modal__btn_primary').click()
  await expect(p.locator('.entry').getByText('留餐 0.5 份')).toBeVisible()
  expect((await get(p,'actualMeals')).length).toBe(3)
  await expect(p.locator('.entry [aria-label="已做并扣库存"]')).toHaveCount(0)
  await p.getByText('查看本周食材需求与采购清单').click()
  await expect(p.locator('#pantry-shop')).toContainText('冰箱食材够用')
  await p.goto('/index.html#/pages/plan')
  await p.locator('.entry [aria-label="记录已吃"]').click()
  await p.locator('uni-modal input, uni-modal textarea').first().fill('0.5')
  await p.locator('.uni-modal__btn_primary').click()
  await expect(p.locator('.entry .done').last()).toHaveText('已吃')
  expect((await get(p,'actualMeals')).at(-1).nutritionFood.portion).toBe(0.5)
  expect((await get(p,'household')).stock).toEqual({})
  await p.goto('/index.html#/pages/home')
  await expect(p.getByText('今日身体状态')).toBeVisible()
  await expect(p.locator('.saved-meal')).toHaveCount(0)
})
test('工作台将常吃和留餐传到真实接口并展示选择卡', async({page:p})=>{
  await seed(p)
  await p.goto('/index.html#/pages/ai-workbench')
  const answer=p.waitForResponse(r=>r.url().endsWith('/api/ai/workbench'))
  await p.locator('.input textarea:visible').fill('下一餐吃什么？')
  await p.locator('.send').click()
  const r=await answer
  expect(r.status()).toBe(200)
  const c=r.request().postDataJSON().context
  expect(c.likedIngredients).toEqual(expect.arrayContaining([1,2]))
  expect(c.memories.some(m=>m.source==='leftover')).toBeTruthy()
  await expect(p.locator('.conversation .saved-meal')).toContainText('番茄炒蛋')
})
test('过敏限制优先，暂停学习后不推断常吃食材',async({page:p})=>{
  await seed(p,true)
  await p.goto('/index.html#/pages/home')
  await expect(p.getByText('今日身体状态')).toBeVisible()
  await expect(p.locator('.saved-meal')).toHaveCount(0)
  await p.goto('/index.html#/pages/ai-memory')
  await expect(p.getByText('可能爱吃：番茄',{exact:true})).toBeVisible()
  await p.getByText('暂停学习').click()
  await p.reload()
  await expect(p.getByText('开启学习')).toBeVisible()
  await expect(p.getByText(/可能爱吃/)).toHaveCount(0)
})
test('连续添加鸡蛋，反馈和保存的数量一致',async({page:p})=>{
  await p.goto('/index.html#/pages/pantry')
  await p.locator('.shelf-link').filter({hasText:'添加食材'}).click()
  const egg=p.locator('.quick-list .chip').filter({hasText:'鸡蛋'})
  for(let i=1;i<=3;i++){
    await egg.click()
    await expect(p.locator('.stock-receipt')).toContainText('鸡蛋 +1个 · 现有约'+i+'个')
    await expect(egg).toContainText('已有约'+i+'个')
  }
  expect((await get(p,'household')).stock[2]).toBe(150)
})
test('改口后按最新反馈重新计算，切换角色不继承口味和留餐',async({page:p})=>{
  await seed(p)
  await p.goto('/index.html#/pages/detail?id=1')
  await p.getByText('喜欢这道菜',{exact:true}).click()
  await p.getByText('不喜欢，少推荐类似',{exact:true}).click()
  await p.goto('/index.html#/pages/ai-memory')
  await expect(p.getByText('不喜欢：番茄炒蛋',{exact:true})).toBeVisible()
  await expect(p.getByText(/可能爱吃/)).toHaveCount(0)
  await p.evaluate(()=>localStorage.setItem('sg.roles',JSON.stringify({type:'object',data:{activeId:'next',items:[{id:'next',name:'另一个人',avatar:'🌿',budget:'',habits:'',note:''}]}})))
  await p.reload()
  await expect(p.getByText(/只记住当前角色「另一个人」/)).toBeVisible()
  await expect(p.getByText(/番茄炒蛋/)).toHaveCount(0)
  await p.goto('/index.html#/pages/home')
  await expect(p.getByText('今日身体状态')).toBeVisible()
  await expect(p.locator('.saved-meal')).toHaveCount(0)
})
test('手记饮食按不同日期汇总，单日重复不加权',async({page:p})=>{
  await seed(p)
  await p.evaluate(()=>{
    const days={}
    for(const n of [0,1]){
      const d=new Date()
      d.setDate(d.getDate()-n)
      const date=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
      days[date]={physical:null,foods:['a','b'].map(key=>({key,meal:'lunch',group:'FRUIT',name:'苹果',grams:100}))}
    }
    localStorage.setItem('sg.wellness',JSON.stringify({type:'object',data:{days,goal:null}}))
  })
  await p.goto('/index.html#/pages/ai-memory')
  await expect(p.getByText(/苹果（2天）/)).toBeVisible()
})
