import { $ } from './util';
import { STORE, save } from './state';
import { render } from './render';
import { renderTree } from '../shell/sidebar';
import { language, translateText } from '../../lib/i18n';
var toastTimer: ReturnType<typeof setTimeout>;
function toast(m){var t=$('toast');t.textContent=m;t.classList.remove('act');t.classList.add('on');clearTimeout(toastTimer);toastTimer=setTimeout(function(){t.classList.remove('on')},2200)}
var undoStack: any[]=[],delFiles: any={};

var MACK=/Mac|iPhone|iPad/.test(navigator.platform||navigator.userAgent||'');
function hideToast(){var t=$('toast');clearTimeout(toastTimer);t.classList.remove('on','act')}
function toastUndo(m){var t=$('toast');t.textContent='';var a=document.createElement('span');a.textContent=m;var b=document.createElement('button');b.type='button';b.className='toast-undo';b.textContent=MACK?'Hoàn tác (⌘Z)':'Hoàn tác (Ctrl+Z)';b.onclick=function(){undoLast()};var x=document.createElement('button');x.type='button';x.className='toast-x';x.title='Đóng (Esc)';x.setAttribute('aria-label','Đóng');x.textContent='×';x.onclick=hideToast;t.appendChild(a);t.appendChild(b);t.appendChild(x);t.classList.add('on','act');clearTimeout(toastTimer);toastTimer=setTimeout(hideToast,5000)}
function pushUndo(label,fn){undoStack.push({label:label,fn:fn});if(undoStack.length>20)undoStack.shift();toastUndo(label)}
function undoLast(){var u=undoStack.pop();if(!u){toast('Không có thao tác để hoàn tác');return}var ok=false;try{ok=u.fn()}catch(err){ok=false}if(ok){save();render();renderTree();toast(undoText(true,u.label))}else toast(undoText(false,u.label))}
// "Đã xóa hóa chất 3" becomes "Đã hoàn tác: xóa hóa chất 3". Without its leading "Đã" the label matches no pattern,
// so in English translate the whole label first: "Undone: Chemical 3 deleted".
function undoText(done,label){var en=language()==='en';return en?(done?'Undone: ':'Cannot undo: ')+translateText(label):(done?'Đã hoàn tác: ':'Không thể hoàn tác: ')+label.replace(/^Đã /,'')}
function removeFileLater(f){if(!f||!f.id)return;delFiles[f.id]='wait'}
function commitFileRemove(id){if(delFiles[id]!=='wait')return;delFiles[id]=setTimeout(function(){delete delFiles[id];STORE.remove(id).catch(function(){toast('Đã gỡ file nhưng chưa xóa khỏi máy chủ')})},30000)}
function restoreFile(f){var h=delFiles[f.id];if(h===undefined)return false;if(h!=='wait')clearTimeout(h);delete delFiles[f.id];return true}

export { toast, delFiles, hideToast, pushUndo, undoLast, removeFileLater, commitFileRemove, restoreFile };
