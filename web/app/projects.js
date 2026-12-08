function renderProjectSwitcher(){
  const projects=state.data.projects||[];
  const switcher=$('#projectSwitcher');if(!switcher)return;
  if(!projects.some(p=>p.id===state.projectFilter))state.projectFilter=defaultProjectId(projects,state.currentUser?.id);
  const current=projects.find(p=>p.id===state.projectFilter);
  const ordered=current?[current,...projects.filter(p=>p!==current)]:projects;
  switcher.innerHTML=ordered.map(p=>`<option value="${escapeHTML(p.id)}" ${p.id===state.projectFilter?'selected':''} data-i18n-skip>${escapeHTML(p.key||'PROJECT')} · ${escapeHTML(projectDisplayName(p))}</option>`).join('')||"<option value=\"\">Không có dự án</option>";
  window.enhanceSelect?.(switcher);
}
function renderProjectContext(projectIssues,ready=true){
  const projects=state.data.projects||[],project=projects.find(p=>p.id===state.projectFilter);renderProjectSwitcher();
  $('#projectContextMark').textContent=(project?.key||project?.name||'P').slice(0,2).toUpperCase();$('#projectContextMark').style.background=safeColor(project?.color);
  $('#projectContextName').textContent=project?projectDisplayName(project):"Không có dự án";$('#projectContextDescription').textContent=project?.description||"Chuyển đổi dữ liệu không gian làm việc với dự án";
  const active=projectIssues.filter(i=>issueMatchesRunFilter(i,'active')).length,attention=projectIssues.filter(issueNeedsMe).length,pendingMRs=projectIssues.reduce((n,i)=>n+pendingDeliveryMRCount(i),0),repo=(state.data.repositories||[]).find(r=>r.id===project?.defaultRepositoryId);
  const repoCount=(state.data.repositories||[]).filter(r=>r.projectId===project?.id).length;
  const count=value=>ready?value:'—';
  $('#projectContextMetrics').innerHTML=`<button type="button" data-issue-filter="" class="${!state.issueRunFilter?'on':''}"><span>工作项</span><b>${count(projectIssues.length)}</b></button><button type="button" data-issue-filter="active" class="${state.issueRunFilter==='active'?'on':''}"><span>正在推进</span><b>${count(active)}</b></button><button type="button" data-issue-filter="attention" class="${attention?'danger':''} ${state.issueRunFilter==='attention'?'on':''}" title="点此只看待你审批、待确认澄清结论、运行失败或已中断的工作项"><span>需要介入</span><b>${count(attention)}</b></button><button type="button" data-issue-filter="mr" class="${state.issueRunFilter==='mr'?'on':''}" title="已提 MR 但还没合入的 MR 数（按 MR 计，点击只看涉及的需求）"><span>待处理 MR</span><b>${count(pendingMRs)}</b></button><div class="project-default-sop"><span>代码仓库（${repoCount}）</span><b title="${escapeHTML(repo?.gongfengProjectId||'未绑定')}">默认：${escapeHTML(repo?.name||'未绑定')}</b></div>`;
  $('#projectContextMetrics').querySelectorAll('[data-issue-filter]').forEach(btn=>btn.onclick=()=>setIssueRunFilter(btn.dataset.issueFilter));
}
function clarificationNeedsConfirm(i){
  const c=i?.clarification||{};
  if(c.status!=='ready')return false;
  if(c.writeBackStatus!=='pending')return false;
  return (i.source==='tapd'||i.source==='gongfeng')&&!!i.externalRef;
}
function userCombobox(name,selected,emptyLabel="Chọn người dùng",attributes=''){
  const current=userById(selected),label=current?userDisplay(current):emptyLabel;
  const options=(state.data.users||[]).map(u=>`<button type="button" class="user-combobox-option${Number(u.id)===Number(selected)?' selected':''}" data-user-option="${u.id}" data-search="${escapeHTML(`${u.loginName||''} ${u.chineseName||''}`.toLowerCase())}"><span>${escapeHTML(userDisplay(u))}</span>${Number(u.id)===Number(selected)?'<i>✓</i>':''}</button>`).join('');
  return `<div class="user-combobox" data-user-combobox><input type="hidden" name="${escapeHTML(name)}" value="${selected?escapeHTML(String(selected)):''}" ${attributes}><button type="button" class="user-combobox-trigger" data-user-combobox-trigger aria-haspopup="listbox" aria-expanded="false"><span>${escapeHTML(label)}</span><i>⌄</i></button><div class="user-combobox-panel" data-user-combobox-panel hidden><input type="search" data-user-combobox-search placeholder="Tra cứu tên tiếng Trung/tên tiếng Anh" autocomplete="off"><div class="user-combobox-options" role="listbox">${options}</div><p class="user-combobox-empty" hidden>Không có người dùng phù hợp</p></div></div>`;
}
function bindUserSearches(root=document){
  if(!document.body.dataset.userComboboxBound){document.body.dataset.userComboboxBound='true';document.addEventListener('click',()=>document.querySelectorAll('[data-user-combobox].is-open').forEach(box=>{box.classList.remove('is-open');const panel=box.querySelector('[data-user-combobox-panel]'),trigger=box.querySelector('[data-user-combobox-trigger]');if(panel)panel.hidden=true;if(trigger)trigger.setAttribute('aria-expanded','false')}))}
  root.querySelectorAll('[data-user-combobox]').forEach(box=>{
    const value=box.querySelector('input[type="hidden"]'),trigger=box.querySelector('[data-user-combobox-trigger]'),panel=box.querySelector('[data-user-combobox-panel]'),search=box.querySelector('[data-user-combobox-search]'),empty=box.querySelector('.user-combobox-empty');
    const close=()=>{panel.hidden=true;box.classList.remove('is-open');trigger.setAttribute('aria-expanded','false')};
    trigger.onclick=e=>{e.stopPropagation();document.querySelectorAll('[data-user-combobox].is-open').forEach(other=>{if(other!==box){other.classList.remove('is-open');const p=other.querySelector('[data-user-combobox-panel]');if(p)p.hidden=true;other.querySelector('[data-user-combobox-trigger]')?.setAttribute('aria-expanded','false')}});const opening=panel.hidden;panel.hidden=!opening;box.classList.toggle('is-open',opening);trigger.setAttribute('aria-expanded',String(opening));if(opening){search.value='';box.querySelectorAll('[data-user-option]').forEach(o=>o.hidden=false);empty.hidden=true;setTimeout(()=>search.focus(),0)}};
    trigger.addEventListener('click',()=>{if(panel.hidden)return;const rect=trigger.getBoundingClientRect(),below=window.innerHeight-rect.bottom-14,above=rect.top-14,up=below<240&&above>below,height=Math.min(250,Math.max(100,up?above:below));Object.assign(panel.style,{position:'fixed',left:rect.left+'px',right:'auto',width:rect.width+'px',top:up?'auto':(rect.bottom+5)+'px',bottom:up?(window.innerHeight-rect.top+5)+'px':'auto'});box.querySelector('.user-combobox-options').style.maxHeight=Math.max(50,height-55)+'px'});
    panel.onclick=e=>e.stopPropagation();search.onclick=e=>e.stopPropagation();
    search.oninput=()=>{const query=search.value.trim().toLowerCase();let visible=0;box.querySelectorAll('[data-user-option]').forEach(option=>{option.hidden=Boolean(query&&!String(option.dataset.search||'').includes(query));if(!option.hidden)visible++});empty.hidden=visible>0};
    box.querySelectorAll('[data-user-option]').forEach(option=>option.onclick=e=>{e.stopPropagation();value.value=option.dataset.userOption;trigger.querySelector('span').textContent=option.querySelector('span').textContent;box.querySelectorAll('[data-user-option]').forEach(o=>{const selected=o===option;o.classList.toggle('selected',selected);o.setAttribute('aria-selected',String(selected));o.querySelector('i')?.remove();if(selected){const mark=document.createElement('i');mark.textContent='✓';o.append(mark)}});const avatar=box.closest('.member-row')?.querySelector('.member-avatar'),user=userById(value.value);if(avatar)avatar.innerHTML=userAvatarHTML(user,48);value.dispatchEvent(new Event('change',{bubbles:true}));close()});
    box.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
  });
}
// Project admin has two levels: #/projects lists cards, #/projects/<id>[/<tab>] edits one project.
const PROJECT_ADMIN_TABS=[{id:'basic',label:"Thông tin cơ bản"},{id:'repos',label:"Kho mã nguồn"},{id:'members',label:"Thành viên dự án"},{id:'tapd',label:"Cài đặt nâng cao"}];
// TAPD is a legacy tracker: its settings appear only once the platform has a TAPD integration or the project already uses one.
function tapdIntegrationAvailable(project){
  if(project&&(String(project.tapdWorkspaceId||'').trim()||String(project.tapdIterationId||'').trim()))return true;
  if(String(state.data?.syncConfig?.tapdMcpUrl||'').trim())return true;
  return (state.data?.mcpServers||[]).some(s=>['70','tapd'].includes(String(s.marketId||'')));
}
const PROJECT_SWATCHES=['#536dfe','#5b8cff','#7c3aed','#0ea5e9','#10b981','#f59e0b','#ef4444','#ec4899'];
const PA_ICON_PATHS={
  plus:'<path d="M12 5v14M5 12h14"/>',
  arrow:'<path d="m9 6 6 6-6 6"/>',
  search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  repo:'<circle cx="6" cy="6" r="2.3"/><circle cx="6" cy="18" r="2.3"/><circle cx="18" cy="8" r="2.3"/><path d="M6 8.3v7.4M18 10.3c0 3.4-4.5 3.6-9.8 6"/>',
  flow:'<rect x="3" y="4" width="6" height="6" rx="1.5"/><rect x="15" y="14" width="6" height="6" rx="1.5"/><path d="M9 7h4a2 2 0 0 1 2 2v5"/>',
  alert:'<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  tapd:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M8 4v5"/>',
  edit:'<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  trash:'<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
  branch:'<circle cx="6" cy="5" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="7" r="2"/><path d="M6 7v10M18 9c0 4-6 4-11 8"/>',
  merge:'<circle cx="6" cy="5" r="2"/><circle cx="18" cy="19" r="2"/><path d="M6 7v12M6 11c0 4 4 8 10 8"/>',
  ext:'<path d="M14 4h6v6M20 4l-9 9M19 14v6H4V5h6"/>',
  x:'<path d="M18 6 6 18M6 6l12 12"/>'
};
function paIcon(name,size=14){return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PA_ICON_PATHS[name]||''}</svg>`}

function projectIdentityWords(name){return String(name||'').replace(/([a-z0-9])([A-Z])/g,'$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g,'$1 $2').match(/[A-Za-z0-9]+/g)||[]}
// Without a pinyin library a name with no latin letters falls back to proj-<seed> / PRJ.
function generateProjectIdentity(name,projects=[],seed=''){
  const words=projectIdentityWords(name),alpha=words.map(w=>w.replace(/[^A-Za-z]/g,'')).filter(Boolean);
  const taken=new Set(['new',...(projects||[]).map(p=>String(p?.id||'').toLowerCase())]);
  const keys=new Set((projects||[]).map(p=>String(p?.key||'').toUpperCase()));
  let id,key;
  if(alpha.length){
    // Leave room under the 64-character id column for a -N suffix.
    id=words.join('-').toLowerCase().slice(0,56).replace(/-+$/,'');
    key=(alpha.length>1?alpha.map(w=>w[0]).join(''):alpha[0].length<=6?alpha[0]:alpha[0].slice(0,3)).toUpperCase().slice(0,6);
  }else{
    const s=String(seed||'').toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,4)||Math.random().toString(36).slice(2,6);
    id='proj-'+s;key='PRJ';
  }
  const baseId=id;for(let n=2;taken.has(id);n++)id=`${baseId}-${n}`;
  const letter=i=>String.fromCharCode(65+i),baseKey=key.slice(0,5),longKey=key.slice(0,4);
  for(let i=0;keys.has(key)&&i<26;i++)key=baseKey+letter(i);
  for(let i=0;keys.has(key)&&i<676;i++)key=longKey+letter(Math.floor(i/26))+letter(i%26);
  return {id,key};
}
function filterAdminProjects(projects,repos,query,filter,userId){
  const q=String(query||'').trim().toLowerCase(),uid=Number(userId)||0;
  return (projects||[]).filter(p=>{
    const own=(repos||[]).filter(r=>r.projectId===p.id);
    if(filter==='setup'&&(p.restricted||own.length))return false;
    if(filter==='mine'&&(p.restricted||!(uid&&(Number(p.ownerId)===uid||(p.members||[]).some(m=>Number(m.userId)===uid)))))return false;
    if(!q)return true;
    return [p.name,p.id,p.key,...(p.restricted?[]:own.flatMap(r=>[r.name,r.gongfengProjectId,r.webUrl]))].some(v=>String(v||'').toLowerCase().includes(q));
  });
}
function parseProjectAdminRoute(hash){
  const parts=String(hash||'').replace(/^#\/?/,'').split('?')[0].split('/').filter(Boolean);
  if(parts[0]!=='projects')return null;
  let id=parts[1]||'';try{id=decodeURIComponent(id)}catch{}
  const requested=parts[2]==='advanced'?'tapd':parts[2];
  const tab=id!=='new'&&PROJECT_ADMIN_TABS.some(t=>t.id===requested)?requested:'basic';
  return {id,tab};
}
function projectAdminHash(id,tab){return id?`#/projects/${encodeURIComponent(id)}${id!=='new'&&tab&&tab!=='basic'?'/'+(tab==='tapd'?'advanced':tab):''}`:'#/projects'}
function projectPeopleIds(p){return [...new Set([p?.ownerId,...(p?.members||[]).map(m=>m.userId)].map(Number).filter(Boolean))]}
function blankProjectDraft(){return {id:'',key:'',name:'',description:'',color:PROJECT_SWATCHES[0],ownerId:Number(state.currentUser?.id)||'',workflowId:'generic-backend-delivery',defaultRepositoryId:'',businessDomainId:'',members:[],runEval:defaultRunEval(),tapdWorkspaceId:'',tapdIterationId:'',tapdClear:false}}
const PROJECT_MEMBER_ROLES=[{id:'maintainer',label:"Nhân viên bảo trì"},{id:'member',label:"Thành viên"},{id:'viewer',label:"Chỉ đọc"}];
function projectMemberRole(role){const r=String(role||'').trim().toLowerCase();return PROJECT_MEMBER_ROLES.some(x=>x.id===r)?r:'member'}
function projectDraftFrom(project){const d=clone(project)||{};d.members=(d.members||[]).filter(m=>Number(m.userId)!==Number(d.ownerId)).map(m=>({userId:Number(m.userId)||0,role:projectMemberRole(m.role)}));d.tapdClear=false;return d}
function projectDraftSignature(d){
  d=d||{};
  return JSON.stringify({id:String(d.id||''),key:String(d.key||'').trim().toUpperCase(),name:String(d.name||'').trim(),description:String(d.description||''),color:String(d.color||'').toLowerCase(),ownerId:Number(d.ownerId)||0,workflowId:String(d.workflowId||''),defaultRepositoryId:String(d.defaultRepositoryId||''),businessDomainId:String(d.businessDomainId||''),tapdWorkspaceId:String(d.tapdWorkspaceId||'').trim(),tapdIterationId:String(d.tapdIterationId||'').trim(),tapdClear:!!d.tapdClear,members:(d.members||[]).map(m=>[Number(m.userId)||0,projectMemberRole(m.role)])});
}
function projectDraftDirty(draft,base){return !!draft&&!!base&&projectDraftSignature(draft)!==projectDraftSignature(base)}
function projectAdminDirty(){return !!state.projectAdminDetailId&&state.projectDraftFor===state.projectAdminDetailId&&projectDraftDirty(state.projectDraft,state.projectDraftBase)}
function projectWorkflowName(id){const w=(state.data?.workflows||[]).find(x=>x.id===id);return w?`${w.generic?lfT('通用 · ','General · '):''}${w.name}`:''}
function projectCounts(projectId,issues,runs){
  const items=issues?.filter(issue=>issue.projectId===projectId);
  return {
    requirements:items?.length??'—',
    active:items?.filter(issue=>issueRunHealth(issue)==='active').length??'—',
    runs:runs?.filter(run=>isSOPRun(run)&&runProjectId(run)===projectId).length??'—'
  };
}
function projectCountsHTML(counts,projectId=''){
  const requirementsHint=lfT('本项目可见的工作项，包括平台需求和已同步的 Issue','Visible work items in this project, including local requirements and synced issues');
  const runsHint=lfT('包含从流程设计或 API 直接启动的运行','Includes runs started directly from the designer or API');
  const metric=(view,value,label,hint)=>{
    const content=`<b>${value}</b> ${label}`;
    return projectId
      ?`<a href="?projectId=${encodeURIComponent(projectId)}#/${view}" data-project-metric="${view}" title="${escapeHTML(hint)}" data-i18n-skip>${content}</a>`
      :`<span title="${escapeHTML(hint)}" data-i18n-skip>${content}</span>`;
  };
  return metric('issues',counts.requirements,lfT('个需求',counts.requirements===1?'requirement':'requirements'),requirementsHint)
    +metric('runs',counts.runs,lfT('次 LOOP 运行',counts.runs===1?'LOOP run':'LOOP runs'),runsHint)
    +(counts.active>0?`<span class="pa-live" data-i18n-skip><i></i><b>${counts.active}</b> ${lfT('个需求推进中',counts.active===1?'requirement in progress':'requirements in progress')}</span>`:'');
}

function projectDisplayName(project){
  const name=project.name||project.id;
  return project.id==='welcome'&&name==='LoopForge 体验项目'?lfT(name,'LoopForge demo project'):name;
}

function projectCardHTML(p,ctx={}){
  const name=projectDisplayName(p);
  const key=String(p.key||p.name||'P');
  const join=projectJoinCardHTML(p);
  if(p.restricted){
    const owner=p.ownerId?userById(p.ownerId):null;
    const ownerAvatar=p.ownerId?`<span class="pa-av" title="${escapeHTML(owner?userDisplay(owner):String(p.ownerId))}">${userAvatarHTML(owner||p.ownerId,48)}</span>`:'';
    return `<article class="pa-card is-restricted" data-project-restricted="${escapeHTML(p.id)}" data-i18n-skip-attrs="aria-label" aria-label="${escapeHTML(lfT('未加入的项目 ','Project you have not joined: ')+name)}">
    <div class="pa-card-top"><span class="pa-mark" style="background:${safeColor(p.color)}">${escapeHTML(key.slice(0,2).toUpperCase())}</span><div class="pa-card-m"><h3><span data-i18n-skip title="${escapeHTML(name)}">${escapeHTML(name)}</span></h3><div class="pa-card-sub" title="${escapeHTML(p.id)} · ${escapeHTML(p.key||'')}">${escapeHTML(p.id)} · ${escapeHTML(p.key||'—')}</div></div></div>
    <p class="pa-card-desc none">仅项目成员可见项目详情</p>
    <div class="pa-facts"><span class="pa-fact"><span>未加入 · 申请通过后可见详情</span></span>${join.fact}</div>
    <div class="pa-card-foot"><div class="pa-avs">${ownerAvatar}</div>${join.action}</div>
  </article>`;
  }
  const repos=(ctx.repos||[]).filter(r=>r.projectId===p.id),counts=projectCounts(p.id,ctx.issues,ctx.runs);
  const people=projectPeopleIds(p),def=repos.find(r=>r.id===p.defaultRepositoryId);
  const repoFact=repos.length
    ?`<span class="pa-fact" title="${def?"Kho lưu trữ mặc định":"Kho đã được đóng, chưa đặt giá trị mặc định"}">${paIcon('repo',12)}<span>${escapeHTML((def||repos[0]).name||"Kho mã nguồn")}${repos.length>1?` +${repos.length-1}`:''}</span></span>`
    :`<span class="pa-fact warn">${paIcon('alert',12)}<span>Kho lưu trữ mã không liên kết</span></span>`;
  const sop=ctx.workflowName?ctx.workflowName(p.workflowId):'';
  const avatars=people.slice(0,3).map(id=>{const u=userById(id);return `<span class="pa-av" title="${escapeHTML(u?userDisplay(u):String(id))}">${userAvatarHTML(u||id,48)}</span>`}).join('')+(people.length>3?`<span class="pa-av more">+${people.length-3}</span>`:'');
  return `<article class="pa-card" tabindex="0" role="link" data-project-open="${escapeHTML(p.id)}" data-i18n-skip-attrs="aria-label" aria-label="${escapeHTML(lfT('打开项目 ','Open project ','Mở dự án ')+name)}">
    <div class="pa-card-top"><span class="pa-mark" style="background:${safeColor(p.color)}">${escapeHTML(key.slice(0,2).toUpperCase())}</span><div class="pa-card-m"><h3><span data-i18n-skip title="${escapeHTML(name)}">${escapeHTML(name)}</span>${p.id===ctx.currentId?'<span class="pa-chip cur">当前</span>':''}</h3><div class="pa-card-sub" title="${escapeHTML(p.id)} · ${escapeHTML(p.key||'')}">${escapeHTML(p.id)} · ${escapeHTML(p.key||'—')}</div></div><span class="pa-go">${paIcon('arrow',16)}</span></div>
    <p class="pa-card-desc${p.description?'':' none'}">${escapeHTML(p.description||'暂无项目说明')}</p>
    <div class="pa-facts">${repoFact}${sop?`<span class="pa-fact" title="LOOP mặc định">${paIcon('flow',12)}<span>${escapeHTML(sop)}</span></span>`:''}${p.tapdWorkspaceId?`<span class="pa-fact" title="TAPD Workspace ${escapeHTML(p.tapdWorkspaceId)}">${paIcon('tapd',12)}<span>TAPD</span></span>`:''}${join.fact}</div>
    <div class="pa-card-foot"><div class="pa-avs">${avatars}</div><div class="pa-stats">${projectCountsHTML(counts)}</div>${join.action}</div>
  </article>`;
}
function projectAdminEmptyHTML(icon,title,text,action){return `<div class="pa-empty"><div class="pa-empty-ic">${paIcon(icon,22)}</div><b>${title}</b><p>${text}</p>${action||''}</div>`}
function defaultProjectAdminFilter(){
  if(isPlatformAdmin())return 'all';
  return state.currentUser?.id&&!state.currentUser?.isGuest?'mine':'all';
}
let projectDirectoryRefresh=null;
async function loadProjectDirectory(force){
  if(!state.authRequired||isPlatformAdmin()||!state.currentUser||state.currentUser.isGuest)return;
  if(!force&&state.projectDirectoryLoadedAt&&Date.now()-state.projectDirectoryLoadedAt<30000)return;
  state.projectDirectoryLoadedAt=Date.now();
  const refresh={};projectDirectoryRefresh=refresh;
  try{
    const list=await api('/api/projects?scope=all',{silent:true})||[];
    if(projectDirectoryRefresh!==refresh)return;
    state.projectDirectory=Array.isArray(list)?list:[];
  }catch{return}finally{if(projectDirectoryRefresh===refresh)projectDirectoryRefresh=null}
  if(activeViewName()==='projects'&&!state.projectAdminDetailId)renderProjectList();
}
function renderProjectList(){
  const host=$('#projectAdminList');if(!host)return;
  const filter=state.projectAdminFilter||defaultProjectAdminFilter(),query=state.projectAdminQuery||'';
  if(filter==='all')loadProjectDirectory();
  const projects=filter==='all'&&Array.isArray(state.projectDirectory)?state.projectDirectory:(state.data.projects||[]);
  const repos=state.data.repositories||[];
  const current=(state.data.projects||[]).find(project=>project.id===state.projectFilter&&!project.restricted);
  const shortcut=$('#currentProjectSettings');
  if(shortcut){
    shortcut.hidden=!current;
    shortcut.setAttribute('data-i18n-skip','');
    shortcut.textContent=current?lfT('配置当前项目 · ','Configure current project · ')+projectDisplayName(current):'';
    shortcut.onclick=()=>{if(current)openProjectAdminDetail(current.id)};
  }
  const list=filterAdminProjects(projects,repos,query,filter,state.currentUser?.id);
  list.sort((a,b)=>Number(b.id===current?.id)-Number(a.id===current?.id));
  $('#projectAdminCount').textContent=list.length;
  $$('#projectAdminFilters [data-project-filter]').forEach(b=>{const on=b.dataset.projectFilter===filter;b.classList.toggle('on',on);b.setAttribute('aria-selected',String(on))});
  const search=$('#projectAdminSearch');if(search&&document.activeElement!==search&&search.value!==query)search.value=query;
  if(!projects.length&&filter!=='mine')host.innerHTML=projectAdminEmptyHTML('repo',"Chưa có dự án nào","Dự án là ranh giới thống nhất giữa yêu cầu, kho hàng và đội ngũ. Tạo dự án đầu tiên đầu tiên.","<button type=\"button\" class=\"button primary\" data-project-new>+ Dự án mới</button>");
  else if(!list.length&&filter==='mine'&&!query)host.innerHTML=projectAdminEmptyHTML('repo','还没有加入任何项目','你可以新建一个项目，或切换到「全部」申请加入已有项目。','<div style="display:flex;gap:8px;justify-content:center"><button type="button" class="button primary" data-project-new>＋ 新建项目</button><button type="button" class="button ghost" data-project-browse-all>浏览全部项目</button></div>');
  else if(!list.length)host.innerHTML=projectAdminEmptyHTML('search',"Không có dự án phù hợp","Thử thay đổi từ khóa hoặc tạo dự án mới.","<button type=\"button\" class=\"button ghost\" data-project-clear>Xóa bộ lọc</button>");
  else host.innerHTML=`<div class="pa-grid">${list.map(p=>projectCardHTML(p,{repos,issues:state.issueSnapshotReady?state.data.issues:undefined,runs:state.issueSnapshotReady?state.data.runs:undefined,currentId:state.projectFilter,workflowName:projectWorkflowName})).join('')}</div>`;
  host.querySelectorAll('[data-project-open]').forEach(card=>{card.onclick=()=>openProjectAdminDetail(card.dataset.projectOpen);card.onkeydown=e=>{if(e.target===card&&(e.key==='Enter'||e.key===' ')){e.preventDefault();openProjectAdminDetail(card.dataset.projectOpen)}}});
  host.querySelectorAll('[data-project-join]').forEach(b=>b.onclick=e=>{e.stopPropagation();applyProjectJoin(b.dataset.projectJoin)});
  host.querySelectorAll('[data-project-join-withdraw]').forEach(b=>b.onclick=e=>{e.stopPropagation();withdrawProjectJoin(Number(b.dataset.projectJoinWithdraw))});
  loadProjectJoinRequests();
  host.querySelectorAll('[data-project-new]').forEach(b=>b.onclick=()=>openProjectWizard());
  host.querySelectorAll('[data-project-browse-all]').forEach(b=>b.onclick=()=>{state.projectAdminFilter='all';renderProjectList()});
  host.querySelectorAll('[data-project-clear]').forEach(b=>b.onclick=()=>{state.projectAdminQuery='';state.projectAdminFilter=defaultProjectAdminFilter();if(search)search.value='';renderProjectList()});
}

function paRow(label,desc,control,opt={}){return `<div class="pa-row${opt.stack?' stack':''}"${opt.attrs||''}><div class="pa-row-copy"><div class="pa-row-lbl">${label}${opt.required?'<em>*</em>':''}</div>${desc?`<div class="pa-row-desc"${opt.descAttr||''}>${desc}</div>`:''}</div><div class="pa-row-ctl">${control}</div></div>`}
function paSection(title,desc,body,action=''){return `<div class="pa-sec"><div class="pa-sec-h"><div><h3>${title}</h3>${desc?`<p>${desc}</p>`:''}</div>${action}</div>${body}</div>`}
function projectIdentDesc(creating,custom){return creating?(custom?"Logo được dùng làm giao diện, liên kết và không thể sửa đổi sau khi tạo; Khóa là tiền tố số yêu cầu và văn bản hình đại diện, tối đa 6 chữ số.":"Được tạo tự động dựa trên tên dự án và thường không cần sửa đổi."):"Mã định danh được sử dụng cho các giao diện và liên kết và không thể sửa đổi sau khi tạo."}
function projectIdentHTML(d,creating,custom){
  return `<div class="pa-ident" data-pa-ident-view${custom?' hidden':''}><code data-pa-ident-id class="${d.id?'':'ph'}" title="${escapeHTML(d.id||'')}">${escapeHTML(d.id||'输入名称后生成')}</code><span class="pa-ident-sep">·</span><code data-pa-ident-key class="${d.key?'':'ph'}">${escapeHTML(String(d.key||'—').toUpperCase())}</code><button type="button" class="pa-link" data-pa-ident-edit>${creating?'自定义':'修改 Key'}</button></div>
    <div class="pa-ident-edit" data-pa-ident-form${custom?'':' hidden'}><label><span>标识</span><input class="pa-input mono" name="id" value="${escapeHTML(d.id||'')}" required ${creating?'':'readonly'} spellcheck="false" placeholder="web-console"></label><label><span>Key</span><input class="pa-input mono" name="key" value="${escapeHTML(d.key||'')}" required maxlength="6" spellcheck="false" placeholder="DC"></label><button type="button" class="pa-link" ${creating?`data-pa-ident-auto>${lfT('恢复自动','Reset to auto')}`:`data-pa-ident-collapse>${lfT("Sụp đổ",'Collapse')}`}</button></div>`;
}
function projectColorHTML(color){
  const cur=safeColor(color),preset=PROJECT_SWATCHES.includes(String(cur).toLowerCase());
  return `<div class="pa-swatches">${PROJECT_SWATCHES.map(c=>`<button type="button" class="pa-sw${c===String(cur).toLowerCase()?' on':''}" data-pa-color="${c}" style="background:${c};color:${c}" aria-label="品牌色 ${c}" aria-pressed="${c===String(cur).toLowerCase()}"></button>`).join('')}<label class="pa-sw pa-sw-custom${preset?'':' on'}" title="自定义颜色" style="color:${cur}${preset?'':`;background:${cur}`}"><input type="color" data-pa-color-custom value="${cur.length===7?cur:'#536dfe'}" aria-label="自定义品牌色"></label><code class="pa-sw-hex" data-pa-color-hex>${escapeHTML(String(cur).toUpperCase())}</code><input type="hidden" name="color" value="${escapeHTML(cur)}"></div>`;
}
function repoCardHTML(r,isDefault){
  const info=parseGongfengRepoURL(globalThis.LoopForgeGitRepositoryReference(r)),path=info?.project||r.gongfengProjectId||'',web=r.provider==='ssh'?r.webUrl||'':info?.webUrl||'',name=r.name||info?.name||path||r.id;
  const updated=typeof knownTime==='function'?knownTime(r.updatedAt):null;
  return `<article class="pa-rc" data-repo-card="${escapeHTML(r.id)}">
    <div class="pa-rc-top"><span class="pa-rc-ic">${paIcon('repo',15)}</span><div class="pa-rc-m"><h4 title="${escapeHTML(name)}" data-i18n-skip>${escapeHTML(name)}</h4><code title="${escapeHTML(repoDisplayPath(info,path))}" data-i18n-skip>${escapeHTML(repoDisplayPath(info,path))}</code></div><div class="pa-rc-acts"><button type="button" class="pa-icon-btn" data-repo-edit="${escapeHTML(r.id)}" title="${escapeHTML(lfT('编辑','Edit'))}" data-i18n-skip-attrs="aria-label" aria-label="${escapeHTML(lfT(`编辑仓库 ${name}`,`Edit repository ${name}`))}">${paIcon('edit')}</button><button type="button" class="pa-icon-btn danger" data-repo-delete="${escapeHTML(r.id)}" title="${escapeHTML(lfT('删除','Delete'))}" data-i18n-skip-attrs="aria-label" aria-label="${escapeHTML(lfT(`删除仓库 ${name}`,`Delete repository ${name}`))}">${paIcon('trash')}</button></div></div>
    <div class="pa-tags"><span class="pa-tag" title="主分支">${paIcon('branch',11)}<span data-i18n-skip>${escapeHTML(r.defaultBranch||'main')}</span></span>${r.integrateBranch?`<span class="pa-tag" title="Nhánh tích hợp">${paIcon('merge',11)}<span data-i18n-skip>${escapeHTML(r.integrateBranch)}</span></span>`:`<span class="pa-tag muted" data-i18n-skip>${lfT('未配置集成分支','No integration branch')}</span>`}${isDefault?'<span class="pa-tag def">默认</span>':''}</div>
    <div class="pa-rc-foot"><small>${updated?`更新于 ${relativeTime(updated)}`:'&nbsp;'}</small>${web?`<a class="pa-link outline" href="${escapeHTML(web)}" target="_blank" rel="noopener noreferrer">${repoProviderLabel(info)} ${paIcon('ext',11)}</a>`:''}</div>
  </article>`;
}
function projectRepoListHTML(repos,defaultId){
  if(!repos.length)return projectAdminEmptyHTML('repo',"Chưa có mã repo nào được liên kết","Sau khi ràng buộc, Agent sẽ tự động sao chép kho và gửi lên nhánh làm việc khi thực hiện LOOP. Kho đầu tiên được tự động đặt làm mặc định.",`<ol class="pa-steps"><li><span>1</span>粘贴 Git HTTP(S) 链接或 Git SSH 地址</li><li><span>2</span>Xác nhận nhánh</li><li><span>3</span>Lưu và có hiệu lực ngay</li></ol><button type="button" class="button primary" data-repo-add>+ Thêm kho đầu tiên</button>`);
  return `<div class="pa-rgrid">${repos.map(r=>repoCardHTML(r,r.id===defaultId)).join('')}<button type="button" class="pa-rc-add" data-repo-add><i>${paIcon('plus',14)}</i><b>Thêm kho lưu trữ</b></button></div>`;
}
function projectMembersPanelHTML(d,saved){
  const owner=userById(d.ownerId);
  const members=(d.members||[]).map((m,i)=>{const u=userById(m.userId);return `<div class="member-row pa-member-row" data-member-row="${i}"><span class="member-avatar">${userAvatarHTML(u,48)}</span><select class="select member-role" data-m="role" aria-label="Vai trò thành viên">${PROJECT_MEMBER_ROLES.map(r=>`<option value="${r.id}"${projectMemberRole(m.role)===r.id?' selected':''}>${r.label}</option>`).join('')}</select>${userCombobox(`member-${i}`,m.userId,"Chọn thành viên dự án",'data-m="userId"')}<button type="button" data-remove-member="${i}" title="移除成员" aria-label="移除成员">×</button></div>`}).join('');
  return paSection("Người phụ trách","Chủ sở hữu mặc định là người chịu trách nhiệm về dự án và nhận các thông báo yêu cầu can thiệp.",`<div class="pa-rows"><div class="member-row owner-row pa-member-row"><span class="member-avatar owner">${userAvatarHTML(owner,48)}</span><span class="member-kind owner">Owner</span>${userCombobox('ownerId',d.ownerId,"Chọn chủ dự án")}<span></span></div></div>`)
    +paSection("Thành viên","Người bảo trì và thành viên có thể nâng cao yêu cầu, sửa đổi vai trò và LOOP trong dự án; người bảo trì cũng có thể quản lý robot thông báo và nguồn dữ liệu báo cáo; thành viên chỉ đọc chỉ có thể xem.",`<div class="pa-rows" id="memberRows">${members||"<div class=\"pa-rows-empty\">Chưa có thành viên nào khác</div>"}</div>`,"<button id=\"addMember\" type=\"button\" class=\"button ghost small\">+ Thêm thành viên</button>")
    +(saved&&canReviewProjectJoin(saved)?paSection("Đơn đăng ký tham gia","Ứng viên trở thành thành viên dự án ngay sau khi đậu; các vai trò được cấp có thể được điều chỉnh trước khi chuyển.",`<div class="pa-rows" data-pa-join-box>${projectJoinRowsHTML(saved)}</div>`):'');
}
function projectAdminFormHTML(d,ctx){
  const {creating,custom,repos,saved}=ctx;
  const defaultRepo=repos.some(r=>r.id===d.defaultRepositoryId)?d.defaultRepositoryId:'';
  const repoOptions=repos.map(r=>`<option value="${escapeHTML(r.id)}" ${r.id===defaultRepo?'selected':''} data-i18n-skip>${escapeHTML(r.name||r.gongfengProjectId||r.id)}</option>`).join('');
  const repoDesc=creating?"Sau khi lưu dự án, hãy thêm nó vào \"Kho lưu trữ mã\".":repos.length?"Bạn chỉ có thể chọn từ kho lưu trữ bị ràng buộc trong \"Kho lưu trữ mã\".":"Chưa có kho lưu trữ. Bạn có thể thêm nó vào \"Kho lưu trữ mã\".";
  const basic=paSection("Nhận diện dự án","Cách hiển thị dự án trên không gian làm việc, yêu cầu và thông báo.",`<div class="pa-rows">
      ${paRow("Tên dự án","Hiển thị ở đầu danh sách dự án và không gian làm việc.",`<input class="pa-input" name="name" value="${escapeHTML(d.name||'')}" required maxlength="80" placeholder="例如 Web Console">`,{required:true})}
      ${paRow("Logo và khóa",projectIdentDesc(creating,custom),projectIdentHTML(d,creating,custom),{descAttr:' data-pa-ident-desc'})}
      ${paRow("Màu thương hiệu","Được sử dụng cho avatar và thẻ của dự án.",projectColorHTML(d.color))}
      ${paRow("Mô tả","Tùy chọn, mô tả ngắn gọn phạm vi dự án, Agent sẽ sử dụng làm bối cảnh.",`<textarea class="pa-input" name="description" rows="3" placeholder="Dự án này chịu trách nhiệm gì?">${escapeHTML(d.description||'')}</textarea>`,{stack:true})}
    </div>`)+paSection("Cài đặt mặc định","Quy trình và kho được tự động đưa ra khi tạo yêu cầu mới.",`<div class="pa-rows">
      ${creating&&!Number(state.currentUser?.id)?paRow("Chủ dự án","Người mặc định chịu trách nhiệm cho dự án, có thể được điều chỉnh trong \"Thành viên dự án\" sau khi tạo.",userCombobox('ownerId',d.ownerId,"Chọn chủ dự án"),{required:true}):''}
      ${paRow("LOOP mặc định","Quy trình mặc định cho các yêu cầu mới; các yêu cầu với các LOOP liên quan vẫn giữ nguyên ràng buộc ban đầu.",projectDefaultSOPField(d),{required:true})}
      ${paRow("Kho lưu trữ mặc định",repoDesc,`<select name="defaultRepositoryId" class="select" ${repos.length?'':'disabled'}><option value="">Không liên kết</option>${repoOptions}</select>`)}
    </div>`);
  const configured=!!(saved?.tapdWorkspaceId||saved?.tapdIterationId);
  const tapdPanel=(tapdIntegrationAvailable(saved)?paSection("Nhóm nhu cầu TAPD","Sau khi cấu hình, các yêu cầu có thể được nhập từ TAPD trên trang yêu cầu và kết luận làm rõ sẽ được ghi lại vào đơn hàng TAPD.",`<div class="pa-rows">
      ${paRow('Workspace ID',"Số sau /tapd_fe/ trong URL dự án TAPD.",`<input class="pa-input mono" name="tapdWorkspaceId" value="${escapeHTML(d.tapdWorkspaceId||'')}" placeholder="例如 20375341" spellcheck="false">`)}
      ${paRow('Iteration ID',"Tùy chọn, chỉ nhập các yêu cầu trong lần lặp này.",`<input class="pa-input mono" name="tapdIterationId" value="${escapeHTML(d.tapdIterationId||'')}" placeholder="留空导入全部" spellcheck="false">`)}
    </div>`):'')+paSection("Hoạt động nguy hiểm",'',`<div class="pa-rows">${projectDeleteRow(saved)}${configured?paRow(`Xóa cấu hình TAPD đã lưu${configured?" <span class=\"pa-chip\">Đã định cấu hình</span>":''}`,"Xóa Workspace và Iteration cùng lúc khi lưu cài đặt dự án và các yêu cầu đã nhập sẽ không bị ảnh hưởng.",`<label class="pa-switch-wrap"><input type="checkbox" name="tapdClear" role="switch" ${d.tapdClear?'checked':''} aria-label="清除已保存的 TAPD 配置"><span class="pa-switch danger"></span></label>`,{attrs:' data-pa-row-inline'}):''}</div>`);
  const panels={basic,repos:paSection("Kho mã nguồn","Agent sẽ sao chép các kho lưu trữ này khi thực thi LOOP. Nó sẽ có hiệu lực ngay sau khi kho được lưu. Không cần phải nhấp vào \"Lưu cài đặt dự án\".",`<div data-pa-repo-box>${projectRepoListHTML(repos,saved?.defaultRepositoryId||'')}</div>`,repos.length?"<button type=\"button\" class=\"button ghost small\" data-repo-add>+ Thêm kho</button>":''),members:projectMembersPanelHTML(d,saved),tapd:tapdPanel};
  const tab=state.projectAdminTab||'basic';
  return PROJECT_ADMIN_TABS.map(t=>`<section class="pa-panel" data-pa-panel="${t.id}" id="paPanel-${t.id}" role="tabpanel" aria-labelledby="paTab-${t.id}"${t.id===tab?'':' hidden'}>${creating&&t.id!=='basic'?'':panels[t.id]}</section>`).join('')
    +`<div class="pa-savebar-dock"><div class="pa-savebar" data-pa-savebar inert><span class="pa-savebar-tx"><i></i><span data-pa-savebar-text>Thay đổi chưa được lưu</span></span><button type="button" class="button ghost" data-pa-discard>Hủy thay đổi</button><button type="submit" class="button primary" data-pa-submit>Lưu cài đặt dự án</button></div></div>`;
}
function renderProjectAdminHead(){
  const d=state.projectDraft||{},creating=state.projectAdminDetailId==='new',saved=(state.data.projects||[]).find(p=>p.id===state.projectAdminDetailId);
  const name=String(d.name||'').trim()||(creating?"Dự án mới":saved?.name||''),key=String(d.key||'').trim().toUpperCase();
  const displayName=creating?lfT("Dự án mới",'New project'):(saved?projectDisplayName({...saved,name}):name);
  const crumb=$('#projectAdminCrumb');if(crumb){crumb.setAttribute('data-i18n-skip','');crumb.textContent=creating?lfT("Dự án mới",'New project'):displayName;crumb.title=crumb.textContent}
  const head=$('#projectAdminHead');if(!head)return;
  const counts=projectCounts(state.projectAdminDetailId,state.issueSnapshotReady?state.data.issues:undefined,state.issueSnapshotReady?state.data.runs:undefined),sop=projectWorkflowName(d.workflowId),members=projectPeopleIds(d).length;
  const permission=canManageProjectSettings(saved)?lfT('可修改项目配置','Can edit project settings'):lfT('项目配置只读','Read-only project settings');
  head.innerHTML=`<span class="pa-mark lg" style="background:${safeColor(d.color)}">${escapeHTML((key||(creating?'NEW':name)||'P').slice(0,2).toUpperCase())}</span><div class="pa-dhd-m"><h1><span title="${escapeHTML(displayName)}" data-i18n-skip>${escapeHTML(displayName)}</span>${key?`<span class="pa-chip" data-i18n-skip>${escapeHTML(key)}</span>`:''}${!creating&&saved?.id===state.projectFilter?'<span class="pa-chip cur">当前工作台项目</span>':''}${creating?'':`<span class="pa-chip" data-i18n-skip>${permission}</span>`}</h1><p${creating?'':' data-i18n-data'}>${escapeHTML(creating?'填写项目名称并创建，之后即可绑定代码仓库、邀请成员。':(d.description||''))}</p>${creating?'':`<div class="pa-dmeta"><span data-i18n-skip>${paIcon('user',12)}<b>${members}</b> ${lfT('位成员',members===1?'member':'members')}</span>${projectCountsHTML(counts,saved?.id)}${sop?`<span data-i18n-data>${paIcon('flow',12)}${escapeHTML(sop)}</span>`:''}</div><p class="pa-count-scope" data-i18n-skip>${lfT('需求包含可见的平台需求和已同步的 Issue。LOOP 运行也包含从流程设计或 API 直接启动的记录。','Requirements include visible local work items and synced issues. LOOP runs include those started directly from the designer or API.')}</p>`}</div>`;
  head.querySelectorAll('[data-project-metric]').forEach(link=>link.onclick=event=>{
    if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    event.preventDefault();
    void openProjectMetric(saved.id,link.dataset.projectMetric);
  });
}
async function openProjectMetric(id,view){
  if(!await confirmDiscardProjectDraft())return;
  if(projectAdminDirty())resetProjectAdminDetail();
  if(id!==state.projectFilter&&!await selectProject(id))return;
  if(view==='runs')return openScopedRunList();
  clearIssueListFilters();
  switchView('issues');
}
function syncProjectAdminTabs(){
  const bar=$('#projectAdminTabs');if(!bar)return;
  const creating=state.projectAdminDetailId==='new',d=state.projectDraft||{},tab=state.projectAdminTab||'basic',errors=state.projectAdminErrors||{};
  const repoCount=creating?0:(state.data.repositories||[]).filter(r=>r.projectId===state.projectAdminDetailId).length;
  if(!bar.querySelector('.pa-tab-ind')){
    bar.innerHTML=PROJECT_ADMIN_TABS.map(t=>`<button type="button" role="tab" class="pa-tab" id="paTab-${t.id}" data-pa-tab="${t.id}" aria-controls="paPanel-${t.id}">${t.label}<span class="pa-tab-n" hidden></span><span class="pa-tab-dot" hidden></span></button>`).join('')+'<span class="pa-tab-ind" aria-hidden="true"></span>';
    bar.querySelectorAll('[data-pa-tab]').forEach(b=>b.onclick=()=>setProjectAdminTab(b.dataset.paTab));
    bar.onkeydown=e=>{if(!['ArrowLeft','ArrowRight'].includes(e.key))return;const ids=PROJECT_ADMIN_TABS.map(t=>t.id),i=ids.indexOf(state.projectAdminTab||'basic'),next=ids[(i+(e.key==='ArrowRight'?1:ids.length-1))%ids.length];if(setProjectAdminTab(next)!==false)bar.querySelector(`[data-pa-tab="${next}"]`)?.focus()};
  }
  bar.querySelectorAll('[data-pa-tab]').forEach(b=>{
    const id=b.dataset.paTab,on=id===tab,locked=creating&&id!=='basic',n=b.querySelector('.pa-tab-n'),dot=b.querySelector('.pa-tab-dot');
    b.classList.toggle('on',on);b.classList.toggle('locked',locked);b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1;
    if(locked){b.setAttribute('aria-disabled','true');b.title="Có sẵn sau khi lưu dự án"}else{b.removeAttribute('aria-disabled');b.removeAttribute('title')}
    const count=id==='repos'?repoCount:id==='members'?projectPeopleIds(d).length:null;
    n.hidden=creating||count==null;n.textContent=count==null?'':String(count);dot.hidden=!errors[id];
  });
  moveProjectAdminTabIndicator();
}
function moveProjectAdminTabIndicator(){
  const bar=$('#projectAdminTabs'),a=bar?.querySelector('.pa-tab.on'),ind=bar?.querySelector('.pa-tab-ind');
  if(!a||!ind||!a.offsetWidth)return;
  ind.style.width=Math.max(0,a.offsetWidth-16)+'px';ind.style.transform=`translateX(${a.offsetLeft+8}px)`;
}
function setProjectAdminTab(tab,opt={}){
  if(!PROJECT_ADMIN_TABS.some(t=>t.id===tab))tab='basic';
  if(state.projectAdminDetailId==='new'&&tab!=='basic'){if(!opt.silent)toast("Có sẵn sau khi lưu dự án",'warn');return false}
  state.projectAdminTab=tab;
  $$('#projectAdminForm [data-pa-panel]').forEach(p=>p.hidden=p.dataset.paPanel!==tab);
  syncProjectAdminTabs();
  if(!opt.silent&&activeViewName()==='projects'){const next=projectAdminHash(state.projectAdminDetailId,tab);if(location.hash!==next)history.replaceState(history.state,'',next)}
  return true;
}
function syncProjectAdminSaveBar(){
  const bar=$('#projectAdminForm [data-pa-savebar]');if(!bar)return;
  const creating=state.projectAdminDetailId==='new',show=creating||(!bar.closest('.is-read-only')&&projectAdminDirty());
  bar.classList.toggle('show',show);bar.inert=!show;
  bar.querySelector('[data-pa-savebar-text]').textContent=creating?"Project mới chưa được lưu":"Thay đổi chưa được lưu";
  bar.querySelector('[data-pa-discard]').textContent=creating?"Hủy":"Hủy thay đổi";
  bar.querySelector('[data-pa-submit]').textContent=creating?"Tạo dự án":"Lưu cài đặt dự án";
}
function syncProjectIdentity(){
  const form=$('#projectAdminForm'),d=state.projectDraft;if(!form||!d)return;
  const creating=state.projectAdminDetailId==='new',custom=!!state.projectIdentCustom;
  if(creating&&!custom){
    const g=String(d.name||'').trim()?generateProjectIdentity(d.name,state.data.projects||[],state.projectIdentSeed):{id:'',key:''};
    d.id=g.id;d.key=g.key;
    if(form.elements.id)form.elements.id.value=g.id;
    if(form.elements.key)form.elements.key.value=g.key;
  }
  const idChip=form.querySelector('[data-pa-ident-id]'),keyChip=form.querySelector('[data-pa-ident-key]');
  if(idChip){idChip.textContent=d.id||"Tạo sau khi nhập tên";idChip.title=d.id||'';idChip.classList.toggle('ph',!d.id)}
  if(keyChip){keyChip.textContent=String(d.key||'—').toUpperCase();keyChip.classList.toggle('ph',!d.key)}
  const view=form.querySelector('[data-pa-ident-view]'),edit=form.querySelector('[data-pa-ident-form]'),desc=form.querySelector('[data-pa-ident-desc]');
  if(view)view.hidden=custom;if(edit)edit.hidden=!custom;if(desc)desc.textContent=projectIdentDesc(creating,custom);
}
function captureProjectAdminForm(){
  const form=$('#projectAdminForm'),d=state.projectDraft;if(!form||!d||form.dataset.projectFor!==state.projectDraftFor)return;
  if(form.classList.contains('is-read-only'))return;
  const el=form.elements;
  ['name','description','color','workflowId','defaultRepositoryId','tapdWorkspaceId','tapdIterationId','key'].forEach(n=>{if(el[n])d[n]=el[n].value});
  if(state.projectAdminDetailId==='new'&&el.id)d.id=el.id.value.trim();
  if(el.tapdClear)d.tapdClear=!!el.tapdClear.checked;
  if(el.ownerId){
    d.ownerId=Number(el.ownerId.value)||0;
    d.members=[...form.querySelectorAll('[data-member-row]')].map(row=>({userId:Number(row.querySelector('input[type="hidden"]')?.value)||0,role:projectMemberRole(row.querySelector('[data-m="role"]')?.value)}));
  }
}
let projectAdminInvalidPending=false;
function projectAdminRevealField(el){
  const panel=el?.closest?.('[data-pa-panel]');if(!panel)return;
  const tab=panel.dataset.paPanel;
  state.projectAdminErrors={...(state.projectAdminErrors||{}),[tab]:true};
  const target=el.type==='hidden'?el.closest('[data-user-combobox]')?.querySelector('[data-user-combobox-trigger]')||el:el;
  target.classList?.add('bad');
  if(projectAdminInvalidPending){syncProjectAdminTabs();return}
  projectAdminInvalidPending=true;setTimeout(()=>{projectAdminInvalidPending=false},0);
  if(el.closest('[data-pa-ident-form]')&&!state.projectIdentCustom){state.projectIdentCustom=true;syncProjectIdentity()}
  if(state.projectAdminTab!==tab)setProjectAdminTab(tab);else syncProjectAdminTabs();
  if(target!==el)setTimeout(()=>target.focus?.(),0);
}
// Called by saveProjectAdmin for checks the browser cannot express with required.
function projectAdminFail(form,name,message){
  const el=form?.elements?.[name]||(name==='members'?form?.querySelector?.('#memberRows [data-user-combobox-trigger]'):null);
  if(el){projectAdminRevealField(el);setTimeout(()=>(el.type==='hidden'?null:el)?.focus?.(),0)}
  toast(message,'err');return false;
}
function onProjectAdminInput(e){
  const t=e.target,form=$('#projectAdminForm');if(!form||!t?.name&&!t?.dataset)return;
  if(t.matches?.('[data-join-role]')){
    const id=t.closest('[data-join-row]')?.dataset.joinRow;
    if(id)(state.projectJoinRoles||(state.projectJoinRoles={}))[id]=projectMemberRole(t.value);
    return;
  }
  if(t.matches?.('[data-pa-color-custom]')){setProjectAdminColor(t.value);return}
  t.classList?.remove('bad');t.closest?.('[data-user-combobox]')?.querySelector('[data-user-combobox-trigger]')?.classList.remove('bad');
  captureProjectAdminForm();
  if(t.name==='name')syncProjectIdentity();
  if(t.name==='key'||t.name==='id')syncProjectIdentity();
  const panel=t.closest?.('[data-pa-panel]');
  if(panel&&state.projectAdminErrors?.[panel.dataset.paPanel]&&!panel.querySelector('.bad')){const next={...state.projectAdminErrors};delete next[panel.dataset.paPanel];state.projectAdminErrors=next}
  renderProjectAdminHead();syncProjectAdminTabs();syncProjectAdminSaveBar();
}
function setProjectAdminColor(color){
  const form=$('#projectAdminForm');if(!form||!/^#[0-9a-f]{6}$/i.test(color))return;
  form.elements.color.value=color;
  const lower=color.toLowerCase(),preset=PROJECT_SWATCHES.includes(lower);
  form.querySelectorAll('[data-pa-color]').forEach(b=>{const on=b.dataset.paColor===lower;b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on))});
  const custom=form.querySelector('.pa-sw-custom');if(custom){custom.classList.toggle('on',!preset);custom.style.background=preset?'':color;custom.style.color=color}
  const hex=form.querySelector('[data-pa-color-hex]');if(hex)hex.textContent=color.toUpperCase();
  captureProjectAdminForm();renderProjectAdminHead();syncProjectAdminSaveBar();
}
function bindProjectAdminForm(form){
  if(form.dataset.paBound)return;form.dataset.paBound='true';
  form.addEventListener('input',onProjectAdminInput);
  form.addEventListener('change',onProjectAdminInput);
  form.addEventListener('invalid',e=>projectAdminRevealField(e.target),true);
  form.addEventListener('click',e=>{
    const t=e.target instanceof Element?e.target:null;if(!t)return;
    const sw=t.closest('[data-pa-color]');if(sw){setProjectAdminColor(sw.dataset.paColor);return}
    if(t.closest('[data-pa-ident-edit]')){state.projectIdentCustom=true;syncProjectIdentity();(state.projectAdminDetailId==='new'?form.elements.id:form.elements.key)?.focus();return}
    if(t.closest('[data-pa-ident-auto]')){state.projectIdentCustom=false;form.elements.id?.classList.remove('bad');form.elements.key?.classList.remove('bad');syncProjectIdentity();renderProjectAdminHead();syncProjectAdminSaveBar();return}
    if(t.closest('[data-pa-ident-collapse]')){state.projectIdentCustom=false;syncProjectIdentity();return}
    if(t.closest('[data-pa-discard]')){discardProjectAdminDraft();return}
    if(t.closest('[data-repo-add]')){if(typeof openRepoDrawer==='function')openRepoDrawer('');return}
    const edit=t.closest('[data-repo-edit]');if(edit){if(typeof openRepoDrawer==='function')openRepoDrawer(edit.dataset.repoEdit);return}
    const del=t.closest('[data-repo-delete]');if(del){deleteProjectRepository(del.dataset.repoDelete);return}
    const pdel=t.closest('[data-project-delete]');if(pdel){deleteProjectAdmin(pdel.dataset.projectDelete);return}
    const jok=t.closest('[data-join-approve]');if(jok){reviewProjectJoin(Number(jok.dataset.joinApprove),true,jok.closest('[data-join-row]')?.querySelector('[data-join-role]')?.value);return}
    const jno=t.closest('[data-join-reject]');if(jno){reviewProjectJoin(Number(jno.dataset.joinReject),false);return}
    const rm=t.closest('[data-remove-member]');if(rm){captureProjectAdminForm();state.projectDraft.members.splice(+rm.dataset.removeMember,1);renderProjectDetail({force:true});return}
    if(t.closest('#addMember')){captureProjectAdminForm();state.projectDraft.members.push({userId:0,role:'member'});renderProjectDetail({force:true});setTimeout(()=>form.querySelector('#memberRows [data-member-row]:last-child [data-user-combobox-trigger]')?.click(),0)}
  });
}
function protectProjectSettings(form,writable){
  form.classList.toggle('is-read-only',!writable);
  if(writable)return;
  form.querySelectorAll('input, select, textarea, button').forEach(control=>{
    if(!control.matches('[data-join-role],[data-join-approve],[data-join-reject]'))control.disabled=true;
  });
  form.querySelectorAll('[data-pa-ident-edit],[data-repo-add],[data-repo-edit],[data-repo-delete],[data-remove-member],#addMember').forEach(control=>control.hidden=true);
}
function renderProjectDetail(opt={}){
  const form=$('#projectAdminForm');if(!form)return;
  const id=state.projectAdminDetailId,creating=id==='new',projects=state.data.projects||[],saved=creating?null:projects.find(p=>p.id===id);
  if(!creating&&!saved){
    toast("Dự án không tồn tại hoặc không có quyền truy cập. Danh sách dự án đã được trả lại.",'warn');
    resetProjectAdminDetail();
    if(activeViewName()==='projects'&&parseProjectAdminRoute(location.hash)?.id)history.replaceState(null,'',projectAdminHash(''));
    return renderProjectAdmin();
  }
  if(!state.projectDraft||state.projectDraftFor!==id){
    state.projectDraft=creating?blankProjectDraft():projectDraftFrom(saved);
    state.projectDraftFor=id;state.projectDraftBase=clone(state.projectDraft);
    state.projectIdentCustom=false;state.projectIdentSeed=Math.random().toString(36).slice(2,6);state.projectAdminErrors={};
    opt.force=true;
  }
  const writable=creating||canManageProjectSettings(saved);
  const mode=creating?'new':writable?'edit':'read';
  const typing=form.dataset.projectFor===id&&form.dataset.mode===mode&&form.contains(document.activeElement)&&document.activeElement!==form;
  if(opt.force||!typing){
    const repos=creating?[]:(state.data.repositories||[]).filter(r=>r.projectId===id);
    form.innerHTML=projectAdminFormHTML(state.projectDraft,{creating,custom:!!state.projectIdentCustom,repos,saved});
    form.dataset.projectFor=id;form.dataset.mode=mode;
    protectProjectSettings(form,writable);
    bindProjectAdminForm(form);bindUserSearches(form);
  }
  syncProjectIdentity();renderProjectAdminHead();
  if(!creating)loadProjectJoinRequests();
  if(!PROJECT_ADMIN_TABS.some(t=>t.id===state.projectAdminTab)||creating&&state.projectAdminTab!=='basic')state.projectAdminTab='basic';
  form.querySelectorAll('[data-pa-panel]').forEach(p=>p.hidden=p.dataset.paPanel!==state.projectAdminTab);
  syncProjectAdminTabs();syncProjectAdminSaveBar();
  requestAnimationFrame?.(moveProjectAdminTabIndicator);
}
function renderProjectAdmin(opt={}){
  const listView=$('#projectListView'),detailView=$('#projectDetailView');if(!listView||!detailView||!state.data)return;
  const detail=!!state.projectAdminDetailId;
  listView.hidden=detail;detailView.hidden=!detail;
  if(detail)renderProjectDetail(opt);else renderProjectList();
}
function resetProjectAdminDetail(){
  state.projectAdminDetailId=null;state.projectAdminTab='basic';state.projectDraft=null;state.projectDraftFor='';state.projectDraftBase=null;state.projectIdentCustom=false;state.projectAdminErrors={};
  if(typeof closeRepoDrawer==='function')closeRepoDrawer();
}
function syncProjectAdminRouteState(){
  const route=parseProjectAdminRoute(location.hash);
  if(!route||!route.id){if(state.projectAdminDetailId)resetProjectAdminDetail();return}
  if(route.id==='new'){if(state.projectAdminDetailId)resetProjectAdminDetail();openProjectWizard();return}
  if(route.id!==state.projectAdminDetailId){resetProjectAdminDetail();state.projectAdminDetailId=route.id}
  state.projectAdminTab=route.tab;
}
async function confirmDiscardProjectDraft(){
  if(!projectAdminDirty())return true;
  const name=String(state.projectDraft?.name||'').trim()||lfT("Dự án mới",'New project');
  return afConfirm({title:lfT("Hủy các thay đổi chưa được lưu?",'Discard unsaved changes?'),message:lfT(`「${name}"Có những thay đổi chưa được lưu. Những thay đổi này sẽ bị mất sau khi thoát.`,`“${name}” has unsaved changes that will be lost if you leave.`),danger:true,confirmText:lfT("Hủy thay đổi",'Discard'),cancelText:lfT("Tiếp tục chỉnh sửa",'Keep editing')});
}
let projectAdminListScroll=0;
function openProjectAdminDetail(id,tab='basic'){
  if(id==='new')return openProjectWizard();
  if(!state.projectAdminDetailId)projectAdminListScroll=$('#projectsView')?.scrollTop||0;
  resetProjectAdminDetail();
  state.projectAdminDetailId=id;state.projectAdminTab=id==='new'?'basic':tab;
  const next=projectAdminHash(id,state.projectAdminTab);
  if(location.hash!==next)history.pushState({paDetail:true},'',next);
  renderProjectAdmin({force:true});
  $('#projectsView')?.scrollTo?.(0,0);
  if(id==='new')setTimeout(()=>$('#projectAdminForm')?.elements.name?.focus(),60);
}
async function leaveProjectAdminDetail(){
  if(!state.projectAdminDetailId)return true;
  if(!(await confirmDiscardProjectDraft()))return false;
  resetProjectAdminDetail();
  if(history.state?.paDetail)history.back();
  else if(location.hash!==projectAdminHash(''))history.pushState(null,'',projectAdminHash(''));
  renderProjectAdmin();
  $('#projectsView').scrollTop=projectAdminListScroll;
  return true;
}
// hashchange inside the projects view: back/forward between list and details.
async function applyProjectAdminRoute(){
  const route=parseProjectAdminRoute(location.hash)||{id:'',tab:'basic'},cur=state.projectAdminDetailId||'';
  if(route.id===cur){if(cur&&route.tab!==state.projectAdminTab)setProjectAdminTab(route.tab,{silent:true});return}
  if(cur&&projectAdminDirty()&&!(await confirmDiscardProjectDraft())){history.pushState({paDetail:true},'',projectAdminHash(cur,state.projectAdminTab));return}
  if(route.id==='new'){if(cur){resetProjectAdminDetail();renderProjectAdmin({force:true})}openProjectWizard();return}
  resetProjectAdminDetail();
  state.projectAdminDetailId=route.id||null;state.projectAdminTab=route.tab;
  renderProjectAdmin({force:true});
  if(!route.id)$('#projectsView').scrollTop=projectAdminListScroll;
}
function discardProjectAdminDraft(){
  if(state.projectAdminDetailId==='new'){resetProjectAdminDetail();if(history.state?.paDetail)history.back();else history.pushState(null,'',projectAdminHash(''));renderProjectAdmin();return}
  state.projectDraft=clone(state.projectDraftBase);state.projectIdentCustom=false;state.projectAdminErrors={};
  renderProjectDetail({force:true});toast("Những thay đổi chưa được lưu bị bỏ rơi");
}
// Repository writes are immediate; keep the open draft and its baseline in step so a later project save cannot restore a stale default.
function syncProjectDraftDefaultRepo(projectId,repoId,onlyIf){
  if(state.projectDraftFor!==projectId)return;
  for(const d of [state.projectDraft,state.projectDraftBase]){if(d&&(onlyIf===undefined||d.defaultRepositoryId===onlyIf))d.defaultRepositoryId=repoId}
}
// Focus usually sits on a card button inside the form after a repo write, which the typing guard in renderProjectDetail would treat as editing.
function refreshProjectAdminRepos(focusRepoId){
  const id=state.projectAdminDetailId;if(!id||id==='new'||state.projectDraftFor!==id)return;
  renderProjectDetail({force:true});
  const form=$('#projectAdminForm');if(!form)return;
  const btn=(focusRepoId&&[...form.querySelectorAll('[data-repo-edit]')].find(b=>b.dataset.repoEdit===focusRepoId))||form.querySelector('[data-repo-add]');
  btn?.focus?.();
}
// Join requests: non-members apply from the project card; the owner, maintainers and platform admins review them in 项目成员.
function projectJoinOpen(p){return !p?.restricted&&!Number(p?.ownerId)&&!(p?.members||[]).length}
function projectHasUser(p,uid){uid=Number(uid)||0;return !!uid&&!p?.restricted&&(Number(p?.ownerId)===uid||(p?.members||[]).some(m=>Number(m.userId)===uid))}
function canReviewProjectJoin(p){
  if(!p||!state.authRequired)return false;
  if(isPlatformAdmin())return true;
  const uid=Number(state.currentUser?.id)||0;
  return !!uid&&(Number(p.ownerId)===uid||(p.members||[]).some(m=>Number(m.userId)===uid&&projectMemberRole(m.role)==='maintainer'));
}
function canGrantProjectMaintainer(p){return isPlatformAdmin()||Number(p?.ownerId)===Number(state.currentUser?.id)}
function projectJoinRequestsFor(projectId,status){return (state.projectJoinRequests||[]).filter(r=>r.projectId===projectId&&(!status||r.status===status))}
function projectJoinCardHTML(p){
  const uid=Number(state.currentUser?.id)||0;
  if(!state.authRequired||!uid||state.currentUser?.isGuest)return {fact:'',action:''};
  if(projectHasUser(p,uid)||isPlatformAdmin()){
    const n=canReviewProjectJoin(p)?projectJoinRequestsFor(p.id,'pending').length:0;
    return {fact:n?`<span class="pa-fact warn" title="待审批的加入申请">${paIcon('user',12)}<span>${lfT(`${n} 个加入申请`,`${n} join ${n===1?'request':'requests'}`)}</span></span>`:'',action:''};
  }
  if(projectJoinOpen(p))return {fact:'',action:''};
  const mine=projectJoinRequestsFor(p.id,'pending').find(r=>Number(r.userId)===uid);
  if(mine)return {fact:'',action:`<span class="pa-join-state"><span class="pa-chip">Nộp hồ sơ</span><button type="button" class="pa-link" data-project-join-withdraw="${mine.id}">撤回</button></span>`};
  return {fact:'',action:`<button type="button" class="button ghost small pa-join-btn" data-project-join="${escapeHTML(p.id)}">申请加入</button>`};
}
function projectJoinRowsHTML(p){
  const rows=projectJoinRequestsFor(p.id,'pending');
  if(!rows.length)return "<div class=\"pa-rows-empty\">Không có đơn đăng ký nào đang chờ phê duyệt.</div>";
  const roles=PROJECT_MEMBER_ROLES.filter(r=>r.id!=='maintainer'||canGrantProjectMaintainer(p));
  return rows.map(r=>{const u=userById(r.userId),selected=projectMemberRole(state.projectJoinRoles?.[r.id]??r.role),role=roles.some(o=>o.id===selected)?selected:'member';return `<div class="pa-join-row" data-join-row="${r.id}"><span class="member-avatar">${userAvatarHTML(u||r.userId,48)}</span><select class="select member-role" data-join-role aria-label="Vai trò tài trợ">${roles.map(o=>`<option value="${o.id}"${o.id===role?' selected':''}>${o.label}</option>`).join('')}</select><div class="pa-join-m"><b>${escapeHTML(u?userDisplay(u):`Người dùng ${r.userId}`)}</b><small>${escapeHTML(r.reason||"Chưa điền lý do đăng ký")} · ${escapeHTML(relativeTime(r.createdAt))}</small></div><span class="pa-join-acts"><button type="button" class="button primary small" data-join-approve="${r.id}">通过</button><button type="button" class="button ghost small" data-join-reject="${r.id}">拒绝</button></span></div>`}).join('');
}
function syncProjectJoinBox(){
  const box=$('#projectAdminForm [data-pa-join-box]'),p=(state.data.projects||[]).find(x=>x.id===state.projectAdminDetailId);
  if(!box||!p)return;
  box.innerHTML=projectJoinRowsHTML(p);
}
let projectJoinRequestsRefresh=null;
function storeProjectJoinRequest(updated){
  if(projectJoinRequestsRefresh)projectJoinRequestsRefresh.stale=true;
  const requests=state.projectJoinRequests||[];
  state.projectJoinRequests=requests.some(r=>r.id===updated.id)?requests.map(r=>r.id===updated.id?updated:r):[updated,...requests];
  if(updated.status!=='pending')delete state.projectJoinRoles?.[updated.id];
}
async function loadProjectJoinRequests(force){
  if(!state.authRequired||!state.currentUser||state.currentUser.isGuest)return;
  if(!force&&state.projectJoinLoadedAt&&Date.now()-state.projectJoinLoadedAt<30000)return;
  state.projectJoinLoadedAt=Date.now();
  const refresh={};projectJoinRequestsRefresh=refresh;
  try{
    const previous=state.projectJoinRequests||[],requests=await api('/api/project-join-requests')||[];
    if(projectJoinRequestsRefresh!==refresh)return;
    if(refresh.stale)return loadProjectJoinRequests(true);
    const uid=Number(state.currentUser.id),projects=new Map((state.data.projects||[]).map(p=>[p.id,p]));
    const previousApproved=new Set(previous.filter(r=>r.status==='approved').map(r=>r.id)),approved=new Set();
    for(const r of requests){
      const p=projects.get(r.projectId);
      if(r.status==='approved'&&r.viewerIsProjectMember!==false&&Number(r.userId)===uid&&(!p||!previousApproved.has(r.id)||!projectHasUser(p,uid)))approved.add(r.projectId);
    }
    // Fetch the authoritative roster: an old approval must not re-add a user who was later removed.
    await Promise.all([...approved].map(id=>refreshProjectJoinMembers(id,{allowAdd:true})));
    // A project the roster read just added was unreadable until this approval:
    // its repositories, LOOPs and requirements were never loaded either. An old
    // approval for a project the user was later removed from stays out of the
    // list (the read is refused), so it must not reload the shell on every visit.
    const listed=new Set((state.data.projects||[]).map(p=>p.id));
    if([...approved].some(id=>!projects.has(id)&&listed.has(id)))await reloadMembershipScopedData();
    if(approved.size){state.projectDirectoryLoadedAt=0;renderProjectSwitcher()}
    if(projectJoinRequestsRefresh!==refresh)return;
    if(refresh.stale)return loadProjectJoinRequests(true);
    state.projectJoinRequests=requests;
    for(const id of Object.keys(state.projectJoinRoles||{}))if(!requests.some(r=>String(r.id)===id&&r.status==='pending'))delete state.projectJoinRoles[id];
  }catch{return}finally{if(projectJoinRequestsRefresh===refresh)projectJoinRequestsRefresh=null}
  if(activeViewName()!=='projects')return;
  if(state.projectAdminDetailId)syncProjectJoinBox();else renderProjectList();
}
async function applyProjectJoin(projectId){
  const p=(state.projectDirectory||[]).find(x=>x.id===projectId)||(state.data.projects||[]).find(x=>x.id===projectId);if(!p)return;
  const name=projectDisplayName(p);
  const title=lfT(`申请加入「${name}」`,`Request to join “${name}”`);
  const message=lfT('申请通过后，你将按审批人授予的角色访问该项目。','After approval, you’ll have the project access granted by the reviewer.');
  const reason=await afPrompt({title,titleData:true,message,label:"Lý do ứng tuyển (tùy chọn)",multiline:true,placeholder:"Ví dụ: Chịu trách nhiệm phát triển front-end của module đăng nhập",confirmText:"Nộp hồ sơ"});
  if(reason==null)return;
  try{
    const created=await api('/api/projects/'+encodeURIComponent(p.id)+'/join-requests',{method:'POST',body:JSON.stringify({reason:String(reason).trim()})});
    storeProjectJoinRequest(created);
    renderProjectList();toast("Đơn đăng ký tham gia đã được gửi và đang chờ chủ dự án hoặc người bảo trì phê duyệt.",'ok');
  }catch(err){toast(err.message,'err');loadProjectJoinRequests(true)}
}
async function withdrawProjectJoin(id){
  try{
    const updated=await api(`/api/project-join-requests/${id}/withdraw`,{method:'POST'});
    storeProjectJoinRequest(updated);
    renderProjectList();toast("Đơn đăng ký tham gia đã bị rút",'ok');
  }catch(err){toast(err.message,'err');loadProjectJoinRequests(true)}
}
function projectMembershipSignature(p){
  return JSON.stringify([Number(p?.ownerId)||0,(p?.members||[]).map(m=>[Number(m.userId),projectMemberRole(m.role)]).sort((a,b)=>a[0]-b[0])]);
}
const projectJoinMemberRefreshes=new Map();
const projectCacheRevisions=new Map();
function invalidateProjectJoinMembers(projectId){
  projectJoinMemberRefreshes.delete(projectId);
  projectCacheRevisions.set(projectId,(projectCacheRevisions.get(projectId)||0)+1);
}
// Resolves to false while no refreshed project has reached the page, so callers
// that depend on it can tell a stale page from a settled one. A refresh that was
// superseded reports the outcome of the request that replaced it instead of its
// own: only that one can still install a current snapshot.
async function refreshProjectJoinMembers(projectId,opt={}){
  invalidateProjectJoinMembers(projectId);
  const refresh={};refresh.done=new Promise(settle=>{refresh.settle=settle});
  projectJoinMemberRefreshes.set(projectId,refresh);
  let fresh=null,failed=false;
  try{fresh=await api('/api/projects/'+encodeURIComponent(projectId))}catch{failed=true}
  // A later refresh supersedes this snapshot, even if its response arrived first.
  // A missing entry means a project write or delete already settled the page.
  const latest=projectJoinMemberRefreshes.get(projectId);
  if(latest!==refresh){const ok=latest?await latest.done:true;refresh.settle(ok);return ok}
  // Keep this refresh in the map once it is done: a slower predecessor still has
  // to learn whether the page ended up current.
  if(!failed&&fresh?.id&&!fresh.archivedAt&&(opt.allowAdd||(state.data.projects||[]).some(p=>p.id===projectId)))adoptProjectRoster(fresh);
  refresh.settle(!failed);
  return !failed;
}
// Installs a freshly read project and, when its settings page is open, the roster
// that goes with it.
function adoptProjectRoster(fresh){
  storeSavedProject(fresh);
  if(state.projectDraftFor!==fresh.id)return;
  captureProjectAdminForm();
  // Adopt the entire roster and token together. Local member edits keep their
  // old token so the server can reject a conflicting replacement.
  if(projectMembershipSignature(state.projectDraft)!==projectMembershipSignature(state.projectDraftBase))return;
  const members=projectDraftFrom(fresh).members;
  for(const d of [state.projectDraft,state.projectDraftBase])if(d){
    d.members=clone(members);d.ownerId=fresh.ownerId;d.membersVersion=fresh.membersVersion;
  }
  // The hidden members panel is read on every settings input. Replace its
  // controls together with the token, while leaving other settings in place.
  const form=$('#projectAdminForm'),panel=form?.querySelector('[data-pa-panel="members"]');
  if(form?.dataset.projectFor===fresh.id&&panel){
    panel.innerHTML=projectMembersPanelHTML(state.projectDraft,fresh);
    protectProjectSettings(form,canManageProjectSettings(fresh));
    bindUserSearches(panel);
    renderProjectAdminHead();syncProjectAdminTabs();syncProjectAdminSaveBar();
  }
}
// Approval refreshes the roster without discarding unsaved project settings.
async function reviewProjectJoin(id,approve,role){
  try{
    const updated=await api(`/api/project-join-requests/${id}/${approve?'approve':'reject'}`,{method:'POST',body:JSON.stringify(approve?{role:projectMemberRole(role)}:{})});
    storeProjectJoinRequest(updated);
    if(approve)await refreshProjectJoinMembers(updated.projectId);
    syncProjectJoinBox();
    const u=userById(updated.userId);
    const name=u?userDisplay(u):lfT('申请人','The applicant');
    const message=approve?lfT(`已通过，${name}已加入项目`,`${name} has joined the project.`):lfT("Đơn đăng ký bị từ chối",'The request was declined.');
    toast(message,'ok',2600,{data:true});
  }catch(err){toast(err.message,'err');loadProjectJoinRequests(true)}
}
function canManageProjectSettings(project){
  if(!project?.id)return false;
  if(!state.authRequired||isPlatformAdmin())return true;
  return Number(project.ownerId)>0&&Number(project.ownerId)===Number(state.currentUser?.id);
}
function canDeleteProject(project){return canManageProjectSettings(project)}
function projectDeleteRow(project){
  if(!canDeleteProject(project))return '';
  return paRow("Xóa dự án","Dự án bị xóa khỏi danh sách, các yêu cầu, bản ghi đang chạy và cài đặt được giữ lại và có thể được quản trị viên nền tảng khôi phục. Không thể xóa nó nếu có các tác vụ đang chạy chưa hoàn thành hoặc đã lên lịch được kích hoạt.",`<button type="button" class="button danger-outline small" data-project-delete="${escapeHTML(project.id)}">删除项目</button>`,{attrs:' data-pa-row-inline'});
}
async function deleteProjectAdmin(projectId){
  const project=(state.data.projects||[]).find(p=>p.id===projectId);if(!project)return;
  const ok=await afConfirm({title:lfT("Xóa dự án",'Delete project'),message:lfT(`Xác nhận xóa mục "${project.name||project.id}”? Dự án sẽ bị xóa khỏi danh sách. Các yêu cầu, lượt chạy và cài đặt được giữ lại và có thể khôi phục; mã định danh ${project.id} Vẫn còn bận.`,`Delete project “${project.name||project.id}”?\n\nIt will be hidden from the list while requirements, runs, and settings are kept and can be restored; ID ${project.id} remains reserved.`),danger:true,confirmText:lfT("Xóa",'Delete')});
  if(!ok)return;
  try{
    await api('/api/projects/'+encodeURIComponent(project.id),{method:'DELETE'});
    invalidateProjectJoinMembers(project.id);
    state.data.projects=(state.data.projects||[]).filter(p=>p.id!==project.id);
    if(state.projectFilter===project.id){
      state.projectFilter=defaultProjectId(state.data.projects,state.currentUser?.id)||'';state.selectedIssue=null;
      rememberActiveProject(state.projectFilter);
      $('#chatNextFrame')?.contentWindow?.postMessage({type:'agentflow-project-context',projectId:state.projectFilter},location.origin);
    }
    resetProjectAdminDetail();
    history.replaceState(null,'',projectAdminHash(''));
    renderAll();renderProjectAdmin();toast(lfT(`Mục đã xóa "${project.name||project.id}」`,`Deleted project “${project.name||project.id}”`),'ok');
  }catch(err){toast(err.message,'err')}
}
async function deleteProjectRepository(repoId){
  const repo=(state.data.repositories||[]).find(r=>r.id===repoId);if(!repo)return;
  const project=(state.data.projects||[]).find(p=>p.id===repo.projectId),isDefault=project?.defaultRepositoryId===repo.id;
  const ok=await afConfirm({title:lfT("Xóa kho lưu trữ được liên kết",'Delete linked repository'),message:lfT(`Xóa kho lưu trữ “${repo.name||repo.gongfengProjectId||repo.id}"?" Các LOOP đang được thực thi sẽ không bị ảnh hưởng và không thể tiếp tục hoạt động.${isDefault?"\n\nĐây là kho mặc định hiện tại. Sau khi xóa, kho mặc định sẽ trở thành \"Chưa bị ràng buộc\".":''}`,`Delete repository “${repo.name||repo.gongfengProjectId||repo.id}”? Running LOOPs are unaffected, and this cannot be undone.${isDefault?'\n\nThis is the default repository; removing it resets the default to Unbound.':''}`),danger:true,confirmText:lfT("Xóa",'Delete')});
  if(!ok)return;
  try{
    captureProjectAdminForm();
    await api('/api/repositories?id='+encodeURIComponent(repo.id),{method:'DELETE'});
    state.data.repositories=(state.data.repositories||[]).filter(r=>r.id!==repo.id);
    if(isDefault)project.defaultRepositoryId='';
    syncProjectDraftDefaultRepo(repo.projectId,'',repo.id);
    renderAll();refreshProjectAdminRepos();toast(lfT(`Đã xóa kho "${repo.name||repo.id}」`,`Deleted repository “${repo.name||repo.id}”`),'ok');
  }catch(err){toast(err.message,'err')}
}
function bindProjectAdmin(){
  $('#newProject').onclick=()=>openProjectWizard();
  $('#projectAdminBack').onclick=()=>leaveProjectAdminDetail();
  const search=$('#projectAdminSearch');if(search)search.oninput=()=>{state.projectAdminQuery=search.value;renderProjectList()};
  $$('#projectAdminFilters [data-project-filter]').forEach(b=>b.onclick=()=>{state.projectAdminFilter=b.dataset.projectFilter;renderProjectList()});
  $('#projectAdminForm').onsubmit=saveProjectAdmin;
  window.addEventListener('resize',moveProjectAdminTabIndicator);
}
function projectAdminAfterSave(projectId,creating){
  state.projectDraft=null;state.projectDraftFor='';state.projectDraftBase=null;state.projectAdminErrors={};
  if(!creating)return;
  state.projectAdminDetailId=projectId;state.projectAdminTab='repos';
  if(activeViewName()==='projects')history.replaceState(history.state,'',projectAdminHash(projectId,'repos'));
}
function workflowDisplayName(workflow){
  const name=workflow.name||workflow.id;
  return workflow.id==='welcome-workflow'&&name==='Nghiệm thu nền tảng · Script và phê duyệt'?lfT(name,'Platform check · script & approval'):name;
}
function workflowStepDisplayName(workflow,node){
  const name=node?.name||node?.id||'';
  if(workflow?.id!=='welcome-workflow')return name;
  const [builtinName,englishName]=({
    prepare:['Tạo báo cáo nghiệm thu','Generate acceptance report'],
    approve:['Vui lòng xác nhận báo cáo nghiệm thu','Please confirm the acceptance report'],
    finish:['Hoàn tất nghiệm thu','Finish acceptance'],
  })[node?.id]||[];
  return name===builtinName?lfT(name,englishName):name;
}
function projectDefaultSOPField(project){
  const current=String(project.workflowId||(!project.id?'generic-backend-delivery':'')).trim();
  const choices=(state.data.workflows||[]).filter(w=>w.generic||!w.projectId||w.projectId===project.id||w.shared);
  const missing=current&&!choices.some(w=>w.id===current);
  const options=choices.map(w=>{
    const name=workflowDisplayName(w);
    return `<option value="${escapeHTML(w.id)}" ${w.id===current?'selected':''} data-i18n-skip>${w.generic?lfT('通用 · ','General · '):''}${escapeHTML(name)}</option>`;
  }).join('');
  return `<select name="workflowId" class="select" required><option value="">Chọn LOOP mặc định</option>${missing?`<option value="${escapeHTML(current)}" selected disabled>已失效：${escapeHTML(current)}（请重新选择）</option>`:''}${options}</select>`;
}
function applyProjectDefaultSOP(project,workflowId){
  project.workflowId=workflowId;
  if(Array.isArray(project.sopPlaybooks)&&project.sopPlaybooks.length){
    const book=project.sopPlaybooks.find(b=>b.default)||project.sopPlaybooks[0];
    const binding=(book.bindings||[]).slice().sort((a,b)=>(Number(a.order)||0)-(Number(b.order)||0))[0];
    if(binding)binding.workflowId=workflowId;
  }else if(Array.isArray(project.sopBindings)&&project.sopBindings.length){
    const binding=project.sopBindings.slice().sort((a,b)=>(Number(a.order)||0)-(Number(b.order)||0))[0];
    binding.workflowId=workflowId;
  }
}
// Shared by the edit page and the new-project wizard. Fields left undefined fall back to base.
// members and membersVersion describe one roster snapshot: a caller that brings its own roster
// must bring the token it read with it, so the server can reject a replacement built on an
// outdated list instead of silently dropping members approved meanwhile.
function buildProjectPayload(base,fields={}){
  base=base||{};
  const ownerId=Number(fields.ownerId??base.ownerId)||0,id=String(fields.id??base.id??'').trim(),rawDefault=String(fields.defaultRepositoryId??base.defaultRepositoryId??'');
  const value={...base,id,key:String(fields.key??base.key??'').trim().toUpperCase(),name:String(fields.name??base.name??'').trim(),description:fields.description??base.description??'',color:fields.color||base.color||PROJECT_SWATCHES[0],ownerId,workflowId:fields.workflowId??base.workflowId??'',defaultRepositoryId:rawDefault&&(state.data.repositories||[]).some(r=>r.id===rawDefault&&r.projectId===id)?rawDefault:'',members:(fields.members??base.members??[]).map(m=>({userId:Number(m.userId)||0,role:projectMemberRole(m.role)})).filter(m=>m.userId!==ownerId),membersVersion:fields.members===undefined?base.membersVersion:fields.membersVersion,runEval:base.runEval,tapdWorkspaceId:String(fields.tapdWorkspaceId??base.tapdWorkspaceId??'').trim(),tapdIterationId:String(fields.tapdIterationId??base.tapdIterationId??'').trim()};
  applyProjectDefaultSOP(value,value.workflowId);
  for(const k of ['businessDomainId','tapdClear','repoRows','repoDrafts','gitToken','codeBuddyApiKey','codeBuddyInternetEnvironment'])delete value[k];
  if(fields.tapdClear)value.tapdClear=true;
  return value;
}
// Returns {field,message} for the first problem, or null. field is '' when no input is to blame.
function validateProjectPayload(value,{creating,projects=[],workflows=[],saved}={}){
  if(!value.name)return {field:'name',message:"Tên dự án không được để trống"};
  if(!value.id)return {field:'id',message:"ID dự án không được để trống"};
  if(!value.key)return {field:'key',message:"Khóa dự án không được để trống"};
  if(creating){const problem=resourceIdProblem(value.id);if(problem)return {field:'id',message:"Dự án"+problem};}
  if(creating&&(value.id.toLowerCase()==='new'||projects.some(p=>String(p.id).toLowerCase()===value.id.toLowerCase())))return {field:'id',message:lfT(`Mã dự án"${value.id}"Đã có người rồi, xin đổi đi."`,`Project ID “${value.id}” is already in use. Choose another.`)};
  if(!creating&&!saved)return {field:'',message:"Dự án không tồn tại hoặc không có quyền truy cập"};
  if(!value.workflowId||!workflows.some(w=>w.id===value.workflowId))return {field:'workflowId',message:"Vui lòng chọn LOOP mặc định hợp lệ"};
  if(!value.ownerId)return {field:'ownerId',message:"Chọn chủ dự án"};
  if(value.members.some(m=>!m.userId))return {field:'members',message:"Chọn thành viên dự án hợp lệ"};
  if(new Set(value.members.map(m=>m.userId)).size!==value.members.length)return {field:'members',message:"Thành viên dự án không thể bị trùng lặp"};
  return null;
}
function storeSavedProject(result,value){
  const projects=state.data.projects||(state.data.projects=[]),stored=result&&result.id?result:value;
  invalidateProjectJoinMembers(stored.id);
  const i=projects.findIndex(p=>p.id===stored.id);if(i>=0)projects[i]=stored;else projects.push(stored);
  return stored;
}
async function persistProject(value,method='PUT'){
  const before=(state.data.projects||[]).find(p=>p.id===value.id),snapshot=JSON.stringify(before);
  const revision=projectCacheRevisions.get(value.id)||0;
  const body=method==='POST'?{...value,createOnly:true}:value;
  const result=await api('/api/projects',{method,body:JSON.stringify(body)});
  const current=(state.data.projects||[]).find(p=>p.id===value.id);
  // A save response describes the write's snapshot. A roster refresh or
  // another write may already have installed a newer project while it waited.
  if(current!==before||JSON.stringify(current)!==snapshot||(projectCacheRevisions.get(value.id)||0)!==revision){
    // Without the authoritative re-read the page keeps pre-save content while
    // the server already holds the new one; say so instead of reporting success.
    if(current&&!await refreshProjectJoinMembers(value.id))throw new Error("Bản lưu đã được gửi nhưng trang không thể được đồng bộ hóa với nội dung mới nhất. Vui lòng làm mới trang và xác nhận.");
    return (state.data.projects||[]).find(p=>p.id===value.id)||null;
  }
  return storeSavedProject(result,value);
}
async function saveProjectAdmin(e){
  e.preventDefault();
  const f=e.currentTarget,el=f.elements,projects=state.data.projects||[],creating=state.projectAdminDetailId==='new';
  const projectId=String(el.id?.value||'').trim(),saved=projects.find(p=>p.id===projectId);
  if(!creating&&!canManageProjectSettings(saved))return toast(lfT('项目配置只读','Project settings are read-only'),'warn');
  const base=clone(state.projectDraft||saved||{});
  const value=buildProjectPayload(base,{id:projectId,key:el.key?.value||'',name:el.name?.value||'',description:el.description?.value,color:el.color?.value,ownerId:el.ownerId?el.ownerId.value:undefined,workflowId:el.workflowId?.value,defaultRepositoryId:el.defaultRepositoryId?.value||'',tapdWorkspaceId:el.tapdWorkspaceId?.value,tapdIterationId:el.tapdIterationId?.value,tapdClear:!!el.tapdClear?.checked});
  const invalid=validateProjectPayload(value,{creating,projects,workflows:state.data.workflows||[],saved});
  if(invalid)return invalid.field?projectAdminFail(f,invalid.field,invalid.message):toast(invalid.message,'err');
  const submit=f.querySelector?.('[data-pa-submit]');if(submit)submit.disabled=true;
  try{
    const stored=await persistProject(value,creating?'POST':'PUT');if(!stored)return;
    const savedProjectId=stored.id||value.id;
    if(!state.projectFilter){state.projectFilter=savedProjectId;rememberActiveProject(savedProjectId)}
    projectAdminAfterSave(savedProjectId,creating);
    renderAll();
    toast(creating?"Project đã được tạo, bước tiếp theo là bind kho code":"Đã lưu cài đặt dự án",'ok');
  }catch(err){toast(err.message,'err')}
  finally{if(submit)submit.disabled=false}
}
