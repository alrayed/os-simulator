/* OS Simulator — pure HTML/CSS/JS, no frameworks.
   18 algorithms: CPU 5 (Priority has preemptive toggle) + Memory 3 + Page 3 + Disk 6 + Banker 1.
   All charts animate slowly by default, with Pause / Restart / Skip. */
'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const ri=(a,b)=>Math.floor(Math.random()*(b-a+1))+a;
const parseNums=s=>(s||'').split(',').map(x=>parseFloat(x.trim())).filter(x=>!isNaN(x));
const COLORS=['#f97316','#0d9488','#eab308','#2563eb','#16a34a','#db2777','#7c3aed','#0891b2'];
const colorFor=i=>COLORS[i%COLORS.length];
let currentModule='cpu', cpuAlgo='FCFS', memAlgo='First Fit', pageAlgo='FIFO', diskAlgo='FCFS';
let lastCpuProcs=[];

/* ---------- Animation engine: steps rendered one at a time ---------- */
let anim={timer:null,steps:[],idx:0,render:null,label:null,paused:false};
function startAnim(steps,render,labelEl){
  stopAnim();
  anim={timer:null,steps,idx:0,render,label:labelEl,paused:false};
  if($('#pauseBtn')) $('#pauseBtn').textContent='⏸ Pause';
  const step=()=>{ if(anim.paused) return;
    if(anim.idx>=anim.steps.length){ stopAnim(); return; }
    anim.render(anim.idx,anim.steps[anim.idx]);
    if(anim.label) anim.label.textContent=`Step ${anim.idx+1} / ${anim.steps.length}`;
    anim.idx++;
    anim.timer=setTimeout(step, parseInt($('#speedSel').value,10)||900);
  };
  step();
}
function stopAnim(){ if(anim.timer) clearTimeout(anim.timer); anim.timer=null; }

/* ---------- Gantt sweep: continuous left-to-right, like the reference page ----------
   No popping: the whole bar is laid out up front, a blue playhead sweeps across it,
   and each segment fills in smoothly as the playhead passes it. requestAnimationFrame
   gives a continuous motion instead of one block appearing per second. */
let ganttAnim={active:false,finished:false,paused:false,raf:null,segments:[],total:0,elapsed:0,lastTs:null,res:null,procs:[]};
function msPerUnit(){ return parseInt($('#speedSel').value,10)||400; }
function ganttSegmentsWithIdle(segs){
  const out=[]; let prev=segs.length?segs[0].start:0;
  if(prev>0) out.push({pid:'Idle',start:0,end:prev,idle:true});
  segs.forEach(sg=>{ if(sg.start>prev) out.push({pid:'Idle',start:prev,end:sg.start,idle:true}); out.push(sg); prev=sg.end; });
  return out;
}
function ganttShowResults(res,total){
  $('#cpuResults').innerHTML=`<div class="metric"><div>Avg Waiting<b>${res.avgWT.toFixed(2)}</b></div><div>Avg Turnaround<b>${res.avgTAT.toFixed(2)}</b></div><div>Total Time<b>${total}</b></div></div>
  <table class="tbl" style="margin-top:10px"><thead><tr><th>Process</th><th>Arrival</th><th>Burst</th><th>Completion</th><th>Turnaround</th><th>Waiting</th></tr></thead><tbody>${res.rows.map(r=>`<tr><td><b>${r.id}</b></td><td>${r.arrival}</td><td>${r.burst}</td><td>${r.ct}</td><td>${r.tat}</td><td>${r.wt}</td></tr>`).join('')}</tbody></table>`;
}
function ganttRenderAt(currentTime){
  const total=ganttAnim.total, segs=ganttAnim.segments;
  const g=$('#cpuGantt');
  [...g.children].forEach((el,i)=>{ const sg=segs[i]; if(!sg) return;
    const reveal=Math.max(0,Math.min(1,(currentTime-sg.start)/(sg.end-sg.start)));
    el.querySelector('i').style.width=(reveal*100)+'%';
    el.querySelector('span').style.opacity=reveal>0.3?1:0;
  });
  const head=$('#cpuPlayhead'); head.hidden=false;
  head.style.left=(Math.max(0,Math.min(1,currentTime/total))*100)+'%';
  const cur=segs.find(sg=>currentTime>=sg.start&&currentTime<sg.end);
  const ti=Math.floor(Math.min(currentTime,total));
  $('#cpuStep').textContent=`t = ${ti} / ${total}`;
  $('#cpuNow').innerHTML=currentTime>=total?`All processes finished`
    :cur?`t = ${ti} — <b>${cur.idle?'Idle':cur.pid} runs</b>`
    :`t = ${ti}`;
}
function ganttTick(ts){
  if(ganttAnim.paused||!ganttAnim.active) return;
  if(ganttAnim.lastTs==null) ganttAnim.lastTs=ts;
  ganttAnim.elapsed+=ts-ganttAnim.lastTs; ganttAnim.lastTs=ts;
  const currentTime=ganttAnim.elapsed/msPerUnit();
  ganttRenderAt(currentTime);
  if(currentTime>=ganttAnim.total){ ganttAnim.active=false; ganttAnim.finished=true; ganttShowResults(ganttAnim.res,ganttAnim.total); return; }
  ganttAnim.raf=requestAnimationFrame(ganttTick);
}
function startGanttSweep(res,procs){
  stopAnim(); stopGantt();
  const total=res.segments.length?res.segments[res.segments.length-1].end:0;
  const segs=ganttSegmentsWithIdle(res.segments);
  ganttAnim={active:true,finished:false,paused:false,raf:null,segments:segs,total,elapsed:0,lastTs:null,res,procs};
  $('#pauseBtn').textContent='⏸ Pause';
  $('#cpuResults').innerHTML='';
  const g=$('#cpuGantt'); g.innerHTML='';
  segs.forEach(sg=>{ const d=document.createElement('div'); d.className='gantt-seg'+(sg.idle?' idle':'');
    d.style.flexGrow=(sg.end-sg.start);
    const idx=procs.findIndex(p=>p.id===sg.pid);
    const pat=sg.idle?'':(idx>=0&&idx<4?` pat${idx}`:'');
    const bg=sg.idle?'':(idx>=0&&idx<4?'':` style="background:${colorFor(idx<0?0:idx)}"`);
    d.innerHTML=`<i class="${pat.trim()}"${bg}></i><span>${sg.idle?'Idle':sg.pid}</span>`;
    g.appendChild(d); });
  const tl=$('#cpuTimeline'); tl.innerHTML='';
  const bounds=[0,...segs.map(sg=>sg.end)];
  bounds.forEach(t=>{ const lab=document.createElement('span'); lab.style.left=(total?(t/total)*100:0)+'%'; lab.textContent=t; tl.appendChild(lab); });
  ganttRenderAt(0);
  ganttAnim.raf=requestAnimationFrame(ganttTick);
}
function stopGantt(){ if(ganttAnim.raf) cancelAnimationFrame(ganttAnim.raf); ganttAnim.raf=null; ganttAnim.active=false; }
function ganttPauseToggle(){
  ganttAnim.paused=!ganttAnim.paused;
  $('#pauseBtn').textContent=ganttAnim.paused?'▶ Resume':'⏸ Pause';
  if(!ganttAnim.paused&&ganttAnim.active&&!ganttAnim.finished){ ganttAnim.lastTs=null; ganttAnim.raf=requestAnimationFrame(ganttTick); }
}
function ganttSkipToEnd(){ stopGantt(); ganttAnim.finished=true; ganttRenderAt(ganttAnim.total); ganttShowResults(ganttAnim.res,ganttAnim.total); }
function pauseToggle(){
  if(!anim.steps.length) return;
  anim.paused=!anim.paused;
  $('#pauseBtn').textContent=anim.paused?'▶ Resume':'⏸ Pause';
  if(!anim.paused){
    const render=anim.render,label=anim.label,steps=anim.steps;
    const step=()=>{ if(anim.paused) return;
      if(anim.idx>=steps.length){ stopAnim(); return; }
      render(anim.idx,steps[anim.idx]);
      if(label) label.textContent=`Step ${anim.idx+1} / ${steps.length}`;
      anim.idx++; anim.timer=setTimeout(step, parseInt($('#speedSel').value,10)||400); };
    anim.timer=setTimeout(step, parseInt($('#speedSel').value,10)||400);
  } else if(anim.timer) clearTimeout(anim.timer);
}
if($('#pauseBtn')) $('#pauseBtn').addEventListener('click',()=>{ if(ganttAnim.active) ganttPauseToggle(); else pauseToggle(); });
if($('#restartBtn')) $('#restartBtn').addEventListener('click',()=>{ if(ganttAnim.active||ganttAnim.finished){ startGanttSweep(ganttAnim.res,ganttAnim.procs); } else if(anim.steps.length){ anim.idx=0; anim.paused=false; $('#pauseBtn').textContent='⏸ Pause'; stopAnim(); startAnim(anim.steps,anim.render,anim.label);} });
if($('#skipBtn')) $('#skipBtn').addEventListener('click',()=>{ if(ganttAnim.active||ganttAnim.finished){ ganttSkipToEnd(); } else if(!anim.steps.length) return; else { stopAnim(); anim.steps.forEach((s,i)=>anim.render(i,s)); if(anim.label) anim.label.textContent=`Step ${anim.steps.length} / ${anim.steps.length} — finished`; anim.steps=[]; } });

/* ---------- Module switching (cards + tabs) ---------- */
function openModule(m){
  currentModule=m;
  $$('.tab').forEach(t=>t.classList.toggle('active',t.dataset.tab===m));
  $$('.panel').forEach(p=>p.classList.toggle('active',p.id==='panel-'+m));
  const sim=document.getElementById('simulator'); if(sim) sim.scrollIntoView({behavior:'smooth'});
}
$$('.tab').forEach(t=>t.addEventListener('click',()=>openModule(t.dataset.tab)));
$$('[data-open]').forEach(b=>b.addEventListener('click',e=>{e.stopPropagation();openModule(b.dataset.open);}));
$$('.card').forEach(c=>{ c.addEventListener('click',()=>openModule(c.dataset.module)); c.addEventListener('keydown',e=>{if(e.key==='Enter')openModule(c.dataset.module);}); });
function bindAlgos(rowId,fn){ const r=$(rowId); if(!r) return; r.querySelectorAll('.algo').forEach(b=>b.addEventListener('click',()=>{ r.querySelectorAll('.algo').forEach(x=>x.classList.remove('active')); b.classList.add('active'); fn(b.dataset.algo); })); }
bindAlgos('#cpuAlgos',a=>cpuAlgo=a); bindAlgos('#memAlgos',a=>memAlgo=a);
bindAlgos('#pageAlgos',a=>pageAlgo=a); bindAlgos('#diskAlgos',a=>diskAlgo=a);

/* ---------- CPU Scheduling ---------- */
function readCpu(){
  return $$('#cpuTable tbody tr').map(tr=>{
    const inp=tr.querySelectorAll('input');
    return {id:tr.dataset.pid, arrival:+inp[0].value||0, burst:+inp[1].value||1, priority:+inp[2].value||1};
  }).filter(p=>p.burst>0);
}
function renderCpuTable(procs){
  const tb=$('#cpuTable tbody'); if(!tb) return;
  procs.forEach((p,i)=>{ const tr=document.createElement('tr'); tr.dataset.pid='P'+(i+1);
    tr.innerHTML=`<td><b>P${i+1}</b></td><td><input type="number" value="${p.arrival}" min="0"></td><td><input type="number" value="${p.burst}" min="1"></td><td><input type="number" value="${p.priority}" min="1"></td><td><button type="button" onclick="this.closest('tr').remove()">✕</button></td>`;
    tb.appendChild(tr); });
}
function addCpuRow(){ const ps=readCpu(); ps.push({arrival:ri(0,4),burst:ri(2,8),priority:ri(1,4)}); renderCpuTable(ps); }
function randomizeCpu(){ if(!$('#cpuTable')) return; renderCpuTable(Array.from({length:4},()=>({arrival:ri(0,5),burst:ri(2,9),priority:ri(1,4)}))); }
function clearCpu(){ renderCpuTable([{arrival:0,burst:1,priority:1}]); }
function computeCpu(algo,procs,quantum,preemptive){
  const ps=procs.map(p=>({...p,remaining:p.burst,ct:0}));
  const segs=[]; let t=Math.min(...ps.map(p=>p.arrival));
  const push=(pid,start,end)=>{ if(end<=start) return; const l=segs[segs.length-1];
    if(l&&l.pid===pid&&l.end===start) l.end=end; else segs.push({pid,start,end}); };
  if(algo==='FCFS'||algo==='SJF'&&!preemptive||algo==='Priority'&&!preemptive){
    const done=new Set();
    while(done.size<ps.length){
      const ready=ps.filter(p=>!done.has(p.id)&&p.arrival<=t);
      if(!ready.length){ t=Math.min(...ps.filter(p=>!done.has(p.id)).map(p=>p.arrival)); continue; }
      ready.sort((a,b)=> algo==='FCFS'? a.arrival-b.arrival : algo==='SJF'? a.burst-b.burst : a.priority-b.priority);
      const p=ready[0]; push(p.id,t,t+p.burst); t+=p.burst; p.ct=t; done.add(p.id);
    }
  } else if(algo==='SRTF'||algo==='Priority'&&preemptive){
    let done=0;
    while(done<ps.length){
      const ready=ps.filter(p=>p.remaining>0&&p.arrival<=t);
      if(!ready.length){ t++; continue; }
      ready.sort((a,b)=> algo==='SRTF'? a.remaining-b.remaining : a.priority-b.priority);
      const p=ready[0]; push(p.id,t,t+1); t++; p.remaining--;
      if(p.remaining===0){ p.ct=t; done++; }
    }
  } else if(algo==='RR'){
    const q=Math.max(1,quantum||2); const queue=[]; let idx=0;
    const sorted=[...ps].sort((a,b)=>a.arrival-b.arrival);
    while(idx<sorted.length&&sorted[idx].arrival<=t) queue.push(sorted[idx++]);
    if(!queue.length) t=sorted[0].arrival;
    while(queue.length||idx<sorted.length){
      if(!queue.length){ t=sorted[idx].arrival; while(idx<sorted.length&&sorted[idx].arrival<=t) queue.push(sorted[idx++]); }
      const p=queue.shift(); const run=Math.min(q,p.remaining);
      push(p.id,t,t+run); t+=run; p.remaining-=run;
      while(idx<sorted.length&&sorted[idx].arrival<=t) queue.push(sorted[idx++]);
      if(p.remaining>0) queue.push(p); else p.ct=t;
    }
  }
  const rows=ps.map(p=>({...p,tat:p.ct-p.arrival,wt:p.ct-p.arrival-p.burst}));
  return {segments:segs,rows,avgWT:rows.reduce((s,r)=>s+r.wt,0)/rows.length,avgTAT:rows.reduce((s,r)=>s+r.tat,0)/rows.length};
}
function runCpu(){
  const procs=readCpu(); if(!procs.length) return alert('Add at least one process.');
  lastCpuProcs=procs;
  const q=+$('#cpuQuantum').value||2, pre=$('#cpuPreempt').checked;
  const algo = cpuAlgo==='SJF'&&pre ? 'SRTF' : cpuAlgo;
  const res=computeCpu(algo,procs,q,pre||cpuAlgo==='SRTF');
  startGanttSweep(res,procs);
}
function compareCpu(){
  const procs=readCpu(); if(!procs.length) return alert('Add at least one process.');
  const q=+$('#cpuQuantum').value||2;
  const list=[['FCFS','FCFS',false],['SJF (NP)','SJF',false],['SRTF','SRTF',true],['Priority (NP)','Priority',false],['Round Robin','RR',false]];
  const rows=list.map(([label,algo,pre])=>{ const r=computeCpu(algo,procs,q,pre); return {label,avgWT:r.avgWT,avgTAT:r.avgTAT}; });
  const best=Math.min(...rows.map(r=>r.avgWT));
  $('#compareResults').innerHTML=`<table class="tbl" style="margin-top:10px"><thead><tr><th>Algorithm</th><th>Avg Waiting</th><th>Avg Turnaround</th><th></th></tr></thead><tbody>${rows.map(r=>`<tr><td><b>${r.label}</b></td><td>${r.avgWT.toFixed(2)}</td><td>${r.avgTAT.toFixed(2)}</td><td>${r.avgWT===best?'<span class="badge badge-ok">Best</span>':''}</td></tr>`).join('')}</tbody></table>`;
}

/* ---------- Memory Allocation ---------- */
function randomizeMemory(){ if(!$('#memBlocks')) return; $('#memBlocks').value=Array.from({length:5},()=>ri(100,600)).join(', '); $('#memProcs').value=Array.from({length:4},()=>ri(100,450)).join(', '); }
function clearMemory(){ $('#memBlocks').value=''; $('#memProcs').value=''; }
function runMemory(){
  const blocks=parseNums($('#memBlocks').value), procs=parseNums($('#memProcs').value);
  if(!blocks.length||!procs.length) return alert('Enter blocks and process sizes.');
  // Reference model: a hole is split — a process takes the left part, the
  // remainder stays as a smaller free hole and later processes can use it.
  const free=[...blocks], alloc=procs.map(()=>-1), before=procs.map(()=>0), after=procs.map(()=>0);
  const steps=procs.map((sz,pi)=>{
    let bi=-1;
    if(memAlgo==='First Fit') bi=free.findIndex(f=>f>=sz);
    else if(memAlgo==='Best Fit'){ let best=Infinity; free.forEach((f,i)=>{ if(f>=sz&&f<best){best=f;bi=i;} }); }
    else { let worst=-1; free.forEach((f,i)=>{ if(f>=sz&&f>worst){worst=f;bi=i;} }); }
    before[pi]=bi>=0?free[bi]:0;
    if(bi>=0){ free[bi]-=sz; alloc[pi]=bi; after[pi]=free[bi]; }
    return {pi,sz,bi,free:[...free],alloc:[...alloc],before:[...before],after:[...after]};
  });
  const chart=$('#memChart'), chips=$('#memChips'), cap=$('#memCaption');
  const reason=(s)=>{
    if(s.bi<0) return 'could not be placed in any block';
    const hole=s.before[s.pi];
    if(memAlgo==='First Fit') return `Block ${s.bi+1} is the first hole that fits (${hole} KB).`;
    if(memAlgo==='Best Fit') return `Block ${s.bi+1} is the tightest fit (${hole} KB, ${hole-s.sz} KB left over).`;
    return `Block ${s.bi+1} is the largest hole (${hole} KB).`;
  };
  startAnim(steps,(i,s)=>{
    // Process chips above the bars
    chips.innerHTML=procs.map((sz,pi)=>{
      const placed=i>=pi&&s.alloc[pi]>=0, unplaced=i>=pi&&s.alloc[pi]<0;
      return `<span class="mem-chip pat${pi%5}${i===pi?' active':''}${unplaced?' unplaced':''}">P${pi+1} ${sz} KB</span>`;
    }).join('');
    // One bar per block; bar width is proportional to block size, placed
    // segments append left to right, free stays on the right
    const maxB=Math.max(...blocks);
    chart.innerHTML=blocks.map((b,bi)=>{
      const segs=[];
      procs.forEach((sz,pi)=>{ if(pi<=i&&s.alloc[pi]===bi) segs.push({pi,sz}); });
      const used=segs.reduce((t,x)=>t+x.sz,0), rem=b-used;
      const segHtml=segs.map(x=>`<span class="mem-seg pat${x.pi%5}" style="width:${(x.sz/b*100).toFixed(2)}%">P${x.pi+1} ${x.sz}</span>`).join('');
      const freeHtml=rem>0?`<span class="mem-free" style="width:${(rem/b*100).toFixed(2)}%">${rem} free</span>`:'';
      const isTarget=s.bi===bi;
      return `<div class="mem-bar-row"><div class="mem-bar-label"><b>Block ${bi+1}</b>${b} KB</div><div class="mem-track"><div class="mem-bar${isTarget?' target':''}${segs.length?'':' untouched'}" style="width:${(b/maxB*100).toFixed(1)}%">${segHtml}${freeHtml}</div></div></div>`;
    }).join('');
    // Same input, every algorithm — compare table
    const cmp=['First Fit','Best Fit','Worst Fit'].map(a=>{
      const f=[...blocks]; let placed=0;
      procs.forEach(sz=>{ let bi=-1;
        if(a==='First Fit') bi=f.findIndex(x=>x>=sz);
        else if(a==='Best Fit'){ let best=Infinity; f.forEach((x,j)=>{ if(x>=sz&&x<best){best=x;bi=j;} }); }
        else { let worst=-1; f.forEach((x,j)=>{ if(x>=sz&&x>worst){worst=x;bi=j;} }); }
        if(bi>=0){ f[bi]-=sz; placed++; } });
      return {a,placed,free:f.reduce((t,x)=>t+x,0),largest:Math.max(...f)};
    });
    cap.innerHTML=s.bi>=0
      ? `<b>step ${i+1}/${steps.length}</b> &nbsp; P${s.pi+1} (${s.sz} KB) → Block ${s.bi+1}. ${reason(s)}`
      : `<b>step ${i+1}/${steps.length}</b> &nbsp; P${s.pi+1} (${s.sz} KB) ${reason(s)}.`;
    const placed=s.alloc.slice(0,i+1).filter(a=>a>=0).length;
    const totalFree=s.free.reduce((t,f)=>t+f,0), largest=Math.max(...s.free);
    $('#memResults').innerHTML=`<div class="metric"><div>Placed<b>${placed} / ${procs.length}</b></div><div>Free memory<b>${totalFree} KB</b></div><div>Largest free hole<b>${largest} KB</b></div></div>
    <table class="tbl" style="margin-top:10px"><thead><tr><th>Process</th><th>Size</th><th>Block</th><th>Hole before</th><th>Hole after</th></tr></thead><tbody>${procs.map((sz,pi)=>pi<=i?`<tr><td><b>P${pi+1}</b></td><td>${sz} KB</td><td>${s.alloc[pi]>=0?'Block '+(s.alloc[pi]+1):'—'}</td><td>${s.alloc[pi]>=0?s.before[pi]+' KB':'—'}</td><td>${s.alloc[pi]>=0?s.after[pi]+' KB':'—'}</td></tr>`:`<tr><td><b>P${pi+1}</b></td><td>${sz} KB</td><td colspan="3">—</td></tr>`).join('')}</tbody></table>
    <p class="sub" style="margin-top:14px">Same input, every algorithm</p>
    <table class="tbl"><thead><tr><th>Algorithm</th><th>Processes placed</th><th>Free after</th><th>Largest hole after</th></tr></thead><tbody>${cmp.map(c=>`<tr${c.a===memAlgo?' class="cur"':''}><td><b>${c.a}</b></td><td>${c.placed} of ${procs.length}</td><td>${c.free} KB</td><td>${c.largest} KB</td></tr>`).join('')}</tbody></table>`;
  },$('#memStep'));
}

/* ---------- Page Replacement ---------- */
function randomizePage(){ if(!$('#pageRef')) return; $('#pageRef').value=Array.from({length:12},()=>ri(0,7)).join(', '); $('#pageFrames').value=ri(3,4); }
function clearPage(){ $('#pageRef').value=''; }
function runPage(){
  const ref=parseNums($('#pageRef').value), n=+$('#pageFrames').value||3;
  if(!ref.length) return alert('Enter a reference string.');
  const frames=[]; let faults=0; const steps=[];
  ref.forEach((pg,idx)=>{
    const hit=frames.includes(pg);
    if(!hit){ faults++;
      if(frames.length<n) frames.push(pg);
      else if(pageAlgo==='FIFO') frames.shift(),frames.push(pg);
      else if(pageAlgo==='LRU'){ const past=ref.slice(0,idx); let lru=frames[0],old=Infinity; frames.forEach(f=>{ const last=past.lastIndexOf(f); if(last<old){old=last;lru=f;} }); frames[frames.indexOf(lru)]=pg; }
      else { const fut=ref.slice(idx+1); let victim=frames[0],far=-1; frames.forEach(f=>{ const nx=fut.indexOf(f); const d=nx===-1?Infinity:nx; if(d>far){far=d;victim=f;} }); frames[frames.indexOf(victim)]=pg; }
    }
    steps.push({pg,hit,frames:[...frames],faults});
  });
  const chart=$('#pageChart');
  startAnim(steps,(i,s)=>{
    if(i===0) chart.innerHTML='';
    const row=document.createElement('div'); row.className='frame-row';
    row.innerHTML=`<span class="ref">${s.pg}</span>`+Array.from({length:n},(_,k)=>`<span class="frame ${k===s.frames.length-1&&!s.hit?'new':''}">${s.frames[k]??''}</span>`).join('')+`<span class="badge ${s.hit?'badge-hit':'badge-fault'}">${s.hit?'Hit':'Fault'}</span>`;
    chart.appendChild(row);
    if(i===steps.length-1){
      $('#pageResults').innerHTML=`<div class="metric"><div>Page Faults<b>${faults}</b></div><div>Hits<b>${ref.length-faults}</b></div><div>Fault Rate<b>${(100*faults/ref.length).toFixed(1)}%</b></div></div>`;
    }
  },$('#pageStep'));
}

/* ---------- Disk Scheduling ---------- */
function randomizeDisk(){ if(!$('#diskReq')) return; $('#diskReq').value=Array.from({length:8},()=>ri(0,199)).join(', '); $('#diskHead').value=ri(0,199); }
function clearDisk(){ $('#diskReq').value=''; }
function diskOrder(algo,req,head,size,dir,countJump){
  const up=dir==='up'; let seq=[head], cur=head, rem=[...req];
  const go=list=>{ list.forEach(x=>seq.push(x)); };
  if(algo==='FCFS') go(rem);
  else if(algo==='SSTF'){ while(rem.length){ let bi=0; rem.forEach((r,i)=>{ if(Math.abs(r-cur)<Math.abs(rem[bi]-cur)) bi=i; }); cur=rem.splice(bi,1)[0]; seq.push(cur); } }
  else if(algo==='SCAN'||algo==='LOOK'){
    const lo=rem.filter(r=>r<cur).sort((a,b)=>b-a), hi=rem.filter(r=>r>=cur).sort((a,b)=>a-b);
    const end=algo==='SCAN'?(up?size-1:0):null;
    if(up){ go(hi); if(end!==null) seq.push(end); go(lo); } else { go(lo); if(end!==null) seq.push(end); go(hi); }
  } else { // C-SCAN / C-LOOK — clean rebuild
    const lo=rem.filter(r=>r<cur).sort((a,b)=>a-b), hi=rem.filter(r=>r>=cur).sort((a,b)=>a-b);
    let jumpIdx=-1; // index in seq where the return jump starts
    if(algo==='C-SCAN'){
      if(up){ seq=[head,...hi,size-1,0,...lo]; jumpIdx=1+hi.length+1; }
      else { seq=[head,...lo.slice().reverse(),0,size-1,...hi.slice().reverse()]; jumpIdx=1+lo.length+1; }
    } else { // C-LOOK: no travel to the disk ends, jump straight to the other side
      if(up) seq=[head,...hi,...lo];
      else seq=[head,...lo.slice().reverse(),...hi.slice().reverse()];
      jumpIdx= up ? 1+hi.length : 1+lo.length; // jump is hi-end -> lo-start (or lo-end -> hi-start)
    }
    seq=seq.filter((x,i)=>i===0||x!==seq[i-1]);
    let total=0;
    for(let i=1;i<seq.length;i++){
      const isJump = (algo==='C-SCAN'&&i===jumpIdx) || (algo==='C-LOOK'&&i===jumpIdx);
      if(isJump&&!countJump) continue; // checkbox off: don't count the return jump
      total+=Math.abs(seq[i]-seq[i-1]);
    }
    return {seq,total};
  }
  // dedupe consecutive
  seq=seq.filter((x,i)=>i===0||x!==seq[i-1]);
  let total=0; for(let i=1;i<seq.length;i++) total+=Math.abs(seq[i]-seq[i-1]);
  return {seq,total};
}
function runDisk(){
  const req=parseNums($('#diskReq').value), head=+$('#diskHead').value||0, size=+$('#diskSize').value||200;
  if(!req.length) return alert('Enter disk requests.');
  const {seq,total}=diskOrder(diskAlgo,req,head,size,$('#diskDir').value,$('#diskJump').checked);
  const svg=$('#diskChart'); const W=640,H=260,pad=30;
  const x=v=>pad+(v/(size-1))*(W-2*pad), y=i=>20+i*((H-40)/Math.max(1,seq.length-1));
  startAnim(seq.map((v,i)=>({v,i})),(i,s)=>{
    if(i===0) svg.innerHTML='';
    const prev=seq[i-1];
    if(i>0){
      const ln=document.createElementNS('http://www.w3.org/2000/svg','line');
      ln.setAttribute('x1',x(prev)); ln.setAttribute('y1',y(i-1)); ln.setAttribute('x2',x(s.v)); ln.setAttribute('y2',y(i));
      ln.setAttribute('stroke','#2563eb'); ln.setAttribute('stroke-width','3'); svg.appendChild(ln);
    }
    const c=document.createElementNS('http://www.w3.org/2000/svg','circle');
    c.setAttribute('cx',x(s.v)); c.setAttribute('cy',y(i)); c.setAttribute('r','6'); c.setAttribute('fill',i===0?'#16a34a':'#2563eb'); svg.appendChild(c);
    const t=document.createElementNS('http://www.w3.org/2000/svg','text');
    t.setAttribute('x',x(s.v)); t.setAttribute('y',y(i)-10); t.setAttribute('text-anchor','middle'); t.setAttribute('font-size','13'); t.setAttribute('font-weight','700'); t.setAttribute('fill','#000'); t.setAttribute('stroke','#fff'); t.setAttribute('stroke-width','3'); t.setAttribute('paint-order','stroke');
    t.textContent=s.v; svg.appendChild(t);
    if(i===seq.length-1){
      $('#diskResults').innerHTML=`<div class="metric"><div>Total Seek<b>${total}</b></div><div>Average Seek<b>${(total/Math.max(1,seq.length-1)).toFixed(2)}</b></div></div><p style="margin-top:10px"><b>Order:</b> ${seq.join(' → ')}</p>`;
    }
  },$('#diskStep'));
}

/* ---------- Banker's Algorithm ---------- */
function parseMatrix(id){ return $('#'+id).value.trim().split('\n').map(r=>parseNums(r)).filter(r=>r.length); }
function randomizeBanker(){
  if(!$('#bankAvail')) return; $('#bankAvail').value=[ri(2,4),ri(2,4),ri(1,3)].join(', ');
  const alloc=Array.from({length:5},()=> [ri(0,2),ri(0,2),ri(0,2)]);
  $('#bankAlloc').value=alloc.map(r=>r.join(', ')).join('\n');
  $('#bankMax').value=alloc.map(r=>r.map((a,i)=>a+ri(1,4)).join(', ')).join('\n');
}
function clearBanker(){ $('#bankAvail').value=''; $('#bankAlloc').value=''; $('#bankMax').value=''; }
function bankerSafety(avail,alloc,max){
  const need=max.map((row,i)=>row.map((m,j)=>m-alloc[i][j]));
  const work=[...avail], finish=alloc.map(()=>false), seq=[], steps=[];
  let progress=true;
  while(progress){ progress=false;
    for(let i=0;i<alloc.length;i++){ if(!finish[i]&&need[i].every((n,j)=>n<=work[j])){
      steps.push({pid:'P'+i,work:[...work],need:need[i],done:false});
      need[i].forEach((_,j)=>work[j]+=alloc[i][j]); finish[i]=true; seq.push('P'+i); progress=true;
      steps.push({pid:'P'+i,work:[...work],need:need[i],done:true});
    }}
  }
  return {need,safe:finish.every(Boolean),seq,steps,work};
}
function runBanker(){
  const avail=parseNums($('#bankAvail').value), alloc=parseMatrix('bankAlloc'), max=parseMatrix('bankMax');
  if(!avail.length||!alloc.length||alloc.length!==max.length) return alert('Fill Available, Allocation and Maximum (same number of rows).');
  const {need,safe,seq,steps}=bankerSafety(avail,alloc,max);
  const chart=$('#bankChart');
  const needHtml=`<table class="tbl"><thead><tr><th>Process</th><th>Allocation</th><th>Max</th><th>Need</th></tr></thead><tbody>${alloc.map((a,i)=>`<tr><td><b>P${i}</b></td><td>${a.join(', ')}</td><td>${max[i].join(', ')}</td><td>${need[i].join(', ')}</td></tr>`).join('')}</tbody></table>`;
  startAnim(steps.length?steps:[{pid:'—',work:avail,need:[],done:false}],(i,s)=>{
    if(i===0) chart.innerHTML=needHtml;
    const d=document.createElement('div'); d.className='hint'; d.style.marginTop='8px';
    d.textContent=s.done?`✓ P${s.pid.slice(1)} finished — Work is now [${s.work.join(', ')}]`:`Checking ${s.pid} — Need [${s.need.join(', ')}] ≤ Work [${s.work.join(', ')}] ?`;
    chart.appendChild(d);
    if(i===steps.length-1||!steps.length){
      $('#bankResults').innerHTML=safe?`<p><span class="badge badge-ok">SAFE STATE</span></p><p><b>Safe sequence:</b> ${seq.join(' → ')}</p>`:`<p><span class="badge badge-bad">UNSAFE STATE</span></p><p>No safe sequence — ${seq.length?seq.join(' → ')+' finished, then stuck.':'no process can run.'}</p>`;
    }
  },$('#bankStep'));
}
function runRequest(){
  const avail=parseNums($('#bankAvail').value), alloc=parseMatrix('bankAlloc'), max=parseMatrix('bankMax');
  const pi=+$('#reqProc').value.slice(1), req=parseNums($('#reqVec').value);
  const {need}=bankerSafety(avail,alloc,max);
  let msg='';
  if(req.some((r,j)=>r>need[pi][j])) msg='❌ Denied — request exceeds Need.';
  else if(req.some((r,j)=>r>avail[j])) msg='❌ Denied — not enough Available resources; process must wait.';
  else { const a2=alloc.map(r=>[...r]), av2=[...avail]; req.forEach((r,j)=>{a2[pi][j]+=r; av2[j]-=r;});
    const chk=bankerSafety(av2,a2,max);
    msg=chk.safe?`✅ Granted — new state is safe. Safe sequence: ${chk.seq.join(' → ')}`:'❌ Denied — granting it would leave an unsafe state.';
  }
  $('#bankResults').innerHTML=`<p><b>Request P${pi} [${req.join(', ')}]:</b> ${msg}</p>`;
  $('#bankChart').innerHTML=`<div class="empty">${msg}</div>`;
}
function randomizeAll(){ randomizeCpu(); randomizeMemory(); randomizePage(); randomizeDisk(); randomizeBanker(); }

/* ---------- Init: random values on open, like the original ---------- */
randomizeAll();
