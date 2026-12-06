import { register } from './index';
import { toast } from '../feedback';
import { S } from '../state';
import { fmt } from '../util';
import { render } from '../render';
import { csv, dl } from '../export-io';
import { languageMapping } from '../../i18n';
import { XO } from '../report';
import { doExport } from '../export-run';
import { exportXlsx } from '../zip-xlsx';

register('exportJson', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  dl('memory-lab.json',JSON.stringify(S,null,2),'application/json');
});

register('exportLanguageMap', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  dl('memory-language-map.json',JSON.stringify(languageMapping(),null,2),'application/json');
});

register('xlsx', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  (function(){
   var sp=XO.pid,ss=XO.sub;
   XO.pid=p.id;
   XO.sub=false;
   exportXlsx().catch(function(){
   toast('Không xuất được Excel')}).then(function(){
   XO.pid=sp;
   XO.sub=ss})})();
});

register('csv', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  dl((p.name||'project').replace(/[^\w\-]+/g,'_')+'.csv','﻿'+csv(p),'text/csv');
});

register('xfmt', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  XO.fmt=b.dataset.k;render();
});

register('doExport', (ctx) => {
  const { b, a, sid, f, p, e } = ctx;
  doExport();
});
