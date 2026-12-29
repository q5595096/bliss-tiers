"use strict";
(() => {
  const raw = window.BLISS_DATA || {};
  const data = {
    season: String(raw.season || "Pre-season"),
    gamemodes: (Array.isArray(raw.gamemodes) ? raw.gamemodes : []).filter(m => m && m.id && m.name && m.published === true),
    testers: (Array.isArray(raw.testers) ? raw.testers : []).filter(t => t && t.name),
    results: (Array.isArray(raw.results) ? raw.results : []).filter(r => r && r.player && r.mode && r.tier && r.region && r.date)
  };
  const points = { HT1:60, LT1:45, HT2:30, LT2:20, HT3:12, LT3:8, HT4:5, LT4:4, HT5:2, LT5:1 };
  // Overall achievement titles use the sum of each player's latest verified tiers.
  const achievements = [
    { min:400, name:"Combat Grandmaster", key:"grandmaster", symbol:"✦" },
    { min:250, name:"Combat Master", key:"master", symbol:"✧" },
    { min:100, name:"Combat Ace", key:"ace", symbol:"✦" },
    { min:50, name:"Combat Specialist", key:"specialist", symbol:"✧" },
    { min:20, name:"Combat Cadet", key:"cadet", symbol:"◆" },
    { min:10, name:"Combat Novice", key:"novice", symbol:"◇" },
    { min:0, name:"Rookie", key:"rookie", symbol:"·" }
  ];
  const achievementFor = total => achievements.find(a=>total>=a.min)||achievements[achievements.length-1];
  const regions = ["EU","NA"];
  const tierNames = Object.keys(points);
  const modeById = new Map(data.gamemodes.map(m => [m.id, m]));
  const validResults = data.results.filter(r => modeById.has(r.mode) && Object.hasOwn(points, r.tier) && regions.includes(r.region) && !Number.isNaN(Date.parse(r.date)));
  const latestResults = [...validResults].sort((a,b) => Date.parse(b.date)-Date.parse(a.date));
  const routes = { overview:"Overview", rankings:"Leaderboard", gamemodes:"Gamemodes", results:"Test results", testers:"Testers", tiers:"Tier guide", resources:"Resources", discord:"Discord", "minecraft-server":"Minecraft Server", "affiliate-partners":"Affiliate Partners", tiertagger:"Tiertagger" };
  const view = document.querySelector("#view");
  const crumb = document.querySelector("#crumb");
  const dialog = document.querySelector("#playerDialog");
  const sidebar = document.querySelector("#sidebar");
  const backdrop = document.querySelector("#backdrop");
  const menuToggle = document.querySelector("#menuToggle");
  let searchFocus = false;
  let rankingMode = "all";
  let rankingRegion = "all";
  let rankingQuery = "";
  let rankingTier = "all";
  let rankingLayout = "rows";
  const wideHeader=window.matchMedia("(min-width: 1101px)");
  let resultRegion = "all";
  let resultMode = "all";
  const e = (tag, cls, txt) => { const el = document.createElement(tag); if (cls) el.className = cls; if (txt !== undefined) el.textContent = txt; return el; };
  const add = (parent,...children) => { for (const child of children) parent.append(child); return parent; };
  const link = (text, href, cls="textlink") => { const a = e("a",cls,text); a.href = href; return a; };
  const dateLabel = value => new Intl.DateTimeFormat("en",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}).format(new Date(value));
  const playerKey = name => String(name).trim().toLowerCase();
  // Public profile lookups never alter recorded tier, points, or region.
  const profileCache = new Map();
  const validUsername = name => /^[a-zA-Z0-9_]{3,16}$/.test(String(name));
  const normalizeUUID = id => /^[0-9a-f]{32}$/i.test(String(id||"").replace(/-/g,""))?String(id).replace(/-/g,"").toLowerCase():"";
  const cacheKey = "bliss-profile-v1:";
  const displayName = name => profileCache.get(playerKey(name))?.username || name;
  const profileId = name => profileCache.get(playerKey(name))?.uuid || (validUsername(name)?name:"");
  const nameMCUrl = name => "https://namemc.com/profile/"+encodeURIComponent(profileId(name)||name);
  let profileFilterRefresh = null;
  const portraitUrl=(kind,id)=>"https://mc-heads.net/"+(kind==="body"?"body":"avatar")+"/"+encodeURIComponent(id)+(kind==="body"?"":"/64");
  function refreshProfileElements() {
    for(const node of document.querySelectorAll("[data-profile-name]")) node.textContent=displayName(node.dataset.profileName);
    for(const node of document.querySelectorAll("[data-profile-avatar]")) {
      const identifier=profileId(node.dataset.profileAvatar);
      if(identifier && node.dataset.identifier!==identifier) {node.dataset.identifier=identifier;node.src=portraitUrl(node.dataset.portraitKind||"avatar",identifier);}
    }
    for(const node of document.querySelectorAll("[data-profile-link]")) node.href=nameMCUrl(node.dataset.profileLink);
    if(profileFilterRefresh) profileFilterRefresh();
  }
  async function fetchProfileJSON(url) {
    const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),5000);
    try {const response=await fetch(url,{signal:controller.signal,credentials:"omit",referrerPolicy:"no-referrer"});if(!response.ok)return null;return await response.json()}catch{return null}finally{clearTimeout(timer)}
  }
  async function refreshPublicProfile(name) {
    if(!validUsername(name))return;
    const key=playerKey(name);
    let known={};
    try{known=JSON.parse(localStorage.getItem(cacheKey+key)||"{}")}catch{}
    const pinned=normalizeUUID(raw.profiles?.[key]?.uuid||raw.profiles?.[key]);
    const uuid=pinned||normalizeUUID(known.uuid);
    if(uuid) profileCache.set(key,{uuid,username:normalizeUUID(known.uuid)===uuid&&validUsername(known.username)?known.username:name});
    // A cached stable UUID follows the same Minecraft account even if its name changes.
    if(uuid&&normalizeUUID(known.uuid)===uuid&&validUsername(known.username)&&Date.now()-Number(known.time||0)<15*60*1000)return;
    const id=uuid||name;
    // Look up only already-ranked usernames; never submit search text or personal details.
    const result=await fetchProfileJSON("https://playerdb.co/api/player/minecraft/"+encodeURIComponent(id));
    const player=result?.data?.player;
    const actualUuid=normalizeUUID(player?.id||player?.raw_id);
    const username=String(player?.username||"");
    if(!actualUuid||!validUsername(username)||(uuid&&actualUuid!==uuid))return;
    if(!uuid&&playerKey(username)!==key)return;
    profileCache.set(key,{uuid:actualUuid,username});
    try{localStorage.setItem(cacheKey+key,JSON.stringify({uuid:actualUuid,username,time:Date.now()}))}catch{}
  }
  async function syncPublicProfiles() {
    const names=[...new Set(latestResults.map(r=>r.player))];
    for(const name of names) {
      const pinned=normalizeUUID(raw.profiles?.[playerKey(name)]?.uuid||raw.profiles?.[playerKey(name)]);
      if(pinned)profileCache.set(playerKey(name),{uuid:pinned,username:name});
    }
    refreshProfileElements();
    for(let i=0;i<names.length;i+=4) {await Promise.all(names.slice(i,i+4).map(refreshPublicProfile));refreshProfileElements();}
  }
  function publicProfileLink(name) {
    const a=link("View NameMC profile ↗",nameMCUrl(name),"namemc-link");
    a.target="_blank";a.rel="noopener noreferrer";a.dataset.profileLink=name;
    return a;
  }
  const badge = tier => e("span","tier "+tier.toLowerCase(),tier);
  function achievementMark(a) {
    const mark=e("span","achievement-mark achievement-art art-"+a.key);
    mark.setAttribute("aria-hidden","true");return mark;
  }
  function achievementBadge(total) {
    const a=achievementFor(total);
    const chip=add(e("span","achievement-badge achievement-"+a.key),achievementMark(a),e("span","",a.name));
    chip.title="Overall achievement · "+total+" total points";
    return chip;
  }
  function achievementList() {
    const list=e("ul","achievement-list");
    for(const a of achievements) {
      const row=add(e("li","achievement-row achievement-"+a.key),
        achievementMark(a),e("strong","achievement-name",a.name),
        e("span","achievement-threshold",a.min===0?"0–9 points":a.min+"+ points"));
      add(list,row);
    }
    return list;
  }
  function pointsTable() {
    const table=e("table","information-points");
    add(table,tableHeader(["Tier","High Tier (HT)","Low Tier (LT)"]));
    const body=e("tbody");
    for(let i=1;i<=5;i++){
      const row=e("tr","points-tier-"+i),header=e("th","","Tier "+i);header.scope="row";
      add(row,header,...["HT"+i,"LT"+i].map(t=>add(e("td"),add(e("span","points-value"),badge(t),e("strong","",String(points[t]))))));
      add(body,row);
    }
    return add(table,body);
  }
  function rankingInformation() {
    const details=e("details","ranking-information");
    const symbol=e("span","information-symbol","i");symbol.setAttribute("aria-hidden","true");
    const caret=e("span","information-caret","⌄");caret.setAttribute("aria-hidden","true");
    add(details,add(e("summary","information-trigger"),symbol,e("span","","Information"),caret));
    const panel=e("div","information-panel"),controls=e("div","information-switch");
    controls.setAttribute("role","group");controls.setAttribute("aria-label","Ranking information");
    const content=e("section","information-content");content.id="rankingInfoContent";
    const options=[["titles","Titles"],["points","Points"]];
    const select=key=>{
      for(const b of controls.querySelectorAll("button"))b.setAttribute("aria-pressed",String(b.dataset.info===key));
      content.replaceChildren();
      if(key==="titles"){
        add(content,e("h2","","Achievement titles"),e("p","","Titles are earned with your total points across all released gamemodes."),achievementList());
      }else{
        add(content,e("h2","","Ranking points"),e("p","","Overall points are the sum of your latest verified tier in each gamemode."),pointsTable());
      }
    };
    for(const [key,label] of options){
      const b=e("button","information-tab",label);b.type="button";b.dataset.info=key;b.setAttribute("aria-controls",content.id);b.addEventListener("click",()=>select(key));add(controls,b);
    }
    add(panel,controls,content);add(details,panel);select("titles");return details;
  }
  function modeVisual(mode, cls="mode-icon") {
    const wrap=e("span",cls);
    if(typeof mode.image==="string" && /^assets\/[a-zA-Z0-9_-]+\.(png|webp|jpg|jpeg|gif)$/i.test(mode.image)) {
      const img=e("img","mode-image");img.src=mode.image;img.alt="";img.width=64;img.height=64;
      img.addEventListener("error",()=>{wrap.replaceChildren(document.createTextNode(mode.icon||"◆"))},{once:true});
      add(wrap,img);
    } else wrap.textContent=mode.icon||"◆";
    return wrap;
  }
  function avatar(name) {
    const wrap=e("span","avatar");
    const fallback=e("span","avatar-fallback",String(name).trim().slice(0,2).toUpperCase());
    add(wrap,fallback);
    const identifier=profileId(name);
    if(identifier) {
      const img=e("img","player-avatar");img.alt="";img.width=64;img.height=64;img.loading="eager";img.referrerPolicy="no-referrer";
      img.dataset.profileAvatar=name;img.dataset.identifier=identifier;
      img.addEventListener("load",()=>{img.hidden=false;fallback.hidden=true});
      img.addEventListener("error",()=>{img.hidden=true;fallback.hidden=false});
      img.src="https://mc-heads.net/avatar/"+encodeURIComponent(identifier)+"/64";img.hidden=true;add(wrap,img);
    }
    return wrap;
  }
  const overallIcon = cls => modeVisual({id:"all",name:"Overall",image:"assets/overall.webp",icon:"▥"},cls);
  function skinPortrait(name) {
    const wrap=e("span","skin-portrait");
    const fallback=e("span","skin-fallback",displayName(name).slice(0,2).toUpperCase());
    add(wrap,fallback);
    const identifier=profileId(name);
    if(identifier) {
      const img=e("img","skin-render");img.alt="";img.loading="eager";img.decoding="async";img.referrerPolicy="no-referrer";
      img.dataset.profileAvatar=name;img.dataset.identifier=identifier;img.dataset.portraitKind="body";
      img.hidden=true;
      img.addEventListener("load",()=>{img.hidden=false;fallback.hidden=true});
      img.addEventListener("error",()=>{
        if(img.dataset.portraitKind==="body"){img.dataset.portraitKind="avatar";img.classList.add("skin-head-only");img.src=portraitUrl("avatar",img.dataset.identifier);}
        else {img.hidden=true;fallback.hidden=false;}
      });
      img.src=portraitUrl("body",identifier);add(wrap,img);
    }
    return wrap;
  }
  const regionLabels={EU:"Europe",NA:"North America",SA:"South America",AS:"Asia",ME:"Middle East",AU:"Oceania",AF:"Africa"};
  function regionBadge(region){const node=e("span","region-pill region-"+String(region).toLowerCase(),region);node.title=regionLabels[region]||region;return node;}
  function tierTiles(p,mode="all",detailed=false) {
    const grid=e("div","tier-tiles");
    const modes=mode==="all"?data.gamemodes:data.gamemodes.filter(m=>m.id===mode);
    for(const m of modes){
      const r=p.tiers.get(m.id),item=e("div","tier-tile"+(r?"":" unranked"));
      const visual=modeVisual(m,"tile-visual");
      const rank=r?badge(r.tier):e("span","tier no-tier","—");
      item.title=m.name+" · "+(r?r.tier:"Unranked");item.setAttribute("aria-label",item.title);
      add(item,visual,rank,e("span","tile-name",m.name));
      if(detailed&&r)add(item,e("span","tile-date",dateLabel(r.date)));
      add(grid,item);
    }
    return grid;
  }
  function rankingCards(list,{mode="all",filtered=false,preview=false}={}) {
    const frag=document.createDocumentFragment(),cards=e("div","ranking-cards");
    for(const [index,p] of list.entries()){
      const rank=p.rank||index+1,card=e("article","ranking-card podium-"+Math.min(rank,4));
      const summary=e("button","card-summary");summary.type="button";summary.addEventListener("click",()=>showPlayer(p.name));
      const stage=add(e("span","card-stage"),skinPortrait(p.name),e("span","card-rank","#"+rank));
      const name=e("span","card-name",displayName(p.name));name.dataset.profileName=p.name;
      const score=add(e("span","card-score"),e("strong","",String(p.total)),e("span",""," points"));
      const info=add(e("span","card-info"),add(e("span","card-name-row"),name,e("span","card-arrow","›")),achievementBadge(overallPoints(p)),add(e("span","card-meta"),regionBadge(p.region),score));
      add(summary,stage,info);
      add(card,summary,add(e("div","card-tier-section"),e("span","card-tier-label",mode==="all"?"Gamemode tiers":"Tier"),tierTiles(p,mode)));
      add(cards,card);
    }
    if(list.length)add(frag,cards);
    else add(frag,filtered?empty("⌕","No matching players","Try another username, region or tier."):empty("▥","The ladder is waiting","No verified players have been ranked yet.",preview?["Explore gamemodes →","#gamemodes"]:undefined));
    return frag;
  }
  // A compact, Bliss-branded leaderboard with full skins and a responsive tier rack.
  function compactTiers(p,mode) {
    const rack=e("div","compact-tier-rack");
    for(const m of data.gamemodes.filter(m=>mode==="all"||m.id===mode)){
      const r=p.tiers.get(m.id),item=e("div","compact-tier"+(r?"":" compact-unranked"));
      item.title=m.name+" · "+(r?r.tier:"Unranked");item.setAttribute("aria-label",item.title);
      add(item,modeVisual(m,"compact-mode-icon"),r?badge(r.tier):e("span","tier no-tier","—"),e("span","compact-mode-name",m.name));
      add(rack,item);
    }
    return rack;
  }
  function rankingRows(list,{mode="all",filtered=false,preview=false}={}) {
    if(!list.length)return filtered?empty("⌕","No matching players","Try another username, region or tier."):empty("▥","The ladder is waiting","No verified players have been ranked yet.",preview?["Explore gamemodes →","#gamemodes"]:undefined);
    const container=e("div","compact-rows");
    const header=add(e("div","compact-row-head"),e("span","","Rank"),e("span","","Player"),e("span","","Region"),e("span","",mode==="all"?"Gamemode tiers":"Tier"));
    header.setAttribute("aria-hidden","true");add(container,header);
    for(const [index,p] of list.entries()){
      const rank=p.rank||index+1, row=e("article","compact-row podium-"+Math.min(rank,4));
      const position=e("span","compact-position","#"+rank);position.setAttribute("aria-label","Rank "+rank);
      const button=e("button","compact-player");button.type="button";button.addEventListener("click",()=>showPlayer(p.name));
      const name=e("strong","compact-player-name",displayName(p.name));name.dataset.profileName=p.name;
      const score=e("span","compact-score",p.total+" pts");
      score.title=p.total+" points"+(mode==="all"?" overall":" in this gamemode");
      const details=add(e("span","compact-player-details"),name,add(e("span","compact-player-meta"),achievementBadge(overallPoints(p)),score));
      add(button,add(e("span","compact-skin"),skinPortrait(p.name)),details,e("span","compact-arrow","›"));
      add(row,position,button,add(e("div","compact-region"),regionBadge(p.region)),compactTiers(p,mode));add(container,row);
    }
    return container;
  }
  function rankingDisplay(list,opts){
    if(rankingLayout==="cards")return rankingCards(list,opts);
    if(rankingLayout==="table")return leaderboard(list,opts);
    return rankingRows(list,opts);
  }
  const empty = (icon,title,description,action) => {
    const node = add(e("div","empty"), e("div","empty-icon",icon), e("h3","",title), e("p","",description));
    if(action) add(node,link(action[0],action[1]));
    return node;
  };
  function buildPlayers(results=latestResults) {
    // Each player contributes their latest verified result per mode, not cumulative tests.
    const all = new Map();
    for(const result of results) {
      const key = playerKey(result.player);
      if(!all.has(key)) all.set(key,{name:result.player,region:result.region,tiers:new Map()});
      const p=all.get(key);
      if(!p.tiers.has(result.mode)) p.tiers.set(result.mode,result);
    }
    return [...all.values()].map(p => ({
      ...p, total:[...p.tiers.values()].reduce((sum,r)=>sum+points[r.tier],0),
      best:[...p.tiers.values()].sort((a,b)=>points[b.tier]-points[a.tier])[0]
    })).sort((a,b)=>b.total-a.total || a.name.localeCompare(b.name,undefined,{sensitivity:"base"}));
  }
  const players = buildPlayers();
  const overallPointsByPlayer=new Map(players.map(p=>[playerKey(p.name),p.total]));
  const overallPoints=p=>overallPointsByPlayer.get(playerKey(p.name))??p.total;
  function playerButton(name) {
    const label=e("span","player-name",displayName(name));label.dataset.profileName=name;
    const button=add(e("button","player-button"),avatar(name),label);
    button.type="button"; button.addEventListener("click",()=>showPlayer(name)); return button;
  }
  function showPlayer(name) {
    const p = players.find(p=>playerKey(p.name)===playerKey(name));
    if(!p) return;
    const rank=players.indexOf(p)+1,body=document.querySelector("#playerContent");body.replaceChildren();
    const title=e("h2","profile-name",displayName(p.name));title.id="playerTitle";title.dataset.profileName=p.name;
    const best=add(e("div","profile-best"),modeVisual(modeById.get(p.best.mode),"profile-best-icon"),badge(p.best.tier),e("span","",modeById.get(p.best.mode).name));
    const namedRegion=add(e("div","profile-region"),regionBadge(p.region),e("span","",regionLabels[p.region]||p.region));
    const profileLink=publicProfileLink(p.name);profileLink.textContent="NameMC ↗";profileLink.classList.add("profile-external");
    const details=add(e("div","profile-details"),title,achievementBadge(p.total),namedRegion,best,profileLink);
    add(body,add(e("div","profile-hero podium-"+Math.min(rank,4)),add(e("div","profile-stage"),skinPortrait(p.name)),details));
    const overall=add(e("div","profile-position podium-"+Math.min(rank,4)),e("span","position-rank","#"+rank),add(e("span","position-info"),add(e("span","position-label"),overallIcon("position-overall-icon"),e("strong","","Overall")),e("small","","All gamemodes")),add(e("span","position-points"),e("strong","",String(p.total)),e("small","","points")));
    add(body,add(e("section","profile-section"),e("h3","","Position"),overall));
    add(body,add(e("section","profile-section"),e("h3","","Gamemode tiers"),tierTiles(p,"all",true)));
    if(!dialog.open) dialog.showModal();
  }
  function tableHeader(labels) {
    const row=e("tr");for(const label of labels){const th=e("th","",label);th.scope="col";add(row,th)}return add(e("thead"),row);
  }
  function leaderboard(list,{mode="all",preview=false,filtered=false}={}) {
    const table=e("table","ranking-table");
    add(table,tableHeader(["Rank","Player","Region",mode==="all"?"Gamemode tiers":"Tier","Points"]));
    const body=e("tbody");
    list.forEach((p,index)=>{
      const row=e("tr"),rank=p.rank||index+1;
      const rankCell=add(e("td","rank-cell"),e("span","rank-number rank-"+Math.min(rank,4),"#"+rank));
      const playerCell=add(e("td","player-cell"),playerButton(p.name),add(e("div","table-achievement"),achievementBadge(overallPoints(p))),publicProfileLink(p.name));
      const regionCell=add(e("td","region-cell"),e("span","region-pill",p.region));
      const tierCell=e("td","tiers-cell"),tierList=e("div","rank-tier-list");
      for(const [id,r] of p.tiers) {
        if(mode!=="all"&&id!==mode)continue;
        const m=modeById.get(id);
        const item=add(e("span","rank-tier-item"),modeVisual(m,"rank-mode-icon"),badge(r.tier));
        item.title=m.name+" · "+r.tier;item.setAttribute("aria-label",m.name+" "+r.tier);add(tierList,item);
      }
      add(tierCell,tierList);
      add(row,rankCell,playerCell,regionCell,tierCell,add(e("td","score-cell"),e("strong","number",String(p.total)),e("span","score-unit"," pts")));
      add(body,row);
    });
    add(table,body);
    const wrapper=add(e("div","table-wrap ranking-wrap"),table);const fragment=document.createDocumentFragment();add(fragment,wrapper);
    if(!list.length) add(fragment,filtered?empty("⌕","No matching players","Try another username, region or tier."):empty("▥","The ladder is waiting","No verified players have been ranked yet.",preview?["Explore gamemodes →","#gamemodes"]:undefined));
    return fragment;
  }
  function pageHeader(title,description) {return add(e("div","page-heading"),e("h1","",title),e("p","",description));}
  function resultList(list,limit=Infinity) {
    if(!list.length)return empty("◷","No test results yet","Verified results will appear here once testing begins.");
    const wrapper=e("div");
    for(const r of list.slice(0,limit)) {
      const detail=add(e("div","result-detail"),playerButton(r.player),e("small","",modeById.get(r.mode).name+" · "+r.region+(r.tester?" · "+r.tester:"")));
      add(wrapper,add(e("div","result-row"),detail,badge(r.tier),e("span","result-date",dateLabel(r.date))));
    }
    return wrapper;
  }
  function testerList(list,compact=false) {
    if(!list.length)return empty("✦","No testers listed","The tester roster will appear when the season opens.");
    const wrap=e("div",compact?"":"tester-grid");
    for(const t of list) {
      const count=validResults.filter(r=>r.tester && playerKey(r.tester)===playerKey(t.name)).length;
      if(compact) {
        const description=add(e("div","result-detail"),e("strong","",t.name),e("small","",t.region||"Tester"));
        add(wrap,add(e("div","result-row"),avatar(t.name),description,e("span","pill green",count+" tests")));
      } else {
        const heading=add(e("div","tester-header"),avatar(t.name),add(e("div"),e("h2","",t.name),e("p","",t.role||"Tester")));
        add(wrap,add(e("article","tester-card"),heading,add(e("div","tester-meta"),e("span","pill",t.region||"Global"),e("span","pill green",count+" verified tests"))));
      }
    }
    return wrap;
  }
  function renderOverview() {
    add(view,document.querySelector("#overviewTemplate").content.cloneNode(true));
    const seasonMark=view.querySelector(".eyebrow");
    seasonMark.replaceChildren(e("span","signal"),document.createTextNode(data.season.toUpperCase()));
    const stats=view.querySelector("#stats");
    for(const [icon,value,label] of [["♙",players.length,"Ranked players"],["◆",data.gamemodes.length,"Released modes"],["◷",validResults.length,"Test results"],["✦",data.testers.length,"Testers"]]){
      add(stats,add(e("article","stat"),e("div","stat-icon",icon),add(e("div"),e("div","stat-value",String(value)),e("div","stat-label",label))));
    }
    add(view.querySelector("#overviewLeaderboard"),rankingDisplay(players.slice(0,5),{preview:true}));
    add(view.querySelector("#overviewResults"),resultList(latestResults,4));
    add(view.querySelector("#overviewTesters"),testerList(data.testers.slice(0,4),true));
    if(data.gamemodes.length) {
      const launch=view.querySelector(".launch-card");launch.replaceChildren();
      const featured=data.gamemodes[0], only=data.gamemodes.length===1;
      add(launch,add(e("div","launch-top"),modeVisual(featured,"lockmark"),e("span","pill green","RELEASED")),add(e("div"),e("h2","",only?featured.name:data.gamemodes.length+" gamemodes available"),e("p","",only?(featured.description||"Explore the current ladder."):"Explore the current ladder and find your next challenge.")),link("Browse gamemodes →","#gamemodes"));
    }
  }
  function selectField(label,values,current,listener) {
    const l=add(e("label","field"),e("span","",label));
    const select=e("select");
    for(const [key,name] of values){const option=e("option","",name);option.value=key;add(select,option)}
    select.value=current;select.addEventListener("change",()=>listener(select.value));add(l,select);return l;
  }
  const modesOptions=()=>[["all","Overall"],...data.gamemodes.map(m=>[m.id,m.name])];
  const regionOptions=[["all","All regions"],...regions.map(region=>[region,region])];
  function renderRankings() {
    const head=add(e("div","ranking-heading"),add(e("div","page-heading"),e("h1","","Rankings")),add(e("div","ranking-summary"),e("span","season-dot"),e("span","",data.season),e("strong","",players.length+" ranked")));
    add(view,head);
    const modes=e("div","mode-tabs");modes.setAttribute("aria-label","Gamemode filter");
    const panel=e("section","panel ranking-panel compact-ranking-panel"), filters=e("div","filters compact-filters");filters.id="rankingFilters";
    const search=e("input");search.type="search";search.id="playerSearch";search.placeholder="Search player…";search.value=rankingQuery;
    const searchLabel=add(e("label","field search"),e("span","","Player search"),search);
    const content=e("div","rankings-content");const count=e("span","count");count.setAttribute("aria-live","polite");
    const layoutChoices=e("div","ranking-view-switch");layoutChoices.setAttribute("role","group");layoutChoices.setAttribute("aria-label","Ranking layout");
    const filterButton=e("button","compact-filter-button","Filters");filterButton.type="button";filterButton.setAttribute("aria-controls",filters.id);
    const setFilters=open=>{filters.hidden=!open;filterButton.setAttribute("aria-expanded",String(open));};
    filterButton.addEventListener("click",()=>setFilters(filters.hidden));
    setFilters(Boolean(rankingQuery||rankingRegion!=="all"||rankingTier!=="all"||searchFocus));
    const choices=[{id:"all",name:"Overall"},...data.gamemodes];
    function refreshSelected() {
      for(const b of modes.querySelectorAll("button")) {const active=b.dataset.mode===rankingMode;b.classList.toggle("selected",active);b.setAttribute("aria-pressed",String(active));}
    }
    const update=()=>{
      let list=rankingMode==="all"?players:buildPlayers(latestResults.filter(r=>r.mode===rankingMode));
      list=list.map((p,i)=>({...p,rank:i+1}));
      list=list.filter(p=>(rankingRegion==="all"||p.region===rankingRegion)&&(rankingTier==="all"||p.best.tier===rankingTier)&&(playerKey(displayName(p.name)).includes(playerKey(rankingQuery))||playerKey(p.name).includes(playerKey(rankingQuery))));
      count.textContent=list.length+" player"+(list.length!==1?"s":"");
      refreshSelected();
      const opts={mode:rankingMode,filtered:rankingRegion!=="all"||rankingTier!=="all"||rankingQuery.trim()!==""};
      content.replaceChildren(rankingDisplay(list,opts));
      filterButton.textContent="Filters"+((rankingQuery?1:0)+(rankingRegion!=="all"?1:0)+(rankingTier!=="all"?1:0)>0?" · Active":"");
      for(const b of layoutChoices.querySelectorAll("button")){const selected=b.dataset.layout===rankingLayout;b.setAttribute("aria-pressed",String(selected));b.classList.toggle("selected",selected);}
    };
    for(const m of choices) {
      const b=e("button","mode-tab");b.type="button";b.dataset.mode=m.id;
      add(b,m.id==="all"?modeVisual({id:"all",name:"Overall",image:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"assets/rankings-icon.png":"assets/rankings-icon.gif",icon:"🏆"},"tab-overall overall-trophy"):modeVisual(m,"tab-mode-icon"),e("span","",m.name));
      b.addEventListener("click",()=>{rankingMode=m.id;update()});
      add(modes,b);
    }
    for(const [id,label] of [["rows","Rows"],["cards","Cards"],["table","Table"]]){
      const b=e("button","view-choice",label);b.type="button";b.dataset.layout=id;b.addEventListener("click",()=>{rankingLayout=id;update()});add(layoutChoices,b);
    }
    search.addEventListener("input",()=>{rankingQuery=search.value;update()});
    const clear=e("button","clear-ranking-filters","Clear");clear.type="button";clear.addEventListener("click",()=>{
      rankingQuery="";rankingTier="all";rankingRegion="all";search.value="";
      for(const select of filters.querySelectorAll("select"))select.value="all";update();
    });
    add(filters,searchLabel,selectField("Region",regionOptions,rankingRegion,v=>{rankingRegion=v;update()}),selectField("Tier",[["all","All tiers"],...tierNames.map(t=>[t,t])],rankingTier,v=>{rankingTier=v;update()}),clear);
    const toolbar=add(e("div","leaderboard-toolbar"),count,add(e("div","leaderboard-actions"),filterButton,layoutChoices,rankingInformation()));
    add(panel,toolbar,filters,content);add(view,modes,panel);
    add(view,add(e("div","ranking-bottom-note"),e("p","","Points use the latest verified tier in each gamemode."),link("View tier guide →","#tiers")));
    profileFilterRefresh=update;update();
    if(searchFocus){searchFocus=false;setFilters(true);requestAnimationFrame(()=>search.focus())}
  }
  function renderGamemodes() {
    add(view,pageHeader("Gamemodes","Discover the custom PvP gamemodes as they become available."));
    if(!data.gamemodes.length) {
      const content=add(e("div"),e("span","pill purple","COMING SOON"),e("h2","","Something new is on the horizon."),e("p","","Bliss Tiers is preparing its first collection of custom gamemodes. The names, rules and rankings will be revealed here when they are ready."));
      add(view,add(e("div","reveal-panel"),content,add(e("div","reveal-art"),add(e("div"),e("span","","?")))));
      add(view,add(e("section","panel"),empty("◇","No gamemodes revealed","Check back for announcements.")));
    } else {
      const grid=e("div","mode-grid");
      for(const m of data.gamemodes) {
        const c=add(e("article","mode-card"),modeVisual(m),e("h2","",m.name),e("p","",m.description||"Competitive PvP gamemode."));
        const a=link("View rankings →","#rankings");a.addEventListener("click",()=>{rankingMode=m.id;rankingQuery="";rankingTier="all";rankingRegion="all"});
        add(c,e("span","pill green","RELEASED"),a);add(grid,c);
      }add(view,grid);
    }
  }
  function renderResults() {
    add(view,pageHeader("Test results","Track verified tier updates from across all released gamemodes."));
    const panel=e("section","panel"), filters=e("div","filters"), list=e("div"), count=e("span","count");
    const update=()=>{
      const results=latestResults.filter(r=>(resultMode==="all"||r.mode===resultMode)&&(resultRegion==="all"||r.region===resultRegion));
      count.textContent=results.length+" result"+(results.length!==1?"s":"");
      list.replaceChildren(resultList(results));
    };
    add(filters,selectField("Gamemode",[["all","All gamemodes"],...data.gamemodes.map(m=>[m.id,m.name])],resultMode,v=>{resultMode=v;update()}),selectField("Region",regionOptions,resultRegion,v=>{resultRegion=v;update()}),count);
    add(view,add(panel,filters,list));update();
  }
  function renderTesters() {
    add(view,pageHeader("Testers","The community members responsible for verified tier tests."));
    if(data.testers.length) add(view,testerList(data.testers));else add(view,add(e("section","panel"),testerList([])));
  }
  function renderTiers() {
    add(view,pageHeader("Tier guide","Understand the ranking system and overall point values."));
    const grid=e("div","tier-guide");
    const titles={1:"Tier 1",2:"Tier 2",3:"Tier 3",4:"Tier 4",5:"Tier 5"};
    for(let i=1;i<=5;i++){
      const c=add(e("article","guide-card"),e("h2","",titles[i]));
      for(const tier of ["HT"+i,"LT"+i]) add(c,add(e("div","guide-row"),badge(tier),e("span","",points[tier]+" pts")));
      add(grid,c);
    }
    add(view,grid,add(e("div","info-box"),e("strong","","HT = High Tier · LT = Low Tier"),e("p","","HT1 is the highest rank; LT5 is the entry-level rank. Each released gamemode has its own tier ladder. These point values are provisional for pre-season and may be adjusted before launch.")));
    add(view,add(e("section","achievement-guide panel"),e("h2","","Achievement titles"),e("p","","Your title is determined by your overall points."),achievementList()));
  }
  const resourceSpecs = [
    {id:"discord",title:"Discord",image:"assets/discord-icon.png",icon:"☏",description:"The official Bliss Tiers Discord is where you can find all the information you need, including gamemode details, rules and announcements. You can request tier tests, contact testers and stay up to date with the community.",accent:"discord"},
    {id:"minecraft-server",title:"Minecraft Server",image:"assets/minecraft-server-icon.png",icon:"▦",description:"Bliss PvP Club is currently in development. The server is not open to the public yet; access is restricted to staff members and developers.",accent:"minecraft"},
    {id:"affiliate-partners",title:"Affiliate Partners",icon:"∞",description:"Official community partners and affiliates.",accent:"partners"},
    {id:"tiertagger",title:"Tiertagger",image:"assets/tiertagger-icon.png",icon:"⌁",description:"A dedicated tier-tagging tool for the Bliss Tiers community. Tiertagger is currently in development and will be released soon.",accent:"tiertagger"}
  ];
  const httpsResource = value => {
    try {const url=new URL(value);return url.protocol==="https:"&&!url.username&&!url.password?url:null;}catch{return null;}
  };
  function externalResource(text,url){
    const a=link(text,url.href,"button secondary resource-action");a.target="_blank";a.rel="noopener noreferrer";return a;
  }
  const listedPartners=()=> (Array.isArray(raw.affiliatePartners)?raw.affiliatePartners:[]).filter(p=>p&&typeof p.name==="string"&&p.name.trim());
  function partnerServerRow(server){
    const row=e("div","affiliate-server"),name=typeof server.name==="string"?server.name:"Server",address=server.address.trim();
    const code=e("code","resource-address",address),copy=e("button","button secondary resource-action affiliate-copy","Copy IP"),feedback=e("span","resource-feedback");
    copy.type="button";copy.setAttribute("aria-label","Copy "+name+" IP");feedback.setAttribute("role","status");
    copy.addEventListener("click",async()=>{
      try{await navigator.clipboard.writeText(address);feedback.textContent="Copied!";}
      catch{feedback.textContent="Select and copy the address above.";}
    });
    add(row,e("strong","affiliate-server-label",name),add(e("div","affiliate-server-address"),code,copy),feedback);
    return row;
  }
  function affiliateCard(partner){
    const card=e("article","panel discord-hero affiliate-hero");
    if(typeof partner.banner==="string"&&/^assets\/[a-zA-Z0-9_-]+\.(png|webp|jpg|jpeg|gif)$/i.test(partner.banner)){
      const banner=e("img","discord-hero-banner");banner.src=partner.banner;banner.alt=partner.bannerAlt||partner.name;banner.width=1536;banner.height=699;banner.decoding="async";add(card,banner);
    }
    const body=e("div","affiliate-body");
    const header=add(e("div","affiliate-heading"),e("h2","",partner.name));
    if(partner.tagline)add(header,e("p","affiliate-tagline",partner.tagline));
    add(body,header);
    if(partner.description)add(body,e("p","resource-description affiliate-description",partner.description));
    const grid=e("div","affiliate-servers");
    for(const server of (Array.isArray(partner.servers)?partner.servers:[])){
      if(server&&typeof server.address==="string"&&server.address.trim())add(grid,partnerServerRow(server));
    }
    if(grid.children.length)add(body,grid);
    const discord=httpsResource(partner.discordUrl);
    if(discord&&["discord.gg","discord.com","www.discord.com"].includes(discord.hostname)){
      const join=externalResource("Join "+partner.name+" Discord ↗",discord);join.classList.add("resource-discord-join","affiliate-join");add(body,join);
    }
    const site=httpsResource(partner.url);if(site)add(body,externalResource("Visit "+partner.name+" ↗",site));
    return add(card,body);
  }
  function resourceCard(spec,showTitle=true){
    const card=e("article","panel resource-card resource-"+spec.accent);
    const icon=e("span","resource-icon");
    if(spec.image){const img=e("img","resource-icon-image");img.src=spec.image;img.alt="";img.width=30;img.height=30;img.addEventListener("error",()=>{icon.textContent=spec.icon},{once:true});add(icon,img);}else icon.textContent=spec.icon;
    const heading=add(e("div","resource-card-heading"),icon);
    heading.firstChild.setAttribute("aria-hidden","true");
    if(showTitle)add(heading,e("h2","",spec.title));
    add(card,heading);
    if(spec.id!=="discord")add(card,e("p","resource-description",spec.description));
    let available=false;
    if(spec.id==="discord"){
      const url=httpsResource(raw.discordUrl);
      if(url&&["discord.gg","discord.com","www.discord.com"].includes(url.hostname)){
        const join=link("Join Discord ↗",url.href,"button secondary resource-action resource-discord-join");
        const copy=e("button","button secondary resource-action discord-copy-invite","Copy invite"),feedback=e("span","resource-feedback discord-invite-feedback");
        copy.type="button";feedback.setAttribute("role","status");
        copy.addEventListener("click",async()=>{
          try{await navigator.clipboard.writeText(url.href);feedback.textContent="Invite copied!";}
          catch{feedback.textContent=url.href;}
        });
        add(card,add(e("div","discord-invite-actions"),join,copy,feedback));available=true;
      }
    }
    if(spec.id==="discord")add(card,e("p","resource-description",spec.description));
    if(spec.id==="minecraft-server"){
      const address=typeof raw.minecraftServer==="string"?raw.minecraftServer.trim():"";
      if(address){
        const addressText=e("code","resource-address",address),copy=e("button","button secondary resource-action","Copy server address"),feedback=e("span","resource-feedback");
        copy.type="button";feedback.setAttribute("role","status");
        copy.addEventListener("click",async()=>{
          try{await navigator.clipboard.writeText(address);feedback.textContent="Copied!";}
          catch{feedback.textContent="Select and copy the address above.";}
        });
        add(card,add(e("div","resource-server"),addressText,copy,feedback));available=true;
      }
    }
    if(spec.id==="affiliate-partners"){
      const list=e("ul","resource-partners");
      for(const partner of listedPartners()){
        add(list,add(e("li","resource-partner"),link(partner.name+" →","#affiliate-partners","button secondary resource-action")));
      }
      if(list.children.length){add(card,list);available=true;}
    }
    if(!available)add(card,e("span","resource-status","Coming soon"));
    if(spec.id==="tiertagger"){
      card.classList.add("resource-coming-soon-link");card.tabIndex=0;card.setAttribute("role","link");card.setAttribute("aria-label","Tiertagger — coming soon");
      const open=()=>{location.hash="tiertagger"};
      card.addEventListener("click",open);card.addEventListener("keydown",event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();open();}});
    }
    return card;
  }
  function renderResources(){
    add(view,add(e("div","page-heading"),e("h1","","Resources")));
    const grid=e("div","resource-grid");
    for(const spec of resourceSpecs)add(grid,resourceCard(spec));
    add(view,grid);
  }
  function renderResource(id){
    const spec=resourceSpecs.find(item=>item.id===id);
    add(view,add(e("div","page-heading"),e("h1","",spec.title)));
    if(id==="affiliate-partners"&&listedPartners().length){const list=e("div","affiliate-grid");for(const partner of listedPartners())add(list,affiliateCard(partner));add(view,list);return;}
    const card=resourceCard(spec,false);
    if(id!=="discord"&&id!=="minecraft-server"){add(view,card);return;}
    const minecraft=id==="minecraft-server";
    const banner=e("img","discord-hero-banner");banner.src=minecraft?"assets/minecraft-server-banner.webp":"assets/discord-banner.webp";banner.alt=minecraft?"Bliss PvP Club gold logo on a black and gold wave background":"Bliss Tiers pink gem logo on a golden wave background";banner.width=1536;banner.height=704;banner.decoding="async";
    card.classList.remove("panel");card.classList.add("discord-hero-body");
    if(minecraft)card.classList.add("minecraft-hero-body");
    add(card.querySelector(".resource-card-heading"),e("h2","",minecraft?"Bliss PvP Club":"Bliss Tiers Community"));
    add(view,add(e("section","panel discord-hero"+(minecraft?" minecraft-hero":"")),banner,card));
  }
  const renderers={overview:renderOverview,rankings:renderRankings,gamemodes:renderGamemodes,results:renderResults,testers:renderTesters,tiers:renderTiers,resources:renderResources,discord:()=>renderResource("discord"),"minecraft-server":()=>renderResource("minecraft-server"),"affiliate-partners":()=>renderResource("affiliate-partners"),tiertagger:()=>renderResource("tiertagger")};
  function render() {
    const hash=location.hash.slice(1).toLowerCase();const route=Object.hasOwn(routes,hash)?hash:"rankings";profileFilterRefresh=null;
    crumb.textContent=routes[route];
    document.title=routes[route]+" · Bliss Tiers";
    for(const nav of document.querySelectorAll(".navlink")) { const active=nav.dataset.route===route||(nav.dataset.route==="resources"&&resourceSpecs.some(spec=>spec.id===route));nav.classList.toggle("active",active);if(active)nav.setAttribute("aria-current","page");else nav.removeAttribute("aria-current");}
    view.replaceChildren();renderers[route]();closeMenu();
    window.scrollTo(0,0);
  }
  function closeMenu(){sidebar.classList.remove("open");backdrop.hidden=true;menuToggle.setAttribute("aria-expanded","false");menuToggle.setAttribute("aria-label","Open menu");}
  function focusSearch(){
    const search=document.querySelector("#playerSearch"),filters=document.querySelector("#rankingFilters");
    if(search&&filters){if(filters.hidden)document.querySelector(".compact-filter-button")?.click();search.focus();}
    else {searchFocus=true;location.hash="rankings"}
  }
  // The same search, fireworks and community controls are moved between the
  // desktop navigation bar and compact mobile header, keeping one live control.
  function placeHeaderActions(){
    const actions=document.querySelector(".top-actions"),target=document.querySelector(wideHeader.matches?"#desktopActions":"#mobileActions");
    if(actions&&target&&actions.parentNode!==target)target.append(actions);
    closeMenu();
  }
  wideHeader.addEventListener("change",placeHeaderActions);placeHeaderActions();
  document.addEventListener("click",event=>{
    const opened=document.querySelector(".ranking-information[open]");
    if(opened&&!opened.contains(event.target))opened.open=false;
  });
  menuToggle.addEventListener("click",()=>{
    if(sidebar.classList.contains("open"))closeMenu();
    else {sidebar.classList.add("open");backdrop.hidden=false;menuToggle.setAttribute("aria-expanded","true");menuToggle.setAttribute("aria-label","Close menu");}
  });
  backdrop.addEventListener("click",closeMenu);
  for(const nav of document.querySelectorAll(".navlink")) nav.addEventListener("click",closeMenu);
  document.querySelector("#globalSearch").addEventListener("click",focusSearch);
  document.querySelector("#closeDialog").addEventListener("click",()=>dialog.close());
  dialog.addEventListener("click",event=>{if(event.target===dialog){const rect=dialog.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)dialog.close()}});
  document.addEventListener("keydown",event=>{
    if(event.key==="Escape"){closeMenu();const info=document.querySelector(".ranking-information[open]");if(info){info.open=false;info.querySelector("summary")?.focus();}}
    if(event.key==="/"&&!dialog.open&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)&&!event.ctrlKey&&!event.metaKey){event.preventDefault();focusSearch()}
  });
  document.querySelector("#year").textContent=new Date().getFullYear();
  document.querySelector(".season strong").textContent=data.season;
  document.querySelector(".season small").textContent=data.gamemodes.length?"Season rankings":"Preparing for launch";
  window.addEventListener("hashchange",render);render();syncPublicProfiles();
  setInterval(()=>{if(!document.hidden)syncPublicProfiles()},15*60*1000);
})();
