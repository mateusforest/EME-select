import {attachSwitchChannel} from './switch-channel.mjs';
import {attachStaffWhatsApp} from './staff-whatsapp.mjs';
import {attachWhatsAppInbox} from './whatsapp-inbox.mjs';
import {attachChannelMaterials} from './channel-materials.mjs';
import {attachUnifiedChannel} from './unified-channel.mjs';
import {attachCloudMaterials} from './marketing-materials.mjs';
import {attachCloudInnovation} from './innovation.mjs';
import {attachCloudProposals} from './proposals.mjs';
import {staffListing,allRecords} from '../../shared/staff-inventory.mjs';
import {archiveChange} from '../../shared/archive.mjs';
import {attachCloudSubmissionFlow} from './submission-flow.mjs';
import {attachCloudAnalytics} from './analytics.mjs';
import {createSelectAccess,publicAccess,canRead,clearSelectCookie} from '../select-access.mjs';
import {accessChange} from '../access-management.mjs';
import {createPortalContent} from '../portal-content.mjs';
import {internalKinds,propertyRecordsQuery} from '../../shared/portal-content.mjs';
import {attachCloudLeads} from './leads.mjs';
import {attachCloudSwitch} from './switch.mjs';
import {attachCloudSwitchDeals} from './switch-deals.mjs';
import {attachCloudSwitchProfessionals} from './switch-professionals.mjs';
import {attachSwitchAutopilot} from './switch-autopilot.mjs';
import {attachSwitchPortfolio} from './switch-portfolio.mjs';
import {createPublicChat} from '../public-chat.mjs';
import {createPeopleApi,peopleRecordId} from '../people.mjs';
import {prepareEnlargement} from '../photo-preparation.mjs';
import {createDevelopmentApi} from '../developments.mjs';
import {developmentRecordId} from '../../shared/development.mjs';
import {submission} from '../submission.mjs';
import {randomBytes,randomUUID,createHash,timingSafeEqual} from 'node:crypto';
import sharp from 'sharp';
import {createClient} from './client.mjs';
import {attachCloudFinance} from './finance.mjs';
import {attachCloudIntelligence} from './intelligence.mjs';
import {attachCloudWhatsApp} from './whatsapp.mjs';
import {attachCloudOperations} from './operations.mjs';
import {attachCloudSpatial} from '../spatial-studio.mjs';
import {fail,fields,text,types,closed,admin,checkVersion,draft,curation,reviseCuration,decision,changed,listingBlockers,publicProperty,listing,evaluation,newCase} from './domain.mjs';
const digest=v=>createHash('sha256').update(v).digest('hex');
const cookieName='eme_cloud_session';
const safe=u=>({id:u.id,name:u.name,email:u.email,role:u.role,active:u.active,mustChangePassword:u.must_change});
const email=v=>{const s=text(v,5,180).toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s))fail(400,'E-mail inválido.');return s;};
const password=v=>{if(typeof v!=='string'||v.length<12||v.length>128)fail(400,'Use uma senha de 12 a 128 caracteres.');return v;};
const syncDraft=(data,d)=>({...data,draft:d,title:d.title,city:d.city,type:d.type,owner:d.ownerName,operation:d.operation==='comprar'?'Venda':'Locação'});
export function createCloudApi({env=process.env,client=createClient(env),aiFetcher}={}){
 const {rest,rpc,request}=client;
 const members=()=>rest('eme_profiles?select=id,name,email,role,active,must_change&order=created_at');
 const tokenOf=req=>(String(req.headers.cookie||'').split(';').map(v=>v.trim()).find(v=>v.startsWith(cookieName+'='))||'').slice(cookieName.length+1);
 const hashOf=req=>digest(tokenOf(req));
 const developments=createDevelopmentApi({
  read:async()=>(await rest('eme_cases?id=eq.'+developmentRecordId))[0]||null,
  write:async(req,row,data,user,action)=>save(req,row||{id:developmentRecordId,version:0,assignee_id:user.id},data,action,'Configuração, plantas e unidades revisadas pela administração.'),
  putImage:(id,bytes)=>request('/storage/v1/object/eme-property-photos/development-'+id+'.webp',{method:'POST',raw:true,body:bytes,headers:{'Content-Type':'image/webp','x-upsert':'false'}}),
  getImage:async id=>Buffer.from(await (await request('/storage/v1/object/authenticated/eme-property-photos/development-'+id+'.webp',{raw:true})).arrayBuffer()),
  deleteImage:id=>request('/storage/v1/object/eme-property-photos',{method:'DELETE',body:{prefixes:['development-'+id+'.webp']}}),
 });
 const people=createPeopleApi({
  read:async()=>(await rest('eme_cases?id=eq.'+peopleRecordId))[0]||null,
  write:async(req,row,data,user,action)=>save(req,row||{id:peopleRecordId,version:0,assignee_id:user.id},data,action,'Apresentação pública das pessoas da EME.',user.id),
  putImage:(id,bytes)=>request('/storage/v1/object/eme-property-photos/person-'+id+'.webp',{method:'POST',raw:true,body:bytes,headers:{'Content-Type':'image/webp','x-upsert':'false'}}),
  getImage:async id=>Buffer.from(await (await request('/storage/v1/object/authenticated/eme-property-photos/person-'+id+'.webp',{raw:true})).arrayBuffer()),
  deleteImage:id=>request('/storage/v1/object/eme-property-photos',{method:'DELETE',body:{prefixes:['person-'+id+'.webp']}}),
 });
 const content=createPortalContent({
  read:async id=>(await rest('eme_cases?id=eq.'+id))[0]||null,
  write:(req,id,row,data,user,action)=>save(req,row||{id,version:0,assignee_id:user.id},data,action,'Revisão administrativa registrada.',user.id),
  listDocuments:async()=>(await rest('eme_cases?data->>kind=eq.company_document&select=id,version,data->document&order=created_at.desc')).map(r=>({id:r.id,version:r.version,...r.document})),
  catalog:async()=>(await rest('eme_cases?select=id,data->published,data->access&data->published=not.is.null'+propertyRecordsQuery)).filter(r=>publicAccess({data:r})).map(r=>r.published).filter(Boolean),
 });
 const finance=attachCloudFinance({client,hashOf});
 const intelligence=attachCloudIntelligence({client,hashOf,caseFor,env,fetcher:aiFetcher});
 const spatial=attachCloudSpatial({client,hashOf,ai:intelligence});
 const operations=attachCloudOperations({client,hashOf});
 const whatsapp=attachCloudWhatsApp({client,env});
 const leads=attachCloudLeads({client,hashOf,ai:intelligence,priceProperties:content.priceProperties,env});
 const switchChannel=attachSwitchChannel({client,env});
 const staffWhatsApp=attachStaffWhatsApp({client,hashOf,env});
 const whatsappInbox=attachWhatsAppInbox({client,hashOf,env});
 const channelMaterials=attachChannelMaterials({client,caseFor});
 const unifiedChannel=attachUnifiedChannel({client,ai:intelligence,env});
 const switchPortfolio=attachSwitchPortfolio({client,priceProperties:content.priceProperties});
 const switchOps=attachCloudSwitch({client,portfolio:switchPortfolio,rate:(key,max)=>rpc('eme_limit',{p_key:key,p_max:max})});
 const switchAuto=attachSwitchAutopilot({client,env,portfolio:switchPortfolio});
 const switchProfessionals=attachCloudSwitchProfessionals({client,env,portfolio:switchPortfolio,autoMatch:switchAuto.run,rate:(key,max)=>rpc('eme_limit',{p_key:key,p_max:max})});
 const switchDeals=attachCloudSwitchDeals({client,env,portfolio:switchPortfolio,notifyNow:switchProfessionals.dispatchDeal,rate:(key,max)=>rpc('eme_limit',{p_key:key,p_max:max})});
 const analytics=attachCloudAnalytics({client});
 const innovation=attachCloudInnovation({client,save});
 const materials=attachCloudMaterials({client,env});
 const proposals=attachCloudProposals({client,save,property:async(id,user)=>inventoryItem(await readableCase(id),user)});
 async function readableCase(id){const row=(await rest('eme_cases?id=eq.'+id))[0];if(!row||row.data.deletedAt||internalKinds.includes(row.data.kind))fail(404,'Imóvel não encontrado.');return row;}
 function inventoryItem(row,user,people=[]){const d=row.data;const item=d.draft?listing(row):{id:row.id,legacy:true,archived:!!d.archived,version:row.version,draft:{title:d.title,city:d.city,type:d.type,operation:d.operation==='Locação'?'alugar':'comprar',ownerName:d.owner||''},photos:[],stage:d.stage,published:false,publishedVersion:null,blockers:[]};return staffListing(item,user,row.assignee_id,people.find(p=>p.id===row.assignee_id)?.name||'Equipe EME');}
 function setCookie(res,token,expired=false){res.setHeader('Set-Cookie',`${cookieName}=${token}; Path=/api; HttpOnly; SameSite=Strict; Secure; Max-Age=${expired?0:28800}`);}
 async function session(req){const token=tokenOf(req);if(!/^[\w-]{43}$/.test(token))return null;const rows=await rest('eme_sessions?token_hash=eq.'+digest(token)+'&select=*,eme_profiles(*)');const row=rows[0];if(!row||!row.eme_profiles.active||Date.parse(row.expires_at)<Date.now()||Date.parse(row.last_seen)<Date.now()-1800000)return null;await rest('eme_sessions?token_hash=eq.'+digest(token),'PATCH',{last_seen:new Date().toISOString()});return row.eme_profiles;}
 async function openSession(req,res,id){await rest('eme_sessions?token_hash=eq.'+hashOf(req),'DELETE');const token=randomBytes(32).toString('base64url');await rest('eme_sessions','POST',{token_hash:digest(token),user_id:id,expires_at:new Date(Date.now()+28800000).toISOString()});setCookie(res,token);}
 async function caseFor(id,u){const row=(await rest('eme_cases?id=eq.'+id))[0];if(!row||row.data.deletedAt||internalKinds.includes(row.data.kind)||u.role!=='admin'&&row.assignee_id!==u.id)fail(404,'Imóvel não encontrado.');return row;}
 async function save(req,row,data,action,detail,assignee=row.assignee_id){const result=await rpc('eme_save_case',{p_session:hashOf(req),p_id:row.id,p_version:row.version||0,p_data:data,p_assignee:assignee,p_action:action,p_detail:detail});return Array.isArray(result)?result[0]:result;}
 async function details(row){const [people,history]=await Promise.all([members(),rest('eme_audit?case_id=eq.'+row.id+'&select=id,action,detail,created_at,eme_profiles(name)&order=id.desc')]);return {evaluation:evaluation(row,people),curation:curation(row.data),history:history.map(h=>({...h,author:h.action==='Envio pelo site'?'Site EME Select':h.eme_profiles?.name||'Equipe',eme_profiles:undefined}))};}
 async function createAuth(name,address,secret){const result=await request('/auth/v1/admin/users',{method:'POST',body:{email:address,password:secret,email_confirm:true,user_metadata:{name}}});return result.user||result;}
 async function deleteUnlinkedAuth(id){try{await request('/auth/v1/admin/users/'+id,{method:'DELETE'});}catch{console.error('Unlinked auth account requires administrator review');}}
 async function credentials(address,secret){return request('/auth/v1/token?grant_type=password',{method:'POST',publicKey:true,body:{email:address,password:secret}});}
 const rate=(key,max)=>rpc('eme_limit',{p_key:key,p_max:max});
 const selectAccess=createSelectAccess({client,rate,staffSession:session,openStaffSession:openSession,closeStaffSession:async(req,res)=>{await rest('eme_sessions?token_hash=eq.'+hashOf(req),'DELETE');setCookie(res,'',true);},saveCase:save});
 const readChatCatalog=async()=>{
  const entries=[];
  for(let offset=0;offset<10000;offset+=500){
   const rows=await rest('eme_cases?select=id,data->published,data->access&data->published=not.is.null&order=id&limit=500&offset='+offset);
   entries.push(...rows.filter(row=>publicAccess({data:row})).map(row=>row.published).filter(Boolean));
   if(rows.length<500)return content.priceProperties(entries);
  }
  fail(503,'O catálogo está em atualização. Tente novamente em instantes.');
 };
 const submissionFlow=attachCloudSubmissionFlow({client,ai:intelligence});
 const publicChat=createPublicChat({ai:intelligence,readCatalog:readChatCatalog,rate});
 async function handle(req,res){
  const send=(status,value)=>{res.statusCode=status;res.setHeader('Content-Type','application/json; charset=utf-8');res.end(JSON.stringify(value));};
  res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');
  try{
   const path=new URL(req.url,'https://www.emeselect.com').pathname;
   const allowed=['www.emeselect.com','emeselect.com',env.VERCEL_URL,env.VERCEL_PROJECT_PRODUCTION_URL,...(env.EME_TEST_HOST?[env.EME_TEST_HOST]:[])].filter(Boolean);
   if(!allowed.includes(req.headers.host))fail(403,'Host não permitido.');if(!['GET','POST','PATCH'].includes(req.method))fail(405,'Método não permitido.');
   if(req.method!=='GET'&&(![`https://${req.headers.host}`,...(env.EME_TEST_HOST===req.headers.host?[`http://${req.headers.host}`]:[])].includes(req.headers.origin)||req.headers['sec-fetch-site']==='cross-site'))fail(403,'Origem não permitida.');
   let body=null;if(req.method!=='GET'){if(!String(req.headers['content-type']).startsWith('application/json'))fail(415,'Envie JSON.');if(req.body!==undefined){body=typeof req.body==='string'?JSON.parse(req.body):req.body;if(Buffer.byteLength(JSON.stringify(body))>3000000)fail(413,'Arquivo grande demais.');}else{let size=0;const chunks=[];for await(const part of req){size+=part.length;if(size>3000000)fail(413,'Arquivo grande demais.');chunks.push(part);}try{body=JSON.parse(Buffer.concat(chunks));}catch{fail(400,'Solicitação inválida.');}}}
   if(await staffWhatsApp.bridge(path,req,body,send))return;
   if(await whatsappInbox.bridge(path,req,body,send))return;
   if(await unifiedChannel.bridge(path,req,body,send))return;
   if(await selectAccess.handle(path,req,res,body,send))return;
   if(await content.publicHandle(path,req,res,send))return;
   if(await people.publicHandle(path,req,res,send))return;
   if(await developments.publicHandle(path,req,res,send))return;
   if(await submissionFlow.publicHandle(path,req,body,send))return;
   if(await analytics.publicHandle(path,req,body,send))return;
   if(await innovation.publicHandle(path,req,body,send))return;
   if(await leads.publicHandle(path,req,body,send))return;
    if(await switchOps.publicHandle(path,req,body,send))return;
    if(await switchDeals.publicHandle(path,req,body,send))return;
    if(await switchProfessionals.publicHandle(path,req,body,send))return;
    if(await switchProfessionals.cronHandle(path,req,send))return;
   if(await publicChat.handle(path,req,body,send))return;
   if(path==='/api/public/properties'&&req.method==='GET'){const rows=await rest('eme_cases?select=id,data->published,data->access&data->published=not.is.null');return send(200,{properties:await content.priceProperties(rows.filter(r=>publicAccess({data:r})).map(r=>r.published).filter(Boolean))});}
   if(path==='/api/public/submissions'&&req.method==='POST'){
    if(Buffer.byteLength(JSON.stringify(body))>16000)fail(413,'Reduza o tamanho das informações.');
    await rate('submission-ip:'+digest(String(req.headers['x-forwarded-for']||'unknown').split(',')[0]),6);await rate('submission-total',100);
    const entry=submission(body);entry.data.submissionHash=digest(JSON.stringify(entry.data));
    const reference=await rpc('eme_receive_submission',{p_id:entry.id,p_data:entry.data});return send(201,{reference});
   }
   let user=await session(req);
   const photoMatch=path.match(/^\/api\/photos\/([a-f0-9-]{36})$/);
   if(photoMatch&&req.method==='GET'){
    let rows=await rest('eme_cases?data->photos=cs.'+encodeURIComponent(JSON.stringify([{id:photoMatch[1]}])));if(!rows.length)rows=await rest('eme_cases?data->published->images=cs.'+encodeURIComponent(JSON.stringify([{url:'/api/photos/'+photoMatch[1]}])));const row=rows[0];if(!row)fail(404,'Foto não encontrada.');const originalRequested=new URL(req.url,'https://eme.local').searchParams.get('original')==='1';const isPublic=!originalRequested&&publicAccess(row)&&row.data.published?.images.some(p=>p.url==='/api/photos/'+photoMatch[1]);if(!isPublic&&(!user||user.must_change||row.data.deletedAt||internalKinds.includes(row.data.kind)||user.role!=='admin'&&user.id!==row.assignee_id)){const customer=!originalRequested?await selectAccess.identity(req):null;if(!customer||!canRead(row,customer.id)||!row.data.published?.images.some(p=>p.url==='/api/photos/'+photoMatch[1]))fail(404,'Foto não encontrada.');}
    const response=await request('/storage/v1/object/authenticated/eme-property-photos/'+(originalRequested?(row.data.photos.find(p=>p.id===photoMatch[1])?.originalId||photoMatch[1]):photoMatch[1])+'.webp',{raw:true});const bytes=Buffer.from(await response.arrayBuffer());res.setHeader('Content-Type','image/webp');res.end(bytes);return;
   }
   if(path==='/api/auth/session'&&req.method==='GET'){const exists=await rest('eme_profiles?select=id&limit=1');return send(200,{user:user?safe(user):null,needsSetup:exists.length===0,cloud:true,requiresActivation:true});}
   if(path==='/api/auth/setup'&&req.method==='POST'){
    fields(body,['email','name','password','activationToken']);await rate('bootstrap',10);const expected=env.EME_BOOTSTRAP_TOKEN||'',provided=String(body.activationToken||'');if(!expected||Buffer.byteLength(provided)!==Buffer.byteLength(expected)||!timingSafeEqual(Buffer.from(provided),Buffer.from(expected)))fail(403,'Use o código privado de ativação fornecido ao responsável.');
    const address=email(body.email),name=text(body.name,2,80),secret=password(body.password);if(!env.EME_ADMIN_EMAIL||address!==env.EME_ADMIN_EMAIL.toLowerCase())fail(403,'Use o e-mail autorizado para a ativação.');if((await rest('eme_profiles?select=id&limit=1')).length)fail(409,'O portal já foi configurado.');
    const created=await createAuth(name,address,secret);try{await rpc('eme_bootstrap',{p_id:created.id,p_name:name,p_email:address});}catch(e){await deleteUnlinkedAuth(created.id);throw e;}await openSession(req,res,created.id);return send(201,{user:safe((await rest('eme_profiles?id=eq.'+created.id))[0])});
   }
   if(path==='/api/auth/login'&&req.method==='POST'){
    fields(body,['email','password']);const address=email(body.email);if(typeof body.password!=='string'||body.password.length>128)fail(400,'Confira a senha.');await rate('login:'+digest(address),8);await rate('login-ip:'+digest(String(req.headers['x-forwarded-for']||'unknown').split(',')[0]),40);
    const result=await credentials(address,body.password);const profile=(await rest('eme_profiles?id=eq.'+result.user.id))[0];if(!profile?.active)fail(401,'Conta sem acesso à equipe.');await openSession(req,res,profile.id);return send(200,{user:safe(profile)});
   }
   if(!user)fail(401,'Entre na sua conta.');
   if(path==='/api/auth/logout'&&req.method==='POST'){await rest('eme_sessions?token_hash=eq.'+hashOf(req),'DELETE');setCookie(res,'',true);clearSelectCookie(res);return send(200,{ok:true});}
   if(path==='/api/auth/password'&&req.method==='POST'){
    fields(body,['currentPassword','newPassword']);password(body.newPassword);await rate('password:'+user.id,8);await credentials(user.email,body.currentPassword);await request('/auth/v1/admin/users/'+user.id,{method:'PUT',body:{password:body.newPassword}});await rest('eme_profiles?id=eq.'+user.id,'PATCH',{must_change:false});await rest('eme_sessions?user_id=eq.'+user.id,'DELETE');await openSession(req,res,user.id);return send(200,{user:safe({...user,must_change:false})});
   }
   if(user.must_change)fail(403,'Atualize sua senha inicial.');
   if(await staffWhatsApp.handle(path,req,user,body,send))return;
   if(await whatsappInbox.handle(path,req,user,body,send))return;
   if(await content.handle(path,req,res,user,body,send))return;
   if(await people.handle(path,req,res,user,body,send))return;
   if(await developments.handle(path,req,res,user,body,send))return;
   if(await finance.handle(path,req,res,user,body,send))return;
   if(await channelMaterials.handle(path,req,res,user,send))return;
   if(await intelligence.handle(path,req,res,user,body,send))return;
   if(await spatial.handle(path,req,res,user,body,send))return;
   if(await operations.handle(path,req,res,user,body,send))return;
   if(await submissionFlow.handle(path,req,user,send))return;
   if(await analytics.handle(path,req,user,send))return;
   if(await innovation.handle(path,req,user,body,send))return;
   if(await materials.handle(path,req,res,user,body,send))return;
   if(await proposals.handle(path,req,user,body,send))return;
   if(await leads.handle(path,req,user,body,send))return;
   if(await switchChannel.handle(path,req,res,user,body,send))return;
   if(await switchPortfolio.handle(path,req,user,body,send))return;
   if(await switchOps.handle(path,req,user,body,send))return;
   if(await switchDeals.handle(path,req,user,body,send))return;
   if(await switchProfessionals.handle(path,req,user,body,send))return;
   if(await whatsapp.handle(path,req,res,user,body,send))return;
   if(path==='/api/assignees'&&req.method==='GET'){const people=(await members()).filter(p=>p.active&&(user.role==='admin'||p.id===user.id)).map(({id,name,role})=>({id,name,role}));return send(200,{members:people});}
   if(path==='/api/users'){
    admin(user);if(req.method==='GET')return send(200,{users:(await members()).map(safe)});
    if(req.method==='POST'){fields(body,['name','email','password','role']);await rate('members:'+user.id,20);const name=text(body.name,2,80),address=email(body.email);if(!['admin','corretor'].includes(body.role))fail(400,'Perfil inválido.');const created=await createAuth(name,address,password(body.password));try{await rpc('eme_add_member',{p_session:hashOf(req),p_id:created.id,p_name:name,p_email:address,p_role:body.role});}catch(e){await deleteUnlinkedAuth(created.id);throw e;}return send(201,{user:safe((await rest('eme_profiles?id=eq.'+created.id))[0])});}
   }
   const memberMatch=path.match(/^\/api\/users\/([a-f0-9-]{36})$/);
   if(memberMatch&&req.method==='PATCH'){
    admin(user);const member=(await rest('eme_profiles?id=eq.'+memberMatch[1]))[0];const next=accessChange(user,member,body);
    // The existing atomic RPC locks membership and prevents loss of the last admin.
    // Suspend before changing a role: concurrent demotions cannot remove every active admin.
    const changingRole=next.role!==member.role;
    if(changingRole)await rpc('eme_set_active',{p_session:hashOf(req),p_id:member.id,p_active:false});
    try{
     if(next.name!==member.name||changingRole){
      const updated=await rest('eme_profiles?id=eq.'+member.id+'&name=eq.'+encodeURIComponent(member.name)+'&role=eq.'+member.role,'PATCH',{name:next.name,role:next.role});
      if(!updated?.length)fail(409,'O acesso mudou. Reabra o cadastro.');
      await rest('eme_audit','POST',{actor_id:user.id,action:'Perfil de acesso atualizado',detail:member.id+' · '+member.role+' → '+next.role+' · '+next.name});
     }
     if(changingRole&&next.active||!changingRole&&next.active!==member.active)await rpc('eme_set_active',{p_session:hashOf(req),p_id:member.id,p_active:next.active});
    }catch(e){if(changingRole)fail(e.status||503,'A alteração não foi concluída. Por segurança, confira o acesso e reative-o após revisar a permissão.');throw e;}
    return send(200,{ok:true,user:safe({...member,...next})});
   }
   if(['/api/evaluations','/api/listings'].includes(path)){
    if(req.method==='GET'){const portfolio=path.endsWith('listings');const rows=(await allRecords(rest,'eme_cases?order=updated_at.desc,id'+propertyRecordsQuery+(portfolio||user.role==='admin'?'':'&assignee_id=eq.'+user.id))).filter(r=>!r.data.deletedAt&&!internalKinds.includes(r.data.kind));const people=await members();if(portfolio)return send(200,{listings:rows.map(r=>inventoryItem(r,user,people))});return send(200,{evaluations:rows.map(r=>evaluation(r,people))});}
    if(req.method==='POST'){await rate('create-case:'+user.id,100);let row,assignee=user.id,data;
     if(path.endsWith('listings')){fields(body,['draft','evaluationId','visibility']);if(body.visibility!==undefined){admin(user);if(body.visibility!=='reserved'||body.evaluationId)fail(400,'Use o cadastro de um novo imóvel exclusivo.');}const d=draft(body.draft);if(body.evaluationId){row=await caseFor(text(body.evaluationId,36,36),user);if(row.data.archived)fail(409,'Restaure o imóvel antes de criar seu anúncio.');if(row.data.draft)fail(409,'Já existe anúncio para esta avaliação.');if(closed.includes(row.data.stage))admin(user);assignee=row.assignee_id;data=changed(syncDraft(row.data,d));}else{row=newCase({});data=changed(syncDraft(row.data,d));}}
     else{fields(body,['title','city','type','operation','owner','assigneeId']);if(!types.includes(body.type)||!['Venda','Locação','Venda e locação'].includes(body.operation))fail(400,'Tipo ou finalidade inválidos.');assignee=body.assigneeId||user.id;row=newCase({title:text(body.title,1,120),city:text(body.city,1,120),owner:text(body.owner||'',0,120),type:body.type,operation:body.operation});data=row.data;}
     if(body.visibility==='reserved')data={...data,access:{visibility:'reserved',allowed:[],owners:[],publicAt:null}};const saved=await save(req,row,data,'Cadastro criado','Recebido pela equipe para avaliação.',assignee);return send(201,path.endsWith('listings')?listing(saved):await details(saved));
    }
   }
   const prepare=path.match(/^\/api\/listings\/([a-f0-9-]{36})\/prepare-photo$/);
   if(prepare&&req.method==='POST'){
    fields(body,['version','sourceId']);const row=await caseFor(prepare[1],user);checkVersion(row,body);
    const source=row.data.photos?.find(p=>p.id===body.sourceId);if(!source)fail(404,'Fotografia não encontrada.');await rate('prepare-photo:'+user.id,40);
    const response=await request('/storage/v1/object/authenticated/eme-property-photos/'+(source.originalId||source.id)+'.webp',{raw:true});
    return send(200,await prepareEnlargement(Buffer.from(await response.arrayBuffer())));
   }
   const match=path.match(/^\/api\/(evaluations|listings)\/([a-f0-9-]{36})(?:\/(curation|decision|photos|publish|unpublish|archive|delete))?$/);if(!match)fail(404,'Operação não encontrada.');
   if(match[1]==='listings'&&req.method==='GET'&&!match[3])return send(200,inventoryItem(await readableCase(match[2]),user,await members()));
   let row=await caseFor(match[2],user);const action=match[3];if(match[1]==='listings'&&!row.data.draft)fail(404,'Anúncio não encontrado.');
   if(req.method==='GET'&&!action)return send(200,match[1]==='listings'?listing(row):await details(row));checkVersion(row,body);let data=structuredClone(row.data),label='Cadastro atualizado',note='Revisão registrada.',assignee=row.assignee_id;
   if(action==='delete'&&req.method==='POST'){admin(user);fields(body,['version','confirmed']);if(body.confirmed!==true)fail(400,'Confirme a exclusão.');data.deletedAt=new Date().toISOString();data.archived=true;data.published=null;data.publishedVersion=null;await save(req,row,data,'Imóvel excluído','Retirado do cadastro e do site. Registros vinculados e auditoria preservados.',assignee);return send(200,{ok:true});}
   if(action==='archive'&&req.method==='POST'){const archived=archiveChange(user,row.version,body);data.archived=archived;data.published=null;data.publishedVersion=null;await save(req,row,data,archived?'Imóvel arquivado':'Imóvel restaurado','Histórico preservado. Restauração não republica o anúncio.',assignee);return send(200,{ok:true});}
   if(data.archived)fail(409,'Restaure o imóvel antes de editar ou publicar.');
   if(match[1]==='evaluations'){
    if(action==='curation'&&req.method==='POST'){data=reviseCuration(data,body,user);label='Curadoria revisada';note=JSON.stringify(data.curation);}
    else if(action==='decision'&&req.method==='POST'){const reviewed=curation(data);data=decision(data,body,user);label=data.stage;note=body.reason+'\nRégua: '+reviewed.policy+'. Nota: '+(reviewed.score??'incompleta')+'.'+(body.action==='approve'?' Revisão humana confirmada. Entrada interna; sem publicação automática.':'');}
    else if(!action&&req.method==='PATCH'){fields(body,['version','stage','note','assigneeId']);if([...closed,'Aguardando decisão'].includes(data.stage))fail(409,'Use o fluxo de decisão da curadoria.');if(body.stage&&!['Recebido','Em avaliação','Ajustes solicitados'].includes(body.stage))fail(400,'Etapa inválida.');assignee=body.assigneeId||assignee;if(assignee!==row.assignee_id)admin(user);data.stage=body.stage||data.stage;note=text(body.note,5,3000);}
    else fail(405,'Operação indisponível.');
   }else{
    if(data.published||closed.includes(data.stage)||['publish','unpublish'].includes(action))admin(user);
    if(!action&&req.method==='PATCH'){fields(body,['version','draft','photos']);const d=draft(body.draft);if(!Array.isArray(body.photos)||body.photos.length>20||new Set(body.photos.map(p=>p?.id)).size!==body.photos.length)fail(400,'Galeria inválida.');const photos=body.photos.map(p=>{fields(p,['id','caption','room']);const original=data.photos.find(x=>x.id===p.id);if(!original)fail(400,'Foto não pertence ao cadastro.');return {...original,caption:text(p.caption,0,180),room:text(p.room??'',0,60)};});data=changed({...syncDraft(data,d),photos});}
    else if(action==='publish'&&req.method==='POST'){fields(body,['version','confirmed','reviewMode']);if(body.reviewMode!==undefined&&body.reviewMode!=='simplified')fail(400,'Revisão inválida.');if(body.confirmed!==true)fail(400,'Confirme a autorização de divulgação.');const errors=listingBlockers(data,{simplified:body.reviewMode==='simplified'});if(errors.length)fail(409,errors.join(' '));data.published=publicProperty({...row,data});data.publishedVersion=row.version+1;label='Anúncio publicado';note=body.reviewMode==='simplified'?'Administrador aprovou a apresentação e autorizou a publicação em revisão final simplificada. Sem preenchimento automático de notas ou verificações documentais.':'Administrador confirmou revisão e autorização de divulgação.';}
    else if(action==='unpublish'&&req.method==='POST'){fields(body,['version','confirmed']);data.published=null;data.publishedVersion=null;label='Anúncio retirado';}
    else if(action==='photos'&&req.method==='POST'){
     fields(body,['version','content','caption','room','sourceId','method','reviewed']);const source=body.sourceId?data.photos.find(p=>p.id===body.sourceId):null;if(body.sourceId&&(!source||!['esrgan-slim-2x','lanczos3-2x'].includes(body.method)||body.reviewed!==true))fail(400,'Confira a foto de origem e confirme a fidelidade da ampliação.');const caption=text(body.caption||'',0,180),room=text(body.room??'',0,60);await rate('photo:'+user.id,100);if(!source&&data.photos.length>=20)fail(400,'Limite de 20 fotos.');if(typeof body.content!=='string'||body.content.length>2800000||!/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+=*$/.test(body.content))fail(400,'Prepare a imagem antes do envio.');const bytes=Buffer.from(body.content.split(',')[1],'base64');let output;try{const image=sharp(bytes,{limitInputPixels:20000000,failOn:'warning'});const m=await image.metadata();if(m.pages>1||!['webp','jpeg','png'].includes(m.format)||Math.max(m.width,m.height)<600||Math.min(m.width,m.height)<200)fail(400,'Fotografia inválida ou pequena demais.');output=await image.rotate().resize({width:3200,height:3200,fit:'inside',withoutEnlargement:true}).webp({quality:90}).toBuffer({resolveWithObject:true});}catch(e){if(e.status)throw e;fail(400,'Não foi possível preparar a foto.');}if(output.data.length>3000000)fail(400,'Reduza o tamanho da foto.');const id=randomUUID();await request('/storage/v1/object/eme-property-photos/'+id+'.webp',{method:'POST',raw:true,body:output.data,headers:{'Content-Type':'image/webp','x-upsert':'false'}});const prepared={id,width:output.info.width,height:output.info.height,caption,room,...(source?{originalId:source.originalId||source.id,originalWidth:source.originalWidth||source.width,originalHeight:source.originalHeight||source.height,enhancement:body.method==='lanczos3-2x'?'Ampliação convencional 2×':'ESRGAN Slim 2×',enhancedAt:new Date().toISOString(),reviewedBy:user.id}:{})};data=changed({...data,photos:source?data.photos.map(p=>p.id===source.id?prepared:p):[...data.photos,prepared]});try{row=await save(req,row,data,'Fotografia adicionada','Nova fotografia recebida. Curadoria requer nova conferência.');}catch(e){try{await request('/storage/v1/object/eme-property-photos',{method:'DELETE',body:{prefixes:[id+'.webp']}});}catch{console.error('Private orphan photo requires cleanup');}throw e;}return send(201,listing(row));
    }else fail(405,'Operação indisponível.');
   }
   row=await save(req,row,data,label,note,assignee);return send(200,match[1]==='listings'?listing(row):await details(row));
  }catch(e){if(!e.status)console.error('Cloud portal failure:',e.name);if(e.retryAfter)res.setHeader('Retry-After',String(e.retryAfter));send(e.status||503,{error:e.status?e.message:'Não foi possível concluir a operação. Tente novamente.',...(e.code&&['confirmation_limit','confirmation_unavailable','email_unconfirmed','signup_unavailable','attempt_limit'].includes(e.code)?{code:e.code,retryAfter:e.retryAfter||0}:{})});}
 }
 return {handle};
}
