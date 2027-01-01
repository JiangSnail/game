// ============ 服务端引擎 ============
// 这段代码在服务器上被拼进游戏脚本的代码块末尾，和游戏共用同一套变量和函数。
// 服务器自己就是“房主”：负责运行怪物、时间、天气、作物、村庄等整个世界；每个玩家都是“访客”。
const SRV=window.__SRVAPI;
const CL=new Map();let CURM=null,SPX=0,SPY=0,ESAVE=60,EPS=30,EFLAG=10,NACC=0;
ach=function(){};achAdd=function(){};achUniq=function(){};achSave=function(){};toastMsg=function(){};sfx=function(){};chatLog=function(){};saveSeen=function(){};markSeen=function(){};
allGhosts=()=>{const a=[];for(const c of CL.values())if(c.R)a.push(c.R.p);return a;};
achNear=function(id,x,y){for(const G of allGhosts())if(G&&Math.hypot(G.x-x,G.y-y)<700)netSendP(G,{t:'ach',id});};
const PERSONAL=new Set(['omen','init','give','hurt','slow','rev','po','full','err','ach','cr']);
const RELAY=new Set(['mod','ch','chd','fp','flag','ck','cw','vs','crop','sg','qs','bt','sea','cvs','lamp','altl','fw']);
function sendC(c,o){if(!c)return;let s;try{s=JSON.stringify(o);}catch(e){return;}SRV.send(c.id,s);}
function bcastRaw(s,ex){for(const c of CL.values())if(c.R&&c!==ex)SRV.send(c.id,s);}
function bcast(o,ex){let s;try{s=JSON.stringify(o);}catch(e){return;}bcastRaw(s,ex);}
netSend=function(o){if(PERSONAL.has(o.t)){const c=(P&&P.__R&&P.__R.cl)||CURM;if(c)sendC(c,o);return;}bcast(o,null);};
netSendP=(p,o)=>{if(p&&p.__R&&p.__R.cl)sendC(p.__R.cl,o);};
function online(){let n=0;for(const c of CL.values())if(c.R)n++;return n;}
function engStart(){NET.role='host';NET.c={ok:true,send(){}};NET.on=true;let o=null;try{o=JSON.parse(localStorage.getItem(KEY)||'null');}catch(e){o=null;}
 if(o&&o.seed!=null){loadGame(o);SRV.log('读取了已有世界');}else{newGame(SRV.seed());SRV.log('创建了新世界');}
 SPX=P.sx;SPY=P.sy;Object.assign(P,{dead:true,x:-1e7,y:-1e7,boat:null,pass:null,rest:null,hp:100});inv=new Array(36).fill(null);equip=newEquip();state='play';invOpen=false;mapOpen=false;container=null;trader=null;
 save(true);SRV.log('世界就绪：种子 '+SEED+'，第 '+day+' 天，出生点 '+SPX+','+SPY);}
function engTick(dt){
 THIN-=dt;if(THIN<=0){THIN=4;thinCrowds();}
 updWeather(dt);cookTick(dt);furnTick(dt);qTick(dt);golemTick(dt);cropTick(dt);trapTick(dt);circuitTick(dt);ringTick(dt);farmScare(dt);vTick(dt);caulRain(dt);eventTick(dt);
 time+=dt/480;if(time>=1){time-=1;day++;dryFarmland();}
 spawnT-=dt;if(spawnT<=0){spawnT=1.6;netAt(trySpawn);}
 netAt(()=>{P.aniT=(P.aniT||0)-dt;if(P.aniT<=0){P.aniT=8;trySpawnAnimal();}});
 updCones(dt);updProjs(dt);netAt(()=>seaTick(dt));
 for(const e of mobs){if(MD[e.type].boss&&e.dying==null){if(!bossWait(e,dt))updMobN(e,dt);continue;}if(e.dying!=null){e.dying-=dt;if(e.lootP)dieTick(e);e.kbx*=.9;e.kby*=.9;e.x+=e.kbx*dt*.3;e.y+=e.kby*dt*.3;if(e.dying<=0)e.dead=true;continue;}if(nearD(e)>45*TS){e.acc=(e.acc||0)+dt;if(e.acc<.25)continue;updMobN(e,e.acc);e.acc=0;}else updMobN(e,dt);}mobs=mobs.filter(e=>!e.dead);
 for(const d of drops){if(d.z<=0&&d.t>.3&&tileAt(Math.floor(d.x/TS),Math.floor(d.y/TS))===11&&floorAt(Math.floor(d.x/TS),Math.floor(d.y/TS))===0){d.gone=true;continue;}d.t+=dt;d.pick-=dt;d.vz-=200*dt;d.z+=d.vz*dt;if(d.z<=0){d.z=0;d.vz=Math.abs(d.vz)>25?-d.vz*.35:0;d.vx*=.6;d.vy*=.6;}d.x+=d.vx*dt;d.y+=d.vy*dt;d.vx*=Math.pow(.05,dt);d.vy*=Math.pow(.05,dt);if(d.t>300)d.gone=true;}drops=drops.filter(d=>!d.gone);
 parts=[];texts=[];ripples=[];feed=[];HITSTOP=0;quake=0;
 netAt(()=>{const pcx=Math.floor(P.x/TS/CH),pcy=Math.floor(P.y/TS/CH);for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){const c=getChunk(pcx+i,pcy+j);if(!c.pop){populateChunk(c);return;}}});
 engNet(dt);
 EFLAG-=dt;if(EFLAG<=0){EFLAG=10;if(online())bcast({t:'flag',a:FLAGS});}
 EPS-=dt;if(EPS<=0){EPS=30;for(const c of CL.values())if(c.dirty)engSavePlayer(c);}
 ESAVE-=dt;if(ESAVE<=0){ESAVE=60;engSaveWorld();}}
function engNet(dt){if(NET.mq.length){bcast({t:'mod',a:NET.mq});NET.mq=[];}
 for(const c of CL.values()){if(!c.R)continue;const R=c.R,p=R.p,k=Math.min(1,dt*14);if(R.tx!=null){if(Math.abs(R.tx-p.x)+Math.abs(R.ty-p.y)>900){p.x=R.tx;p.y=R.ty;}p.x+=(R.tx-p.x)*k;p.y+=(R.ty-p.y)*k;}p.swing-=dt;p.iv-=dt;if(p.roll>0)p.roll-=dt;}
 NACC+=dt;if(NACC<1/15)return;NACC=0;
 for(const c of CL.values()){if(!c.R)continue;const g=c.R.p,near=(x,y)=>Math.abs(x-g.x)<560&&Math.abs(y-g.y)<440;NET.sm=c.sm;
  const ps=[];for(const o2 of CL.values())if(o2!==c&&o2.R&&o2.last)ps.push({id:o2.id,name:o2.name,ch:o2.ch,s:o2.last});
  sendC(c,{t:'st',ps,tm:time,dy:day,wx:WX.k,m:mobDelta(near),d:drops.filter(d=>!d.gone&&near(d.x,d.y)).map(d=>({did:d.did,id:d.id,n:d.n,u:d.u,x:r1(d.x),y:r1(d.y),z:r1(d.z),t:r1(d.t),pick:r1(d.pick)})),pr:projs.filter(p=>!p.done&&near(p.x,p.y)&&p.from!==c.id).map(p=>ser(p,MSK))});}
 NET.sm=new Map();}
const cleanNm=n=>String(n||'').replace(/[\s<>&"'\\]/g,'').slice(0,8);
// 每台电脑（浏览器里的编号）对应一个账号。第一次来：以前用名字登录过的认回原来的账号，否则新建一个
function engAccount(o){const pid=String(o.pid||'');if(!/^[\w-]{6,40}$/.test(pid))return null;let name=SRV.deviceName(pid);if(name)return name;
 const old=cleanNm(o.old);if(old&&SRV.hasPlayer(old)&&!SRV.nameBound(old))name=old;
 else{const w=cleanNm(o.want),taken=n=>SRV.hasPlayer(n)||SRV.nameBound(n);name=w&&!taken(w)?w:'';for(let i=w?2:1;!name;i++){const n=w?w.slice(0,8-String(i).length)+i:'玩家'+i;if(!taken(n))name=n;}}
 SRV.bindDevice(pid,name);return name;}
function engLogin(c,o){if(SRV.pw&&String(o.pw||'')!==SRV.pw){sendC(c,{t:'err',m:o.v>=3?'密码不对':'游戏更新了，请刷新页面',pw:1});SRV.close(c.id);return;}
 const name=engAccount(o);if(!name){sendC(c,{t:'err',m:'认不出这台电脑，请换个浏览器'});SRV.close(c.id);return;}
 // 同一台电脑重新进来：把旧的连接换掉
 for(const x of [...CL.values()])if(x!==c&&x.R&&x.name===name){sendC(x,{t:'err',m:'这个账号在别的窗口进入了'});engClose(x.id);SRV.close(x.id);}
 if(online()>=SRV.max){sendC(c,{t:'err',m:'服务器已满（最多 '+SRV.max+' 人）'});SRV.close(c.id);return;}
 const rec=SRV.loadPlayer(name),data=rec&&rec.data||null;
 c.name=name;c.ch=cleanChar(Object.assign({},(data&&data.ch)||o.ch||{},{name}));c.data=data;c.sm=new Map();c.dirty=0;c.parts={};
 let x=SPX*TS+8,y=SPY*TS+12;if(data&&!data.dead&&typeof data.x==='number'){x=data.x;y=data.y;}
 const R=mkRemote(c.ch,x,y);R.id=c.id;R.name=name;R.cl=c;c.R=R;if(data&&typeof data.sx==='number'){R.p.sx=data.sx;R.p.sy=data.sy;}
 for(const bt of boats)if(!bt.bid)bt.bid='b'+(++NET.mid);
 sendC(c,{t:'init',cx:1,name,id:c.id,me:data,boats:boats.map(bt=>({x:r1(bt.x),y:r1(bt.y),dir:bt.dir,bid:bt.bid,cart:bt.cart})),seed:SEED,forced:FORCED,testz:TESTZ,mods:[...mods],floors:[...floors],chests:[...chests],furn:[...FURNS],ck:[...COOKING].map(([k,q])=>[k,q.id,q.t,q.dur]),quests:[...QUESTS],gdead:[...GDEAD],crops:[...CROPS],vills:[...VILLS],recp:[...RKNOWN],caulw:[...CAULW],flags:FLAGS,cvs:cvAll(),time,day,sx:SPX,sy:SPY,hx:x,hy:y});
 sendC(c,{t:'flag',a:FLAGS});if(EVT.k)sendC(c,{t:'ev',k:EVT.k});
 SRV.loginPlayer(name,!rec);bcast({t:'sg',m:name+' 进入了世界'},c);SRV.log(name+(rec?' 上线':' 第一次进入世界')+'（在线 '+online()+' 人）');}
function engSavePlayer(c){if(!c.name||!c.data)return;c.dirty=0;try{SRV.savePlayer(c.name,c.data);}catch(e){SRV.log('保存玩家失败 '+c.name+': '+e.message);}}
function engSaveWorld(){try{save(true);}catch(e){SRV.log('保存世界失败: '+e.stack);}}
function engConnect(id){CL.set(id,{id,R:null,name:'',sm:new Map(),parts:{}});}
function engClose(id){const c=CL.get(id);if(!c)return;CL.delete(id);if(c.R){engSavePlayer(c);for(const bt of boats)if(c.last&&c.last.boat&&bt.bid===c.last.boat.bid){bt.x=c.last.boat.x;bt.y=c.last.boat.y;}bcast({t:'sg',m:c.name+' 离开了世界'});SRV.log(c.name+' 下线（在线 '+online()+' 人）');}}
function engMsg(id,str){const c=CL.get(id);if(!c)return;let o;try{o=JSON.parse(str);}catch(e){return;}if(!o||typeof o.t!=='string')return;
 if(o.t==='_p'){const q=c.parts[o.id]||(c.parts[o.id]={n:0,a:[]});if(q.a[o.i]==null){q.a[o.i]=o.s;q.n++;}if(q.n===o.n){delete c.parts[o.id];engMsg(id,q.a.join(''));}return;}
 if(!c.R){if(o.t==='hello')engLogin(c,o);return;}
 CURM=c;NET.rp=c.R;NET.sm=c.sm;
 try{
  if(typeof o.to==='string'){const t=CL.get(o.to);if(t&&t.R)sendC(t,o);return;}
  switch(o.t){
   case 'hello':return;
   case 'gs':if(o.g&&Array.isArray(o.g.inv)){if(o.g.ch)c.ch=cleanChar(Object.assign({},o.g.ch,{name:c.name}));c.data=o.g;c.dirty=1;if(o.leave)engSavePlayer(c);}return;
   case 'chat':if(typeof o.s==='string'&&o.s.length<40){// 兑换码：补东西用，每个码只能用一次；带不带 # 都行
    const tx=o.s.trim(),it=(SRV.redeem(tx)||[]).filter(([id,n])=>IT[id]&&n>0);for(const [id,n] of it)sendC(c,{t:'give',id,n,msg:'兑换成功，东西已经放进背包'});if(it.length){SRV.log(c.name+' 用了兑换码');return;}
    if(tx[0]==='#'){sendC(c,{t:'sg',m:'这个兑换码不对，或者已经用过了'});return;}}
    if(typeof o.s==='string')bcast({t:'chat',s:o.s.slice(0,40),id:c.id,name:c.name},c);return;
   case 'acht':if(typeof o.id==='string')bcast({t:'acht',id:o.id,who:c.name},c);return;
   case 'pj':if(o.p&&typeof o.p==='object')projs.push(Object.assign(o.p,{mir:1,from:c.id}));return;
   case 'pi':sendC(c,{t:'po',ts:o.ts});return;
   case 'bye':SRV.close(c.id);return;
   case 'ps':if(o.p&&typeof o.p.x==='number'){c.last=o.p;if(c.data){c.data.x=o.p.x;c.data.y=o.p.y;}}break;}
  if(RELAY.has(o.t))bcastRaw(str,c);
  netRecv(o);
 }catch(e){SRV.log('处理消息出错 '+o.t+'：'+(e&&e.stack||e));}finally{CURM=null;NET.rp=null;NET.sm=new Map();}}
window.__ENG={start:engStart,tick:engTick,msg:engMsg,connect:engConnect,close:engClose,
 saveAll(){for(const c of CL.values())if(c.R)engSavePlayer(c);engSaveWorld();},
 info(){return {online:online(),names:[...CL.values()].filter(c=>c.R).map(c=>c.name),day,time:Math.round(time*24*10)/10,mobs:mobs.length,seed:SEED};}};
