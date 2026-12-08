function issueProjectWritable(projectId){
  const userId=Number(state.currentUser?.id);
  if(!state.authRequired||!userId||isPlatformAdmin())return true;
  const project=(state.data?.projects||[]).find(item=>item.id===projectId);
  if(!project||(!project.ownerId&&!project.members?.length))return true;
  return Number(project.ownerId)===userId||!!project.members?.some(member=>
    Number(member.userId)===userId&&projectMemberRole(member.role)!=='viewer');
}
function issueCanClose(issue){
  return issue?.closureAllowed===true&&!issueClarifying(issue.id);
}
function issueCanDelete(issue){
  return issue?.deletionAllowed===true&&issueProjectWritable(issue.projectId)&&!issueClarifying(issue.id);
}
function issueDeletionBlock(issue){
  if(!issueProjectWritable(issue?.projectId))return{code:'viewer',reason:lfT('此项目仅可查看','Read-only access to this project')};
  if(issueClarifying(issue?.id))return{code:'clarifying',reason:"Đang chạy quá trình làm rõ. Dừng lại trước khi xóa."};
  if(issueCanDelete(issue))return null;
  return issue?.deletionBlock?.reason?issue.deletionBlock:{code:'unknown',reason:"Không thể xác nhận quy tắc xóa. Hãy làm mới và thử lại."};
}
function issueDeletePath(id,force){
  return `/api/issues/${encodeURIComponent(id)}${force?'?force=true':''}`;
}
function issueDeletionWarning(force,external){
  return `Yêu cầu, nhận xét và lịch sử làm rõ sẽ bị xóa.${force?"Các tác vụ, lượt chạy, nhật ký, kết quả đầu ra và không gian làm việc được liên kết cũng sẽ bị xóa.":''}Việc này không thể hoàn tác được.${external?"Bản ghi bên ngoài ban đầu được lưu giữ và lần đồng bộ hóa sau này có thể nhập lại bản ghi đó.":''}`;
}
function issueDeletionContextHTML(issue,{menu=false}={}){
  const block=issueDeletionBlock(issue);
  if(!block)return '';
  const label=block.code==='clarifying'?"Xem làm rõ":block.runId?"Xem lần chạy liên quan":block.code==='active'||block.code==='succeeded'?"Xem nhiệm vụ và lịch sử":"Xem yêu cầu";
  return `<button type="button" class="${menu?'issue-popover-item':'button ghost small'}" data-issue-deletion-context="${escapeHTML(issue.id)}" aria-label="${escapeHTML(`${label}：${issue.title||issue.id}，${block.reason}`)}">${menu?huiIcon('arrow-right','popover-icon'):''}${label}</button>`;
}
function issueDeleteControlHTML(issue,{menu=false}={}){
  const block=issueDeletionBlock(issue),cls=menu?'issue-popover-item':'button ghost small';
  const reasonId=`issue-delete-reason-${menu?'menu':'detail'}-${issue.id}`;
  const label=!block&&issue.deletionRequiresForce?"Buộc xóa":"Xóa yêu cầu";
  const button=`<button type="button" class="${cls}${block?'':' danger'}" ${menu?'data-action="delete"':`data-delete-issue="${escapeHTML(issue.id)}"`}${block?` disabled aria-describedby="${escapeHTML(reasonId)}"`:''}>${menu?huiIcon('trash','popover-icon'):''}${label}</button>`;
  if(!block)return button;
  return `<div class="issue-delete-control">${button}<p class="issue-delete-reason" id="${escapeHTML(reasonId)}">${escapeHTML(block.reason)}</p>${issueDeletionContextHTML(issue,{menu})}</div>`;
}
function bindIssueDeletionContext(root){
  root.querySelectorAll('[data-issue-deletion-context]').forEach(button=>button.onclick=e=>{
    e.stopPropagation();
    const id=button.dataset.issueDeletionContext;
    const detailIssue=state.issueDetailData?.issue?.id===id?state.issueDetailData.issue:null;
    const issue=(root.id==='issueDetailBody'?detailIssue:null)||(state.data.issues||[]).find(i=>i.id===id)||detailIssue;
    if(!issue)return;
    const block=issueDeletionBlock(issue);
    if(!block)return;
    hideIssueActionMenu();
    if(block.runId){closeIssueDrawer();openRunFromId(block.runId,{forceRuns:true})}
    else openIssueDetail(id,block.code==='clarifying'?'clarify':block.code==='active'||block.code==='succeeded'?'activity':'overview');
  });
}
const issueStatuses=[['backlog','Backlog'],['todo','Todo'],['in_progress','In progress'],['in_review','In review'],['done','Done'],['closed','Closed'],['blocked','Blocked'],['cancelled','Cancelled']];
function latestIssueTask(i){
  const tasks=(state.data.tasks||[]).filter(t=>t.issueId===i.id);
  if(tasks.length){
    tasks.sort((a,b)=>new Date(b.createdAt||0)-new Date(a.createdAt||0)||String(b.id).localeCompare(String(a.id)));
    return tasks[0];
  }
  return (state.data.tasks||[]).find(x=>x.id===i.latestTaskId)||null;
}
function latestIssueRun(i, task){
  const runs=state.data.runs||[];
  if(task){
    const hit=runs.find(x=>x.id===task.runId);
    if(hit)return hit;
  }
  // issueNumber is not unique: Gongfeng uses IID, TAPD uses per-project local numbers.
  // Matching on number steals another issue's succeeded run (e.g. gf #23 vs TAPD #23).
  const linked=runs.filter(r=>r.executionContext?.issueId===i.id&&!r.executionContext?.parentRunId);
  if(!linked.length)return null;
  linked.sort((a,b)=>new Date(b.createdAt||0)-new Date(a.createdAt||0));
  return linked[0];
}
function issueExecution(i){
  const p=(state.data.projects||[]).find(x=>x.id===i.projectId),task=latestIssueTask(i),run=latestIssueRun(i,task)||(state.issueDetailData?.run?.id&&state.issueDetailData.issue?.id===i.id?state.issueDetailData.run:null),workflowId=i.workflowId||defaultSOPForIssue(i),w=(state.data.workflows||[]).find(x=>x.id===workflowId);
  return {project:p,task,run,workflow:w}
}
const SOP_LANES=[{id:'product',label:"Sản phẩm"},{id:'frontend',label:"Frontend"},{id:'backend',label:"Backend"},{id:'design',label:"Thiết kế"},{id:'repair',label:"Sửa"}];
function normalizeSOPLane(raw){
  const v=String(raw||'').trim().toLowerCase();
  if(['product','产品','sản phẩm','prd'].includes(v))return 'product';
  if(['frontend','front','前端'].includes(v))return 'frontend';
  if(['backend','back','后端'].includes(v))return 'backend';
  if(['design','设计','thiết kế','uiux'].includes(v))return 'design';
  if(['repair','fix','issue','bugfix','修复','缺陷','sửa','bug'].includes(v))return 'repair';
  return 'other';
}
function inferSOPLane(wf){
  if(!wf)return 'other';
  if(wf.sopLane)return normalizeSOPLane(wf.sopLane);
  const hay=`${wf.id||''} ${wf.name||''} ${(wf.tags||[]).join(' ')}`.toLowerCase();
  if(/generic-product|产品交付|(product.+(delivery|prd))/.test(hay))return 'product';
  if(/generic-frontend|前端交付|(frontend.+delivery)/.test(hay))return 'frontend';
  if(/generic-design|设计交付/.test(hay))return 'design';
  if(/generic-backend|后端交付|requirement-development|loopforge|需求开发/.test(hay))return 'backend';
  if(/issue-fix|缺陷修复/.test(hay))return 'repair';
  return 'other';
}
function sopLaneLabel(lane){return ({product:"Sản phẩm",frontend:"Frontend",backend:"Backend",design:"Thiết kế",repair:"Sửa",other:"Khác"})[lane]||"Khác"}
function laneStatusLabel(status){return ({not_started:"Chưa bắt đầu",active:"Đang thực hiện",waiting:"Cần xem xét lại",attention:"Cần chú ý",succeeded:"Đã hoàn thành",closed:"Đã hoàn thành"})[status]||status||"Chưa bắt đầu"}
function isRequirementWorkItem(issue){
  const kind=String(issue?.kind||'').toLowerCase();
  const source=String(issue?.source||'').toLowerCase();
  if(source==='gongfeng'||kind==='issue')return false;
  return kind==='requirement'||source==='tapd'||source==='local'||source==='';
}
function projectSOPBindings(project){
  const listed=(project?.sopBindings||[]).filter(b=>String(b.workflowId||'').trim());
  if(listed.length)return listed.slice().sort((a,b)=>(Number(a.order)||0)-(Number(b.order)||0));
  const wf=String(project?.workflowId||'').trim();
  return wf?[{id:'sop-default',workflowId:wf,order:1}]:[];
}
function normalizePlaybookList(books){
  const seen=new Set();
  const out=[];
  (books||[]).forEach((b,i)=>{
    const id=String(b.id||'').trim()||('pb-'+(i+1));
    if(seen.has(id))return;
    seen.add(id);
    const bindings=(b.bindings||[]).filter(x=>String(x.workflowId||'').trim()).map((x,j)=>({workflowId:x.workflowId,order:j+1,assigneeUserId:Number(x.assigneeUserId)||0,handoff:x.handoff||[],dependsOn:x.dependsOn||[]}));
    out.push({id,name:String(b.name||'').trim()||"Gói không có tiêu đề",default:!!b.default,bindings});
  });
  if(out.length&&!out.some(b=>b.default))out[0].default=true;
  let found=false;
  return out.map(b=>{
    if(b.default&&!found){found=true;return b}
    return {...b,default:false};
  });
}
function projectPlaybooks(project){
  const named=normalizePlaybookList(project?.sopPlaybooks);
  if(named.length)return named;
  const legacy=projectSOPBindings(project);
  if(!legacy.length)return [];
  return [{id:'default',name:"SOP mặc định",default:true,bindings:legacy}];
}
function projectPlaybook(project,id){
  const books=projectPlaybooks(project);
  const want=String(id||'').trim();
  return books.find(b=>b.id===want)||books.find(b=>b.default)||books[0]||null;
}
function playbookNames(project,id){
  const book=arguments.length>1?projectPlaybook(project,id):projectPlaybook(project,projectPlaybooks(project).find(b=>b.default)?.id);
  return (book?.bindings||[]).map(b=>{
    const wf=(state.data.workflows||[]).find(w=>w.id===b.workflowId);
    return wf?.name||b.workflowId;
  }).filter(Boolean);
}
function materializePlaybook(draft){
  const bindings=projectSOPBindings(draft).map((b,i)=>({workflowId:b.workflowId,order:i+1,assigneeUserId:Number(b.assigneeUserId)||0}));
  draft.sopBindings=bindings;
  if(bindings.length)draft.workflowId=bindings[0].workflowId;
  return bindings;
}
// 不使用 LOOP 的需求在对话里澄清和改代码；选一个 LOOP 触发后服务端会清掉这个标记。
function issueWithoutSOP(issue){
  return String(issue?.sopMode||'').trim().toLowerCase()==='none';
}
function openIssueInChatById(issueId){
  const issue=(state.data.issues||[]).find(i=>i.id===issueId)||(state.issueDetailData?.issue?.id===issueId?state.issueDetailData.issue:null);
  if(!issue)return toast("Không tìm thấy mục công việc");
  openIssueInChat(issue);
}
function effectiveIssueSOPBindings(issue){
  const listed=(issue?.sopBindings||[]).filter(b=>String(b.workflowId||'').trim());
  if(listed.length)return listed.slice().sort((a,b)=>(Number(a.order)||0)-(Number(b.order)||0));
  const wf=String(issue?.workflowId||'').trim();
  return wf?[{id:'sop-default',workflowId:wf,order:1,assigneeUserId:issue.assigneeUserId||0}]:[];
}
function clientIssueLanes(issue){
  if(state.issueDetailData?.requirement?.issue?.id===issue.id&&Array.isArray(state.issueDetailData.requirement.lanes)){
    return state.issueDetailData.requirement.lanes;
  }
  const bindings=effectiveIssueSOPBindings(issue);
  const tasks=(state.data.tasks||[]).filter(t=>t.issueId===issue.id);
  const runs=(state.data.runs||[]).filter(r=>r.executionContext?.issueId===issue.id&&!r.executionContext?.parentRunId);
  const by={};
  const ensure=(wfId,meta)=>{
    if(!by[wfId])by[wfId]={lane:meta.lane||'other',label:meta.label||wfId,workflowId:wfId,workflowName:meta.label||wfId,status:'not_started',started:false,runCount:0,tokens:0,assigneeUserId:meta.assigneeUserId||0,bindingId:meta.bindingId||'',handoff:meta.handoff||[],order:meta.order||0,dependsOn:meta.dependsOn||[]};
    return by[wfId];
  };
  bindings.forEach((b,i)=>{
    const wf=(state.data.workflows||[]).find(w=>w.id===b.workflowId)||{id:b.workflowId,name:b.workflowId};
    const lane=ensure(b.workflowId,{lane:inferSOPLane(wf),label:wf.name||b.workflowId,assigneeUserId:b.assigneeUserId,bindingId:b.id,handoff:b.handoff,order:b.order||i+1,dependsOn:b.dependsOn});
    if(!lane.stages?.length)lane.stages=plannedSOPNodes(null,wf);
  });
  runs.forEach(run=>{
    const wf=run.workflowSnapshot?.id?run.workflowSnapshot:(state.data.workflows||[]).find(w=>w.id===run.workflowId)||{id:run.workflowId,name:run.workflowId};
    const lane=ensure(run.workflowId,{lane:inferSOPLane(wf),label:wf.name||run.workflowId});
    lane.started=true;
    lane.runCount+=1;
    lane.tokens+=(run.usage?.totalTokens||0);
    lane.workflowId=run.workflowId;
    lane.workflowName=wf.name||run.workflowId;
    lane.latestRunId=run.id;
    const nodeFailed=Object.values(run.nodes||{}).some(n=>n?.status==='failed');
    const nodeWait=Object.values(run.nodes||{}).some(n=>n?.status==='waiting_approval');
    lane.status=run.status==='queued'?'active':nodeFailed||run.status==='failed'||normalizeRunStatus(run.status)==='cancelled'?'attention':nodeWait||run.status==='waiting'?'waiting':run.status==='succeeded'?'succeeded':['running','queued'].includes(run.status)?'active':'active';
  });
  tasks.forEach(task=>{
    if(!task.workflowId)return;
    const wf=(state.data.workflows||[]).find(w=>w.id===task.workflowId)||{id:task.workflowId};
    const lane=ensure(task.workflowId,{lane:inferSOPLane(wf),label:wf.name||task.workflowId});
    if(!lane.workflowName)lane.workflowName=wf.name||task.workflowId;
    if(!lane.started&&['queued','dispatched','running'].includes(task.status)){lane.started=true;lane.status='active'}
  });
  const out=bindings.map(b=>by[b.workflowId]).filter(Boolean);
  Object.values(by).forEach(lane=>{
    if(out.some(x=>x.workflowId===lane.workflowId))return;
    if(lane.started){lane.orphan=true;out.push(lane)}
  });
  return collapseSingleSOPLane(bindings, by, runs, out);
}
function collapseSingleSOPLane(bindings, by, runs, out){
  if(bindings.length!==1)return out;
  const startedLanes=Object.values(by).filter(l=>l.started);
  if(startedLanes.length>1)return out;
  const started=runs.filter(r=>by[r.workflowId]?.started).slice().sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||''))||String(b.id||'').localeCompare(String(a.id||'')));
  const latest=started.length?by[started[0].workflowId]:Object.values(by).find(l=>l.started);
  if(!latest)return out;
  const run=started[0];
  if(run?.workflowSnapshot?.name){
    latest.workflowName=run.workflowSnapshot.name;
    latest.label=run.workflowSnapshot.name;
  }
  latest.orphan=false;
  latest.bindingId=latest.bindingId||bindings[0].id||'';
  latest.assigneeUserId=latest.assigneeUserId||bindings[0].assigneeUserId||0;
  latest.order=bindings[0].order||latest.order||1;
  if(run)latest.latestRunId=run.id;
  return [latest];
}
function issueSOPLabel(issue){
  // 对话需求没有 LOOP；工作区记录清理后也不回落到建单时记下的默认 LOOP。
  if(conversationWorkspaceIssue(issue))return "Không gian hội thoại";
  if(issueWithoutSOP(issue))return "Không có LOOP";
  const lanes=clientIssueLanes(issue).filter(l=>!l.orphan);
  if(lanes.length===1){
    const name=String(lanes[0].workflowName||lanes[0].label||'').trim();
    if(name&&name!==lanes[0].workflowId)return name;
  }
  const w=(state.data.workflows||[]).find(x=>x.id===issue?.workflowId);
  return w?.name||"Không liên kết";
}
function suggestedWorkflowForLane(lane,issue){
  const projectId=issue?.projectId||state.projectFilter;
  const workflows=state.data.workflows||[];
  const match=workflows.find(w=>!w.generic&&inferSOPLane(w)===lane&&(!w.projectId||w.projectId===projectId))||workflows.find(w=>w.generic&&inferSOPLane(w)===lane);
  return match?.id||'';
}
function issueSOPQuickAdds(issue,boundIds){
  return SOP_LANES.map(lane=>{
    const workflowId=suggestedWorkflowForLane(lane.id,issue);
    if(!workflowId||boundIds.has(workflowId))return null;
    const wf=(state.data.workflows||[]).find(w=>w.id===workflowId);
    return {lane:lane.id,label:lane.label,workflowId,name:wf?.name||lane.label};
  }).filter(Boolean);
}
function playbookStepNames(book){
  return (book?.bindings||[]).map(b=>{
    const wf=(state.data.workflows||[]).find(w=>w.id===b.workflowId);
    return wf?.name||b.workflowId;
  }).filter(Boolean);
}
function issueLaneDots(issue){
  const lanes=clientIssueLanes(issue).filter(l=>!l.orphan);
  if(lanes.length<2)return '';
  return `<span class="issue-lane-dots">${lanes.map(l=>`<i class="lane-dot ${escapeHTML(l.status||'not_started')}" title="${escapeHTML(l.label||l.workflowName||l.lane)} · ${escapeHTML(laneStatusLabel(l.status))}"></i>`).join('')}</span>`;
}
function issueOwnerSummary(i){
  const primary=issueAssigneeName(i)||"Chưa được chỉ định";
  const extra=[...new Set((i.sopBindings||[]).map(b=>Number(b.assigneeUserId)||0).filter(id=>id&&id!==Number(i.assigneeUserId)))];
  return extra.length?`${primary} · +${extra.length}`:primary;
}
function issueHasFailedNode(run){
  return Object.values(run?.nodes||{}).some(n=>n?.status==='failed');
}
function issueRunHealth(i){
  const {task,run}=issueExecution(i);
  if(issueExecutionBlocked(i))return'closed';
  if(issueTrackerClosed(i))return'closed';
  if(conversationWorkspaceIssue(i,run))return deliveryLocked(i)||conversationIssueStage(i).key==='closed'?'closed':'active';
  if(run&&['queued','running','waiting'].includes(run.status))return'active';
  if(isGhostRun(run))return'active';
  if(run?.status==='succeeded')return'closed';
  // A run the user cancelled ended on purpose: it can be triggered again but is not a to-do.
  if(normalizeRunStatus(run?.status)==='cancelled')return'not_started';
  if(run?.status==='failed'||issueHasFailedNode(run))return'attention';
  if(issueClarifying(i.id))return'active';
  if(clarificationNeedsConfirm(i))return'attention';
  if(task&&['queued','dispatched','running'].includes(task.status))return'active';
  if(!task||!run)return'not_started';
  return'not_started';
}
// 需要介入 has one meaning everywhere (dashboard card, its list, project metric and
// the issue filter): a person has to act — approve a gate, confirm a
// clarification, or recover a failed or interrupted run.
function issueNeedsMe(i){
  const key=issueCurrentStage(i).key;
  return key==='waiting'||key==='confirm'||issueRunHealth(i)==='attention'||key!=='closed'&&issueAwaitsApproval(i);
}
// Same rule as 待我确认 (approvalItems): a waiting run holds a gate even when
// a parallel node failed and the stage shows the failure instead.
function issueAwaitsApproval(i){
  const {run}=issueExecution(i);
  return run?.status==='waiting'&&run.kind!=='workspace'&&run.workflowSnapshot?.collaborationMode!=='group';
}
function issueMatchesRunFilter(i,filter){
  if(filter==='attention')return issueNeedsMe(i);
  if(filter==='active')return issueRunHealth(i)==='active'&&!issueNeedsMe(i);
  return issueRunHealth(i)===filter;
}
function issueHealthRank(i){if(issueNeedsMe(i))return 0;return ({attention:0,active:1,not_started:2,closed:3}[issueRunHealth(i)]??4)}
function currentRunNode(i){
  const {run,workflow}=issueExecution(i);if(!run||run.status==='queued'||normalizeRunStatus(run.status)==='cancelled')return null;
  const defs=run.workflowSnapshot?.nodes||workflow?.nodes||[];
  const entries=Object.entries(run.nodes||{});
  const hit=entries.find(([,n])=>n.status==='failed')||entries.find(([,n])=>n.status==='waiting_approval')||entries.find(([,n])=>n.status==='running');
  if(!hit)return null;
  const node=defs.find(n=>n.id===hit[0]);
  const agent=(state.data.agents||[]).find(x=>x.id===node?.agentId);
  return {id:hit[0], nodeRun:hit[1], def:node, agent};
}
function issueActor(i){
  if(issueExecution(i).run?.status==='queued')return{kind:'active',title:"Đang xếp hàng",sub:"Tự động bắt đầu sau khi đạt được hạn ngạch dự án"};
  const live=currentRunNode(i);
  const bound=(state.data.agents||[]).find(x=>x.id===i.assigneeId);
  if(live?.nodeRun?.status==='waiting_approval')return{kind:'waiting',title:"Đang chờ phê duyệt của bạn",sub:live.def?.name||"Bước phê duyệt"};
  if(live?.nodeRun?.status==='failed')return{kind:'attention',title:"Cần chú ý",sub:`${live.def?.name||"Bước hiện tại"} · Kiểm soát truy cập không thành công`};
  if(live?.nodeRun?.status==='running')return{kind:'active',title:live.agent?.name||"Agent đang thực thi",sub:live.def?.name||"Đang chạy"};
  if(issueClarifying(i.id))return{kind:'active',title:"Phân tích làm rõ",sub:"Đóng trang sẽ không làm gián đoạn trang"};
  const task=latestIssueTask(i);
  if(task&&['queued','dispatched','running'].includes(task.status))return{kind:'active',title:"Starting",sub:task.status==='queued'?"Đang xếp hàng":"Scheduling"};
  if(issueRunHealth(i)==='attention')return{kind:'attention',title:"Cần chú ý",sub:issueCurrentStage(i).hint||"Chạy không thành công hoặc bị gián đoạn"};
  if(bound)return{kind:'bound',title:bound.name,sub:"Agent bound"};
  if(issueWithoutSOP(i))return{kind:'idle',title:"Chưa bắt đầu",sub:'在对话里澄清和改代码'};
  return{kind:'idle',title:"Chưa bắt đầu",sub:"Agent bước LOOP tiếp quản sau khi kích hoạt"};
}
function issueOutcome(i){
  const health=issueRunHealth(i),stage=issueCurrentStage(i);
  if(issueManuallyClosed(i))return{key:'closed',short:"Đã đóng",title:"Yêu cầu đã đóng",body:"Yêu cầu này được đóng thủ công trong LoopForge. Mở lại nó để tiếp tục chỉnh sửa hoặc chạy."};
  if(issueTrackerClosed(i)&&!issueMergedDelivery(i))return{key:'closed',short:"Đã đóng",title:gongfengIssueClosed(i)?"Gongfeng đã ngừng hoạt động":"Hạng mục công việc bên ngoài đã đóng",body:"Mở lại hạng mục công việc ở hệ thống bên ngoài và đợi đồng bộ trạng thái trước khi chạy."};
  if(deliveryLocked(i)){const label=deliveryLockedLabel(i);const short=label==="MR đã hợp nhất"?"Hợp nhất":label==="Đã hợp nhất vào nhánh tích hợp"?"Đã hợp nhất vào nhánh tích hợp":label==="Đóng"?"Đóng":"đã bàn giao";return{key:'closed',short,title:label,body:label==="MR đã hợp nhất"?"MR liên quan đã được hợp nhất vào nhánh mặc định. Nếu bạn cần tiếp tục sửa đổi, vui lòng sử dụng trình kích hoạt lại để mở một LOOP khác.":label==="Đã hợp nhất vào nhánh tích hợp"?"MR liên quan đã được sáp nhập vào nhánh tích hợp, nhưng chưa vào nhánh mặc định. Nếu bạn cần tiếp tục sửa đổi, vui lòng sử dụng trình kích hoạt lại để mở một LOOP khác.":label==="Đóng"?"Yêu cầu đã đóng. Để tiếp tục thay đổi hoặc chạy nó, hãy kích hoạt lại để bắt đầu chạy LOOP mới.":"Tất cả các LOOP đều được thông qua. Nếu bạn cần tiếp tục sửa đổi, vui lòng sử dụng trình kích hoạt lại để mở một LOOP khác."};}
  if((i.status||'')==='done')return{key:'closed',short:stage.label==="Đã bàn giao"?"đã bàn giao":"Đã hoàn thành",title:stage.label==="Đã bàn giao"?"Đã bàn giao":"Yêu cầu hoàn thành",body:stage.label==="Đã bàn giao"?"Tất cả các LOOP đều được thông qua. Nếu bạn cần tiếp tục sửa đổi, vui lòng mở lại nó trước khi kích hoạt LOOP mới.":"Yêu cầu hoàn thành."};
  if(clarificationNeedsConfirm(i)){
    return{key:'confirm',short:"Cần xem xét lại",title:"Xác nhận tóm tắt làm rõ và ghi lại số ban đầu",body:"Tóm tắt được thêm vào ghi chú nền tảng. Sau khi xác nhận việc ghi lại vấn đề ban đầu (dưới dạng nhận xét), bạn có thể kích hoạt LOOP yêu cầu."};
  }
  if(conversationWorkspaceIssue(i)){const c=conversationIssueStage(i);return{key:c.ended?'idle':c.key==='closed'?'closed':'active',short:c.short,title:`Giao tiếp đàm thoại · ${c.label}`,body:c.hint};}
  if(normalizeRunStatus(latestIssueRun(i)?.status)==='cancelled')return{key:'idle',short:"Đã hủy",title:"Hủy chạy",body:"Quá trình chạy này đã kết thúc và không gian làm việc của nó đã được dọn sạch nên không thể thử lại từ bản ghi gốc. Bạn có thể kích hoạt lại toàn bộ LOOP."};
  if(health==='attention')return{key:'attention',short:"Thất bại",title:"Chạy thất bại",body:`Dừng lại ở “${stage.label}". Bạn có thể thử lại từ nút bị lỗi hoặc kích hoạt lại toàn bộ dòng.`};
  if(stage.key==='waiting')return{key:'waiting',short:"Cần xem xét lại",title:"Đang chờ phê duyệt",body:`「${stage.label}"Cần phê duyệt trước khi tiếp tục.`};
  if(health==='active')return{key:'active',short:"Đang thực hiện",title:"Đang thực hiện",body:`Hiện đang ở “${stage.label}」。`};
  if(health==='closed')return{key:'closed',short:"Đã hoàn thành",title:"Đã hoàn thành",body:"Tất cả các bước đã được thông qua. Nếu kết quả sai, hãy kích hoạt lại toàn bộ LOOP hoặc chạy lại từ một bước cụ thể."};
  if(issueWithoutSOP(i))return{key:'idle',short:"Chưa bắt đầu",title:"Chưa bắt đầu",body:'这条需求不使用 LOOP，在对话里澄清需求、直接改代码；定时任务不会自动认领它。'};
  return{key:'idle',short:"Chưa bắt đầu",title:"Chưa bắt đầu",body:"Chạy theo LOOP sau khi kích hoạt. Nếu không có kho lưu trữ nào bị ràng buộc, trước tiên bạn sẽ xác nhận ràng buộc."};
}
function issueIdForRun(runId){
  const run=(state.data.runs||[]).find(r=>r.id===runId)||(state.activeRun?.id===runId?state.activeRun:null);
  return run?.executionContext?.issueId||(state.data.tasks||[]).find(t=>t.runId===runId)?.issueId||null
}
function gongfengIssueClosed(i){
  return String(i?.source||'').toLowerCase()==='gongfeng' && String(i?.externalRef?.externalState||'').toLowerCase()==='closed';
}
function deliveryLocked(i){return String(i?.deliveryState||'').toLowerCase()==='merged'}
function issueManuallyClosed(i){return String(i?.status||'').toLowerCase()==='closed'&&String(i?.closeSource||'').toLowerCase()!=='external'}
function issueExternalState(i){return String(i?.externalRef?.externalState||'').trim().toLowerCase()}
function issueTrackerClosed(i){
  if(String(i?.status||'').toLowerCase()==='closed'&&String(i?.closeSource||'').toLowerCase()==='external')return true;
  if(gongfengIssueClosed(i))return true;
  const s=issueExternalState(i);
  return s==='closed'||s==='已关闭'||s==='đã đóng';
}
function issueInPlanning(i){
  const s=issueExternalState(i);
  return s==='planned'||s==='规划中'||s==='planning';
}
function issueExternallyDone(i){
  return ['done','已完成','完成','合入','已合入','đã hoàn thành'].includes(issueExternalState(i));
}
function deliveryMRLinked(i){return deliveryMRList(i).length>0}
// 待处理 MR：已创建但还没合入的 MR（opened/reopened）。状态未知的历史 MR 不计入，避免数字虚高。
function pendingDeliveryMRCount(i){return deliveryMRList(i).filter(m=>['opened','reopened'].includes(String(m.state||'').toLowerCase())).length}
// 多仓库交付每个仓库一个 MR；旧数据只有 deliveryMrUrl。
function deliveryMRList(i){
  const withRef=m=>{const hit=String(m.url).match(/^https?:\/\/[^/]+\/(.+?)(?:\/-)?\/merge_requests\/(\d+)/);return{...m,project:m.project||hit?.[1]||'',iid:m.iid||Number(hit?.[2])||0}};
  const list=(i?.deliveryMrs||[]).filter(m=>String(m?.url||'').trim());
  if(list.length)return list.map(withRef);
  const url=String(i?.deliveryMrUrl||'').trim();
  return url?[withRef({url,state:i?.deliveryMrState||''})]:[];
}
const deliveryMRStateText={merged:"Hợp nhất",integrated:"Đã hợp nhất vào nhánh tích hợp",opened:"Đang chờ hợp nhất",reopened:"Đang chờ hợp nhất",closed:"Đã đóng"};
function deliveryMRButtons(issue,{cls='button ghost small'}={}){
  const list=deliveryMRList(issue);
  return list.map(mr=>{
    const iid=mr.iid||String(mr.url).match(/merge_requests\/(\d+)/)?.[1]||'';
    const repo=mr.repository||String(mr.project||'').split('/').pop();
    const label=list.length>1?`Mở MR · ${repo||"Kho mã nguồn"}${iid?` !${iid}`:''}`:"Mở MR";
    const st=deliveryMRStateText[String(mr.state||'').toLowerCase()];
    return `<a class="${cls}" href="${escapeHTML(safeURL(mr.url))}" target="_blank" rel="noopener noreferrer" title="${escapeHTML([mr.project,st].filter(Boolean).join(' · ')||mr.url)}">${escapeHTML(label)} ↗</a>`;
  }).join('');
}
function deliveryLockedLabel(i){
  if(issueManuallyClosed(i))return "Đóng";
  const state=String(i?.deliveryMrState||'').toLowerCase();
  // 旧版手动关闭会写入 deliveryState=merged、deliveryMrState=closed，但没有 MR 链接。
  if(!deliveryMRLinked(i))return state==='closed'?"Đã đóng":"Đã bàn giao";
  switch(state){
    case 'merged':return "MR đã hợp nhất";
    case 'integrated':return "Đã hợp nhất vào nhánh tích hợp";
    case 'closed':return "MR đã đóng";
    default:return "Đã bàn giao";
  }
}
// 工蜂合入 MR 后会把工单关掉。有真实合入结果时，展示以 MR 为准。
function issueMergedDelivery(i){
  if(!deliveryLocked(i))return false;
  const label=deliveryLockedLabel(i);
  return label==="MR đã hợp nhất"||label==="Đã hợp nhất vào nhánh tích hợp";
}
// 对话里直接改代码的需求：只在对话工作区里做，没有派发过 LOOP。对话工作区没有节点，
// 状态按 MR 交付推进；会话删除后工作区记录可能已经不在，所以也认需求上记的来源会话。
function conversationWorkspaceIssue(i,run=issueExecution(i).run){
  if(!i||latestIssueTask(i))return false;
  if(run&&run.kind!=='workspace')return false;
  const runs=(state.data.runs||[]).filter(r=>r.executionContext?.issueId===i.id&&!r.executionContext?.parentRunId);
  if(runs.some(r=>r.kind!=='workspace'))return false;
  return run?.kind==='workspace'||runs.length>0||!!String(i.conversationSessionId||'').trim();
}
function conversationIssueStage(i){
  const states=deliveryMRList(i).map(m=>String(m.state||'').toLowerCase());
  if(states.length){
    if(states.every(s=>s==='merged'))return{key:'closed',label:"MR đã hợp nhất",short:"Hợp nhất",width:100,hint:"MR do cuộc trò chuyện gửi đã được hợp nhất vào nhánh mặc định"};
    if(states.every(s=>s==='merged'||s==='integrated'))return{key:'closed',label:"Đã hợp nhất vào nhánh tích hợp",short:"Đã hợp nhất vào nhánh tích hợp",width:100,hint:"MR do cuộc trò chuyện gửi đã được hợp nhất vào nhánh tích hợp và chưa vào nhánh mặc định."};
    if(states.every(s=>s==='closed'))return{key:'closed',ended:true,label:"MR đã đóng",short:"MR đã đóng",width:100,hint:"MR đã bị đóng mà không được sáp nhập. Vui lòng gửi lại trong cuộc trò chuyện nếu bạn cần tiếp tục."};
    return{key:'active',label:"MR chờ hợp nhất",short:"Đang chờ hợp nhất",width:60,hint:"Cuộc hội thoại đã được gửi tới MR và các yêu cầu sẽ tự động được hoàn thành sau khi sáp nhập vào nhánh mặc định."};
  }
  const status=String(i?.status||'').toLowerCase();
  if(status==='done')return{key:'closed',label:"Đã hoàn thành",short:"Đã hoàn thành",width:100,hint:"Yêu cầu hoàn thành"};
  if(status==='in_review')return{key:'active',label:"Đẩy trực tiếp · Đang chờ chấp nhận",short:"Đang chờ chấp nhận",width:60,hint:"Các thay đổi đã được đẩy trực tiếp tới nhánh chia sẻ mà không có MR. Yêu cầu có thể được đóng lại sau khi chấp nhận."};
  return{key:'active',label:"Đối thoại đang được phát triển",short:"Đang phát triển",width:15,hint:"Thay đổi mã trực tiếp trong không gian làm việc hội thoại, gửi MR và nhập để được hợp nhất"};
}
// 对话需求没有 LOOP 节点，进度列按交付阶段显示文字；合入或关闭后沿用原来的显示。
// MR 没合入就关闭（ended）不算交付完成，进度条置灰而不是绿色。
function conversationIssueProgress(i,run){
  if(issueManuallyClosed(i)||issueTrackerClosed(i)||deliveryLocked(i)||!conversationWorkspaceIssue(i,run))return null;
  const stage=conversationIssueStage(i);
  return{text:stage.short,width:stage.width,title:stage.hint,done:stage.key==='closed'&&!stage.ended,ended:!!stage.ended};
}
// 打开需求关联的会话；项目成员看到的是只读会话，私人会话仍只对本人可见。
function issueConversationURL(issue,session){
  const url=new URL('/',location.origin);
  url.searchParams.set('projectId',issue.projectId);
  if(session)url.searchParams.set('chatSession',session);else url.searchParams.set('chatIssue',issue.id);
  url.hash='/collaboration';
  return url.href;
}
function deliveryBlockReason(i){
  if(issueManuallyClosed(i))return"Hạng mục công việc đã bị đóng. Mở lại nó trước khi kích hoạt LOOP";
  if(!deliveryLocked(i))return'';
  const label=deliveryLockedLabel(i);
  if(label==="Đã đóng"||label==="Đóng")return"Hạng mục công việc đã bị đóng. Mở lại nó trước khi kích hoạt LOOP";
  return label==="Đã bàn giao"?"Hạng mục công việc được bàn giao. Mở lại nó trước khi kích hoạt LOOP":`${label}, vui lòng mở lại hạng mục công việc trước khi kích hoạt LOOP`;
}
function issueExecutionBlocked(i){
  if(issueTrackerClosed(i)&&!issueManuallyClosed(i))return"Hạng mục công việc bên ngoài đã bị đóng. Trước tiên hãy mở lại nó trong hệ thống bên ngoài";
  const blocked=deliveryBlockReason(i);
  if(blocked)return blocked;
  return'';
}
// Mirrors domain.UnmetIssuePrerequisites: a requirement waits for the
// requirements it lists in dependsOn, and a parent for its children. A
// cancelled child left the parent's scope; a deleted prerequisite no longer blocks.
function issueStatusCompleted(i){return ['done','closed','completed'].includes(String(i?.status||'').trim().toLowerCase())}
function issueChildren(issue){
  if(!issue?.id)return[];
  return (state.data.issues||[]).filter(x=>x.id!==issue.id&&x.projectId===issue.projectId&&x.parentId===issue.id).sort((a,b)=>(a.number||0)-(b.number||0));
}
function issueUnmetPrerequisites(issue){
  if(!issue?.id)return[];
  const byId=new Map((state.data.issues||[]).filter(x=>x.projectId===issue.projectId).map(x=>[x.id,x]));
  const deps=(issue.dependsOn||[]).map(id=>byId.get(id)).filter(dep=>dep&&dep.id!==issue.id&&!issueStatusCompleted(dep)).map(dep=>({issue:dep,relation:'dependency'}));
  const children=issueChildren(issue).filter(child=>!issueStatusCompleted(child)&&child.status!=='cancelled').map(child=>({issue:child,relation:'child'}));
  return [...deps,...children];
}
function issuePrerequisiteLabel(issue){return `${issueKeyLabel(issue)} ${issue.title||''}（${issueStatusLabel(issue.status||'backlog')}）`}
function issuePrerequisiteBlockReason(issue){
  const unmet=issueUnmetPrerequisites(issue);
  if(!unmet.length)return'';
  const deps=unmet.filter(p=>p.relation==='dependency').map(p=>issuePrerequisiteLabel(p.issue));
  const children=unmet.filter(p=>p.relation==='child').map(p=>issuePrerequisiteLabel(p.issue));
  return [deps.length?lfT('前置需求未完成：','Prerequisites not completed: ')+deps.join(lfT('、',', ')):'',children.length?lfT('子需求未完成：','Child requirements not completed: ')+children.join(lfT('、',', ')):''].filter(Boolean).join(lfT('；','; '));
}
function prerequisiteWaitHint(issue){
  const reason=issuePrerequisiteBlockReason(issue);
  return `<span class="muted" title="${escapeHTML(reason)}">${escapeHTML(issue.autoDispatch?lfT('前置完成后自动启动','Starts once prerequisites finish'):lfT('等待前置需求完成','Waiting for prerequisites'))}</span>`;
}
function closedTrackerHint(issue){const label=issue?.source==='gongfeng'?"Gongfeng":"Hạng mục công trình bên ngoài";return `<span class="muted" title="${label}已关闭，不能触发 LOOP">${label}đóng cửa; không thể kích hoạt</span>`}
function deliveredHint(issue){const label=deliveryLockedLabel(issue);return `<span class="muted" title="${escapeHTML(label)}，请在详情中重新打开后才可触发">${escapeHTML(label)}</span>`}
function reopenDeliveredButton(issue,{cls='button primary small'}={}){if(issueTrackerClosed(issue)||(!issueManuallyClosed(issue)&&!deliveryLocked(issue)))return'';return `<button type="button" class="${cls}" data-reopen-issue="${escapeHTML(issue.id)}">重新打开</button>`}
function canRetriggerIssue(issue,run){
  if(!issue||issueManuallyClosed(issue)||issueTrackerClosed(issue))return false;
  if(clarificationNeedsConfirm(issue))return false;
  const current=run||latestIssueRun(issue);
  if(current&&['queued','running','waiting'].includes(current.status))return false;
  if(deliveryLocked(issue))return true;
  return ['succeeded','failed','cancelled'].includes(normalizeRunStatus(current?.status));
}
function retriggerButton(issue,run,{ghost=false,cls}={}){
  if(!canRetriggerIssue(issue,run))return'';
  const klass=cls||(ghost?'button ghost small':'button primary small');
  return `<button type="button" class="${klass}" data-retrigger-issue="${escapeHTML(issue.id)}" title="整条 LOOP 从头再开一条新运行，旧记录保留">重新触发</button>`;
}
function triggerSOPButton(issue,{ghost=false,cls='button primary small',text="Kích hoạt"}={}){
  if(!issueProjectWritable(issue.projectId))return '';
  if(issueWithoutSOP(issue))return `<button class="${ghost?'button ghost small':cls}" data-chat-issue="${escapeHTML(issue.id)}" title="这条需求不使用 LOOP">去对话处理</button>`;
  if(issueExecutionBlocked(issue))return issueTrackerClosed(issue)&&!issueManuallyClosed(issue)?closedTrackerHint(issue):deliveredHint(issue);
  if(clarificationNeedsConfirm(issue))return `<button class="${ghost?'button ghost small':cls}" data-start-clarify title="请先确认澄清结论并写回原单">去确认结论</button>`;
  if(issuePrerequisiteBlockReason(issue))return prerequisiteWaitHint(issue);
  return `<button class="${ghost?'button ghost small':cls}" data-dispatch-issue="${escapeHTML(issue.id)}">${text}</button>`;
}
function issueActionButtons(i){
  if(!issueProjectWritable(i.projectId))return `<button type="button" class="issue-act" data-open-issue="${escapeHTML(i.id)}">查看</button>`;
  const {task,run}=issueExecution(i),stage=issueCurrentStage(i),health=issueRunHealth(i);
  const more=`<button type="button" class="issue-act-more" data-issue-menu="${escapeHTML(i.id)}" title="更多操作" aria-label="更多操作"><svg class="agent-icon harness-icon" data-icon="more-horizontal" width="16" height="16" aria-hidden="true" focusable="false"></svg></button>`;
  // 对话工作区没有节点，查看打开需求详情里的对话交付，而不是空的运行页。
  if(conversationWorkspaceIssue(i,run))return `<button type="button" class="issue-act" data-open-issue="${escapeHTML(i.id)}" data-dtab="sop">查看</button>${more}`;
  if(issueManuallyClosed(i)||deliveryLocked(i)||issueTrackerClosed(i))return `${run?`<button type="button" class="issue-act" data-view-run="${escapeHTML(run.id)}">查看</button>`:''}${more}`;
  if(issueClarifying(i.id))return `<button type="button" class="issue-act" data-open-issue="${escapeHTML(i.id)}" data-dtab="clarify">查看分析</button>${more}`;
  if(clarificationNeedsConfirm(i))return `<button type="button" class="issue-act primary" data-open-issue="${escapeHTML(i.id)}" data-dtab="clarify">确认结论</button>${more}`;
  if(stage.key==='waiting')return `<button type="button" class="issue-act primary" data-open-issue="${escapeHTML(i.id)}" data-dtab="sop">${run?.pauseRequested?"Tiếp tục":"Đánh giá"}</button>${more}`;
  if(normalizeRunStatus(run?.status)==='cancelled')return `${run?`<button type="button" class="issue-act" data-view-run="${escapeHTML(run.id)}">查看</button>`:''}${more}`;
  if(run?.status==='failed'){
    return `<button type="button" class="issue-act danger" data-open-issue="${escapeHTML(i.id)}" data-dtab="sop" title="查看失败原因并选择恢复方式">处理失败</button>${more}`;
  }
  if(health==='active'||health==='attention')return `<button type="button" class="issue-act" data-view-run="${escapeHTML(run?.id||'')}">查看</button>${more}`;
  if(health==='closed')return `${run?`<button type="button" class="issue-act" data-view-run="${escapeHTML(run.id)}">查看</button>`:''}${more}`;
  if(issueWithoutSOP(i))return `<button type="button" class="issue-act primary" data-chat-issue="${escapeHTML(i.id)}" title="这条需求不使用 LOOP，在对话里澄清和改代码">去对话</button>${more}`;
  const waitingFor=!run&&issuePrerequisiteBlockReason(i);
  if(waitingFor)return `<button type="button" class="issue-act" data-open-issue="${escapeHTML(i.id)}" data-dtab="overview" title="${escapeHTML(waitingFor)}">${lfT('查看前置','View prerequisites')}</button>${more}`;
  return `<button type="button" class="issue-act primary" data-trigger-issue="${escapeHTML(i.id)}" title="${i.workflowId?"Chạy toàn bộ LOOP từ đầu":"Chưa có LOOP nào bị ràng buộc; bạn sẽ xác nhận ràng buộc khi kích hoạt"}">触发</button>${more}`;
}
function setIssueRunFilter(value,toggle=true){
  const next=toggle&&state.issueRunFilter===value?'':(value||'');
  state.issueRunFilter=next;
  resetListPage('issues');
  const sel=$('#issueRunFilter');if(sel)sel.value=next;
  if(next==='attention'&&state.issueView==='kanban')setIssueView('table',false);
  if(!$('#issuesView')?.classList.contains('active'))switchView('issues');
  else renderIssues();
}
let issueMenuPopover=null,issueMenuTrigger=null;
function ensureIssueMenuPopover(){
  if(issueMenuPopover)return issueMenuPopover;
  issueMenuPopover=document.createElement('div');
  issueMenuPopover.id='issueActionPopover';
  issueMenuPopover.className='issue-action-popover';
  issueMenuPopover.hidden=true;
  document.body.appendChild(issueMenuPopover);
  document.addEventListener('click',e=>{
    if(issueMenuPopover.hidden)return;
    if(issueMenuPopover.contains(e.target)||e.target.closest('[data-issue-menu]'))return;
    hideIssueActionMenu();
  });
  window.addEventListener('resize',hideIssueActionMenu,{passive:true});
  window.addEventListener('scroll',hideIssueActionMenu,{passive:true});
  document.addEventListener('keydown',e=>{
    if(issueMenuPopover.hidden)return;
    if(e.key==='Escape'){
      e.preventDefault();
      hideIssueActionMenu();
      issueMenuTrigger?.focus({preventScroll:true});
    }else if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){
      e.preventDefault();
      const items=[...issueMenuPopover.querySelectorAll('button:not(:disabled)')];
      const current=items.indexOf(document.activeElement);
      const next=e.key==='Home'?0:e.key==='End'?items.length-1:(current+(e.key==='ArrowUp'?-1:1)+items.length)%items.length;
      items[next]?.focus();
    }else if(e.key==='Tab'){
      hideIssueActionMenu();
      issueMenuTrigger?.focus({preventScroll:true});
    }
  });
  return issueMenuPopover;
}
function hideIssueActionMenu(){
  issueMenuTrigger?.setAttribute('aria-expanded','false');
  if(issueMenuPopover&&!issueMenuPopover.hidden){
    issueMenuPopover.hidden=true;
    issueMenuPopover.innerHTML='';
  }
}
function showIssueActionMenu(e,issueId){
  e.preventDefault();
  e.stopPropagation();
  const issue=(state.data?.issues||[]).find(i=>i.id===issueId);
  if(!issue)return;
  issueMenuTrigger?.setAttribute('aria-expanded','false');
  issueMenuTrigger=e.currentTarget;
  issueMenuTrigger.setAttribute('aria-expanded','true');
  issueMenuTrigger.setAttribute('aria-controls','issueActionPopover');
  const menu=ensureIssueMenuPopover();
  const isClosed=issue.status==='done'||issueManuallyClosed(issue)||deliveryLocked(issue);
  menu.innerHTML=`
    ${issueManuallyClosed(issue)?'':`<button type="button" class="issue-popover-item" data-action="edit">${huiIcon('edit','popover-icon')}编辑需求</button>`}
    ${issueTrackerClosed(issue)||(!isClosed&&!issueCanClose(issue))?'':!isClosed?`<button type="button" class="issue-popover-item danger" data-action="close">${huiIcon('close','popover-icon')}关闭需求</button>`:`<button type="button" class="issue-popover-item" data-action="reopen">${huiIcon('undo','popover-icon')}重新打开</button>`}
    ${issueDeleteControlHTML(issue,{menu:true})}
  `;
  window.AgentFlowHarnessIcons?.hydrate?.(menu);
  const edit=menu.querySelector('[data-action="edit"]');
  if(edit)edit.onclick=ev=>{
    ev.stopPropagation();
    hideIssueActionMenu();
    openIssue(issue);
  };
  const deleteBtn=menu.querySelector('[data-action="delete"]');
  if(deleteBtn&&!deleteBtn.disabled)deleteBtn.onclick=ev=>{
    ev.stopPropagation();
    hideIssueActionMenu();
    deleteIssueById(issue.id);
  };
  bindIssueDeletionContext(menu);
  const closeBtn=menu.querySelector('[data-action="close"]');
  if(closeBtn){
    closeBtn.onclick=ev=>{
      ev.stopPropagation();
      hideIssueActionMenu();
      closeIssueById(issue.id);
    };
  }
  const reopenBtn=menu.querySelector('[data-action="reopen"]');
  if(reopenBtn){
    reopenBtn.onclick=ev=>{
      ev.stopPropagation();
      hideIssueActionMenu();
      reopenDeliveredIssue(issue.id);
    };
  }
  menu.hidden=false;
  menu.querySelector('button:not(:disabled)')?.focus();
  const btn=e.currentTarget;
  const rect=btn.getBoundingClientRect();
  const menuWidth=menu.offsetWidth||136;
  const menuHeight=menu.offsetHeight||72;
  let left=rect.right-menuWidth;
  left=Math.max(8,Math.min(left,window.innerWidth-menuWidth-8));
  let top=rect.bottom+4;
  if(top+menuHeight>window.innerHeight-8){
    top=rect.top-menuHeight-4;
  }
  menu.style.position='fixed';
  menu.style.left=`${Math.round(left)}px`;
  menu.style.top=`${Math.round(Math.max(8,top))}px`;
}
function bindIssueRowActions(root=document){
  bindIssueTriggers(root);
  root.querySelectorAll('[data-issue-menu]').forEach(button=>button.onclick=e=>showIssueActionMenu(e,button.dataset.issueMenu));
  root.querySelectorAll('[data-edit-issue]').forEach(button=>button.onclick=e=>{e.stopPropagation();const id=button.dataset.editIssue;openIssue((state.data.issues||[]).find(i=>i.id===id)||(id?{id}:null))});
  root.querySelectorAll('[data-open-issue]').forEach(button=>button.onclick=e=>{e.stopPropagation();openIssueDetail(button.dataset.openIssue,button.dataset.dtab||'sop')});
  root.querySelectorAll('[data-open-logs]').forEach(button=>button.onclick=e=>{e.stopPropagation();openRunFromId(button.dataset.openLogs,{forceRuns:true})});
  root.querySelectorAll('[data-open-run]').forEach(button=>button.onclick=e=>{e.stopPropagation();openRunFromId(button.dataset.openRun)});
  root.querySelectorAll('[data-view-run]').forEach(button=>button.onclick=e=>{e.stopPropagation();if(button.dataset.viewRun){switchView('runs');showRunDetail(button.dataset.viewRun)}});
  root.querySelectorAll('[data-resume-run]').forEach(button=>button.onclick=e=>{e.stopPropagation();resumeRun(button.dataset.resumeRun,button)});
  root.querySelectorAll('[data-pass-node]').forEach(button=>button.onclick=e=>{e.stopPropagation();passFailedNode(button.dataset.passNode,button.dataset.node,button)});
  root.querySelectorAll('[data-reopen-issue]').forEach(button=>button.onclick=e=>{e.stopPropagation();reopenDeliveredIssue(button.dataset.reopenIssue)});
  root.querySelectorAll('[data-retrigger-issue]').forEach(button=>button.onclick=e=>{e.stopPropagation();retriggerIssue(button.dataset.retriggerIssue)});
  root.querySelectorAll('[data-chat-issue]').forEach(button=>button.onclick=e=>{e.stopPropagation();openIssueInChatById(button.dataset.chatIssue)});
  root.querySelectorAll('[data-rerun-from-here]').forEach(button=>button.onclick=e=>{e.stopPropagation();openRerunFromNode(state.issueDetailData?.run,button.dataset.rerunFromHere)});
  root.querySelectorAll('[data-close-issue]').forEach(button=>button.onclick=e=>{e.stopPropagation();closeIssueById(button.dataset.closeIssue)});
}
// Lanes that decide a requirement's current stage. A LOOP the requirement no
// longer binds (orphan) is history once it has finished: the drawer lists it
// under 「还跑过」, and it must not override the bound LOOP that ran after it.
// Orphans still running or waiting are live work and keep counting. Mirrors
// requirementStatusLanes on the server: a bound lane only counts once it has a
// run, so a dispatch that never produced one cannot hide the orphan lane.
function issueStatusLanes(i){
  const lanes=clientIssueLanes(i).filter(l=>l.started);
  if(!lanes.some(l=>!l.orphan&&l.latestRunId))return lanes;
  return lanes.filter(l=>!l.orphan||l.status==='active'||l.status==='waiting');
}
function issueLaneStage(i){
  const lanes=issueStatusLanes(i);
  if(lanes.length<2)return null;
  const attn=lanes.find(l=>l.status==='attention');
  if(attn)return{key:'attention',label:lfT(`Thất bại · ${attn.label}`,`Failed · ${attn.label}`),hint:lfT(`${attn.label}Cần chú ý`,`${attn.label} needs attention`)};
  const wait=lanes.find(l=>l.status==='waiting');
  if(wait)return{key:'waiting',label:lfT(`${wait.label}Cần xem xét lại`,`${wait.label} waiting`),hint:lfT(`${wait.label}Đang chờ quyết định của con người`,`${wait.label} awaiting approval`)};
  const active=lanes.find(l=>l.status==='active');
  if(active)return{key:'active',label:lfT(`${active.label}Đang thực hiện`,`${active.label} running`),hint:lfT(`${active.label}Đang chạy`,`${active.label} is running`)};
  if(lanes.every(l=>l.status==='succeeded'||l.status==='closed'))return{key:'closed',label:"Đã bàn giao",hint:"Tất cả các làn chạy đã đi qua"};
  return{key:'active',label:lanes.map(l=>l.label).join(' / '),hint:"Nhiều LOOP song song"};
}
// Nested LOOP approval must surface on the requirement banner too: the top run
// only shows its LOOP node as "running", the waiting_approval lives in the
// child run, which the server snapshot already reports (overall.status).
function issueNestedWaitingStage(i){
  const snap=state.issueDetailData?.requirement;
  if(snap?.issue?.id!==i.id||snap.overall?.status!=='waiting')return null;
  const findWait=stages=>{
    for(const st of stages||[]){
      if(st.status==='waiting_approval')return st;
      const deep=findWait(st.children);
      if(deep)return deep;
    }
    return null;
  };
  for(const lane of snap.lanes||[]){
    if(!lane.started||lane.status!=='waiting')continue;
    const hit=findWait(lane.stages);
    if(hit)return{key:'waiting',label:hit.name&&hit.name!==hit.nodeId?hit.name:"Cần xem xét lại",hint:"Đang chờ quyết định của con người"};
  }
  return null;
}
function issueCurrentStage(i){
  const {task,run,workflow}=issueExecution(i);
  if(issueManuallyClosed(i))return{key:'closed',label:"Đã đóng",hint:"Yêu cầu đã được đóng thủ công. Mở lại nó để kích hoạt lại LOOP"};
  if(issueTrackerClosed(i)&&!issueMergedDelivery(i))return{key:'closed',label:gongfengIssueClosed(i)?"Gongfeng đã ngừng hoạt động":"Đã đóng",hint:"Hạng mục công việc bên ngoài đã đóng"};
  if(deliveryLocked(i))return{key:'closed',label:deliveryLockedLabel(i),hint:"Mở lại để kích hoạt lại LOOP"};
  if(conversationWorkspaceIssue(i,run))return conversationIssueStage(i);
  if(!run){
    if(issueClarifying(i.id))return{key:'active',label:"Phân tích làm rõ",hint:"Đóng trang sẽ không làm gián đoạn trang; quay lại khi xong việc"};
    if(clarificationNeedsConfirm(i)){
      return{key:'confirm',label:"Tóm tắt để xác nhận",hint:"Sau khi xác nhận việc viết lại vấn đề ban đầu (dưới dạng nhận xét), bạn có thể kích hoạt yêu cầu"};
    }
    if(task&&['queued','dispatched','running'].includes(task.status)){
      return{key:'active',label:task.status==='queued'?"Đang xếp hàng":"Đang chạy",hint:lfT("Lập lịch tác vụ; chuẩn bị không gian làm việc và môi trường Agent",'Task scheduled; preparing workspace and Agent environment')};
    }
    if((i.status||'')==='done')return{key:'closed',label:"Đã hoàn thành",hint:"Yêu cầu hoàn thành"};
    const waitingFor=issuePrerequisiteBlockReason(i);
    if(waitingFor)return{key:'prerequisites',label:lfT('等待前置需求','Waiting for prerequisites'),hint:i.autoDispatch?`${waitingFor}${lfT('。全部完成后自动启动 LOOP','. The LOOP starts automatically once they finish')}`:waitingFor};
    // Questions are waiting for answers. Informational only: it neither
    // counts as 需要介入 nor blocks triggering the LOOP.
    if(i.clarification?.status==='in_progress'&&(i.clarification.questions||[]).length){
      return{key:'clarifying',label:"Cần làm rõ",hint:"Câu hỏi làm rõ đang chờ câu trả lời và không chặn việc khởi động LOOP"};
    }
    if(i.kind==='requirement'){
      const ready=i.clarification?.status==='ready';
      const multi=issueLaneStage(i);
      if(multi)return multi;
      return{key:'not_started',label:ready?"Làm rõ hoàn tất":"Đang chờ chạy",hint:ready?"Sẵn sàng phát triển LOOP":"Chưa chạy"};
    }
    return{key:'not_started',label:"Đang chờ chạy",hint:"Chưa chạy"};
  }
  if(run.status==='queued')return{key:'active',label:"Đang xếp hàng",hint:"Tự động bắt đầu sau khi đạt được hạn ngạch dự án"};
  const multi=issueLaneStage(i);
  if(multi)return multi;
  if(run.status==='succeeded'){
    if(String(i.deliveryState||'').toLowerCase()==='reopened')return{key:'active',label:issueStatusLabel(i.status),hint:"Mở lại; trạng thái hiện tại tuân theo trạng thái yêu cầu"};
    return{key:'closed',label:"Đã bàn giao",hint:"Tất cả các bước đã được thông qua"};
  }
  const nestedWait=normalizeRunStatus(run.status)==='cancelled'?null:issueNestedWaitingStage(i);
  if(nestedWait)return nestedWait;
  const definitions=run.workflowSnapshot?.nodes||workflow?.nodes||[],byID=new Map(definitions.map(n=>[n.id,n]));
  const entries=Object.entries(run.nodes||{}).map(([id,node])=>[id,runNodeForDisplay(run,node)]);
  const ghost=isGhostRun(run);
  const findStatus=status=>entries.find(([,n])=>n.status===status);
  const current=normalizeRunStatus(run.status)==='cancelled'?findStatus('cancelled'):
    findStatus('failed')||findStatus('waiting_approval')||findStatus('running')||findStatus('pending_input')||findStatus('cancelled');
  if(current){
    const [id,node]=current,name=byID.get(id)?.name||id;
    if(node.status==='failed')return{key:'attention',label:`Thất bại · ${name}`,hint:String(node.error||"Gate failed").slice(0,120)};
    if(node.status==='waiting_approval')return{key:'waiting',label:name===id?"Cần xem xét lại":name,hint:"Đang chờ quyết định của con người"};
    if(node.status==='cancelled')return{key:'attention',label:`Đã hủy · ${name}`,hint:"Bạn có thể kích hoạt lại toàn bộ LOOP, nhưng không thể thử lại lần chạy này"};
    if(node.status==='running'||node.status==='pending_input'){
      const hint=ghost?"Trạng thái chạy đã cũ nhưng một bước vẫn đang chạy. Xem xét hủy bỏ":String(node.activity||"Agent đang thực thi");
      return{key:'active',label:name,hint};
    }
    return{key:'active',label:name,hint:"Agent đang thực thi"};
  }
  if(run.status==='failed')return{key:'attention',label:"Chạy thất bại",hint:"Mở xem tại sao bị lỗi"};
  if(normalizeRunStatus(run.status)==='cancelled')return{key:'attention',label:"Hủy chạy",hint:"Bạn có thể kích hoạt lại toàn bộ LOOP, nhưng không thể thử lại lần chạy này"};
  const last=[...entries].reverse().find(([,n])=>n.status==='succeeded');return{key:'not_started',label:last?(byID.get(last[0])?.name||last[0]):"Đang chờ lên lịch",hint:last?"Chờ bước tiếp theo":"Chưa bắt đầu"}
}
