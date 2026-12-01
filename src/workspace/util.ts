import { locale } from '../i18n';
/* ---------- utils ---------- */
var $=function(id: string): any{return document.getElementById(id)};
var uid=function(){return Math.random().toString(36).slice(2,9)};
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function num(v){var n=parseFloat(String(v).replace(',','.'));return isFinite(n)?n:null}
function fmt(n,d=2){if(n==null||!isFinite(n))return '—';d=d==null?2:d;var s=(+n).toFixed(d);return s.replace(/\.?0+$/,'')||'0'}
function today(o=0){var t=new Date();t.setDate(t.getDate()-o);return t.toISOString().slice(0,10)}
function fdate(s){if(!s)return '';var t=new Date(s+'T00:00');return t.toLocaleDateString(locale(),{day:'2-digit',month:'2-digit',year:'numeric'})}

function setPath(o,p,v){var k=p.split('.');for(var i=0;i<k.length-1;i++){if(o[k[i]]==null||typeof o[k[i]]!=='object')o[k[i]]={};o=o[k[i]]}o[k[k.length-1]]=v}
function getPath(o,p){return p.split('.').reduce(function(a,k){return a==null?a:a[k]},o)}
function opts(list,sel){return list.map(function(u){return '<option'+(u===sel?' selected':'')+'>'+esc(u)+'</option>'}).join('')}
function ext(n){var m=/\.([a-z0-9]+)$/i.exec(n||'');return m?m[1].slice(0,4):'file'}
function toC(v,u){if(v==null)return null;return u==='K'?v-273.15:u==='°F'?(v-32)*5/9:v}
function toMin(v,u){if(v==null)return null;return u==='s'?v/60:u==='h'?v*60:u==='ngày'?v*1440:v}
function toAtm(v,u){if(v==null)return null;return u==='bar'?v/1.01325:u==='kPa'?v/101.325:u==='Pa'?v/101325:u==='mmHg'?v/760:v}
var MASSF={kg:1000,g:1,mg:1e-3,'µg':1e-6,L:1000,mL:1,'µL':1e-3};
var isVol=function(u){return /L$/.test(u)};

export { $, uid, esc, num, fmt, today, fdate, setPath, opts, ext, toC, toMin, toAtm, MASSF, isVol };
