'use strict';
/* v0.9.2 deeper device health (Ahmed): ON DEMAND ONLY. Nothing here runs
   or displays until he asks («عرفني حالة الجهاز / الرامات / CPU»)
   and grants access. Pure logic: request detection, warning
   thresholds, localized report. Metric collection lives in main. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoDeviceHealth = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const norm = (s) => String(s || '').toLowerCase()
    .replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/[ً-ٰٟ]/g, '').replace(/\s+/g, ' ').trim();

  /* A health request names a device part AND asks about its state,
     or asks for a device review outright. How-to/explain questions
     stay chat («ازاي أصلح البطارية» must not trigger a scan). */
  function isHealthRequest(text) {
    const s = norm(text);
    if (!s) return false;
    if (/(ازاي|كيفاش|how (to|do|can)|اشرح|explain|يعني ايه|what does|what is|what's|صلح|اصلح|fix|repair|اشتري|buy|replace|سعر|price|psychology|علم نفس)/.test(s) || /(^|\s)(غير|بدل)(\s|$)/.test(s)) return false;
    const part = /(الجهاز|جهازي|اللابتوب|الكمبيوتر|الرامات|رام|ram|memory|cpu|المعالج|البطاريه|بطاريه|battery|الحراره|حراره|temperature|temp|الديسك|الهارد|disk|storage|المساحه|كارت الشاشه|gpu|الشبكه|network|العمليات|processes|smart|device|system|ordinateur|ordenador|gerät|batería|batterie|akku|温度|电池|배터리|батаре)/.test(s);
    if (!part) return false;
    const ask = /(حاله|عرفني|قولي|شوف|راجع|افحص|فحص|check|status|health|report|تقرير|في مشكله|مشكله|كويس|تمام|عامل ايه|اخبار|كام|قد ايه|اد ايه|نسبه|how is|show|tell me|review|diagnos|état|estado|zustand|状态|상태|состояние)/.test(s);
    if (ask) return true;
    /* Bare part names as a command: «CPU» / «الرامات» alone. */
    return /^(cpu|ram|battery|temperature|temp|disk|الرامات|المعالج|البطاريه|الحراره|الجهاز)$/.test(s);
  }

  const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
  const clampPct = (v) => { const n = num(v); return n === null ? null : Math.min(100, Math.max(0, Math.round(n))); };

  /* Warning thresholds. Returns issues [{code,severity,value}] and
     an overall status. Unavailable sensors never become fake zeros. */
  function evaluate(m) {
    m = m || {};
    const issues = [];
    const add = (code, severity, value) => issues.push({ code, severity, value });
    const cpu = clampPct(m.cpu && m.cpu.usagePct);
    if (cpu !== null && cpu >= 90) add('cpu-critical', 'critical', cpu);
    else if (cpu !== null && cpu >= 75) add('cpu-high', 'warning', cpu);
    const ramUsed = clampPct(m.ram && m.ram.usedPct);
    if (ramUsed !== null && ramUsed >= 92) add('ram-critical', 'critical', ramUsed);
    else if (ramUsed !== null && ramUsed >= 85) add('ram-high', 'warning', ramUsed);
    const hasDrives = Array.isArray(m.drives) && m.drives.length > 0;
    const diskFreePct = m.disk && m.disk.totalGB > 0
      ? Math.round((m.disk.freeGB / m.disk.totalGB) * 100) : null;
    if (!hasDrives && diskFreePct !== null && diskFreePct <= 5) add('disk-critical', 'critical', diskFreePct);
    else if (!hasDrives && diskFreePct !== null && diskFreePct <= 10) add('disk-low', 'warning', diskFreePct);
    const bat = m.battery || null;
    if (bat && bat.present) {
      const pct = clampPct(bat.percent);
      if (pct !== null && !bat.charging && !bat.onAc && pct <= 10) add('battery-critical', 'critical', pct);
      else if (pct !== null && !bat.charging && !bat.onAc && pct <= 20) add('battery-low', 'warning', pct);
      const health = clampPct(bat.healthPct);
      if (health !== null && health < 60) add('battery-health-critical', 'critical', health);
      else if (health !== null && health < 80) add('battery-health-low', 'warning', health);
    }
    const temp = num(m.temperatureC);
    if (temp !== null && temp >= 90) add('temp-critical', 'critical', Math.round(temp));
    else if (temp !== null && temp >= 80) add('temp-high', 'warning', Math.round(temp));
    for (const d of (Array.isArray(m.drives) ? m.drives : [])) {
      const fp = d && d.totalGB > 0 ? Math.round((d.freeGB / d.totalGB) * 100) : null;
      if (fp !== null && fp <= 5) add('drive-critical', 'critical', `${d.name || ''} ${fp}`.trim());
      else if (fp !== null && fp <= 10) add('drive-low', 'warning', `${d.name || ''} ${fp}`.trim());
    }
    for (const d of (Array.isArray(m.physicalDisks) ? m.physicalDisks : [])) {
      const hs = String((d && d.healthStatus) || '').toLowerCase();
      if (/unhealthy|failed|critical|bad/.test(hs)) add('disk-smart', 'critical', d.model || hs);
      else if (/warning|degraded/.test(hs)) add('disk-smart', 'warning', d.model || hs);
      /* Healthy/Unknown/empty: silent — no false SMART alarm. */
    }
    const gpuTemp = num(m.gpu && m.gpu.temperatureC);
    if (gpuTemp !== null && gpuTemp >= 90) add('gpu-temp-critical', 'critical', Math.round(gpuTemp));
    else if (gpuTemp !== null && gpuTemp >= 82) add('gpu-temp-high', 'warning', Math.round(gpuTemp));
    const cycles = num(m.battery && m.battery.cycleCount);
    if (cycles !== null && cycles >= 1000) add('battery-cycles-high', 'warning', Math.round(cycles));
    const topRam = Array.isArray(m.topProcesses) && m.topProcesses[0] ? num(m.topProcesses[0].ramMB) : null;
    if (topRam !== null && m.ram && m.ram.totalGB > 0 && topRam / 1024 >= m.ram.totalGB * 0.4) add('process-ram-high', 'warning', m.topProcesses[0].name || '');
    if (m.network && m.network.online === false) add('network-offline', 'warning', '');
    const up = num(m.uptimeHours);
    if (up !== null && up >= 24 * 14) add('uptime-long', 'warning', Math.round(up / 24));
    const status = issues.some((i) => i.severity === 'critical') ? 'critical'
      : issues.length ? 'warning' : 'good';
    const score = Math.max(0, 100
      - issues.filter((i) => i.severity === 'critical').length * 35
      - issues.filter((i) => i.severity === 'warning').length * 15);
    return { status, score, issues, diskFreePct };
  }

  const L = {
    ar: { title: '🩺 حالة الجهاز', overall: 'الحالة العامة', good: 'كويسة ✅', warning: 'في تنبيهات ⚠️', critical: 'في مشكلة محتاجة انتباه 🔴', cpu: 'المعالج CPU', ram: 'الرامات', disk: 'المساحة', battery: 'البطارية', temp: 'الحرارة', uptime: 'شغال من', hours: 'ساعة', free: 'فاضي', used: 'مستخدم', charging: 'بيشحن', notCharging: 'مش بيشحن', plugged: 'على الشاحن', health: 'صحة البطارية', unavailable: 'مش متاحة من نظام التشغيل', noBattery: 'مفيش بطارية (جهاز مكتبي غالبًا)', issues: 'التنبيهات', noIssues: 'مفيش مشاكل ظاهرة دلوقتي ✅', cores: 'نواة' },
    en: { title: '🩺 Device health', overall: 'Overall', good: 'Good ✅', warning: 'Warnings ⚠️', critical: 'Needs attention 🔴', cpu: 'CPU', ram: 'RAM', disk: 'Disk', battery: 'Battery', temp: 'Temperature', uptime: 'Uptime', hours: 'h', free: 'free', used: 'used', charging: 'charging', notCharging: 'not charging', plugged: 'plugged in', health: 'battery health', unavailable: 'not exposed by the OS', noBattery: 'no battery (likely a desktop)', issues: 'Warnings', noIssues: 'No visible problems right now ✅', cores: 'cores' },
    fr: { title: '🩺 État de l’appareil', overall: 'État général', good: 'Bon ✅', warning: 'Alertes ⚠️', critical: 'Attention requise 🔴', cpu: 'Processeur', ram: 'RAM', disk: 'Disque', battery: 'Batterie', temp: 'Température', uptime: 'Allumé depuis', hours: 'h', free: 'libre', used: 'utilisé', charging: 'en charge', notCharging: 'pas en charge', health: 'santé batterie', unavailable: 'non exposé par le système', noBattery: 'pas de batterie', issues: 'Alertes', noIssues: 'Aucun problème visible ✅', cores: 'cœurs' },
    es: { title: '🩺 Estado del dispositivo', overall: 'Estado general', good: 'Bien ✅', warning: 'Avisos ⚠️', critical: 'Necesita atención 🔴', cpu: 'CPU', ram: 'RAM', disk: 'Disco', battery: 'Batería', temp: 'Temperatura', uptime: 'Encendido hace', hours: 'h', free: 'libre', used: 'usado', charging: 'cargando', notCharging: 'sin cargar', health: 'salud de batería', unavailable: 'no expuesto por el sistema', noBattery: 'sin batería', issues: 'Avisos', noIssues: 'Sin problemas visibles ✅', cores: 'núcleos' },
    de: { title: '🩺 Gerätestatus', overall: 'Gesamt', good: 'Gut ✅', warning: 'Warnungen ⚠️', critical: 'Achtung nötig 🔴', cpu: 'CPU', ram: 'RAM', disk: 'Festplatte', battery: 'Akku', temp: 'Temperatur', uptime: 'Läuft seit', hours: 'Std.', free: 'frei', used: 'belegt', charging: 'lädt', notCharging: 'lädt nicht', health: 'Akku-Gesundheit', unavailable: 'vom System nicht bereitgestellt', noBattery: 'kein Akku', issues: 'Warnungen', noIssues: 'Keine sichtbaren Probleme ✅', cores: 'Kerne' },
    it: { title: '🩺 Stato del dispositivo', overall: 'Stato generale', good: 'Buono ✅', warning: 'Avvisi ⚠️', critical: 'Richiede attenzione 🔴', cpu: 'CPU', ram: 'RAM', disk: 'Disco', battery: 'Batteria', temp: 'Temperatura', uptime: 'Acceso da', hours: 'h', free: 'libero', used: 'usato', charging: 'in carica', notCharging: 'non in carica', health: 'salute batteria', unavailable: 'non esposto dal sistema', noBattery: 'nessuna batteria', issues: 'Avvisi', noIssues: 'Nessun problema visibile ✅', cores: 'core' },
    tr: { title: '🩺 Cihaz durumu', overall: 'Genel durum', good: 'İyi ✅', warning: 'Uyarılar ⚠️', critical: 'Dikkat gerekli 🔴', cpu: 'İşlemci', ram: 'RAM', disk: 'Disk', battery: 'Pil', temp: 'Sıcaklık', uptime: 'Açık süresi', hours: 'saat', free: 'boş', used: 'kullanılan', charging: 'şarj oluyor', notCharging: 'şarj olmuyor', health: 'pil sağlığı', unavailable: 'sistem tarafından sunulmuyor', noBattery: 'pil yok', issues: 'Uyarılar', noIssues: 'Görünür sorun yok ✅', cores: 'çekirdek' },
    ru: { title: '🩺 Состояние устройства', overall: 'Общее состояние', good: 'Хорошо ✅', warning: 'Предупреждения ⚠️', critical: 'Требуется внимание 🔴', cpu: 'Процессор', ram: 'Память', disk: 'Диск', battery: 'Батарея', temp: 'Температура', uptime: 'Работает', hours: 'ч', free: 'свободно', used: 'занято', charging: 'заряжается', notCharging: 'не заряжается', health: 'здоровье батареи', unavailable: 'система не предоставляет', noBattery: 'батареи нет', issues: 'Предупреждения', noIssues: 'Видимых проблем нет ✅', cores: 'ядер' },
    ja: { title: '🩺 デバイスの状態', overall: '全体', good: '良好 ✅', warning: '警告 ⚠️', critical: '注意が必要 🔴', cpu: 'CPU', ram: 'RAM', disk: 'ディスク', battery: 'バッテリー', temp: '温度', uptime: '稼働時間', hours: '時間', free: '空き', used: '使用中', charging: '充電中', notCharging: '充電していません', health: 'バッテリー健全性', unavailable: 'OSが公開していません', noBattery: 'バッテリーなし', issues: '警告', noIssues: '目立った問題はありません ✅', cores: 'コア' },
    zh: { title: '🩺 设备状态', overall: '总体', good: '良好 ✅', warning: '有警告 ⚠️', critical: '需要关注 🔴', cpu: 'CPU', ram: '内存', disk: '磁盘', battery: '电池', temp: '温度', uptime: '已运行', hours: '小时', free: '可用', used: '已用', charging: '充电中', notCharging: '未充电', health: '电池健康', unavailable: '系统未提供', noBattery: '无电池', issues: '警告', noIssues: '暂无明显问题 ✅', cores: '核' },
    ko: { title: '🩺 기기 상태', overall: '전체 상태', good: '좋음 ✅', warning: '경고 ⚠️', critical: '주의 필요 🔴', cpu: 'CPU', ram: 'RAM', disk: '디스크', battery: '배터리', temp: '온도', uptime: '켜진 지', hours: '시간', free: '여유', used: '사용 중', charging: '충전 중', notCharging: '충전 안 함', health: '배터리 건강', unavailable: 'OS가 제공하지 않음', noBattery: '배터리 없음', issues: '경고', noIssues: '눈에 띄는 문제 없음 ✅', cores: '코어' },
  };
  const ISSUE = {
    ar: { 'cpu-critical': 'المعالج مضغوط جدًا ({v}%) — اقفل البرامج التقيلة', 'cpu-high': 'استخدام المعالج عالي ({v}%)', 'ram-critical': 'الرامات مليانة تقريبًا ({v}%) — اقفل تابات وبرامج', 'ram-high': 'استخدام الرامات عالي ({v}%)', 'disk-critical': 'المساحة الفاضية قليلة جدًا ({v}%) — فضّي مساحة', 'disk-low': 'المساحة الفاضية قليلة ({v}%)', 'battery-critical': 'البطارية قربت تخلص ({v}%) — وصّل الشاحن', 'battery-low': 'البطارية قليلة ({v}%)', 'battery-health-critical': 'صحة البطارية ضعيفة ({v}%) — غالبًا محتاجة تتغير', 'battery-health-low': 'صحة البطارية نازلة ({v}%)', 'temp-critical': 'الحرارة عالية جدًا ({v}°C) — وقّف الشغل التقيل واتأكد من التهوية', 'temp-high': 'الحرارة عالية ({v}°C)', 'uptime-long': 'الجهاز شغال من {v} يوم — ريستارت هيفيد', 'drive-critical': 'قرص {v}% فاضي بس — فضّي مساحة فورًا', 'drive-low': 'قرص {v}% فاضي — المساحة قليلة', 'disk-smart': 'صحة القرص {v} مش سليمة (SMART) — اعمل نسخة احتياطية وافحصه', 'gpu-temp-critical': 'حرارة كارت الشاشة عالية جدًا ({v}°C)', 'gpu-temp-high': 'حرارة كارت الشاشة عالية ({v}°C)', 'battery-cycles-high': 'دورات شحن البطارية كتير ({v}) — عمرها بيقل', 'process-ram-high': 'برنامج {v} واكل جزء كبير من الرامات', 'network-offline': 'الشبكة مش متصلة' },
    en: { 'cpu-critical': 'CPU is maxed out ({v}%) — close heavy apps', 'cpu-high': 'CPU usage is high ({v}%)', 'ram-critical': 'RAM is nearly full ({v}%) — close tabs/apps', 'ram-high': 'RAM usage is high ({v}%)', 'disk-critical': 'Disk space is critically low ({v}% free) — free up space', 'disk-low': 'Disk space is low ({v}% free)', 'battery-critical': 'Battery is almost empty ({v}%) — plug in', 'battery-low': 'Battery is low ({v}%)', 'battery-health-critical': 'Battery health is poor ({v}%) — likely needs replacing', 'battery-health-low': 'Battery health is declining ({v}%)', 'temp-critical': 'Temperature is very high ({v}°C) — stop heavy work, check vents', 'temp-high': 'Temperature is high ({v}°C)', 'uptime-long': 'Running for {v} days — a restart would help', 'drive-critical': 'Drive {v}% free only — free space now', 'drive-low': 'Drive {v}% free — space is low', 'disk-smart': 'Drive {v} health is not OK (SMART) — back up and check it', 'gpu-temp-critical': 'GPU temperature is very high ({v}°C)', 'gpu-temp-high': 'GPU temperature is high ({v}°C)', 'battery-cycles-high': 'Battery cycle count is high ({v})', 'process-ram-high': '{v} is using a large share of RAM', 'network-offline': 'Network is offline' },
  };
  function issueText(code, value, lang) {
    const dict = ISSUE[lang] || ISSUE.en;
    return (dict[code] || code).replace('{v}', value);
  }
  const X = {
    ar: { gpu: 'كارت الشاشة GPU', drives: 'الأقراص', processes: 'أعلى البرامج استهلاكًا', network: 'الشبكة', online: 'كارت شبكة شغال', offline: 'مفيش كارت شبكة شغال', cycles: 'دورات الشحن', design: 'السعة الأصلية', fullCap: 'السعة الحالية الكاملة', runtime: 'الوقت المتبقي تقريبًا', minutes: 'دقيقة', voltage: 'جهد التصميم', speed: 'السرعة', recommendations: 'توصيات', recGood: 'الجهاز شكله كويس — كمل زي ما انت، وريستارت كل كام يوم بيفرق.', device: 'الجهاز', os: 'النظام', physical: 'الأقراص الفيزيائية (SMART)' },
    en: { gpu: 'GPU', drives: 'Drives', processes: 'Top processes', network: 'Network', online: 'adapter active', offline: 'no active adapter', cycles: 'charge cycles', design: 'design capacity', fullCap: 'full-charge capacity', runtime: 'estimated time left', minutes: 'min', voltage: 'design voltage', speed: 'speed', recommendations: 'Recommendations', recGood: 'Looks healthy — keep going; a restart every few days helps.', device: 'Device', os: 'OS', physical: 'Physical disks (SMART)' },
  };
  function formatReport(m, lang) {
    const l = L[lang] || L.en;
    const x = X[lang] || X.en;
    const ev = evaluate(m);
    const lines = [l.title, `${l.overall}: ${l[ev.status]} (${ev.score}/100)`];
    if (m.deviceModel) lines.push(`• ${x.device}: ${m.deviceModel}`);
    if (m.platform) lines.push(`• ${x.os}: ${m.platform}`);
    const cpuPct = clampPct(m.cpu && m.cpu.usagePct);
    lines.push(`• ${l.cpu}: ${cpuPct === null ? l.unavailable : cpuPct + '%'}${m.cpu && m.cpu.model ? ' — ' + m.cpu.model : ''}${m.cpu && m.cpu.cores ? ` (${m.cpu.cores} ${l.cores})` : ''}${m.cpu && m.cpu.speedMHz ? ` — ${x.speed} ${(m.cpu.speedMHz / 1000).toFixed(2)} GHz` : ''}`);
    if (m.ram && m.ram.totalGB) lines.push(`• ${l.ram}: \u2066${m.ram.usedPct}%\u2069 ${l.used} — \u2066${m.ram.freeGB}/${m.ram.totalGB} GB\u2069 ${l.free}`);
    if (m.gpu && m.gpu.name) lines.push(`• ${x.gpu}: ${m.gpu.name}${m.gpu.vramGB ? ` — ${m.gpu.vramGB} GB VRAM` : ''}${m.gpu.utilizationPct !== null && m.gpu.utilizationPct !== undefined ? ` — ${m.gpu.utilizationPct}%` : ''}${m.gpu.temperatureC !== null && m.gpu.temperatureC !== undefined ? ` — ${Math.round(m.gpu.temperatureC)}°C` : ''}${m.gpu.driverVersion ? ` — driver ${m.gpu.driverVersion}` : ''}`);
    if (Array.isArray(m.drives) && m.drives.length) {
      lines.push(`• ${x.drives}:`);
      for (const d of m.drives.slice(0, 8)) {
        const fp = d.totalGB > 0 ? Math.round((d.freeGB / d.totalGB) * 100) : null;
        lines.push(`  - ${d.name || '?'}: \u2066${d.freeGB}/${d.totalGB} GB\u2069 ${l.free}${fp === null ? '' : ` (\u2066${fp}%\u2069)`}`);
      }
      if (Array.isArray(m.physicalDisks) && m.physicalDisks.length) {
        lines.push(`• ${x.physical}:`);
        for (const d of m.physicalDisks.slice(0, 6)) lines.push(`  - ${d.model || '?'}${d.mediaType ? ' (' + d.mediaType + ')' : ''}${d.sizeGB ? ` — \u2066${d.sizeGB} GB\u2069` : ''}${d.healthStatus ? ' — SMART: ' + d.healthStatus : ''}`);
      }
    } else if (m.disk && m.disk.totalGB) lines.push(`• ${l.disk}: ${m.disk.freeGB}/${m.disk.totalGB} GB ${l.free} (${ev.diskFreePct}%)`);
    if (m.battery && m.battery.present) {
      const b = m.battery;
      lines.push(`• ${l.battery}: ${b.percent === null || b.percent === undefined ? l.unavailable : '\u2066' + b.percent + '%\u2069'} — ${b.charging ? l.charging : b.onAc ? (l.plugged || l.charging) : l.notCharging}${b.healthPct !== null && b.healthPct !== undefined ? ` — ${l.health} \u2066${b.healthPct}%\u2069` : ''}`);
      const det = [];
      if (b.designCapacityMWh) det.push(`${x.design} ${b.designCapacityMWh} mWh`);
      if (b.fullCapacityMWh) det.push(`${x.fullCap} ${b.fullCapacityMWh} mWh`);
      if (b.cycleCount !== null && b.cycleCount !== undefined) det.push(`${x.cycles} ${b.cycleCount}`);
      if (b.estimatedRuntimeMin) det.push(`${x.runtime} ${b.estimatedRuntimeMin} ${x.minutes}`);
      if (b.voltageV) det.push(`${x.voltage} ${b.voltageV}V`);
      if (b.name) det.push(b.name);
      if (det.length) lines.push(`  ${det.join(' — ')}`);
    } else if (m.battery && m.battery.present === false) lines.push(`• ${l.battery}: ${l.noBattery}`);
    else lines.push(`• ${l.battery}: ${l.unavailable}`);
    lines.push(`• ${l.temp}: ${m.temperatureC === null || m.temperatureC === undefined ? l.unavailable : Math.round(m.temperatureC) + '°C'}${Array.isArray(m.temperatureZonesC) && m.temperatureZonesC.length > 1 ? ` (${m.temperatureZonesC.map((t) => Math.round(t) + '°').join(' / ')})` : ''}`);
    if (Array.isArray(m.topProcesses) && m.topProcesses.length) {
      lines.push(`• ${x.processes}:`);
      for (const pr of m.topProcesses.slice(0, 5)) lines.push(`  - ${pr.name}${pr.pid ? ' (' + pr.pid + ')' : ''}: ${pr.cpuPct === null || pr.cpuPct === undefined ? '' : 'CPU ' + pr.cpuPct + '% — '}RAM ${pr.ramMB} MB`);
    }
    if (m.network) {
      const nets = Array.isArray(m.network.interfaces) ? m.network.interfaces.slice(0, 4) : [];
      lines.push(`• ${x.network}: ${m.network.online ? x.online : x.offline}${m.network.wifiSignalPct !== null && m.network.wifiSignalPct !== undefined ? ` — Wi-Fi ${m.network.wifiSignalPct}%` : ''}${nets.length ? ' — ' + nets.map((n) => `${n.name}${n.ipv4 ? ' ' + n.ipv4 : ''}${n.speedMbps ? ' ' + n.speedMbps + 'Mbps' : ''}`).join(' | ') : ''}`);
    }
    if (m.uptimeHours !== null && m.uptimeHours !== undefined) lines.push(`• ${l.uptime}: ${m.uptimeHours} ${l.hours}`);
    if (ev.issues.length) {
      lines.push(`${l.issues}:`);
      for (const i of ev.issues) lines.push(`${i.severity === 'critical' ? '🔴' : '⚠️'} ${issueText(i.code, i.value, lang)}`);
      lines.push(`${x.recommendations}:`);
      for (const i of ev.issues.slice(0, 5)) lines.push(`- ${lang === 'ar' ? 'اعمل كده: ' : 'Do this: '}${issueText(i.code, i.value, lang)}`);
    } else lines.push(l.noIssues, `${x.recommendations}: ${x.recGood}`);
    return lines.join(String.fromCharCode(10));
  }
  return { isHealthRequest, evaluate, formatReport, issueText, LABELS: L };
});
