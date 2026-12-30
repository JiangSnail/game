// 迷失旷野 · 联网服务端
// 运行：node server.js        （环境变量见 README）
'use strict';
const http=require('http'),fs=require('fs'),path=require('path'),vm=require('vm');
const {WebSocketServer}=require('ws');
const Database=require('better-sqlite3');

const PORT=+process.env.PORT||8080;
const HOST=process.env.HOST||'0.0.0.0';
const PUB=path.resolve(process.env.PUBLIC_DIR||path.join(__dirname,'..','public'));
const DBF=path.resolve(process.env.DB_FILE||path.join(__dirname,'data','mimang.db'));
const MAXP=+process.env.MAX_PLAYERS||10;
const PASSWORD=process.env.SERVER_PASSWORD==null?'6767':process.env.SERVER_PASSWORD; // 进服务器的密码，设成空就不用密码
const TICK=50; // 毫秒，服务器每秒运行 20 次
const log=(...a)=>console.log(new Date().toISOString().replace('T',' ').slice(0,19),...a);

// ---------------- 数据库 ----------------
fs.mkdirSync(path.dirname(DBF),{recursive:true});
const db=new Database(DBF);
db.pragma('journal_mode = WAL');
db.exec(`
CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY, v TEXT NOT NULL, updated INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS players(
  name TEXT PRIMARY KEY,
  data TEXT,
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  last_login INTEGER,
  logins INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS devices(pid TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, created INTEGER NOT NULL);`);
const qDGet=db.prepare('SELECT name FROM devices WHERE pid=?'),qDName=db.prepare('SELECT 1 FROM devices WHERE name=?'),qDNew=db.prepare('INSERT INTO devices(pid,name,created) VALUES(?,?,?)');
const qKvGet=db.prepare('SELECT v FROM kv WHERE k=?'),qKvSet=db.prepare('INSERT INTO kv(k,v,updated) VALUES(?,?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v,updated=excluded.updated'),qKvDel=db.prepare('DELETE FROM kv WHERE k=?');
const qPGet=db.prepare('SELECT data FROM players WHERE name=?'),qPNew=db.prepare('INSERT OR IGNORE INTO players(name,data,created,updated,last_login,logins) VALUES(?,NULL,?,?,?,0)');
const qPSave=db.prepare('UPDATE players SET data=?,updated=? WHERE name=?'),qPLogin=db.prepare('UPDATE players SET last_login=?,logins=logins+1 WHERE name=?');
// 游戏原来用浏览器本地存储保存世界，这里换成数据库里的 kv 表
const storage={getItem(k){const r=qKvGet.get(String(k));return r?r.v:null;},setItem(k,v){qKvSet.run(String(k),String(v),Date.now());},removeItem(k){qKvDel.run(String(k));},clear(){},key(){return null;},get length(){return 0;}};

// ---------------- 无界面运行游戏所需的替身对象 ----------------
function stub(){const f=function(){};return new Proxy(f,{get(t,p){if(p===Symbol.toPrimitive)return()=>'';if(p===Symbol.iterator)return function*(){};if(p==='then')return undefined;if(p==='length')return 0;if(p in t)return t[p];const v=stub();t[p]=v;return v;},set(t,p,v){t[p]=v;return true;},apply(){return stub();},construct(){return stub();}});}
function ctx2d(cv){const st={canvas:cv,globalAlpha:1,font:'10px sans-serif',fillStyle:'#000',strokeStyle:'#000',lineWidth:1,imageSmoothingEnabled:false,globalCompositeOperation:'source-over',textAlign:'left',textBaseline:'alphabetic'};
 const fn={getImageData:(x,y,w,h)=>({data:new Uint8ClampedArray(Math.max(1,w*h*4)),width:w,height:h}),createImageData:(w,h)=>{if(typeof w==='object'){h=w.height;w=w.width;}return {data:new Uint8ClampedArray(Math.max(1,w*h*4)),width:w,height:h};},
  measureText:s=>({width:String(s).length*6,actualBoundingBoxAscent:8,actualBoundingBoxDescent:2}),createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}}),createPattern:()=>({setTransform(){}}),getTransform:()=>({a:1,b:0,c:0,d:1,e:0,f:0}),isPointInPath:()=>false,getLineDash:()=>[]};
 return new Proxy(st,{get(t,p){if(p in fn)return fn[p];if(p in t)return t[p];return function(){};},set(t,p,v){t[p]=v;return true;}});}
function canvasEl(){const c={tagName:'CANVAS',width:300,height:150,style:{},dataset:{},classList:clsList(),addEventListener(){},removeEventListener(){},toDataURL:()=>'data:,',getBoundingClientRect:()=>({left:0,top:0,width:c.width,height:c.height,right:c.width,bottom:c.height}),setAttribute(){},getAttribute:()=>null,appendChild(){},remove(){}};let g=null;c.getContext=()=>g||(g=ctx2d(c));return c;}
function clsList(){const s=new Set();return {add:(...a)=>a.forEach(x=>s.add(x)),remove:(...a)=>a.forEach(x=>s.delete(x)),toggle:(x,f)=>{const on=f===undefined?!s.has(x):!!f;on?s.add(x):s.delete(x);return on;},contains:x=>s.has(x)};}
function element(tag){const e=stub();Object.assign(e,{tagName:String(tag||'DIV').toUpperCase(),style:{},dataset:{},classList:clsList(),children:[],childNodes:[],value:'',textContent:'',innerHTML:'',width:300,height:150,
 getContext:()=>ctx2d(e),getBoundingClientRect:()=>({left:0,top:0,width:100,height:100,right:100,bottom:100}),querySelectorAll:()=>[],querySelector:()=>element(),appendChild:x=>x,append(){},prepend(){},insertBefore:x=>x,removeChild:x=>x,remove(){},addEventListener(){},removeEventListener(){},setAttribute(){},getAttribute:()=>null,focus(){},blur(){},click(){},closest:()=>null,contains:()=>false});return e;}
const elCache=new Map();
const documentStub={getElementById:id=>{if(!elCache.has(id))elCache.set(id,element('div'));return elCache.get(id);},createElement:t=>String(t).toLowerCase()==='canvas'?canvasEl():element(t),createTextNode:s=>({textContent:s}),
 querySelector:()=>element(),querySelectorAll:()=>[],addEventListener(){},removeEventListener(){},body:element('body'),head:element('head'),documentElement:element('html'),hidden:false,visibilityState:'visible',fullscreenElement:null,
 fonts:{load:()=>Promise.resolve([]),ready:Promise.resolve(),add(){},check:()=>true}};

// ---------------- 把游戏脚本跑在服务器上 ----------------
function buildScript(){const html=fs.readFileSync(path.join(PUB,'online.html'),'utf8');const m=html.match(/<script>([\s\S]*)<\/script>/);if(!m)throw new Error('online.html 里找不到游戏脚本');
 let js=m[1];const end=js.lastIndexOf('}');if(end<0)throw new Error('游戏脚本格式不对');
 return js.slice(0,end)+'\n'+fs.readFileSync(path.join(__dirname,'engine.js'),'utf8')+'\n}';}
const conns=new Map();let nextId=1;
// 兑换码存在 gifts.json（只存码的哈希），每次兑换时重新读，改了不用重启
function redeem(code){const h=require('crypto').createHash('sha256').update(code).digest('hex');let L=[];try{L=JSON.parse(fs.readFileSync(path.join(__dirname,'gifts.json'),'utf8'));}catch(e){}
 const g=Array.isArray(L)&&L.find(x=>x&&x.h===h);if(!g)return null;// k：几种写法算同一个码，只能领一次；同一个码换新礼物时换一个 k 就能再领
 const ks=[g.k||h];if(ks.some(k=>qKvGet.get('gift:'+k)))return null;for(const k of ks)qKvSet.run('gift:'+k,'1',Date.now());return g.items;}
const API={redeem,max:MAXP,pw:PASSWORD,deviceName(p){const r=qDGet.get(p);return r?r.name:null;},nameBound:n=>!!qDName.get(n),hasPlayer:n=>!!qPGet.get(n),bindDevice(p,n){qDNew.run(p,n,Date.now());},log:m=>log(m),seed:()=>{const s=process.env.WORLD_SEED;return s?(/^-?\d+$/.test(s)?(+s|0):[...s].reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619),7)|0):(Math.random()*1e9)|0;},
 send(id,s){const ws=conns.get(id);if(ws&&ws.readyState===1)ws.send(s);},close(id){const ws=conns.get(id);if(ws)setTimeout(()=>{try{ws.close();}catch(e){}},200);},
 loadPlayer(name){const r=qPGet.get(name);if(!r)return null;let data=null;try{data=r.data?JSON.parse(r.data):null;}catch(e){}return {data};},
 savePlayer(name,data){const now=Date.now();qPNew.run(name,now,now,now);qPSave.run(JSON.stringify(data),now,name);},
 loginPlayer(name){const now=Date.now();qPNew.run(name,now,now,now);qPLogin.run(now,name);}};
const sandbox={__SERVER:true,__SRVAPI:API,console,setTimeout,clearTimeout,setInterval,clearInterval,queueMicrotask,performance,URL,URLSearchParams,TextEncoder,TextDecoder,
 document:documentStub,localStorage:storage,sessionStorage:storage,navigator:{userAgent:'node-server',maxTouchPoints:0,vibrate(){},language:'zh-CN'},location:{search:'',hash:'',href:'http://server/',protocol:'http:',host:'server',hostname:'server',pathname:'/'},
 innerWidth:1280,innerHeight:720,devicePixelRatio:1,screen:{width:1280,height:720},addEventListener(){},removeEventListener(){},matchMedia:()=>({matches:false,addEventListener(){},addListener(){}}),
 requestAnimationFrame:()=>0,cancelAnimationFrame(){},getComputedStyle:()=>({getPropertyValue:()=>''}),alert(){},confirm:()=>false,prompt:()=>null,history:{replaceState(){},pushState(){}},
 Image:function(){return Object.assign(stub(),{width:0,height:0,complete:true});},Path2D:function(){return stub();},AudioContext:function(){return stub();},webkitAudioContext:function(){return stub();},OffscreenCanvas:function(w,h){const c=canvasEl();c.width=w;c.height=h;return c;},
 Worker:function(){return stub();},Blob:function(){return stub();},BroadcastChannel:function(){return stub();},FontFace:function(){return {load:()=>Promise.resolve()};},ResizeObserver:function(){return {observe(){},disconnect(){}};},WebSocket:undefined,fetch:()=>Promise.reject(new Error('no fetch'))};
sandbox.window=sandbox;sandbox.self=sandbox;sandbox.globalThis=sandbox;
vm.createContext(sandbox);
log('加载游戏……');
const t0=Date.now();
vm.runInContext(buildScript(),sandbox,Object.assign({filename:'game.js'},process.env.LOAD_TIMEOUT?{timeout:+process.env.LOAD_TIMEOUT}:{}));
const ENG=sandbox.__ENG;if(!ENG)throw new Error('服务端引擎没有加载成功');
ENG.start();
log('游戏引擎已启动，用时 '+(Date.now()-t0)+'ms');

// ---------------- 世界循环 ----------------
let last=Date.now(),slow=0;
setInterval(()=>{const now=Date.now();let dt=Math.min(.25,(now-last)/1000);last=now;const t1=Date.now();
 try{while(dt>1e-4){const s=Math.min(.05,dt);ENG.tick(s);dt-=s;}}catch(e){log('世界运行出错：',e&&e.stack||e);}
 const used=Date.now()-t1;if(used>40){if(++slow%100===1)log('服务器有点忙：一帧用了 '+used+'ms');}},TICK);

// ---------------- 网页和 WebSocket ----------------
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.ico':'image/x-icon','.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{const u=decodeURIComponent((req.url||'/').split('?')[0]);
 if(u==='/favicon.ico'){res.writeHead(204);res.end();return;}
 if(u==='/status'){res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(ENG.info()));return;}
 let f=path.join(PUB,u==='/'?'index.html':u);if(!f.startsWith(PUB)){res.writeHead(403);res.end();return;}
 fs.readFile(f,(err,buf)=>{if(err){res.writeHead(404);res.end('not found');return;}res.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream','Cache-Control':'no-cache'});res.end(buf);});});
const wss=new WebSocketServer({server,path:'/ws',maxPayload:16*1024*1024,perMessageDeflate:{threshold:1024}});
wss.on('connection',(ws,req)=>{const id='c'+(nextId++);conns.set(id,ws);ENG.connect(id);ws.isAlive=true;
 ws.on('pong',()=>{ws.isAlive=true;});
 ws.on('message',d=>{try{ENG.msg(id,String(d));}catch(e){log('消息出错：',e&&e.stack||e);}});
 ws.on('close',()=>{conns.delete(id);try{ENG.close(id);}catch(e){log('下线处理出错：',e);}});
 ws.on('error',()=>{});});
setInterval(()=>{for(const ws of wss.clients){if(!ws.isAlive){ws.terminate();continue;}ws.isAlive=false;try{ws.ping();}catch(e){}}},20000);
server.listen(PORT,HOST,()=>log(`服务器已启动：http://${HOST}:${PORT}/  （WebSocket 路径 /ws，数据库 ${DBF}）`));

// ---------------- 退出时保存 ----------------
let quitting=false;function quit(sig){if(quitting)return;quitting=true;log('收到 '+sig+'，正在保存……');try{ENG.saveAll();}catch(e){log('保存出错：',e);}try{db.close();}catch(e){}log('已保存，退出');process.exit(0);}
process.on('SIGINT',()=>quit('SIGINT'));process.on('SIGTERM',()=>quit('SIGTERM'));
process.on('uncaughtException',e=>log('未捕获的错误：',e&&e.stack||e));
