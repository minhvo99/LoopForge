function renderAgentsLegacy(){
  const list=$('#agentList');list.innerHTML=state.data.agents.map(a=>`<div class="agent-card ${state.selectedAgent===a.id?'active':''}" data-id="${a.id}"><div class="agent-card-top"><h3>${escapeHTML(a.name)}</h3><span class="pill">v${a.version}</span></div><p>${escapeHTML(a.description||"Không có mô tả")}</p><div class="chips"><span class="chip">${a.rules?.length||0} rules</span><span class="chip">${a.skills?.length||0} skills</span><span class="chip">${a.mcpServers?.length||0} MCP</span></div></div>`).join('');
  list.querySelectorAll('.agent-card').forEach(el=>el.onclick=()=>selectAgent(state.data.agents.find(a=>a.id===el.dataset.id)));
  if(!state.selectedAgent&&state.data.agents[0])selectAgent(state.data.agents[0],false);
}
function agentDisplayName(agent){
  const platformOwned=!agent.projectId||agent.projectId==='platform';
  return platformOwned&&agent.id==='baseline-align-resolver'&&agent.name==='Agent đồng bộ baseline'
    ?lfT(agent.name,'Baseline alignment agent'):agent.name;
}
function renderAgents(){
  const list=$('#agentList');if(!list)return;renderCatalogScopes();
  const query=($('#agentSearch')?.value||'').trim().toLowerCase(),agents=scopedAgents().filter(a=>!query||`${a.name} ${agentDisplayName(a)} ${a.id} ${a.description} ${(a.rules||[]).join(' ')} ${(a.skills||[]).join(' ')}`.toLowerCase().includes(query));
  const used=new Map();(state.data.workflows||[]).forEach(w=>(w.nodes||[]).forEach(n=>{if(n.agentId)used.set(n.agentId,(used.get(n.agentId)||0)+1)}));
  const referenced=agentReferenceWorkflows(),ownerLabels=agentOwnerLabels(agents,referenced);
  const usageOwners=a=>{
    if(ownerLabels.has(a.id))return {text:ownerLabels.get(a.id),title:ownerLabels.get(a.id)};
    const owners=referenced.get(a.id)||[],names=owners.slice(0,2).map(w=>w.name||w.id);
    if(owners.length>2)names.push(`+${owners.length-2}`);
    return {text:names.join('、'),title:owners.map(w=>w.name||w.id).join('、')};
  };
  const usageLine=(a,uses)=>{
    if(!uses)return '';
    const {text,title}=usageOwners(a);
    return `<em title="${escapeHTML(title)}">${escapeHTML(text)}</em>`;
  };
  // A narrow list hides the 引用 column for every row, so each row repeats its
  // references under the name; an unreferenced owner badge already says it.
  const usageUnderName=(a,uses)=>{
    if(!uses)return ownerLabels.has(a.id)?'':'<span class="agent-row-owner">未使用</span>';
    const {text,title}=usageOwners(a),count=`${uses} 个节点`;
    return `<span class="agent-row-owner" title="${escapeHTML(title?`${count} · ${title}`:count)}">${escapeHTML(text?`${count} · ${text}`:count)}</span>`;
  };
  $('#agentCatalogStats').innerHTML=`<span><b>${agents.length}</b> ${state.agentScope==='shared'?lfT('个共享角色',agents.length===1?'shared role':'shared roles'):lfT('个项目角色',agents.length===1?'project role':'project roles')}</span><span><b>${agents.reduce((n,a)=>n+(a.skills?.length||0),0)}</b> 项技能绑定</span><span><b>${agents.reduce((n,a)=>n+(a.mcpServers?.length||0),0)}</b> 个 MCP 连接</span>`;
  const sharing=state.agentScope==='shared';
  const empty=sharing?lfT("Chưa có vai trò nào được chia sẻ với dự án này.",'No roles have been shared with this project.'):lfT('当前项目还没有角色。','This project has no roles yet.');
  const firstRole=sharing?lfT('共享后的角色会显示在这里，可以复制到当前项目。','Shared roles appear here and can be copied into this project.'):lfT('先为角色写一项职责，例如审查代码，再选择执行器和模型。保存后，在 LOOP 设计器的 Agent 节点选用它，或在项目对话中用 @ 引用。','Give the role a responsibility such as reviewing code, then select its executor and model. Once saved, assign it to an Agent node in the LOOP designer or mention it with @ in a project chat.');
  closeAgentRowMenu();
  state.agentUsage=used;
  const rows=agents.map(a=>{const exec=(state.data.executors||[]).find(x=>x.id===a.executorId);const model=a.model||exec?.model||exec?.name||'';const uses=used.get(a.id)||0;return`<div class="agent-row" role="button" tabindex="0" data-agent-id="${escapeHTML(a.id)}" title="${escapeHTML(`${a.id} · v${a.version||1}`)}"><div class="agent-row-who"><div><b data-i18n-skip>${escapeHTML(agentDisplayName(a))}</b>${agentRowTag(a)}${agentOwnerTag(a,ownerLabels,referenced)}${usageUnderName(a,uses)}<small${a.description?' data-i18n-skip':''}>${escapeHTML(a.description||'未填写职责')}</small></div></div><div class="agent-row-model${model?'':' none'}">${escapeHTML(model||'未选模型')}</div><div class="agent-row-config agent-col-config">${agentConfigSummary(a)}</div><div class="agent-row-uses agent-col-uses${uses?'':' zero'}">${uses?`${uses} 个节点${usageLine(a,uses)}`:"Chưa sử dụng"}</div><div class="agent-row-more"><button type="button" class="agent-more-btn" data-agent-more="${escapeHTML(a.id)}" aria-label="更多操作" aria-haspopup="menu" aria-expanded="false"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg></button></div></div>`}).join('');
  const head="<div class=\"agent-row agent-row-head\" aria-hidden=\"true\"><div>Vai trò</div><div>Mô hình</div><div class=\"agent-col-config\">Cấu hình</div><div class=\"agent-col-uses\">Tài liệu tham khảo</div><div></div></div>";
  const noMatch=query&&scopedAgents().length;
  const emptyAction=noMatch
    ? ['clear',lfT('清除搜索','Clear search')]
    : sharing?['project',lfT('查看本项目角色','View project roles')]:['shared',lfT('浏览共享角色','Browse shared roles')];
  list.innerHTML=rows?head+rows:`<div class="catalog-empty"><b data-i18n-data>${noMatch?lfT('没有匹配的角色','No matching roles'):empty}</b>${noMatch?'':`<p data-i18n-data>${firstRole}</p>`}<button type="button" class="button ghost small catalog-empty-action" data-agent-empty-action="${emptyAction[0]}" data-i18n-data>${emptyAction[1]}</button></div>`;
  const emptyButton=list.querySelector('[data-agent-empty-action]');
  if(emptyButton)emptyButton.onclick=()=>{
    const search=$('#agentSearch');
    if(search)search.value='';
    if(emptyButton.dataset.agentEmptyAction==='clear'){renderAgents();search?.focus();return}
    $('#agentsView [data-scope-for="agent"] [data-scope="'+emptyButton.dataset.agentEmptyAction+'"]')?.click();
    $('#agentsView [data-scope-for="agent"] .active')?.focus();
  };
  list.querySelectorAll('[data-agent-more]').forEach(btn=>btn.onclick=e=>{e.stopPropagation();openAgentRowMenu(btn,state.data.agents.find(a=>a.id===btn.dataset.agentMore))});
  list.querySelectorAll('.agent-row[data-agent-id]').forEach(row=>{
    const open=()=>openAgentWizard(state.data.agents.find(a=>a.id===row.dataset.agentId));
    row.onclick=open;
    row.onkeydown=e=>{if(e.target===row&&(e.key==='Enter'||e.key===' ')){e.preventDefault();open()}};
  });
  syncTabIndicator($('#agentsView [data-scope-for="agent"]'));
}
function agentRowTag(a){
  if(catalogOwned(a.projectId))return a.shared?"<span class=\"agent-row-tag shared\">Chia sẻ</span>":'';
  return `<span class="agent-row-tag">${!a.projectId?"Nền tảng":`Từ ${escapeHTML((state.data.projects||[]).find(p=>p.id===a.projectId)?.name||a.projectId)}`}</span>`;
}
// Only same-named roles need an owner label. The 引用 column already names the
// LOOPs that use a role, so the badge is reserved for the unreferenced case.
function agentOwnerTag(a,ownerLabels,referenced){
  if(!a||!ownerLabels?.has(a.id)||((referenced||agentReferenceWorkflows()).get(a.id)||[]).length)return '';
  return `<span class="agent-row-tag agent-owner-tag">${escapeHTML(ownerLabels.get(a.id))}</span>`;
}
function agentConfigSummary(a){
  const parts=[];
  if(a?.loop?.enabled)parts.push(`<span class="loop">${a.loop.maxIterations||1} vòng lặp</span>`);
  [[a?.artifactOutputs?.length,"Hiện vật"],[a?.verification?.length,"Cổng"],[a?.rules?.length,"Quy tắc"],[a?.skills?.length,"Kỹ năng"],[a?.mcpServers?.length,'MCP'],[a?.hooks?.length,'Hook']].forEach(([n,label])=>{if(n)parts.push(`${n} ${label}`)});
  return parts.length?parts.join(' · '):"<span class=\"empty\">Chưa cấu hình</span>";
}
function agentDeleteBlockReason(a){
  if(a.shared)return "Không thể xóa vai trò được chia sẻ. Trước tiên hãy hủy chia sẻ nó";
  if(state.agentUsage?.get(a.id)){const owners=(agentReferenceWorkflows().get(a.id)||[]).map(w=>w.name||w.id);return `角色仍被流程引用，请先解除引用${owners.length?`（${owners.slice(0,2).join('、')}${owners.length>2?' 等 '+owners.length+" LOOP":''}）`:''}`}
  return '';
}
function openAgentRowMenu(btn,a){
  const menu=$('#agentRowMenu');if(!menu||!a)return;
  const wasOpen=state.agentMenuFor===a.id&&!menu.hidden;
  closeAgentRowMenu();
  if(wasOpen)return;
  const id=escapeHTML(a.id);
  if(catalogOwned(a.projectId)){
    const why=agentDeleteBlockReason(a);
    menu.innerHTML=`<button type="button" role="menuitem" data-agent-act="edit">Chỉnh sửa</button><button type="button" role="menuitem" data-agent-act="clone">Sao chép</button><button type="button" role="menuitem" data-agent-act="share">${a.shared?"Hủy chia sẻ":"Chia sẻ với các dự án khác"}</button><hr><button type="button" role="menuitem" class="danger" data-agent-act="delete" ${why?`disabled title="${why}"`:''}>删除</button>${why?`<small>${why}</small>`:''}`;
  }else{
    menu.innerHTML=`<button type="button" role="menuitem" data-agent-act="edit">Xem</button><button type="button" role="menuitem" data-agent-act="clone">Sao chép vào dự án này</button>`;
  }
  menu.dataset.agentId=a.id;state.agentMenuFor=a.id;
  menu.hidden=false;btn.setAttribute('aria-expanded','true');btn.closest('.agent-row')?.classList.add('menu-open');
  const r=btn.getBoundingClientRect(),h=menu.offsetHeight,w=menu.offsetWidth;
  let top=r.bottom+4;if(top+h>window.innerHeight-8)top=r.top-h-4;
  menu.style.top=`${Math.max(8,top)}px`;menu.style.left=`${Math.max(8,Math.min(r.right-w,window.innerWidth-w-8))}px`;
  menu.querySelectorAll('[data-agent-act]').forEach(item=>item.onclick=e=>{
    e.stopPropagation();if(item.disabled)return;
    const agent=state.data.agents.find(x=>x.id===menu.dataset.agentId);closeAgentRowMenu();if(!agent)return;
    const act=item.dataset.agentAct;
    if(act==='edit')openAgentWizard(agent);
    else if(act==='clone')cloneAgent(agent.id);
    else if(act==='share')toggleShare('agent',agent.id);
    else if(act==='delete')deleteAgent(agent.id);
  });
  if(!state.agentMenuBound){
    state.agentMenuBound=true;
    document.addEventListener('click',e=>{const m=$('#agentRowMenu');if(m&&!m.hidden&&!m.contains(e.target))closeAgentRowMenu()});
    document.addEventListener('keydown',e=>{if(e.key==='Escape')closeAgentRowMenu()});
    window.addEventListener('scroll',e=>{const m=$('#agentRowMenu');if(m&&!m.hidden&&!m.contains(e.target))closeAgentRowMenu()},true);
    window.addEventListener('resize',()=>closeAgentRowMenu());
  }
  menu.querySelector('button:not([disabled])')?.focus({preventScroll:true});
}
function closeAgentRowMenu(){
  const menu=$('#agentRowMenu');if(!menu)return;
  menu.hidden=true;state.agentMenuFor='';
  $$('#agentList [data-agent-more][aria-expanded="true"]').forEach(b=>{b.setAttribute('aria-expanded','false');b.closest('.agent-row')?.classList.remove('menu-open')});
}
const AGENT_TAB_INSET=10;
function syncTabIndicator(container){
  if(!container)return;
  let ind=container.querySelector(':scope > .agent-tab-ind');
  if(!ind){ind=document.createElement('span');ind.className='agent-tab-ind';ind.setAttribute('aria-hidden','true');container.appendChild(ind)}
  const tabs=[...container.querySelectorAll(':scope > .agent-tab')],active=tabs.find(t=>t.classList.contains('on'));
  tabs.forEach(t=>{t.setAttribute('aria-selected',t===active?'true':'false');t.tabIndex=t===active?0:-1});
  if(typeof ResizeObserver==='function'){
    state.agentTabObserver=state.agentTabObserver||new ResizeObserver(entries=>{const seen=new Set();entries.forEach(en=>{const c=en.target.closest('.agent-tabs');if(c&&!seen.has(c)){seen.add(c);syncTabIndicator(c)}})});
    [container,...tabs].forEach(el=>{if(!el._agentTabObserved){el._agentTabObserved=true;state.agentTabObserver.observe(el)}});
  }
  if(!active||!active.offsetWidth){ind.style.opacity='0';return}
  ind.style.opacity='1';
  ind.style.width=`${Math.max(0,active.offsetWidth-AGENT_TAB_INSET*2)}px`;
  ind.style.transform=`translateX(${active.offsetLeft+AGENT_TAB_INSET}px)`;
}
function bindAgentTabKeys(container){
  if(!container||container._agentTabKeys)return;
  container._agentTabKeys=true;
  container.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
    const tabs=[...container.querySelectorAll(':scope > .agent-tab')].filter(t=>!t.disabled&&t.offsetWidth);
    const i=tabs.indexOf(document.activeElement);if(i<0||!tabs.length)return;
    e.preventDefault();
    const next=e.key==='Home'?tabs[0]:e.key==='End'?tabs[tabs.length-1]:tabs[(i+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length];
    next.click();next.focus();
  });
}
function bindAgentModalInputs(){
  const f=$('#agentForm');if(!f)return;
  f.elements.name?.addEventListener('input',()=>{if(f.elements.name.value.trim())$('#agentNameError').hidden=true;syncAgentSlug()});
  f.elements.id?.addEventListener('input',()=>{state.agentIdAuto=false;$('#agentIdError').hidden=true;syncAgentSlug()});
  $('#agentIdEdit')?.addEventListener('click',()=>{showAgentIdField('');f.elements.id.focus()});
  f.addEventListener('invalid',e=>{if(state.agentModalMode==='edit'&&e.target.closest('[data-agent-pane="identity"]')&&state.agentTab!=='identity'){setAgentTab('identity');setTimeout(()=>e.target.reportValidity(),0)}},true);
  $$('#agentsView .agent-tabs, #agentModal .agent-tabs').forEach(bindAgentTabKeys);
}
function syncAgentTabIndicators(){$$('#agentsView .agent-tabs, #agentModal .agent-tabs').forEach(syncTabIndicator)}
if(typeof document!=='undefined'&&document.fonts?.ready)document.fonts.ready.then(()=>syncAgentTabIndicators()).catch(()=>{});
function pickerHTML(items,selected,prefix){return `<input class="input picker-filter" data-picker-filter="${prefix}" placeholder="筛选名称或说明…">${(items||[]).map(x=>`<label class="asset-check"><input type="checkbox" name="${prefix}" value="${x.id}" ${(selected||[]).includes(x.id)?'checked':''}><span>${escapeHTML(x.name)}<small>${escapeHTML(x.description||x.id)}</small></span></label>`).join('')||"<span class=\"type-label\">Không có tài sản. Trước tiên hãy thêm chúng vào trang nội dung tương ứng</span>"}`}
function bindPickerFilters(root){(root||document).querySelectorAll('[data-picker-filter]').forEach(input=>input.oninput=()=>{const q=input.value.trim().toLowerCase();input.parentElement.querySelectorAll('.asset-check').forEach(row=>row.hidden=!!q&&!row.textContent.toLowerCase().includes(q))})}
function executorOptions(selected){
  const executors=state.data.executors||[];
  const items=executors.filter(executor=>executorConfigured(executor.id));
  const inheritedLabel=selected||items.length?"Thực hiện theo mặc định của người chịu trách nhiệm":
    executorModelCatalogRequest?"Đang kiểm tra cấu hình…":"Không có trình thực thi khả dụng";
  const inherited=`<option value="" ${selected?'':'selected'}>${inheritedLabel}</option>`;
  const saved=executors.find(executor=>executor.id===selected);
  const savedName=saved?saved.name||selected:`Người thừa kế kế thừa ${selected}`;
  const reason=executorModelCatalogRequest?'检查配置中':executorModelCatalogs()[selected]?.runnerDisabled?'执行机器未启用':"Chưa cấu hình";
  const unavailable=selected&&!items.some(executor=>executor.id===selected)
    ?`<option value="${escapeHTML(selected)}" selected disabled>${escapeHTML(savedName)}（${reason}）</option>`:'';
  return inherited+unavailable+items.map(executor=>`<option value="${escapeHTML(executor.id)}" ${executor.id===selected?'selected':''} data-i18n-skip>${escapeHTML(executor.name||executor.id)}</option>`).join('');
}
function paintExecutorSelect(select,selected,readOnly=false){
  select.innerHTML=executorOptions(selected);
  const loading=!!executorModelCatalogRequest;
  const hasConfigured=[...select.options].some(option=>option.value&&!option.disabled);
  select.disabled=loading||readOnly||(!selected&&!hasConfigured);
  const status=document.getElementById(select.getAttribute('aria-describedby'));
  if(status){
    status.hidden=loading||hasConfigured;
    status.textContent=selected?"Không có trình thực thi khả dụng":'运行时跟随责任人默认执行器';
  }
}
function storedAgentExecutorId(agent){
  return agent?.executorId||(agent?.model||agent?.effort?'codebuddy':'');
}
const AGENT_CUSTOM_MODEL='__custom__';
let executorModelCatalogUser, executorModelCatalogRequest, agentModelRevision=0;
// A project SOP runs on the user's project default machine, so the catalog is
// scoped to the signed-in user and the current project. A role bound to a
// machine is checked against that machine instead.
function executorModelCatalogRunner(){
  const open=state.agentModalOpening||(typeof document!=='undefined'&&document.getElementById('agentModal')?.classList.contains('open'));
  return open&&state.projectFilter?state.agentExecutionRunnerId||'':'';
}
function executorModelCatalogKey(){
  const user=state.currentUser?.id;
  return user==null?user:`${user}\n${state.projectFilter||''}\n${executorModelCatalogRunner()}`;
}
function executorModelCatalogs(){
  return executorModelCatalogUser===executorModelCatalogKey()?(window.AgentFlowExecutorModels||{}):{};
}
function executorConfigured(id){
  return !executorModelCatalogRequest&&executorModelCatalogs()[id]?.configured===true;
}
function loadExecutorModelCatalogs(){
  const user=executorModelCatalogKey(),project=state.projectFilter||'',runner=executorModelCatalogRunner();
  if(executorModelCatalogRequest&&executorModelCatalogRequest.user===user)return executorModelCatalogRequest.pending;
  if(executorModelCatalogUser!==user)window.AgentFlowExecutorModels=null;
  executorModelCatalogUser=user;
  const request={user};
  const query=new URLSearchParams();
  if(project)query.set('projectId',project);
  if(runner)query.set('runnerId',runner);
  request.pending=api(`/api/executor-models${query.size?`?${query}`:''}`,{silent:true}).catch(()=>null).then(data=>{
    if(executorModelCatalogRequest===request&&executorModelCatalogKey()===user){
      window.AgentFlowExecutorModels=data;
    }
  }).finally(()=>{
    if(executorModelCatalogRequest===request)executorModelCatalogRequest=null;
  });
  executorModelCatalogRequest=request;
  return request.pending;
}
function agentModelAPI(){return window.AgentFlowAssistantModels}
function currentAgentExecutorId(){return $('#agentForm')?.elements?.executorId?.value||''}
function agentModelItems(executorId,current){
  const cat=executorModelCatalogs()[executorId]||{},items=(cat.models||[]).filter(item=>item.id!=='default');
  if(current&&current!=='default'&&current!==AGENT_CUSTOM_MODEL&&!items.some(m=>m.id===current))items.push({id:current,name:`${current}(mẫu cũ)`,family:'other'});
  if(cat.customModel)items.push({id:AGENT_CUSTOM_MODEL,name:"Nhập ID mẫu máy theo cách thủ công…",icon:false});
  return items;
}
function agentEffortItems(executorId){
  const cat=executorModelCatalogs()[executorId]||{};
  const choice=$('#agentModelPicker [name="modelChoice"]')?.value,model=choice===AGENT_CUSTOM_MODEL?$('#agentModelCustomField input[name="model"]')?.value:choice;
  const selected=(cat.models||[]).find(item=>item.id===model),efforts=Array.isArray(selected?.efforts)?selected.efforts:(cat.efforts||[]);
  return [{id:'',name:globalThis.lfT?.("Mặc định",'Default')||"Mặc định",icon:false}].concat(efforts.map(e=>({id:e.value,name:e.label,icon:false})));
}
function paintAgentPicker(pickerId,item){
  const picker=$(pickerId);if(!picker)return;
  const toggle=picker.querySelector('[data-model-toggle]');
  agentModelAPI()?.paintItem?.(toggle,item);
  toggle?.querySelector('.ai-model-icon')?.toggleAttribute('hidden',!item||item.icon===false);
  // Only a clipped label needs the hover hint.
  const label=toggle?.querySelector('[data-model-label]');
  if(toggle&&label&&label.scrollWidth<=label.clientWidth){toggle.removeAttribute('title');toggle.removeAttribute('data-hui-title')}
}
function renderAgentModelPicker(){
  const picker=$('#agentModelPicker');if(!picker)return;
  const current=picker.querySelector('[name="modelChoice"]').value;
  const items=agentModelItems(currentAgentExecutorId(),current);
  const menu=picker.querySelector('.ai-model-menu');
  agentModelAPI()?.renderOptions?.(menu,items,current,id=>{
    picker.querySelector('[name="modelChoice"]').value=id;
    syncAgentModelCustomField();
    paintAgentPicker('#agentModelPicker',items.find(x=>x.id===id));
    renderAgentEffortPicker(id!==current);
    menu.hidden=true;picker.querySelector('[data-model-toggle]').setAttribute('aria-expanded','false');
  });
  syncAgentModelCustomField();
  paintAgentPicker('#agentModelPicker',items.find(x=>x.id===current));
}
function syncAgentModelCustomField(){
  const picker=$('#agentModelPicker'),field=$('#agentModelCustomField');
  if(!picker||!field)return;
  field.hidden=picker.querySelector('[name="modelChoice"]').value!==AGENT_CUSTOM_MODEL;
}
function renderAgentEffortPicker(modelChanged=false){
  const picker=$('#agentEffortPicker');if(!picker)return;
  const items=agentEffortItems(currentAgentExecutorId());
  const field=picker.querySelector('[name="effort"]');
  if(modelChanged&&executorModelCatalogs()[currentAgentExecutorId()]&&!items.some(item=>item.id===field.value))field.value='';
  const current=field.value;
  const menu=picker.querySelector('.ai-model-menu');
  agentModelAPI()?.renderOptions?.(menu,items,current,id=>{
    picker.querySelector('[name="effort"]').value=id;
    paintAgentPicker('#agentEffortPicker',items.find(x=>x.id===id));
    menu.hidden=true;picker.querySelector('[data-model-toggle]').setAttribute('aria-expanded','false');
  });
  paintAgentPicker('#agentEffortPicker',items.find(x=>x.id===current)||{id:current,name:current,icon:false});
}
function applyAgentModelUI(executorId,model,effort,pickFirst=false){
  const picker=$('#agentModelPicker'),effortPicker=$('#agentEffortPicker');if(!picker||!effortPicker)return;
  const editable=executorConfigured(executorId);
  for(const control of [picker,effortPicker]){
    const toggle=control.querySelector('[data-model-toggle]');
    if(!toggle)continue;
    toggle.disabled=!editable;
    if(!editable){
      control.querySelector('.ai-model-menu').hidden=true;
      toggle.setAttribute('aria-expanded','false');
    }
  }
  const cat=executorModelCatalogs()[executorId]||{};
  let choice=executorId?(model||(pickFirst&&editable?(cat.models||[]).find(item=>item.id!=='default')?.id:'')||''):'';
  if(editable&&choice&&choice!=='default'&&!(cat.models||[]).some(m=>m.id===choice)&&cat.customModel)choice=AGENT_CUSTOM_MODEL;
  picker.querySelector('[name="modelChoice"]').value=choice;
  const customInput=$('#agentModelCustomField')?.querySelector('input[name="model"]');
  if(customInput&&choice===AGENT_CUSTOM_MODEL)customInput.value=model||'';
  renderAgentModelPicker();
  effortPicker.querySelector('[name="effort"]').value=executorId?effort||'':'';
  renderAgentEffortPicker();
}
function bindAgentPicker(pickerId,render){
  const picker=$(pickerId);if(!picker||picker.dataset.bound)return;
  picker.dataset.bound='1';
  picker.querySelector('[data-model-toggle]').onclick=e=>{
    e.stopPropagation();
    const menu=picker.querySelector('.ai-model-menu'),toggle=picker.querySelector('[data-model-toggle]');
    const open=menu.hidden;menu.hidden=!open;
    toggle.setAttribute('aria-expanded',open?'true':'false');
    if(open){render();placeAgentPickerMenu(toggle,menu);toggle.removeAttribute('title');toggle.removeAttribute('data-hui-title')}
  };
}
// The wizard body (.as-main) scrolls and clips its children, so the menu opens
// toward whichever side of the trigger has more room and never grows past it.
function placeAgentPickerMenu(toggle,menu){
  const box=toggle.closest('.as-main')?.getBoundingClientRect(),at=toggle.getBoundingClientRect();
  if(!box)return;
  const gap=6,margin=8;
  const above=at.top-box.top-gap-margin,below=box.bottom-at.bottom-gap-margin;
  const down=below>=above;
  menu.style.setProperty('top',down?`calc(100% + ${gap}px)`:'auto','important');
  menu.style.setProperty('bottom',down?'auto':`calc(100% + ${gap}px)`,'important');
  menu.style.setProperty('max-height',`${Math.max(120,Math.min(320,Math.floor(down?below:above)))}px`,'important');
}
function agentEffectiveModel(f){
  const choice=f?.elements?.modelChoice?.value;
  if(choice==null)return (f?.elements?.model?.value||'').trim();
  return choice===AGENT_CUSTOM_MODEL?(f?.elements?.model?.value||'').trim():choice;
}
function selectAgent(a,rerender=true){
  a=window.lfLocalizeDefinition?.(a)||a;
  state.selectedAgent=a.id;state.agentDraft=null;
  const f=$('#agentForm');
  ['id','name','description'].forEach(k=>{if(f.elements[k])f.elements[k].value=a[k]||''});
  if(f.elements.shared)f.elements.shared.checked=!!a.shared;
  const runnerSelect=f.elements.executionRunnerId;
  state.agentExecutionRunnerId='';
  if(runnerSelect){
    const projectId=catalogGeneric(state.workflow)?'':a.projectId||'';
    runnerSelect.closest('label').hidden=!projectId;
    runnerSelect.disabled=agentWizardForeign(a);
    if(projectId)state.agentExecutionRunnerId=a.executionRunnerId||'';
    void loadProjectRunnerOptions(runnerSelect,projectId,a.executionRunnerId||'',lfT('不指定（使用项目或个人默认机器）','Not set (project or personal default machine)'));
    $('#agentExecutionRunnerHint').textContent=lfT('可选用本项目共享的机器，CLI 只能选这台机器已启用的。LOOP 步骤和需求上指定的机器优先于这里。','Choose a machine shared with this project; only CLIs enabled on it are available. A machine set on the LOOP step or the requirement takes precedence.');
    runnerSelect.onchange=()=>{
      state.agentExecutionRunnerId=runnerSelect.value;
      const executor=f.elements.executorId;
      const revision=++agentModelRevision;
      // Start the request first so the CLI picker stays disabled while it loads.
      const pending=loadExecutorModelCatalogs();
      if(executor)paintExecutorSelect(executor,executor.value||'');
      pending.then(()=>{
        if(revision!==agentModelRevision)return;
        const current=executor?.value||'';
        if(executor)paintExecutorSelect(executor,current);
        applyAgentModelUI(current,agentEffectiveModel(f),f.elements.effort?.value||'');
      });
    };
  }
  const prefs=state.data.assistantDefaults;
  const preferredId=prefs?.executor==='claude-code'?'claude':prefs?.executor;
  const selectedId=storedAgentExecutorId(a)||(!a.id?preferredId:'')||'';
  const executor=f.elements.executorId;
  const modelRevision=++agentModelRevision;
  const modelUser=state.currentUser?.id;
  const refreshModels=loadExecutorModelCatalogs();
  if(executor)paintExecutorSelect(executor,selectedId);
  const personalModel=!a.id&&preferredId===selectedId&&!a.model?prefs?.model:'';
  const model=a.model||personalModel||'';
  const effort=a.effort||(personalModel?prefs.effort:'');
  applyAgentModelUI(selectedId,model,effort);
  refreshModels.then(()=>{
    if(modelRevision!==agentModelRevision||modelUser!==state.currentUser?.id)return;
    const id=a.id||executorConfigured(selectedId)?selectedId:'';
    if(executor)paintExecutorSelect(executor,id);
    applyAgentModelUI(id,model,effort,!a.id);
    if(state.agentModalMode==='create'&&state.agentCreateStep===3)renderAgentCreateReview();
  });
  if(f.elements.id)f.elements.id.readOnly=!!a.id;
  renderAgentPresets();renderAgentTaskBook(a);renderAgentGovernance(a);renderAgentAssetsPanel(a);renderAgentSummary();
  $('#agentVersion').textContent=`v${a.version||1}`;
  const idShow=$('#agentIdShow');if(idShow)idShow.value=a.id||'';
  const name=agentDisplayName(a);
  $('#agentWizardTitle').textContent=agentWizardForeign(a)?lfT(`查看 ${name}`,`View ${name}`):(a.id?lfT(`编辑 ${name}`,`Edit ${name}`):lfT("Vai trò mới",'New role'));
  syncAgentOwnershipUI(a);
  if(rerender)renderAgents();
}
function roleSharingImpact(role){
  const skills=(state.data?.skills||[]).filter(skill=>skill.projectId===role.projectId&&(role.skills||[]).includes(skill.id));
  const sharing=skills.filter(skill=>!skill.shared).map(skill=>skill.name||skill.id).join(lfT('、',', ',', '));
  const shared=skills.filter(skill=>skill.shared).map(skill=>skill.name||skill.id).join(lfT('、',', ',', '));
  const scope=lfT('其他项目可在共享角色中选用此角色。随角色共享的技能将装入平台上所有用户的对话和定时任务，包括其他项目和未选项目的对话。', 'Other projects can select this role. Sharing its skills loads them for conversations and scheduled tasks across the platform, including other projects and conversations without a project.');
  const skillsToShare=sharing?lfT(`将同时共享的技能：${sharing}。`,`Skills this will share: ${sharing}.`,`Kỹ năng sẽ được chia sẻ cùng: ${sharing}.`):lfT('没有新增的随角色共享技能。','There are no additional skills to share.');
  const existing=shared?lfT(`已共享的绑定技能：${shared}。`,`Already shared skills: ${shared}.`,`Kỹ năng đã gắn và đã chia sẻ: ${shared}.`):'';
  const unshare=lfT('撤回角色后，其他项目将不能再选用它。请检查已引用它的流程。已共享的技能仍由能力资产中的共享状态控制，技能更新影响后续载入。','Unsharing removes the role from other projects’ choices. Review workflows already using it. Shared skills follow the sharing setting in Capability assets, and updates apply the next time they load.');
  return {sharing,description:[scope,skillsToShare,existing,unshare].filter(Boolean).join(' '),unshare};
}
function confirmRoleSharing(next,previous){
  const impact=roleSharingImpact(next),wasShared=!!previous?.shared;
  if(wasShared===next.shared&&(!next.shared||!impact.sharing))return true;
  return afConfirm({
    title:next.shared?lfT("Chia sẻ vai trò",'Share role'):lfT('撤回共享角色','Unshare role'),
    message:next.shared?impact.description:impact.unshare,
    confirmText:next.shared?lfT("Chia sẻ",'Share'):lfT("Hủy chia sẻ",'Unshare')
  });
}
function syncAgentOwnershipUI(a){
  const generic=catalogGeneric(state.workflow);
  const foreign=agentWizardForeign(a);
  const save=$('#agentSave'),cloneBtn=$('#agentClone');
  if(save)save.hidden=foreign;
  if(cloneBtn)cloneBtn.hidden=generic||!foreign;
  const share=$('#agentForm')?.elements?.shared;
  if(share){
    share.disabled=foreign;
    const form=share.form,label=share.closest('label')?.querySelector('small');
    const refresh=()=>{
      if(label)label.textContent=roleSharingImpact({...a,skills:[...form.querySelectorAll('input[name="skills"]:checked')].map(input=>input.value)}).description;
    };
    if(form.roleSharingListener)form.removeEventListener('change',form.roleSharingListener);
    form.roleSharingListener=event=>{if(event.target.name==='skills')refresh()};
    form.addEventListener('change',form.roleSharingListener);
    refresh();
  }
}
// 「选起点」模板：项目里直接创建，不需要平台先建共享角色再复制。
const agentPresets=[{id:'developer',name:"Lập trình",title:"Kỹ sư phần mềm",desc:"Triển khai các thay đổi mã, xác minh và phân phối từ bản tóm tắt nhiệm vụ",prompt:"Bạn là kỹ sư phần mềm sản xuất. Trước tiên hãy đọc các quy tắc, đầu vào nhiệm vụ, các sản phẩm đầu ra ngược dòng được cố định và nguồn có liên quan; thực hiện những thay đổi tối thiểu nhưng đầy đủ; chạy bản dựng, tìm lỗi mã nguồn và kiểm tra; gửi bằng chứng thực tế cho mỗi hợp đồng tạo tác của bước. Không bao giờ thay thế các bản tự báo cáo bằng các sản phẩm đầu ra trên đĩa và mã thoát lệnh."},{id:'reviewer',name:"Đánh giá độc lập",title:"Người đánh giá mã độc lập",desc:"Kiểm tra độc lập tính chính xác, bảo mật, tính tương thích và rủi ro hồi quy",prompt:"Bạn là người đánh giá độc lập, không phải người thực hiện. Đánh giá dựa trên sự khác biệt về mã, các sản phẩm đầu ra ngược dòng và bằng chứng xác minh thực tế; chặn nhà nước, rủi ro và phán quyết rõ ràng. Mọi vấn đề phải bao gồm tệp cụ thể, lý do và cách khắc phục có thể thực hiện được."},{id:'tester',name:"Kiểm nghiệm độc lập",title:"Kỹ sư kiểm nghiệm độc lập",desc:"Bao gồm các đường dẫn hạnh phúc, cạnh, lỗi và hồi quy",prompt:"Bạn là kỹ sư kiểm tra độc lập. Thiết kế các trường hợp đường dẫn hạnh phúc, cạnh, lỗi và hồi quy từ các tiêu chí yêu cầu và chấp nhận; chạy thử nghiệm thực tế và ghi lại các lệnh, kết quả, mức độ bao phủ và bằng chứng dọn dẹp dữ liệu."},{id:'coordinator',name:"Điều phối bàn giao",title:"Điều phối viên bàn giao",desc:"Kiểm tra PR, Checkers, Pipeline, Chấp nhận và Bằng chứng kết thúc",prompt:"Bạn là Điều phối viên bàn giao. Chỉ bàn giao trước dựa trên trạng thái bên ngoài có thể xác minh được và đóng băng các sản phẩm đầu ra, đảm bảo bằng chứng PR, Người kiểm tra, Quy trình, Chấp nhận và Đóng cửa là đầy đủ; dừng lại và báo cáo khi thiếu bất kỳ thông tin quan trọng nào."}];
const englishAgentPresets = {
  developer: {
    name: 'Implementation',
    title: 'Software engineer',
    desc: 'Implements code changes, verification, and deliverables from the task brief',
    prompt: 'Work as the implementation engineer. Read the project rules, task brief, upstream deliverables, and relevant source. Make the smallest complete change. Run the build, static checks, and tests. Submit the required artifacts and preserve command exit codes as evidence.',
  },
  reviewer: {
    name: 'Independent review',
    title: 'Independent code reviewer',
    desc: 'Independently checks correctness, security, compatibility, and regression risk',
    prompt: 'Review the diff, upstream deliverables, and verification evidence independently. Explain blockers, risks, and your conclusion. For each issue, identify the file, the cause, and a specific fix.',
  },
  tester: {
    name: 'Independent testing',
    title: 'Independent test engineer',
    desc: 'Covers happy, edge, error, and regression paths',
    prompt: 'Design happy-path, boundary, error, and regression cases based on the requirements and acceptance criteria. Run the tests and record the commands, results, coverage, and test data cleanup.',
  },
  coordinator: {
    name: 'Delivery coordination',
    title: 'Delivery coordinator',
    desc: 'Checks the pull request, CI checks, pipeline, acceptance, and closure evidence',
    prompt: 'Use verified external status and frozen deliverables to coordinate delivery. Verify the pull request, CI checks, pipeline, acceptance results, and closure evidence. Report any missing facts before advancing.',
  },
};
function agentPresetCopy(preset){
  if(!preset)return preset;
  const copy=englishAgentPresets[preset.id];
  return {
    ...preset,
    name:lfT(preset.name,copy.name),
    title:lfT(preset.title,copy.title),
    desc:lfT(preset.desc,copy.desc),
    prompt:lfT(preset.prompt,copy.prompt),
  };
}
const AGENT_TABS=['identity','task','gov','assets'];
function setAgentModalMode(mode){
  state.agentModalMode=mode==='create'?'create':'edit';
  const f=$('#agentForm');if(f)f.dataset.agentMode=state.agentModalMode;
}
function closeAgentWizard(){
  $('#agentModal').classList.remove('open');
  if(agentRouteId())history.replaceState(null,'','#/agents');
}
function openAgentWizard(agent=null,initialStep=1,{loaded=false}={}){
  const open=a=>{
    const presetHost=$('#agentPresetHost');if(presetHost)presetHost.dataset.ready='';
    setAgentModalMode(a?.id?'edit':'create');
    if(state.agentModalMode==='create'){state.agentCreatePreset='blank';state.agentIdAuto=true;state.agentIdSuffix=agentSlugSuffix()}
    const preference=state.data.assistantDefaults||{};
    const executorId=preference.executor==='claude-code'?'claude':preference.executor;
    state.agentModalOpening=true;
    try{selectAgent(a||{id:'',name:'',version:1,projectId:state.projectFilter||'',shared:false,description:'',prompt:'',executorId,model:preference.model,effort:preference.effort,rules:[],skills:[],mcpServers:[],hooks:[],loop:{enabled:false,maxIterations:3,onExhausted:'fail'},interventions:[],artifactOutputs:[],verification:[]},false)}
    finally{state.agentModalOpening=false}
    resetAgentIdentityErrors();
    if(state.agentModalMode==='create'){syncAgentSlug();setAgentCreateStep(1)}
    else setAgentTab(AGENT_TABS[Math.max(1,Math.min(4,Number(initialStep)||1))-1]);
    $('#agentModal').classList.add('open');
    syncAgentTabIndicators();requestAnimationFrame(()=>syncAgentTabIndicators());
    if(catalogGeneric(state.workflow))loadMCPMarket().then(()=>{const current=workflowAgent(state.selectedAgent)||state.agentDraft||a;if(current){renderAgentAssetsPanel(current);renderAgentSummary()}});
  };
  if(agent?.id && !agent.prompt && !loaded && !catalogGeneric(state.workflow)){
    api(`/api/agents/${encodeURIComponent(agent.id)}`).then(full=>{const i=state.data.agents.findIndex(x=>x.id===full.id);if(i>=0)state.data.agents[i]=full;open(full)}).catch(e=>{toast(e.message,'err');open(agent)});
    return;
  }
  open(agent);
}
function agentSlugSuffix(){return Math.random().toString(36).slice(2,6).padEnd(4,'0')}
function agentSlugFromName(name,suffix){
  const base=String(name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,32).replace(/-+$/,'')||'role';
  return `${base}-${suffix||agentSlugSuffix()}`;
}
function agentIdTaken(id){
  const key=String(id||'').trim();
  return !!key&&[...(state.data?.agents||[]),...(state.genericTemplateAgents||[])].some(a=>a.id===key);
}
function syncAgentSlug(){
  const f=$('#agentForm');if(!f||state.agentModalMode!=='create')return;
  if(state.agentIdAuto){
    let id=agentSlugFromName(f.elements.name.value,state.agentIdSuffix);
    for(let i=0;i<20&&agentIdTaken(id);i++){state.agentIdSuffix=agentSlugSuffix();id=agentSlugFromName(f.elements.name.value,state.agentIdSuffix)}
    f.elements.id.value=id;
  }
  const preview=$('#agentIdPreview');if(preview)preview.textContent=f.elements.id.value.trim()||'—';
}
function showAgentIdField(message){
  const line=$('#agentIdLine'),field=$('#agentIdField'),err=$('#agentIdError');
  if(line)line.hidden=true;
  if(field)field.hidden=false;
  if(err){err.textContent=message||'';err.hidden=!message}
}
function resetAgentIdentityErrors(){
  const create=state.agentModalMode==='create';
  const line=$('#agentIdLine'),field=$('#agentIdField');
  if(line)line.hidden=!create;
  if(field)field.hidden=true;
  ['#agentNameError','#agentIdError'].forEach(sel=>{const el=$(sel);if(el)el.hidden=true});
}
function applyAgentPreset(id){
  const f=$('#agentForm');if(!f)return;
  const prev=agentPresetCopy(agentPresets.find(x=>x.id===state.agentCreatePreset)),p=agentPresetCopy(agentPresets.find(x=>x.id===id));
  if(id!=='blank'&&!p)return;
  const fill=(key,next,old)=>{const el=f.elements[key];if(el&&(p||!el.value||el.value===old))el.value=next};
  fill('name',p?.title||'',prev?.title);fill('description',p?.desc||'',prev?.desc);const draft=state.agentDraft;if(draft&&(p||!draft.prompt||draft.prompt===prev?.prompt)){draft.prompt=p?.prompt||'';renderAgentTaskBook(draft)}
  state.agentCreatePreset=id;
  $$('[data-agent-preset]').forEach(b=>{const on=b.dataset.agentPreset===id;b.classList.toggle('active',on);b.setAttribute('aria-pressed',on?'true':'false')});
  if(f.elements.name.value.trim())$('#agentNameError')&&($('#agentNameError').hidden=true);
  syncAgentSlug();renderAgentSummary();
  if(p)toast(lfT(`Đã áp dụng “${p.name}"Mẫu, bạn có thể lưu trực tiếp hoặc tiếp tục điều chỉnh.`,`Applied the ${p.name} template. You can save it or make changes.`));
}
function showAgentPane(name){
  $('#agentForm')?.querySelectorAll('.wizard-pane').forEach(p=>p.classList.toggle('active',p.dataset.agentPane===name));
  const main=$('#agentForm .as-main');if(main)main.scrollTop=0;
}
function setAgentTab(tab){
  if(!AGENT_TABS.includes(tab))tab='identity';
  state.agentTab=tab;
  state.agentWizardStep=AGENT_TABS.indexOf(tab)+1;
  showAgentPane(tab);
  $$('[data-wizard-steps="agent"] [data-agent-tab]').forEach(b=>b.classList.toggle('on',b.dataset.agentTab===tab));
  if(tab==='gov'&&!$('#agentGovPanel')?.children.length&&state.selectedAgent)renderAgentGovernance(agentWizardSubject());
  syncAgentModalChrome();
  syncTabIndicator($('#agentForm [data-wizard-steps="agent"]'));
}
function validateAgentCreateIdentity(){
  const f=$('#agentForm'),name=f.elements.name.value.trim(),id=f.elements.id.value.trim();
  if(!name){const err=$('#agentNameError');if(err)err.hidden=false;f.elements.name.focus();return false}
  if(!id){showAgentIdField("ID không được để trống");f.elements.id.focus();return false}
  if(agentIdTaken(id)){showAgentIdField("Logo đã tồn tại, vui lòng thay đổi nó.");f.elements.id.focus();return false}
  const idProblem=resourceIdProblem(id);if(idProblem){showAgentIdField(idProblem);f.elements.id.focus();return false}
  return true;
}
function setAgentCreateStep(step){
  let n=Math.max(1,Math.min(3,Number(step)||1));
  if(n===3&&!validateAgentCreateIdentity())n=2;
  state.agentCreateStep=n;
  showAgentPane(n===1?'create-template':n===2?'identity':'create-review');
  $$('[data-wizard-steps="agent-create"] [data-create-step]').forEach(b=>{
    const k=Number(b.dataset.createStep);
    b.classList.toggle('on',k===n);b.classList.toggle('done',k<n);b.disabled=k>n+1;
    const num=b.querySelector('.agent-tab-num');if(num)num.textContent=k<n?'✓':String(k);
  });
  if(n===3)renderAgentCreateReview();
  syncAgentModalChrome();
  syncTabIndicator($('#agentForm [data-wizard-steps="agent-create"]'));
}
function setAgentWizardStep(step){
  if(state.agentModalMode==='create')return setAgentCreateStep(step);
  setAgentTab(AGENT_TABS[Math.max(1,Math.min(4,Number(step)||1))-1]);
}
function renderAgentCreateReview(){
  const host=$('#agentCreateReview'),f=$('#agentForm');if(!host||!f)return;
  const preset=agentPresetCopy(agentPresets.find(x=>x.id===state.agentCreatePreset));
  const executor=f.elements.executorId;
  const cli=executor?.value?(executor.selectedOptions[0]?.textContent||executor.value):"Thực hiện theo mặc định của người chịu trách nhiệm";
  const effort=(f.elements.effort?.value||'').trim();
  const rows=[["Tên",f.elements.name.value.trim()],["Mã số",f.elements.id.value.trim()],["điểm bắt đầu",preset?.name||"trống"],["CLI · Model",`${cli} · ${agentEffectiveModel(f)||"Chưa chọn model"}${effort?` · ${effort}`:''}`],["Trách nhiệm",f.elements.description.value.trim()||"Chưa điền trách nhiệm"]];
  host.innerHTML=rows.map(([k,v])=>`<div><dt>${k}</dt><dd>${escapeHTML(v)}</dd></div>`).join('');
}
function syncAgentModalChrome(){
  const create=state.agentModalMode==='create',step=state.agentCreateStep||1;
  const save=$('#agentSave'),next=$('#agentNext'),prev=$('#agentPrev');
  const foreign=agentWizardForeign(agentWizardSubject());
  if(save){save.hidden=create||foreign;save.textContent="Lưu"}
  const cloneBtn=$('#agentClone');
  if(cloneBtn)cloneBtn.hidden=catalogGeneric(state.workflow)||!foreign;
  if(next){next.hidden=!create;next.textContent=step===3?"Tạo":"Tiếp theo"}
  if(prev){prev.hidden=!create||step===1;prev.disabled=false}
  const hint=$('#agentStepHint');if(hint)hint.textContent=create?lfT(`cố gắng ${step} bước, tổng cộng 3 bước`,`Step ${step} of 3`):'';
  renderAgentSummary();
}
function agentWizardNext(){
  if(state.agentModalMode!=='create')return;
  if(state.agentCreateStep<3)return setAgentCreateStep(state.agentCreateStep+1);
  if(!validateAgentCreateIdentity())return setAgentCreateStep(2);
  persistAgent($('#agentForm'));
}
function agentWizardPrev(){if(state.agentModalMode==='create')setAgentCreateStep(state.agentCreateStep-1)}
function showCreatedAgent(a){
  setAgentModalMode('edit');
  const presetHost=$('#agentPresetHost');if(presetHost)presetHost.dataset.ready='';
  selectAgent(a,false);
  resetAgentIdentityErrors();
  setAgentTab('task');
  syncAgentTabIndicators();
}
function saveAgent(e){
  e.preventDefault();
  if(state.agentModalMode==='create')return agentWizardNext();
  return persistAgent(e.currentTarget);
}
async function persistAgent(f){
  const creating=state.agentModalMode==='create';
  const executorId=currentAgentExecutorId();
  const changedExecutor=executorId!==storedAgentExecutorId(agentWizardSubject());
  const changedRunner=(f.elements.executionRunnerId?.value||'')!==(agentWizardSubject()?.executionRunnerId||'');
  // Runs use the responsible user's credentials, so moving an existing CLI to
  // another machine only needs that machine to enable it.
  const runnerDisabled=executorModelCatalogs()[executorId]?.runnerDisabled===true;
  const blocked=creating||changedExecutor?!executorConfigured(executorId):changedRunner&&(!!executorModelCatalogRequest||runnerDisabled);
  if(executorId&&blocked){
    toast(executorModelCatalogRequest?"Đang kiểm tra cấu hình trình thực thi, vui lòng thử lại sau":
      runnerDisabled?'所选执行机器未启用这个 CLI，请改选 CLI 或执行机器':"Vui lòng chọn trình thực thi đã được cấu hình",'err');
    if(creating)setAgentCreateStep(2);
    else setAgentTab('identity');
    return null;
  }
  const model=agentEffectiveModel(f);
  if(executorId&&(creating||changedExecutor||f.elements.modelChoice?.value===AGENT_CUSTOM_MODEL)&&(!model||model==='default')){
    toast("Vui lòng chọn model hoặc điền ID model",'err');
    if(creating)setAgentCreateStep(2);
    else setAgentTab('identity');
    return null;
  }
  if(state.agentSaving)return null;
  state.agentSaving=true;
  try{return await persistAgentRequest(f,creating)}finally{state.agentSaving=false}
}
// MR gates are checked by the platform and carry no commands; every other
// gate is saved as a command gate and dropped while it has no command.
function agentGatesForSave(gates){return (gates||[]).map((gate,i)=>{const base={id:gate.id||`gate-${i+1}`,name:gate.name||`Cổng ${i+1}`,stage:'after_execution',required:true,onFailure:['loop','reject','fail','human'].includes(gate.onFailure)?gate.onFailure:'loop'};return gate.mode==='mr'?{...base,mode:'mr'}:{...base,mode:'command',commands:(gate.commands||[]).map(c=>String(c||'').trim()).filter(Boolean),executionScope:gate.executionScope==='repositories'?'repositories':'run'}}).filter(g=>g.mode==='mr'||g.commands.length)}
async function persistAgentRequest(f,creating){const existing=state.data.agents.find(a=>a.id===f.elements.id.value);if(!catalogGeneric(state.workflow)&&existing&&catalogForeign(existing.projectId))return toast("Đây là Vai trò được chia sẻ từ một dự án khác. Sao chép nó vào dự án này trước khi chỉnh sửa");if(!catalogGeneric(state.workflow)&&agentPlatformLocked(existing))return toast('这是平台角色，只有平台管理员可以修改，请先复制到本项目再改');const checked=name=>[...f.querySelectorAll(`input[name="${name}"]:checked`)].map(x=>x.value);const draft=readAgentDraft(f);const artifacts=draft.artifactOutputs.map((x,i)=>({name:x.name||`artifact-${i+1}`,path:String(x.path||'').trim()||'result.md',mediaType:inferArtifactOutputMediaType(x.path,x.mediaType),required:!!x.required})),verification=agentGatesForSave(draft.verification),hooks=(draft.hooks||[]).map((h,i)=>({id:String(h.id||`hook-${i+1}`).trim(),name:String(h.name||`Hook ${i+1}`).trim(),event:h.event||'PreToolUse',matcher:String(h.matcher||'').trim(),language:h.language==='python'?'python':'shell',script:String(h.script||'').trim(),timeoutSec:Number(h.timeoutSec)||10,executionScope:h.executionScope==='repositories'?'repositories':'run'})).filter(h=>h.script),interventions=[];if(f.elements.interventionAfter?.checked)interventions.push({id:'human-review',name:"Đánh giá kết quả trên người",stage:'after_execution',required:true});if(f.elements.interventionPublish?.checked)interventions.push({id:'publish-approval',name:"Phê duyệt phát hành hiện vật",stage:'before_publish',required:true});const a={id:f.elements.id.value.trim(),name:f.elements.name.value.trim(),version:(existing?.version||0)+1,projectId:existing?(existing.projectId||state.projectFilter||''):(state.projectFilter||''),shared:!!f.elements.shared?.checked,description:f.elements.description.value,prompt:draft.prompt,executionRunnerId:f.elements.executionRunnerId?.value||'',executorId:f.elements.executorId?.value||'',model:agentEffectiveModel(f),effort:f.elements.effort?.value||'',rules:checked('rules'),skills:checked('skills'),mcpServers:checked('mcpServers'),platformMcp:!!f.elements.platformMcp?.checked,knowledgeBase:!!f.elements.knowledgeBase?.checked,hooks,loop:{enabled:!!f.elements.loopEnabled?.checked,maxIterations:Number(f.elements.loopMaxIterations?.value)||1,exitCondition:'all_gates_pass',onExhausted:f.elements.loopOnExhausted?.value||'fail',feedbackPrompt:f.elements.loopFeedbackPrompt?.value||''},interventions,artifactOutputs:artifacts,verification};if(!a.id||!a.name)return toast("Bắt buộc phải có ID và tên");if(catalogGeneric(state.workflow)){if(!isPlatformAdmin())return toast("Chỉ quản trị viên nền tảng mới có thể chỉnh sửa mẫu chung");const bundled=workflowAgent(a.id);if(!bundled)return toast("Vai trò này không thuộc mẫu chung hiện tại");a.projectId='';a.shared=false;a.executionRunnerId='';a.rules=bundled.rules||[];a.skills=bundled.skills||[];a.mcpServers=f.querySelectorAll('input[name="mcpServers"]').length?checked('mcpServers'):(bundled.mcpServers||[]);a.hooks=Array.isArray(bundled.hooks)?bundled.hooks:a.hooks;a.version=bundled.version||0;try{const saved=await api(`/api/workflows/${encodeURIComponent(state.workflow.id)}/agents`,{method:'PUT',body:JSON.stringify(a)});const list=state.genericTemplateAgents||[];const gi=list.findIndex(x=>x.id===saved.id);if(gi>=0)list[gi]=saved;else list.push(saved);state.genericTemplateAgents=list;state.selectedAgent=saved.id;state.agentDraft=null;$('#agentModal').classList.remove('open');renderCanvas();renderProperties();toast("Mẫu chung Vai trò đã lưu. Có hiệu lực vào lần chạy tiếp theo của mỗi dự án");}catch(err){toast(err.message)}return;}if(!await confirmRoleSharing(a,existing))return;try{await api('/api/agents',{method:'PUT',body:JSON.stringify(a)});const i=state.data.agents.findIndex(x=>x.id===a.id);if(i>=0)state.data.agents[i]=a;else state.data.agents.push(a);if(a.shared){(state.data.rules||[]).forEach(item=>{if(a.rules.includes(item.id)&&item.projectId===a.projectId)item.shared=true});(state.data.skills||[]).forEach(item=>{if(a.skills.includes(item.id)&&item.projectId===a.projectId)item.shared=true})}state.selectedAgent=a.id;state.agentDraft=null;if(creating){state.agentScope='project';renderAgents();renderWorkflowMeta();renderCanvas();toast("Phiên bản mới của Agent đã được lưu lại");showCreatedAgent(a);return a}closeAgentWizard();renderAgents();renderCanvas();toast("Phiên bản mới của Agent đã được lưu lại");return a}catch(err){toast(err.message)}return null}
async function deleteAgent(id){
  const a=(state.data.agents||[]).find(x=>x.id===id);
  if(!a)return toast("Không tìm thấy hoặc xóa vai trò");
  if(!await afConfirm({title:"Xác nhận xóa vai trò",message:`Xóa vai trò “${a.name}"? Hoạt động này là không thể đảo ngược.`,confirmText:"Xóa",isDanger:true}))return;
  try{
    await api(`/api/agents/${encodeURIComponent(id)}`,{method:'DELETE'});
    state.data.agents=state.data.agents.filter(x=>x.id!==id);
    if(state.selectedAgent===id)state.selectedAgent=null;
    if(state.agentDraft&&state.agentDraft.id===id)state.agentDraft=null;
    renderAgents();renderCanvas();
    toast("Đã xóa vai trò")
  }catch(e){toast(e.message||"Xóa không thành công")}
}
async function cloneAgent(id){
  const src=id?(state.data.agents||[]).find(a=>a.id===id):state.data.agents.find(a=>a.id===state.selectedAgent);
  if(!src?.id)return toast("Chọn Vai trò trước");
  const name=await afPrompt({title:"Vai trò trùng lặp",message:"Tên bản sao:",defaultValue:`${src.name} - Sao chép`});
  if(!name)return;
  try{
    const copied=await api(`/api/agents/${encodeURIComponent(src.id)}/clone`,{method:'POST',body:JSON.stringify({id:uid('agent'),name,projectId:state.projectFilter||''})});
    const [mcps,rules,skills]=await Promise.all([api('/api/mcp-servers',{silent:true}),api('/api/rules',{silent:true}),api('/api/skills',{silent:true})]);state.data.mcpServers=mcps;state.data.rules=rules;state.data.skills=skills;
    const i=state.data.agents.findIndex(a=>a.id===copied.id);
    if(i>=0)state.data.agents[i]=copied;else state.data.agents.unshift(copied);
    state.agentScope='project';
    renderAgents();
    openAgentWizard(copied);
    toast("Sao chép vào dự án này. Tiếp tục chỉnh sửa");
  }catch(e){toast(e.message)}
}
