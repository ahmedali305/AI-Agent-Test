'use strict';
/* Built-in local vision fallback (v0.7.1, error detail v0.7.2): image captioning via
   Transformers.js, downloaded once, then offline — verify works
   with NO key and NO Ollama. Pure logic here; worker runs model. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoLocalVision = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const MODEL = { id: 'Xenova/vit-gpt2-image-captioning', dtype: 'q8', downloadMB: 250 };
  const SUBJECT_WORDS = {
    dog: ['كلب','كلاب','dog','dogs','chien','chiens','perro','perros','hund','hunde','cane','cani','kopek','собака','犬','狗','개'],
    cat: ['قط','قطه','قطط','cat','cats','gato','gatos','katze','katzen','gatto','gatti','kedi','кошка','猫','고양이'],
    woman: ['امراه','بنت','بنات','نساء','woman','women','girl','girls','femme','femmes','mujer','mujeres','frau','frauen','donna','donne','kadin','женщина','女性','女人','여자'],
    man: ['رجل','رجال','ولد','اولاد','man','men','boy','boys','homme','hommes','hombre','hombres','mann','manner','uomo','uomini','adam','мужчина','男性','男人','남자'],
    car: ['عربيه','سياره','سيارات','car','cars','voiture','voitures','coche','coches','macchina','macchine','araba','машина','車','汽车','자동차'],
    horse: ['حصان','خيل','horse','horses','cheval','chevaux','caballo','caballos','pferd','pferde','cavallo','cavalli','лошадь','馬','马','말'],
    bird: ['طائر','عصفور','طيور','bird','birds','oiseau','oiseaux','pajaro','pajaros','vogel','uccello','uccelli','птица','鳥','鸟','새'],
    tree: ['شجره','اشجار','tree','trees','arbre','arbres','arbol','arboles','baum','baume','albero','alberi','дерево','木','树','나무'],
    house: ['بيت','منزل','بيوت','house','houses','maison','maisons','casa','casas','haus','hauser','дом','家','房子','집'],
    flower: ['ورده','زهره','ورود','flower','flowers','fleur','fleurs','flor','flores','blume','blumen','fiore','fiori','цветок','花','꽃'],
    baby: ['طفل','بيبي','اطفال','baby','babies','bebe','bebes','nino','ninos','bambino','bambini','bebek','ребенок','赤ちゃん','婴儿','아기'],
    tower: ['برج','ابراج','tower','towers','torre','torres','turm','turme','kule','башня','塔','타워'],
  };
  const norm = (s) => String(s || '').toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
  function subjectsIn(text) {
    const tokens = new Set(norm(text).split(/[^a-z\u0400-\u04ff\u0600-\u06ff\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]+/)
      .filter(Boolean)
      .flatMap((w) => [w, w.replace(/^(وال|بال|لل|ال|و|ب|ل)/, ''), w.replace(/ك$/, '')]));
    return Object.entries(SUBJECT_WORDS)
      .filter(([, words]) => words.some((w) => tokens.has(norm(w))))
      .map(([name]) => name);
  }
  /* Caption (English) vs request (any language): match only when a
     known subject from the request appears in the caption; unknown
     subject = null (cannot judge, never fake a verdict). */
  const ACTIONS={jumping:['ينط','يقفز','قفز','نط','jumping','jump','leaping','saut','saltando','springt','salta','atliyor','прыгает'],running:['يجري','جري','running','run','court','corriendo','lauft','corre','kosuyor','бежит'],sleeping:['نايم','ينام','sleeping','sleep','dormant','durmiendo','schlaft','dorme','uyuyor','спит'],swimming:['يسبح','سباحه','swimming','swim','nage','nadando','schwimmt','nuota','yuzuyor','плавает'],flying:['يطير','طيران','flying','fly','vole','volando','fliegt','vola','ucuyor','летит']};
  const OBJECTS={barrier:['حاجز','حواجز','barrier','barriers','hurdle','hurdles','obstacle','barriere','barrera','hindernis','ostacolo','engel','барьер'],ball:['كوره','كرة','ball','ballon','pelota','palla','top','мяч'],bicycle:['عجله','دراجه','bicycle','bike','velo','bicicleta','fahrrad','bicicletta','bisiklet','велосипед']};
  const hasAny=(text,map)=>Object.entries(map).filter(([,w])=>w.some(x=>norm(text).includes(norm(x)))).map(([k])=>k);
  function captionVerdict(caption, request) {
    const want=subjectsIn(request); if(!caption||!want.length)return null;
    const got=subjectsIn(caption), actions=hasAny(request,ACTIONS), gotActions=hasAny(caption,ACTIONS);
    const objects=hasAny(request,OBJECTS), gotObjects=hasAny(caption,OBJECTS);
    const extraPerson=got.some(x=>!want.includes(x)); if(/\b(not|no|never)\b|مش|لا\s/.test(norm(caption)))missingExtra(); function missingExtra(){}
    const missing=[...want.filter(x=>!got.includes(x)),...actions.filter(x=>!gotActions.includes(x)),...objects.filter(x=>!gotObjects.includes(x))];
    if(extraPerson)missing.push('extra subject not requested'); if(/\b(not|never)\b/.test(norm(caption)))missing.push('negated action'); const countWant=/(\b(two|2|اتنين|اثنين)\b)/.test(norm(request))?2:/(\b(three|3|تلاته|ثلاثه)\b)/.test(norm(request))?3:0; if(countWant&&!new RegExp('\\b('+countWant+'|'+['','one','two','three'][countWant]+')\\b').test(norm(caption)))missing.push('wrong count');
    /* Strict: local caption can REJECT, but only confirms when every
       known subject/action/object is present and no extra person. */
    const match=missing.length===0;
    return {match,want,got,caption,missing,
      issues:match?'':`missing/wrong: ${missing.join(', ')}; caption: ${caption}`,
      correctedPrompt:match?'':`${request}. Show exactly: ${want.join(' and ')}${actions.length?' '+actions.join(' and '):''}${objects.length?' with '+objects.join(' and '):''}. No extra people, no person holding the subject unless requested.`};
  }
  function referenceEditPrompt(descriptions, editText, operation) {
    const refs=descriptions.map((d,i)=>`Reference ${i+1}: ${String(d).slice(0,220)}`).join(' ');
    const rules={outfit:'Dress the person from the person reference in the exact outfit from the outfit reference; preserve the person identity, face, body proportions and pose unless asked otherwise; fit clothing naturally with correct folds, lighting and shadows.',
      background:'Keep the main subject unchanged and replace only the background as requested, matching perspective, lighting, shadows and depth of field.',
      pose:'Keep the same person/subject, identity, clothes and background; change only the pose as requested with anatomically correct limbs and hands.',
      expression:'Keep the same person/subject, identity, clothes, pose and background; change only the facial expression as requested (for example a natural smile), without distorting the face.',
      combine:'Combine the reference images exactly as requested, preserving each referenced subject/object identity and appearance; match scale, perspective, lighting and shadows.'};
    return `Edit request: ${editText}. ${rules[operation]||rules.combine} ${refs} Photorealistic, coherent single image, no extra people or objects, no text, no watermark.`;
  }
  const STOP = new Set(['the','a','an','with','and','of','on','in','is','are','this','that','image','picture','photo','style','cartoon','anime','lego','sitting','standing','wearing','background']);
  function contentTokens(text) {
    return new Set(norm(text).split(/[^a-z\u0600-\u06ff]+/)
      .filter((w) => w.length > 2 && !STOP.has(w)));
  }
  function subjectPreserved(originalCaption, newCaption) {
    if (!originalCaption || !newCaption) return null;
    const want = subjectsIn(originalCaption);
    const got = subjectsIn(newCaption);
    if (want.length) return want.some((w) => got.includes(w));
    /* Unknown subject: content-token overlap, never a free pass. */
    const a = contentTokens(originalCaption);
    const b = contentTokens(newCaption);
    if (!a.size || !b.size) return null;
    return [...a].some((w) => b.has(w));
  }
  function stylePrompt(description, stylePhrase, editText) {
    return `Redraw EXACTLY this same image: ${description}. `
      + `Keep the SAME subject, pose and composition — do not replace the subject with a person or anything else. `
      + (stylePhrase ? `Convert only the art style to: ${stylePhrase}. ` : '')
      + `Edit request: ${editText}`;
  }
  /* Vision worker error detail (v0.7.2): never a bare
     «local-vision-failed» — walk the cause chain and surface the
     cause code/status and the failing URL (model download URL is
     the usual culprit) so the diagnosis is actionable. */
  function formatVisionError(err) {
    const messages = []; let code = ''; let causeCode = ''; let url = '';
    let cur = err; const seen = new Set();
    while (cur && !seen.has(cur)) {
      seen.add(cur);
      const msg = String((cur && cur.message) || cur || '').trim();
      if (msg && !messages.includes(msg)) messages.push(msg);
      const c = String((cur && (cur.code || cur.status || cur.statusCode)) || '');
      if (c && !code) code = c;
      else if (c && c !== code && !causeCode) causeCode = c;
      const u = String((cur && cur.url) || '');
      if (u && !url) url = u;
      if (!url) {
        const m = /https?:\/\/[^\s'")]+/.exec(msg);
        if (m) url = m[0];
      }
      cur = cur && cur.cause;
    }
    if (!causeCode && code && code !== 'local-vision-failed') causeCode = code;
    return {
      code: 'local-vision-failed',
      causeCode: causeCode || code || 'unknown',
      url: url || '',
      message: messages.join(' <- ').slice(0, 400) || 'unknown vision error',
    };
  }
  return { MODEL, subjectsIn, captionVerdict, subjectPreserved, stylePrompt, referenceEditPrompt, formatVisionError };
});
