/* ---------- routing ---------- */
var route:{v:string;id:string|null;tab?:string}={v:'menu',id:null};var ptabMem:Record<string,string>={};
function parse(){var h=location.hash.replace(/^#\/?/,'').split('/');route={v:h[0]||'menu',id:h[1]||null,tab:h[2]||''};if(['menu','project','calc','chart','export','archive','members','workspace','analysis','trash'].indexOf(route.v)<0)route.v='menu'}
function go(v,id: string|null=null,tab: string|null=null){location.hash='#/'+v+(id?'/'+id:'')+(id&&tab?'/'+tab:'')}
function ptab(p){var t=route.tab;if(t!=='overview'&&t!=='work'&&t!=='process'&&t!=='output')t=ptabMem[p.id]||'overview';ptabMem[p.id]=t;route.tab=t;return t}
function setTab(p,t){ptabMem[p.id]=t;route.tab=t;history.replaceState(null,'','#/project/'+p.id+'/'+t)}

export { route, parse, go, ptab, setTab };
