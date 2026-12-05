import { codeOf, condVal, finalYield, walk } from './tree';
import { esc, fmt } from './util';
import { ago, outRows } from './output';
import { S } from './state';
/* ---------- project tabs and overview ---------- */
var PTABS=[['overview','Tổng quan','i-home','Tổng quan dự án'],['work','Thí nghiệm','i-flask','Ghi số liệu từng lần thử'],['output','Output','i-pin','Kết quả đã ghim để so sánh'],['process','Quy trình','i-sub','Bước và người phụ trách']];
function projTree(p){var a:any[]=[];walk([p],function(x){a.push(x)});return a}
function ptabsBar(p,tab){var ns=projTree(p).reduce(function(a,x){return a+x.samples.length},0);
 return '<nav class="ptabs" role="tablist" aria-label="Các phần của dự án">'+PTABS.map(function(t){var on=t[0]===tab;return '<a role="tab" aria-selected="'+on+'" class="ptab'+(on?' on':'')+'" title="'+t[3]+'" href="#/project/'+esc(p.id)+'/'+t[0]+'"><svg class="i"><use href="#'+t[2]+'"/></svg><span class="pl"><b>'+t[1]+'</b><small>'+t[3]+'</small></span>'+(t[0]==='work'?'<span class="cnt">'+ns+'</span>':t[0]==='process'?'<span class="cnt">'+p.processes.length+'</span>':t[0]==='flows'?'<span class="cnt">'+p.flows.length+'</span>':t[0]==='output'?'<span class="cnt">'+outRows(p).length+'</span>':'')+'</a>'}).join('')+'</nav>'}
function vOverview(p){
 var tr=projTree(p),list:any[]=[],steps=0,done=0,yl:number[]=[],best:any=null;
 tr.forEach(function(x){x.samples.forEach(function(s){list.push({p:x,s:s});s.steps.forEach(function(st){steps++;if(st.done)done++});var y=finalYield(s);if(y!=null){yl.push(y);if(!best||y>best.y)best={y:y,s:s}}})});
 var avg=yl.length?yl.reduce(function(a,b){return a+b},0)/yl.length:null,pct=steps?Math.round(done/steps*100):0;
 var k=function(ic,v,lb,ft,bar,act?:string){return '<div class="ovk"'+(act?' data-ptab="'+act+'"':'')+'><span class="sym"><svg class="i"><use href="#'+ic+'"/></svg></span><div class="v">'+v+'</div><div class="lb">'+lb+'</div><div class="pb"><i style="width:'+bar+'%"></i></div><div class="ft">'+ft+'</div></div>'};
 var h='<div class="ovgrid">'+
  k('i-flask',list.length,'Mẫu (lần thử)','Trong '+tr.length+' dự án',100,'work')+
  k('i-ok',done+'<small>/'+steps+'</small>','Lần thử đã hoàn thành','Tiến độ '+pct+' %',pct)+
  k('i-chart',avg==null?'—':fmt(avg,1)+'<small>%</small>','Hiệu suất trung bình',best?'Cao nhất: '+esc(best.s.code)+' · '+fmt(best.y,1)+' %':'Chưa có hiệu suất',avg==null?0:Math.min(100,avg))+
  k('i-sub',p.children.length,'Dự án con',p.children.length?'Bấm tên bên phải để mở':'Chưa có dự án con',p.children.length?100:0)+'</div>';
 var mx=Math.max.apply(null,yl.concat([1]));
 var multi=tr.length>1;
 var rows=list.map(function(o){var s=o.s,y=finalYield(s),T=condVal(s,'temp'),t=condVal(s,'time'),dn=s.steps.filter(function(st){return st.done}).length;
  return '<tr data-gosample="'+esc(s.id)+'" data-pp="'+esc(o.p.id)+'" tabindex="0"><td><b class="mono scode">'+esc(s.code)+'</b></td>'+(multi?'<td><span class="pnm">'+esc(o.p.name)+'</span></td>':'')+'<td class="c'+(s.steps.length&&dn===s.steps.length?' full':'')+'">'+dn+'/'+s.steps.length+'</td><td>'+(T!=null?'<span class="chp"><i>T</i>'+fmt(T,1)+' °C</span>':'')+(t!=null?'<span class="chp"><i>t</i>'+fmt(t,1)+' min</span>':'')+(T==null&&t==null?'<span class="onone">—</span>':'')+'</td><td><div class="ybar">'+(y==null?'<span class="onone">Chưa có</span>':'<div class="tr"><i style="width:'+(y/mx*100)+'%"></i></div><b>'+fmt(y,1)+' %</b>')+'</div></td></tr>'}).join('');
 var left='<section class="card ovc" aria-labelledby="ovh-samples"><div class="ch"><div><h2 id="ovh-samples">Mẫu thí nghiệm</h2><p>Bấm một mẫu để mở trong tab Thí nghiệm</p></div><a class="btn sm" href="#/project/'+esc(p.id)+'/work"><svg class="i"><use href="#i-flask"/></svg>Thí nghiệm</a></div>'+
  (list.length?'<div class="ovtw"><table class="ovt"><thead><tr><th>Mẫu</th>'+(multi?'<th>Dự án</th>':'')+'<th class="c">Lần thử xong</th><th>Điều kiện chính</th><th>Hiệu suất</th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<div class="empty" style="padding:24px"><h3>Chưa có mẫu</h3><p>Thêm mẫu đầu tiên để bắt đầu ghi số liệu.</p><button class="btn pri" data-act="addSample"><svg class="i"><use href="#i-plus"/></svg>Thêm mẫu</button></div>')+'</section>';
 var right='';
 if(p.children.length)right+='<section class="card ovc" aria-labelledby="ovh-subs"><div class="ch"><div><h2 id="ovh-subs">Dự án con</h2><p>'+p.children.length+' nhánh thí nghiệm</p></div></div><div class="ovsub">'+p.children.map(function(c){var n=0;walk([c],function(x){n+=x.samples.length});return '<button data-goP="'+esc(c.id)+'"><i class="'+(c.status==='done'?'done':'')+'"></i><span class="mono pcode">'+codeOf(c)+'</span><span class="nm">'+esc(c.name)+'</span><span class="mt">'+n+' mẫu</span></button>'}).join('')+'</div></section>';
 var ids=tr.map(function(x){return x.id}),lg=S.log.filter(function(l){return ids.indexOf(l.p)>-1}).slice(0,6);
 right+='<section class="card ovc" aria-labelledby="ovh-feed"><div class="ch"><div><h2 id="ovh-feed">Hoạt động gần đây</h2><p>Trong dự án này</p></div></div>'+(lg.length?'<ul class="feed">'+lg.map(function(l){return '<li>'+esc(String(l.m||'').replace(/<\/?b>/g,'').replace(/&lt;/g,'<').replace(/&gt;/g,'>'))+'<span class="t">'+ago(l.t)+'</span></li>'}).join('')+'</ul>':'<div class="hint" style="margin:0 14.4px 14.4px">Chưa có hoạt động.</div>')+'</section>';
 return h+'<div class="ovmain"><div class="ovL">'+left+'</div><div class="ovR">'+right+'</div></div>';
}

export { projTree, ptabsBar, vOverview };
