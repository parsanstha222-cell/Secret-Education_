let activeCharts=[];
export function destroyCharts(){activeCharts.forEach(chart=>chart.destroy());activeCharts=[];}
export function drawChart(id,type,data,extra={}){
  const canvas=document.getElementById(id); if(!canvas||!window.Chart)return;
  const chart=new Chart(canvas,{type,data,options:{responsive:true,maintainAspectRatio:false,
    plugins:{legend:{display:extra.legend??false,position:'bottom',labels:{usePointStyle:true,boxWidth:7,padding:16,color:'#7d879d',font:{family:'DM Sans',size:10}}},tooltip:{backgroundColor:'#14234b',padding:11,titleFont:{family:'DM Sans'},bodyFont:{family:'DM Sans'}}},
    scales:type==='doughnut'?{}:{x:{grid:{display:false},ticks:{color:'#8892a8',font:{family:'DM Sans',size:10}},border:{display:false}},y:{grid:{color:'#edf0f6'},ticks:{color:'#8892a8',font:{family:'DM Sans',size:9}},border:{display:false}}},...extra.options}});
  activeCharts.push(chart); return chart;
}
