import { paAdopt } from '../project-access-ui';
import { setProcAsk, setStCtx } from './process';
import { go, ptab, route, setTab } from './route';
import { closeSide, pickHit } from './topbar';
import { condVal, finalYield, findP, findSample, findStep, parentOf, touch, walk } from './tree';
import { renderTree, showTreeMenu, siblingsOf, startRename } from './sidebar';
import { sampleMenuItems, showRowMenu } from './sample-menu';
import { copySample } from './sample-clip';
import { openContextMenu } from '../context-menu';
import { openHistory } from './history';
import { commitFileRemove, delFiles, pushUndo, removeFileLater, restoreFile, toast } from './feedback';
import { S, STORE, chem, logA, normalizeProject, save, saveT, step } from './state';
import { $, esc, fmt, today, uid } from './util';
import { render } from './render';
import { ovToggle, ovReset, ovApply, ovMenuItems } from './overview';
import { unarchiveProject } from './archive-guard';
import { closeDlg, condDlg, dhead, helpDlg, openDlg, profileDlg, resDlg, settingsDlg } from './dialogs';
import { PEOPLE, STPAL, breakdown, newProc, procAsk, procById, procRestore, procSamples, procSel, procSelMem, procSnap, stColClose, stColorOf, stCtx } from './process';
import { flowSelMem, hasFlow, procView } from './flows';
import { flowFromSteps, stepsFromFlow } from '../flowchart/model';
import { IMP, impApply, impDlg, impOpen } from './import-doc';
import { grpAllKeys, grpExpandAll, grpCollapseAll, isPin, outCfg, outCsv, pinDlg } from './output';
import { csv, dl } from './export-io';
import { grpCollapsed, grpSet } from './project';
import { choose, newSample } from './events-input';
import { languageMapping, setLanguage } from '../i18n';
import { chartSVG, charts, defSet, findC, newChart } from './chart-plot';
import { redraw, sheetHTML, svgPng } from './chart';
import { TPL } from './chart-engine';
import { XO } from './report';
import { doExport } from './export-run';
import { exportXlsx } from './zip-xlsx';
import { C_, cst, ctarget, cval } from './calc';
import { CALCS } from './calc-catalog';
import { DIM } from './calc-math';
document.addEventListener('click',function(e){
 var g=(e.target as HTMLInputElement).closest('[data-go]');if(g){go(g.dataset.go);closeSide();return}
 var pt=(e.target as HTMLInputElement).closest<HTMLElement>('[data-ptab]');if(pt&&!(e.target as HTMLInputElement).closest('[data-act]')&&route.id){e.preventDefault();go('project',route.id,pt.dataset.ptab);return}
 var gs=(e.target as HTMLInputElement).closest<HTMLElement>('[data-gosample]');if(gs){pickHit({p:gs.dataset.pp,sid:gs.dataset.gosample});return}
 var gp=(e.target as HTMLInputElement).closest('[data-goP]');if(gp&&!(e.target as HTMLInputElement).closest('#npop')){go('project',gp.getAttribute('data-goP'));return}
 var b=(e.target as HTMLInputElement).closest('[data-act]');if(!b)return;var a=b.dataset.act,sid=b.dataset.step,f=sid?findStep(sid):null,p=(b.dataset.pid?findP(b.dataset.pid):null)||(route.id?findP(route.id):null);
 switch(a){
 case 'treeMenu':var trow=b.closest<HTMLElement>('.tn');if(trow){var rc=b.getBoundingClientRect();showTreeMenu(trow,rc.left,rc.bottom+4,b as HTMLElement)}break;
 case 'sampleMenu':var smr=b.getBoundingClientRect();showRowMenu(b.dataset.sample,sampleMenuItems(b.dataset.sample),smr.left,smr.bottom+4,b as HTMLElement);break;
 case 'sampleHistory':var hbtn=document.querySelector<HTMLElement>('button[data-act="sampleMenu"][data-sample="'+b.dataset.sample+'"]');if(hbtn)void openHistory(b.dataset.sample,hbtn);break;
 case 'copyCode':copySample(b.dataset.sample);break;
 case 'archive':{if(!p||p.archived)break;var arPrev=p.status,arId=p.id;p.archived=Date.now();p.status='done';touch(p);logA('Lưu trữ <b>'+esc(p.name)+'</b>',p.id);save();renderTree();go('archive');pushUndo('Đã chuyển “'+p.name+'” vào Lưu trữ',function(){var q=findP(arId);if(!q)return false;delete q.archived;q.status=arPrev;touch(q);save();render();return true});break}
 case 'unarchive':unarchiveProject(b.dataset.pid||route.id);break;
 case 'archOpen':go('project',b.dataset.pid,'overview');break;
 case 'toggleDone':if(!p)break;p.status=p.status==='done'?'running':'done';touch(p);logA((p.status==='done'?'Đánh dấu hoàn thành ':'Mở lại ')+'<b>'+esc(p.name)+'</b>',p.id);save();renderTree();if(route.v==='project')render();break;
 case 'moveUp':case 'moveDown':if(!p)break;var ml=siblingsOf(p.id),mi=ml.indexOf(p),mj=a==='moveUp'?mi-1:mi+1;if(mj<0||mj>=ml.length)break;ml.splice(mi,1);ml.splice(mj,0,p);save();renderTree();if(route.v==='project')render();break;
 case 'toggleTree':S.open.tree=!(S.open.tree!==false);save();renderTree();if(route.v!=='project'&&S.open.tree&&S.projects[0]){}break;
 case 'openFirst':if(S.projects.length)go('project',(S.lastP&&findP(S.lastP))?S.lastP:S.projects[0].id);else{var create=document.querySelector<any>('[data-act="addRoot"]');if(create)create.click()}break;
 case 'addRoot':var np={id:uid(),name:'Dự án mới '+(S.projects.length+1),status:'running',updated:today(0),children:[],samples:[]};normalizeProject(np);paAdopt(np.id);S.projects.push(np);S.open.tree=true;logA('Tạo dự án <b>'+esc(np.name)+'</b>',np.id);save();go('project',np.id);setTimeout(function(){var el=document.querySelector<any>('.tn[data-pid="'+esc(np.id)+'"]');if(el)startRename(np.id,el)},60);break;
 case 'addChild':var par=findP(b.dataset.pid);var c={id:uid(),name:par.name+' – '+String.fromCharCode(97+par.children.length),status:'running',updated:today(0),children:[],samples:[]};normalizeProject(c);paAdopt(c.id);par.children.push(c);S.open.tree=true;logA('Tạo dự án con <b>'+esc(c.name)+'</b>',c.id);save();go('project',c.id);setTimeout(function(){var el=document.querySelector<any>('.tn[data-pid="'+esc(c.id)+'"]');if(el)startRename(c.id,el)},60);break;
 case 'renameTree':startRename(b.dataset.pid,b.closest('.tn'));break;
 case 'delProject':if(!p)break;openDlg(dhead('Xác nhận','Xóa “'+esc(p.name)+'”?')+'<div class="db"><div class="hint">Toàn bộ mẫu'+(p.children.length?' và '+p.children.length+' dự án con':'')+' trong dự án này sẽ bị xóa. Không thể hoàn tác.</div></div><div class="df"><button class="btn" data-act="close">Hủy</button><button class="btn dg" data-act="confirmDel" data-pid="'+esc(p.id)+'">Xóa dự án</button></div>');break;
 case 'confirmDel':var par2=parentOf(p.id),list=par2?par2.children:S.projects,pix=list.indexOf(p),pdel=p,ppid=par2?par2.id:null;list.splice(pix,1);save();closeDlg();pushUndo('Đã xóa dự án “'+pdel.name+'”',function(){var pa=ppid?findP(ppid):null;var l2=pa?pa.children:S.projects;l2.splice(Math.min(pix,l2.length),0,pdel);go('project',pdel.id);return true});if(route.v==='project'&&route.id&&!findP(route.id))go(par2?'project':'menu',par2?par2.id:null);else{renderTree();render()}break;
 case 'stColor':{if(!p)break;var scp=procById(p,b.dataset.proc),sck=+b.dataset.k;if(!scp||!scp.steps[sck])break;var scw=!!document.getElementById('stpop')&&stCtx&&stCtx.proc===scp.id&&stCtx.k===sck;stColClose();if(scw)break;setStCtx({pid:p.id,proc:scp.id,k:sck});var scr=b.getBoundingClientRect(),scd=document.createElement('div'),sccur=stColorOf(scp,sck);scd.id='stpop';scd.className='stpop';scd.setAttribute('role','dialog');scd.setAttribute('aria-label','Màu của bước '+(sck+1));scd.style.left=Math.max(8,Math.min(scr.left,innerWidth-252))+'px';scd.style.top=(scr.bottom+6)+'px';scd.innerHTML='<div class="spg">'+STPAL.map(function(c){return '<button type="button" class="spc'+(c.toLowerCase()===sccur.toLowerCase()?' on':'')+'" data-act="stColorSet" data-c="'+c+'" style="background:'+c+'" aria-label="'+c+'"></button>'}).join('')+'<label class="spc spcu" title="Tự chọn" aria-label="Tự chọn"><input type="color" id="stcustom" value="'+sccur+'"></label></div><button type="button" class="btn sm" data-act="stColorSet" data-c="">Mặc định</button>';document.body.appendChild(scd);break}
 case 'stColorSet':{if(!stCtx)break;var sq=findP(stCtx.pid),sr=sq&&procById(sq,stCtx.proc),ss=sr&&sr.steps[stCtx.k];if(!ss)break;var sv=b.dataset.c||'';ss.color=/^#[0-9a-f]{6}$/i.test(sv)?sv:'';touch(sq);save();stColClose();render();break}
 case 'ovMenu':{var omr=b.getBoundingClientRect();openContextMenu(ovMenuItems(),omr.left,omr.bottom+4,{label:'Khối hiện ở Tổng quan',opener:b as HTMLElement})}break;
case 'ovToggle':ovToggle(b.dataset.block||'');render();break;
case 'ovApply':ovApply();render();break;
case 'ovReset':ovReset();render();break;
case 'procMenu':if(p){var pmr=b.getBoundingClientRect(),pcur=procSel(p).id;openContextMenu(p.processes.map(function(x){return {label:x.name+' · '+procSamples(p,x).length+' mẫu',icon:x.id===pcur?'i-ok':undefined,act:'procPick',data:{proc:x.id}}}),pmr.left,pmr.bottom+4,{label:'Chọn quy trình',opener:b as HTMLElement});var pmenu=document.querySelector<HTMLElement>('.ctxmenu');if(pmenu)pmenu.style.minWidth=pmr.width+'px'}break;
 case 'procPick':if(p){procSelMem[p.id]=b.dataset.proc;setProcAsk(null);render()}break;
 case 'procClone':{if(!p)break;var cs0=procSel(p),cn=newProc(cs0.name+' (bản sao)',cs0.steps.map(function(x){return {id:uid(),title:x.title,detail:x.detail||'',ownerId:PEOPLE.canAssign?x.ownerId:null,color:x.color||''}}));cn.baseId=cs0.id;cn.note=cs0.note||'';p.processes.push(cn);procSelMem[p.id]=cn.id;touch(p);logA('Nhân bản quy trình <b>'+esc(cs0.name)+'</b>',p.id);var cpx=p.id,cid=cn.id;pushUndo('Đã nhân bản quy trình',function(){var q=findP(cpx);if(!q)return false;var k=q.processes.findIndex(function(x){return x.id===cid});if(k<0)return false;q.processes.splice(k,1);delete procSelMem[q.id];return true});save();render();break}
 case 'procDel':{if(!p)break;var dp=procById(p,b.dataset.proc);if(!dp)break;var du=procSamples(p,dp).length;if(p.processes.length<2){toast('Dự án cần ít nhất một quy trình');break}if(du){toast('Quy trình còn '+du+' mẫu. Xóa hoặc chuyển các mẫu trước');break}var dk=p.processes.indexOf(dp),dpx=p.id;p.processes.splice(dk,1);delete procSelMem[p.id];touch(p);logA('Xóa quy trình <b>'+esc(dp.name)+'</b>',p.id);pushUndo('Đã xóa quy trình '+dp.name,function(){var q=findP(dpx);if(!q)return false;q.processes.splice(Math.min(dk,q.processes.length),0,dp);return true});save();render();break}
 case 'flowPick':if(p){flowSelMem[p.id]=b.dataset.fid;render()}break;
 case 'flowNew':{if(!p)break;var nf={id:uid(),name:'Sơ đồ '+(p.flows.length+1)};p.flows.push(nf);flowSelMem[p.id]=nf.id;touch(p);logA('Thêm sơ đồ <b>'+esc(nf.name)+'</b>',p.id);var nfp=p.id;pushUndo('Đã thêm sơ đồ '+nf.name,function(){var q=findP(nfp);if(!q)return false;q.flows=q.flows.filter(function(x){return x.id!==nf.id});return true});save();render();break}
 case 'flowDel':{if(!p)break;var df=p.flows.filter(function(x){return x.id===b.dataset.fid})[0];if(!df)break;var dfi=p.flows.indexOf(df),dfp=p.id;p.flows.splice(dfi,1);delete flowSelMem[p.id];touch(p);logA('Xóa sơ đồ <b>'+esc(df.name)+'</b>',p.id);pushUndo('Đã xóa sơ đồ '+df.name,function(){var q=findP(dfp);if(!q)return false;q.flows.splice(Math.min(dfi,q.flows.length),0,df);return true});save();render();break}
 case 'procView':procView[p.id]=b.dataset.v;render();break
 case 'flowFromSteps':{var fpr=procById(p,b.dataset.proc);if(!fpr)break;var oldF=fpr.flow?JSON.parse(JSON.stringify(fpr.flow)):null,fpx=p.id,fprid=fpr.id;fpr.flow=flowFromSteps(fpr.steps);touch(p);logA('Tạo sơ đồ từ các bước của quy trình <b>'+esc(fpr.name)+'</b>',p.id);pushUndo('Đã tạo sơ đồ từ các bước',function(){var q=findP(fpx),r=q&&procById(q,fprid);if(!r)return false;if(oldF)r.flow=oldF;else delete r.flow;touch(q);return true});save();render();break}
 case 'flowToSteps':{var tpr=procById(p,b.dataset.proc);if(!tpr||!hasFlow(tpr))break;var tids=tpr.steps.map(function(x){return x.id}),trows=stepsFromFlow(tpr.flow).filter(function(x){return !x.stepId||tids.indexOf(x.stepId)<0}).map(function(x){return {t:x.title,d:x.params,n:x.nodeId}});if(!trows.length){toast('Mọi hộp bước trong sơ đồ đã gắn với một bước.');break}impOpen(tpr.id,'review','',trows);break}
 case 'impFile':{var fi=document.querySelector('input[data-impfile]') as HTMLInputElement;if(fi){fi.dataset.proc=b.dataset.proc;fi.value='';fi.click()}break}
 case 'impPaste':impOpen(b.dataset.proc,'paste');break
 case 'impParse':{var ta1=$('dlg').querySelector('textarea[data-imptext]') as HTMLTextAreaElement;var br=breakdown(ta1?ta1.value:'');IMP.text=ta1?ta1.value:'';IMP.rows=br.map(function(x){return {t:x.t,d:x.d||''}});IMP.stage='review';impDlg();break}
 case 'impBack':IMP.stage='paste';impDlg();break
 case 'impDel':IMP.rows.splice(+b.dataset.i,1);impDlg();break
 case 'impMerge':{var mj0=+b.dataset.i,a0=IMP.rows[mj0-1],b0=IMP.rows[mj0];a0.d=[a0.d,b0.t,b0.d].filter(Boolean).join('\n');IMP.rows.splice(mj0,1);impDlg();break}
 case 'impApply':impApply();break
 case 'pstepAdd':{var pa=p&&procById(p,b.dataset.proc);if(!pa)break;var asn=procSnap(p,pa),apx=p.id,aid=pa.id;pa.steps.push({id:uid(),title:'',ownerId:null});procSamples(p,pa).forEach(function(sm){sm.steps.push(step({chems:[chem('','','g')]}))});touch(p);logA('Thêm bước '+pa.steps.length+' vào quy trình <b>'+esc(pa.name)+'</b>',p.id);pushUndo('Đã thêm bước '+pa.steps.length,function(){return procRestore(apx,aid,asn)});save();render();break}
 case 'pstepUp':case 'pstepDown':{var pm=p&&procById(p,b.dataset.proc);if(!pm)break;var mi=pm.steps.findIndex(function(x){return x.id===b.dataset.ps}),mj=a==='pstepUp'?mi-1:mi+1;if(mi<0||mj<0||mj>=pm.steps.length)break;var msn=procSnap(p,pm),mpx=p.id,mid=pm.id;var swap=function(arr){var t=arr[mi];arr[mi]=arr[mj];arr[mj]=t};swap(pm.steps);procSamples(p,pm).forEach(function(sm){if(sm.steps[mi]&&sm.steps[mj])swap(sm.steps)});touch(p);logA('Đổi thứ tự bước trong quy trình <b>'+esc(pm.name)+'</b>',p.id);pushUndo('Đã đổi thứ tự bước',function(){return procRestore(mpx,mid,msn)});save();render();break}
 case 'pstepDel':setProcAsk({proc:b.dataset.proc,ps:b.dataset.ps});render();break;
 case 'pstepDelNo':setProcAsk(null);render();break;
 case 'pstepDelOk':{setProcAsk(null);var pd=p&&procById(p,b.dataset.proc);if(!pd||pd.steps.length<2)break;var di=pd.steps.findIndex(function(x){return x.id===b.dataset.ps});if(di<0)break;var dsn=procSnap(p,pd),dpx2=p.id,did=pd.id;pd.steps.splice(di,1);procSamples(p,pd).forEach(function(sm){sm.steps.splice(di,1)});touch(p);logA('Xóa bước '+(di+1)+' khỏi quy trình <b>'+esc(pd.name)+'</b>',p.id);pushUndo('Đã xóa bước '+(di+1),function(){return procRestore(dpx2,did,dsn)});save();render();break}
 case 'pin':if(f)pinDlg(sid);break;
 case 'pinQuick':if(f){f.st.out={on:true,f:{res:1,cond:1,chems:1,img:1,note:1,proc:0},memo:(f.st.out&&f.st.out.memo)||'',t:Date.now()};logA('Ghim <b>'+esc(f.s.code)+' · bước '+(f.s.steps.indexOf(f.st)+1)+'</b> sang Output',f.p.id);touch(f.p);save();render();toast('Đã ghim sang Output')}break;
 case 'pinSave':if(!f)break;var pfd:any={};document.querySelectorAll<HTMLInputElement>('[data-pinf]').forEach(function(c){pfd[c.dataset.pinf]=c.checked?1:0});var pwas=isPin(f.st);f.st.out={on:true,f:pfd,memo:(($('pinMemo') as HTMLTextAreaElement).value||'').trim().slice(0,500),t:pwas&&f.st.out.t||Date.now()};if(!pwas)logA('Ghim <b>'+esc(f.s.code)+' · bước '+(f.s.steps.indexOf(f.st)+1)+'</b> sang Output',f.p.id);touch(f.p);save();closeDlg();render();toast(pwas?'Đã cập nhật mục ghim':'Đã ghim sang Output');break;
 case 'pinOff':if(f&&f.st.out){f.st.out.on=false;touch(f.p);save()}closeDlg();render();toast('Đã bỏ ghim');break;
 case 'outSel':if(p){S.open.outSel=S.open.outSel||{};S.open.outSel[p.id]=b.dataset.k;save();render()}break;
 case 'outMode':if(p){outCfg(p).mode=b.dataset.k==='pin'?'pin':'all';save();render()}break;
 case 'outCol':if(p){var occ=outCfg(p).cols,ok=b.dataset.k;if(ok in occ){occ[ok]=occ[ok]?0:1;save();render()}}break;
 case 'outCsv':if(p)dl((p.name||'project').replace(/[^\w\-]+/g,'_')+'_output.csv','\ufeff'+outCsv(p),'text/csv');break;
 case 'wsMode':S.open.wsView=b.dataset.k==='sum'?'sum':'full';save();render();break;
 case 'grpDone':{var gpr=p&&procById(p,b.dataset.proc),gk2=+b.dataset.k;if(!gpr||!(gk2>=0))break;var gst=procSamples(p,gpr).map(function(s){return s.steps[gk2]}).filter(Boolean);if(!gst.length)break;var gall=gst.every(function(x){return x.done}),gnow=Date.now();gst.forEach(function(x){x.done=gall?0:(x.done||gnow)});touch(p);logA((gall?'Bỏ hoàn thành':'Hoàn thành')+' cả bước '+(gk2+1)+' của <b>'+esc(gpr.name)+'</b>',p.id);save();render();toast(gall?'Đã bỏ hoàn thành bước '+(gk2+1):'Đã hoàn thành bước '+(gk2+1));break}
 case 'wsMore':if(p){var wmr=b.getBoundingClientRect(),wga=grpAllKeys(p),wgc=grpCollapsed(p.id).filter(function(k){return wga.indexOf(k)>-1}).length;openContextMenu([{label:'Mở rộng',act:'grpExpandAll',disabled:!wgc},{label:'Thu nhỏ',act:'grpCollapseAll',disabled:wgc>=wga.length},{separator:true},{label:'Xuất CSV',icon:'i-down',act:'csv'},{label:'Xuất Excel',icon:'i-down',act:'xlsx'}],wmr.right-160,wmr.bottom+4,{label:'Thêm',opener:b as HTMLElement})}break;
 case 'grpCollapseAll':if(p){grpCollapseAll(p);render()}break;
 case 'grpExpandAll':if(p){grpExpandAll(p.id);S.open.wsView='full';save();render()}break;
 case 'grpToggle':var gx=+b.dataset.gi,gl=grpCollapsed(p.id),gk=gl.indexOf(gx);if(gk>-1)gl.splice(gk,1);else gl.push(gx);grpSet(p.id,gl);render();break;
 case 'procRmSrc':{var rq=p&&procById(p,b.dataset.proc);if(rq){delete rq.srcName;touch(p);save();render()}break}
 case 'wsToggle':S.open.wsp=!(S.open.wsp!==false);save();render();break
 case 'addSample':closeDlg();if(b.dataset.proc)procSelMem[p.id]=b.dataset.proc;if(ptab(p)!=='work')setTab(p,'work');grpExpandAll(p.id);var ns=newSample(p);p.samples.push(ns);touch(p);logA('Thêm mẫu <b>'+esc(ns.code)+'</b> vào '+esc(p.name),p.id);save();render();setTimeout(function(){var r=document.querySelector<any>('tr[data-sid="'+esc(ns.id)+'"]');if(r){r.scrollIntoView({block:'center',behavior:'smooth'});r.classList.add('flash')}},50);break;
 case 'delSample':walk(S.projects,function(x){var i=x.samples.findIndex(function(s){return s.id===b.dataset.sample});if(i>-1){var s=x.samples.splice(i,1)[0],px=x.id,ix=i;touch(x);pushUndo('Đã xóa mẫu '+s.code,function(){var q=findP(px);if(!q)return false;q.samples.splice(Math.min(ix,q.samples.length),0,s);touch(q);return true})}});save();render();break;
 case 'stepDone':f.st.done=f.st.done?0:Date.now();touch(f.p);logA((f.st.done?'Hoàn thành':'Bỏ hoàn thành')+' bước '+(f.s.steps.indexOf(f.st)+1)+' của mẫu '+f.s.code,f.p);save();render();toast(f.st.done?'Đã hoàn thành lần thử':'Đã bỏ hoàn thành');break;
 case 'addChem':f.st.chems.push(chem('','',f.st.chems.length?f.st.chems[f.st.chems.length-1].unit:'g'));save();render();setTimeout(function(){var ins=document.querySelectorAll<HTMLElement>('input[data-step="'+esc(sid)+'"][data-path$=".name"]');if(ins.length)ins[ins.length-1].focus()},30);break;
 case 'delChem':var ck=+b.dataset.k,rm=f.st.chems.splice(ck,1)[0],cvv=f.st.cond&&f.st.cond.conc?f.st.cond.conc[rm.id]:undefined,csid=f.st.id;if(f.st.cond&&f.st.cond.conc)delete f.st.cond.conc[rm.id];pushUndo('Đã xóa hóa chất '+(rm.name||(ck+1)),function(){var fs2=findStep(csid);if(!fs2)return false;fs2.st.chems.splice(Math.min(ck,fs2.st.chems.length),0,rm);if(cvv!==undefined){fs2.st.cond=fs2.st.cond||{};fs2.st.cond.conc=fs2.st.cond.conc||{};fs2.st.cond.conc[rm.id]=cvv}touch(fs2.p);return true});save();render();break;
 case 'procFile':choose('',false,async function(fs){try{var rec=await STORE.upload(fs[0]);f.st.procFile=rec;touch(f.p);save();render()}catch(error){toast('Upload thất bại: '+error.message)}});break;
 case 'rmProcFile':(async function(){var old=f.st.procFile,psid=f.st.id;f.st.procFile=null;removeFileLater(old);if(old&&old.id)pushUndo('Đã gỡ tệp quy trình '+(old.name||''),function(){var fs3=findStep(psid);if(!fs3||!restoreFile(old))return false;fs3.st.procFile=old;touch(fs3.p);return true});clearTimeout(saveT);STORE.save(S);render();if(old&&old.id){if(await STORE.flush())commitFileRemove(old.id);else delete delFiles[old.id]}})();break;
 case 'addImg':choose('image/*,.pdf,.csv,.xlsx,.txt',true,async function(fs){var results=await Promise.allSettled(fs.map(function(file){return STORE.upload(file)}));var records=results.filter(function(r){return r.status==='fulfilled'}).map(function(r){return r.value});if(results.some(function(r){return r.status==='rejected'})){await Promise.all(records.map(function(r){return STORE.remove(r.id).catch(function(){})}));toast('Một hoặc nhiều tệp tải lên thất bại');return}f.st.images.push.apply(f.st.images,records);touch(f.p);logA('Tải '+records.length+' tệp cho mẫu <b>'+esc(f.s.code)+'</b>',f.p.id);save();render()});break;
 case 'rmImg':e.stopPropagation();(async function(){var ik=+b.dataset.k,old=f.st.images.splice(ik,1)[0],isid=f.st.id;removeFileLater(old);if(old&&old.id)pushUndo('Đã gỡ tệp '+(old.name||''),function(){var fs4=findStep(isid);if(!fs4||!restoreFile(old))return false;fs4.st.images.splice(Math.min(ik,fs4.st.images.length),0,old);touch(fs4.p);return true});clearTimeout(saveT);STORE.save(S);render();if(old&&old.id){if(await STORE.flush())commitFileRemove(old.id);else delete delFiles[old.id]}})();break;
 case 'view':var im=f.st.images[+b.dataset.k];openDlg(dhead(esc(f.s.code)+' · Hình ảnh',esc(im.name))+'<div class="db">'+(im.src?'<img src="'+esc(im.src)+'" alt="" style="max-width:100%;border-radius:8px;display:block;margin:0 auto">':'<a class="btn" href="'+STORE.url(im.id)+'">Tải tệp</a>')+'</div>');$('dlg').parentNode.classList.add('lightbox');break;
 case 'cond':condDlg(sid);break;
 case 'res':resDlg(sid);break;
 case 'clearCond':f.st.cond={};closeDlg();break;
 case 'clearRes':f.st.res={};closeDlg();break;
 case 'applyY':var v=$('ySug').dataset.v;if(v){f.st.res.yield=v;$('yIn').value=v;save()}break;
 case 'close':closeDlg();break;
 case 'settings':$('upop').classList.remove('on');settingsDlg();break;
 case 'saveSettings':(async function(){try{var user=await window.MemoryAuth.update({name:S.user.name,lab:$('setLab').value.trim(),language:$('setLanguage').value,username:$('setUsername').value.trim()});S.user.name=user.name;S.user.username=user.username||'';S.user.lab=user.lab;S.user.language=user.language;setLanguage(user.language);save();closeDlg();render()}catch(error){toast(error&&error.message?error.message:'Không lưu được cài đặt')}})();break;
 case 'profile':$('upop').classList.remove('on');profileDlg();break;
 case 'help':$('upop').classList.remove('on');helpDlg();break;
 case 'logout':(async function(){clearTimeout(saveT);STORE.save(S);if(!await STORE.flush()){toast('Chưa lưu được dữ liệu, hãy thử lại sau.');return}try{await window.MemoryAuth.logout();location.href='/login.html?out=1'}catch(error){toast('Không đăng xuất được. Hãy thử lại.')}})();break;

 case 'exportJson':dl('memory-lab.json',JSON.stringify(S,null,2),'application/json');break;
 case 'exportLanguageMap':dl('memory-language-map.json',JSON.stringify(languageMapping(),null,2),'application/json');break;
 case 'xlsx':(function(){var sp=XO.pid,ss=XO.sub;XO.pid=p.id;XO.sub=false;exportXlsx().catch(function(){toast('Không xuất được Excel')}).then(function(){XO.pid=sp;XO.sub=ss})})();break;
 case 'csv':dl((p.name||'project').replace(/[^\w\-]+/g,'_')+'.csv','﻿'+csv(p),'text/csv');break;
 case 'newChart':var nc=newChart(b.dataset.k,S.lastP&&findP(S.lastP)?S.lastP:null);charts().unshift(nc);save();go('chart',nc.id);break;
 case 'addRow':var cc1=findC(route.id);cc1.data[b.dataset.t].push([]);$('sheets').innerHTML=sheetHTML(cc1);redraw();break;
 case 'delRow':var cc2=findC(route.id);cc2.data[b.dataset.t].splice(+b.dataset.i,1);$('sheets').innerHTML=sheetHTML(cc2);redraw();break;
 case 'clrSheet':var cc3=findC(route.id);cc3.data[b.dataset.t]=[[],[],[],[],[]];$('sheets').innerHTML=sheetHTML(cc3);redraw(true);break;
 case 'addSer':var cc4=findC(route.id);cc4.params.sn.push('Chuỗi '+(cc4.params.sn.length+1));$('sheets').innerHTML=sheetHTML(cc4);redraw(true);break;
 case 'delSer':var cc5=findC(route.id),j=+b.dataset.j;cc5.params.sn.splice(j,1);cc5.data.d.forEach(function(r){r.splice(j+1,1)});$('sheets').innerHTML=sheetHTML(cc5);redraw(true);break;
 case 'resetSet':var cc6=findC(route.id);cc6.set=defSet(cc6.tpl);save();render();break;
 case 'delChart':var cc7=findC(route.id);openDlg(dhead('Xác nhận','Xóa biểu đồ “'+esc(cc7.name)+'”?')+'<div class="db"><div class="hint">Bảng số liệu và tùy chỉnh của biểu đồ sẽ bị xóa.</div></div><div class="df"><button class="btn" data-act="close">Hủy</button><button class="btn dg" data-act="confirmDelChart">Xóa</button></div>');break;
 case 'confirmDelChart':var cl=charts(),cdi=cl.findIndex(function(c){return c.id===route.id}),cdel=cl[cdi];S.charts=cl.filter(function(c){return c.id!==route.id});save();closeDlg();go('chart');if(cdel)pushUndo('Đã xóa biểu đồ “'+cdel.name+'”',function(){var l3=charts();l3.splice(Math.min(cdi,l3.length),0,cdel);S.charts=l3;return true});break;
 case 'chartPng':var cc8=findC(route.id);svgPng(chartSVG(cc8,1000,600).svg,(cc8.name||'chart').replace(/[đĐ]/g,'d').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\w]+/g,'_')+'.png',2);break;
 case 'chartSvg':var cc9=findC(route.id);dl((cc9.name||'chart').replace(/[đĐ]/g,'d').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\w]+/g,'_')+'.svg',chartSVG(cc9,1000,600).svg,'image/svg+xml');break;
 case 'fromProj':var cc10=findC(route.id),pp=cc10.project?findP(cc10.project):null;if(!pp){toast('Hãy gắn biểu đồ với một dự án trước');break}var rows=[];walk([pp],function(x){x.samples.forEach(function(sm){var tv=condVal(sm,'temp'),yv=finalYield(sm);if(tv!=null&&yv!=null)rows.push([fmt(tv,2),fmt(yv,2)])})});if(!rows.length){toast('Dự án chưa có mẫu đủ nhiệt độ và hiệu suất');break}cc10.params.xn='Nhiệt độ (°C)';cc10.params.sn=['Hiệu suất (%)'];cc10.data.d=rows.sort(function(a,b2){return a[0]-b2[0]});save();render();break;
 case 'switchTpl':e.preventDefault();var cc11=findC(route.id);cc11.tpl=b.dataset.k;cc11.name=TPL[b.dataset.k].name;save();render();break;
 case 'xfmt':XO.fmt=b.dataset.k;render();break;
 case 'doExport':doExport();break;
 case 'target':cst().t[route.id||CALCS[0].id]=b.dataset.k;save();render();break;
 case 'preset':var cc=C_(route.id),pr=cc.presets[+b.dataset.i][1];Object.keys(pr).forEach(function(k){var r=cval(cc,k);r.v=String(pr[k]);if(cc.v.find(function(v){return v[0]===k})[3]==='mm')r.u='g/mol';if(k==='d')r.u='g/mL'});if(typeof pr==='object'&&pr&&String(ctarget(cc)) in pr)cst().t[cc.id]=cc.t;save();render();break;
 case 'phMode':cst().ph.mode=b.dataset.k;save();render();break;
 case 'balEx':cst().bal.eq=b.dataset.e;save();render();break;
 case 'ucDim':cst().uc.d=b.dataset.k;cst().uc.f=DIM[b.dataset.k].b;save();render();break;
 case 'saveHist':var cr=$('cres').dataset.r;if(cr){cst().h.unshift({id:C_(route.id).id,n:C_(route.id).name,r:cr});cst().h=cst().h.slice(0,8);save();render();void 0}break;
 case 'clrHist':cst().h=[];save();render();break;
 case 'more':break;
 }});

export {};
