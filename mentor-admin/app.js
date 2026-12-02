'use strict';
const root=document.querySelector('#app');
const state={config:null,user:null,mentors:[],reviews:[],accounts:[],events:[],page:'profiles',editing:null,filter:'all',reviewMentor:'all',search:'',dirty:false};
const icons={grid:'<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',people:'<circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M16 5a3 3 0 0 1 0 6M18 15a5 5 0 0 1 3 5"/>',review:'<path d="M21 11a8 8 0 0 1-8 8H7l-4 3v-6A9 9 0 1 1 21 11Z"/><path d="M7 9h10M7 13h7"/>',key:'<circle cx="8" cy="9" r="5"/><path d="m12 13 8 8m-2-2 3-3m-6 0 3-3"/>',arrow:'<path d="M5 12h14m-5-5 5 5-5 5"/>',external:'<path d="M14 3h7v7m0-7L10 14M10 3H4a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-6"/>',edit:'<path d="m16 3 5 5-12 12-6 1 1-6Z M13 6l5 5"/>',check:'<path d="m5 12 4 4L19 6"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>',link:'<path d="m10 13 4-4M9 6l2-2a5 5 0 0 1 7 7l-2 2M15 18l-2 2a5 5 0 0 1-7-7l2-2"/>',logout:'<path d="M9 3H4v18h5m6-14 5 5-5 5M8 12h12"/>',plus:'<path d="M12 4v16M4 12h16"/>',star:'<path d="m12 3 3 6 6 1-4 5 1 6-6-3-6 3 1-6-4-5 6-1Z"/>'};
const icon=name=>`<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name]||icons.grid}</svg>`;
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const brand=()=>`<div class="brand"><img src="../assets/tamakatsu-logo.webp" alt="ワレタマ就活診断" width="800" height="266"><span>メンター管理</span></div>`;
const isAdmin=()=>state.user?.role==='admin';
const demo=()=>state.config?.mode==='demo';
const canEdit=m=>m.canEdit===true;
const mentorById=id=>state.mentors.find(m=>m.id===id);
let toastTimer;
function toast(message,error=false){const el=document.querySelector('#toast');el.textContent=message;el.className='visible'+(error?' error':'');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.className='',4500)}
async function api(url,options={}){
 const headers={...options.headers};
 if(options.body && !(options.body instanceof FormData)){headers['Content-Type']='application/json';options.body=JSON.stringify(options.body)}
 if(state.user)headers['X-CSRF-Token']=state.user.csrf;
 const transport=window.TamaDemo?.request || fetch;
 const response=await transport(url,{...options,headers});
 const data=await response.json().catch(()=>({error:'通信に失敗しました。時間をおいて再度お試しください。'}));
 if(!response.ok){if(response.status===401 && state.user){state.user=null;renderLogin()}throw new Error(data.error||'操作に失敗しました。')}
 return data;
}
async function refresh(){
 const [mentors,reviews,accounts,events]=await Promise.all([api('/api/mentors'),api('/api/reviews'),isAdmin()?api('/api/accounts'):Promise.resolve({accounts:[]}),isAdmin()?api('/api/audit'):Promise.resolve({events:[]})]);
 Object.assign(state,{mentors:mentors.mentors,reviews:reviews.reviews,accounts:accounts.accounts,events:events.events});
 if(demo())state.demoAccounts=(await api('/api/demo/accounts')).accounts;
}
function dirtyCheck(){return !state.dirty||confirm('保存していない変更があります。変更を破棄して移動しますか？')}
function go(page){if(!dirtyCheck())return;if(page==='students')state.studentId=null;Object.assign(state,{page,editing:null,dirty:false});render();window.scrollTo(0,0)}
function renderLogin(){
 const auth=new URLSearchParams(location.search).get('auth');
 const invite=new URLSearchParams(location.hash.slice(1)).get('invite')||'';
 const errors={denied:'このGoogleアカウントにはアクセス権限がありません。管理者に登録を依頼してください。',failed:'ログインを完了できませんでした。もう一度お試しください。',setup:'Googleログインの接続設定がまだ完了していません。',invite:'招待リンクの期限が切れているか、登録済みです。管理者に新しいリンクを依頼してください。',match:'招待されたメールアドレスのGoogleアカウントを選んでください。招待リンクからやり直せます。'};
 const googleForm=state.config.googleReady?`<form action="/auth/google" method="post"><input type="hidden" name="invite" value="${esc(invite)}"><button type="submit" class="button primary google-button">${invite?'Googleでメンター登録':'Googleでログイン'}</button></form>`:'<p class="login-note">Googleログインの接続設定が必要です。</p>';
 root.innerHTML=`<div class="login-layout"><section class="login-brand">${brand()}<div class="login-caption"><h1>学生との出会いを、<br><em>ここから。</em></h1><div class="login-characters" aria-hidden="true">
 <img src="../assets/result-cast/DCIG.webp" width="560" height="700" alt="">
 <img src="../assets/result-cast/ACTG.webp" width="560" height="700" alt="">
 <img src="../assets/result-cast/ASTG.webp" width="560" height="700" alt="">
 </div></div><footer>Produced by BEYOND CAFE</footer></section><main class="login-main"><div class="login-box">${errors[auth]?`<div class="auth-error" role="alert">${errors[auth]}</div>`:''}
 ${demo()?`<h2>管理画面を試す</h2><p>確認する役割を選んでください。</p><p class="login-note">確認用デモには架空のデータを入力してください。</p><div class="demo-buttons"><button class="button primary" data-demo="admin">管理者として画面を確認 ${icon('arrow')}</button><button class="button" data-demo="mentor">メンターとして画面を確認 ${icon('arrow')}</button></div><label class="field demo-account-field"><span>登録したデモアカウントで確認</span><select id="demo-account-select">${(state.demoAccounts||[]).map(a=>`<option value="${esc(a.email)}">${esc(a.email)}</option>`).join('')}</select></label><button class="button" id="demo-account-login">このアカウントで画面を確認</button><p class="demo-disclaimer">確認用デモです。実際のGoogle認証・権限付与は行いません。変更はこのブラウザーだけに保存されます。実在するメールアドレスや機密情報は入力しないでください。</p>`:`<h2>${invite?'メンター登録':'メンター管理にログイン'}</h2><p>${invite?'招待されたメールアドレスのGoogleアカウントを使ってください。':'運営は @beyond-cafe.com のGoogle Workspaceアカウントでログインできます。初回のメンター登録には招待リンクが必要です。'}</p>${googleForm}` }</div></main></div>`;
 root.querySelectorAll('[data-demo]').forEach(button=>button.addEventListener('click',async()=>{button.disabled=true;try{await api('/api/demo/login',{method:'POST',body:{role:button.dataset.demo}});await boot()}catch(e){toast(e.message,true);button.disabled=false}}));
 root.querySelector('#demo-account-login')?.addEventListener('click',async()=>{try{await api('/api/demo/login',{method:'POST',body:{email:root.querySelector('#demo-account-select').value}});await boot()}catch(e){toast(e.message,true)}});
}
function render(){
 if(!state.user)return renderLogin();
 const pages=[['profiles','メンタープロフィール','people'],['students','担当学生の管理','people'],...(demo()?[['reviews','レビュー管理','review']]:[]),...(isAdmin()?[['accounts','アカウント・権限','key'],['activity','操作履歴','clock'],['connection','サイト接続','link']]:[])];
 const current=pages.find(p=>p[0]===state.page);
 root.innerHTML=`<div class="layout"><aside class="sidebar">${brand()}<div class="mobile-brand">${brand()}<button class="logout" data-logout aria-label="ログアウト">${icon('logout')}</button></div><nav class="side-nav" aria-label="管理メニュー">${pages.map(([id,label,i])=>`<button data-page="${id}" class="${state.page===id?'active':''}" ${state.page===id?'aria-current="page"':''}>${icon(i)}${label}</button>`).join('')}</nav><div class="sidebar-bottom"><a class="site-link" href="${esc(state.config.publicSite)}" target="_blank" rel="noopener noreferrer">${icon('external')}公開サイトを確認</a><div class="identity"><span class="avatar">${isAdmin()?'A':'M'}</span><div class="identity-text"><strong>${isAdmin()?'運営管理者':'メンター'}</strong><small title="${esc(state.user.email)}">${esc(state.user.email)}</small></div><button class="logout" data-logout aria-label="ログアウト">${icon('logout')}</button></div></div></aside><main class="main"><header class="topbar"><div class="breadcrumbs">ワークスペース <span>/</span> <strong>${esc(current?.[1])}</strong></div>${demo()?'<button class="button small" id="reset-demo">デモを初期化</button>':''}<span class="mode-indicator"><i class="dot"></i>${demo()?'公開デモ':'メンター管理'}</span></header>${demo()?'<div class="demo-banner">一般公開の確認用デモです。Google認証はありません。実在する学生情報・連絡先は入力しないでください。変更はこのブラウザー内だけに保存されます。</div>':''}<div id="content"></div><p class="footer-note">タマ活 MENTOR WORKSPACE · Produced by BEYOND CAFE</p></main></div>`;
 root.querySelector('#reset-demo')?.addEventListener('click',()=>{if(confirm('このブラウザーに保存したデモの編集内容を初期状態に戻しますか？')){window.TamaDemo.reset();location.reload()}});
 root.querySelectorAll('[data-page]').forEach(b=>b.addEventListener('click',()=>go(b.dataset.page)));
 root.querySelectorAll('[data-logout]').forEach(b=>b.addEventListener('click',async()=>{if(!dirtyCheck())return;try{await api('/api/logout',{method:'POST'});Object.assign(state,{user:null,dirty:false,editing:null,page:'profiles'});renderLogin()}catch(e){toast(e.message,true)}}));
 ({profiles:renderProfiles,students:renderStudents,reviews:renderReviews,accounts:renderAccounts,activity:renderActivity,connection:renderConnection}[state.page]||renderProfiles)();
}
const content=()=>root.querySelector('#content');
function heading(kicker,title,description,action=''){return `<div class="page-heading"><div><p class="eyebrow">${kicker}</p><h1>${title}</h1><p>${description}</p></div>${action}</div>`}
function stats(items){return `<div class="stats">${items.map(([label,number,unit,i,orange])=>`<div class="stat"><div><div class="stat-label">${label}</div><div class="stat-number">${number}<small>${unit}</small></div></div><span class="stat-icon ${orange?'orange':''}">${icon(i)}</span></div>`).join('')}</div>`}
function empty(title,text){return `<div class="empty">${icon('review')}<h3>${title}</h3><p>${text}</p></div>`}
function renderProfiles(){
 if(state.editing)return renderEditor();
 const reviewCount=state.reviews.length;
 content().innerHTML=heading('YOUR MENTOR TEAM','メンタープロフィール','紐づけた本人だけが編集でき、ほかのプロフィールは閲覧できます。',isAdmin()?`<button class="button primary" id="add-mentor">${icon('plus')}${demo()?'メンターを追加':'メンターを招待'}</button>`:'')+stats([['登録メンター',state.mentors.length,'名','people'],['届いたレビュー',reviewCount,'件','review'],['公開中のレビュー',state.reviews.filter(r=>!r.hidden).length,'件','star',true]])+`<div class="section-bar"><h2>メンター一覧<small>${state.mentors.length}名</small></h2>${isAdmin()?'<input class="search" id="mentor-search" type="search" placeholder="メンター名で検索" aria-label="メンター名で検索">':''}</div><div class="mentor-grid" id="mentor-cards"></div><div class="info-note">${icon('info')}<span>プロフィールの内容は、本人に確認した情報を入力してください。${demo()?'写真・プロフィールは既存サイトの仮データです。':'公開サイトへの反映には、サイト側のAPI接続が必要です。'}</span></div>`;
 document.querySelector('#add-mentor')?.addEventListener('click',()=>demo()?openNewMentor():openInvite());
 renderMentorCards();
 content().querySelector('#mentor-search')?.addEventListener('input',e=>{state.search=e.target.value;renderMentorCards()});
}
function renderMentorCards(){
 const mentors=state.mentors.filter(m=>m.name.toLowerCase().includes(state.search.toLowerCase()));
 document.querySelector('#mentor-cards').innerHTML=mentors.map(m=>{const reviews=state.reviews.filter(r=>r.mentor_id===m.id);const score=reviews.length?(reviews.reduce((s,r)=>s+r.stars,0)/reviews.length).toFixed(1):'—';return `<article class="mentor-card"><div class="mentor-card-header"><img class="mentor-photo" src="${esc(m.photo)}" alt="${esc(m.name)}"><div><h2 class="mentor-name">${esc(m.name)}</h2>${m.grade?`<span class="pill">${esc(m.grade)}卒</span>`:''}<span class="pill type">${esc(m.type)}</span></div><img class="mentor-card-character" src="../assets/result-cast/${esc(m.type)}.webp" loading="lazy" width="560" height="700" alt=""></div>${profileChips(profileTags(m))}<p class="mentor-copy">${esc(m.catch)}</p><p class="mentor-theme">${esc(m.theme)}</p><div class="tags">${m.features.map(t=>`<span class="tag">${esc(t)}</span>`).join('')}</div><div class="card-meta"><span><span class="stars">★</span>${score} <span>（レビュー ${reviews.length}件${demo()?'・デモ':''}）</span></span><span>${canEdit(m)?'あなたが編集できます':'閲覧のみ'}</span></div><div class="card-footer"><span>${esc(m.id.toUpperCase())}</span><button class="text-button" data-edit="${esc(m.id)}">${canEdit(m)?'プロフィールを編集':'詳細を見る'} ${icon('arrow')}</button></div></article>`}).join('')||empty('メンターが見つかりません','検索条件を変えてお試しください。');
 document.querySelectorAll('[data-edit]').forEach(b=>b.addEventListener('click',()=>{state.editing=b.dataset.edit;renderEditor();window.scrollTo(0,0)}));
}

function ownerPanel(m){return isAdmin()?`<section class="panel owner-panel"><h2>編集アカウントの紐づけ</h2><p class="mentor-theme">このGoogleアカウントの保持者だけが、プロフィール・写真を編集できます。ほかの人は閲覧のみです。</p><form id="owner-form"><label class="field"><span>編集できるGoogleメールアドレス</span><input name="ownerEmail" type="email" maxlength="254" required placeholder="mentor@example.com" value="${esc(m.ownerEmail||'')}"></label><div class="save-bar"><p>未登録のアドレスは利用アカウントにも登録します。<br>紐づけ変更後、以前の保持者は編集できなくなります。</p><button class="button primary" type="submit">紐づけを保存</button></div><p class="form-error" id="owner-error" role="alert" hidden></p></form></section>`:''}
function wireOwner(m){
 const form=document.querySelector('#owner-form');if(!form)return;
 form.addEventListener('submit',async e=>{e.preventDefault();if(!dirtyCheck())return;const button=form.querySelector('[type=submit]');const error=form.querySelector('#owner-error');button.disabled=true;error.hidden=true;try{await api('/api/mentors/'+m.id+'/owner',{method:'PUT',body:{ownerEmail:form.elements.ownerEmail.value,version:m.version}});state.dirty=false;await refresh();renderEditor();toast('編集アカウントを紐づけました。')}catch(err){error.hidden=false;error.textContent=err.message}finally{button.disabled=false}});
}
function openInvite(mentor){
 const dialog=document.querySelector('#account-dialog');
 dialog.innerHTML=`<h2 id="account-title">メンターを招待</h2><p>${mentor?esc(mentor.name)+'の編集を担当するメンターを招待します。':'新しいメンターのプロフィールを作成します。'}</p>
 <form id="mentor-invite-form">${mentor?'':field('name','表示名','',40)}
 <label class="field"><span>メンター本人のGoogleメールアドレス</span><input name="email" type="email" maxlength="254" value="${esc(mentor?.ownerEmail||'')}" required></label>
 <p class="mentor-theme">リンクは7日間有効で、指定したGoogleアカウントが1回だけ使用できます。${mentor?.ownerEmail?' 別の人が登録すると、以前の担当者のアクセス権は解除されます。':''}</p>
 <p class="form-error" role="alert" hidden></p>
 <div class="dialog-actions"><button class="button" type="button" data-close>閉じる</button><button class="button primary" type="submit">招待リンクを発行</button></div></form>`;
 dialog.querySelector('[data-close]').onclick=()=>dialog.close();
 const form=dialog.querySelector('form');
 form.onsubmit=async event=>{
   event.preventDefault();
   const submit=form.querySelector('[type=submit]');
   const error=form.querySelector('.form-error');
   submit.disabled=true;
   error.hidden=true;
   try{
     const body=Object.fromEntries(new FormData(form));
     if(mentor)body.mentorId=mentor.id;
     const result=await api('/api/mentor-invites',{method:'POST',body});
     dialog.innerHTML=`<h2 id="account-title">招待リンクを発行しました</h2><p>招待する本人にこのリンクを共有してください。</p>
     <label class="field"><span>招待リンク</span><input id="invite-url" readonly value="${esc(result.url)}"></label>
     <p role="status" id="invite-feedback"></p><div class="dialog-actions"><button class="button" type="button" data-close>閉じる</button><button class="button primary" type="button" id="copy-invite">リンクをコピー</button></div>`;
     dialog.querySelector('[data-close]').onclick=()=>dialog.close();
     dialog.querySelector('#copy-invite').onclick=async()=>{
       const input=dialog.querySelector('#invite-url');
       const feedback=dialog.querySelector('#invite-feedback');
       try{await navigator.clipboard.writeText(input.value);feedback.textContent='リンクをコピーしました。'}
       catch{input.select();feedback.textContent='選択されたリンクをコピーしてください。'}
     };
     try{await refresh();render()}catch(err){toast(err.message,true)}
   }catch(err){error.textContent=err.message;error.hidden=false;submit.disabled=false}
 };
 dialog.showModal();
}
function openNewMentor(){
 const dialog=document.querySelector('#account-dialog');
 dialog.innerHTML=`<h2 id="account-title">メンターを追加</h2><p>表示名と、本人が使うGoogleアカウントを登録します。</p><form id="new-mentor-form"><label class="field"><span>表示名</span><input name="name" maxlength="40" required placeholder="例：TARO"></label><label class="field"><span>本人のGoogleメールアドレス</span><input name="ownerEmail" type="email" maxlength="254" required placeholder="mentor@example.com"></label><p>プロフィールと写真は、紐づけたアカウントだけが編集できます。ほかのアカウントは閲覧できます。${demo()?'デモでは架空のメールアドレスを入力してください。':''}</p><p class="form-error" role="alert" id="new-mentor-error" hidden></p><div class="dialog-actions"><button class="button" type="button" id="cancel-new-mentor">キャンセル</button><button class="button primary" type="submit">メンターを追加</button></div></form>`;
 dialog.querySelector('#cancel-new-mentor').addEventListener('click',()=>dialog.close());
 const form=dialog.querySelector('form');form.addEventListener('submit',async e=>{e.preventDefault();const button=form.querySelector('[type=submit]');const error=form.querySelector('#new-mentor-error');button.disabled=true;error.hidden=true;try{const result=await api('/api/mentors',{method:'POST',body:{name:form.elements.name.value,ownerEmail:form.elements.ownerEmail.value}});await refresh();state.editing=result.id;dialog.close();renderEditor();toast('メンターを追加し、編集アカウントを登録しました。')}catch(err){error.hidden=false;error.textContent=err.message}finally{button.disabled=false}});dialog.showModal();
}

function field(key,label,value,max,textarea=false,help=''){return `<label class="field"><span>${label}</span>${textarea?`<textarea name="${key}" maxlength="${max}" rows="${key==='bio'?9:4}">${esc(value)}</textarea>`:`<input name="${key}" value="${esc(value)}" maxlength="${max}" ${key==='name'?'required':''}>`}${help?`<small>${help}</small>`:''}</label>`}
function profileTags(profile){
 const industry=profile.career.find(item=>item.kind==='industry')?.label;
 const job=profile.career.find(item=>item.kind==='job')?.label;
 const status=profile.career.find(item=>item.kind==='status')?.label;
 return [industry,job||status,profile.university].filter(Boolean);
}
function profileChips(items){
 return `<div class="public-profile-chips">${items.map(item=>`<span>${esc(item)}</span>`).join('')}</div>`;
}
function publicCardPreview(profile,photo){
 const first=profile.plans[0];
 const topics=[...new Set([...profile.features,...profile.topics])].slice(0,3);
 return `<article class="public-card-preview">
   ${profileChips(profileTags(profile))}
   <div class="public-card-identity">
     <img class="public-card-photo" src="${esc(photo)}" alt="">
     <div><h3>${esc(profile.name||'表示名')}</h3><p>${esc([profile.grade&&profile.grade+'卒',profile.type].filter(Boolean).join('・'))}</p></div>
     <img class="public-card-character" src="../assets/result-cast/${esc(profile.type)}.webp" alt="">
   </div>
   ${first?`<p class="public-card-plan">${esc(first.title)}</p>`:''}
   ${profileChips(topics)}
   <div class="public-card-footer"><span>オンライン・${esc(first?.duration||'30分')}</span><span>相談を申し込む →</span></div>
 </article>`;
}
function profileDetailsPreview(profile){
 const sections=[
  ['ひとこと',profile.catch],
  ['どんな学生に向いているか',profile.theme],
  ['自己紹介',profile.bio],
  ['相談の進め方',profile.style],
 ];
 return `${profile.plans.length?`<h3>面談プラン</h3>${profile.plans.map(plan=>`<article class="public-detail-plan"><strong>${esc(plan.title)}</strong><small>${esc([plan.place||'オンライン',plan.duration].filter(Boolean).join('・'))}</small><p>${esc(plan.text)}</p></article>`).join('')}`:''}
   ${profile.career.length?`<h3>業種・職種</h3>${profileChips(profile.career.map(item=>item.label))}`:''}
   ${sections.filter(([,value])=>value).map(([label,value])=>`<h3>${label}</h3><p class="preview-bio">${esc(value)}</p>`).join('')}
   ${profile.topics.length?`<h3>相談にのれること</h3>${profileChips(profile.topics)}`:''}
   ${profile.recommend.length?`<h3>こんな学生におすすめ</h3><ul>${profile.recommend.map(item=>`<li>${esc(item)}</li>`).join('')}</ul>`:''}`;
}
function renderEditor(){
 const m=mentorById(state.editing);if(!m)return;const editable=canEdit(m);
 const types=['ACTG','ACTP','ACIG','ACIP','ASTG','ASTP','ASIG','ASIP','DCTG','DCTP','DCIG','DCIP','DSTG','DSTP','DSIG','DSIP'];
 const careerLabels=kind=>m.career.filter(item=>item.kind===kind).map(item=>item.label).join('、');
 const plans=m.plans||[];
 const grade=m.grade??(careerLabels('status').match(/(?:^|\D)(27|28|29)卒/)?.[1]||'');
 content().innerHTML=heading(editable?'EDIT PROFILE':'VIEW PROFILE',editable?'プロフィールを編集':'プロフィール詳細',esc(m.name),'<button class="button" id="back-profiles">一覧に戻る</button>')+`
 <div class="editor-layout profile-editor">
   <form id="profile-form">
     <section class="panel">
       <h2>一覧カード</h2>
       <div class="photo-edit">
         <img src="${esc(m.photo)}" alt="現在のプロフィール写真">
         <div><label class="field-label" for="photo-file">プロフィール写真</label><input id="photo-file" type="file" accept="image/jpeg,image/png,image/webp"><p>JPEG・PNG・WebP / 5MBまで<br>写真は選択後すぐに保存されます。</p></div>
       </div>
       ${field('name','表示名',m.name,40)}
       <div class="field-row">
         <label class="field"><span>卒業年度</span><select name="grade"><option value="">未設定</option>${['27','28','29'].map(year=>`<option value="${year}" ${grade===year?'selected':''}>${year}卒</option>`).join('')}</select></label>
         <label class="field"><span>診断タイプ</span><select name="type">${types.map(type=>`<option ${m.type===type?'selected':''}>${type}</option>`).join('')}</select></label>
       </div>
       <div class="field-row">
         ${field('industries','業種',careerLabels('industry'),300,false,'複数ある場合は「、」で区切ります。')}
         ${field('jobs','職種',careerLabels('job'),300)}
       </div>
       <div class="field-row">
         ${field('university','出身学校',m.university,40)}
         ${field('status','ステータス',careerLabels('status'),300,false,'職種が空欄の場合、カードに表示されます。')}
       </div>
       ${field('features','特徴・得意なこと',m.features.join('、'),122,false,'「、」区切りで3つまで。各40文字以内。')}
     </section>
     <section class="panel">
       <h2>面談プラン</h2>
       <p class="mentor-theme">入力順に表示します。先頭のプランが一覧カードに出ます。</p>
       ${Array.from({length:3},(_,i)=>{
         const plan=plans[i]||{};
         const key='plan'+i+'_';
         return `<fieldset class="plan-slot"><legend>プラン${i+1}</legend>
           ${field(key+'title','タイトル',plan.title,50)}
           ${field(key+'text','面談内容',plan.text,200,true)}
           <div class="field-row">
             ${field(key+'duration','時間',plan.duration,20,false,'例：30分')}
             ${field(key+'place','場所',plan.place,40,false,'空欄の場合はオンライン')}
           </div>
           ${editable?'<button class="text-button clear-plan" type="button">このプランを空にする</button>':''}
         </fieldset>`;
       }).join('')}
     </section>
     <section class="panel">
       <h2>プロフィール詳細</h2>
       ${field('catch','ひとこと',m.catch,60)}
       ${field('theme','どんな学生に向いているか',m.theme,120)}
       ${field('bio','自己紹介',m.bio,5000,true)}
       ${field('topics','相談にのれること',m.topics.join('、'),750,false,'「、」区切りで12個まで。各60文字以内。')}
       ${field('recommend','こんな学生におすすめ',m.recommend.join('\n'),1610,true,'1行に1つずつ、8項目まで。各200文字以内。')}
       ${field('style','相談の進め方',m.style,2000,true)}
     </section>
     <div id="profile-error" class="form-error" role="alert" hidden></div>
     <div class="save-bar"><p>${demo()?'このブラウザーのデモに保存します。':'保存したプロフィールは公開サイトのメンター一覧に反映されます。'}</p><button class="button primary" type="submit">${icon('check')}変更を保存</button></div>
   </form>
   <aside class="panel preview-panel profile-preview" aria-label="公開画面のプレビュー">
     <h2>一覧カードのプレビュー</h2>
     <div id="live-preview"></div>
     <details class="profile-preview-details"><summary>プロフィール詳細のプレビュー</summary><div id="live-details"></div></details>
   </aside>
 </div>`+(demo()?ownerPanel(m):isAdmin()?`<section class="panel owner-panel"><h2>編集アカウント</h2><p>${esc(m.ownerEmail||'未登録')}</p><button class="button" id="invite-profile">このプロフィールに招待する</button></section>`:'')+((isAdmin()||editable)?'<div class="student-profile-link"><button class="button" id="profile-students">担当学生・進捗を見る</button></div>':'');
 document.querySelector('#profile-students')?.addEventListener('click',()=>openMentorStudents(m.id));
 wireOwner(m);
 document.querySelector('#invite-profile')?.addEventListener('click',()=>openInvite(m));
 const form=document.querySelector('#profile-form');
 const clearedPlans=new Set();
 form.querySelectorAll('.clear-plan').forEach((button,i)=>button.addEventListener('click',()=>{
   const slot=button.closest('.plan-slot');
   slot.querySelectorAll('input,textarea').forEach(field=>field.value='');
   clearedPlans.add(i);
   const title=slot.querySelector('[name$="_title"]');
   title.dispatchEvent(new Event('input',{bubbles:true}));
   title.focus();
 }));
 function getValues(){
   const fields=new FormData(form);
   const value=key=>String(fields.get(key)||'').trim();
   const list=key=>value(key).split(/[、,\n]/).map(item=>item.trim()).filter(Boolean);
   return {
     name:value('name'),type:value('type'),grade:value('grade'),catch:value('catch'),theme:value('theme'),
     features:list('features'),topics:list('topics'),recommend:value('recommend').split('\n').map(item=>item.trim()).filter(Boolean),
     bio:value('bio'),style:value('style'),university:value('university'),
     career:[['industries','industry'],['jobs','job'],['status','status']].flatMap(([key,kind])=>list(key).map(label=>({kind,label}))),
     plans:Array.from({length:3},(_,i)=>({
       title:value('plan'+i+'_title'),text:value('plan'+i+'_text'),
       duration:value('plan'+i+'_duration'),place:value('plan'+i+'_place'),
       image:clearedPlans.has(i)?'':plans[i]?.image||'',
     })).filter(plan=>plan.title),
     version:m.version,
   };
 }
 function preview(){
   const profile=getValues();
   document.querySelector('#live-preview').innerHTML=publicCardPreview(profile,m.photo);
   document.querySelector('#live-details').innerHTML=profileDetailsPreview(profile)||'<p>プロフィールの内容がここに表示されます。</p>';
 }
 preview();
 if(!editable){form.querySelectorAll('input,select,textarea').forEach(el=>el.disabled=true);form.querySelector('.save-bar').innerHTML='<p>このプロフィールは閲覧のみです。</p>';document.querySelector('#back-profiles').addEventListener('click',()=>go('profiles'));return}
 form.addEventListener('input',e=>{
   if(e.target.id==='photo-file')return;
   for(const slot of form.querySelectorAll('.plan-slot')){
     const title=slot.querySelector('[name$="_title"]');
     title.required=[...slot.querySelectorAll('input,textarea')].some(field=>field!==title&&field.value.trim());
     title.setCustomValidity(title.required&&!title.value.trim()?'面談プランのタイトルを入力してください。':'');
   }
   state.dirty=true;
   preview();
 });
 document.querySelector('#back-profiles').addEventListener('click',()=>go('profiles'));
 form.addEventListener('submit',async e=>{e.preventDefault();const button=form.querySelector('[type=submit]');button.disabled=true;const error=document.querySelector('#profile-error');error.hidden=true;try{await api('/api/mentors/'+m.id,{method:'PUT',body:getValues()});state.dirty=false;await refresh();renderEditor();toast('プロフィールを保存しました。')}catch(err){error.textContent=err.message;error.hidden=false;toast(err.message,true)}finally{button.disabled=false}});
 document.querySelector('#photo-file').addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;if(file.size>5*1024*1024){toast('画像は5MB以下にしてください。',true);e.target.value='';return}e.target.disabled=true;try{const data=new FormData();data.append('photo',file);await api('/api/mentors/'+m.id+'/photo',{method:'POST',body:data});const latest=(await api('/api/mentors')).mentors.find(v=>v.id===m.id);m.photo=latest.photo;m.version=latest.version;form.querySelector('.photo-edit img').src=m.photo;preview();toast('プロフィール写真を保存しました。')}catch(err){toast(err.message,true)}finally{e.target.disabled=false;e.target.value=''}});
}
function renderReviews(){
 content().innerHTML=heading('VOICES FROM STUDENTS','レビュー管理','学生から届いた声を確認し、掲載状態を管理できます。')+stats([['レビュー総数',state.reviews.length,'件','review'],['公開中',state.reviews.filter(r=>!r.hidden).length,'件','check'],['非公開',state.reviews.filter(r=>r.hidden).length,'件','clock',true]])+`<div class="filters">${[['all','すべて'],['visible','公開中'],['hidden','非公開']].map(([id,label])=>`<button class="filter ${state.filter===id?'active':''}" data-filter="${id}">${label}</button>`).join('')}${isAdmin()?`<select class="filter-select" id="review-mentor" aria-label="メンターで絞り込み"><option value="all">すべてのメンター</option>${state.mentors.map(m=>`<option value="${esc(m.id)}" ${state.reviewMentor===m.id?'selected':''}>${esc(m.name)}</option>`).join('')}</select>`:''}</div><div class="review-list" id="review-list"></div><div class="info-note">${icon('info')}<span>レビュー本文・評価は編集できません。非公開にすると、接続後の公開APIから除外されます。${demo()?'デモレビューは常に公開APIから除外されます。':''}</span></div>`;
 content().querySelectorAll('[data-filter]').forEach(b=>b.addEventListener('click',()=>{state.filter=b.dataset.filter;renderReviews()}));
 document.querySelector('#review-mentor')?.addEventListener('change',e=>{state.reviewMentor=e.target.value;renderReviewList()});
 renderReviewList();
}
function renderReviewList(){
 const reviews=state.reviews.filter(r=>(state.filter==='all'||(state.filter==='hidden'?r.hidden:!r.hidden))&&(state.reviewMentor==='all'||state.reviewMentor===r.mentor_id));
 document.querySelector('#review-list').innerHTML=reviews.map(r=>{const m=mentorById(r.mentor_id);return `<article class="review-card"><div class="review-top"><div><span class="review-author">${esc(r.name)}さん</span><span class="review-date">${esc(r.date)}${r.sample?' · デモデータ':''}</span></div><span class="pill ${r.hidden?'muted':''}">${r.hidden?'非公開':'公開中'}</span></div><div class="review-stars" aria-label="5点中${r.stars}点">${'★'.repeat(r.stars)}${'☆'.repeat(5-r.stars)}</div><p class="review-text">${esc(r.text)}</p><div class="review-bottom"><span class="review-mentor"><img src="${esc(m?.photo)}" alt="">${esc(m?.name)}</span><button class="toggle-button ${r.hidden?'hidden':''}" data-review="${esc(r.id)}">${r.hidden?'公開にする':'非公開にする'}</button></div></article>`}).join('')||empty('レビューはありません','まだ届いていないか、絞り込み条件に一致するレビューがありません。');
 document.querySelectorAll('[data-review]').forEach(b=>b.addEventListener('click',async()=>{const review=state.reviews.find(r=>r.id===b.dataset.review);b.disabled=true;try{await api('/api/reviews/'+review.id,{method:'PATCH',body:{hidden:!review.hidden}});await refresh();renderReviews();toast(review.hidden?'レビューを公開にしました。':'レビューを非公開にしました。')}catch(e){toast(e.message,true);b.disabled=false}}));
}
function renderAccounts(){
 if(!demo()){
   content().innerHTML=heading('ACCESS MANAGEMENT','アカウント・権限','運営は @beyond-cafe.com の Google Workspace を使い、メンターは招待リンクから登録します。',`<button class="button primary" id="invite-account">${icon('plus')}メンターを招待</button>`)+`
   <div class="panel table-panel"><div class="table-wrap"><table class="accounts-table"><thead><tr><th>Googleアカウント</th><th>権限</th><th>プロフィール</th><th>状態</th></tr></thead>
   <tbody>${state.accounts.map(account=>`<tr><td>${esc(account.email)}</td><td>${account.role==='admin'?'運営管理者':'メンター'}</td><td>${esc(mentorById(account.mentor_id)?.name||'—')}</td><td>${account.active?'有効':'利用停止'}</td></tr>`).join('')}</tbody></table></div></div>`;
   document.querySelector('#invite-account').onclick=()=>openInvite();
   return;
 }
 content().innerHTML=heading('ACCESS MANAGEMENT','アカウント・権限','Googleアカウントを登録して、編集できる範囲を設定します。',`<button class="button primary" id="add-account">${icon('plus')}アカウントを登録</button>`)+`<div class="panel table-panel"><div class="table-wrap"><table class="accounts-table"><thead><tr><th>Googleアカウント</th><th>権限</th><th>編集できるプロフィール</th><th>状態</th><th></th></tr></thead><tbody>${state.accounts.map((a,i)=>`<tr><td class="account-cell"><strong>${esc(a.email)}</strong>${a.email===state.user.email?'<small>ログイン中のアカウント</small>':''}</td><td>${a.role==='admin'?'運営管理者':'メンター'}</td><td>${esc(state.mentors.filter(m=>m.ownerEmail===a.email).map(m=>m.name).join('、')||'なし（閲覧のみ）')}</td><td><span class="pill ${a.active?'':'muted'}">${a.active?'有効':'利用停止'}</span></td><td><button class="text-button" data-account="${i}">${icon('edit')}編集</button></td></tr>`).join('')}</tbody></table></div></div><div class="info-note">${icon('info')}<span>登録されたメールアドレスのGoogleアカウントだけがログインできます。全員がプロフィールを閲覧でき、本文を編集できるのは紐づけた本人だけです。紐づけはプロフィール詳細画面で設定します。権限を変更すると、そのアカウントの既存ログインは解除されます。招待メールは自動送信されません。</span></div>`;
 document.querySelector('#add-account').addEventListener('click',()=>openAccount());
 document.querySelectorAll('[data-account]').forEach(b=>b.addEventListener('click',()=>openAccount(state.accounts[+b.dataset.account])));
}
function openAccount(account=null){
 const dialog=document.querySelector('#account-dialog');
 dialog.innerHTML=`<h2 id="account-title">${account?'アカウントを編集':'アカウントを登録'}</h2><p>本人が使うGoogleアカウントのメールアドレスを登録してください。</p><form id="account-form"><label class="field"><span>Googleのメールアドレス</span><input name="email" type="email" maxlength="254" required placeholder="name@beyond-cafe.com" value="${esc(account?.email||'')}" ${account?'readonly':''}></label><label class="field"><span>権限</span><select name="role"><option value="mentor" ${account?.role==='mentor'?'selected':''}>メンター（本人のプロフィールを編集）</option><option value="admin" ${account?.role==='admin'?'selected':''}>運営管理者（追加・アカウント管理）</option></select></label><p>プロフィールとの紐づけは、プロフィール詳細画面から設定します。</p><label class="checkbox-label"><input type="checkbox" name="active" ${!account||account.active?'checked':''}>ログインを許可する</label><div id="account-error" class="form-error" role="alert" hidden></div><div class="dialog-actions"><button class="button" id="close-account" type="button">キャンセル</button><button class="button primary" type="submit">${account?'変更を保存':'権限を付与'}</button></div></form>`;
 const form=dialog.querySelector('form');const role=form.elements.role;

 dialog.querySelector('#close-account').addEventListener('click',()=>dialog.close());
 form.addEventListener('submit',async e=>{e.preventDefault();const button=form.querySelector('[type=submit]');const error=dialog.querySelector('#account-error');button.disabled=true;error.hidden=true;try{await api('/api/accounts',{method:'POST',body:{email:form.elements.email.value,role:role.value,active:form.elements.active.checked}});await refresh();dialog.close();renderAccounts();toast('アカウントの権限を保存しました。')}catch(err){error.hidden=false;error.textContent=err.message}finally{button.disabled=false}});
 dialog.showModal();
}
function renderActivity(){
 const actions={'student.create':'学生を登録','student.update':'学生の進捗・情報を更新','mentor.create':'メンターを追加','mentor.owner':'編集アカウントを変更','profile.update':'プロフィールを更新','photo.update':'プロフィール写真を更新','review.hide':'レビューを非公開に変更','review.show':'レビューを公開に変更','account.update':'アカウント権限を更新','mentor.invite':'招待リンクを発行','mentor.accept_invite':'招待からメンター登録'};
 content().innerHTML=heading('ACTIVITY LOG','操作履歴','プロフィール・レビュー・アカウントの変更を記録しています。')+`<div class="panel activity">${state.events.map(e=>`<div class="activity-row"><div>${esc(actions[e.action]||e.action)}<small>${esc(e.actor)} · ${esc(mentorById(e.target)?.name||e.target)}</small></div><small>${esc(new Date(e.created_at*1000).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'}))}</small></div>`).join('')||empty('まだ操作履歴はありません','変更を保存すると、操作した人と日時がここに記録されます。')}</div>`;
}
function renderConnection(){
 if(!demo()){
   content().innerHTML=heading('CONNECT YOUR SITE','サイト接続','Googleログインと公開サイトの接続状況')+`<section class="panel"><h2>Googleログイン</h2><p>${state.config.googleReady?'接続設定済み':'接続設定待ち'}</p><h2>公開プロフィール</h2><p>公開サイトは管理サーバーのプロフィールを読み込みます。診断結果・面談申込とレビューの取り込みは未接続です。</p></section>`;
   return;
 }
 content().innerHTML=heading('CONNECT YOUR SITE','サイト接続','管理画面と公開サイトをつなぐための情報です。')+`<div class="connection-grid"><section class="panel"><h2>現在の状態</h2><p class="connection-state">公開サイト側の接続作業はまだ行っていません。管理画面で保存しても、現在の公開サイトは変わりません。</p><p class="mentor-theme">対象サイト</p><a class="button small" href="${esc(state.config.publicSite)}" target="_blank" rel="noopener noreferrer">${icon('external')}タマ活の公開サイトを開く</a></section><section class="panel"><h2>プロフィールの公開API</h2><p class="mentor-theme">保存されたプロフィールを、公開サイト向けの形式で取得できます。写真URLも含まれます。</p><code class="connection-url">API_BASE_URL/public/mentors</code><h2>レビューの公開API</h2><p class="mentor-theme">非公開のレビューとデモデータは返しません。</p><code class="connection-url">API_BASE_URL/public/reviews</code><div class="info-note">${icon('info')}<span>以下は将来接続するAPIのパス例です。公開デモにAPIサーバーはありません。本番接続時にサーバーURLへ置き換えます。既存スプレッドシートのレビュー移行・新規投稿先の接続は別途必要です。</span></div></section><section class="panel"><h2>Googleログイン</h2><p class="connection-state">${state.config.googleReady?'接続設定あり（実際のGoogleログインでの確認が必要です）':'接続設定待ち：Google OAuthクライアントID・シークレット・公開URLが必要です。'}</p><p class="mentor-theme">確認用管理者：admin@example.test<br>設定方法は同梱のREADME.mdに記載しています。</p></section></div>`;
}
window.addEventListener('beforeunload',event=>{if(state.dirty){event.preventDefault();event.returnValue=''}});
async function boot(){
 const startupStatus=document.querySelector('#startup-status');
 try{
   if(typeof renderStudents!=='function')throw new Error('管理画面のファイルを読み込めませんでした。');
   state.config=await api('/api/config');
   if(demo())state.demoAccounts=(await api('/api/demo/accounts')).accounts;
   else if(new URLSearchParams(location.hash.slice(1)).has('invite')){renderLogin();return}
   try{state.user=await api('/api/me')}catch{state.user=null}
   if(state.user)await refresh();
   render();
 }catch(e){
   if(startupStatus)root.replaceChildren(startupStatus);
   else root.innerHTML='<div class="empty"><h3>管理画面を開けませんでした</h3><a class="button" href="">再読み込み</a></div>';
   toast(e.message,true);
 }
}
window.addEventListener('hashchange',()=>{
 if(state.config&&!demo())boot();
});
boot();
