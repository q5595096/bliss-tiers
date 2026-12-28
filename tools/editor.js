"use strict";
(() => {
  const regions=["EU","NA","SA","AS","ME","AU","AF"], tiers=["HT1","LT1","HT2","LT2","HT3","LT3","HT4","LT4","HT5","LT5"];
  const $=sel=>document.querySelector(sel);
  const el=(tag,cls,text)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(text!==undefined)a.textContent=text;return a};
  const announce=(text,error=false)=>{const n=$("#notice");n.textContent=text;n.classList.toggle("danger",error)};
  const username=s=>typeof s==="string"&&/^[a-zA-Z0-9_]{3,16}$/.test(s);
  function clean(raw) {
    if(!raw||typeof raw!=="object"||!Array.isArray(raw.gamemodes)||!Array.isArray(raw.testers)||!Array.isArray(raw.results))throw Error("Invalid Bliss Tiers data format.");
    const modes=raw.gamemodes.filter(m=>m&&m.published===true&&typeof m.id==="string"&&typeof m.name==="string"&&m.name.trim()).map(m=>({id:m.id,name:m.name,description:String(m.description||""),...(typeof m.image==="string"&&/^assets\/[a-zA-Z0-9_-]+\.(png|webp|jpg|jpeg|gif)$/i.test(m.image)?{image:m.image}:{}),...(typeof m.icon==="string"?{icon:m.icon}:{}),published:true}));
    const ids=new Set(modes.map(m=>m.id));if(ids.size!==modes.length)throw Error("Gamemode IDs must be unique.");
    const testers=raw.testers.filter(t=>t&&username(t.name)&&regions.includes(t.region)).map(t=>({name:t.name,region:t.region,role:String(t.role||"Tester")}));
    const results=raw.results.filter(r=>r&&username(r.player)&&ids.has(r.mode)&&tiers.includes(r.tier)&&regions.includes(r.region)&&typeof r.date==="string"&&!Number.isNaN(Date.parse(r.date))).map(r=>({player:r.player,mode:r.mode,tier:r.tier,region:r.region,date:r.date,tester:username(r.tester)?r.tester:""}));
    if(modes.length!==raw.gamemodes.length||testers.length!==raw.testers.length||results.length!==raw.results.length)throw Error("The file contains invalid or unreleased entries. Correct them before importing.");
    return {season:String(raw.season||"Pre-season"),discordUrl:String(raw.discordUrl||""),gamemodes:modes,testers,results,...(raw.profiles&&typeof raw.profiles==="object"&&!Array.isArray(raw.profiles)?{profiles:raw.profiles}:{})};
  }
  let data=clean(window.BLISS_DATA||{season:"Pre-season",discordUrl:"",gamemodes:[],testers:[],results:[]});
  function list(target,items,describe,remove){
    const wrapper=$(target);wrapper.replaceChildren();
    if(!items.length){wrapper.append(el("p","loading-note","Nothing added yet."));return}
    items.forEach((value,i)=>{
      const [title,detail]=describe(value);
      const text=el("div","result-detail");text.append(el("strong","",title),el("small","",detail));
      const b=el("button","","Remove");b.type="button";b.setAttribute("aria-label","Remove "+title);
      b.addEventListener("click",()=>remove(i,value));
      const row=el("div","result-row");row.append(text,b);wrapper.append(row);
    });
  }
  function options(target,list,placeholder) {
    const select=$(target),prior=select.value;select.replaceChildren();
    if(placeholder!==undefined){const o=el("option","",placeholder);o.value="";select.append(o)}
    for(const [id,name] of list){const o=el("option","",name);o.value=id;select.append(o)}
    if([...select.options].some(o=>o.value===prior))select.value=prior;
  }
  function refresh(){
    $("#settings").elements.season.value=data.season;$("#settings").elements.discordUrl.value=data.discordUrl;
    list("#modeList",data.gamemodes,m=>[m.name,m.id+" · "+m.description],(i,m)=>{
      if(data.results.some(r=>r.mode===m.id)){announce("Remove results for this mode before removing it.",true);return}
      data.gamemodes.splice(i,1);refresh();announce("Gamemode removed from draft.");
    });
    list("#testerList",data.testers,t=>[t.name,t.region],(i)=>{data.testers.splice(i,1);refresh();announce("Tester removed from draft.")});
    list("#resultList",data.results,r=>[r.player+" · "+r.tier,(data.gamemodes.find(m=>m.id===r.mode)?.name||r.mode)+" · "+r.region+" · "+r.date+" · "+(r.tester||"No tester listed")],(i)=>{data.results.splice(i,1);refresh();announce("Result removed from draft.")});
    options("#modeSelect",data.gamemodes.map(m=>[m.id,m.name]),"Choose a published gamemode");
    options("#testerSelect",data.testers.map(t=>[t.name,t.name]),"Not listed");
  }
  $("#settings").addEventListener("submit",event=>{
    event.preventDefault();const f=new FormData(event.target);
    if(f.get("discordUrl")){
      try{const u=new URL(f.get("discordUrl"));if(u.protocol!=="https:"||!["discord.gg","discord.com","www.discord.com"].includes(u.hostname))throw Error()}
      catch{announce("Use a valid HTTPS Discord invite URL.",true);return}
    }
    data.season=f.get("season").trim();data.discordUrl=f.get("discordUrl").trim();refresh();announce("Settings updated in the draft.");
  });
  $("#modeForm").addEventListener("submit",event=>{
    event.preventDefault();const f=new FormData(event.target),name=f.get("name").trim();
    const id=name.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
    if(!id||data.gamemodes.some(m=>m.id===id)){announce("Choose a unique gamemode name using letters or numbers.",true);return}
    data.gamemodes.push({id,name,description:f.get("description").trim(),published:true});event.target.reset();refresh();announce("Public gamemode added to draft. It is not published until you upload the file.");
  });
  $("#testerForm").addEventListener("submit",event=>{
    event.preventDefault();const f=new FormData(event.target),name=f.get("name").trim();
    if(!username(name)||data.testers.some(t=>t.name.toLowerCase()===name.toLowerCase())){announce("Enter a unique Minecraft username.",true);return}
    data.testers.push({name,region:f.get("region"),role:"Tester"});event.target.reset();refresh();announce("Tester added to draft.");
  });
  $("#resultForm").addEventListener("submit",event=>{
    event.preventDefault();const f=new FormData(event.target),r=Object.fromEntries(f);
    if(!data.gamemodes.some(m=>m.id===r.mode)){announce("Add a published gamemode first.",true);return}
    if(data.results.some(p=>p.player.toLowerCase()===r.player.toLowerCase()&&p.mode===r.mode&&p.date===r.date)){announce("A result for this player, mode and date already exists. Remove the old entry to correct it.",true);return}
    data.results.push(r);event.target.reset();refresh();$("#resultForm").elements.date.value=new Date().toISOString().slice(0,10);announce("Verified result added to draft.");
  });
  $("#import").addEventListener("change",async event=>{
    const file=event.target.files[0];if(!file)return;
    try{const text=(await file.text()).trim().replace(/^\/\/[^\n]*\n/gm,"").trim().replace(/^window\.BLISS_DATA\s*=\s*/,"").replace(/;\s*$/,"");data=clean(JSON.parse(text));refresh();announce("Existing data imported. Any unsaved draft was replaced.")}
    catch(err){announce("Import failed: "+err.message,true)}event.target.value="";
  });
  $("#export").addEventListener("click",()=>{
    const blob=new Blob(["// Public site data. Never include secret information.\nwindow.BLISS_DATA = "+JSON.stringify(data,null,2)+";\n"],{type:"text/javascript"});
    const url=URL.createObjectURL(blob),a=el("a");a.href=url;a.download="data.js";a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);announce("Updated data.js exported. Replace docs/data.js and commit on GitHub.");
  });
  $("#resultForm").elements.date.value=new Date().toISOString().slice(0,10);refresh();
})();
