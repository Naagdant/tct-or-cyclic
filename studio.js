// Designer controls share the engineering form's state, time and annual result.
function mountStudio({state,change,preset,add,remove,stop,cutoff}) {
  const $=id=>document.getElementById(id);
  const icons={
    tank:'M5 6Q15 0 25 6V24Q15 30 5 24ZM5 6Q15 12 25 6M5 12Q15 17 25 12M5 19Q15 24 25 19',
    parapet:'M2 8H28V24H2ZM2 16H28M10 8V16M20 16V24',
    chimney:'M9 26V9H21V26ZM7 5H23V9H7ZM5 26H25M9 15H21M9 21H21',
    building:'M4 27V4H19V27M19 12H26V27M1 27H29M9 10H14M9 15H14M9 20H14'
  };
  const names={tank:'Water tank',parapet:'Wall',chimney:'Chimney',building:'Building'};
  document.body.insertAdjacentHTML('afterbegin',`
  <nav id="studioNav"><strong><svg width="33" height="33" viewBox="0 0 36 36"><circle cx="23" cy="10" r="8" fill="#ffb841"/><path fill="#10766b" d="M7 12H32L26 31H1Z"/><path stroke="white" d="M5 21H30M15 12L9 31M24 12L18 31"/></svg>RoofScreen</strong>
  <div><button id="designer">Designer</button><button id="expert">Engineering</button></div></nav>
  <div id="studio">
   <div class="shead"><div><h1>Rooftop designer</h1><p id="summaryRoof"></p></div><button id="locationBtn"></button></div>
   <div id="workspace">
    <div class="sheet" id="tools"><label>Start with an example<select id="examples"></select></label>
    <hr><b>Add an obstacle</b><div id="palette">${Object.keys(icons).map(k=>`<button data-kind="${k}"><svg viewBox="0 0 30 30"><path d="${icons[k]}"/></svg>${names[k]}</button>`).join('')}</div>
    <p id="hint"></p><div id="editor"><hr><select id="chosen" aria-label="Active obstacle"></select>
    <label>Position<select id="edge"><option value="south">Front</option><option value="west">West</option><option value="east">East</option></select></label>
    ${[['h','Height'],['dist','Gap from panels']].map(([k,t])=>`<label>${t}<output id="val${k}"></output><input type="range" min=".1" step=".1" id="slide${k}"></label>`).join('')}
    <button id="erase">Remove obstacle</button></div>
    <hr><button id="precise">Edit measurements ↗</button></div>
    <div id="stage" class="sheet">
     <div id="scene"><canvas id="roof3" aria-label="Roof model. Move obstacles by dragging or use the position and measurement controls."></canvas>
     <div class="floater"><button id="persp">3D</button><button id="planBtn">Top</button></div>
     <span id="shaded"></span><small id="gesture">Drag an object to move it · Drag the roof to rotate</small></div>
     <div id="transport"><button id="animate">▶ Play day</button>
     <label><span id="dateText"></span><input aria-label="Day of year" id="dateRange" type="range" min="0"></label>
     <label><span id="timeText"></span><input aria-label="Local time" id="timeRange" type="range" min="0"></label></div>
    <button id="quick"></button></div>
    <div class="sheet" id="decision"><small>ANNUAL RECOMMENDATION</small>
    <h2 id="choice" aria-live="polite"></h2><p id="reason"></p><div id="stats">
    <hr><b>Compare layouts</b><p>Annual row imbalance · lower is better</p>
    <div id="indices"></div>
    <p id="comparison"></p><p id="what" hidden></p><hr>
    <button id="wireBtn">View wiring diagram</button><button id="pdfBtn">Download PDF ↓</button>
    </div><p id="assume"></p><button id="config">Site &amp; cost settings ↗</button></div>
   </div>
   <p id="foot">This screen compares two layouts for a single tilted 9 × 9 array. In the study, conventional TCT was preferable on 69–77% of simulated roofs at dealer cable prices. Your result depends on your inputs. No site-specific payback is calculated.</p>
  </div>`);
  document.body.append($('diagram'));
  let active=0,yaw=.58,top=false,drag=null,project,targets=[],camera;
  const canvas=$('roof3'),ctx=canvas.getContext('2d');
  const roof=()=>state().st;
  function mode(design,focus){
    stop();
    document.body.classList.toggle('design',design);
    $('studio').hidden=!design;
    $('designer').setAttribute('aria-pressed',design);
    $('expert').setAttribute('aria-pressed',!design);
    if(design)refresh();
    window.scrollTo(0,0);
    if(focus) $(focus).scrollIntoView({block:'center'});
  }
  $('quick').onclick=()=>$('decision').scrollIntoView({block:'start'});
  $('designer').onclick=()=>mode(true);
  $('expert').onclick=()=>mode(false);
  $('precise').onclick=()=>mode(false,'obsF');
  $('locationBtn').onclick=$('config').onclick=()=>mode(false,'site');
  $('wireBtn').onclick=()=>$('wiring').click();
  $('pdfBtn').onclick=()=>$('download').click();
  $('animate').onclick=()=>{$('play').click();updateTime()};
  for(const [key,id] of [['dateRange','day'],['timeRange','hour']]){
    $(key).oninput=()=>{$(id).value=$(key).value;$(id).oninput()};
  }
  $('persp').onclick=()=>{top=false;yaw=.58;paint()};
  $('planBtn').onclick=()=>{top=true;paint()};
  $('examples').onchange=e=>{if(e.target.value!==''){active=0;preset(e.target.value)}};
  $('palette').onclick=e=>{
    const kind=e.target.closest('button')?.dataset.kind;
    if(!kind||roof().obs.length>=3)return;
    active=roof().obs.length;
    add(kind,['south','west','east'].find(side=>!roof().obs.some(o=>o.edge===side)));
  };
  $('chosen').onchange=e=>{active=+e.target.value;controls();paint()};
  $('erase').onclick=()=>{remove(active);active=0};
  $('edge').onchange=e=>{const o=roof().obs[active];o.edge=e.target.value;o.pos='mid';change(o)};
  for(const k of ['h','dist']) {
    $('slide'+k).oninput=e=>{
      const o=roof().obs[active];o[k]=+e.target.value;
      $('val'+k).textContent=o[k]+' m';change(o);
    };
  }
  function controls(){
    const obs=roof().obs;
    active=Math.max(0,Math.min(active,obs.length-1));
    $('hint').textContent=obs.length===3?'Three obstacles added. Remove one to add another.':'Tap to add up to three objects. Sizes are examples.';
    $('palette').querySelectorAll('button').forEach(b=>b.disabled=!state().w||obs.length===3);
    $('editor').hidden=!obs.length;
    $('chosen').replaceChildren(...obs.map((o,i)=>new Option((i+1)+' · '+names[o.type],i)));
    $('chosen').value=active;
    const o=obs[active];if(!o)return;
    $('edge').value=o.edge;
    for(const k of ['h','dist']){
      const r=$('slide'+k);r.max=k==='dist'?30:40;r.value=o[k];$('val'+k).textContent=o[k]+' m';
    }
  }
  function updateTime(){
    for(const [key,id] of [['dateRange','day'],['timeRange','hour']]){
      $(key).max=$(id).max;$(key).value=$(id).value;
    }
    $('dateText').textContent=$('dayO').textContent;
    $('timeText').textContent=$('hourO').textContent;
    $('animate').textContent=state().playing?'Ⅱ Pause':'▶ Play day';
  }
  function refresh(){
    if($('studio').hidden)return;
    const {st:s,res:r,busy}=state();
    $('workspace').querySelectorAll('#tools button,#tools select,#tools input,#transport button,#transport input').forEach(el=>el.disabled=!state().w);
    $('examples').innerHTML=$('preset').innerHTML;$('examples').value=$('preset').value;
    const short=['Tank · 1 m gap','Tank · 2 m gap','Tank · 4 m gap','Wall · 0.5 m gap','Chimney · centre','Chimney · east','Chimney · west','Building · 8 m gap','Open roof'];
    for(const opt of $('examples').options)if(opt.value!==''&&short[opt.value])opt.text=short[opt.value];
    $('summaryRoof').textContent='9 × 9 array  ·  '+MODS[s.mod].name+'  ·  '+s.tilt+'° tilt  ·  '+(s.city?.lat<0&&s.site==='_other'?'North':'South')+' facing';
    $('locationBtn').textContent='◎  '+(s.site==='_other'?s.city?.name||'Choose city':s.site==='Delhi'?'New Delhi':s.site)+'  ▾';
    controls();updateTime();paint();
    $('quick').textContent=busy||!r?'Checking roof…':(r.dS>cutoff()?'Cyclic layout':'Standard TCT')+' · View result ↓';
    $('stats').hidden=busy||!r;
    $('assume').textContent='';
    if(busy||!r){
      $('choice').textContent=$('vTitle').textContent;
      $('reason').textContent=busy?'Updating the annual comparison…':$('wxNote').textContent;return;
    }
    const c=cutoff(),cyc=r.dS>c;
    $('choice').textContent=cyc?'Cyclic layout':'Standard TCT';
    $('reason').textContent=cyc?'Cyclic wiring spreads shade across rows enough to pass the annual screening threshold.':'Keep conventional wiring. The annual reduction in uneven shade falls at or below the threshold for extra wiring.';
    const max=Math.max(r.S_TCT,r.S_CYC,.00001);
    $('indices').innerHTML=[['TCT',r.S_TCT],['Cyclic',r.S_CYC]].map(([label,n])=>`<div>${label}<output>${n.toFixed(5)}</output><div><i style="width:${100*n/max}%"></i></div></div>`).join('');
    $('comparison').textContent='ΔS '+r.dS.toFixed(6)+'  ·  Cutoff '+c.toFixed(6)+(Math.abs(r.dS-c)<.25*c?' · Close call. Check measurements.':'');
    const ob=s.obs[active];
    $('what').hidden=!ob||ob.dist>28;
    if(!$('what').hidden){
      const other=structuredClone(s.obs);
      other[active].dist=+(ob.dist+2).toFixed(2);
      const alt=annual(state().w,other,s.mod,s.h0);
      $('what').textContent=names[ob.type]+' #'+(active+1)+' at a '+other[active].dist+' m gap · The screen '+((alt.dS>c)===cyc?'still favours ':'switches to ')+(alt.dS>c?'cyclic':'TCT')+' (ΔS '+alt.dS.toFixed(5)+').';
    }
    $('assume').textContent=(s.site!=='Delhi'||s.tilt!==25?'Indicative only. ':'')+'Delhi rates · '+$('tar').selectedOptions[0].text+' · '+s.price+' cable price · '+$('cost').selectedOptions[0].text;
  }
  // Orthographic camera. The array plane and the shadow polygons use the
  // same slope coordinate (s) as core.js. Obstacles are modelled as boxes.
  function paint(){
    if(!canvas.clientWidth||!roof())return;
    const {st:s,w,i}=state(),W=canvas.clientWidth,H=canvas.clientHeight;
    const scale=Math.min(devicePixelRatio,2);
    canvas.width=W*scale;canvas.height=H*scale;ctx.scale(scale,scale);
    const {Wa:a,D:d}=footprint(s.mod,s.tilt),k=Math.tan(s.tilt*Math.PI/180);
    const boxes=s.obs.map(o=>obsBox(o,s.mod,s.tilt,w?.south));
    const night=!w||i<0, beam=!night&&w.B[i]>0;
    const hulls=beam?shadowHulls(w.el[i],w.az[i],boxes,s.h0,s.tilt):[];
    const modules=cells(s.mod),sh=shadedModules(hulls,modules);
    $('shaded').textContent=night?'No sun sample':!beam?'Diffuse light':sh.reduce((a,b)=>a+b,0)+' / 81 shaded';
    $('persp').setAttribute('aria-pressed',!top);$('planBtn').setAttribute('aria-pressed',top);
    $('gesture').textContent=top?'Drag objects along the front or sides':'Drag objects to move · Drag background to rotate';
    const co=Math.cos(top?0:yaw),si=Math.sin(top?0:yaw),u=top?1:.62,v=Math.sqrt(1-u*u);
    const raw=(x,y,z=0)=>[x*co+y*si,(x*si-y*co)*u-z*v];
    const corners=([l,r,b,t,h],z=h)=>[[l,b,z],[r,b,z],[r,t,z],[l,t,z]];
    const ext=[[-2,-2,0],[a+2,-2,0],[a+2,d+1,s.h0+d*k],[-2,d+1,s.h0+d*k],...boxes.flatMap(b=>[...corners(b),...corners(b,0)])].map(p=>raw(...p));
    const bounds=j=>[Math.min(...ext.map(p=>p[j])),Math.max(...ext.map(p=>p[j]))];
    const [l,r]=bounds(0),[b,t]=bounds(1);
    let m=Math.min((W-36)/(r-l+2),(H-90)/(t-b+2));
    let ox=(W-m*(l+r))/2,oy=(H-m*(b+t))/2+5;
    if(drag?.j>=0)({ox,oy,m}=camera);
    else camera={ox,oy,m};
    const P=(...p)=>{const [x,y]=raw(...p);return [ox+x*m,oy+y*m]};
    project=(x,y)=>[(co*(x-ox)+si*(y-oy)/u)/m,(si*(x-ox)-co*(y-oy)/u)/m];
    function path(pts){
      const p=new Path2D();pts.forEach((q,j)=>p[j?'lineTo':'moveTo'](...P(...q)));p.closePath();return p;
    }
    function poly(pts,fill,stroke,width=1){
      const p=path(pts);
      if(fill){ctx.fillStyle=fill;ctx.fill(p)}
      if(stroke){ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke(p)}
      return p;
    }
    const line=(p,q,c,width)=>poly([p,q],null,c,width);
    const bg=ctx.createLinearGradient(0,0,0,H);
    bg.addColorStop(0,night?'#24354b':'#dcebf1');bg.addColorStop(1,night?'#526677':'#f7f4eb');
    ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
    for(let n=-70;n<90;n+=2){
      line([n,-80],[n,90],'#7292a128',.7);line([-80,n],[90,n],'#7292a128',.7);
    }
    const deck=[Math.min(-3,...boxes.map(x=>x[0]-1)),Math.max(a+3,...boxes.map(x=>x[1]+1)),Math.min(-4,...boxes.map(x=>x[2]-1)),Math.max(d+1,...boxes.map(x=>x[3]+1)),0];
    ctx.shadowColor='#16334936';ctx.shadowBlur=18;ctx.shadowOffsetY=12;
    poly(corners(deck,-.4),'#879fa9');ctx.shadowColor='transparent';
    poly(corners(deck),night?'#899aaa':'#f9faf8','#c1d0d3');
    const slope=(x,y)=>[x,y,s.h0+y*k];
    const panel=[slope(0,0),slope(a,0),slope(a,d),slope(0,d)];
    poly([[0,0],[a,0],[a+1,d+.6],[1,d+.6]],'#16385724');
    if(!top)for(let x=0;x<=9;x+=3)for(let y=0;y<=9;y+=3){
      const X=x*a/9,Y=y*d/9;line([X,Y],slope(X,Y),'#738b98',2.4);
      if(y)line(slope(X,Y-d/3),[X,Y],'#95aab4',1.2);
    }
    poly(panel,'#beced8','#718896',2);
    const cb=Math.cos(s.tilt*Math.PI/180);
    modules.forEach((q,j)=>{
      const x=q.x0+.025,y=q.s0*cb+.024,X=q.x1-.025,Y=q.s1*cb-.024;
      poly([slope(x,y),slope(X,y),slope(X,Y),slope(x,Y)],night?'#233c56':(j%3===1?'#215689':'#194979'));
      for(let n=1;n<6;n++)line(slope(x+(X-x)*n/6,y),slope(x+(X-x)*n/6,Y),'#acdef574',.45);
      for(let n=1;n<12;n++)line(slope(x,y+(Y-y)*n/12),slope(X,y+(Y-y)*n/12),'#a9cff852',.4);
    });
    ctx.save();ctx.clip(path(panel));
    hulls.forEach(h=>poly(h.map(([x,y])=>slope(x,y*cb)),'#04162ccd'));
    ctx.restore();
    modules.forEach((q,j)=>{if(sh[j])poly([[q.x0,q.s0],[q.x1,q.s0],[q.x1,q.s1],[q.x0,q.s1]].map(([x,y])=>slope(x,y*cb)),null,'#ffb947',1.7)});
    targets=[];
    boxes.forEach((box,j)=>{
      const A=corners(box),B=corners(box,0),on=j===active;
      const edge=on?'#bc650c':'#637889';
      const faces=[];
      for(const n of [0,si>0?1:3]){
        const next=(n+1)%4;
        faces.push(poly([A[n],A[next],B[next],B[n]],on?(n?'#d57b26':'#efa948'):(n?'#76919a':'#a4bac1'),edge));
      }
      if(s.obs[j].type==='tank'){
        for(const frac of [.12,.2,.74,.82]){
          const ring=corners(box,box[4]*frac);
          for(const n of [0,si>0?1:3])line(ring[n],ring[(n+1)%4],'#fff5d9aa',1.3);
        }
      }
      faces.push(poly(A,on?'#ffda89':'#dbe6e9',edge));
      const [x,y]=P((box[0]+box[1])/2,(box[2]+box[3])/2,box[4]);
      ctx.beginPath();ctx.arc(x,y,11,0,2*Math.PI);ctx.fillStyle=on?'#a5500b':'#395169';ctx.fill();
      ctx.fillStyle='white';ctx.font='bold 12px system-ui';ctx.textAlign='center';ctx.fillText(j+1,x,y+4);
      targets.push({faces,x,y});
    });
    const north=w?.south?-1:1;
    ctx.save();ctx.translate(33,H-58);ctx.rotate(Math.atan2(si*north,co*u*north));
    ctx.fillStyle=night?'white':'#214354';ctx.font='bold 11px system-ui';ctx.textAlign='center';ctx.fillText('N',0,-15);
    ctx.beginPath();ctx.moveTo(0,-11);ctx.lineTo(6,9);ctx.lineTo(0,5);ctx.lineTo(-6,9);ctx.fill();ctx.restore();
  }
  canvas.onpointerdown=e=>{
    if(drag||!project||!state().w)return;
    stop();updateTime();
    const x=e.offsetX,y=e.offsetY;
    const j=targets.findLastIndex(t=>Math.hypot(x-t.x,y-t.y)<14||t.faces.some(p=>ctx.isPointInPath(p,x*canvas.width/canvas.clientWidth,y*canvas.height/canvas.clientHeight)));
    drag={x,y,yaw,j,project,id:e.pointerId};
    if(j>=0){
      active=j;refresh();
      const [l,r,b,t]=obsBox(roof().obs[j],roof().mod,roof().tilt,state().w?.south);
      drag.center=[(l+r)/2,(b+t)/2];paint();
    }
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    if(drag.j<0){yaw=Math.max(-1.35,Math.min(1.35,drag.yaw+(e.offsetX-drag.x)/120));paint();return}
    const s=roof(),o=s.obs[drag.j],{Wa,D}=footprint(s.mod,s.tilt);
    const [x,y]=drag.project(e.offsetX,e.offsetY).map((q,i)=>q-drag.project(drag.x,drag.y)[i]+drag.center[i]);
    const gaps=[-y,-x,x-Wa],gap=Math.max(...gaps),side=gaps.indexOf(gap),south=state().w?.south;
    o.edge=side===0?'south':(side===1)!==!!south?'west':'east';
    o.pos=+Math.max(0,Math.min(side?D:Wa,side?y:south?Wa-x:x)).toFixed(2);
    o.dist=+Math.max(.1,Math.min(30,gap-(o.type==='parapet'?.2:o.b)/2)).toFixed(2);
    drag.changed=true;$('quick').textContent='Release to recalculate';controls();paint();
    $('stats').hidden=true;$('choice').textContent='Moving…';$('reason').textContent='Release to recalculate.';
  };
  canvas.onlostpointercapture=()=>{
    const moved=drag?.changed;drag=null;if(moved)change(roof().obs[active]);
  };
  new ResizeObserver(paint).observe(canvas);
  return {start:()=>mode(true),refresh,clock:()=>{if(!$('studio').hidden){updateTime();paint()}}};
}
