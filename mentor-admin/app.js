'use strict';
// タマ活 メンター管理画面（さくら共用サーバー / PHP API 版）。
// 学生の個人情報は扱いません。扱うのは「メンターの公開プロフィール」と「ログインを許可するメールアドレス」だけです。
const root=document.querySelector('#app');
const state={config:null,user:null,mentors:[],accounts:[],photoChoices:[],page:'profiles',editing:null,search:'',dirty:false,loginError:''};
const icons={grid:'<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',people:'<circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M16 5a3 3 0 0 1 0 6M18 15a5 5 0 0 1 3 5"/>',review:'<path d="M21 11a8 8 0 0 1-8 8H7l-4 3v-6A9 9 0 1 1 21 11Z"/><path d="M7 9h10M7 13h7"/>',key:'<circle cx="8" cy="9" r="5"/><path d="m12 13 8 8m-2-2 3-3m-6 0 3-3"/>',arrow:'<path d="M5 12h14m-5-5 5 5-5 5"/>',external:'<path d="M14 3h7v7m0-7L10 14M10 3H4a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-6"/>',edit:'<path d="m16 3 5 5-12 12-6 1 1-6Z M13 6l5 5"/>',check:'<path d="m5 12 4 4L19 6"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>',link:'<path d="m10 13 4-4M9 6l2-2a5 5 0 0 1 7 7l-2 2M15 18l-2 2a5 5 0 0 1-7-7l2-2"/>',logout:'<path d="M9 3H4v18h5m6-14 5 5-5 5M8 12h12"/>',plus:'<path d="M12 4v16M4 12h16"/>',star:'<path d="m12 3 3 6 6 1-4 5 1 6-6-3-6 3 1-6-4-5 6-1Z"/>'};
const icon=name=>`<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name]||icons.grid}</svg>`;
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const brand=()=>`<div class="brand"><img src="../assets/tamakatsu-logo.webp" alt="ワレタマ就活診断" width="800" height="266"><span>メンター管理</span></div>`;
const isAdmin=()=>state.user?.role==='admin';
const canEdit=m=>m.canEdit===true;
const mentorById=id=>state.mentors.find(m=>m.id===id);
let toastTimer;
function toast(message,error=false){const el=document.querySelector('#toast');el.textContent=message;el.className='visible'+(error?' error':'');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.className='',4500)}
const photoSrc=m=>'../'+String(m.photo||'mentor-admin/photos/placeholder.svg').replace(/^\/+/,'');
async function api(url,options={}){
 const headers={...options.headers};
 if(options.body){headers['Content-Type']='application/json';options.body=JSON.stringify(options.body)}
 if(state.user)headers['X-CSRF-Token']=state.user.csrf;
 let response;
 try{response=await fetch(url,{...options,headers,credentials:'same-origin',cache:'no-store'})}
 catch{throw new Error('通信に失敗しました。時間をおいて再度お試しください。')}
 const data=await response.json().catch(()=>({error:'通信に失敗しました。時間をおいて再度お試しください。'}));
 if(!response.ok){if(response.status===401&&state.user){state.user=null;renderLogin()}throw new Error(data.error||'操作に失敗しました。')}
 return data;
}
async function refresh(){
 const [mentors,accounts]=await Promise.all([api('api/mentors.php'),isAdmin()?api('api/accounts.php'):Promise.resolve({accounts:[]})]);
 Object.assign(state,{mentors:mentors.mentors,photoChoices:mentors.photoChoices||[],accounts:accounts.accounts});
}
function dirtyCheck(){return !state.dirty||confirm('保存していない変更があります。変更を破棄して移動しますか？')}
function go(page){if(!dirtyCheck())return;Object.assign(state,{page,editing:null,dirty:false});render();window.scrollTo(0,0)}
let gsiPromise=null;
function loadGoogle(){
 if(window.google?.accounts?.id)return Promise.resolve();
 gsiPromise??=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.async=true;s.onload=resolve;s.onerror=()=>{gsiPromise=null;reject(new Error('Googleのログイン部品を読み込めませんでした。'))};document.head.appendChild(s)});
 return gsiPromise;
}
async function onCredential(response){
 try{
  const result=await api('api/login.php',{method:'POST',body:{credential:response.credential}});
  state.user=result.user;state.loginError='';
  await refresh();render();
 }catch(e){state.loginError=e.message;renderLogin()}
}
function renderLogin(){
 root.innerHTML=`<div class="login-layout"><section class="login-brand">${brand()}<div class="login-caption"><h1>学生との出会いを、<br><em>ここから。</em></h1><div class="login-characters" aria-hidden="true">
 <img src="../assets/result-cast/DCIG.webp" width="560" height="700" alt="">
 <img src="../assets/result-cast/ACTG.webp" width="560" height="700" alt="">
 <img src="../assets/result-cast/ASTG.webp" width="560" height="700" alt="">
 </div></div><footer>Produced by BEYOND CAFE</footer></section><main class="login-main"><div class="login-box">${state.loginError?`<div class="auth-error" role="alert">${esc(state.loginError)}</div>`:''}
 <h2>メンター管理にログイン</h2><p>運営は @beyond-cafe.com のGoogle Workspaceアカウントでログインできます。メンターは、運営に登録してもらったGoogleアカウントでログインしてください。</p>
 ${state.config.googleReady?'<div id="google-signin" class="google-signin"></div>':'<p class="login-note">Googleログインの接続設定が必要です。</p>'}</div></main></div>`;
 if(!state.config.googleReady)return;
 loadGoogle().then(()=>{
  google.accounts.id.initialize({client_id:state.config.googleClientId,callback:onCredential,ux_mode:'popup',auto_select:false,use_fedcm_for_prompt:true});
  const target=document.querySelector('#google-signin');
  if(target)google.accounts.id.renderButton(target,{theme:'outline',size:'large',shape:'rectangular',text:'signin_with',locale:'ja',width:320});
 }).catch(e=>toast(e.message,true));
}
function render(){
 if(!state.user)return renderLogin();
 const pages=[['profiles','メンタープロフィール','people'],...(isAdmin()?[['accounts','アカウント・権限','key']]:[])];
 const current=pages.find(p=>p[0]===state.page)||pages[0];
 root.innerHTML=`<div class="layout"><aside class="sidebar">${brand()}<div class="mobile-brand">${brand()}<button class="logout" data-logout aria-label="ログアウト">${icon('logout')}</button></div><nav class="side-nav" aria-label="管理メニュー">${pages.map(([id,label,i])=>`<button data-page="${id}" class="${state.page===id?'active':''}" ${state.page===id?'aria-current="page"':''}>${icon(i)}${label}</button>`).join('')}</nav><div class="sidebar-bottom"><a class="site-link" href="${esc(state.config.publicSite)}" target="_blank" rel="noopener noreferrer">${icon('external')}公開サイトを確認</a><div class="identity"><span class="avatar">${isAdmin()?'A':'M'}</span><div class="identity-text"><strong>${isAdmin()?'運営管理者':'メンター'}</strong><small title="${esc(state.user.email)}">${esc(state.user.email)}</small></div><button class="logout" data-logout aria-label="ログアウト">${icon('logout')}</button></div></div></aside><main class="main"><header class="topbar"><div class="breadcrumbs">ワークスペース <span>/</span> <strong>${esc(current[1])}</strong></div><span class="mode-indicator"><i class="dot"></i>メンター管理</span></header><div id="content"></div><p class="footer-note">タマ活 MENTOR WORKSPACE · Produced by BEYOND CAFE</p></main></div>`;
 root.querySelectorAll('[data-page]').forEach(b=>b.addEventListener('click',()=>go(b.dataset.page)));
 root.querySelectorAll('[data-logout]').forEach(b=>b.addEventListener('click',async()=>{if(!dirtyCheck())return;try{await api('api/logout.php',{method:'POST'});Object.assign(state,{user:null,dirty:false,editing:null,page:'profiles'});renderLogin()}catch(e){toast(e.message,true)}}));
 ({profiles:renderProfiles,accounts:renderAccounts}[current[0]])();
}
const content=()=>root.querySelector('#content');
function heading(kicker,title,description,action=''){return `<div class="page-heading"><div><p class="eyebrow">${kicker}</p><h1>${title}</h1><p>${description}</p></div>${action}</div>`}
function stats(items){return `<div class="stats">${items.map(([label,number,unit,i,orange])=>`<div class="stat"><div><div class="stat-label">${label}</div><div class="stat-number">${number}<small>${unit}</small></div></div><span class="stat-icon ${orange?'orange':''}">${icon(i)}</span></div>`).join('')}</div>`}
function empty(title,text){return `<div class="empty">${icon('review')}<h3>${title}</h3><p>${text}</p></div>`}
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
     ${profile.type?`<img class="public-card-character" src="../assets/result-cast/${esc(profile.type)}.webp" alt="">`:''}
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
function renderProfiles(){
 if(state.editing)return renderEditor();
 content().innerHTML=heading('YOUR MENTOR TEAM','メンタープロフィール','紐づけた本人だけが編集でき、ほかのプロフィールは閲覧できます。',isAdmin()?`<button class="button" id="import-mentors">${icon('plus')}ファイルから取り込む</button> <input type="file" id="import-file" accept="application/json,.json" hidden><button class="button primary" id="add-mentor">${icon('plus')}メンターを追加</button>`:'')+stats([['登録メンター',state.mentors.length,'名','people'],['あなたが編集できる',state.mentors.filter(canEdit).length,'名','edit',true]])+`<div class="section-bar"><h2>メンター一覧<small>${state.mentors.length}名</small></h2>${isAdmin()?'<input class="search" id="mentor-search" type="search" placeholder="メンター名で検索" aria-label="メンター名で検索">':''}</div><div class="mentor-grid" id="mentor-cards"></div><div class="info-note">${icon('info')}<span>プロフィールの内容は、本人に確認した情報を入力してください。保存すると公開サイトのメンター一覧に反映されます（反映まで最大1分ほどかかることがあります）。</span></div>`;
 document.querySelector('#add-mentor')?.addEventListener('click',openNewMentor);
 const importButton=document.querySelector('#import-mentors'),importFile=document.querySelector('#import-file');
 importButton?.addEventListener('click',()=>importFile.click());
 importFile?.addEventListener('change',async()=>{const file=importFile.files[0];if(!file)return;try{const data=JSON.parse(await file.text());if(!Array.isArray(data.mentors))throw new Error('取り込み用のファイルではありません。');if(!confirm(data.mentors.length+'名を取り込みます（同じ番号の人は上書きされ、それ以外のメンターは変わりません）。よろしいですか？'))return;const r=await api('api/import.php',{method:'POST',body:{mentors:data.mentors}});await refresh();renderProfiles();toast(r.created+'名を追加、'+r.updated+'名を更新しました。')}catch(err){toast(err.message||'取り込めませんでした。')}finally{importFile.value=''}});
 renderMentorCards();
 content().querySelector('#mentor-search')?.addEventListener('input',e=>{state.search=e.target.value;renderMentorCards()});
}
function renderMentorCards(){
 const mentors=state.mentors.filter(m=>m.name.toLowerCase().includes(state.search.toLowerCase()));
 document.querySelector('#mentor-cards').innerHTML=mentors.map(m=>`<article class="mentor-card"><div class="mentor-card-header"><img class="mentor-photo" src="${esc(photoSrc(m))}" alt="${esc(m.name)}"><div><h2 class="mentor-name">${esc(m.name)}</h2>${m.grade?`<span class="pill">${esc(m.grade)}卒</span>`:''}${m.type?`<span class="pill type">${esc(m.type)}</span>`:''}${m.published===false?'<span class="pill muted">未公開</span>':''}</div>${m.type?`<img class="mentor-card-character" src="../assets/result-cast/${esc(m.type)}.webp" loading="lazy" width="560" height="700" alt="">`:''}</div>${profileChips(profileTags(m))}<p class="mentor-copy">${esc(m.catch)}</p><p class="mentor-theme">${esc(m.theme)}</p><div class="tags">${m.features.map(t=>`<span class="tag">${esc(t)}</span>`).join('')}</div><div class="card-meta"><span></span><span>${canEdit(m)?'あなたが編集できます':'閲覧のみ'}</span></div><div class="card-footer"><span>${esc(m.id.toUpperCase())}</span><button class="text-button" data-edit="${esc(m.id)}">${canEdit(m)?'プロフィールを編集':'詳細を見る'} ${icon('arrow')}</button></div></article>`).join('')||empty('メンターが見つかりません','検索条件を変えてお試しください。');
 document.querySelectorAll('[data-edit]').forEach(b=>b.addEventListener('click',()=>{state.editing=b.dataset.edit;renderEditor();window.scrollTo(0,0)}));
}
function ownerPanel(m){
 if(!isAdmin())return '';
 return `<section class="panel owner-panel"><h2>編集アカウントの紐づけ</h2><p class="mentor-theme">このGoogleアカウントの保持者だけが、プロフィールを編集できます（運営管理者はすべて編集できます）。ほかの人は閲覧のみです。</p><form id="owner-form"><label class="field"><span>編集できるGoogleメールアドレス</span><input name="ownerEmail" type="email" maxlength="254" required placeholder="mentor@example.com" value="${esc(m.ownerEmail||'')}"></label><div class="save-bar"><p>未登録のアドレスは、ログインを許可するアカウントにも登録します。<br>紐づけ変更後、以前の保持者は編集できなくなります。</p><button class="button primary" type="submit">紐づけを保存</button></div><p class="form-error" id="owner-error" role="alert" hidden></p></form></section>`;
}
function wireOwner(m){
 const form=document.querySelector('#owner-form');if(!form)return;
 form.addEventListener('submit',async e=>{e.preventDefault();if(!dirtyCheck())return;const button=form.querySelector('[type=submit]');const error=form.querySelector('#owner-error');button.disabled=true;error.hidden=true;try{await api('api/accounts.php',{method:'POST',body:{email:form.elements.ownerEmail.value,mentor_id:m.id,active:true}});state.dirty=false;await refresh();renderEditor();toast('編集アカウントを紐づけました。')}catch(err){error.hidden=false;error.textContent=err.message}finally{button.disabled=false}});
}
function openNewMentor(){
 const dialog=document.querySelector('#account-dialog');
 dialog.innerHTML=`<h2 id="account-title">メンターを追加</h2><p>表示名と、本人が使うGoogleアカウントを登録します。</p><form id="new-mentor-form"><label class="field"><span>表示名</span><input name="name" maxlength="40" required placeholder="例：TARO"></label><label class="field"><span>本人のGoogleメールアドレス</span><input name="ownerEmail" type="email" maxlength="254" required placeholder="mentor@example.com"></label><p>プロフィールは、紐づけたアカウントと運営管理者が編集できます。最初に保存したときから公開サイトに表示されます。</p><p class="form-error" role="alert" id="new-mentor-error" hidden></p><div class="dialog-actions"><button class="button" type="button" id="cancel-new-mentor">キャンセル</button><button class="button primary" type="submit">メンターを追加</button></div></form>`;
 dialog.querySelector('#cancel-new-mentor').addEventListener('click',()=>dialog.close());
 const form=dialog.querySelector('form');form.addEventListener('submit',async e=>{e.preventDefault();const button=form.querySelector('[type=submit]');const error=form.querySelector('#new-mentor-error');button.disabled=true;error.hidden=true;try{const result=await api('api/mentors.php',{method:'POST',body:{name:form.elements.name.value,ownerEmail:form.elements.ownerEmail.value}});await refresh();state.editing=result.id;dialog.close();renderEditor();toast('メンターを追加し、編集アカウントを登録しました。')}catch(err){error.hidden=false;error.textContent=err.message}finally{button.disabled=false}});dialog.showModal();
}
function renderEditor(){
 const m=mentorById(state.editing);if(!m)return;const editable=canEdit(m);
 const types=['ACTG','ACTP','ACIG','ACIP','ASTG','ASTP','ASIG','ASIP','DCTG','DCTP','DCIG','DCIP','DSTG','DSTP','DSIG','DSIP'];
 const careerLabels=kind=>m.career.filter(item=>item.kind===kind).map(item=>item.label).join('、');
 const plans=m.plans||[];
 const photoOptions=[...new Set([m.photo,...state.photoChoices])];
 const grade=m.grade??(careerLabels('status').match(/(?:^|\D)(27|28|29)卒/)?.[1]||'');
 content().innerHTML=heading(editable?'EDIT PROFILE':'VIEW PROFILE',editable?'プロフィールを編集':'プロフィール詳細',esc(m.name),'<button class="button" id="back-profiles">一覧に戻る</button>')+`
 <div class="editor-layout profile-editor">
   <form id="profile-form">
     <section class="panel">
       <h2>一覧カード</h2>
       <div class="photo-edit">
         <img id="photo-preview" src="${esc(photoSrc(m))}" alt="現在のプロフィール写真">
         <div><label class="field-label" for="photo-select">プロフィール写真</label><select id="photo-select" name="photo">${photoOptions.map(p=>`<option value="${esc(p)}" ${p===m.photo?'selected':''}>${esc(p.replace(/^.*\//,''))}</option>`).join('')}</select><p>用意されているファイルから選ぶか、新しい写真をアップロードしてください。<br>アップロードすると、すぐに公開サイトへ反映されます（縦長の写真がきれいに出ます）。</p>${editable?'<button class="button small" type="button" id="photo-upload-button">写真をアップロード</button><input type="file" id="photo-upload" accept="image/jpeg,image/png,image/webp" hidden>':''}</div>
       </div>
       ${field('name','表示名',m.name,40)}
       <div class="field-row">
         <label class="field"><span>卒業年度</span><select name="grade"><option value="">未設定</option>${['27','28','29'].map(year=>`<option value="${year}" ${grade===year?'selected':''}>${year}卒</option>`).join('')}</select></label>
         <label class="field"><span>診断タイプ</span><select name="type"><option value="" ${m.type?'':'selected'}>未設定</option>${types.map(type=>`<option ${m.type===type?'selected':''}>${type}</option>`).join('')}</select></label>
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
           ${field(key+'text','面談内容',plan.text,1500,true)}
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
     <div class="save-bar"><p>保存したプロフィールは公開サイトのメンター一覧に反映されます。</p><button class="button primary" type="submit">${icon('check')}変更を保存</button></div>
   </form>
   <aside class="panel preview-panel profile-preview" aria-label="公開画面のプレビュー">
     <h2>一覧カードのプレビュー</h2>
     <div id="live-preview"></div>
     <details class="profile-preview-details"><summary>プロフィール詳細のプレビュー</summary><div id="live-details"></div></details>
   </aside>
 </div>`+ownerPanel(m)+(isAdmin()?`<section class="panel danger-panel"><h2>メンターの削除</h2><p class="mentor-theme">このメンターを公開サイトとこの管理画面から削除します。元に戻せません。</p><button class="button danger" type="button" id="delete-mentor">このメンターを削除</button></section>`:'');
 wireOwner(m);
 document.querySelector('#delete-mentor')?.addEventListener('click',async()=>{if(!confirm('「'+m.name+'」を削除します。公開サイトからも消え、元に戻せません。よろしいですか？'))return;try{await api('api/mentors.php?id='+encodeURIComponent(m.id),{method:'DELETE'});state.dirty=false;state.editing=null;await refresh();render();toast('「'+m.name+'」を削除しました。公開サイトには1分ほどで反映されます。')}catch(err){toast(err.message||'削除できませんでした。',true)}});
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
     bio:value('bio'),style:value('style'),university:value('university'),photo:value('photo')||m.photo,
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
   document.querySelector('#live-preview').innerHTML=publicCardPreview(profile,'../'+profile.photo);
   document.querySelector('#live-details').innerHTML=profileDetailsPreview(profile)||'<p>プロフィールの内容がここに表示されます。</p>';
 }
 preview();
 if(!editable){form.querySelectorAll('input,select,textarea').forEach(el=>el.disabled=true);form.querySelector('.save-bar').innerHTML='<p>このプロフィールは閲覧のみです。</p>';document.querySelector('#back-profiles').addEventListener('click',()=>go('profiles'));return}
 const photoButton=form.querySelector('#photo-upload-button'),photoFile=form.querySelector('#photo-upload');
 photoButton?.addEventListener('click',()=>photoFile.click());
 photoFile?.addEventListener('change',async()=>{
   const file=photoFile.files[0];if(!file)return;
   photoButton.disabled=true;
   try{
     const bitmap=await createImageBitmap(file);
     const scale=Math.min(1,1200/Math.max(bitmap.width,bitmap.height));
     const canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
     canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
     let quality=.88,image=canvas.toDataURL('image/jpeg',quality);
     while(image.length>900000&&quality>.4){quality-=.12;image=canvas.toDataURL('image/jpeg',quality)}
     const result=await api('api/photo.php',{method:'POST',body:{mentor_id:m.id,image}});
     m.photo=result.photo;m.version=result.version;
     const select=form.querySelector('#photo-select');select.insertAdjacentHTML('afterbegin',`<option value="${esc(m.photo)}" selected>アップロードした写真</option>`);select.value=m.photo;
     form.querySelector('#photo-preview').src='../'+m.photo;preview();
     toast('写真を更新しました。公開サイトには1分ほどで反映されます。');
   }catch(err){toast(err.message||'写真を読み込めませんでした。別の画像でお試しください。',true)}
   finally{photoButton.disabled=false;photoFile.value=''}
 });
 form.addEventListener('input',e=>{
   if(e.target.id==='photo-select')form.querySelector('#photo-preview').src='../'+e.target.value;
   for(const slot of form.querySelectorAll('.plan-slot')){
     const title=slot.querySelector('[name$="_title"]');
     title.required=[...slot.querySelectorAll('input,textarea')].some(field=>field!==title&&field.value.trim());
     title.setCustomValidity(title.required&&!title.value.trim()?'面談プランのタイトルを入力してください。':'');
   }
   state.dirty=true;
   preview();
 });
 document.querySelector('#back-profiles').addEventListener('click',()=>go('profiles'));
 form.addEventListener('submit',async e=>{e.preventDefault();const button=form.querySelector('[type=submit]');button.disabled=true;const error=document.querySelector('#profile-error');error.hidden=true;try{await api('api/mentors.php?id='+encodeURIComponent(m.id),{method:'PUT',body:getValues()});state.dirty=false;await refresh();renderEditor();toast('プロフィールを保存しました。')}catch(err){error.textContent=err.message;error.hidden=false;toast(err.message,true)}finally{button.disabled=false}});
}
function renderAccounts(){
 content().innerHTML=heading('ACCESS MANAGEMENT','アカウント・権限','ログインを許可するGoogleアカウントを管理します。運営は @beyond-cafe.com でログインすると自動で登録されます。',`<button class="button primary" id="add-account">${icon('plus')}アカウントを登録</button>`)+`<div class="panel table-panel"><div class="table-wrap"><table class="accounts-table"><thead><tr><th>Googleアカウント</th><th>権限</th><th>編集できるプロフィール</th><th>状態</th><th></th></tr></thead><tbody>${state.accounts.map((a,i)=>`<tr><td class="account-cell"><strong>${esc(a.email)}</strong>${a.email===state.user.email?'<small>ログイン中のアカウント</small>':''}</td><td>${a.role==='admin'?'運営管理者':'メンター'}</td><td>${esc(a.role==='admin'?'すべて':(mentorById(a.mentor_id)?.name||'なし（閲覧のみ）'))}</td><td><span class="pill ${a.active?'':'muted'}">${a.active?'有効':'利用停止'}</span></td><td><button class="text-button" data-account="${i}">${icon('edit')}編集</button></td></tr>`).join('')}</tbody></table></div></div><div class="info-note">${icon('info')}<span>登録されたメールアドレスのGoogleアカウントだけがログインできます。全員がプロフィールを閲覧でき、本文を編集できるのは紐づけた本人（運営管理者はすべて）です。利用停止にすると、そのアカウントのログインはすぐに使えなくなります。招待メールは自動送信されません。</span></div>`;
 document.querySelector('#add-account').addEventListener('click',()=>openAccount());
 document.querySelectorAll('[data-account]').forEach(b=>b.addEventListener('click',()=>openAccount(state.accounts[+b.dataset.account])));
}
function openAccount(account=null){
 const dialog=document.querySelector('#account-dialog');
 const admin=account?.role==='admin';
 dialog.innerHTML=`<h2 id="account-title">${account?'アカウントを編集':'アカウントを登録'}</h2><p>本人が使うGoogleアカウントのメールアドレスを登録してください。</p><form id="account-form"><label class="field"><span>Googleのメールアドレス</span><input name="email" type="email" maxlength="254" required placeholder="mentor@example.com" value="${esc(account?.email||'')}" ${account?'readonly':''}></label>${admin?'<p>運営管理者は、すべてのプロフィールを編集できます。</p>':`<label class="field"><span>編集できるプロフィール</span><select name="mentor_id"><option value="">なし（閲覧のみ）</option>${state.mentors.map(m=>`<option value="${esc(m.id)}" ${account?.mentor_id===m.id?'selected':''}>${esc(m.name)}</option>`).join('')}</select></label>`}<label class="checkbox-label"><input type="checkbox" name="active" ${!account||account.active?'checked':''}>ログインを許可する</label><div id="account-error" class="form-error" role="alert" hidden></div><div class="dialog-actions"><button class="button" id="close-account" type="button">キャンセル</button><button class="button primary" type="submit">${account?'変更を保存':'登録する'}</button></div></form>`;
 const form=dialog.querySelector('form');
 dialog.querySelector('#close-account').addEventListener('click',()=>dialog.close());
 form.addEventListener('submit',async e=>{e.preventDefault();const button=form.querySelector('[type=submit]');const error=dialog.querySelector('#account-error');button.disabled=true;error.hidden=true;try{await api('api/accounts.php',{method:'POST',body:{email:form.elements.email.value,mentor_id:admin?null:(form.elements.mentor_id.value||null),active:form.elements.active.checked}});await refresh();dialog.close();renderAccounts();toast('アカウントを保存しました。')}catch(err){error.hidden=false;error.textContent=err.message}finally{button.disabled=false}});
 dialog.showModal();
}
window.addEventListener('beforeunload',event=>{if(state.dirty){event.preventDefault();event.returnValue=''}});
async function boot(){
 const startupStatus=document.querySelector('#startup-status');
 try{
  const me=await api('api/me.php');
  state.config=me.config;state.user=me.user;
  if(state.user)await refresh();
  render();
 }catch(e){
  if(startupStatus)root.replaceChildren(startupStatus);
  else root.innerHTML='<div class="empty"><h3>管理画面を開けませんでした</h3><a class="button" href="">再読み込み</a></div>';
  toast(e.message,true);
 }
}
boot();
