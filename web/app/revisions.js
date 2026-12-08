async function importMcpJsonFile(e){
  const file=e.target.files&&e.target.files[0];if(e.target)e.target.value='';
  if(!file)return;
  try{
    const data=JSON.parse(await file.text());
    const res=await api('/api/mcp-servers/import',{method:'POST',body:JSON.stringify(data)});
    (res.servers||[]).forEach(v=>{const i=(state.data.mcpServers||[]).findIndex(x=>x.id===v.id);if(i>=0)state.data.mcpServers[i]=v;else state.data.mcpServers.push(v)});
    state.assetType='mcpServers';state.selectedAsset=res.servers?.[0]?.id||state.selectedAsset;renderAssets();toast(`Nhập khẩu ${res.imported} MCP`);
  }catch(err){toast(err.message||"JSON không hợp lệ")}
}
function closeRevisionHistory(){$('#revisionModal')?.classList.remove('open');state.revisionSelected=null}
function revisionPayload(rev){
  if(typeof rev.payload!=='string')return rev.payload;
  try{return JSON.parse(rev.payload)}catch{return {}}
}
async function openRevisionHistory(kind,id,name){
  if(!id)return toast("Lưu trước để xem lịch sử");
  state.revisionKind=kind;state.revisionEntity=id;state.revisionSelected=null;
  $('#revisionTitle').textContent=typeof lfT==='function'?lfT(`${name||id} lịch sử phiên bản`,`Version history for ${name||id}`):`${name||id} lịch sử phiên bản`;
  const items=await api(kind==='workflow'?`/api/workflows/${encodeURIComponent(id)}/revisions`:`/api/agents/${encodeURIComponent(id)}/revisions`);
  state.revisionItems=items||[];
  $('#revisionList').innerHTML=items.length?items.map(r=>{
    const workflow=kind==='workflow'&&revisionPayload(r);
    const unpublished=(workflow?.status==='draft'||workflow?.status==='archived')&&!workflowVersionLabel(workflow);
    const summary=unpublished?r.name:r.summary||r.name;
    const version=unpublished?(workflow.status==='archived'?lfT('已归档','Archived'):lfT('草稿','Draft')):`v${r.version}`;
    return `<button type="button" class="revision-item" data-rev="${escapeHTML(r.id)}"><b>${escapeHTML(summary)}</b><small>${version}${r.revision?` · #${r.revision}`:''} · ${new Date(r.createdAt).toLocaleString()}</small></button>`;
  }).join(''):`<p class="prop-hint">${typeof lfT==='function'?lfT('还没有历史。保存一次修改后才会留下上一版。','No history yet. The previous version is kept after you save a change.'):'还没有历史。保存一次修改后才会留下上一版。'}</p>`;
  $('#revisionDiff').textContent=typeof lfT==='function'?lfT("Chọn phiên bản để so sánh với phiên bản hiện tại.",'Select a past version to compare it with the current one.'):"Chọn phiên bản để so sánh với phiên bản hiện tại.";
  $('#revisionRestore').disabled=true;
  $('#revisionList').onclick=ev=>{const btn=ev.target.closest('[data-rev]');if(btn)showRevisionDiff(btn.dataset.rev)};
  $('#revisionModal').classList.add('open');
}
function showRevisionDiff(id){
  const rev=(state.revisionItems||[]).find(x=>x.id===id);if(!rev)return;
  state.revisionSelected=id;
  $$('#revisionList .revision-item').forEach(el=>el.classList.toggle('active',el.dataset.rev===id));
  let current={};
  if(state.revisionKind==='workflow')current=state.workflow||{};
  else current=(state.data.agents||[]).find(a=>a.id===state.revisionEntity)||{};
  const prev=revisionPayload(rev);
  $('#revisionDiff').textContent=lineDiff(JSON.stringify(prev,null,2),JSON.stringify(current,null,2));
  $('#revisionRestore').disabled=false;
}
function lineDiff(oldText,newText){
  const oldLines=oldText.split('\n'),newLines=newText.split('\n'),oldSet=new Set(oldLines),newSet=new Set(newLines),out=[];
  oldLines.forEach(l=>{if(!newSet.has(l))out.push('- '+l)});
  newLines.forEach(l=>{if(!oldSet.has(l))out.push('+ '+l)});
  return out.join('\n')||(typeof lfT==='function'?lfT("Không có sự khác biệt rõ ràng so với phiên bản hiện tại",'No visible difference from the current version'):"Không có sự khác biệt rõ ràng so với phiên bản hiện tại");
}
async function restoreSelectedRevision(){
  const id=state.revisionSelected;if(!id)return;
  if(!await afConfirm({title:"Hoàn nguyên phiên bản",message:"Hoàn nguyên thay thế định nghĩa hiện tại bằng phiên bản này và ghi lại mục nhập lịch sử mới. Các lần chạy LOOP đã hoàn thành không bị ảnh hưởng. Tiếp tục?",confirmText:"Hoàn nguyên",isDanger:true}))return;
  try{
    const kind=state.revisionKind,entity=state.revisionEntity;
    const saved=await api(kind==='workflow'?`/api/workflows/${encodeURIComponent(entity)}/revisions/${encodeURIComponent(id)}/restore`:`/api/agents/${encodeURIComponent(entity)}/revisions/${encodeURIComponent(id)}/restore`,{method:'POST',body:'{}'});
    if(kind==='workflow'){state.workflow=clone(saved);const i=state.data.workflows.findIndex(w=>w.id===saved.id);if(i>=0)state.data.workflows[i]=clone(saved);markWorkflowClean();renderAll()}
    else{const i=state.data.agents.findIndex(a=>a.id===saved.id);if(i>=0)state.data.agents[i]=saved;else state.data.agents.push(saved);selectAgent(saved,true)}
    closeRevisionHistory();toast("Hoàn nguyên về phiên bản đã chọn");
  }catch(err){toast(err.message)}
}
