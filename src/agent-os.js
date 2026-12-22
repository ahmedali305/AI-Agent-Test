'use strict';
(function(root,factory){const api=factory();if(typeof module!=='undefined'&&module.exports)module.exports=api;if(root)root.NemoAgentOS=api;})(typeof window!=='undefined'?window:null,function(){
 const norm=s=>String(s||'').toLowerCase().replace(/[إأآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/[\u064b-\u0652]/g,'');
 function parseVersion(v){const m=String(v||'').match(/(\d+)\.(\d+)\.(\d+)/);return m?[+m[1],+m[2],+m[3]]:null;}
 function compareVersions(a,b){const x=parseVersion(a),y=parseVersion(b);if(!x||!y)return 0;for(let i=0;i<3;i++){if(x[i]!==y[i])return x[i]-y[i];}return 0;}
 function updateFromRelease(current,rel){if(!rel||!rel.tag_name)return{ok:false,error:'no-release'};const latest=String(rel.tag_name).replace(/^v/i,'');return{ok:true,current,latest,updateAvailable:compareVersions(latest,current)>0,url:rel.html_url||'',name:rel.name||rel.tag_name,notes:String(rel.body||'').slice(0,2000),assets:(rel.assets||[]).map(a=>({name:a.name,url:a.browser_download_url,size:a.size}))};}
 const APPS={vscode:['code','vs code','visual studio code','فيجوال','vscode'],chrome:['chrome','كروم'],edge:['edge','ايدج'],firefox:['firefox','فايرفوكس'],notepad:['notepad','المفكره','المفكرة'],calculator:['calculator','الاله الحاسبه','الآلة الحاسبة'],explorer:['explorer','المستكشف'],terminal:['terminal','التيرمنال','الترمينال'],word:['word','وورد'],excel:['excel','اكسل','إكسل']};
 const FOLDERS={downloads:['downloads','التنزيلات','التحميلات'],documents:['documents','المستندات'],desktop:['desktop','سطح المكتب'],pictures:['pictures','الصور'],home:['home','الرئيسي','البيت']};
 function parseDeviceIntent(text){
  const raw=String(text||'').trim(),s=norm(raw);
  if(/(ازاي|كيف|how to|اشرح|explain|don't|do not|never|should i|هل |ما ت|مت|لا تنظم|لا ترتب|لا تفتح|opened|yesterday|امبارح|افكارك|أفكارك)/.test(s)||s.trim().endsWith('؟')||s.trim().endsWith('?'))return null;
  const organize=/(نظم|رتب|organize|tidy)/.test(s)&&/(ملفات|files|downloads|التنزيلات|التحميلات|documents|المستندات|desktop|سطح المكتب)/.test(s);
  if(organize){let folder='downloads';for(const[k,words]of Object.entries(FOLDERS))if(words.some(w=>s.includes(norm(w))))folder=k;return{type:'organize',folder};}
  if(!/(افتح|شغل|open|launch|start)/.test(s))return null;
  const pathMatch=raw.match(/([A-Za-z]:\\[^\s"']+|\/[^\s"']+|~\/[^\s"']+)/);
  if(pathMatch)return{type:'open-path',path:pathMatch[1]};
  for(const[k,words]of Object.entries(APPS))if(words.some(w=>s.includes(norm(w))))return{type:'open-app',app:k};
  for(const[k,words]of Object.entries(FOLDERS))if(words.some(w=>s.includes(norm(w))))return{type:'open-folder',folder:k};
  return null;
 }
 function parseScheduledTask(text,now){
  const raw=String(text||''),s=norm(raw);if(/(اشرح|explain|يعني ايه|what is|notes|ملاحظات|هل |should i|ازاي|كيف|how to|لا تفكرني|متفكرنيش|ما تفكرنيش|بلاش|don't|do not|never)/.test(s)||s.trim().endsWith('؟')||s.trim().endsWith('?'))return null;if(!/(فكرني|ذكرني|remind|اعمل|شغل|ابعت|send|run|check|راجع)/.test(s))return null;let recurrence=null;
  if(/(كل يوم|يوميا|daily|every day)/.test(s))recurrence='daily';
  else if(/(كل اسبوع|اسبوعيا|weekly|every week)/.test(s))recurrence='weekly';
  else if(/(كل ساعه|hourly|every hour)/.test(s))recurrence='hourly';
  if(!recurrence)return null;
  const hm=s.match(/(?:الساعه|at)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm|صباحا|الصبح|مساء|بالليل)?/)||s.match(/(\d{1,2})(?::(\d{2}))\s*(am|pm|صباحا|الصبح|مساء|بالليل)?/)||s.match(/(?:كل يوم|كل اسبوع|daily|weekly)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm|صباحا|الصبح|مساء|بالليل)?/);
  let hour=9,minute=0;if(hm){hour=+hm[1];minute=+(hm[2]||0);if(hour>23||minute>59)return null;if(/بالليل/.test(hm[3]||'')&&hour===12)hour=0;else if((hm[3]==='pm'||/مساء|بالليل/.test(hm[3]||''))&&hour<12)hour+=12;if((hm[3]==='am'||/صباحا|الصبح/.test(hm[3]||''))&&hour===12)hour=0;}
  const base=new Date(now||Date.now());const next=new Date(base);next.setHours(hour,minute,0,0);
  if(recurrence==='hourly'){next.setTime(base.getTime()+3600000);}
  else if(next<=base)next.setDate(next.getDate()+(recurrence==='weekly'?7:1));
  const title=raw.replace(/كل يوم|يوميا|كل اسبوع|اسبوعيا|كل ساعه|كل ساعة|daily|weekly|hourly|every day|every week|every hour/gi,'').replace(/الساعة\s*\d{1,2}(:\d{2})?\s*(صباحًا|صباحا|الصبح|مساءً|مساء|بالليل)?/g,'').replace(/\bat\s+\d{1,2}(:\d{2})?\s*(am|pm)?/gi,'').replace(/فكرني|ذكرني|remind me/gi,'').trim()||raw.trim();
  return{title,recurrence,nextAt:next.getTime(),hour,minute};
 }
 function advanceTask(task,now){const d=new Date(task.nextAt||now||Date.now());if(task.recurrence==='hourly')d.setHours(d.getHours()+1);else if(task.recurrence==='weekly')d.setDate(d.getDate()+7);else d.setDate(d.getDate()+1);while(d.getTime()<=(now||Date.now())){if(task.recurrence==='hourly')d.setHours(d.getHours()+1);else if(task.recurrence==='weekly')d.setDate(d.getDate()+7);else d.setDate(d.getDate()+1);}return{...task,nextAt:d.getTime()};}
 function rankMemories(memories,query,limit){const q=new Set(norm(query).split(/[^\p{L}\p{N}]+/u).map(w=>w.replace(/^ال/,'')).filter(w=>w.length>2));const seen=new Set();return(memories||[]).filter(m=>{const txt=typeof m==='string'?m:(m&&m.text)||'';const k=norm(txt);if(!txt||seen.has(k))return false;seen.add(k);return true;}).map(m=>{const txt=typeof m==='string'?m:m.text;const words=norm(txt).split(/[^\p{L}\p{N}]+/u).map(w=>w.replace(/^ال/,''));let score=words.filter(w=>q.has(w)).length*10;if(/(بحب|افضل|عايز|عاوز|prefer|like|always|دايما)/.test(norm(txt)))score+=2;const age=m&&m.createdAt?Math.max(0,(Date.now()-m.createdAt)/86400000):30;score+=Math.max(0,2-age/90);return{m,score,exact:words.some(w=>q.has(w))};}).filter(x=>!q.size||x.exact).sort((a,b)=>b.score-a.score).slice(0,limit||12).map(x=>x.m);}
 function stripSecrets(value){if(Array.isArray(value))return value.map(stripSecrets);if(value&&typeof value==='object'){const out={};for(const[k,v]of Object.entries(value)){if(/api.?key|token|secret|pass(word|wd)?|pwd|authorization|credential|private.?key|session|cookie|bearer|jwt|^key$|^auth$/i.test(k))continue;out[k]=stripSecrets(v);}return out;}return typeof value==='string'?value.replace(/\b(sk-[A-Za-z0-9_-]{12,}|gsk_[A-Za-z0-9_-]{12,}|hf_[A-Za-z0-9_-]{12,}|ghp_[A-Za-z0-9]{12,}|github_pat_[A-Za-z0-9_]{12,}|AIza[A-Za-z0-9_-]{12,}|xox[baprs]-[A-Za-z0-9-]{12,})\b/g,'[redacted]').replace(/Bearer\s+[A-Za-z0-9._-]{12,}/gi,'Bearer [redacted]').replace(/(password|passwd|pwd|api[_-]?key|كلمه السر|كلمة السر)\s*(?:is|:|=)\s*\S+/gi,'$1: [redacted]').replace(/Bearer:\s*\S+/gi,'Bearer: [redacted]').replace(/(https?:\/\/)[^/@\s]+@/gi,'$1[redacted]@'):value;}
 function syncBundle(data){const st=data.settings||{};return stripSecrets({app:'nemo-ai',version:1,syncVersion:1,exportedAt:new Date().toISOString(),chats:data.chats||[],memories:data.memories||[],prompts:data.prompts||[],reminders:data.reminders||[],tasks:data.tasks||[],settings:{mode:st.mode||'auto',appLanguage:st.appLanguage||'ar',brains:(st.brains||[]).map(b=>({name:b.name||'',kind:b.kind||'cloud',baseUrl:b.baseUrl||'',model:b.model||''}))}});}
 function organizeCategory(name){const ext=String(name||'').split('.').pop().toLowerCase();if(['jpg','jpeg','png','gif','webp','svg','bmp'].includes(ext))return'Images';if(['mp4','mov','mkv','webm','avi'].includes(ext))return'Videos';if(['mp3','wav','ogg','m4a'].includes(ext))return'Audio';if(['pdf','doc','docx','txt','md','xls','xlsx','ppt','pptx','csv'].includes(ext))return'Documents';if(['zip','rar','7z','tar','gz'].includes(ext))return'Archives';if(['exe','msi','dmg','appimage','deb'].includes(ext))return'Installers';if(['js','ts','py','html','css','json','java','c','cpp'].includes(ext))return'Code';return'Other';}
 return{parseVersion,compareVersions,updateFromRelease,parseDeviceIntent,parseScheduledTask,advanceTask,rankMemories,stripSecrets,syncBundle,organizeCategory};
});
