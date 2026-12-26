'use strict';
const assert=require('assert');const fs=require('fs');const path=require('path');
const root=path.join(__dirname,'..');const read=f=>fs.readFileSync(path.join(root,f),'utf8').replace(/\r\n/g,'\n');
const main=read('main.js'),app=read('src/app.js');
assert.strictEqual(JSON.parse(read('package.json')).version,'1.1.4');
const dragFn=app.slice(app.indexOf('function makeDraggable'));
const down=dragFn.slice(dragFn.indexOf("el.addEventListener('pointerdown'"),dragFn.indexOf("el.addEventListener('pointermove'"));
assert.ok(!down.includes('dragStart'),'plain click never starts drag');
const move=dragFn.slice(dragFn.indexOf("el.addEventListener('pointermove'"),dragFn.indexOf('const finish'));
assert.ok(move.includes('dragStart({ grabDX, grabDY })'),'drag starts after threshold');
assert.ok(!app.includes('dragMove({'),'renderer coords never position window');
assert.ok(main.includes('screen.getCursorScreenPoint()'),'main polls OS cursor');
assert.ok(main.includes('setInterval'),'cursor poll timer');
assert.ok(main.includes('c.x === orbDrag.lastX'),'stationary cursor = stationary orb');
assert.ok(main.includes('Math.min(Math.max(rawDX, 0), size.width)'),'grab offset clamped inside orb');
// v1.1.4: drag tick moves position only; setBounds size-forcing under
// Windows scaling made the orb sink slowly while dragging up.
const tick=main.slice(main.indexOf('orbDrag.timer = setInterval'),main.indexOf("ipcMain.on('window-drag-move'"));
assert.ok(tick.includes('win.setPosition(Math.round(pos.x), Math.round(pos.y))'),'drag tick setPosition only');
assert.ok(!tick.includes('win.setBounds'),'no setBounds during drag');
assert.ok(main.includes("ipcMain.on('window-drag-move', () => {})"),'renderer move ignored');
assert.ok(fs.existsSync(path.join(root,'RELEASE_NOTES_v1.1.3.md')));
console.log('avatar-drag-v113: click-no-move + OS cursor drag checks passed');
// Workflow: per-OS publish, no release job waiting on macOS queue.
const wf=read('.github/workflows/build.yml');
assert.ok(!wf.includes('needs: build'),'no job waits for all OS builds');
assert.ok(wf.includes('Publish this OS assets'),'each OS publishes itself');
assert.ok(wf.includes('gh release upload')&&wf.includes('--clobber'),'upload own assets');
assert.ok(wf.includes('for attempt in 1 2 3 4 5'),'race-safe publish retry');
console.log('avatar-drag-v113: per-OS publish workflow checks passed');
