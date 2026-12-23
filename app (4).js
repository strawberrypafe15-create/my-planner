const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const STORAGE_KEY = "my-planner-v1";
const todayISO = () => { const d=new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; };
const parseDate = s => { const [y,m,d]=s.split("-").map(Number); return new Date(y,m-1,d); };
const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const fmt = s => { const d=parseDate(s); return `${d.getFullYear()}年${d.getMonth()+1}月${d.getDate()}日（${"日月火水木金土"[d.getDay()]}）`; };
const defaultData = {events:[],eventSeries:[],tasks:[]};
let data=load(), view="month", cursor=parseDate(todayISO()), selectedDate=todayISO(), taskFilter="open";
let editingEventId=null;
let editingSeriesContext=null;
let editingTaskId=null;
function load(){try{return {...defaultData,...JSON.parse(localStorage.getItem(STORAGE_KEY)||"{}")};}catch{return structuredClone(defaultData);}}
function save(){try{localStorage.setItem(STORAGE_KEY,JSON.stringify(data));return true;}catch(err){alert("端末内に保存できなかったよ。空き容量を確認して、バックアップを書き出してね。");return false;}}
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function startOfWeek(d){const x=new Date(d);x.setDate(x.getDate()-x.getDay());return x;}
function addMonthsSafe(date, months){const day=date.getDate(), target=new Date(date.getFullYear(),date.getMonth()+months,1);target.setDate(Math.min(day,new Date(target.getFullYear(),target.getMonth()+1,0).getDate()));return target;}
function datesFor(start, until, frequency){
  if(frequency==="none")return [start];
  const end=until?parseDate(until):new Date(parseDate(start).getFullYear()+2,parseDate(start).getMonth(),parseDate(start).getDate());
  const out=[], first=parseDate(start); let d=new Date(first), guard=0, monthIndex=0;
  while(d<=end && guard++<800){
    out.push(iso(d));
    if(frequency==="weekly")d.setDate(d.getDate()+7);
    else if(frequency==="biweekly")d.setDate(d.getDate()+14);
    else d=addMonthsSafe(first,++monthIndex);
  }
  return out;
}
function isOccurrence(start, date, frequency, anchor=start){
  if(!start || date<start)return false;
  const a=parseDate(anchor||start), b=parseDate(date);
  if(frequency==="weekly"||frequency==="biweekly"){
    const days=Math.round((b-a)/86400000);
    return days>=0 && days%(frequency==="weekly"?7:14)===0;
  }
  if(frequency==="monthly"){
    const months=(b.getFullYear()-a.getFullYear())*12+b.getMonth()-a.getMonth();
    const expected=Math.min(a.getDate(),new Date(b.getFullYear(),b.getMonth()+1,0).getDate());
    return months>=0 && b.getDate()===expected;
  }
  return false;
}
function categoryLabel(c){return ({uni:"大学・授業",music:"軽音",act:"ACT",wind:"吹奏",work:"アルバイト",volunteer:"ボランティア",other:"その他"})[c]||"その他";}
function eventsOn(date){
  const singles=data.events.filter(e=>e.date===date).map(e=>({...e,occurrenceDate:date,source:"single"}));
  const recurring=[];
  for(const s of data.eventSeries){
    const start=s.startDate||s.start||s.date;
    if(!start || date<start || (s.until && date>s.until))continue;
    if(!isOccurrence(start,date,s.frequency,s.anchorDate||start))continue;
    const exception=s.exceptions?.[date];
    if(exception?.skip)continue;
    recurring.push({...s,...(exception?.override||{}),date,occurrenceDate:date,source:"series",seriesId:s.id});
  }
  return [...singles,...recurring].sort((a,b)=>(a.start||"").localeCompare(b.start||""));
}
function render(){
  const todoVisible=!$("#todo-panel").classList.contains("hidden");
  $$(".tab").forEach(b=>b.classList.toggle("active",b.dataset.tab===(todoVisible?"todo":"calendar")));
  renderCalendar();renderTasks();
}
function renderCalendar(){
  $("#period-label").textContent=view==="month"?`${cursor.getFullYear()}年 ${cursor.getMonth()+1}月`:view==="week"?(()=>{const a=startOfWeek(cursor),b=new Date(a);b.setDate(a.getDate()+6);return `${a.getMonth()+1}/${a.getDate()} – ${b.getMonth()+1}/${b.getDate()}`;})():fmt(selectedDate);
  const grid=$("#calendar-grid");grid.innerHTML="";
  if(view==="month"){
    ["日","月","火","水","木","金","土"].forEach(w=>grid.insertAdjacentHTML("beforeend",`<div class="weekday">${w}</div>`));
    const first=new Date(cursor.getFullYear(),cursor.getMonth(),1),start=startOfWeek(first);
    for(let i=0;i<42;i++){const d=new Date(start);d.setDate(start.getDate()+i);addDateCell(grid,d,d.getMonth()!==cursor.getMonth());}
  }else{
    const start=view==="week"?startOfWeek(cursor):parseDate(selectedDate),count=view==="week"?7:1;
    if(view==="week")["日","月","火","水","木","金","土"].forEach(w=>grid.insertAdjacentHTML("beforeend",`<div class="weekday">${w}</div>`));
    for(let i=0;i<count;i++){const d=new Date(start);d.setDate(start.getDate()+i);addDateCell(grid,d,false);}
  }
  $("#selected-date-label").textContent=fmt(selectedDate);
  const items=eventsOn(selectedDate);
  const dayTasks=data.tasks.filter(t=>t.due===selectedDate).sort((a,b)=>Number(a.done)-Number(b.done));
  const eventHTML=items.map(e=>`<article class="event-card" data-category="${esc(e.category)}"><div class="event-time">${e.start||"終日"}${e.end?`<br>– ${e.end}`:""}</div><div class="event-main"><strong class="event-title-marker">${esc(e.title)}</strong><p>${categoryLabel(e.category)}${e.source==="series"?" · 繰り返し":""}${e.location?` · ${esc(e.location)}`:""}${e.note?` · ${esc(e.note)}`:""}</p></div><button class="delete-button" data-event-action="${e.source}" data-event-id="${e.id}" data-series-id="${e.seriesId||""}" data-date="${e.date}" aria-label="予定の操作">⋯</button></article>`).join("");
  const taskHTML=dayTasks.map(t=>`<article class="day-task ${t.done?"completed":""}"><input class="task-check" type="checkbox" data-day-task-check="${t.id}" ${t.done?"checked":""} aria-label="ToDo完了"><div><strong>${esc(t.title)}</strong><p>ToDo${t.seriesId?" · 繰り返し":""}${t.note?` · ${esc(t.note)}`:""}</p></div></article>`).join("");
  const empty=!eventHTML&&!taskHTML;
  $("#day-events").innerHTML=(eventHTML||"")+(taskHTML?`<div class="day-task-heading">この日のToDo</div>${taskHTML}`:"")+(empty?`<div class="empty-state">この日の予定もToDoもまだないよ。<br>ゆっくり追加してね ✾</div>`:"");
}
function addDateCell(grid,d,outside){
  const date=iso(d),ev=eventsOn(date),hasTasks=data.tasks.some(t=>t.due===date&&!t.done),cell=document.createElement("button");
  cell.className=`date-cell${outside?" outside":""}${date===todayISO()?" today":""}${date===selectedDate?" selected":""}`;
  cell.innerHTML=`<span class="day-number">${d.getDate()}</span><span class="dots">${[...new Set(ev.map(e=>e.category))].slice(0,3).map(c=>`<i class="dot ${c}"></i>`).join("")}${hasTasks?`<i class="dot task-dot"></i>`:""}</span>`;
  cell.addEventListener("click",()=>{selectedDate=date;cursor=new Date(d);if(view==="month"){view="day";$$("[data-view]").forEach(b=>b.classList.toggle("selected",b.dataset.view===view));}renderCalendar();});grid.append(cell);
}
function renderTasks(){
  const list=$("#task-list"),now=todayISO();
  const tasks=data.tasks.filter(t=>{
    if(taskFilter==="open")return !t.done;
    if(taskFilter==="history")return t.done&&t.completedAt&&(Date.now()-new Date(t.completedAt).getTime()<=7*86400000);
    return t.done;
  }).sort((a,b)=>a.due.localeCompare(b.due));
  list.innerHTML=tasks.length?tasks.map(t=>`<article class="task-card ${t.done?"completed":""}"><input class="task-check" type="checkbox" data-task-check="${t.id}" ${t.done?"checked":""} aria-label="完了"><div class="task-body"><strong>${esc(t.title)}</strong>${t.note?`<p>${esc(t.note)}</p>`:""}${t.seriesId?'<p>繰り返しタスク</p>':""}</div><span class="task-due ${!t.done&&t.due<now?"overdue":""}">${esc(t.due)}${!t.done&&t.due<now?" 過ぎてる":""}</span><button class="task-edit-button" data-edit-task="${t.id}" aria-label="ToDoを編集">編集</button><button class="delete-button" data-delete-task="${t.id}" aria-label="削除">×</button></article>`).join(""):`<div class="empty-state">${taskFilter==="history"?"直近7日間の完了タスクはまだないよ。":taskFilter==="archive"?"完了したタスクはまだないよ。":"ToDoはまだないよ。ひとつずつ進めよう ♡"}</div>`;
}
function shiftPeriod(n){if(view==="month")cursor=new Date(cursor.getFullYear(),cursor.getMonth()+n,1);else if(view==="week")cursor.setDate(cursor.getDate()+7*n);else{const d=parseDate(selectedDate);d.setDate(d.getDate()+n);selectedDate=iso(d);cursor=d;}renderCalendar();}
$$(".tab").forEach(b=>b.addEventListener("click",()=>{const todo=b.dataset.tab==="todo";$("#calendar-panel").classList.toggle("hidden",todo);$("#todo-panel").classList.toggle("hidden",!todo);render();}));
$$("[data-view]").forEach(b=>b.addEventListener("click",()=>{view=b.dataset.view;$$("[data-view]").forEach(x=>x.classList.toggle("selected",x===b));renderCalendar();}));
$("#prev-period").addEventListener("click",()=>shiftPeriod(-1));$("#next-period").addEventListener("click",()=>shiftPeriod(1));
$("#today-button").addEventListener("click",()=>{cursor=parseDate(todayISO());selectedDate=todayISO();renderCalendar();});
function openEventEditor(item=null, seriesContext=null){
  editingEventId=item?.source==="single"?item.id:(item&&!seriesContext?item.id:null);
  editingSeriesContext=seriesContext;
  $("#event-form").reset();
  $("#event-dialog").querySelector(".dialog-heading h2").textContent=item?(seriesContext?({one:"今回だけ変更",future:"今回以降を変更",all:"繰り返し全体を変更"}[seriesContext.scope]):"予定を編集"):"予定を追加";
  $("#event-form button[type='submit']").textContent=item?"変更を保存":"保存する";
  $("#event-title").value=item?.title||"";
  $("#event-date").value=item?.date||selectedDate;
  $("#event-date").disabled=!!seriesContext;
  $("#event-category").value=item?.category||"uni";
  $("#event-start").value=item?.start||"";
  $("#event-end").value=item?.end||"";
  $("#event-note").value=item?.note||"";
  $("#event-location").value=item?.location||"";
  $("#event-repeat").value="none"; $("#event-until").value="";
  $("#event-repeat").closest(".form-row").classList.toggle("hidden",!!item);
  $("#event-dialog").showModal();
}
$("#add-event").addEventListener("click",()=>openEventEditor());
$("#add-task").addEventListener("click",()=>{$("#task-due").value=todayISO();$("#task-until").value="";$("#task-repeat").value="none";$("#task-dialog").showModal();});
$$("[data-close]").forEach(b=>b.addEventListener("click",()=>$("#"+b.dataset.close).close()));
$("#event-form").addEventListener("submit",e=>{
  e.preventDefault();
  const date=$("#event-date").value,frequency=editingEventId?"none":$("#event-repeat").value,until=$("#event-until").value||null;
  const fields={title:$("#event-title").value.trim(),startDate:date,date,category:$("#event-category").value,start:$("#event-start").value,end:$("#event-end").value,location:$("#event-location").value.trim(),note:$("#event-note").value.trim()};
  if(!fields.title||!date){alert("予定の名前と日付を入力してね。");return;}
  if(until&&until<date){alert("終了日は開始日以降にしてね。");return;}
  if(fields.start&&fields.end&&fields.end<fields.start){alert("終了時刻は開始時刻より後にしてね。");return;}
  if(editingSeriesContext){
    const {series,date,scope}=editingSeriesContext;
    const editable={title:fields.title,category:fields.category,start:fields.start,end:fields.end,location:fields.location,note:fields.note};
    if(scope==="one"){
      series.exceptions??={};
      series.exceptions[date]={...(series.exceptions[date]||{}),skip:false,override:{...(series.exceptions[date]?.override||{}),...editable}};
    }else if(scope==="future"){
      const previousDay=iso(new Date(parseDate(date).getTime()-86400000));
      const next={...series,id:crypto.randomUUID(),startDate:date,date,anchorDate:series.anchorDate||series.startDate||series.start||series.date,...editable,exceptions:{}};
      series.until=previousDay;
      data.eventSeries.push(next);
    }else{
      Object.assign(series,editable);
    }
  }else if(editingEventId){
    const existing=data.events.find(x=>x.id===editingEventId);
    if(existing)Object.assign(existing,fields);
  }else{
    const item={id:crypto.randomUUID(),...fields};
    if(frequency==="none")data.events.push(item);
    else data.eventSeries.push({...item,frequency,until,exceptions:{}});
  }
  save();$("#event-dialog").close();editingEventId=null;editingSeriesContext=null;
  selectedDate=date;cursor=parseDate(date);renderCalendar();
});
$("#task-form").addEventListener("submit",e=>{
  e.preventDefault();const due=$("#task-due").value,frequency=$("#task-repeat").value,until=$("#task-until").value||null;
  if(!$("#task-title").value.trim()){alert("やることを入力してね。");return;}
  if(until&&until<due){alert("終了日は最初の締切日以降にしてね。");return;}
  const dates=datesFor(due,until,frequency),seriesId=frequency==="none"?null:crypto.randomUUID();
  dates.forEach(date=>data.tasks.push({id:crypto.randomUUID(),title:$("#task-title").value.trim(),due:date,note:$("#task-note").value.trim(),done:false,createdAt:new Date().toISOString(),seriesId}));
  save();e.target.reset();$("#task-dialog").close();renderTasks();renderCalendar();
});
$("#day-events").addEventListener("click",e=>{
  const taskCheck=e.target.closest("[data-day-task-check]");if(taskCheck){const t=data.tasks.find(x=>x.id===taskCheck.dataset.dayTaskCheck);if(t){t.done=taskCheck.checked;t.completedAt=taskCheck.checked?new Date().toISOString():null;save();renderCalendar();}return;}
  const b=e.target.closest("[data-event-action]");if(!b)return;
  const date=b.dataset.date,source=b.dataset.eventAction;
  if(source==="single"){
    const ev=data.events.find(x=>x.id===b.dataset.eventId);if(!ev)return;
    const action=prompt("予定の操作を選んでね：\\n1 = 予定を編集\\n2 = 削除\\n（キャンセルで戻る）");
    if(action==="1")openEventEditor(ev);
    if(action==="2"&&confirm("この予定を削除する？")){data.events=data.events.filter(x=>x.id!==ev.id);save();renderCalendar();}
    return;
  }
  const s=data.eventSeries.find(x=>x.id===b.dataset.seriesId);if(!s)return;
  const action=prompt("繰り返し予定の操作：\n1 = 今回だけ変更\n2 = 今回だけお休み\n3 = 今回以降を変更\n4 = 今回以降を削除（繰り返し終了）\n5 = この繰り返し予定をすべて削除\n6 = 繰り返し予定をすべて変更");
  if(action==="1"||action==="3"||action==="6"){
    const scope=action==="1"?"one":action==="3"?"future":"all";
    const base={...s,...(s.exceptions?.[date]?.override||{}),date,source:"series"};
    openEventEditor(base,{series:s,date,scope});
  }
  if(action==="2"){s.exceptions??={};s.exceptions[date]={skip:true};save();renderCalendar();}
  if(action==="4"&&confirm("この日から先の繰り返しを終了する？")){s.until=new Date(parseDate(date).getTime()-86400000).toISOString().slice(0,10);save();renderCalendar();}
  if(action==="5"&&confirm("この繰り返し予定をすべて削除する？")){data.eventSeries=data.eventSeries.filter(x=>x.id!==s.id);save();renderCalendar();}
});
$("#task-list").addEventListener("change",e=>{const b=e.target.closest("[data-task-check]");if(!b)return;const t=data.tasks.find(x=>x.id===b.dataset.taskCheck);if(t){t.done=b.checked;t.completedAt=b.checked?new Date().toISOString():null;save();renderTasks();renderCalendar();}});
$("#task-list").addEventListener("click",e=>{
  const edit=e.target.closest("[data-edit-task]");
  if(edit){
    const t=data.tasks.find(x=>x.id===edit.dataset.editTask);if(!t)return;
    const title=prompt("やること",t.title);if(title===null)return;
    if(!title.trim()){alert("やることを入力してね。");return;}
    const due=prompt("締切（YYYY-MM-DD）",t.due);if(due===null)return;
    if(!/^\d{4}-\d{2}-\d{2}$/.test(due)||Number.isNaN(parseDate(due).getTime())){alert("日付は YYYY-MM-DD の形で入力してね。");return;}
    const note=prompt("メモ",t.note||"");if(note===null)return;
    Object.assign(t,{title:title.trim(),due,note});save();renderTasks();renderCalendar();return;
  }
  const b=e.target.closest("[data-delete-task]");if(!b)return;
  if(confirm("このToDoだけ削除する？")){data.tasks=data.tasks.filter(x=>x.id!==b.dataset.deleteTask);save();renderTasks();renderCalendar();}
});
$$("[data-filter]").forEach(b=>b.addEventListener("click",()=>{taskFilter=b.dataset.filter;$$("[data-filter]").forEach(x=>x.classList.toggle("active",x===b));renderTasks();}));


// 2026年度後期の登録済み時間割テンプレート。Googleカレンダーには書き込まず、このアプリ内だけに追加する。
const CLASS_TEMPLATE = [
  {title:"感情人格心理学",weekday:1,start:"13:10",end:"14:40"},
  {title:"健康スポーツと社会",weekday:1,start:"14:50",end:"16:20"},
  {title:"人権の現代的課題B",weekday:1,start:"16:30",end:"18:00"},
  {title:"幼児の健康",weekday:2,start:"10:50",end:"12:20"},
  {title:"教育学概論",weekday:2,start:"13:10",end:"14:40"},
  {title:"初年次教育2A",weekday:2,start:"16:30",end:"18:00"},
  {title:"発達障害児の生理病理",weekday:3,start:"10:50",end:"12:20"},
  {title:"特別支援教育1",weekday:4,start:"10:50",end:"12:20"},
  {title:"乳児保育1",weekday:4,start:"13:10",end:"14:40"},
  {title:"子ども家庭福祉1",weekday:4,start:"16:30",end:"18:00"},
  {title:"Communicative English 2a",weekday:5,start:"09:10",end:"10:40"},
  {title:"子どもの保健",weekday:5,start:"10:50",end:"12:20"},
  {title:"特別支援教育総論",weekday:5,start:"13:10",end:"14:40"}
];
function importClassTimetable(){
  const from="2026-12-14", until="2027-01-31";
  const breakStart="2026-12-26", breakEnd="2027-01-03";
  const existingSeries=data.eventSeries.filter(s=>s.importSource==="class-timetable-2026b");
  if(existingSeries.length){
    alert("この授業時間割はすでに取り込まれているみたい。重複を防ぐため、今回は追加しなかったよ。");
    return;
  }
  const pending=[];
  for(const item of CLASS_TEMPLATE){
    const first=parseDate(from);
    while(first.getDay()!==item.weekday)first.setDate(first.getDate()+1);
    const firstDate=iso(first);
    const sameSeries=data.eventSeries.some(s=>
      s.title===item.title && s.category==="uni" && s.start===item.start &&
      parseDate(s.startDate||s.start||s.date).getDay()===item.weekday &&
      ["weekly","biweekly"].includes(s.frequency)
    );
    if(sameSeries)continue;
    const exceptions={};
    for(let d=parseDate(firstDate);d<=parseDate(until);d.setDate(d.getDate()+7)){
      const date=iso(d);
      if(date>=breakStart&&date<=breakEnd)exceptions[date]={skip:true};
      const duplicate=data.events.some(e=>e.date===date&&e.title===item.title&&e.start===item.start&&e.category==="uni");
      if(duplicate)exceptions[date]={skip:true};
    }
    pending.push({id:crypto.randomUUID(),title:item.title,startDate:firstDate,date:firstDate,category:"uni",start:item.start,end:item.end,location:"",note:"",frequency:"weekly",until,exceptions,importSource:"class-timetable-2026b"});
  }
  if(!pending.length){
    alert("同じ授業予定がすでに登録されているため、新しい予定は追加しなかったよ。");
    return;
  }
  const skipped=pending.reduce((n,s)=>n+Object.values(s.exceptions).filter(x=>x.skip).length,0);
  const message=`授業の繰り返し予定を${pending.length}科目分追加するよ。\n\n期間：${from}〜${until}\n冬休み：${breakStart}〜${breakEnd}はお休み\n重複として除外する日：${skipped}件\n\n追加先はMy Planner ♡内だけで、Googleカレンダーは変更しないよ。続ける？`;
  if(!confirm(message))return;
  data.eventSeries.push(...pending);
  if(save()){
    selectedDate=todayISO();cursor=parseDate(selectedDate);render();
    alert(`${pending.length}科目分の授業予定を取り込んだよ。カレンダーで確認してね ✾`);
  }
}
$('#import-classes').addEventListener('click',importClassTimetable);

function downloadBackup(){
  const payload={app:"My Planner ♡",formatVersion:1,exportedAt:new Date().toISOString(),data};
  const blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json"});
  const url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download=`my-planner-backup-${todayISO()}.json`;
  document.body.append(a);a.click();a.remove();URL.revokeObjectURL(url);
}
function validateBackup(parsed){
  const c=parsed?.data??parsed;
  const validDate=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(parseDate(v).getTime());
  if(!c||!Array.isArray(c.events)||!Array.isArray(c.eventSeries)||!Array.isArray(c.tasks))return null;
  if(!c.events.every(x=>x&&typeof x.id==="string"&&typeof x.title==="string"&&validDate(x.date)))return null;
  if(!c.eventSeries.every(x=>x&&typeof x.id==="string"&&typeof x.title==="string"&&validDate(x.startDate||x.start||x.date)&&["weekly","biweekly","monthly"].includes(x.frequency)))return null;
  if(!c.tasks.every(x=>x&&typeof x.id==="string"&&typeof x.title==="string"&&validDate(x.due)&&typeof x.done==="boolean"))return null;
  return {events:c.events,eventSeries:c.eventSeries,tasks:c.tasks};
}
$("#export-backup").addEventListener("click",downloadBackup);
$("#import-backup").addEventListener("click",()=>$("#backup-file").click());
$("#backup-file").addEventListener("change",async e=>{
  const file=e.target.files?.[0];if(!file)return;
  try{
    const restored=validateBackup(JSON.parse(await file.text()));
    if(!restored){alert("このバックアップは読み込めない形式みたい。My Planner ♡ のバックアップファイルを選んでね。");return;}
    if(!confirm("現在このブラウザに保存されている予定・ToDoを、選んだバックアップの内容に置き換えるよ。続ける？"))return;
    data=restored;save();selectedDate=todayISO();cursor=parseDate(selectedDate);render();
    alert("バックアップを読み込んだよ。予定とToDoを確認してね。");
  }catch(err){alert("ファイルを読み込めなかったよ。JSON形式のバックアップか確認してね。");}
  finally{e.target.value="";}
});

if("serviceWorker"in navigator&&location.protocol.startsWith("http"))navigator.serviceWorker.register("./sw.js").catch(()=>{});
render();

// Google Calendar hand-off (iCalendar .ics). This is a safe manual bridge, not live OAuth sync.
const icsEscape = value => String(value ?? "").replace(/\\/g,"\\\\").replace(/\n/g,"\\n").replace(/,/g,"\\,").replace(/;/g,"\\;");
const icsUnescape = value => String(value ?? "").replace(/\\n/gi,"\n").replace(/\\,/g,",").replace(/\\;/g,";").replace(/\\\\/g,"\\");
function icsDate(date,time=""){
  return date.replaceAll("-","")+(time?"T"+time.replace(":","")+"00":"");
}
function icsLine(name,value){return `${name}:${value}`;}
function foldIcsLine(line){
  const out=[];let chunk="",bytes=0;
  for(const ch of line){const n=new TextEncoder().encode(ch).length;if(bytes+n>73){out.push(chunk);chunk=" ";bytes=1;}chunk+=ch;bytes+=n;}
  out.push(chunk);return out.join("\r\n");
}
function makeVevent(item,{uid,recurrenceId}={}){
  const date=item.date||item.startDate||item.start;
  const start=item.start||"";const end=item.end||"";
  const allDay=!start;
  const lines=["BEGIN:VEVENT",icsLine("UID",uid||item.googleUid||`${item.id||crypto.randomUUID()}@my-planner`),icsLine("DTSTAMP",new Date().toISOString().replace(/[-:]/g,"").replace(/\.\d{3}/,"")),
    allDay?icsLine("DTSTART;VALUE=DATE",icsDate(date)):icsLine("DTSTART;TZID=Asia/Tokyo",icsDate(date,start)),
    allDay?icsLine("DTEND;VALUE=DATE",icsDate(addDaysISO(date,1))):icsLine("DTEND;TZID=Asia/Tokyo",icsDate(date,end||start))];
  if(recurrenceId)lines.push(icsLine("RECURRENCE-ID;TZID=Asia/Tokyo",icsDate(recurrenceId,start)));
  lines.push(icsLine("SUMMARY",icsEscape(item.title)),icsLine("CATEGORIES",icsEscape(categoryLabel(item.category))),icsLine("DESCRIPTION",icsEscape(item.note||"")));
  if(item.location)lines.push(icsLine("LOCATION",icsEscape(item.location)));
  lines.push("END:VEVENT");return lines;
}
function addDaysISO(date,days){const d=parseDate(date);d.setDate(d.getDate()+days);return iso(d);}
function exportCalendarICS(){
  const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//My Planner//JP","CALSCALE:GREGORIAN","METHOD:PUBLISH"];
  for(const ev of data.events)lines.push(...makeVevent(ev));
  let exceptionOverrides=0;
  for(const series of data.eventSeries){
    const start=series.startDate||series.start||series.date;if(!start)continue;
    const base=makeVevent({...series,date:start});
    const ruleFreq=series.frequency==="biweekly"?"WEEKLY":series.frequency==="monthly"?"MONTHLY":"WEEKLY";
    const interval=series.frequency==="biweekly"?2:1;
    const until=series.until?`;UNTIL=${series.until.replaceAll("-","")}T235959Z`:"";
    const rrule=`FREQ=${ruleFreq};INTERVAL=${interval}${until}`;
    const idx=base.findIndex(x=>x.startsWith("END:VEVENT"));
    base.splice(idx,0,icsLine("RRULE",rrule));
    const excluded=Object.entries(series.exceptions||{}).filter(([,v])=>v?.skip||v?.override).map(([d])=>d);
    if(excluded.length)base.splice(idx+1,0,icsLine("EXDATE;TZID=Asia/Tokyo",excluded.map(d=>icsDate(d,series.start||"")).join(",")));
    lines.push(...base);
    for(const [date,ex] of Object.entries(series.exceptions||{})){
      if(ex?.override&&!ex.skip){exceptionOverrides++;const override={...series,...ex.override,date};lines.push(...makeVevent(override,{uid:`${series.id}-${date}@my-planner`,recurrenceId:date}));}
    }
  }
  lines.push("END:VCALENDAR");
  const content=lines.map(foldIcsLine).join("\r\n")+"\r\n";
  const blob=new Blob([content],{type:"text/calendar;charset=utf-8"});
  const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=`my-planner-${todayISO()}.ics`;document.body.append(a);a.click();a.remove();URL.revokeObjectURL(url);
  alert(`カレンダーを書き出したよ。\n単発予定：${data.events.length}件\n繰り返し予定：${data.eventSeries.length}件\n個別変更：${exceptionOverrides}件\n\nGoogleカレンダーでは「設定」→「インポート/エクスポート」から .ics を読み込めるよ。`);
}
function unfoldICS(text){return text.replace(/\r?\n[ \t]/g,"").split(/\r?\n/).filter(Boolean);}
function getProp(lines,name){const prefix=name.toUpperCase();const line=lines.find(x=>x.split(":",1)[0].split(";")[0].toUpperCase()===prefix);if(!line)return null;return line.slice(line.indexOf(":")+1);}
function getPropLine(lines,name){const prefix=name.toUpperCase();return lines.find(x=>x.split(":",1)[0].split(";")[0].toUpperCase()===prefix)||null;}
function parseICSDate(line){
  if(!line)return null;const [head,value]=line.split(/:(.*)/s);if(!value)return null;
  const dateOnly=/VALUE=DATE/i.test(head)||/^\d{8}$/.test(value);
  if(dateOnly){const v=value.slice(0,8);return {date:`${v.slice(0,4)}-${v.slice(4,6)}-${v.slice(6,8)}`,time:"",allDay:true};}
  if(value.endsWith("Z")){const stamp=`${value.slice(0,4)}-${value.slice(4,6)}-${value.slice(6,8)}T${value.slice(9,11)}:${value.slice(11,13)}:${value.slice(13,15)}Z`;const d=new Date(stamp);return {date:iso(d),time:`${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}`,allDay:false};}
  const v=value.replace(/[^0-9T]/g,"");return {date:`${v.slice(0,4)}-${v.slice(4,6)}-${v.slice(6,8)}`,time:v.length>=15?`${v.slice(9,11)}:${v.slice(11,13)}`:"",allDay:false};
}
function parseICSRule(rule){const o={};(rule||"").split(";").forEach(part=>{const [k,v]=part.split("=");if(k&&v)o[k.toUpperCase()]=v.toUpperCase();});return o;}
function categoryFromICS(value){const label=icsUnescape(value||"");const map={"大学・授業":"uni","軽音":"music","ACT":"act","吹奏":"wind","アルバイト":"work","ボランティア":"volunteer","その他":"other"};return map[label]||"other";}
function importCalendarICS(text){
  const lines=unfoldICS(text),blocks=[];let current=null;
  for(const line of lines){if(line.toUpperCase()==="BEGIN:VEVENT")current=[];else if(line.toUpperCase()==="END:VEVENT"){if(current)blocks.push(current);current=null;}else if(current)current.push(line);}
  const incoming=[],skippedUnsupported=[];
  for(const block of blocks){
    const title=icsUnescape(getProp(block,"SUMMARY")||"（タイトルなし）");
    const startLine=getPropLine(block,"DTSTART"),endLine=getPropLine(block,"DTEND");
    const st=parseICSDate(startLine);const en=parseICSDate(endLine);
    if(!st?.date)continue;
    const uid=getProp(block,"UID")||"";const rrule=parseICSRule(getProp(block,"RRULE"));
    let frequency="none";
    if(rrule.FREQ==="WEEKLY")frequency=Number(rrule.INTERVAL||1)===2?"biweekly":"weekly";
    else if(rrule.FREQ==="MONTHLY")frequency="monthly";
    else if(rrule.FREQ)skippedUnsupported.push(title);
    const untilRaw=rrule.UNTIL||"";const until=untilRaw.length>=8?`${untilRaw.slice(0,4)}-${untilRaw.slice(4,6)}-${untilRaw.slice(6,8)}`:null;
    const item={id:crypto.randomUUID(),title,date:st.date,startDate:st.date,category:categoryFromICS(getProp(block,"CATEGORIES")),start:st.time,end:en?.time||"",location:icsUnescape(getProp(block,"LOCATION")||""),note:icsUnescape(getProp(block,"DESCRIPTION")||""),googleUid:uid,importSource:"google-ics"};
    const exdates=[];
    for(const line of block.filter(x=>x.toUpperCase().startsWith("EXDATE"))){const value=line.slice(line.indexOf(":")+1);for(const part of value.split(",")){const parsed=parseICSDate(line.slice(0,line.indexOf(":"))+":"+part);if(parsed?.date)exdates.push(parsed.date);}}
    if(frequency!=="none"){
      item.frequency=frequency;item.until=until;item.exceptions={};exdates.forEach(d=>item.exceptions[d]={skip:true});incoming.push({kind:"series",item});
    }else incoming.push({kind:"single",item});
  }
  let added=0,duplicates=0;
  for(const entry of incoming){const x=entry.item;
    if(entry.kind==="series"){
      const duplicate=data.eventSeries.some(s=>(x.googleUid&&s.googleUid===x.googleUid)||(s.title===x.title&&(s.startDate||s.start||s.date)===x.startDate&&s.start===x.start&&s.frequency===x.frequency));
      if(duplicate){duplicates++;continue;}data.eventSeries.push(x);added++;
    }else{
      const duplicate=data.events.some(e=>(x.googleUid&&e.googleUid===x.googleUid)||(e.title===x.title&&e.date===x.date&&e.start===x.start&&e.end===x.end));
      if(duplicate){duplicates++;continue;}data.events.push(x);added++;
    }
  }
  if(added){save();render();}
  const unsupported=skippedUnsupported.length?`\n未対応の繰り返し形式：${skippedUnsupported.length}件（単発予定として取り込み）`:"";
  alert(`読み込みが終わったよ ✾\n追加：${added}件\n重複としてスキップ：${duplicates}件${unsupported}\n\n既存の予定・ToDoは削除していないよ。`);
}
$("#export-ics").addEventListener("click",exportCalendarICS);
$("#import-ics").addEventListener("click",()=>$("#ics-file").click());
$("#ics-file").addEventListener("change",async e=>{const file=e.target.files?.[0];if(!file)return;try{const text=await file.text();if(!/BEGIN:VCALENDAR/i.test(text)){alert("iCalendar（.ics）ファイルを選んでね。");return;}if(!confirm(".icsファイルの予定をMy Planner ♡に追加するよ。既存データは置き換えず、重複はできる範囲でスキップするよ。続ける？"))return;importCalendarICS(text);}catch(err){alert("ファイルを読み込めなかったよ。別の .ics ファイルで試してね。");}finally{e.target.value="";}});


// Google Calendar direct sync via Google Identity Services + Calendar REST API.
// Access tokens stay in memory only. Client ID is public configuration, not a secret.
let googleAccessToken = null;
let googleTokenClient = null;
let googleTokenExpiry = 0;
const GOOGLE_SCOPE = "https://www.googleapis.com/auth/calendar.events";
const googleStatus = (message, connected=false) => {
  const el=$("#google-status"); if(el) el.textContent=message;
  const sync=$("#google-sync"); if(sync) sync.disabled=!connected;
};
function initGoogleSettings(){
  data.googleSync ??= {clientId:""};
  $("#google-client-id").value=data.googleSync.clientId||"";
  googleStatus("未接続",false);
}
function googleClientId(){
  const id=$("#google-client-id").value.trim();
  if(!id || !/\.apps\.googleusercontent\.com$/.test(id)){
    alert("Google OAuthのクライアントIDを入力してね。末尾が .apps.googleusercontent.com のIDだよ。");
    return null;
  }
  data.googleSync ??={}; data.googleSync.clientId=id; save(); return id;
}
function waitForGoogleIdentity(){
  return new Promise((resolve,reject)=>{
    const started=Date.now();
    const timer=setInterval(()=>{
      if(window.google?.accounts?.oauth2){clearInterval(timer);resolve();}
      else if(Date.now()-started>12000){clearInterval(timer);reject(new Error("Google認証ライブラリを読み込めなかったよ。ネット接続を確認してね。"));}
    },150);
  });
}
async function connectGoogle(){
  const clientId=googleClientId(); if(!clientId)return;
  try{
    await waitForGoogleIdentity();
    googleTokenClient=google.accounts.oauth2.initTokenClient({
      client_id:clientId, scope:GOOGLE_SCOPE,
      callback:(response)=>{
        if(response.error){googleStatus("接続エラー",false);alert("Googleへの接続ができなかったよ："+response.error);return;}
        googleAccessToken=response.access_token;
        googleTokenExpiry=Date.now()+(Number(response.expires_in||3600)-60)*1000;
        googleStatus("接続中",true);
        alert("Googleカレンダーに接続できたよ！「今すぐ同期」から予定を同期できるよ ✾");
      },
      error_callback:(error)=>{googleStatus("接続エラー",false);alert("Google認証を完了できなかったよ。OAuth設定と公開URLを確認してね。");}
    });
    googleTokenClient.requestAccessToken({prompt:"consent"});
  }catch(err){alert(err.message||"Google認証を開始できなかったよ。");}
}
function ensureGoogleToken(){
  return new Promise((resolve,reject)=>{
    if(googleAccessToken && Date.now()<googleTokenExpiry){resolve(googleAccessToken);return;}
    const clientId=data.googleSync?.clientId;
    if(!clientId || !window.google?.accounts?.oauth2){reject(new Error("先にGoogleに接続してね。"));return;}
    googleTokenClient=google.accounts.oauth2.initTokenClient({client_id:clientId,scope:GOOGLE_SCOPE,
      callback:(response)=>{
        if(response.error){reject(new Error("Googleの認証期限が切れたよ。もう一度接続してね。"));return;}
        googleAccessToken=response.access_token;googleTokenExpiry=Date.now()+(Number(response.expires_in||3600)-60)*1000;resolve(googleAccessToken);
      },
      error_callback:()=>reject(new Error("Googleの再認証ができなかったよ。もう一度接続してね。"))
    });
    googleTokenClient.requestAccessToken({prompt:""});
  });
}
async function googleApi(path,options={}){
  const token=await ensureGoogleToken();
  const response=await fetch(`https://www.googleapis.com/calendar/v3${path}`,{
    ...options,headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json",...(options.headers||{})}
  });
  const body=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(body.error?.message||`Google Calendar API error (${response.status})`);
  return body;
}
function localToGoogleResource(item,isSeries=false){
  const date=item.startDate||item.date||item.start;
  const resource={summary:item.title,location:item.location||undefined,description:item.note||undefined};
  if(item.start){
    const endTime=item.end||(()=>{const [h,m]=item.start.split(":").map(Number);const total=(h*60+m+60)%1440;return `${String(Math.floor(total/60)).padStart(2,"0")}:${String(total%60).padStart(2,"0")}`;})();
    resource.start={dateTime:`${date}T${item.start}:00+09:00`,timeZone:"Asia/Tokyo"};
    const endDate=endTime<item.start?addDaysISO(date,1):date;
    resource.end={dateTime:`${endDate}T${endTime}:00+09:00`,timeZone:"Asia/Tokyo"};
  }
  else{resource.start={date};resource.end={date:addDaysISO(date,1)};}
  resource.extendedProperties={private:{myPlannerId:item.id||""}};
  if(isSeries){
    const freq=item.frequency==="monthly"?"MONTHLY":"WEEKLY";
    const interval=item.frequency==="biweekly"?2:1;
    const until=item.until?`;UNTIL=${item.until.replaceAll("-","")}T145959Z`:"";
    resource.recurrence=[`RRULE:FREQ=${freq};INTERVAL=${interval}${until}`];
    const excluded=Object.entries(item.exceptions||{}).filter(([,v])=>v?.skip).map(([d])=>d.replaceAll("-",""));
    if(excluded.length)resource.recurrence.push(`EXDATE;VALUE=DATE:${excluded.join(",")}`);
  }
  return resource;
}
function parseGoogleEvent(remote){
  const start=remote.start?.dateTime||remote.start?.date||"";
  const end=remote.end?.dateTime||remote.end?.date||"";
  const date=start.slice(0,10);
  return {id:crypto.randomUUID(),title:remote.summary||"（タイトルなし）",date,startDate:date,
    start:remote.start?.dateTime?start.slice(11,16):"",end:remote.end?.dateTime?end.slice(11,16):"",
    location:remote.location||"",note:remote.description||"",category:"other",googleEventId:remote.id,
    googleRecurringEventId:remote.recurringEventId||null,googlePrivateId:remote.extendedProperties?.private?.myPlannerId||null,importSource:"google-api"};
}
async function listGoogleEvents(){
  const from=new Date();from.setMonth(from.getMonth()-6);
  const to=new Date();to.setFullYear(to.getFullYear()+2);
  const params=new URLSearchParams({timeMin:from.toISOString(),timeMax:to.toISOString(),singleEvents:"true",orderBy:"startTime",maxResults:"2500",showDeleted:"false"});
  let pageToken=null,all=[];
  do{
    if(pageToken)params.set("pageToken",pageToken);
    const result=await googleApi(`/calendars/primary/events?${params.toString()}`);
    all.push(...(result.items||[]));pageToken=result.nextPageToken||null;
  }while(pageToken);
  return all;
}
function findLocalMatch(remoteItem){
  const date=remoteItem.date;
  const remoteId=remoteItem.googleEventId;
  const privateId=remoteItem.googlePrivateId;
  const existing=data.events.find(x=>x.googleEventId===remoteId || (privateId && x.id===privateId));
  if(existing)return {item:existing,type:"single"};
  const existingSeries=data.eventSeries.find(x=>x.googleEventId===remoteItem.googleRecurringEventId || (privateId && x.id===privateId));
  if(existingSeries)return {item:existingSeries,type:"series"};
  const byShape=data.events.find(x=>x.date===date&&x.title===remoteItem.title&&x.start===remoteItem.start&&x.end===remoteItem.end);
  if(byShape)return {item:byShape,type:"single"};
  const series=data.eventSeries.find(x=>x.title===remoteItem.title&&isOccurrence(x.startDate||x.start||x.date,date,x.frequency,x.anchorDate||x.startDate||x.start||x.date)&&x.start===remoteItem.start&&x.end===remoteItem.end);
  return series?{item:series,type:"series"}:null;
}
async function syncGoogleCalendar(){
  const id=googleClientId();if(!id)return;
  const btn=$("#google-sync");btn.disabled=true;googleStatus("同期中…",true);
  try{
    const remoteEvents=await listGoogleEvents();
    let imported=0,matched=0,updated=0,uploaded=0;
    // Pull remote changes. Never delete local data; import unmatched events as one-off instances.
    for(const remote of remoteEvents){
      if(remote.status==="cancelled"||!remote.start)continue;
      const parsed=parseGoogleEvent(remote);if(!parsed.date)continue;
      const local=findLocalMatch(parsed);
      if(local){
        matched++;
        if(local.type==="series"){
          if(remote.recurringEventId)local.item.googleEventId=remote.recurringEventId;
        }else if(!local.item.googleEventId){local.item.googleEventId=remote.id;}
        if(local.item.googleEventId===remote.id){
          local.item.title=parsed.title;local.item.start=parsed.start;local.item.end=parsed.end;
          local.item.location=parsed.location;local.item.note=parsed.note;updated++;
        }else local.item.googleEventId=remote.id;
      }else{data.events.push(parsed);imported++;}
    }
    // Push local one-off events and recurring series. Existing linked IDs are updated, not duplicated.
    const outbound=[...data.events.map(x=>({item:x,series:false})),...data.eventSeries.map(x=>({item:x,series:true}))];
    for(const entry of outbound){
      const item=entry.item;
      const resource=localToGoogleResource(item,entry.series);
      let result;
      if(item.googleEventId){
        result=await googleApi(`/calendars/primary/events/${encodeURIComponent(item.googleEventId)}`,{method:"PATCH",body:JSON.stringify(resource)});
      }else{
        result=await googleApi(`/calendars/primary/events`,{method:"POST",body:JSON.stringify(resource)});
        item.googleEventId=result.id;uploaded++;
      }
    }
    if(save()){
      render();googleStatus("同期済み",true);
      alert(`Googleカレンダーとの同期が終わったよ ✾\n\nGoogleから追加：${imported}件\n既存予定との照合：${matched}件\nGoogleへ新規登録：${uploaded}件\nGoogle側の変更を反映：${updated}件\n\n※削除は同期していないよ。`);
    }
  }catch(err){googleStatus("同期できませんでした",!!googleAccessToken);alert(`同期中にエラーが起きたよ。\n${err.message}\n\nOAuth設定・公開URL・Calendar APIの有効化を確認してね。`);}
  finally{btn.disabled=!googleAccessToken;}
}
$("#google-client-id").addEventListener("change",()=>{data.googleSync??={};data.googleSync.clientId=$("#google-client-id").value.trim();save();googleAccessToken=null;googleTokenClient=null;googleStatus("未接続",false);});
$("#google-connect").addEventListener("click",connectGoogle);
$("#google-sync").addEventListener("click",syncGoogleCalendar);
$("#google-disconnect").addEventListener("click",()=>{if(googleAccessToken&&window.google?.accounts?.oauth2)google.accounts.oauth2.revoke(googleAccessToken,()=>{});googleAccessToken=null;googleTokenClient=null;googleTokenExpiry=0;googleStatus("未接続",false);alert("このアプリ内のGoogle接続を解除したよ。");});
initGoogleSettings();
