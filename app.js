// 将此地址替换为你自己的 Cloudflare Worker 地址
const API_BASE = "https://替换成你的-worker名称.你的子域.workers.dev";

const state = { worlds: [], currentWorld: null, busy: false };
const $ = (id) => document.getElementById(id);

function toast(message) {
  const el = $("toast"); el.textContent = message; el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 2600);
}
function apiReady() {
  return API_BASE.startsWith("https://") && !API_BASE.includes("替换成");
}
async function request(path, options={}) {
  if (!apiReady()) throw new Error("请先在 app.js 中填写 Cloudflare Worker 地址。");
  const res = await fetch(API_BASE + path, {
    ...options,
    headers: { "Content-Type":"application/json", ...(options.headers||{}) }
  });
  const data = await res.json().catch(()=>({error:"服务器返回了无法识别的数据"}));
  if (!res.ok) throw new Error(data.error || `请求失败：${res.status}`);
  return data;
}
function showView(viewId) {
  document.querySelectorAll(".view").forEach(v=>v.classList.toggle("active",v.id===viewId));
  document.querySelectorAll(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.view===viewId));
}
function safe(s="") { return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }

async function loadWorlds() {
  try {
    const data = await request("/api/worlds");
    state.worlds = data.worlds || [];
    renderWorlds();
  } catch(e) { $("worldList").innerHTML = `<div class="empty-state">${safe(e.message)}</div>`; }
}
function renderWorlds() {
  const host=$("worldList");
  if (!state.worlds.length) { host.innerHTML='<div class="empty-state">还没有世界。点击「创建世界」，从零开始创造你的宇宙。</div>'; return; }
  host.innerHTML=state.worlds.map(w=>`
    <article class="world-card">
      <div><div class="eyebrow">${safe(w.genre||"自定义世界")}</div><h3>${safe(w.name)}</h3><p>${safe(w.description||"尚未添加世界背景。")}</p></div>
      <div class="card-actions"><button class="small-btn" data-enter="${safe(w.id)}">进入世界</button><button class="small-btn danger" data-delete="${safe(w.id)}">删除</button></div>
    </article>`).join("");
  host.querySelectorAll("[data-enter]").forEach(b=>b.onclick=()=>enterWorld(b.dataset.enter));
  host.querySelectorAll("[data-delete]").forEach(b=>b.onclick=()=>deleteWorld(b.dataset.delete));
}
async function createWorld(ev) {
  ev.preventDefault();
  const payload={name:$("worldName").value.trim(),genre:$("worldGenre").value,description:$("worldDescription").value.trim(),rules:$("worldRules").value.trim()};
  if(!payload.name) return;
  try {
    const data=await request("/api/worlds",{method:"POST",body:JSON.stringify(payload)});
    $("worldDialog").close(); $("worldForm").reset(); await loadWorlds(); await enterWorld(data.world.id);
    toast("世界创建成功");
  } catch(e){toast(e.message);}
}
async function deleteWorld(id) {
  if(!confirm("确定删除这个世界及其人物、事件和记忆吗？此操作不可撤销。")) return;
  try { await request(`/api/worlds/${encodeURIComponent(id)}`,{method:"DELETE"}); if(state.currentWorld?.id===id) state.currentWorld=null; await loadWorlds(); toast("世界已删除"); }
  catch(e){toast(e.message);}
}
async function enterWorld(id) {
  try {
    const data=await request(`/api/worlds/${encodeURIComponent(id)}`);
    state.currentWorld=data.world; renderWorld(data); showView("exploreView"); await loadPeople();
  } catch(e){toast(e.message);}
}
function renderWorld(data) {
  const w=data.world; $("sceneWorldName").textContent=w.name; $("sceneTitle").textContent=w.scene_title||w.location||"新的开始";
  $("sceneTime").textContent=w.world_time||"时间未设定"; $("sceneLocation").textContent=w.location||"地点未设定";
  $("sceneDescription").textContent=w.scene_description||w.description||"这个世界正在等待你的第一个行动。";
  $("rulesInput").value=w.rules||"";
  renderNPCs(data.npcs||[]); renderEvents(data.events||[]); renderMemories(data.memories||[]);
}
function renderNPCs(npcs) {
  $("npcCount").textContent=npcs.length;
  const html=npcs.length?npcs.map(n=>`<div class="list-row"><strong>${safe(n.name)} · ${safe(n.role||"人物")}</strong><span>${safe(n.location||"位置未知")} · ${safe(n.status||"状态未知")}</span><span>${safe(n.personality||"")}</span></div>`).join(""):'<p class="muted">目前还没有 NPC。随着世界发展，人物会逐渐出现。</p>';
  $("npcList").innerHTML=html; $("peopleList").innerHTML=npcs.length?npcs.map(n=>`<article class="world-card"><div><div class="eyebrow">${safe(n.role||"NPC")}</div><h3>${safe(n.name)}</h3><p>${safe(n.personality||"暂无性格描述")}</p></div><p>位置：${safe(n.location||"未知")}<br>状态：${safe(n.status||"未知")}</p></article>`).join(""):'<div class="empty-state">当前世界还没有人物。</div>';
}
function renderEvents(events){$("eventList").innerHTML=events.length?events.slice(0,6).map(e=>`<div class="list-row"><strong>${safe(e.title||"世界事件")}</strong><span>${safe(e.content||"")}</span></div>`).join(""):'<p class="muted">暂无事件。</p>';}
function renderMemories(memories){$("memoryList").innerHTML=memories.length?memories.slice(0,8).map(m=>`<div class="list-row"><strong>${safe(m.category||"经历")}</strong><span>${safe(m.content||"")}</span></div>`).join(""):'<p class="muted">暂无长期记忆。</p>';}
async function act() {
  if(!state.currentWorld) return toast("请先进入一个世界");
  const action=$("actionInput").value.trim(); if(!action) return toast("先输入你要做的事情");
  if(state.busy) return;
  state.busy=true; $("actBtn").disabled=true; $("actBtn").textContent="世界正在响应…";
  try {
    const data=await request(`/api/worlds/${encodeURIComponent(state.currentWorld.id)}/act`,{method:"POST",body:JSON.stringify({action})});
    $("actionInput").value=""; renderWorld(data); toast("行动完成，世界状态已更新");
  } catch(e){toast(e.message);}
  finally{state.busy=false;$("actBtn").disabled=false;$("actBtn").textContent="执行行动 →";}
}
async function saveRules(){
  if(!state.currentWorld) return toast("请先进入一个世界");
  try{
    await request(`/api/worlds/${encodeURIComponent(state.currentWorld.id)}/rules`,{method:"PUT",body:JSON.stringify({rules:$("rulesInput").value})});
    toast("世界规则已保存");
  }catch(e){toast(e.message);}
}
async function loadPeople(){
  if(!state.currentWorld)return;
  try{const d=await request(`/api/worlds/${encodeURIComponent(state.currentWorld.id)}`);renderNPCs(d.npcs||[]);}
  catch(e){toast(e.message);}
}

document.querySelectorAll(".nav-item").forEach(b=>b.addEventListener("click",()=>showView(b.dataset.view)));
$("newWorldBtn").onclick=()=>$("worldDialog").showModal();
$("worldForm").addEventListener("submit",createWorld);
$("backWorldsBtn").onclick=()=>showView("worldsView");
$("actBtn").onclick=act; $("saveRulesBtn").onclick=saveRules;
$("refreshBtn").onclick=()=>state.currentWorld?enterWorld(state.currentWorld.id):loadWorlds();
loadWorlds();
