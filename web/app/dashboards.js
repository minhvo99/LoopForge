function percent(n){return `${Number(n||0).toFixed(0)}%`}
function formatTimestamp(value){
  if(!value)return '';
  const d=new Date(value);
  if(!Number.isFinite(d.getTime())||d.getFullYear()<1970)return '';
  return d.toLocaleString();
}
function duration(ms){ms=Number(ms||0);if(!ms)return '—';if(ms<1000)return `${ms}ms`;if(ms<60000)return `${(ms/1000).toFixed(1)}s`;if(ms<3600000)return `${(ms/60000).toFixed(1)}m`;return `${(ms/3600000).toFixed(1)}h`}
function metricsIssueSource(issue){return String(issue?.source||issue?.externalRef?.source||'').toLowerCase()}
function metricHealth(m, liveCount=0, waitingCount=m?.waitingRuns||0, failingCount=0){
  if(failingCount)return {key:'failing',label:'有节点失败',hint:lfT(`${failingCount} 个实例有节点失败`,`${failingCount} with a failed step`)};
  if(waitingCount)return {key:'waiting',label:"Cần xem xét lại",hint:lfT(`${waitingCount} 个实例等待确认`,`${waitingCount} awaiting confirmation`)};
  if(liveCount)return {key:'active',label:"Đang chạy",hint:lfT(`${liveCount} phiên bản đang chạy`,`${liveCount} running`)};
  if(!m?.totalRuns)return {key:'never',label:"Chưa từng chạy",hint:lfT("Cần xác minh lần đầu",'Ready for a first check')};
  if(m.failedRuns&&m.lastRunStatus==='failed')return {key:'blocked',label:"Bị chặn",hint:lfT("Lần chạy cuối cùng không thành công",'Latest run failed')};
  if(m.succeededRuns)return {key:'closed',label:"Đã hoàn thành",hint:lfT(`${percent(m.closureRate)} Tốc độ vòng kín`,`${percent(m.closureRate)} completion rate`)};
  return {key:'blocked',label:"Chưa đóng",hint:lfT("Chưa có lần chạy thành công nào",'No successful run yet')};
}
