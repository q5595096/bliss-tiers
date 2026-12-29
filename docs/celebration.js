"use strict";
// Temporary 2027 celebration. Pure visuals; no audio, tracking or interaction.
(() => {
  const expiry=Date.parse("2027-01-03T00:00:00+01:00");
  if(Date.now()>=expiry)return;
  const canvas=document.querySelector("#celebrationCanvas"),toggle=document.querySelector("#celebrationToggle");
  if(!canvas||!toggle)return;
  const ctx=canvas.getContext("2d",{alpha:true});if(!ctx)return;
  const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
  const colors=["255,220,147","205,179,255","160,222,255","255,180,214","156,239,205"];
  let enabled=true;
  try {enabled=sessionStorage.getItem("bliss-fireworks-2027")!=="off"}catch{}
  let w=1,h=1,dpr=1,raf=0,previous=0,nextLaunch=0,rockets=[],particles=[];
  const random=(lo,hi)=>lo+Math.random()*(hi-lo);
  function resize(){
    w=Math.max(1,window.innerWidth);h=Math.max(1,window.innerHeight);dpr=Math.min(window.devicePixelRatio||1,1.75);
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
  }
  function burst(x,y,color,scale=1){
    const count=Math.round((w<600?48:68)*scale),speed=Math.min(w,h)*.29*scale;
    for(let i=0;i<count;i++){
      const a=i/count*Math.PI*2+random(-.09,.09),v=speed*random(.64,1.12);
      const c=Math.random()<.2?"255,226,169":color,life=random(1.50,2.25);
      particles.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,life,max:life,c,r:random(1.2,2.2)});
    }
    const maxParticles=w<600?430:640;
    if(particles.length>maxParticles)particles.splice(0,particles.length-maxParticles);
  }
  function launch(now){
    const edge=Math.random()<.76;
    const x=edge?(Math.random()<.5?random(.06,.24):random(.76,.94))*w:random(.28,.72)*w;
    const y=random(.14,.55)*h,color=colors[Math.floor(Math.random()*colors.length)];
    rockets.push({x,y,sx:x+random(-.08,.08)*w,sy:h+14,start:now,duration:random(820,1200),color});
  }
  function stroke(x1,y1,x2,y2,c,alpha,width){
    ctx.strokeStyle="rgba("+c+","+Math.max(0,Math.min(.9,alpha))+")";ctx.lineWidth=width;ctx.lineCap="round";
    ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
  }
  function frame(now){
    if(Date.now()>=expiry){enabled=false;toggle.hidden=true;stop();return}
    const dt=previous?Math.min(.04,(now-previous)/1000):.016;previous=now;
    ctx.clearRect(0,0,w,h);
    if(now>=nextLaunch){launch(now);nextLaunch=now+(w<600?random(600,930):random(430,730));}
    const flying=[];
    for(const r of rockets){
      const t=Math.min(1,(now-r.start)/r.duration),q=1-Math.pow(1-t,1.65),tail=1-Math.pow(1-Math.max(0,t-.055),1.65);
      const x=r.sx+(r.x-r.sx)*q,y=r.sy+(r.y-r.sy)*q;
      stroke(r.sx+(r.x-r.sx)*tail,r.sy+(r.y-r.sy)*tail,x,y,r.color,.72,2.1);
      if(t>=1)burst(r.x,r.y,r.color,random(.85,1.15));else flying.push(r);
    }
    rockets=flying;
    const alive=[];
    for(const p of particles){
      p.life-=dt;if(p.life<=0)continue;
      const x=p.x,y=p.y,drag=Math.pow(.987,dt*60);
      p.vx*=drag;p.vy*=drag;p.vy+=53*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;
      const alpha=.90*Math.pow(p.life/p.max,1.14);
      stroke(x-p.vx*.052,y-p.vy*.052,p.x,p.y,p.c,alpha,p.r);
      alive.push(p);
    }
    particles=alive;
    raf=requestAnimationFrame(frame);
  }
  function stop(){
    if(raf)cancelAnimationFrame(raf);raf=0;previous=0;rockets=[];particles=[];
    ctx.clearRect(0,0,w,h);canvas.hidden=true;document.body.classList.remove("celebrating");
  }
  function sync(){
    const available=!reduced.matches&&Date.now()<expiry;
    toggle.hidden=!available;toggle.setAttribute("aria-pressed",String(available&&enabled));
    toggle.title=enabled?"Pause fireworks":"Play fireworks";
    if(!available||!enabled||document.hidden){stop();return}
    if(raf)return;
    resize();canvas.hidden=false;document.body.classList.add("celebrating");
    // Open with a soft gold and violet bloom instead of a bright flash.
    burst(w*.13,h*.22,colors[0],1.02);burst(w*.86,h*.31,colors[1],1.10);burst(w*.51,h*.17,colors[2],.80);
    nextLaunch=0;raf=requestAnimationFrame(frame);
  }
  toggle.addEventListener("click",()=>{enabled=!enabled;try{sessionStorage.setItem("bliss-fireworks-2027",enabled?"on":"off")}catch{}sync()});
  window.addEventListener("resize",()=>{if(raf)resize()},{passive:true});
  document.addEventListener("visibilitychange",sync);
  reduced.addEventListener("change",sync);
  sync();
})();
