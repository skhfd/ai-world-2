const json = (data, status=200, headers={}) => new Response(JSON.stringify(data), {
  status, headers: { "Content-Type":"application/json; charset=utf-8", ...headers }
});
const uid = () => crypto.randomUUID();
const now = () => new Date().toISOString();

function cors(request, env) {
  const origin=request.headers.get("Origin") || "";
  const allowed=env.ALLOWED_ORIGIN || "*";
  const allow=(allowed==="*" || origin===allowed) ? (origin || "*") : allowed;
  return {
    "Access-Control-Allow-Origin":allow,
    "Access-Control-Allow-Methods":"GET,POST,PUT,DELETE,OPTIONS",
    "Access-Control-Allow-Headers":"Content-Type",
    "Vary":"Origin"
  };
}
async function body(request){try{return await request.json();}catch{return {};}}
async function getWorld(env,id){
  return await env.DB.prepare("SELECT * FROM worlds WHERE id=?").bind(id).first();
}
async function snapshot(env,id){
  const world=await getWorld(env,id); if(!world)return null;
  const [n,e,m]=await Promise.all([
    env.DB.prepare("SELECT * FROM npcs WHERE world_id=? ORDER BY updated_at DESC").bind(id).all(),
    env.DB.prepare("SELECT * FROM events WHERE world_id=? ORDER BY created_at DESC LIMIT 20").bind(id).all(),
    env.DB.prepare("SELECT * FROM memories WHERE world_id=? ORDER BY importance DESC, created_at DESC LIMIT 30").bind(id).all()
  ]);
  return {world,npcs:n.results||[],events:e.results||[],memories:m.results||[]};
}
function extractJSON(text){
  const cleaned=String(text||"").replace(/^```json\s*/i,"").replace(/^```\s*/,"").replace(/\s*```$/,"").trim();
  try{return JSON.parse(cleaned);}catch{
    const a=cleaned.indexOf("{"),b=cleaned.lastIndexOf("}");
    if(a>=0&&b>a)return JSON.parse(cleaned.slice(a,b+1));
    throw new Error("AI 返回内容不是有效 JSON，请重试。");
  }
}
async function askAI(env, world, action, existingNPCs, recentEvents, recentMemories){
  if(!env.DEEPSEEK_API_KEY) throw new Error("尚未在 Cloudflare Worker 中设置 DEEPSEEK_API_KEY Secret。");
  const system=`你是一个开放世界模拟器的世界引擎。你不是普通聊天机器人。根据玩家行动，推进世界并返回严格 JSON。
必须尊重世界规则，不擅自替玩家决定其内心想法或重大选择。NPC 有独立目标和性格，不应无条件服从玩家。只更新合理受影响的人物。
世界资料：${JSON.stringify({name:world.name,genre:world.genre,description:world.description,rules:world.rules,location:world.location,world_time:world.world_time})}
已有NPC：${JSON.stringify(existingNPCs)}
近期事件：${JSON.stringify(recentEvents)}
相关记忆：${JSON.stringify(recentMemories)}
返回 JSON 格式：
{
 "scene_title":"当前场景标题",
 "scene_description":"用有沉浸感的中文描述环境、发生的事情和人物反应",
 "location":"玩家当前地点",
 "world_time":"推进后的世界时间",
 "response":"对玩家行动的叙事反馈",
 "npcs":[{"name":"人物姓名","role":"身份","personality":"性格","location":"所在地点","status":"当前状态","goals":"目标","memory_summary":"此人重要记忆"}],
 "events":[{"title":"事件标题","content":"事件描述"}],
 "memories":[{"category":"玩家经历/人物关系/世界历史","content":"值得长期保存的事实","importance":1}]
}
npcs 数组只放新增或需要更新的人物；events 和 memories 只放本次新增内容。不要输出 Markdown，不要编造玩家没有做出的决定。`;
  const response=await fetch("https://api.deepseek.com/chat/completions",{
    method:"POST",
    headers:{"Authorization":`Bearer ${env.DEEPSEEK_API_KEY}`,"Content-Type":"application/json"},
    body:JSON.stringify({
      model:env.DEEPSEEK_MODEL||"deepseek-chat",
      messages:[{role:"system",content:system},{role:"user",content:`玩家行动：${action}\n请推进世界并返回 JSON。`}],
      temperature:0.85,
      response_format:{type:"json_object"}
    })
  });
  const raw=await response.json().catch(()=>({}));
  if(!response.ok) throw new Error(raw.error?.message||`DeepSeek 请求失败：${response.status}`);
  return extractJSON(raw.choices?.[0]?.message?.content);
}
async function handle(request,env){
  const url=new URL(request.url), path=url.pathname;
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers:cors(request,env)});
  if(path==="/api/health"&&request.method==="GET")return json({ok:true,service:"AI WORLD API",time:now()});
  if(path==="/api/worlds"&&request.method==="GET"){
    const r=await env.DB.prepare("SELECT * FROM worlds ORDER BY updated_at DESC").all();
    return json({worlds:r.results||[]});
  }
  if(path==="/api/worlds"&&request.method==="POST"){
    const b=await body(request); if(!String(b.name||"").trim())return json({error:"请填写世界名称"},400);
    const id=uid(),t=now();
    await env.DB.prepare(`INSERT INTO worlds(id,name,genre,description,rules,scene_title,scene_description,location,world_time,created_at,updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?)`).bind(id,b.name,b.genre||"自定义",b.description||"",b.rules||"", "新的开始", b.description||"世界已经创建。你可以输入第一个行动。", "起点", "第一天 · 09:00",t,t).run();
    return json({world:{id,name:b.name,genre:b.genre||"自定义"}},201);
  }
  const match=path.match(/^\/api\/worlds\/([^/]+)(?:\/(act|rules))?$/);
  if(match){
    const id=decodeURIComponent(match[1]),sub=match[2],world=await getWorld(env,id);
    if(!world)return json({error:"找不到这个世界"},404);
    if(request.method==="DELETE"&&!sub){
      await env.DB.prepare("DELETE FROM worlds WHERE id=?").bind(id).run();
      return json({ok:true});
    }
    if(request.method==="GET"&&!sub)return json(await snapshot(env,id));
    if(request.method==="PUT"&&sub==="rules"){
      const b=await body(request);
      await env.DB.prepare("UPDATE worlds SET rules=?,updated_at=? WHERE id=?").bind(String(b.rules||""),now(),id).run();
      return json({ok:true});
    }
    if(request.method==="POST"&&sub==="act"){
      const b=await body(request),action=String(b.action||"").trim();
      if(!action)return json({error:"请先输入行动"},400);
      const before=await snapshot(env,id);
      const ai=await askAI(env,world,action,before.npcs,before.events.slice(0,8),before.memories.slice(0,12));
      const t=now();
      await env.DB.prepare(`UPDATE worlds SET scene_title=?,scene_description=?,location=?,world_time=?,updated_at=? WHERE id=?`)
        .bind(ai.scene_title||"当前场景",`${ai.response||""}\n\n${ai.scene_description||""}`,ai.location||world.location,ai.world_time||world.world_time,t,id).run();
      for(const n of (ai.npcs||[])){
        if(!n.name)continue;
        const old=await env.DB.prepare("SELECT id FROM npcs WHERE world_id=? AND name=?").bind(id,n.name).first();
        if(old){
          await env.DB.prepare(`UPDATE npcs SET role=?,personality=?,location=?,status=?,goals=?,memory_summary=?,updated_at=? WHERE id=?`)
            .bind(n.role||"",n.personality||"",n.location||"",n.status||"",n.goals||"",n.memory_summary||"",t,old.id).run();
        }else{
          await env.DB.prepare(`INSERT INTO npcs(id,world_id,name,role,personality,location,status,goals,memory_summary,updated_at)
            VALUES(?,?,?,?,?,?,?,?,?,?)`).bind(uid(),id,n.name,n.role||"",n.personality||"",n.location||"",n.status||"",n.goals||"",n.memory_summary||"",t).run();
        }
      }
      for(const e of (ai.events||[]))if(e.content)await env.DB.prepare("INSERT INTO events(id,world_id,title,content,created_at) VALUES(?,?,?,?,?)").bind(uid(),id,e.title||"世界事件",e.content,t).run();
      for(const m of (ai.memories||[]))if(m.content)await env.DB.prepare("INSERT INTO memories(id,world_id,category,content,importance,created_at) VALUES(?,?,?,?,?,?)").bind(uid(),id,m.category||"经历",m.content,Math.max(1,Math.min(5,Number(m.importance)||3)),t).run();
      const after=await snapshot(env,id);
      return json({...after,action_response:ai.response||""});
    }
  }
  return json({error:"接口不存在"},404);
}
export default { async fetch(request,env){try{return await handle(request,env);}catch(e){return json({error:e.message||"服务器内部错误"},500,cors(request,env));}} };
