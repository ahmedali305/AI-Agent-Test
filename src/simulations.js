'use strict';
/* Interactive simulations (v0.7.1): Arduino wiring + blink logic,
   electrical circuit basics, architecture floor plan, math/physics
   graphs — generated as self-contained HTML for the Preview panel. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoSimulations = api;
})(typeof window !== 'undefined' ? window : null, function () {
  function parseSimIntent(text) {
    const t = String(text || '');
    if (!/(محاكاه|محاكاة|simulation|simulate|simulator)/i.test(t)
      && !/(اردوينو|arduino).*(توصيل|wiring|blink|led)/i.test(t)
      && !/(مخطط|floor ?plan).*(شقه|شقة|بيت|منزل|apartment|house)/i.test(t)) return null;
    if (/اردوينو|arduino/i.test(t)) return { type: 'arduino' };
    if (/دائره|دائرة|circuit|كهرب/i.test(t)) return { type: 'circuit' };
    if (/مخطط|floor|عماره|عمارة|شقه|شقة|architecture/i.test(t)) return { type: 'floorplan' };
    if (/رسم بياني|graph|داله|دالة|function|فيزياء|physics/i.test(t)) return { type: 'graph' };
    return { type: 'arduino' };
  }
  const page = (title, body, script) => '<!DOCTYPE html><html><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<title>' + title + '</title><style>'
    + 'body{font-family:system-ui,sans-serif;background:#10131f;color:#e8eaf6;margin:0;padding:14px}'
    + 'h2{margin:0 0 8px;font-size:18px}button{background:#6c4cf1;color:#fff;border:0;'
    + 'border-radius:999px;padding:8px 16px;cursor:pointer;font-size:14px}'
    + 'pre{background:#0008;padding:10px;border-radius:10px;overflow:auto;font-size:12px}'
    + 'label{font-size:13px}input[type=range]{width:140px;vertical-align:middle}'
    + '</style></head><body>' + body
    + (script ? '<script>' + script + '<\/script>' : '') + '</body></html>';

  function arduinoSim() {
    return page('Arduino Blink',
      '<h2>🔌 Arduino — LED Blink (Pin 13)</h2>'
      + '<svg viewBox="0 0 520 300" width="100%">'
      + '<rect x="30" y="60" width="200" height="180" rx="14" fill="#0e7c86"/>'
      + '<text x="130" y="95" fill="#fff" text-anchor="middle" font-weight="bold">ARDUINO UNO</text>'
      + '<circle cx="200" cy="130" r="7" fill="#ffd54f"/><text x="185" y="118" fill="#fff" font-size="11">13</text>'
      + '<circle cx="200" cy="210" r="7" fill="#222"/><text x="178" y="198" fill="#fff" font-size="11">GND</text>'
      + '<path d="M207 130 H330 V110" stroke="#ff5252" stroke-width="4" fill="none"/>'
      + '<rect x="330" y="98" width="70" height="24" rx="6" fill="#c9a86a"/>'
      + '<text x="365" y="90" fill="#e8eaf6" font-size="11" text-anchor="middle">220Ω</text>'
      + '<path d="M400 110 H450" stroke="#ff5252" stroke-width="4"/>'
      + '<circle id="led" cx="465" cy="110" r="17" fill="#551111" stroke="#ff8a80" stroke-width="3"/>'
      + '<text x="465" y="150" fill="#e8eaf6" font-size="11" text-anchor="middle">LED</text>'
      + '<path d="M465 127 V210 H207" stroke="#90a4ae" stroke-width="4" fill="none"/>'
      + '</svg>'
      + '<p><button id="run">▶ Run</button> <label>Delay <input id="delay" type="range" min="100" max="2000" step="100" value="500"> <span id="dv">500</span>ms</label></p>'
      + '<pre>void setup(){ pinMode(13, OUTPUT); }\nvoid loop(){\n  digitalWrite(13, HIGH); delay(DELAY);\n  digitalWrite(13, LOW);  delay(DELAY);\n}</pre>',
      'let on=false,timer=null;const led=document.getElementById("led");'
      + 'const delayEl=document.getElementById("delay");'
      + 'delayEl.oninput=()=>document.getElementById("dv").textContent=delayEl.value;'
      + 'document.getElementById("run").onclick=(e)=>{'
      + 'if(timer){clearInterval(timer);timer=null;e.target.textContent="▶ Run";led.setAttribute("fill","#551111");return;}'
      + 'e.target.textContent="⏸ Stop";'
      + 'const tick=()=>{on=!on;led.setAttribute("fill",on?"#ff1744":"#551111");'
      + 'led.setAttribute("filter",on?"drop-shadow(0 0 14px #ff1744)":"none");};'
      + 'tick();timer=setInterval(tick,Number(delayEl.value));'
      + 'delayEl.onchange=()=>{if(timer){clearInterval(timer);timer=setInterval(tick,Number(delayEl.value));}};};');
  }
  function circuitSim() {
    return page('Electrical Circuit',
      '<h2>⚡ Electrical Circuit — Ohm\'s Law</h2>'
      + '<svg viewBox="0 0 520 240" width="100%">'
      + '<rect x="60" y="90" width="26" height="70" fill="#ffd54f"/>'
      + '<text x="73" y="80" fill="#e8eaf6" text-anchor="middle" font-size="12">Battery</text>'
      + '<path d="M86 100 H220" stroke="#ff5252" stroke-width="4"/>'
      + '<rect x="220" y="88" width="90" height="24" rx="6" fill="#c9a86a"/>'
      + '<text x="265" y="80" fill="#e8eaf6" text-anchor="middle" font-size="12">Resistor</text>'
      + '<path d="M310 100 H420" stroke="#ff5252" stroke-width="4"/>'
      + '<circle id="lamp" cx="445" cy="125" r="24" fill="#333" stroke="#ffd54f" stroke-width="3"/>'
      + '<path d="M445 149 V190 H73 V160" stroke="#90a4ae" stroke-width="4" fill="none"/>'
      + '<line id="sw" x1="150" y1="190" x2="185" y2="172" stroke="#69f0ae" stroke-width="5"/>'
      + '</svg>'
      + '<p><label>Voltage <input id="v" type="range" min="1" max="24" value="9"> <span id="vv">9</span>V</label> '
      + '<label>Resistance <input id="r" type="range" min="10" max="1000" step="10" value="220"> <span id="rv">220</span>Ω</label> '
      + '<button id="toggle">Switch ON/OFF</button></p>'
      + '<pre id="out"></pre>',
      'let closed=true;const $=id=>document.getElementById(id);'
      + 'function calc(){const V=+$("v").value,R=+$("r").value;'
      + '$("vv").textContent=V;$("rv").textContent=R;'
      + 'const I=closed?V/R:0,P=V*I;'
      + '$("out").textContent="I = V/R = "+V+"/"+R+" = "+(I*1000).toFixed(1)+" mA\\nP = V×I = "+P.toFixed(2)+" W";'
      + 'const b=Math.min(1,P/2);$("lamp").setAttribute("fill",closed?"rgba(255,213,79,"+(0.25+0.75*b)+")":"#333");'
      + '$("sw").setAttribute("y2",closed?190:172);}'
      + '$("v").oninput=calc;$("r").oninput=calc;'
      + '$("toggle").onclick=()=>{closed=!closed;calc();};calc();');
  }
  function floorPlanSim() {
    return page('Floor Plan',
      '<h2>🏠 Floor Plan — 2D / 3D-ish</h2>'
      + '<svg id="plan" viewBox="0 0 560 380" width="100%">'
      + '<g id="rooms"></g></svg>'
      + '<p><button id="view3d">Toggle 3D-ish</button> '
      + '<label>Rooms <input id="n" type="range" min="2" max="6" value="4"> <span id="nv">4</span></label></p>'
      + '<pre id="areas"></pre>',
      'const names=["Living","Kitchen","Bedroom","Bathroom","Bedroom 2","Office"];'
      + 'const colors=["#6c4cf1","#0e7c86","#ef6c00","#00897b","#8e24aa","#3949ab"];'
      + 'let iso=false;const $=id=>document.getElementById(id);'
      + 'function draw(){const n=+$("n").value;$("nv").textContent=n;'
      + 'const g=$("rooms");g.innerHTML="";let areas=[];'
      + 'const cols=Math.ceil(Math.sqrt(n)),rows=Math.ceil(n/cols);'
      + 'for(let i=0;i<n;i++){const w=520/cols,h=320/rows;'
      + 'const x=20+(i%cols)*w,y=20+Math.floor(i/cols)*h;'
      + 'const lift=iso?18:0;'
      + 'g.innerHTML+="<polygon points=\\""+x+","+(y-lift)+" "+(x+w-8)+","+(y-lift)+" "+(x+w-8+lift)+","+y+" "+(x+lift)+","+y+"\\" fill=\\""+colors[i]+"\\" opacity=\\"0.55\\"/>"'
      + '+"<rect x=\\""+(x+lift)+"\\" y=\\""+y+"\\" width=\\""+(w-8)+"\\" height=\\""+(h-8)+"\\" fill=\\""+colors[i]+"\\" opacity=\\"0.85\\" rx=\\"6\\"/>"'
      + '+"<text x=\\""+(x+lift+w/2)+"\\" y=\\""+(y+h/2)+"\\" fill=\\"#fff\\" text-anchor=\\"middle\\" font-size=\\"14\\">"+names[i]+"</text>";'
      + 'areas.push(names[i]+": "+(w/40).toFixed(1)+"×"+(h/40).toFixed(1)+" m");}'
      + '$("areas").textContent=areas.join("\\n");}'
      + '$("n").oninput=draw;$("view3d").onclick=()=>{iso=!iso;draw();};draw();');
  }
  function graphSim() {
    return page('Graph',
      '<h2>📈 Math / Physics Graph — y = A·sin(kx)</h2>'
      + '<canvas id="c" width="540" height="300" style="width:100%;background:#0006;border-radius:10px"></canvas>'
      + '<p><label>Amplitude <input id="a" type="range" min="1" max="10" value="5"> <span id="av">5</span></label> '
      + '<label>Frequency <input id="k" type="range" min="1" max="10" value="2"> <span id="kv">2</span></label></p>',
      'const $=id=>document.getElementById(id);const ctx=$("c").getContext("2d");'
      + 'function draw(){const A=+$("a").value,K=+$("k").value;'
      + '$("av").textContent=A;$("kv").textContent=K;'
      + 'ctx.clearRect(0,0,540,300);ctx.strokeStyle="#555";ctx.beginPath();'
      + 'ctx.moveTo(0,150);ctx.lineTo(540,150);ctx.moveTo(270,0);ctx.lineTo(270,300);ctx.stroke();'
      + 'ctx.strokeStyle="#69f0ae";ctx.lineWidth=3;ctx.beginPath();'
      + 'for(let px=0;px<=540;px++){const x=(px-270)/60;const y=150-A*14*Math.sin(K*x);'
      + 'px===0?ctx.moveTo(px,y):ctx.lineTo(px,y);}ctx.stroke();}'
      + '$("a").oninput=draw;$("k").oninput=draw;draw();');
  }
  function buildSim(type) {
    if (type === 'circuit') return { name: 'circuit-sim.html', html: circuitSim() };
    if (type === 'floorplan') return { name: 'floor-plan.html', html: floorPlanSim() };
    if (type === 'graph') return { name: 'graph-sim.html', html: graphSim() };
    return { name: 'arduino-blink.html', html: arduinoSim() };
  }
  return { parseSimIntent, buildSim, arduinoSim, circuitSim, floorPlanSim, graphSim };
});
