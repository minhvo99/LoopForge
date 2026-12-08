const SKILL_FILE_MAX_BYTES=10*1024*1024;

function assetScopeKey(type){return ({rules:'ruleScope',skills:'skillScope',sandboxes:'sandboxScope'})[type]||'ruleScope'}
function isProjectSharedAsset(type){return ['rules','skills','sandboxes'].includes(type)}
function assetPageCopy(type=state.assetType){
  return ({
    rules:{group:"Năng lực của Agent",page:"Tài sản năng lực",tab:"Quy tắc",desc:"Quản lý các ràng buộc hành vi và Quy tắc thực thi cho dự án này.",create:"Quy tắc mới"},
    skills:{group:"Năng lực của Agent",page:"Tài sản năng lực",tab:"Kỹ năng",desc:lfT('可从本地导入 SKILL.md、文件夹或 ZIP，再把技能绑定到本项目的角色。','Import a local SKILL.md file, folder or ZIP, then attach the skill to project roles.'),create:"Kỹ năng mới"},
    sandboxes:{group:"Thời gian chạy",page:"Sandbox",crumb:"Sandbox",tab:"Sandbox",desc:"Duy trì sandbox đang chạy của dự án hiện tại: chế độ cách ly, Dockerfile và các biến môi trường.",create:"Sandbox mới"}
  })[type]||{group:"Thời gian chạy",page:"Sandbox",crumb:"Sandbox",tab:"Sandbox",desc:"Duy trì sandbox đang chạy của dự án hiện tại: chế độ cách ly, Dockerfile và các biến môi trường.",create:"Sandbox mới"};
}
function assetSharedDescription(type=state.assetType){return type==='rules'?"Các quy tắc được chia sẻ bởi các dự án khác. Quy tắc chia sẻ ở dạng chỉ đọc và có thể bị ràng buộc với các Vai trò trong dự án này.":type==='skills'?lfT('共享技能的 SKILL.md 会加载到平台上的个人对话、各项目对话和定时任务。引用或绑定时才加载其他文件。','Shared SKILL.md files load in personal chats, project chats and scheduled tasks across this platform. Referencing or attaching the skill loads the other files.'):"Xem sandbox được chia sẻ bởi các dự án khác; sandbox dùng chung ở chế độ chỉ đọc và có thể được sử dụng trực tiếp cho dự án này."}
function assetIconName(type=state.assetType){return ({rules:'gate',skills:'skills',sandboxes:'server'})[type]||'layers'}
function assetRefIconName(type=state.assetType){return ({rules:'robot',skills:'robot',sandboxes:'workflow'})[type]||'layers'}
function assetScopeItems(scope){return (state.data[state.assetType]||[]).filter(item=>scope==='shared'?catalogShared(item.projectId,item.shared):catalogOwned(item.projectId))}
function assetMatchesQuery(a,query){const q=String(query||'').trim().toLowerCase();if(!q)return true;return [assetDisplayName(a),a?.name,a?.id,a?.description].some(v=>String(v||'').toLowerCase().includes(q))}
function assetFilteredItems(){return assetScopeItems(state[assetScopeKey(state.assetType)]).filter(a=>assetMatchesQuery(a,state.assetQuery))}
// Owned assets win over a same-id shared copy so the editable one opens.
function assetFindVisible(id){if(!id)return null;const owned=assetScopeItems('project').find(x=>x.id===id);if(owned)return {asset:owned,scope:'project'};const shared=assetScopeItems('shared').find(x=>x.id===id);return shared?{asset:shared,scope:'shared'}:null}
// Platform-owned assets (projectId "platform", e.g. generic-docker) have no
// project entry; they read as 平台 rather than the raw id.
function assetOwnerProjectName(a){return (state.data.projects||[]).find(p=>p.id===a?.projectId)?.name||(a?.projectId&&a.projectId!=='platform'?a.projectId:'')}
function assetProjectName(a){return assetOwnerProjectName(a)||"Nền tảng"}
// Names people typed stay as typed in English mode (data-i18n-skip): even a
// whole-string dictionary hit would rename a project called 「测试」 to Testing.
// Only the 平台 fallback is product copy and still translates.
function assetProjectNameHTML(a){const name=assetOwnerProjectName(a);return name?`<span data-i18n-skip>${escapeHTML(name)}</span>`:"Nền tảng"}
function assetUserDataAttr(value){return value?' data-i18n-skip':''}
function assetIsBuiltin(a,type=state.assetType){return type==='sandboxes'&&a?.id==='generic-docker'}
function assetStatusHTML(a){
  if(!catalogOwned(a.projectId))return `<span class="asset-status is-from"><i></i>来自 ${assetProjectNameHTML(a)}</span>`;
  return `<span class="asset-status ${a.shared?'is-on':''}"><i></i>${a.shared?"Chia sẻ":"Không chia sẻ"}</span>`;
}
function assetMetaHTML(a){
  const item=(icon,text)=>`<span>${huiIcon(icon)}${escapeHTML(text)}</span>`;const meta=[];
  if(state.assetType==='rules'){meta.push(item('priority-bolt',`Ưu tiên ${a.priority||0}`));if(a.global){const bound=(a.workflowIds||[]).length;meta.push(item('globe',bound?`Bức tranh lớn · ${bound} LOOP`:"Toàn cầu"))}}
  if(state.assetType==='skills'){
    meta.push(item('doc',`${Object.keys(a.files||{}).length+(a.fileRefs||[]).length} tập tin`));
    const src=assetSkillSource(a);
    if(src){const latest=assetSkillLatest(src);meta.push(latest&&latest!==src.version?`<span class="hui-badge" data-tone="warn" data-size="sm"><span class="hui-lamp"><i></i></span><span class="hui-badge-label">SkillHub v${escapeHTML(src.version)} · Có thể cập nhật</span></span>`:`<span class="hui-badge" data-tone="accent" data-size="sm">${huiIcon('sparkles')}<span class="hui-badge-label">SkillHub v${escapeHTML(src.version)}</span></span>`)}
  }
  if(state.assetType==='sandboxes'){
    const driver=sandboxDriverOption(a.driver);meta.push(item('server',sandboxDriverLabel(driver)));
    if(driver==='docker'&&a.dockerfile?.content){const lines=a.dockerfile.content.trimEnd().split('\n').length;meta.push(item('layers',lfT(`Dockerfile ${lines} 行`,`Dockerfile · ${lines} ${lines===1?'line':'lines'}`)))}
  }
  const refs=assetReferenceNames(a).length;
  meta.push(item(assetRefIconName(),refs?lfT(`${refs} mục${assetRefKindLabel()}Tài liệu tham khảo`,`Used by ${refs} ${assetRefKindLabelEn(refs)}`):"không được tham chiếu"));
  return meta.join('');
}
function assetDisplayName(a,type=state.assetType){
  const name=a?.name||a?.id||'';
  if(type==='sandboxes'&&a?.id==='generic-docker'&&(name==='Sandbox cách ly Docker'||name==='通用后端容器沙箱')){
    return typeof lfT==='function'?lfT(name,'Docker sandbox'):name;
  }
  return name;
}
function assetCardHTML(a){
  const readonly=!catalogOwned(a.projectId);const go=readonly?"Xem":"Chỉnh sửa";
  const name=assetDisplayName(a),label=lfT(`${go}${assetKindLabel()}「${name}」`,`${readonly?'View':'Edit'} ${assetKindLabelEn()} "${name}"`);
  return `<article class="asset-card" role="link" tabindex="0" data-asset-id="${escapeHTML(a.id)}" aria-label="${escapeHTML(label)}" data-i18n-data-attrs="aria-label"><div class="asset-card-top"><span class="asset-tile">${huiIcon(assetIconName())}</span><div class="asset-card-name"><h3 data-i18n-skip>${escapeHTML(name)}</h3><code class="asset-mono">${escapeHTML(a.id)}</code></div></div><p class="asset-card-desc"${assetUserDataAttr(a.description)}>${escapeHTML(a.description||'暂无说明')}</p><div class="asset-meta">${assetMetaHTML(a)}</div><div class="asset-card-foot">${assetStatusHTML(a)}<span class="asset-card-go">${go}${huiIcon('chevron-right')}</span></div></article>`;
}
function assetGridEmptyHTML(){
  const kind=assetKindLabel(),copy=assetPageCopy();
  if(String(state.assetQuery||'').trim())return `<div class="asset-empty"><b data-i18n-data>${escapeHTML(lfT(`没有匹配「${state.assetQuery.trim()}」的${kind}`,`No ${assetKindLabelEn()} matches "${state.assetQuery.trim()}"`))}</b><p>换个关键词试试。</p></div>`;
  if(state[assetScopeKey(state.assetType)]==='shared'){const hint=['rules','skills'].includes(state.assetType)?"Chia sẻ nó trong dự án riêng của nội dung hoặc chia sẻ Vai trò tham chiếu nó.":"Vui lòng chia sẻ nó trong dự án chứa sandbox.";return `<div class="asset-empty"><b>Chưa có dự án nào khác được chia sẻ${escapeHTML(kind)}</b><p>${hint}</p></div>`}
  return `<div class="asset-empty"><b>Dự án này không có${/^[A-Za-z]/.test(kind)?' ':''}${escapeHTML(kind)}</b><p>${assetEmptyHint()}</p><button type="button" class="button primary" data-empty-new>${huiIcon('plus')}${escapeHTML(copy.create)}</button></div>`;
}
function renderAssetGrid(){
  const list=$('#assetList');if(!list)return;
  const scope=state[assetScopeKey(state.assetType)];
  const items=assetFilteredItems();
  const count=$('#assetCount');if(count)count.innerHTML=`${escapeHTML(lfT(`${scope==='shared'?"Chia sẻ":"Dự án này"}${assetKindLabel()}`,scope==='shared'?`Shared ${assetKindLabelEn(true)}`:`${assetKindLabelEn(true).replace(/^./,c=>c.toUpperCase())} in this project`))}<b>${items.length}</b>`;
  list.innerHTML=items.map(assetCardHTML).join('')||assetGridEmptyHTML();
  const emptyAction=list.querySelector('[data-empty-new]');
  if($('#newAsset'))$('#newAsset').hidden=scope!=='project'||!!emptyAction;
  emptyAction?.addEventListener('click',()=>openAssetDetail('__new__'));
  list.querySelectorAll('[data-asset-id]').forEach(card=>{
    card.onclick=()=>openAssetDetail(card.dataset.assetId);
    card.onkeydown=e=>{if(e.key==='Enter'&&e.target===card){e.preventDefault();openAssetDetail(card.dataset.assetId)}};
  });
}
function renderAssetListChrome(){
  const scope=state[assetScopeKey(state.assetType)],copy=assetPageCopy();
  if($('#assetPageEyebrow'))$('#assetPageEyebrow').textContent=copy.group;
  if($('#assetPageTitle'))$('#assetPageTitle').textContent=copy.page;
  if($('#assetPageDescription'))$('#assetPageDescription').textContent=scope==='skillhub'?lfT("Tìm kiếm các kỹ năng công cộng từ SkillHub, kiểm tra đánh giá chất lượng và chứng nhận an toàn, sau đó cài đặt chúng vào dự án này.",'Find public skills on SkillHub and review their quality and safety checks before installing them in this project.'):scope==='shared'?assetSharedDescription():copy.desc;
  if($('#newAssetLabel'))$('#newAssetLabel').textContent=copy.create;
  if($('#newAsset'))$('#newAsset').hidden=scope!=='project';
  if(typeof skillhubSyncChrome==='function')skillhubSyncChrome();
  $$('[data-asset-scope]').forEach(btn=>btn.classList.toggle('active',btn.dataset.assetScope===scope));
  $$('[data-asset-scope-count]').forEach(el=>el.textContent=String(assetScopeItems(el.dataset.assetScopeCount).length));
  const search=$('#assetSearch');if(search&&search.value!==(state.assetQuery||''))search.value=state.assetQuery||'';
}
function resetAssetDetailState(){state.assetCreateDefaults={};state.selectedAsset=null;state.assetDirty=false;state.assetDetailKey='';state.assetTab=null;closeAssetMenu()}
function renderAssets(){
  if(!$('#assetsView')||!state.data)return;
  const selected=state.selectedAsset;
  if(selected&&selected!=='__new__'&&state.data[state.assetType]){
    const hit=assetFindVisible(selected);
    if(!hit){
      // Project switch or a remote delete removed the open asset.
      resetAssetDetailState();
      if(routePart(0)===state.assetType&&assetRouteId())history.replaceState(null,'',assetViewHash(state.assetType));
    }else state[assetScopeKey(state.assetType)]=hit.scope;
  }
  renderAssetListChrome();
  const detail=!!state.selectedAsset;
  if($('#assetListPane'))$('#assetListPane').hidden=detail;
  if($('#assetDetailPane'))$('#assetDetailPane').hidden=!detail;
  if(detail)renderAssetDetail();
  else{state.assetDetailKey='';if(state.assetType==='skills'&&state.skillScope==='skillhub'&&typeof renderSkillHubMarket==='function')renderSkillHubMarket();else renderAssetGrid()}
}
function assetCurrent(){
  if(state.selectedAsset==='__new__')return {id:'',name:'',description:'',...state.assetCreateDefaults};
  return assetFindVisible(state.selectedAsset)?.asset||null;
}
function assetDetailHeadHTML(a,{creating=false,dirty=false}={}){
  const kind=assetKindLabel(),copy=assetPageCopy(),readonly=!creating&&!catalogOwned(a.projectId);
  const badge=creating?'':readonly?`<span class="asset-badge is-from">来自 ${assetProjectNameHTML(a)}</span>`:`<span class="asset-badge ${a.shared?'is-on':''}">${a.shared?"Chia sẻ":"Không chia sẻ"}</span>`;
  const title=creating?`Mới${kind}`:assetDisplayName(a);
  const desc=creating?(state.assetType==='skills'
    ?lfT('填写标识和名称并创建后，在「文件」里上传本地技能。','Enter an ID and name, then open Files to upload the local skill.')
    :'填写标识和名称后创建。'):(a.description||"Không có mô tả");
  let actions;
  if(creating)actions=`<button type="button" class="button" data-asset-cancel>Hủy</button><button type="submit" form="assetForm" class="button primary" data-asset-save>${huiIcon('plus')}Tạo${escapeHTML(kind)}</button>`;
  else if(readonly)actions=`<span class="asset-badge is-ro">${huiIcon('lock')}Chỉ đọc · Có thể sử dụng trực tiếp trong dự án này</span>`;
  else{
    const blocked=assetDeleteBlocked(a);
    actions=`<span class="asset-dirty" data-asset-dirty ${dirty?'':'hidden'}><i></i>chưa được lưu</span>`+
      `<button type="button" class="button" data-asset-share>${huiIcon(a.shared?'close':'arrow-up')}${a.shared?"Hủy chia sẻ":"Chia sẻ với các dự án khác"}</button>`+
      `<div class="asset-more"><button type="button" class="button hui-icon-button" id="assetMoreBtn" aria-haspopup="menu" aria-expanded="false" aria-controls="assetMoreMenu" aria-label="Thêm hành động" title="Thêm hành động">${huiIcon('more-horizontal')}</button>`+
      `<div id="assetMoreMenu" class="hui-menu asset-menu" role="menu" inert><button type="button" role="menuitem" class="hui-menu-item is-danger" data-asset-delete ${blocked?'disabled aria-disabled="true"':''}>${huiIcon('trash')}<span class="hui-menu-label">Xóa${escapeHTML(kind)}</span></button>${blocked?`<p class="asset-menu-reason" data-asset-delete-reason data-i18n-data>${escapeHTML(blocked)}</p>`:''}</div></div>`+
      (assetMetaLocked(a)?`<span class="asset-badge is-ro">${huiIcon('lock')}来自 SkillHub · 只读</span>`:`<button type="submit" form="assetForm" class="button primary" data-asset-save>${huiIcon('save')}Lưu thay đổi</button>`);
  }
  const backLabel=lfT(`返回${copy.page}`,`Back to ${copy.page}`);
  return `<div class="asset-dtitle"><button type="button" class="button hui-icon-button asset-back" data-asset-back aria-label="${escapeHTML(backLabel)}" title="${escapeHTML(backLabel)}">${huiIcon('arrow-left')}</button><div class="asset-dtitle-text"><h1><span class="asset-dname"${creating?'':' data-i18n-skip'}>${escapeHTML(title)}</span>${badge}</h1><p${creating?'':assetUserDataAttr(a.description)}>${escapeHTML(desc)}</p></div></div><div class="asset-acts">${actions}</div>`;
}
function renderAssetDetailHead(a){
  const creating=state.selectedAsset==='__new__',copy=assetPageCopy();
  const crumbs=$('#assetCrumbs');
  if(crumbs)crumbs.innerHTML=`<a href="${assetViewHash(state.assetType)}" data-asset-back>${escapeHTML(copy.crumb||`${copy.page} · ${copy.tab}`)}</a>${huiIcon('chevron-right')}<span class="is-current"${creating?'':' data-i18n-skip'}>${escapeHTML(creating?`新建${assetKindLabel()}`:assetDisplayName(a))}</span>`;
  const head=$('#assetDetailHead');if(!head)return;
  closeAssetMenu();
  head.innerHTML=assetDetailHeadHTML(a,{creating,dirty:!!state.assetDirty});
  $$('#assetDetailPane [data-asset-back], #assetDetailPane [data-asset-cancel]').forEach(el=>el.onclick=e=>{e.preventDefault();closeAssetDetail()});
  const share=head.querySelector('[data-asset-share]');if(share)share.onclick=()=>toggleAssetShare(a.id);
  const more=$('#assetMoreBtn');if(more)more.onclick=e=>{e.stopPropagation();$('#assetMoreMenu')?.classList.contains('is-open')?closeAssetMenu(true):openAssetMenu()};
  const del=head.querySelector('[data-asset-delete]');if(del)del.onclick=()=>{if(del.disabled)return;closeAssetMenu();deleteAsset(a.id)};
  bindAssetDetailChrome();
  updateAssetStuck();
}
function openAssetMenu(){
  const menu=$('#assetMoreMenu'),btn=$('#assetMoreBtn');if(!menu||!btn)return;
  window.HuiSelect?.closeAll?.();
  menu.inert=false;menu.classList.add('is-open');btn.setAttribute('aria-expanded','true');
  menu.querySelector('[role="menuitem"]:not(:disabled)')?.focus();
}
function closeAssetMenu(focusTrigger=false){
  const menu=$('#assetMoreMenu'),btn=$('#assetMoreBtn');if(!menu||!menu.classList.contains('is-open'))return;
  menu.classList.remove('is-open');menu.inert=true;btn?.setAttribute('aria-expanded','false');
  if(focusTrigger)btn?.focus();
}
let assetDetailChromeBound=false;
function bindAssetDetailChrome(){
  if(assetDetailChromeBound)return;assetDetailChromeBound=true;
  document.addEventListener('pointerdown',e=>{if(!(e.target instanceof Element)||!e.target.closest('.asset-more'))closeAssetMenu()});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#assetMoreMenu')?.classList.contains('is-open')){e.preventDefault();closeAssetMenu(true)}});
  document.addEventListener('scroll',updateAssetStuck,{capture:true,passive:true});
}
function updateAssetStuck(){
  const head=$('#assetDetailHead'),sentinel=$('#assetStickSentinel');
  if(!head||!sentinel||$('#assetDetailPane')?.hidden)return;
  head.classList.toggle('is-stuck',sentinel.getBoundingClientRect().top<head.getBoundingClientRect().top-1);
}
function assetRefsCardHTML(a){
  const refs=assetReferenceNames(a),kind=assetRefKindLabel();
  const kindEn=typeof lfTranslateExact==='function'?lfTranslateExact(kind):kind;
  const assetKind=assetKindLabel(),assetKindEn=typeof lfTranslateExact==='function'?lfTranslateExact(assetKind):assetKind;
  return `<h4>trích dẫn<span class="asset-side-count">${refs.length}</span></h4><ul class="asset-refs">${refs.length?refs.map(name=>`<li>${huiIcon(assetRefIconName())}<span data-i18n-skip>${escapeHTML(name)}</span></li>`).join(''):`<li class="is-none">${escapeHTML(lfT(`还没有${kind}引用这个${assetKind}`,`No ${String(kindEn).toLowerCase()} references this ${String(assetKindEn).toLowerCase()} yet`))}</li>`}</ul>`;
}
function assetSkillSource(a){const s=a?.source;return state.assetType==='skills'&&s&&s.provider==='skillhub'?s:null}
// An installed SkillHub skill is read-only apart from sharing: files, name and
// description come from the installed version (the server refuses edits too).
function assetMetaLocked(a){return !!assetSkillSource(a)}
function assetSkillLatest(src){return typeof skillhubLatestFor==='function'?skillhubLatestFor(src):''}
function assetSkillSourceRowsHTML(a){
  const src=assetSkillSource(a);if(!src)return '';
  const latest=assetSkillLatest(src),homepage=/^https?:\/\//i.test(src.homepage||'')?src.homepage:'';
  const date=v=>{const d=new Date(v);return v&&!Number.isNaN(d.getTime())?d.toLocaleDateString('zh-CN'):'—'};
  return `<dt>Nguồn</dt><dd>${homepage?`<a href="${escapeHTML(homepage)}" target="_blank" rel="noopener noreferrer">SkillHub · ${escapeHTML(src.slug)}</a>`:`SkillHub · ${escapeHTML(src.slug)}`}</dd><dt>Phiên bản</dt><dd>v${escapeHTML(src.version)}${latest&&latest!==src.version?` · Mới nhất v${escapeHTML(latest)}`:''}</dd><dt>Được cài đặt trong</dt><dd>${escapeHTML(date(src.installedAt))}</dd>${src.updatedAt&&src.updatedAt!==src.installedAt?`<dt>Đã cập nhật</dt><dd>${escapeHTML(date(src.updatedAt))}</dd>`:''}`;
}
function assetSkillSourceActionHTML(a){
  const src=assetSkillSource(a);if(!src||!catalogOwned(a.projectId))return '';
  const latest=assetSkillLatest(src);
  return latest&&latest!==src.version?`<button type="button" class="button primary asset-source-btn" data-skillhub-source-update>${huiIcon('refresh')}${escapeHTML(lfT(`更新到 v${latest}`,`Update to v${latest}`))}</button>`:`<button type="button" class="button hui-btn-soft asset-source-btn" data-skillhub-source-check>${huiIcon('refresh')}${lfT('检查更新','Check for updates')}</button>`;
}
function assetOverviewCardHTML(a){
  const readonly=!catalogOwned(a.projectId);
  return `<h4>概览</h4><dl class="asset-kv"><dt>归属</dt><dd>${readonly?assetProjectNameHTML(a):'本项目'}</dd><dt>共享</dt><dd>${readonly?'其他项目共享':a.shared?'已共享':'未共享'}</dd>${assetIsBuiltin(a)?'<dt>类型</dt><dd>内置</dd>':''}${assetSkillSourceRowsHTML(a)}</dl>${assetSkillSourceActionHTML(a)}`;
}
function bindAssetSourceActions(a){
  const card=$('#assetForm [data-asset-overview]');if(!card||!assetSkillSource(a))return;
  const up=card.querySelector('[data-skillhub-source-update]');if(up)up.onclick=()=>typeof openSkillhubUpdate==='function'&&openSkillhubUpdate(a,{latest:assetSkillLatest(a.source),opener:up});
  const check=card.querySelector('[data-skillhub-source-check]');if(check)check.onclick=()=>typeof checkSkillhubUpdate==='function'&&checkSkillhubUpdate(a,check);
}
function refreshAssetAside(a){
  const refs=$('#assetForm [data-asset-refs]');if(refs)refs.innerHTML=assetRefsCardHTML(a);
  const overview=$('#assetForm [data-asset-overview]');if(overview){overview.innerHTML=assetOverviewCardHTML(a);bindAssetSourceActions(a)}
  if(state.assetType==='skills'){refreshSkillFileTree();const summary=$('#assetForm [data-skill-summary]');if(summary)summary.innerHTML=skillFileSummary(a)}
}
function renderAssetDetail({force=false}={}){
  const a=assetCurrent();if(!a)return;
  const key=`${state.assetType}:${state.selectedAsset}`,same=key===state.assetDetailKey;
  renderAssetDetailHead(a);
  if(same&&state.assetDirty&&!force){refreshAssetAside(a);return}
  state.assetDetailKey=key;
  renderAssetForm(a);
}
function markAssetDirty(){
  if(!state.selectedAsset||(state.selectedAsset!=='__new__'&&!catalogOwned(assetCurrent()?.projectId)))return;
  state.assetDirty=true;$('#assetDetailHead [data-asset-dirty]')?.removeAttribute('hidden');
}
function scrollAssetTop(){
  for(let el=$('#assetsView');el;el=el.parentElement)if(el.scrollTop)el.scrollTop=0;
  window.scrollTo?.(0,0);
}
async function confirmAssetLeave(){
  if(!state.selectedAsset||!state.assetDirty||!isProjectSharedAsset(activeViewName()))return true;
  const ok=await afConfirm({title:lfT("Thay đổi chưa được lưu",'Unsaved changes'),message:lfT(`Hiện tại${assetKindLabel()}Có những thay đổi chưa được lưu. Việc rời đi sẽ loại bỏ những thay đổi này. Tiếp tục?`,`This ${assetKindLabelEn()} has unsaved changes. Leaving discards them. Continue?`),confirmText:"Bỏ cuộc và ra đi",danger:true});
  if(ok)state.assetDirty=false;
  return ok;
}
async function createConversationSandbox(projectId){
  if(!(state.data.projects||[]).some(project=>project.id===projectId))return;
  if(!await confirmAssetLeave())return;
  if(state.projectFilter!==projectId){
    const select=$('#projectSwitcher');
    select.value=projectId;
    await select.onchange({target:select});
    if(state.projectFilter!==projectId)return;
  }
  switchView('sandboxes');
  openAssetDetail('__new__',{driver:'docker'});
}
function openAssetDetail(id,defaults={}){
  if(!id||state.selectedAsset===id)return;
  const type=state.assetType;
  if(id==='__new__'){state[assetScopeKey(type)]='project';state.assetCreateDefaults=defaults}
  state.selectedAsset=id;state.assetDirty=false;state.assetTab=null;state.assetDetailKey='';state.skillUploadStatus='';
  const next=assetViewHash(type,id);
  if(location.hash!==next)history.pushState({assetFrom:assetViewHash(type)},'',next);
  renderAssets();
  scrollAssetTop();
}
async function closeAssetDetail({force=false}={}){
  if(!state.selectedAsset)return true;
  if(!force&&!(await confirmAssetLeave()))return false;
  const type=state.assetType,list=assetViewHash(type);
  const fromList=history.state?.assetFrom===list&&routePart(0)===type&&!!assetRouteId();
  resetAssetDetailState();
  if(fromList)history.back();
  else if(location.hash!==list)history.replaceState(null,'',list);
  renderAssets();
  scrollAssetTop();
  return true;
}
// A shared skill is installed into every conversation and scheduled task on
// the platform, not only offered for binding, so sharing one asks first.
const SHARED_SKILL_NOTICE="Sau khi được chia sẻ, Kỹ năng này sẽ tự động được cài đặt vào các cuộc hội thoại và tác vụ theo lịch trình của mọi người dùng trên nền tảng (bao gồm các dự án khác và các cuộc hội thoại không có dự án) và mô hình có thể gọi trực tiếp. Tiếp tục?";
function sharedSkillUnshareNotice(){
  return lfT(
    '取消共享后，后续对话和定时任务不再自动加载此技能。技能仍留在原项目；如有共享角色或共享定时任务引用，请先解除引用。',
    'After unsharing, future chats and scheduled tasks will stop loading this skill automatically. The skill stays in its project. Remove references from shared roles and scheduled tasks before unsharing.');
}
async function toggleAssetShare(id){
  const item=(state.data[state.assetType]||[]).find(x=>x.id===id);
  if(!item||!catalogOwned(item.projectId))return toast("Bạn chỉ có thể chia sẻ tài sản của dự án này");
  if(state.assetType==='skills'&&!(await afConfirm(item.shared
    ?{title:lfT('取消共享技能','Unshare skill'),message:sharedSkillUnshareNotice(),confirmText:lfT("Hủy chia sẻ",'Unshare')}
    :{title:"Kỹ năng chia sẻ",message:SHARED_SKILL_NOTICE,confirmText:"Chia sẻ"})))return;
  try{
    const saved={...item,shared:!item.shared};
    await api(`/api/${state.assetType}`,{method:'PUT',body:JSON.stringify(saved)});
    Object.assign(item,saved);
    if(state.selectedAsset===id){renderAssetDetailHead(item);refreshAssetAside(item)}
    else renderAssets();
    const agent=state.data.agents.find(a=>a.id===state.selectedAgent)||state.agentDraft;if(agent)renderAgentAssetsPanel(agent);
    toast(saved.shared?(state.assetType==='skills'?"Chia sẻ. Mọi cuộc trò chuyện và tác vụ theo lịch trình sẽ tự động cài đặt nó":"Chia sẻ. Các dự án khác có thể ràng buộc nó"):"Không chia sẻ");
  }catch(e){toast(e.message)}
}
function assetEmptyHint(){return ({rules:"Quy tắc là các hạn chế về hành vi đối với Agent, như các tiêu chuẩn hoặc lệnh cấm mã hóa. Liên kết chúng với Vai trò trong Vai trò sau khi tạo.",skills:"Kỹ năng là hướng dẫn và tệp đính kèm mà Agent tải theo yêu cầu, giống như một sổ tay khung. Liên kết chúng với Vai trò trong Vai trò sau khi tạo.",sandboxes:"Sandbox xác định môi trường cách ly trong đó các nút LOOP và không gian làm việc hội thoại được thực thi: sandbox docker đi kèm với Dockerfile riêng và sandbox gốc sử dụng các công cụ được cài đặt trên máy thực thi. Sau khi được xây dựng, hãy chọn nó trong cài đặt quy trình; bạn cũng có thể trực tiếp sử dụng cấu hình được tạo sẵn trong \"Chia sẻ\"."})[state.assetType]||''}
function assetKindLabel(){return ({rules:"Quy tắc",skills:"Kỹ năng",sandboxes:"Sandbox"})[state.assetType]||"Tài sản"}
function assetKindLabelEn(plural=false){return (plural?{rules:'rules',skills:'skills',sandboxes:'sandboxes'}:{rules:'rule',skills:'skill',sandboxes:'sandbox'})[state.assetType]||(plural?'assets':'asset')}
function assetRefKindLabel(){return ({rules:"Vai trò",skills:"Vai trò",sandboxes:"Dòng chảy"})[state.assetType]||"Tài liệu tham khảo"}
function assetRefKindLabelEn(n){return n===1?(state.assetType==='sandboxes'?'LOOP':'role'):(state.assetType==='sandboxes'?'LOOPs':'roles')}
function assetReferenceNames(a){
  if(!a?.id)return [];
  if(state.assetType==='rules')return (state.data.agents||[]).filter(x=>(x.rules||[]).includes(a.id)).map(x=>x.name||x.id);
  if(state.assetType==='skills')return (state.data.agents||[]).filter(x=>(x.skills||[]).includes(a.id)).map(x=>x.name||x.id);
  if(state.assetType==='sandboxes')return (state.data.workflows||[]).filter(x=>!catalogGeneric(x)&&x.sandboxProfileId===a.id).map(workflowDisplayName);
  return [];
}
function assetDeleteBlocked(a){
  if(!a?.id)return "Không xóa được";
  if(state.assetType==='sandboxes'&&a.id==='generic-docker')return `Sandbox tích hợp ${a.id} không thể xóa được`;
  if(a.shared)return lfT(`Chia sẻ${assetKindLabel()}không thể xóa được. Trước tiên hãy hủy chia sẻ nó`,`A shared ${assetKindLabelEn()} can't be deleted. Stop sharing it first`);
  const refs=assetReferenceNames(a);
  if(refs.length)return lfT(`${assetKindLabel()}Vẫn được tham chiếu bởi ${refs.length} mục${assetRefKindLabel()}(${refs.join('、')}), vui lòng hủy đăng ký trước`,`This ${assetKindLabelEn()} is still used by ${refs.length} ${assetRefKindLabelEn(refs.length)} (${refs.join(', ')}). Remove those references first`);
  return '';
}
async function deleteAsset(id){
  const item=(state.data[state.assetType]||[]).find(x=>x.id===id);
  if(!item)return toast("Không tìm thấy hoặc xóa tài sản");
  if(!catalogOwned(item.projectId))return toast("Bạn chỉ có thể xóa tài sản của dự án này");
  const blocked=assetDeleteBlocked(item);
  if(blocked)return toast(blocked);
  const label=assetKindLabel();
  if(!await afConfirm({title:lfT(`Xóa${label}Xác nhận`,`Delete ${assetKindLabelEn()}`),message:lfT(`Xóa${label}「${item.name}"? Hoạt động này là không thể đảo ngược.`,`Delete ${assetKindLabelEn()} "${item.name}"? This can't be undone.`),messageData:true,confirmText:"Xóa",danger:true}))return;
  try{
    await api(`/api/${state.assetType}?id=${encodeURIComponent(id)}`,{method:'DELETE'});
    state.data[state.assetType]=(state.data[state.assetType]||[]).filter(x=>x.id!==id);
    if(state.selectedAsset===id)await closeAssetDetail({force:true});
    else renderAssets();
    toast(lfT(`${label}Đã xóa`,`${assetKindLabelEn().replace(/^./,c=>c.toUpperCase())} deleted`));
  }catch(e){toast(e.message||"Xóa không thành công")}
}
function assetKind(){return assetKindLabel()}
function ruleGlobalFields(a){const on=!!a.global;return `<div class="rule-global-block"><label class="rule-global-row"><span><b>Sử dụng làm Quy tắc chung</b><small>Khi được bật, hãy chọn LOOP nào được áp dụng. Mỗi bước của các LOOP đó sẽ bao gồm Quy tắc này.</small></span><input name="global" type="checkbox" class="rule-global-input" role="switch" ${on?'checked':''}></label><div id="ruleSOPPickerWrap" class="rule-global-sops" ${on?'':'hidden'}><label>Áp dụng cho LOOP</label><div id="ruleSOPPicker" class="repo-picker"></div><div class="json-help">Thêm từ danh sách thả xuống; nhấp vào một thẻ để loại bỏ. Tất cả các bước của LOOP đã chọn đều được đưa Quy tắc này vào thời gian chạy.</div></div></div>`}
function ruleSOPChoices(){return runnableWorkflowOptions()}
function selectedRuleWorkflowIds(){try{const ids=JSON.parse($('#ruleSOPPicker')?.dataset.ids||'[]');return Array.isArray(ids)?ids:[]}catch{return []}}
function setRuleWorkflowIds(ids){const host=$('#ruleSOPPicker');if(!host)return;const known=new Set(ruleSOPChoices().map(w=>w.id));host.dataset.ids=JSON.stringify([...new Set((ids||[]).map(id=>String(id||'').trim()).filter(id=>id&&known.has(id)))]);renderRuleSOPPicker();markAssetDirty()}
function renderRuleSOPPicker(){
  const host=$('#ruleSOPPicker');if(!host)return;
  const sops=ruleSOPChoices(),selected=selectedRuleWorkflowIds(),chosen=new Set(selected);
  const leftover=sops.filter(w=>!chosen.has(w.id));
  const label=(workflow,id)=>{
    const name=workflow?.name||id,count=workflow?.nodes?.length||0;
    if(!count)return name;
    return `${name}${lfT(` · ${count} 个节点`,` · ${count} ${count===1?'step':'steps'}`)}`;
  };
  const removeTitle=escapeHTML(lfT('点击移除','Click to remove'));
  const tags=selected.map(id=>{
    const workflow=sops.find(w=>w.id===id);
    return `<button type="button" class="repo-picker-tag" data-remove-rule-sop="${escapeHTML(id)}" data-i18n-skip title="${removeTitle}">${escapeHTML(label(workflow,id))}<span aria-hidden="true">×</span></button>`;
  }).join('');
  const options=leftover.map(w=>`<option value="${escapeHTML(w.id)}" data-i18n-skip>${escapeHTML(label(w,w.id))}</option>`).join('');
  const placeholder=!sops.length?"Không có sẵn LOOP":(!leftover.length?"Tất cả đã chọn":"+ Thêm LOOP…");
  host.innerHTML=`<div class="repo-picker-field">${tags}<select class="repo-picker-select"${leftover.length?'':' disabled'}><option value="">${placeholder}</option>${options}</select></div>`;
  host.querySelectorAll('[data-remove-rule-sop]').forEach(b=>b.onclick=()=>setRuleWorkflowIds(selected.filter(id=>id!==b.dataset.removeRuleSop)));
  const select=host.querySelector('select');
  if(select)select.onchange=()=>{if(select.value)setRuleWorkflowIds([...selected,select.value])};
}
function bindRuleGlobalPicker(a){const host=$('#ruleSOPPicker');if(!host)return;const known=new Set(ruleSOPChoices().map(w=>w.id));host.dataset.ids=JSON.stringify((Array.isArray(a.workflowIds)?a.workflowIds:[]).filter(id=>known.has(id)));const toggle=document.querySelector('#assetForm [name="global"]');const wrap=$('#ruleSOPPickerWrap');const sync=()=>{if(wrap)wrap.hidden=!(toggle&&toggle.checked)};if(toggle)toggle.onchange=sync;sync();renderRuleSOPPicker()}
// seatbelt / bwrap are the per-OS forms of native; rows saved before the merge still carry them.
// Rows saved as local before it was removed read as native.
function sandboxDriverOption(driver){return ['seatbelt','bwrap','native','local'].includes(driver)?'native':'docker'}
function sandboxDriverLabel(driver){return sandboxDriverOption(driver)==='native'?"Cách ly hệ thống nhẹ":'Docker'}
function syncSandboxDriverFields(select){
  const driver=select?.value||'docker';
  select?.form?.querySelectorAll('[data-sandbox-drivers]').forEach(fields=>{
    fields.hidden=!fields.dataset.sandboxDrivers.split(' ').includes(driver);
    fields.querySelectorAll('input,textarea').forEach(input=>{input.disabled=fields.hidden||select.disabled});
  });
}
function resolveAssetSaveIdentity(items,selectedID,requestedID){if(selectedID!=='__new__'){const existing=(items||[]).find(item=>item.id===selectedID);return existing?{id:existing.id,existing,created:false}:{error:"Tài sản được chọn không còn tồn tại. Hãy làm mới và thử lại"}}if((items||[]).some(item=>item.id===requestedID))return {error:"Mã định danh đã tồn tại. Vui lòng thay đổi mã nhận dạng hoặc quay lại danh sách để mở nội dung hiện có để sửa đổi."};return {id:requestedID,existing:null,created:true}}
function assetPaneTabs(type=state.assetType){return ({rules:[['edit',"Chỉnh sửa"],['preview',"Xem trước"]],skills:[['files',"Tập tin"]],sandboxes:[['setup',"Cấu hình"]]})[type]||[['edit',"Chỉnh sửa"]]}
function assetPaneHint(type=state.assetType){return ({rules:lfT("Hỗ trợ đánh dấu",'Markdown supported'),skills:"Mỗi lần tải lên sẽ thay thế hoàn toàn tệp hiện có.",sandboxes:"Phương pháp cách ly xác định vị trí của sandbox và cách nó được thực thi."})[type]||''}
function assetFieldLabel(text,help,forId=''){return `<div class="asset-field-label">${forId?`<label for="${forId}">${escapeHTML(text)}</label>`:`<span>${escapeHTML(text)}</span>`}${help?`<button type="button" class="field-help" aria-label="${escapeHTML(/说明$/.test(text)?text:`${text}说明`)}" title="${escapeHTML(help)}">?</button>`:''}</div>`}
function sandboxContextFileHTML(path='',content=''){
  return `<div class="sandbox-context-file" data-context-file><div><input class="asset-input is-mono" data-context-path aria-label="${lfT('相对路径','Relative path')}" value="${escapeHTML(path)}" placeholder="packages.txt" spellcheck="false"><button class="button ghost small" type="button" data-context-remove>${lfT('移除文件','Remove file')}</button></div><textarea class="asset-editor is-compact" rows="3" data-context-content aria-label="${lfT('文件内容','File contents')}" spellcheck="false">\n${escapeHTML(content)}</textarea></div>`;
}
function sandboxContextFiles(form){
  const files=new Map();
  for(const row of form.querySelectorAll('[data-context-file]')){
    const input=row.querySelector('[data-context-path]');
    const path=input.value.trim(),content=row.querySelector('[data-context-content]').value;
    if(!path&&!content)continue;
    if(!path||path.includes(':')||path.includes('\\')||path.split('/').some(part=>!part||part==='.'||part==='..')){
      input.focus();
      throw new Error(lfT('请输入构建上下文中的相对文件路径，例如 scripts/setup.sh。','Enter a relative path inside the build context, such as scripts/setup.sh.'));
    }
    if(files.has(path)){
      input.focus();
      throw new Error(lfT(`文件路径「${path}」重复。`,`The file path "${path}" is duplicated.`));
    }
    files.set(path,content);
  }
  return Object.fromEntries(files);
}
function sandboxSetupHTML(a){
  const driver=sandboxDriverOption(a.driver);
  const privilegeHelp=lfT("Máy thực thi phải cho phép sandbox đặc quyền. Tiến trình trong container có thể truy cập thiết bị của máy chủ và có thể điều khiển máy thực thi.",'The execution machine must allow privileged sandboxes. Processes in the container can access host devices and may take control of the machine.');
  return `<div class="sandbox-setup">
  <section class="sandbox-card">
    <div class="sandbox-card-head">
      <div><h3>运行环境与工具链</h3><p>选择隔离方式并说明沙箱预装的语言、工具与版本。</p></div>
    </div>
    <div class="sandbox-env-grid">
      <div class="sandbox-field">
        ${assetFieldLabel("Cách ly","Docker chạy trong vùng chứa OCI. Tính năng cách ly hệ thống nhẹ chọn dây an toàn (macOS) hoặc bwrap (Linux) từ hệ điều hành của máy thực thi và chạy trên máy thực thi của người dùng, Máy chạy đám mây hoặc máy chủ nền tảng.")}
        <select name="driver" class="asset-select" aria-label="隔离方式"><option value="docker" ${driver==='docker'?'selected':''}>${sandboxDriverLabel('docker')}</option><option value="native" ${driver==='native'?'selected':''}>${sandboxDriverLabel('native')}</option></select>
      </div>
      <div class="sandbox-field">
        ${assetFieldLabel("Mô tả bộ công cụ","Agent tham khảo các công cụ và phiên bản này khi tự động chọn sandbox.",'assetSandboxToolchain')}
        <input id="assetSandboxToolchain" name="toolchain" class="asset-input" maxlength="500" value="${escapeHTML(a.toolchain||'')}" placeholder="例如 Python 3.12、uv、PostgreSQL 客户端">
      </div>
    </div>
  </section>
  <section class="sandbox-card" data-sandbox-drivers="docker">
    <div class="sandbox-card-head">
      <div><h3>容器构建与安全限制</h3><p>使用标准 Dockerfile 构建隔离镜像；内容相同的沙箱自动复用镜像缓存。</p></div>
    </div>
    <div class="sandbox-field">
      ${assetFieldLabel('Dockerfile',"Lưu vào sandbox này. Sử dụng nó để xây dựng docker khi khởi tạo sandbox để tạo hình ảnh; sandbox có cùng nội dung sẽ chia sẻ cùng một hình ảnh. Không trỏ đến thư mục kho lưu trữ hoặc tên hình ảnh được tạo sẵn.",'assetDockerfile')}
      <textarea id="assetDockerfile" name="dockerfileContent" class="asset-editor is-dockerfile" rows="9" spellcheck="false" placeholder="FROM node:22-bookworm-slim">${escapeHTML(a.dockerfile?.content||'')}</textarea>
    </div>
    <div class="sandbox-field">
      ${assetFieldLabel(lfT('构建上下文文件','Build context files'),lfT('使用相对路径。内容随 Dockerfile 保存，可在 Dockerfile 中用 COPY 引用。','Use relative paths. These files are saved with the Dockerfile and can be referenced with COPY.'))}
      <div class="sandbox-context-files" data-context-files>${Object.entries(a.dockerfile?.files||{}).map(([path,content])=>sandboxContextFileHTML(path,content)).join('')}</div>
      <button class="button ghost small" type="button" data-context-add>${huiIcon('plus')}${lfT('添加文件','Add file')}</button>
    </div>
    <div class="asset-switch-row">
      <label for="assetReadOnlyRootFS"><b>容器根文件系统只读</b><small>开启后系统目录只读、/tmp 使用内存盘，仅工作区 /workspace 可写；默认建议关闭。</small></label>
      <span class="asset-switch-controls">
        <button type="button" class="field-help" aria-label="Mô tả chỉ đọc hệ thống tệp gốc vùng chứa" title="Sau khi mở, /usr, /etc và các thư mục hệ thống khác ở chế độ chỉ đọc, /tmp sử dụng đĩa bộ nhớ tạm thời và CLI bị thiếu không thể được cài đặt tự động trong vùng chứa; không gian làm việc/không gian làm việc vẫn có thể ghi được. Nên tắt theo mặc định.">?</button>
        <input id="assetReadOnlyRootFS" name="readOnlyRootFS" type="checkbox" class="asset-switch" role="switch" ${a.readOnlyRootFS?'checked':''}>
      </span>
    </div>
    <div class="asset-switch-row">
      <label for="assetDependencyCache"><b>${lfT('保留依赖下载缓存','Keep dependency download cache')}</b><small>${lfT('同一工作区在平台机器上恢复时可复用下载。需要联网、根文件系统可写，并关闭特权模式。','Reuse downloads when the same workspace is restored on the platform host. Requires network access, a writable root filesystem and unprivileged mode.')}</small></label>
      <input id="assetDependencyCache" name="dependencyCache" type="checkbox" class="asset-switch" role="switch" ${a.dependencyCache?'checked':''}>
    </div>
    <details class="sandbox-advanced">
      <summary>${lfT("Cài đặt nâng cao",'Advanced settings')}</summary>
      <div class="sandbox-advanced-body">
        <div class="sandbox-resource-fields">
          <div>
            <label for="assetSandboxCPU" class="asset-field-label">CPU 上限（核）</label>
            <input id="assetSandboxCPU" name="cpuCores" class="asset-input" type="number" inputmode="decimal" min="0.01" max="9223372036.854" step="0.001" aria-describedby="assetSandboxResourceHint" value="${a.cpuMillicores?a.cpuMillicores/1000:''}" placeholder="默认不限">
          </div>
          <div>
            <label for="assetSandboxMemory" class="asset-field-label">内存上限（MiB）</label>
            <input id="assetSandboxMemory" name="memoryMiB" class="asset-input" type="number" inputmode="numeric" min="6" max="8796093022207" step="1" aria-describedby="assetSandboxResourceHint" value="${escapeHTML(a.memoryMiB||'')}" placeholder="默认不限">
          </div>
          <div>
            <label for="assetSandboxStorage" class="asset-field-label">${lfT('存储上限（MiB）','Storage limit (MiB)')}</label>
            <input id="assetSandboxStorage" name="storageMiB" class="asset-input" type="number" inputmode="numeric" min="1" max="8796093022207" step="1" aria-describedby="assetSandboxResourceHint" value="${escapeHTML(a.storageMiB||'')}" placeholder="${lfT('默认不限','Unlimited by default')}">
          </div>
        </div>
        <div id="assetSandboxResourceHint" class="asset-field-hint">${lfT('留空使用执行机器配置。两处都配置上限时，较低值生效。存储上限作用于容器可写层，执行机器不支持时自动跳过。','Leave blank to inherit the execution machine settings. The lower configured limit applies. The storage limit covers the container writable layer and is skipped on unsupported machines.')}</div>
        <div class="asset-switch-row">
          <label for="assetPrivileged"><b>${lfT("Chế độ đặc quyền",'Privileged mode')}</b><small>容器可访问宿主机设备，需执行机器开启特权许可。</small></label>
          <span class="asset-switch-controls">
            <button type="button" class="field-help" aria-label="${lfT("Giải thích chế độ đặc quyền",'About privileged mode')}" title="${escapeHTML(privilegeHelp)}">?</button>
            <input id="assetPrivileged" name="privileged" type="checkbox" class="asset-switch" role="switch" ${a.privileged?'checked':''}>
          </span>
        </div>
      </div>
    </details>
  </section>
  <section class="sandbox-card sandbox-native-card" data-sandbox-drivers="native">
    <div class="sandbox-native-callout">
      <span class="sandbox-native-icon" aria-hidden="true">${huiIcon('server')}</span>
      <div>
        <b>系统轻量隔离</b>
        <p>系统轻量隔离直接使用执行机器上已安装的语言和工具，系统目录只读，只有工作区可写。需要的设置（如 JAVA_HOME、代理）写进下面的环境变量。仓库从执行机器的仓库缓存共享克隆，不重复下载。</p>
      </div>
    </div>
  </section>
  <section class="sandbox-card">
    <div class="sandbox-field">
      ${assetFieldLabel("Biến môi trường","Đối tượng JSON, được phủ vào môi trường cơ sở sandbox và được lưu cùng với nội dung; không lưu thông tin xác thực ở đây. Thông tin xác thực nền tảng, HOME/TMPDIR và các biến đo từ xa có mức độ ưu tiên cao hơn.",'assetSandboxEnv')}
      <textarea id="assetSandboxEnv" name="environment" class="asset-editor is-env" rows="4" spellcheck="false" placeholder='{"NAME":"value"}'>${escapeHTML(JSON.stringify(a.environment||{},null,2))}</textarea>
    </div>
  </section>
</div>`}
function assetMainPanesHTML(a,{creating,readonly}){
  const pane=(key,body)=>`<div class="asset-tabpanel" data-asset-pane="${key}" role="tabpanel">${body}</div>`;
  if(state.assetType==='rules')return pane('edit',`<textarea name="content" class="asset-editor" rows="18" placeholder="Hành vi và các ràng buộc phải tuân theo">${escapeHTML(a.content||'')}</textarea>`)+pane('preview',`<div class="asset-md markdown-body" data-asset-preview></div>`);
  if(state.assetType==='skills'){
    if(creating)return pane('files',`<div class="asset-empty is-inline"><b>Tạo kỹ năng trước, sau đó tải file lên</b><p>Hỗ trợ các thư mục, kho lưu trữ .zip hoặc SKILL.md riêng lẻ.</p></div>`);
    const src=assetSkillSource(a),locked=readonly||!!src;
    return pane('files',`<div class="skill-upload-block">
    ${src?`<div class="asset-source-note">${huiIcon('lock')}<span>Tệp từ SkillHub v${escapeHTML(src.version)}, chỉ đọc; nếu bạn cần một phiên bản mới, vui lòng nhấp vào Cập nhật.</span></div>`:''}
    <div class="skill-upload-actions"${locked?' hidden':''}>
      <input type="file" id="skillFolderPick" webkitdirectory multiple style="display:none">
      <input type="file" id="skillZipPick" accept=".zip,application/zip,application/x-zip-compressed" style="display:none">
      <input type="file" id="skillMdPick" accept=".md,.markdown,text/markdown" style="display:none">
      <button type="button" class="button skill-upload-btn" id="skillFolderBtn">${huiIcon('folder')}Chọn thư mục</button>
      <button type="button" class="button skill-upload-btn" id="skillZipBtn">${huiIcon('download')}Tải lên .zip</button>
      <button type="button" class="button skill-upload-btn skill-upload-btn-overwrite" id="skillMdBtn">${huiIcon('doc')}Tải lên SKILL.md</button>
    </div>
    <div id="skillUploadStatus" class="skill-upload-status">${state.skillUploadStatus||''}</div>
    ${skillFileRowsHTML(a)}
    ${locked?'':`<div class="json-help">Mỗi lần tải lên là một<b>thay thế hoàn toàn</b>: một thư mục/zip thay thế tất cả các file; tải lên SKILL.md thôi yêu cầu xác nhận thì Skill<b>chỉ giữ lại SKILL.md đó</b>。单文件 ≤10MB，最多 500 个，单技能 ≤64MB。<b>zip tự động giải nén và giữ lại bit thực thi</b>;markdown/code/pictures có thể được xem trước trực tiếp.</div>`}
  </div>`);
  }
  if(state.assetType==='sandboxes')return pane('setup',sandboxSetupHTML(a));
  return '';
}
function assetBasicFieldsHTML(a,{creating,readonly}){
  const kind=assetKindLabel(),kindEn=typeof lfTranslateExact==='function'?lfTranslateExact(kind):kind;
  const name=readonly?assetDisplayName(a):a.name||'';
  let html=`<label class="asset-field-label" for="assetFieldName">名称</label><input id="assetFieldName" name="name" class="asset-input" value="${escapeHTML(name)}" required placeholder="${escapeHTML(lfT(`给${kind}起个名字`,`Name this ${String(kindEn).toLowerCase()}`))}"><label class="asset-field-label" for="assetFieldId">标识</label><input id="assetFieldId" name="id" class="asset-input is-mono" value="${escapeHTML(a.id||'')}" required ${creating?'placeholder="如 loopforge-core"':'readonly aria-readonly="true"'}><div class="asset-field-hint">${creating?'创建后不可修改，用于资产引用。':'标识用于资产引用，创建后不可修改。'}</div><label class="asset-field-label" for="assetFieldDesc">描述</label><input id="assetFieldDesc" name="description" class="asset-input" value="${escapeHTML(a.description||'')}" placeholder="一句话说明用途">`;
  if(state.assetType==='rules')html+=`<label class="asset-field-label" for="assetFieldPriority">Ưu tiên</label><input id="assetFieldPriority" name="priority" class="asset-input" type="number" value="${a.priority||100}"><div class="asset-field-hint">Giá trị càng lớn thì càng được tiêm trước.</div>${ruleGlobalFields(a)}`;
  return html;
}
function assetAsideHTML(a,{creating,readonly}){
  return `<section class="asset-side-card"><h4>基本信息</h4>${assetBasicFieldsHTML(a,{creating,readonly})}</section>${creating?'':`<section class="asset-side-card" data-asset-refs>${assetRefsCardHTML(a)}</section><section class="asset-side-card" data-asset-overview>${assetOverviewCardHTML(a)}</section>`}`;
}
function setAssetTab(key){
  const f=$('#assetForm');if(!f)return;
  const tabs=assetPaneTabs();if(!tabs.some(([k])=>k===key))key=tabs[0][0];
  state.assetTab=key;
  f.querySelectorAll('[data-asset-tab]').forEach(b=>{const on=b.dataset.assetTab===key;b.classList.toggle('active',on);b.setAttribute('aria-selected',String(on))});
  f.querySelectorAll('[data-asset-pane]').forEach(p=>p.hidden=p.dataset.assetPane!==key);
  if(key==='preview'){const host=f.querySelector('[data-asset-preview]');const text=f.elements.content?.value||'';if(host)host.innerHTML=text.trim()?renderMarkdown(text):"<p class=\"asset-md-empty\">Chưa có nội dung</p>"}
}
function renderAssetForm(a){
  a=window.lfLocalizeDefinition?.(a)||a;
  const f=$('#assetForm');if(!f||!a)return;
  const creating=state.selectedAsset==='__new__',readonly=!creating&&!catalogOwned(a.projectId);
  const tabs=assetPaneTabs(),kind=assetKindLabel();
  const summary=state.assetType==='skills'&&!creating?`<span data-skill-summary>${skillFileSummary(a)}</span>`:'';
  const save=readonly||(!creating&&assetMetaLocked(a))?'':`<div class="asset-panel-foot"><button type="submit" class="button primary">${creating?`${huiIcon('plus')}创建${escapeHTML(kind)}`:`${huiIcon('save')}保存修改`}</button></div>`;
  f.innerHTML=`<section class="asset-panel asset-main"><div class="asset-panel-head"><div class="asset-pane-tabs" role="tablist" aria-label="${escapeHTML(kind)}内容">${tabs.map(([k,label])=>`<button type="button" role="tab" data-asset-tab="${k}">${escapeHTML(label)}</button>`).join('')}</div><span class="asset-panel-hint">${summary||escapeHTML(assetPaneHint())}</span></div><div class="asset-stage">${assetMainPanesHTML(a,{creating,readonly})}</div>${save}</section><aside class="asset-aside">${assetAsideHTML(a,{creating,readonly})}</aside>`;
  f.querySelectorAll('[data-asset-tab]').forEach(b=>b.onclick=()=>setAssetTab(b.dataset.assetTab));
  setAssetTab(state.assetTab||tabs[0][0]);
  if(state.assetType==='rules')bindRuleGlobalPicker(a);
  if(state.assetType==='sandboxes'){
    f.elements.driver.onchange=()=>syncSandboxDriverFields(f.elements.driver);
    syncSandboxDriverFields(f.elements.driver);
    const advanced=f.querySelector('.sandbox-advanced');
    advanced?.addEventListener('invalid',()=>{advanced.open=true},true);
    f.querySelectorAll('.field-help').forEach(button=>button.addEventListener('click',event=>window.HuiTooltip?.show(event.currentTarget)));
    const cache=f.elements.dependencyCache;
    if(cache){
      const security=[f.elements.readOnlyRootFS,f.elements.privileged];
      const syncCache=()=>{
        cache.disabled=readonly||security.some(input=>input.checked);
        if(cache.disabled&&!readonly)cache.checked=false;
      };
      security.forEach(input=>input.addEventListener('change',syncCache));
      syncCache();
    }
    const files=f.querySelector('[data-context-files]'),add=f.querySelector('[data-context-add]');
    if(add){
      add.disabled=readonly;
      add.onclick=()=>{
        files.insertAdjacentHTML('beforeend',sandboxContextFileHTML());
        files.lastElementChild.querySelector('[data-context-path]').focus();
        markAssetDirty();
      };
    }
    files?.addEventListener('click',event=>{
      const remove=event.target.closest('[data-context-remove]');
      if(readonly||!remove)return;
      remove.closest('[data-context-file]').remove();
      markAssetDirty();
    });
    if(readonly)files?.querySelectorAll('[data-context-remove]').forEach(button=>button.disabled=true);
  }
  f.querySelectorAll('select.asset-select').forEach(sel=>window.enhanceSelect?.(sel));
  if(readonly)f.querySelectorAll('input,textarea,select,.repo-picker-tag').forEach(el=>{if(el.type!=='file')el.disabled=true});
  else if(!creating&&assetMetaLocked(a))['name','description'].forEach(name=>{const el=f.elements[name];if(el){el.readOnly=true;el.setAttribute('aria-readonly','true');el.title='来自 SkillHub，只读'}});
  if(state.assetType==='skills'&&!creating){skillUploadButtons(readonly||!!assetSkillSource(a));bindAssetSourceActions(a)}
}
function fmtBytes(n){n=Number(n)||0;if(n<1024)return n+' B';if(n<1024*1024)return (n/1024).toFixed(1)+' KB';return (n/1024/1024).toFixed(1)+' MB'}
function skillFileSummaryText(skill){
  const refs=skill.fileRefs||[];
  const totalBytes=refs.reduce((total,file)=>total+(file.size||0),0);
  return `${refs.length} 个文件 · ${fmtBytes(totalBytes)}`;
}
function skillFileSummary(skill){
  return `<span class="chip">${skillFileSummaryText(skill)}</span>`;
}
function skillFileIcon(path){
  const ext=path.toLowerCase().split('.').pop()||'';
  if(['md','markdown'].includes(ext))return 'MD';
  if(['png','jpg','jpeg','gif','webp','svg'].includes(ext))return 'IMG';
  if(['json','yaml','yml','toml','xml'].includes(ext))return '{}';
  if(['sh','bash','py','js','ts','go','rs','css','html','sql','lua','rb','java','c','cpp','h'].includes(ext))return '<>';
  if(['zip','tar','gz','tgz','bz2','xz'].includes(ext))return 'ZIP';
  return '📄';
}
function skillFilePreviewable(path){
  const ext=path.toLowerCase().split('.').pop()||'';
  return ['md','markdown','txt','log','json','yaml','yml','xml','sh','bash','py','js','ts','go','rs','css','html','sql','lua','rb','java','c','cpp','h','png','jpg','jpeg','gif','webp','svg'].includes(ext);
}
function skillFileLang(path){
  const ext=path.toLowerCase().split('.').pop()||'';
  const m={sh:'bash',bash:'bash',py:'python',js:'javascript',ts:'typescript',go:'go',rs:'rust',rb:'ruby',lua:'lua',java:'java',c:'c',cpp:'cpp',h:'c',yaml:'yaml',yml:'yaml',toml:'toml',xml:'xml',json:'json',sql:'sql',md:'markdown',markdown:'markdown',html:'html',css:'css',svg:'xml'};
  return m[ext]||'TEXT';
}
function selectedSkill(){return (state.data.skills||[]).find(x=>x.id===state.selectedAsset)||null}
function skillWriteBlocked(){const skill=selectedSkill();return !skill||catalogForeign(skill.projectId)||!!assetSkillSource(skill)}
function refreshSkillFileTree(){
  const skill=selectedSkill();
  const host=$('#skillFileTree')||$('#assetForm .skill-upload-block > .empty-inline');
  if(!host||!skill)return;
  host.outerHTML=skillFileRowsHTML(skill);
}
function skillFileRowsHTML(a){
  const refs=a.fileRefs||[];
  if(!refs.length)return "<p class=\"empty-inline\">Chưa có tập tin nào. Chọn một thư mục hoặc zip để tải lên tự động.</p>";
  const base=`/api/skills/${encodeURIComponent(a.id)}/files`;
  const readonly=catalogForeign(a.projectId)||!!assetSkillSource(a);
  if(!(state.skillTreeCollapsed instanceof Set))state.skillTreeCollapsed=new Set();
  // 构建 VS Code 风格文件树：目录可折叠，文件带预览/下载；本项目技能才显示删除
  const root={dirs:{},files:[]};
  refs.forEach(r=>{
    const segs=r.path.split('/');
    let node=root;
    for(let i=0;i<segs.length-1;i++){
      const seg=segs[i];
      if(!node.dirs[seg])node.dirs[seg]={dirs:{},files:[]};
      node=node.dirs[seg];
    }
    node.files.push(r);
  });
  const countFiles=node=>{
    let n=node.files.length;
    Object.values(node.dirs).forEach(d=>n+=countFiles(d));
    return n;
  };
  const html=[];
  (function render(node,depth,prefix){
    Object.keys(node.dirs).sort((x,y)=>x.localeCompare(y)).forEach(d=>{
      const child=node.dirs[d];
      const full=prefix+d;
      const collapsed=state.skillTreeCollapsed.has(full);
      html.push(`<div class="skill-tree-row" data-tree-toggle="${escapeHTML(full)}" style="padding-left:${depth*14+4}px"><span class="skill-tree-caret">${collapsed?'▸':'▾'}</span><span class="skill-file-icon">📁</span><code class="skill-tree-dirname">${escapeHTML(d)}/</code><span class="chip">${countFiles(child)}</span></div>`);
      if(!collapsed){
        html.push('<div class="skill-tree-children">');
        render(child,depth+1,full+'/');
        html.push('</div>');
      }
    });
    node.files.sort((x,y)=>x.path.localeCompare(y.path)).forEach(r=>{
      const name=r.path.split('/').pop();
      const url=`${base}/${r.path.split('/').map(encodeURIComponent).join('/')}`;
      const canPreview=skillFilePreviewable(r.path);
      html.push(`<div class="skill-file-row" style="padding-left:${depth*14+18}px" title="${escapeHTML(r.path)}"><span class="skill-file-icon">${skillFileIcon(r.path)}</span><code class="skill-file-path">${escapeHTML(name)}</code><span class="chip">${fmtBytes(r.size)}</span>${(r.mode&0o111)?"<span class=\"chip\">Có thể thực thi được</span>":''}<button type="button" class="skill-file-preview" data-skill-file-preview="${escapeHTML(r.path)}" title="预览" ${canPreview?'':'disabled'}>预览</button><a href="${url}" download title="下载">下载</a>${readonly?'':`<button type="button" class="skill-file-del" data-skill-file-del="${escapeHTML(r.path)}" title="删除">×</button>`}</div>`);
    });
  })(root,0,'');
  return `<div id="skillFileTree" class="skill-file-list skill-file-tree">${html.join('')}</div>`;
}
function setSkillUploadStatus(html){
  state.skillUploadStatus=html||'';
  const el=$('#skillUploadStatus');
  if(el)el.innerHTML=state.skillUploadStatus;
}
function skillUploadButtons(disabled){
  ['skillFolderBtn','skillZipBtn','skillMdBtn','skillFolderPick','skillZipPick','skillMdPick'].forEach(id=>{
    const el=$('#'+id); if(el)el.disabled=!!disabled;
  });
}
let skillUploadLastStart=0;
async function uploadSkillFiles(input){
  const now=Date.now();
  if(now-skillUploadLastStart<800)return; // change + 轮询双触发去重
  skillUploadLastStart=now;
  const files=[...(input.files||[])];
  if(input)input.value='';
  if(!files.length)return toast("Không có tập tin nào được đọc. Vui lòng chọn lại");
  const id=state.selectedAsset;
  if(state.selectedAsset==='__new__')return toast("Lưu kỹ năng trước khi upload file");
  if(skillWriteBlocked())return toast("Tài sản được chia sẻ ở chế độ chỉ đọc");
  const totalBytes=files.reduce((s,f)=>s+f.size,0);
  const totalLabel=fmtBytes(totalBytes);
  skillUploadButtons(true);

  // 取消控制：读文件阶段用标志位，fetch 阶段用 AbortController
  let cancelled=false;
  const ctrl=new AbortController();
  const cancelBtnHTML="<button type=\"button\" class=\"skill-upload-cancel\">Hủy</button>";
  const renderRow=(label,pct)=>`<div class="skill-upload-progress"><span>${label}</span><div class="skill-upload-bar ${pct<0?'indeterminate':''}"><i style="width:${Math.max(0,pct<0?30:pct)}%"></i></div><b class="skill-upload-pct">${pct<0?'···':`${pct}%`}</b>${cancelBtnHTML}</div>`;
  const bindCancel=()=>{const b=$('#skillUploadStatus .skill-upload-cancel');if(b)b.onclick=()=>{cancelled=true;ctrl.abort();toast("Đã hủy tải lên")}};
  const setStatusRow=(label,pct)=>{setSkillUploadStatus(renderRow(label,pct));bindCancel()};

  const buildFd=parts=>{
    const fd=new FormData();
    // 相对路径走并行 paths 字段：multipart 的 filename 会被服务端只保留 basename。
    parts.forEach(p=>{fd.append('paths',p.path);fd.append('files',p.blob,p.path.split('/').pop())});
    return fd;
  };
  const finishOk=data=>{
    const i=(state.data.skills||[]).findIndex(x=>x.id===id);
    if(i>=0)state.data.skills[i]=data;else state.data.skills.push(data);
    const summary=`已替换为 ${skillFileSummaryText(data)}`;
    setSkillUploadStatus(`<div class="skill-upload-ok">✓ ${summary}（${new Date().toLocaleTimeString()}）</div>`);
    renderAssets();renderProperties();
    toast(summary,'ok');
  };
  const showFail=err=>{
    setSkillUploadStatus(`<div class="skill-upload-err">✕ ${escapeHTML(err.message)}. Các tập tin hiện có không thay đổi.</div>`);
    toast(err.message,'err',8000);
  };

  // ===== 方式 A：先逐文件读入内存（8 并发，单文件 3s 超时） =====
  const parts=new Array(files.length);
  let done=0, readBytes=0, readErr=null;
  const queue=files.map((_,idx)=>idx);
  setStatusRow(lfT(`Đọc 0/${files.length} tập tin`,`Reading 0/${files.length} files`),-1);
  const readWithTimeout=async(f,ms)=>{
    let timer;
    const timeoutP=new Promise((_,rej)=>{timer=setTimeout(()=>rej(new Error('__read_timeout__')),ms)});
    const buf=await Promise.race([f.arrayBuffer(),timeoutP]).finally(()=>clearTimeout(timer));
    return buf;
  };
  const workers=Array.from({length:Math.min(8,files.length)},async()=>{
    while(queue.length&&!cancelled&&!readErr){
      const idx=queue.shift();
      const f=files[idx];
      const rel=f.webkitRelativePath||f.name;
      let buf;
      try{
                buf=await readWithTimeout(f,3000);
      }catch(err){
        if(err.message==='__read_timeout__'){
          readErr=new Error(lfT(`Đã hết thời gian đọc tệp:${rel}. Việc đọc nội dung tệp của trình duyệt bị chặn bởi phần mềm hệ thống/bảo mật và sẽ cố gắng truyền trực tiếp.`,`Timed out reading ${rel}. Browser file access may be blocked; trying streaming upload.`));
        }else{
          readErr=new Error(lfT(`Không thể đọc tệp:${rel}（${err.message}）`,`Failed to read ${rel} (${err.message})`));
        }
        return;
      }
      parts[idx]={path:rel,blob:new Blob([buf])};
      done++;readBytes+=buf.byteLength;

      setStatusRow(lfT(`Đọc sách ${done}/${files.length} tập tin · đọc ${fmtBytes(readBytes)}`,`Reading ${done}/${files.length} files · ${fmtBytes(readBytes)} read`),-1);
    }
  });
  try{await Promise.all(workers)}
  catch(err){if(!readErr)readErr=new Error(`Lỗi khi đọc:${err.message}`)}
  if(cancelled){
    setSkillUploadStatus("<div class=\"skill-upload-err\">Tải lên bị hủy. Các tập tin hiện có không thay đổi.</div>");
    skillUploadButtons(false);
    return;
  }

  let fetchP=null;
  if(!readErr){
    const fd=buildFd(parts);
    fetchP=fetch(`/api/skills/${encodeURIComponent(id)}/files`,{method:'POST',body:fd,signal:ctrl.signal});
  }else{
    // ===== 方式 B（降级）：流式直传原始 File，由浏览器网络进程读取 =====
    setStatusRow(lfT(`Đọc bị chặn. Đang thử tải lên trực tuyến ${files.length} hồ sơ…`,`Read blocked; trying direct stream upload for ${files.length} ${files.length===1?'file':'files'}…`),-1);
    const fd=buildFd(files.map(f=>({path:f.webkitRelativePath||f.name,blob:f})));
    fetchP=fetch(`/api/skills/${encodeURIComponent(id)}/files`,{method:'POST',body:fd,signal:ctrl.signal});
  }

  // ===== 上传等待：模拟进度 + 看门狗 15s 必给结论 =====
  let fakePct=8;
  const ticker=setInterval(()=>{
    fakePct=Math.min(88,fakePct+Math.random()*10+4);
    setStatusRow(`Đang tải lên ${Math.round(fakePct)}% · ${files.length} tập tin · ${totalLabel}`,Math.round(fakePct));
  },220);
  const watchdog=setTimeout(()=>{
    ctrl.abort();
    setSkillUploadStatus("<div class=\"skill-upload-err\">✕ Quá trình tải lên chưa hoàn tất trong hơn 15 giây và đã bị hủy bỏ. Việc đọc/gửi file của trình duyệt bị môi trường chặn (thường gặp trong các phần mềm quản lý bảo mật). Các tập tin hiện có không thay đổi.</div>");
  },15000);
  try{
    const res=await fetchP;
    clearTimeout(watchdog);clearInterval(ticker);

    const data=await res.json().catch(()=>({}));
    if(!res.ok)throw new Error(data.error||`HTTP ${res.status}`);
    finishOk(data);
  }catch(err){
    clearTimeout(watchdog);clearInterval(ticker);
    if(cancelled||err.name==='AbortError'){
      if(!cancelled)setSkillUploadStatus("<div class=\"skill-upload-err\">✕ Quá trình tải lên chưa hoàn tất trong hơn 15 giây và đã bị hủy bỏ. Việc đọc/gửi file của trình duyệt bị môi trường chặn (thường gặp trong các phần mềm quản lý bảo mật). Các tập tin hiện có không thay đổi.</div>");
      else setSkillUploadStatus("<div class=\"skill-upload-err\">Tải lên bị hủy. Các tập tin hiện có không thay đổi.</div>");
    }else{
      showFail(err);
    }
  }finally{
    skillUploadButtons(false);
  }
}
let skillMdUploadLastStart=0;
async function uploadSkillMd(input){
  const now=Date.now();
  if(now-skillMdUploadLastStart<800)return;
  skillMdUploadLastStart=now;
  const files=[...(input.files||[])];
  if(input)input.value='';
  if(!files.length)return toast("Không có tập tin nào được đọc. Vui lòng chọn lại");
  const file=files[0];
  const lower=(file.name||'').toLowerCase();
  if(!lower.endsWith('.md')&&!lower.endsWith('.markdown'))return toast("Chọn tệp SKILL.md hoặc tệp .md");
  if(file.size>SKILL_FILE_MAX_BYTES)return toast("SKILL.md vượt quá giới hạn 10MB",'err');
  const id=state.selectedAsset;
  if(!id||id==='__new__')return toast("Lưu kỹ năng trước khi upload file");
  if(skillWriteBlocked())return toast("Tài sản được chia sẻ ở chế độ chỉ đọc");
  const skill=(state.data.skills||[]).find(x=>x.id===id)||{};
  const extra=(skill.fileRefs||[]).length;
  const ok=await afConfirm({
    title:"Thay đổi mang tính hủy diệt",
    message:extra
      ?`Đây là một thay đổi mang tính phá hủy: sau khi tải lên, Kỹ năng chỉ giữ lại SKILL.md và ${extra} các tệp (bao gồm tập lệnh, tài liệu và các tài nguyên khác) sẽ bị xóa. Không thể hoàn tác việc này.`
      :"Đây là một thay đổi mang tính hủy diệt: sau khi tải lên, Kỹ năng chỉ giữ lại SKILL.md này. Không thể hoàn tác việc này.",
    confirmText:"Ghi đè",
    cancelText:"Hủy",
    danger:true
  });
  if(!ok)return;
  skillUploadButtons(true);
  setSkillUploadStatus("<div class=\"skill-upload-progress\"><span>Chỉ ghi đè bằng SKILL.md…</span><div class=\"skill-upload-bar indeterminate\"><i></i></div><b class=\"skill-upload-pct\">···</b></div>");
  try{
    const fd=new FormData();
    fd.append('paths','SKILL.md');
    fd.append('files',file,'SKILL.md');
    const res=await fetch(`/api/skills/${encodeURIComponent(id)}/files`,{method:'POST',body:fd});
    const data=await res.json().catch(()=>({}));
    if(!res.ok)throw new Error(data.error||`HTTP ${res.status}`);
    const i=(state.data.skills||[]).findIndex(x=>x.id===id);
    if(i>=0)state.data.skills[i]=data;else state.data.skills.push(data);
    setSkillUploadStatus(`<div class="skill-upload-ok">✓ Ghi đè chỉ vào SKILL.md · ${fmtBytes(file.size)}（${new Date().toLocaleTimeString()}）</div>`);
    renderAssets();renderProperties();
    toast("Chỉ ghi đè bằng SKILL.md",'ok');
  }catch(err){
    setSkillUploadStatus(`<div class="skill-upload-err">✕ ${escapeHTML(err.message)}. Các tập tin hiện có không thay đổi.</div>`);
    toast(err.message,'err',8000);
  }finally{
    skillUploadButtons(false);
  }
}
async function deleteSkillFile(path){
  if(!path)return;
  if(!await afConfirm({title:"Xóa tập tin",message:`Xóa ${path} ? Không thể hoàn tác việc này.`,confirmText:"Xóa",danger:true}))return;
  const id=state.selectedAsset;
  try{
    const res=await fetch(`/api/skills/${encodeURIComponent(id)}/files/${path.split('/').map(encodeURIComponent).join('/')}`,{method:'DELETE'});
    const data=await res.json().catch(()=>({}));
    if(!res.ok)throw new Error(data.error||`HTTP ${res.status}`);
    const i=(state.data.skills||[]).findIndex(x=>x.id===id);
    if(i>=0)state.data.skills[i]=data;
    renderAssets();renderProperties();
    toast("Tệp đã bị xóa",'ok');
  }catch(err){toast(err.message,'err')}
}
async function openSkillFilePreview(skill, path, opener){
  if(!path)return toast("Không thể xem trước: thiếu đường dẫn tệp",'err');
  if(!skill)return toast("Không thể xem trước: chưa chọn Kỹ năng",'err');
  const ref=(skill.fileRefs||[]).find(r=>r.path===path)||{};
  const url=`/api/skills/${encodeURIComponent(skill.id)}/files/${path.split('/').map(encodeURIComponent).join('/')}`;
  const host=$('#artifactPreview');
  if(!host)return toast("Cửa sổ xem trước không khả dụng",'err');
  const signal=openArtifactPreview({
    title:path.split('/').pop(),icon:skillFileIcon(path),details:[path],
    url,action:"Tải xuống",download:true,loading:"Đang tải tập tin…",opener,
  });
  try{
    const res=await fetch(url,{signal});
    if(!res.ok)throw new Error(`HTTP ${res.status}`);
    const blob=await res.blob();
    const ext=(path.split('.').pop()||'').toLowerCase();
    const isImg=['png','jpg','jpeg','gif','webp','svg'].includes(ext);
    const isHtml=['html','htm'].includes(ext);
    const isMd=['md','markdown'].includes(ext);
    const canPreview=isHtml||isMd;
    let viewMode=canPreview?'preview':'source';
    let viewport='desktop';
    const text=isImg?'':await blob.text();
    if(signal.aborted)return;
    const objectURL=isImg?URL.createObjectURL(blob):'';
    if(objectURL)signal.addEventListener('abort',()=>URL.revokeObjectURL(objectURL),{once:true});
    const lang=skillFileLang(path);
    const iconEl=$('#artifactPreviewHeading .artifact-preview-icon');
    if(iconEl&&isHtml){iconEl.textContent='HTML';iconEl.classList.add('is-html')}
    function renderModal(){
      const vpSwitch=isHtml&&viewMode==='preview'?`<div class="req-proto-vp-group artifact-proto-vp" role="group" aria-label="预览视口"><button type="button" class="button quiet small${viewport==='desktop'?' is-active':''}" data-vp="desktop">桌面</button><button type="button" class="button quiet small${viewport==='tablet'?' is-active':''}" data-vp="tablet">平板</button><button type="button" class="button quiet small${viewport==='mobile'?' is-active':''}" data-vp="mobile">手机</button></div>`:'';
      const body=isImg
        ? `<div class="artifact-body"><img src="${objectURL}" alt="${escapeHTML(path)}" style="max-width:100%"></div>`
        : isHtml&&viewMode==='preview'
          ? `<div class="artifact-body is-html-preview"><div class="req-proto-stage is-${viewport}"><iframe class="req-proto-frame" title="${escapeHTML(path)}"></iframe></div></div>`
          : viewMode==='preview'
            ? `<div class="artifact-body"><div class="markdown-body">${renderMarkdown(text)}</div></div>`
            : `<div class="artifact-body"><pre class="artifact-content">${highlightCode(text, lang)}</pre></div>`;
      host.innerHTML=`<div class="artifact-preview-toolbar"><div class="artifact-toolbar-left">${canPreview?`<div class="artifact-view-mode"><button type="button" class="artifact-mode-btn ${viewMode==='preview'?'active':''}" data-mode="preview">${isHtml?'交互预览':'渲染预览'}</button><button type="button" class="artifact-mode-btn ${viewMode==='source'?'active':''}" data-mode="source">源码</button></div>`:''}${vpSwitch}<div class="artifact-evidence-badges"><span>SHA-256: <code>${escapeHTML((ref.sha256||'—').slice(0,16))}${(ref.sha256||'').length>16?'…':''}</code></span><span>${fmtBytes(ref.size||blob.size||0)}</span></div></div></div>${body}`;
      if(isHtml&&viewMode==='preview'){
        const frame=host.querySelector('.req-proto-frame');
        if(frame&&typeof mountSandboxedHtmlFrame==='function')mountSandboxedHtmlFrame(frame,{source:text});
        host.querySelectorAll('[data-vp]').forEach(btn=>{
          btn.onclick=()=>{
            viewport=btn.dataset.vp;
            host.querySelectorAll('[data-vp]').forEach(b=>b.classList.toggle('is-active',b===btn));
            const stage=host.querySelector('.req-proto-stage');
            if(stage)stage.className=`req-proto-stage is-${viewport}`;
          };
        });
      }else if(isMd&&viewMode==='preview'&&typeof enhanceMarkdownHtmlBlocks==='function'){
        enhanceMarkdownHtmlBlocks(host);
      }
      host.querySelectorAll('.artifact-mode-btn').forEach(btn=>btn.onclick=()=>{
        viewMode=btn.dataset.mode;
        renderModal();
        host.querySelector('.artifact-mode-btn.active').focus();
      });
    }
    renderModal();
  }catch(err){
    if(signal.aborted)return;
    host.innerHTML=`<div class="artifact-loading">Xem trước không thành công:${escapeHTML(err.message)}</div>`;
    toast(err.message,'err');
  }
}
async function saveAsset(e){e.preventDefault();const f=e.currentTarget,items=state.data[state.assetType]||[],projectScoped=isProjectSharedAsset(state.assetType),identity=resolveAssetSaveIdentity(items,state.selectedAsset,f.elements.id.value.trim());if(identity.error)return toast(identity.error);const existing=identity.existing;if(existing&&projectScoped&&catalogForeign(existing.projectId))return toast("Tài sản được chia sẻ ở chế độ chỉ đọc");if(existing&&assetMetaLocked(existing))return toast('来自 SkillHub 的技能只读；如需新版本请点更新');let value={id:identity.id,name:f.elements.name.value.trim(),description:f.elements.description.value,projectId:existing?(existing.projectId||''):(state.projectFilter||''),shared:projectScoped&&!!existing?.shared};if(!value.id||!value.name)return toast("Bắt buộc phải có ID và tên");try{
  if(state.assetType==='rules'){const global=!!f.elements.global?.checked;Object.assign(value,{priority:Number(f.elements.priority.value),content:f.elements.content.value,global,workflowIds:global?selectedRuleWorkflowIds():[]})}
  if(state.assetType==='skills'){/* 文件经独立上传接口承载；此处只提交元数据。服务端会强制保留 Content/Files/FileRefs。 */}
  if(state.assetType==='sandboxes'){
    const driver=f.elements.driver.value;
    const sandbox={driver,toolchain:f.elements.toolchain.value.trim(),environment:JSON.parse(f.elements.environment.value||'{}')};
    if(driver==='docker'){
      sandbox.dockerfile={content:f.elements.dockerfileContent.value,files:sandboxContextFiles(f)};
      sandbox.readOnlyRootFS=f.elements.readOnlyRootFS.checked;
      if(f.elements.dependencyCache?.checked&&!f.elements.dependencyCache.disabled)sandbox.dependencyCache=true;
      sandbox.privileged=f.elements.privileged.checked;
      if(f.elements.cpuCores.value)sandbox.cpuMillicores=Math.round(Number(f.elements.cpuCores.value)*1000);
      if(f.elements.memoryMiB.value)sandbox.memoryMiB=Number(f.elements.memoryMiB.value);
      if(f.elements.storageMiB.value)sandbox.storageMiB=Number(f.elements.storageMiB.value);
    }
    Object.assign(value,sandbox);
  }
  const endpoints={rules:'rules',skills:'skills',sandboxes:'sandboxes'};await api(`/api/${endpoints[state.assetType]}`,{method:'PUT',body:JSON.stringify(value)});const i=items.findIndex(x=>x.id===value.id);if(state.assetType==='skills'&&existing)value={...existing,...value,fileRefs:existing.fileRefs||[],content:existing.content||'',files:existing.files||{}};if(i>=0)items[i]=value;else items.push(value);state.selectedAsset=value.id;state.assetDirty=false;
  if(identity.created){history.replaceState(history.state,'',assetViewHash(state.assetType,value.id));state.assetDetailKey='';renderAssets()}
  else{renderAssetDetailHead(value);refreshAssetAside(value)}
  renderWorkflowMeta();renderProperties();toast(identity.created?"Tài sản được tạo":"Đã lưu thay đổi tài sản");
  }catch(err){toast(err.message)}
}
