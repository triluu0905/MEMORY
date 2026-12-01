import { esc, ext } from './util';
import { STORE } from './state';
import { COND } from './constants';
function detailLines(d){return String(d||'').split(/\n+/).map(function(x){return x.trim().replace(/^([-•*·]|\(?[a-z0-9]{1,2}[.)])\s+/i,'')}).filter(Boolean)}
function stepGuide(pst){var L=pst?detailLines(pst.detail):[];if(!L.length)return '';
 return '<details class="pdesc"'+(L.length<=3?' open':'')+'><summary>Cách thực hiện<i> · '+L.length+' thao tác</i></summary><ol>'+L.map(function(x){return '<li>'+esc(x)+'</li>'}).join('')+'</ol></details>'}
function procCell(st,pst?:any){var f=st.procFile;
 return stepGuide(pst)+(f?'<div class="fchip"><span class="ex">'+esc(ext(f.name))+'</span><a href="'+esc(STORE.url(f.id))+'" title="Tải tệp">'+esc(f.name)+'</a><button data-act="rmProcFile" data-step="'+esc(st.id)+'" aria-label="Gỡ tệp">×</button></div>':'')+
 '<textarea class="ta" placeholder="Ghi chú cho lần thử này" data-step="'+esc(st.id)+'" data-path="procText">'+esc(st.procText)+'</textarea>'}
function concSum(st){var c=st.cond||{},conc=[];
 st.chems.forEach(function(ch){var x=c.conc&&c.conc[ch.id];if(x&&x.v!==''&&x.v!=null)conc.push([ch.name||'Hóa chất',x.v,x.u])});
 var btn='<button class="pbtn" data-act="cond" data-step="'+esc(st.id)+'" title="'+(conc.length?'Sửa nồng độ':'Nhập nồng độ')+'" aria-label="'+(conc.length?'Sửa nồng độ':'Nhập nồng độ')+'">'+(conc.length?'<svg class="i"><use href="#i-edit"/></svg>':'<svg class="i"><use href="#i-plus"/></svg>Thêm')+'</button>';
 if(!conc.length)return '<div class="pcard empty">'+btn+'</div>';
 return '<div class="pcard"><div class="plist"><span class="ph">Theo hóa chất</span>'+conc.map(function(r){return '<div><span title="'+esc(r[0])+'">'+esc(r[0])+'</span><b>'+esc(r[1])+' <em>'+esc(r[2])+'</em></b></div>'}).join('')+'</div>'+btn+'</div>'}
function condSum(st){var c=st.cond||{},env=[];
 COND.forEach(function(k){var v=k[0]==='pH'?c.pH:c[k[0]]&&c[k[0]].v;if(v!==undefined&&v!==''&&v!=null)env.push([k[1],k[3],v,k[0]==='pH'?'':(k[2]==='%'?'%':c[k[0]].u)])});
 var btn='<button class="pbtn" data-act="cond" data-step="'+esc(st.id)+'" title="'+(env.length?'Sửa điều kiện':'Nhập điều kiện')+'" aria-label="'+(env.length?'Sửa điều kiện':'Nhập điều kiện')+'">'+(env.length?'<svg class="i"><use href="#i-edit"/></svg>':'<svg class="i"><use href="#i-plus"/></svg>Thêm')+'</button>';
 if(!env.length)return '<div class="pcard empty">'+btn+'</div>';
 return '<div class="pcard">'+(env.length?'<div class="pgrid">'+env.map(function(r){return '<div class="pp"><span><i>'+esc(r[1])+'</i>'+esc(r[0])+'</span><b>'+esc(r[2])+(r[3]?' <em>'+esc(r[3])+'</em>':'')+'</b></div>'}).join('')+'</div>':'')+
  btn+'</div>'}
function resSum(st){var r=st.res||{},has=(r.m0&&r.m0.v)||(r.m1&&r.m1.v)||r.yield;
 var btn='<button class="pbtn" data-act="res" data-step="'+esc(st.id)+'" title="'+(has?'Sửa kết quả':'Nhập kết quả')+'" aria-label="'+(has?'Sửa kết quả':'Nhập kết quả')+'">'+(has?'<svg class="i"><use href="#i-edit"/></svg>':'<svg class="i"><use href="#i-plus"/></svg>Thêm')+'</button>';
 if(!has)return '<div class="pcard empty">'+btn+'</div>';
 return '<div class="pcard">'+(r.yield?'<div class="pp yl"><span><i>η</i>Hiệu suất</span><b>'+esc(r.yield)+' <em>%</em></b></div>':'')+'<div class="pgrid one">'+
  (r.m0&&r.m0.v?'<div class="pp"><span><i>m₀</i>Ban đầu</span><b>'+esc(r.m0.v)+' <em>'+esc(r.m0.u)+'</em></b></div>':'')+
  (r.m1&&r.m1.v?'<div class="pp"><span><i>m₁</i>Sau phản ứng</span><b>'+esc(r.m1.v)+' <em>'+esc(r.m1.u)+'</em></b></div>':'')+'</div>'+btn+'</div>'}
function imgCell(st){return (st.images.length?'<div class="imgs">'+st.images.map(function(im,k){return '<div class="th" data-act="view" data-step="'+esc(st.id)+'" data-k="'+k+'" title="'+esc(im.name)+'">'+(im.src?'<img src="'+esc(im.src)+'" alt="'+esc(im.name)+'">':'<span class="fx">'+esc(ext(im.name))+'</span>')+'<button data-act="rmImg" data-step="'+esc(st.id)+'" data-k="'+k+'" aria-label="Xóa">×</button></div>'}).join('')+'</div>':'')+'<button class="fbtn" data-act="addImg" data-step="'+esc(st.id)+'" title="Thêm ảnh hoặc tệp" aria-label="Thêm ảnh hoặc tệp"><svg class="i"><use href="#i-img"/></svg>Ảnh</button>'}


export { detailLines, procCell, concSum, condSum, resSum, imgCell };
