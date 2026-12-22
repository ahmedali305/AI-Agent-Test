'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const H = require('../src/device-health.js');
let n = 0; const pass = (name) => { n += 1; console.log(`ok ${n} - ${name}`); };

for (const q of ['عرفني حالة الجهاز', 'حالة الرامات ايه؟', 'شوف CPU', 'راجع حالة الجهاز',
  'في مشكلة في البطارية؟', 'حرارة الجهاز كام', 'check device health', 'how is the battery',
  'CPU', 'الرامات']) assert.ok(H.isHealthRequest(q), q);
for (const q of ['ازاي أصلح البطارية', 'how to fix my cpu', 'اشرح الرامات', 'ارسم صورة جهاز',
  'افتح كروم', '']) assert.ok(!H.isHealthRequest(q), q);
pass('on-demand health intent, how-to excluded');

const good = { cpu: { model: 'X', cores: 8, usagePct: 20 }, ram: { totalGB: 16, freeGB: 8, usedPct: 50 },
  disk: { totalGB: 500, freeGB: 200 }, battery: { present: true, percent: 80, charging: true, healthPct: 95 },
  temperatureC: 55, uptimeHours: 10 };
assert.strictEqual(H.evaluate(good).status, 'good');
const bad = { cpu: { usagePct: 97 }, ram: { totalGB: 16, freeGB: 1, usedPct: 94 },
  disk: { totalGB: 500, freeGB: 10 }, battery: { present: true, percent: 8, charging: false, healthPct: 55 },
  temperatureC: 95, uptimeHours: 400 };
const ev = H.evaluate(bad);
assert.strictEqual(ev.status, 'critical');
assert.ok(ev.issues.length >= 6, JSON.stringify(ev.issues));
assert.ok(ev.score < 40);
const warn = H.evaluate({ cpu: { usagePct: 80 }, battery: { present: true, percent: 15, charging: false, healthPct: 90 } });
assert.strictEqual(warn.status, 'warning');
pass('thresholds cpu/ram/disk/battery/health/temp/uptime');

const ar = H.formatReport(bad, 'ar');
assert.ok(ar.includes('حالة الجهاز') && ar.includes('المعالج') && ar.includes('البطارية') && ar.includes('95°C'));
assert.ok(ar.includes('وصّل الشاحن'));
const en = H.formatReport(good, 'en');
assert.ok(en.includes('Device health') && en.includes('No visible problems'));
const noSensors = H.formatReport({ cpu: { usagePct: null }, battery: null, temperatureC: null }, 'ar');
assert.ok(noSensors.includes('مش متاحة'), 'unavailable honest, no fake zeros');
assert.ok(!noSensors.includes('CPU: 0%'));
for (const lang of ['fr', 'es', 'de', 'it', 'tr', 'ru', 'ja', 'zh', 'ko']) {
  assert.ok(H.formatReport(good, lang).length > 40, lang);
}
pass('localized report ar/en/11, honest unavailable');

const main = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
const app = fs.readFileSync(path.join(__dirname, '..', 'src/app.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '..', 'src/index.html'), 'utf8');
assert.ok(main.includes("ipcMain.handle('device-health'"), 'health IPC');
assert.ok(main.includes("error: 'permission-required'"), 'main enforces permission');
assert.ok(main.includes('Win32_Battery') && main.includes('MSAcpi_ThermalZoneTemperature'), 'Windows WMI battery+temp');
assert.ok(main.includes('/sys/class/power_supply') && main.includes('/sys/class/thermal'), 'Linux sysfs');
assert.ok(!/setInterval\([^)]*deviceHealth/.test(app), 'no background polling');
assert.ok(app.includes('DeviceHealth.isHealthRequest(text)'), 'chat on-demand wiring');
assert.ok(app.includes('healthPermissionPrompt'), 'permission prompt');
assert.ok(html.includes('id="deviceHealthToggle"'), 'settings toggle');
assert.ok(!html.includes('healthDashboard'), 'no permanent dashboard');
pass('wiring: permission in main, on-demand only, no dashboard');
console.log(`device-health: ${n} checks passed`);

/* v0.9.2 deeper mock (Ahmed's Windows shape) */
const deep = { platform: 'Windows 11', deviceModel: 'Lenovo Legion',
  cpu: { model: '12th Gen Intel Core i7-12700H', cores: 20, usagePct: 16, speedMHz: 2700 },
  ram: { totalGB: 16.8, freeGB: 2.9, usedPct: 83 },
  gpu: { name: 'NVIDIA RTX 3060', vramGB: 6, temperatureC: 61, utilizationPct: 12, driverVersion: '551.1' },
  disk: { totalGB: 227.8, freeGB: 15.1 },
  drives: [{ name: 'C:', totalGB: 227.8, freeGB: 15.1 }, { name: 'D:', totalGB: 500, freeGB: 200 }],
  physicalDisks: [{ model: 'Samsung SSD', mediaType: 'SSD', sizeGB: 250, healthStatus: 'Healthy' },
                  { model: 'WD HDD', mediaType: 'HDD', sizeGB: 500, healthStatus: 'Unhealthy' },
                  { model: 'Mystery', healthStatus: 'Unknown' }],
  battery: { present: true, percent: 72, charging: true, healthPct: 88, designCapacityMWh: 80000, fullCapacityMWh: 70400, cycleCount: 1200, estimatedRuntimeMin: 180 },
  temperatureC: null, temperatureZonesC: [],
  topProcesses: [{ name: 'chrome', pid: 42, cpuPct: 22, ramMB: 2400 }],
  network: { online: true, wifiSignalPct: 84, interfaces: [{ name: 'Wi-Fi', ipv4: '192.168.1.5', speedMbps: 866 }] },
  uptimeHours: 11 };
const deepAr = H.formatReport(deep, 'ar');
for (const needle of ['كارت الشاشة', 'RTX 3060', 'الأقراص', 'C:', 'SMART', 'دورات الشحن 1200', 'السعة الأصلية 80000', 'أعلى البرامج', 'chrome', 'Wi-Fi 84%', 'توصيات', 'مش متاحة']) {
  assert.ok(deepAr.includes(needle), 'deep ar missing: ' + needle);
}
const deepEv = H.evaluate(deep);
assert.ok(deepEv.issues.some((i) => i.code === 'disk-smart'), 'SMART unhealthy flagged');
assert.ok(deepEv.issues.some((i) => i.code === 'battery-cycles-high'), 'cycles flagged');
assert.ok(deepEv.issues.some((i) => i.code === 'drive-low'), 'C drive low flagged');
assert.ok(H.isHealthRequest('حالة كارت الشاشة ايه'), 'gpu intent');
assert.ok(H.isHealthRequest('افحص الشبكة'), 'network intent');
const mainSrc = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
for (const needle of ['BatteryCycleCount', 'Get-PhysicalDisk', 'Win32_VideoController', 'Win32_PerfFormattedData_PerfProc_Process', 'Get-NetAdapter', 'netsh wlan', 'nvidia-smi', 'unixTopProcesses']) {
  assert.ok(mainSrc.includes(needle), 'main deeper missing: ' + needle);
}
pass('v0.9.2 deeper report + SMART/cycles/gpu/process/network');
console.log(`device-health deeper: ok`);

assert.ok(!H.isHealthRequest('what is RAM?'), 'educational what-is excluded');
assert.strictEqual(deepEv.issues.filter((i) => i.code === 'drive-low' || i.code === 'disk-low').length, 1, 'no double disk count');
assert.strictEqual(deepEv.issues.filter((i) => i.code === 'disk-smart').length, 1, 'Unknown SMART silent, Unhealthy flagged once');
pass('review blockers: no index SMART, no double count, Unknown silent, what-is excluded');
