import pg from 'pg';
import {randomBytes,createHash} from 'node:crypto';
const origin='https://hamzabinmaqsood.github.io';
const menu={'Chicken biryani':650,'Paneer wrap':500,'Grilled chicken':850,'Mint lemonade':200,'Beef kebab':750,'Dal makhani':450,'Garlic naan':120,'Kheer':250};
const hash=str=>createHash('sha256').update(str).digest('hex');
let pool,schema;
async function db(){
 if(!pool){
  const url=new URL(process.env.DATABASE_URL);
  const local=url.hostname==='127.0.0.1';
  url.searchParams.delete('sslmode');url.searchParams.delete('channel_binding');
  pool=new pg.Pool({connectionString:url.href,max:3,connectionTimeoutMillis:7000,idleTimeoutMillis:3000,
   ssl:local?false:{rejectUnauthorized:true},enableChannelBinding:!local,statement_timeout:8000});
  pool.on('error',()=>{});
 }
 schema??=pool.query(`CREATE TABLE IF NOT EXISTS tableline_requests(
 id text PRIMARY KEY, secret text NOT NULL, guest text NOT NULL, details jsonb NOT NULL,
 revision integer NOT NULL DEFAULT 1, expires timestamptz NOT NULL);
 CREATE TABLE IF NOT EXISTS tableline_limits(bucket text PRIMARY KEY, n integer NOT NULL, expires timestamptz NOT NULL)`).catch(e=>{schema=null;throw e});
 await schema;
 return pool
}
async function limit(sql,key,max,seconds){
 const bucket=hash(key+':'+Math.floor(Date.now()/1000/seconds));
 const q=await sql.query(`INSERT INTO tableline_limits VALUES($1,1,now()+interval '2 days')
 ON CONFLICT(bucket) DO UPDATE SET n=tableline_limits.n+1 RETURNING n`,[bucket]);
 return q.rows[0].n<=max
}
function details(b){
 if(!['table','delivery','pickup'].includes(b.kind)||typeof b.phone!=='string'||!/^\+?\d{10,15}$/.test(b.phone)
 ||!/^\d{4}-\d\d-\d\dT(1[2-9]|2[01]):[0-5]\d$|^\d{4}-\d\d-\d\dT22:00$/.test(b.when))return;
 const now=Date.now(),at=Date.parse(b.when+':00+05:00');
 if(!Number.isFinite(at)||at<=now||new Date(at+18000000).toISOString().slice(0,16)!==b.when||
 b.when.slice(0,10)>new Date(now+30*86400000+18000000).toISOString().slice(0,10))return;
 const d={kind:b.kind,phone:b.phone,when:b.when,notes:String(b.notes||'').slice(0,180)};
 if(b.kind==='table'){
  if(!Number.isInteger(b.guests)||b.guests<1||b.guests>8)return;
  return {...d,guests:b.guests}
 }
 if(b.kind==='delivery'){
  if(typeof b.address!=='string'||b.address.trim().length<8||b.address.length>200)return;
  d.address=b.address.trim()
 }
 d.items={};d.total=0;
 for(const [dish,n] of Object.entries(b.items||{})){
  if(!Object.hasOwn(menu,dish)||!Number.isInteger(n)||n<1||n>10)return;
  d.items[dish]=n;d.total+=menu[dish]*n
 }
 if(d.total)return d
}
export default async function handler(req,res){
 const send=(code,data)=>res.status(code).json(data);
 res.setHeader('Cache-Control','no-store');
 res.setHeader('Access-Control-Allow-Origin',origin);
 res.setHeader('Access-Control-Allow-Headers','Content-Type');
 res.setHeader('Access-Control-Allow-Methods','GET, POST, OPTIONS');
 if(req.method==='OPTIONS')return res.status(204).end();
 if(req.method==='GET')return send(200,{menu});
 if(req.method!=='POST'||req.headers.origin!==origin||!req.headers['content-type']?.startsWith('application/json'))return send(403,{error:'Invalid request'});
 try{
  const b=req.body,ip=req.headers['x-vercel-forwarded-for']||req.headers['x-forwarded-for']||'local';
  if(!b||JSON.stringify(b).length>4000)return send(400,{error:'Invalid request'});
  const sql=await db();
  const busy={error:'Demo limit reached. Please try later.'};
  if(!await limit(sql,'all'+ip,40,600))return send(429,busy);
  await sql.query('DELETE FROM tableline_requests WHERE expires<=now(); DELETE FROM tableline_limits WHERE expires<=now()');
  if(b.action==='token'){
   if(!process.env.GEMINI_API_KEY)return send(503,{error:'Gemini is awaiting setup.'});
   if(!await limit(sql,'voice'+ip,3,3600)||!await limit(sql,'daily',30,86400))return send(429,busy);
   const after=ms=>new Date(Date.now()+ms).toISOString();
   const r=await fetch('https://generativelanguage.googleapis.com/v1beta/auth_tokens',{
    method:'POST',signal:AbortSignal.timeout(9000),headers:{'x-goog-api-key':process.env.GEMINI_API_KEY,'Content-Type':'application/json'},
    body:JSON.stringify({uses:1,expireTime:after(180000),newSessionExpireTime:after(60000),bidiGenerateContentSetup:{model:'models/gemini-4-live'}})
   });
   if(!r.ok)return send(r.status===429?429:503,{error:'Gemini unavailable. Try ElevenLabs.'});
   const {name}=await r.json();
   if(!name?.startsWith('auth_tokens/'))throw Error();
   return send(200,{name})
  }
  const guest=String(b.guest||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
  const invalid={error:'Check name, WhatsApp, future date within 30 days, service hours and booking details.'};
  if(guest.length<2||guest.length>70)return send(400,invalid);
  if(b.action==='create'){
   const d=details(b);if(!d)return send(400,invalid);
   if(!await limit(sql,'new'+ip,8,3600))return send(429,busy);
   const id=randomBytes(8).toString('hex'),code=randomBytes(12).toString('base64url');
   await sql.query("INSERT INTO tableline_requests(id,secret,guest,details,expires) VALUES($1,$2,$3,$4,$5::timestamptz+interval '24 hours')",[id,hash(code),guest,d,d.when+':00+05:00']);
   return send(201,{id,code,revision:1,total:d.total})
  }
  const args=[String(b.id||''),guest,hash(String(b.code||''))];
  const where=' WHERE id=$1 AND guest=$2 AND secret=$3 AND expires>now()';
  let result;
  if(b.action==='load')result=await sql.query('SELECT id,details,revision FROM tableline_requests'+where,args);
  else if(['cancel','update'].includes(b.action)&&Number.isInteger(b.revision)){
   args.push(b.revision);
   const condition=where+' AND revision=$4';
   if(b.action==='cancel')result=await sql.query('DELETE FROM tableline_requests'+condition+' RETURNING id',args);
   else{
    const d=details(b);if(!d)return send(400,invalid);
    result=await sql.query("UPDATE tableline_requests SET details=$5, revision=revision+1, expires=$6::timestamptz+interval '24 hours'"+condition+' RETURNING id,revision,details',[...args,d,d.when+':00+05:00'])
   }
  }else return send(400,invalid);
  return result.rowCount?send(200,result.rows[0]):send(404,{error:'Check name, ID and private code, or reload the latest version.'})
 }catch{return send(503,{error:'Service unavailable. Please try again later.'})}
}
