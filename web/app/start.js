const renderSOPCatalogBase=renderSOPCatalog;
renderSOPCatalog=function(){renderSOPCatalogBase();const success=document.querySelector('.overview-metric.success span');if(success)success.textContent="Chạy thành công";const successSmall=document.querySelector('.overview-metric.success small');if(successSmall)successSmall.textContent="Tổng số thành công"};
boot().catch(e=>{finishBootLoader();document.body.innerHTML=`<pre style="padding:30px">Không khởi động được:${escapeHTML(e.message)}</pre>`});
