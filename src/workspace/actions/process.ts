import { register } from './index';
import { setProcAsk, setStCtx, STPAL, breakdown, newProc, procById, procRestore, procSamples, procSel, procSelMem, procSnap, stColClose, stColorOf,
  stCtx } from '../process';
import { findP, findStep, touch } from '../tree';
import { openContextMenu } from '../../context-menu';
import { commitFileRemove, delFiles, pushUndo, removeFileLater, restoreFile, toast } from '../feedback';
import { S, STORE, chem, logA, save, saveT, step } from '../state';
import { $, esc, uid } from '../util';
import { render } from '../render';
import { wsDock } from '../process-view';
import { wsColItems } from '../output';
import { assigneesOf } from '../../task-status';
import { flowSelMem, hasFlow, procView } from '../flows';
import { flowFromSteps, stepsFromFlow } from '../../flowchart/model';
import { IMP, impApply, impDlg, impOpen } from '../import-doc';
import { choose } from '../events-input';

register('stColor', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  {
   if(!p)return;
   var scp=procById(p,b.dataset.proc),sck=+b.dataset.k;
   if(!scp||!scp.steps[sck])return;
   var scw=!!document.getElementById('stpop')&&stCtx&&stCtx.proc===scp.id&&stCtx.k===sck;
   stColClose();
   if(scw)return;
   setStCtx({pid:p.id,proc:scp.id,k:sck});
   var scr=b.getBoundingClientRect(),scd=document.createElement('div'),sccur=stColorOf(scp,sck);
   scd.id='stpop';
   scd.className='stpop';
   scd.setAttribute('role','dialog');
   scd.setAttribute('aria-label','Màu của bước '+(sck+1));
   scd.style.left=Math.max(8,Math.min(scr.left,innerWidth-252))+'px';
   scd.style.top=(scr.bottom+6)+'px';
   scd.innerHTML='<div class="spg">'+STPAL.map(function(c){
   return '<button type="button" class="spc'+(c.toLowerCase()===sccur.toLowerCase()?' on':'')+'" data-act="stColorSet" data-c="'+c+
     '" style="background:'+c+'" aria-label="'+c+'"></button>'}).join('')+
     '<label class="spc spcu" title="Tự chọn" aria-label="Tự chọn"><input type="color" id="stcustom" value="'+sccur+
     '"></label></div><button type="button" class="btn sm" data-act="stColorSet" data-c="">Mặc định</button>';
   document.body.appendChild(scd);
   return;}
});

register('stColorSet', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  {
   if(!stCtx)return;
   var sq=findP(stCtx.pid),sr=sq&&procById(sq,stCtx.proc),ss=sr&&sr.steps[stCtx.k];
   if(!ss)return;
   var sv=b.dataset.c||'';
   ss.color=/^#[0-9a-f]{6}$/i.test(sv)?sv:'';
   touch(sq);
   save();
   stColClose();
   render();
   return;}
});

register('procMenu', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  if(p){
   var pmr=b.getBoundingClientRect(),pcur=procSel(p).id;
   openContextMenu(p.processes.map(function(x){
   return {label:x.name+' · '+procSamples(p,x).length+' mẫu',icon:x.id===pcur?'i-ok':undefined,act:'procPick',data:{proc:x.id}}}),pmr.left,pmr.bottom+
     4,{label:'Chọn quy trình',opener:b as HTMLElement});
   var pmenu=document.querySelector<HTMLElement>('.ctxmenu');
   if(pmenu)pmenu.style.minWidth=pmr.width+'px'}
});

register('procPick', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  if(p){procSelMem[p.id]=b.dataset.proc;setProcAsk(null);render()}
});

register('procClone', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  {
   if(!p)return;
   var cs0=procSel(p),cn=newProc(cs0.name+' (bản sao)',cs0.steps.map(function(x){
   return {id:uid(),title:x.title,detail:x.detail||'',assigneeIds:assigneesOf(x).slice(),due:null,taskNote:x.taskNote||'',color:x.color||''}}));
   cn.baseId=cs0.id;
   cn.note=cs0.note||'';
   p.processes.push(cn);
   procSelMem[p.id]=cn.id;
   touch(p);
   logA('Nhân bản quy trình <b>'+esc(cs0.name)+'</b>',p.id);
   var cpx=p.id,cid=cn.id;
   pushUndo('Đã nhân bản quy trình',function(){
   var q=findP(cpx);
   if(!q)return false;
   var k=q.processes.findIndex(function(x){
   return x.id===cid});
   if(k<0)return false;
   q.processes.splice(k,1);
   delete procSelMem[q.id];
   return true});
   save();
   render();
   return;}
});

register('procDel', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  {
   if(!p)return;
   var dp=procById(p,b.dataset.proc);
   if(!dp)return;
   var du=procSamples(p,dp).length;
   if(p.processes.length<2){
   toast('Dự án cần ít nhất một quy trình');
   return;}
   if(du){
   toast('Quy trình còn '+du+' mẫu. Xóa hoặc chuyển các mẫu trước');
   return;}
   var dk=p.processes.indexOf(dp),dpx=p.id;
   p.processes.splice(dk,1);
   delete procSelMem[p.id];
   touch(p);
   logA('Xóa quy trình <b>'+esc(dp.name)+'</b>',p.id);
   pushUndo('Đã xóa quy trình '+dp.name,function(){
   var q=findP(dpx);
   if(!q)return false;
   q.processes.splice(Math.min(dk,q.processes.length),0,dp);
   return true});
   save();
   render();
   return;}
});

register('flowPick', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  if(p){flowSelMem[p.id]=b.dataset.fid;render()}
});

register('flowNew', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  {
   if(!p)return;
   var nf={id:uid(),name:'Sơ đồ '+(p.flows.length+1)};
   p.flows.push(nf);
   flowSelMem[p.id]=nf.id;
   touch(p);
   logA('Thêm sơ đồ <b>'+esc(nf.name)+'</b>',p.id);
   var nfp=p.id;
   pushUndo('Đã thêm sơ đồ '+nf.name,function(){
   var q=findP(nfp);
   if(!q)return false;
   q.flows=q.flows.filter(function(x){
   return x.id!==nf.id});
   return true});
   save();
   render();
   return;}
});

register('flowDel', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  {
   if(!p)return;
   var df=p.flows.filter(function(x){
   return x.id===b.dataset.fid})[0];
   if(!df)return;
   var dfi=p.flows.indexOf(df),dfp=p.id;
   p.flows.splice(dfi,1);
   delete flowSelMem[p.id];
   touch(p);
   logA('Xóa sơ đồ <b>'+esc(df.name)+'</b>',p.id);
   pushUndo('Đã xóa sơ đồ '+df.name,function(){
   var q=findP(dfp);
   if(!q)return false;
   q.flows.splice(Math.min(dfi,q.flows.length),0,df);
   return true});
   save();
   render();
   return;}
});

register('procView', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  procView[p.id]=b.dataset.v;render();
});

register('flowFromSteps', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  {
   var fpr=procById(p,b.dataset.proc);
   if(!fpr)return;
   var oldF=fpr.flow?JSON.parse(JSON.stringify(fpr.flow)):null,fpx=p.id,fprid=fpr.id;
   fpr.flow=flowFromSteps(fpr.steps);
   touch(p);
   logA('Tạo sơ đồ từ các bước của quy trình <b>'+esc(fpr.name)+'</b>',p.id);
   pushUndo('Đã tạo sơ đồ từ các bước',function(){
   var q=findP(fpx),r=q&&procById(q,fprid);
   if(!r)return false;
   if(oldF)r.flow=oldF;else delete r.flow;
   touch(q);
   return true});
   save();
   render();
   return;}
});

register('flowToSteps', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  {
   var tpr=procById(p,b.dataset.proc);
   if(!tpr||!hasFlow(tpr))return;
   var tids=tpr.steps.map(function(x){
   return x.id}),trows=stepsFromFlow(tpr.flow).filter(function(x){
   return !x.stepId||tids.indexOf(x.stepId)<0}).map(function(x){
   return {t:x.title,d:x.params,n:x.nodeId}});
   if(!trows.length){
   toast('Mọi hộp bước trong sơ đồ đã gắn với một bước.');
   return;}
   impOpen(tpr.id,'review','',trows);
   return;}
});

register('impFile', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  {var fi=document.querySelector('input[data-impfile]') as HTMLInputElement;if(fi){fi.dataset.proc=b.dataset.proc;fi.value='';fi.click()}return;}
});

register('impPaste', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  impOpen(b.dataset.proc,'paste');
});

register('impParse', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  {
   var ta1=$('dlg').querySelector('textarea[data-imptext]') as HTMLTextAreaElement;
   var br=breakdown(ta1?ta1.value:'');
   IMP.text=ta1?ta1.value:'';
   IMP.rows=br.map(function(x){
   return {t:x.t,d:x.d||''}});
   IMP.stage='review';
   impDlg();
   return;}
});

register('impBack', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  IMP.stage='paste';impDlg();
});

register('impDel', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  IMP.rows.splice(+b.dataset.i,1);impDlg();
});

register('impMerge', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  {var mj0=+b.dataset.i,a0=IMP.rows[mj0-1],b0=IMP.rows[mj0];a0.d=[a0.d,b0.t,b0.d].filter(Boolean).join('\n');IMP.rows.splice(mj0,1);impDlg();return;}
});

register('impApply', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  impApply();
});

register('pstepAdd', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  {
   var pa=p&&procById(p,b.dataset.proc);
   if(!pa)return;
   var asn=procSnap(p,pa),apx=p.id,aid=pa.id;
   pa.steps.push({id:uid(),title:'',assigneeIds:[],due:null,taskNote:''});
   procSamples(p,pa).forEach(function(sm){
   sm.steps.push(step({chems:[chem('','','g')]}))});
   touch(p);
   logA('Thêm bước '+pa.steps.length+' vào quy trình <b>'+esc(pa.name)+'</b>',p.id);
   pushUndo('Đã thêm bước '+pa.steps.length,function(){
   return procRestore(apx,aid,asn)});
   save();
   render();
   return;}
});

register(['pstepUp', 'pstepDown'], (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  {
   var pm=p&&procById(p,b.dataset.proc);
   if(!pm)return;
   var mi=pm.steps.findIndex(function(x){
   return x.id===b.dataset.ps}),mj=a==='pstepUp'?mi-1:mi+1;
   if(mi<0||mj<0||mj>=pm.steps.length)return;
   var msn=procSnap(p,pm),mpx=p.id,mid=pm.id;
   var swap=function(arr){
   var t=arr[mi];
   arr[mi]=arr[mj];
   arr[mj]=t};
   swap(pm.steps);
   procSamples(p,pm).forEach(function(sm){
   if(sm.steps[mi]&&sm.steps[mj])swap(sm.steps)});
   touch(p);
   logA('Đổi thứ tự bước trong quy trình <b>'+esc(pm.name)+'</b>',p.id);
   pushUndo('Đã đổi thứ tự bước',function(){
   return procRestore(mpx,mid,msn)});
   save();
   render();
   return;}
});

register('pstepDel', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  setProcAsk({proc:b.dataset.proc,ps:b.dataset.ps});render();
});

register('pstepDelNo', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  setProcAsk(null);render();
});

register('pstepDelOk', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  {
   setProcAsk(null);
   var pd=p&&procById(p,b.dataset.proc);
   if(!pd||pd.steps.length<2)return;
   var di=pd.steps.findIndex(function(x){
   return x.id===b.dataset.ps});
   if(di<0)return;
   var dsn=procSnap(p,pd),dpx2=p.id,did=pd.id;
   pd.steps.splice(di,1);
   procSamples(p,pd).forEach(function(sm){
   sm.steps.splice(di,1)});
   touch(p);
   logA('Xóa bước '+(di+1)+' khỏi quy trình <b>'+esc(pd.name)+'</b>',p.id);
   pushUndo('Đã xóa bước '+(di+1),function(){
   return procRestore(dpx2,did,dsn)});
   save();
   render();
   return;}
});

register('procRmSrc', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  {var rq=p&&procById(p,b.dataset.proc);if(rq){delete rq.srcName;touch(p);save();render()}return;}
});

register('wsToggle', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  S.open.wsp=!(S.open.wsp!==false);save();render();
});

register('procFile', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  choose('',false,async function(fs){
   try{
   var rec=await STORE.upload(fs[0]);
   f.st.procFile=rec;
   touch(f.p);
   save();
   render()}catch(error){
   toast('Upload thất bại: '+error.message)}});
});

register('rmProcFile', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  (async function(){
   var old=f.st.procFile,psid=f.st.id;
   f.st.procFile=null;
   removeFileLater(old);
   if(old&&old.id)pushUndo('Đã gỡ tệp quy trình '+(old.name||''),function(){
   var fs3=findStep(psid);
   if(!fs3||!restoreFile(old))return false;
   fs3.st.procFile=old;
   touch(fs3.p);
   return true});
   clearTimeout(saveT);
   STORE.save(S);
   render();
   if(old&&old.id){
   if(await STORE.flush())commitFileRemove(old.id);else delete delFiles[old.id]}})();
});

register('wsDock', (ctx) => {
  const { b } = ctx;
  const r = b.getBoundingClientRect(), cur = wsDock();
  const item = (label: string, dock: string) => ({ label, icon: cur === dock ? 'i-ok' : undefined, act: 'wsDockSet', data: { dock } });
  openContextMenu([item('Bên trái', 'left'), item('Phía trên', 'top'), item('Bên phải', 'right'), { separator: true }, item('Ẩn quy trình', 'hide')],
    Math.max(8, r.right - 160), r.bottom + 4, { label: 'Vị trí quy trình', opener: b as HTMLElement });
});

register('wsCustom', (ctx) => {
  const { b } = ctx;
  const r = b.getBoundingClientRect(), cur = wsDock(), dense = !!S.open.wsDense;
  const dockItem = (label: string, dock: string) => ({ label, icon: cur === dock ? 'i-ok' : undefined, act: 'wsDockSet', data: { dock } });
  const denItem = (label: string, v: string, on: boolean) => ({ label, icon: on ? 'i-ok' : undefined, act: 'wsDense', data: { v } });
  openContextMenu([{ heading: 'Cột hiển thị' } as any, ...wsColItems(), { label: 'Chọn tất cả', keepOpen: true, selectAll: true } as any, { label: 'Áp dụng', act: 'wsColApply', primary: true } as any,
    { separator: true }, { heading: 'Mật độ hàng' } as any, denItem('Thoải mái', '0', !dense), denItem('Gọn', '1', dense),
    { separator: true }, { heading: 'Vị trí quy trình' } as any, dockItem('Bên trái', 'left'), dockItem('Phía trên', 'top'), dockItem('Bên phải', 'right'), dockItem('Ẩn quy trình', 'hide')],
    Math.max(8, r.right - 220), r.bottom + 4, { label: 'Tùy chỉnh bảng thí nghiệm', opener: b as HTMLElement });
});

register('wsColApply', () => {
  const off: string[] = [];
  document.querySelectorAll('.ctxmenu [data-col]').forEach((el) => { if (el.getAttribute('aria-checked') !== 'true') off.push((el as HTMLElement).dataset.col || ''); });
  S.open.wsHide = off; save(); render();
});

register('wsDense', (ctx) => {
  S.open.wsDense = ctx.b.dataset.v === '1';
  save(); render();
});

register('wsDockSet', (ctx) => {
  const d = ctx.b.dataset.dock;
  S.open.wspDock = d === 'top' || d === 'right' || d === 'hide' ? d : 'left';
  if (d !== 'hide') S.open.wsp = true;
  save(); render();
});
