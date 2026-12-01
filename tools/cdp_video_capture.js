// CDP 驱动：本地模拟数据走查 App 全功能，逐场景截图（绝不连真实云端）
const fs = require('fs');
const path = require('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const OUT = 'C:\\Users\\zhengkaiyu01\\Downloads\\video\\frames';
fs.mkdirSync(OUT, { recursive: true });

const SCENES = [
  { id: '01', name: '封面·日历总览', js: `state.tab='add'; state.ledgerId='main'; render(); 'ok'` },
  { id: '02', name: '记一笔表单', js: `openForm(null); state.form.amount='50/2'; state.form.categoryId=(state.categories.find(c=>c.name==='干饭')||{}).id; state.form.note='和朋友搓一顿'; render(); 'ok'` },
  { id: '03', name: '拍照识别候选', js: `showRecognizeResult('星巴克咖啡 -¥35.00\\n微信支付\\n11月28日 14:05\\n蜜雪冰城 8.00元\\n11-28 09:12\\n瑞幸生椰拿铁 19.90\\n11-27 10:30'); 'ok'` },
  { id: '04', name: '明细·搜索全时段', js: `state.showForm=false; state.tab='list'; state.ledgerId='main'; state.search='奶茶'; state.searchAll=true; reload(); 'ok'` },
  { id: '05', name: '统计·月份饼图', js: `state.search=''; state.searchAll=false; state.tab='stats'; state.statsMode='month'; render(); 'ok'` },
  { id: '06', name: '统计·年度总结', js: `state.statsMode='year'; render(); 'ok'` },
  { id: '07', name: '共享·双人时间轴', js: `state.tab='share'; render(); 'ok'` },
  { id: '08', name: '旅游分组', js: `state.tab='list'; state.ledgerId='virtual-travels'; render(); 'ok'` },
  { id: '09', name: '奶茶品牌账条', js: `state.ledgerId='grp-nc1'; state.gameSel=null; render(); 'ok'` },
  { id: '10', name: '游戏账条下钻', js: `state.ledgerId='virtual-games'; state.gameSel='蛋仔派对'; render(); 'ok'` },
  { id: '11', name: '设置·周期与备份', js: `state.tab='set'; render(); 'ok'` },
  { id: '12', name: '结尾·主账本', js: `state.tab='add'; state.ledgerId='main'; render(); 'ok'` },
];

async function main() {
  let tab;
  for (let i = 0; i < 20; i++) {
    try {
      const res = await fetch('http://127.0.0.1:9225/json/new?' + encodeURIComponent('about:blank'), { method: 'PUT' });
      if (res.ok) { tab = await res.json(); break; }
    } catch (e) {}
    await sleep(500);
  }
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  const send = (method, params) => new Promise((resolve, reject) => {
    const mid = ++id;
    pending.set(mid, { resolve, reject });
    ws.send(JSON.stringify({ id: mid, method, params: params || {} }));
  });
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? p.reject(new Error(JSON.stringify(msg.error))) : p.resolve(msg.result);
    }
  };
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 400, height: 860, deviceScaleFactor: 2, mobile: true });
  const evalJs = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) console.log('  JS异常:', (r.exceptionDetails.exception || {}).description || '');
    return r.result && r.result.value;
  };

  await send('Page.navigate', { url: 'http://127.0.0.1:8899/index.html' });
  await sleep(3500);

  // 注入模拟数据（无 Token，永不触网同步）+ 假 fetch 供共享页
  const seed = await evalJs(`(function(){
    const now = Date.now(); const DAY = 86400000;
    const cats = [
      {id:'c-jf',name:'干饭',type:'expense',icon:'🍚'},{id:'c-jt',name:'交通',type:'expense',icon:'🚌'},
      {id:'c-nc',name:'奶茶',type:'expense',icon:'🧋'},{id:'c-yx',name:'游戏',type:'expense',icon:'🎮'},
      {id:'c-yl',name:'娱乐',type:'expense',icon:'🎡'},{id:'c-yd',name:'用的',type:'expense',icon:'🧺'},
      {id:'c-jk',name:'健康',type:'expense',icon:'💊'},{id:'c-gz',name:'工资',type:'income',icon:'💼'}
    ].map((c,i)=>Object.assign({},c,{updatedAt:now,deleted:false}));
    const brands=['蜜雪冰城','瑞幸','喜茶','茶百道','古茗','沪上阿姨'];
    const games=['蛋仔派对','王者荣耀','原神'];
    const recs=[]; let n=0;
    function push(date,catId,amt,note,extra){
      const c=cats.find(x=>x.id===catId);
      recs.push(Object.assign({id:'m'+(n++),ledgerId:'main',type:c.type,amount:amt,catId:c.id,catName:c.name,catIcon:c.icon,date,note:note||'',updatedAt:now-DAY*300+ n,deleted:false},extra||{}));
    }
    const d=new Date(2024,0,15);
    while(d<=new Date(2026,11,1)){
      const ds=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
      const r=Math.random;
      if(r()<0.8) push(ds,'c-jf',Math.round(20+r()*120)*100,['和朋友搓一顿','食堂午饭','外卖','火锅局'][Math.floor(r()*4)]);
      if(r()<0.35) push(ds,'c-jt',Math.round(4+r()*30)*100,'地铁');
      if(r()<0.3) push(ds,'c-nc',Math.round(8+r()*30)*100,brands[Math.floor(r()*brands.length)]);
      if(r()<0.18) push(ds,'c-yx',Math.round(15+r()*200)*100,games[Math.floor(r()*games.length)]);
      if(r()<0.15) push(ds,'c-yl',Math.round(20+r()*150)*100,'周末玩乐');
      if(r()<0.12) push(ds,'c-yd',Math.round(10+r()*300)*100,'日用');
      if(d.getDate()===10) push(ds,'c-gz',Math.round(8000+r()*2000)*100,'工资');
      d.setDate(d.getDate()+1);
    }
    // 上海之旅 2023-06
    const shItems=[['2023-06-15','c-jf',8500,'干饭'],['2023-06-16','c-yl',57029,'玩乐购物'],['2023-06-17','c-yd',78180,'帽子包包徽章'],['2023-06-18','c-yl',17345,'电影彩票贴纸'],['2023-06-19','c-jf',38030,'吃饭夹娃娃'],['2023-06-20','c-yl',33630,'盲盒豫园巧克力博物馆']];
    shItems.forEach((it,i)=>{ const c=cats.find(x=>x.id===it[1]); recs.push({id:'sh'+i,ledgerId:'main',tripId:'imp-sh23',type:'expense',amount:it[2],catId:c.id,catName:c.name,catIcon:c.icon,date:it[0],note:it[3],updatedAt:now-DAY*900+i,deleted:false}); });
    const ledgers=[
      {id:'main',name:'主账本',icon:'💼',updatedAt:now,createdAt:now-DAY*1000,deleted:false},
      {id:'virtual-travels',name:'旅游',icon:'🧳',builtin:true,ord:0,updatedAt:now,createdAt:now-DAY*1000,deleted:false},
      {id:'virtual-offline',name:'线下',icon:'🌟',builtin:true,ord:1,updatedAt:now,createdAt:now-DAY*1000,deleted:false},
      {id:'virtual-others',name:'其他',icon:'📁',builtin:true,ord:2,updatedAt:now,createdAt:now-DAY*1000,deleted:false},
      {id:'virtual-games',name:'游戏',icon:'🎮',builtin:true,ord:3,updatedAt:now,createdAt:now-DAY*1000,deleted:false},
      {id:'imp-sh23',name:'上海',icon:'🌃',group:'travel',whoIds:['p1'],updatedAt:now,createdAt:new Date(2023,5,15).getTime(),deleted:false},
      {id:'imp-kr25',name:'韩国',icon:'🇰🇷',group:'travel',whoIds:['p1','p2'],updatedAt:now,createdAt:new Date(2025,4,1).getTime(),deleted:false},
      {id:'imp-cd25',name:'成都',icon:'🐼',group:'travel',whoIds:['p2'],updatedAt:now,createdAt:new Date(2025,8,1).getTime(),deleted:false},
      {id:'grp-nc1',name:'奶茶',icon:'🧋',kind:'cat',catId:'c-nc',ord:4,updatedAt:now,createdAt:now-DAY*200,deleted:false}
    ];
    // 给旅游小账本补几笔
    [['imp-kr25','2025-05-03','c-jf',26000,'韩餐'],['imp-kr25','2025-05-04','c-yl',48000,'景福宫周边'],['imp-cd25','2025-09-12','c-jf',18800,'火锅']].forEach((t,i)=>{
      const c=cats.find(x=>x.id===t[2]); recs.push({id:'tr'+i,ledgerId:'main',tripId:t[0],type:'expense',amount:t[3],catId:c.id,catName:c.name,catIcon:c.icon,date:t[1],note:t[4],updatedAt:now-DAY*100+i,deleted:false});
    });
    const people=[{id:'p1',name:'韩佳韵',icon:'🌸',updatedAt:now,deleted:false},{id:'p2',name:'妈妈',icon:'🌷',updatedAt:now,deleted:false},{id:'p3',name:'爸爸',icon:'🐻',updatedAt:now,deleted:false}];
    localStorage.setItem('jizhang-data', JSON.stringify({records:recs,categories:cats,ledgers:people?ledgers:ledgers,people,comments:[],recurring:[{id:'rc1',name:'联合国儿童基金会',amount:5000,type:'expense',catId:'c-jk',catName:'健康',catIcon:'❤️',day:1,active:true,merged:true,updatedAt:now,deleted:false}],profile:{name:'夏习清',avatar:'🍁',sign:'认真生活 慢慢变好',updatedAt:now}}));
    localStorage.setItem('jizhang-settings', JSON.stringify({deviceId:'demo-device',friendGistId:'https://gist.githubusercontent.com/fake/demo/raw/jizhang-ledger.json',friendName:'runrun',friendAvatar:'🐰'}));
    // 假 fetch：共享页读"好友账本"用本地模拟，绝不真联网
    const realFetch = window.fetch;
    window.fetch = function(url, opt){
      const u = String(url);
      if (u.indexOf('api.github.com') >= 0 || u.indexOf('gist.githubusercontent.com') >= 0) {
        const fr = { records: [
          {id:'f1',ledgerId:'main',type:'expense',amount:2900,catId:'c-nc',catName:'奶茶',catIcon:'🧋',date:new Date().toISOString().slice(0,10),note:'奶茶续命',updatedAt:Date.now(),deleted:false},
          {id:'f2',ledgerId:'main',type:'expense',amount:15800,catId:'c-yl',catName:'娱乐',catIcon:'🎡',date:new Date().toISOString().slice(0,10),note:'看电影',updatedAt:Date.now(),deleted:false},
          {id:'f3',ledgerId:'main',type:'expense',amount:4500,catId:'c-jf',catName:'干饭',catIcon:'🍚',date:new Date(Date.now()-86400000).toISOString().slice(0,10),note:'午饭',updatedAt:Date.now(),deleted:false}
        ], categories:[], ledgers:[{id:'main',name:'主账本',icon:'💼',deleted:false}], people:[], comments:[], profile:{name:'runrun',avatar:'🐰',sign:'比着省！',updatedAt:Date.now()} };
        return Promise.resolve(new Response(JSON.stringify(fr), {status:200}));
      }
      return realFetch.apply(this, arguments);
    };
    location.reload();
    return 'SEEDED ' + recs.length;
  })()`);
  console.log('seed:', seed);
  await sleep(4000);

  // 给主账本补几笔"今天"的记录 + 安装假 fetch（必须在 reload 之后）
  await evalJs(`(function(){
    const now=Date.now();
    state.allRecords.push({id:'me1',ledgerId:'main',type:'expense',amount:1990,catId:'c-nc',catName:'奶茶',catIcon:'🧋',date:new Date().toISOString().slice(0,10),note:'瑞幸生椰拿铁',updatedAt:now,deleted:false});
    state.allRecords.push({id:'me2',ledgerId:'main',type:'expense',amount:6800,catId:'c-jf',catName:'干饭',catIcon:'🍚',date:new Date().toISOString().slice(0,10),note:'晚饭',updatedAt:now,deleted:false});
    persist(); rebuildMirrors();
    const realFetch = window.fetch;
    window.fetch = function(url, opt){
      const u = String(url);
      if (u.indexOf('api.github.com') >= 0 || u.indexOf('gist.githubusercontent.com') >= 0 || u.indexOf('gist.github.com') >= 0) {
        const fr = { records: [
          {id:'f1',ledgerId:'main',type:'expense',amount:2900,catId:'c-nc',catName:'奶茶',catIcon:'🧋',date:new Date().toISOString().slice(0,10),note:'奶茶续命',updatedAt:Date.now(),deleted:false},
          {id:'f2',ledgerId:'main',type:'expense',amount:15800,catId:'c-yl',catName:'娱乐',catIcon:'🎡',date:new Date().toISOString().slice(0,10),note:'看电影',updatedAt:Date.now(),deleted:false},
          {id:'f3',ledgerId:'main',type:'expense',amount:4500,catId:'c-jf',catName:'干饭',catIcon:'🍚',date:new Date(Date.now()-86400000).toISOString().slice(0,10),note:'午饭',updatedAt:Date.now(),deleted:false}
        ], categories:[], ledgers:[{id:'main',name:'主账本',icon:'💼',deleted:false}], people:[], comments:[], profile:{name:'runrun',avatar:'🐰',sign:'比着省！',updatedAt:Date.now()} };
        return Promise.resolve(new Response(JSON.stringify(fr), {status:200}));
      }
      return realFetch.apply(this, arguments);
    };
    return 'ok';
  })()`);
  await sleep(500);

  for (const sc of SCENES) {
    // 清理残留弹层/弹窗/toast，避免串帧
    await evalJs(`document.querySelectorAll('.sheet, .sheet-mask, .dlg-mask, .toast, .toast-undo').forEach(e => e.remove()); 'ok'`);
    await sleep(200);
    await evalJs(sc.js);
    await sleep(sc.id === '07' ? 2500 : 900);
    if (sc.id === '07') { await evalJs(`loadShareData && loadShareData(); 'ok'`); await sleep(2500); }
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(OUT, 'scene_' + sc.id + '.png'), Buffer.from(shot.data, 'base64'));
    console.log('captured', sc.id, sc.name);
  }
  ws.close();
  process.exit(0);
}
main().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
