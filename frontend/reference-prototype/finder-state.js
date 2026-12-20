// Keep the example search available when returning from a product in this tab.
(()=>{
 const key='glownomi-finder-session-v1';
 const ids=['skin','concern','budget','platform','product','avoid','fc-skin'];
 function save(){
  try{sessionStorage.setItem(key,JSON.stringify({question,fields:Object.fromEntries(ids.map(id=>[id,document.getElementById(id).value])),findings:[...document.querySelectorAll('input[name=finding]:checked')].map(x=>x.value),sort:sortFinder}));}catch{}
 }
 document.querySelector('#search-form').addEventListener('submit',save);
 document.addEventListener('change',e=>{if(ids.includes(e.target.id)||e.target.name==='finding'||e.target.id==='finder-sort')save()});
 document.addEventListener('click',e=>{if(e.target.closest('[data-search],#clear-finder'))setTimeout(save,0);if(e.target.closest('.finder-detail-link'))save()});
 if(location.hash==='#results'&&!new URLSearchParams(location.search).has('search')&&!document.querySelector('#home').hidden){
  try{const data=JSON.parse(sessionStorage.getItem(key)||'null');if(!data)return;for(const id of ids)if(typeof data.fields?.[id]==='string')document.getElementById(id).value=data.fields[id];document.querySelectorAll('input[name=finding]').forEach(x=>x.checked=Array.isArray(data.findings)&&data.findings.includes(x.value));question=typeof data.question==='string'?data.question:'';document.querySelector('#query').value=question;sortFinder=['relevance','low','high','name'].includes(data.sort)?data.sort:'relevance';tab='products';document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));render()}catch{}
 }
})();
