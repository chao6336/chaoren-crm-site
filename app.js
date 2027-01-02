import { SPONSORSHIPS_ENABLED, ROLE_LABELS, GENDERS, CITIES, visibleContact, eventState, eventSessions, seriesOf, eventLabel, eventImages, cleanDoneMessage, shareUrl, isEventId, shareSlugError, normalizeSlug, isShareSlug, isPaidStatus, campaignEligible, toCsv, dashboardStats, ageFrom, maskNationalId, isValidNationalId, scopeContacts, scopeRegistrations, canManageEvents, canBrowseMembers, rosterFor, checkinWindow, checkinProblem, checkinAreaOpen, checkinAudienceAllows, findLegacyContact, ATTENDANCE_LABELS, IMPORT_FIELDS, guessColumns, prepareImportRow, sponsorshipSummary, toCsv as rowsToCsv, COUNTRY_CODES, normalizePhone, displayPhone, splitPhone, outdoorLeadTags, snsAttribution, eventTagsAfterCheckin, eventTagName, checkProfile, historyStatus, pendingTasks, studentAuthEmail, checkNewPassword, weekStart, weeklyReport, addUtm, LINK_RE, canHandlePayments, canManageMoney, canCheckin, PERMS, ROLE_PERMS, permsOf, permsToSave, feeAmount, isFreeEvent, feeModeOf, feeDisplay, maxInstallments, installmentEach, amountText, planFee, plansForEvent, matchFeePlan, cleanFeePlan, courseTagsAfterPayment, tagExpiryLabel, tagExpiresAt, parseValidDays, parseTagNames, tagPickerOptions, TAG_PICK_MAX, filterTags, parseTagCsv, matchContactsByKeys, ORGS, ORG_ROLE_LABELS, ORG_PERMS, ORG_ROLE_PERMS, VISIBILITY_LABELS, eventOrg, membershipOf, orgPermsOf, hasOrgPerm, canSeeEventRoster, canCheckinEvent, canManageEventOf, canPayEvent, canPayRegistration, eventsInOrgView, assignedEvents, orgsOf, orgViewer, defaultAssignmentExpiry, orgPermsToSave, rosterForEvents, assignmentFor, canAssignIn, PLATFORM_PERMS, cleanPlatformPerms, hasPlatformPerm, CAMPAIGN_STATUS_LABELS, canWriteCampaign, canUseMessages, campaignAudiences, canDraftForEvent, canEditCampaign, canSendCampaign, canRejectCampaign, QUESTION_TYPES, cleanForm, formEnabled, questionOptions, visibleQuestions, checkAnswers, answerText, RELATIONS, checkFamilyMember, checkRegistrantExtra, groupRoster, filterByAnswer, IMPORT_EXTRA_FIELDS, guessFormColumns, prepareImportAnswers, regionScopeOf, canCheckinRegistration, rosterScopeFor, platformUiKeys, platformPermsToSave, checkinArchived, CONTACT_SORTS, sortContacts, recentRegistrations, defaultStudentPassword, findEventByKey, mustReadUrls } from "./lib.js?v=20261206-57";

const config = window.CRM_CONFIG || {};
const live = !config.demoMode && config.supabaseUrl && config.supabasePublishableKey;
const supabase = live ? window.supabase.createClient(config.supabaseUrl, config.supabasePublishableKey, { auth: { flowType: "implicit", detectSessionInUrl: true } }) : null;
const SITE_BASE = (config.siteUrl || location.origin).replace(/\/$/, "");
// 網址分流：/admin/ 是工作人員後台；根目錄是學員前台（活動清單、報名、我的活動、報到）
const IS_ADMIN = /\/admin(\/|\/index\.html)?$/.test(location.pathname);
const STUDENT_HOME = new URL(IS_ADMIN ? "../" : "./", location.origin + location.pathname).href;
const ADMIN_HOME = STUDENT_HOME + "admin/";
const liffReady = live && config.liffId ? window.liff.init({ liffId: config.liffId }) : Promise.resolve();
const $ = selector => document.querySelector(selector);
// 雲端模式但 LIFF 尚未設定時，學員端的 LINE 功能先顯示說明，不要直接出錯。
const LINE_NOT_READY = "LINE 登入尚未開放，請洽協會工作人員。";
const lineReady = () => !live || Boolean(config.liffId);
// LINE 登入會離開本站：回來的網址指定為目前這頁，並記下 # 後面的頁面以防被丟掉。
// 報名表的資料也先存在這個分頁，登入回來後回到同一個報名頁並自動送出。
const REG_DRAFT_KEY = "chaoren-reg-draft";
function lineLogin(draft){
  try{ sessionStorage.setItem(REG_DRAFT_KEY,JSON.stringify({...draft,hash:location.hash,at:Date.now()})); }catch{}
  if(window.liff.isInClient()) return location.reload(); // LINE App 內重新開啟就會拿到新的 ID Token
  if(window.liff.isLoggedIn()) window.liff.logout(); // ID Token 過期時要先登出，login 才會真的重新登入
  window.liff.login({redirectUri:location.href});
}
// 一般瀏覽器會記住 LINE 登入，但 ID Token 約一小時過期且不會自動換新，後端會回「LINE 身分驗證失敗」。
// 過期（或一分鐘內要過期）就當作沒登入，重新登入拿新的。
function lineSignedIn(){
  if(!window.liff.isLoggedIn()) return false;
  const token=window.liff.getDecodedIDToken();
  return Boolean(token&&token.exp*1000>Date.now()+60e3);
}
// 外部瀏覽器（Safari／Chrome）按「用 LINE 登入」會被導到 LINE 網頁登入頁要輸入 LINE 帳號密碼，學員常不知道而卡住。
// 這個連結用 liff.line.me 開啟，手機上會跳進 LINE App 內（isInClient）自動登入，免輸入帳密。
function liffOpenUrl(hash){ return live&&config.liffId ? `https://liff.line.me/${config.liffId}/${hash||"#me"}` : ""; }
function readRegDraft(){
  try{ const d=JSON.parse(sessionStorage.getItem(REG_DRAFT_KEY)||"null"); return d&&Date.now()-d.at<30*60e3?d:null; }catch{ return null; }
}
function clearRegDraft(){ try{ sessionStorage.removeItem(REG_DRAFT_KEY); }catch{} }

const SEED_VERSION = 12;
// 展示資料全部是假的；區域名稱等協會提供真實清單後再換。
const seed = {
  version: SEED_VERSION,
  role: "admin", region_id: null, as: "s1",
  // 展示用：學員頁面以哪個 LINE 帳號登入；報到碼只存在總管理可讀的地方
  demoLine: "Udemo01", checkin_codes: {},
  regions: [{id:"north",name:"北區"},{id:"taoyuan",name:"桃區"},{id:"central",name:"中區"},{id:"south",name:"南區"}],
  // 多單位：staff.role 只分「admin 平台總管理」與其他（一般工作人員）；各單位角色在 memberships，志工指派在 event_staff
  orgs: ORGS,
  // 2026-11-20 權限改版：沒有角色，各單位逐項勾選（memberships.permissions）＋全平台權限（platform_permissions）＋區域範圍（region_ids，空的＝全部）
  staff: [{id:"s1",display_name:"louis趙",email:"louis@example.com",role:"admin",region_id:null,active:true,memberships:[]},
    {id:"s2",display_name:"北區 May（三單位名單、北區）",email:"north@example.com",role:"event_staff",region_id:null,active:true,region_ids:["north"],platform_permissions:["members"],memberships:[{org_id:"chaoren",role:"member",permissions:["roster","checkin"]},{org_id:"weidi",role:"member",permissions:["roster","checkin"]},{org_id:"xinlidao",role:"member",permissions:["roster","checkin"]}]},
    {id:"s3",display_name:"中區 Gemma（看完整手機）",email:"central@example.com",role:"event_staff",region_id:null,active:true,region_ids:["central"],platform_permissions:["members","phone"],memberships:[{org_id:"chaoren",role:"member",permissions:["roster","checkin","payments"]}]},
    {id:"s4",display_name:"活動組 Iris（活動、LINE）",email:"events@example.com",role:"event_staff",region_id:null,active:true,region_ids:[],platform_permissions:["members","msg_advanced","msg_approve"],memberships:[{org_id:"chaoren",role:"member",permissions:["roster","checkin","events"]},{org_id:"weidi",role:"member",permissions:["roster","checkin","events"]}]},
    {id:"s5",display_name:"Cathy（匯出、會員管理、完整個資）",email:"accounting@example.com",role:"event_staff",region_id:null,active:true,region_ids:[],platform_permissions:["members","full_pii","import","tags"],memberships:[{org_id:"chaoren",role:"member",permissions:["roster","export","checkin","assign"]},{org_id:"weidi",role:"member",permissions:["roster","export","checkin"]}]},
    {id:"s6",display_name:"維諦負責人 Amy",email:"amy@example.com",role:"event_staff",region_id:null,active:true,region_ids:[],platform_permissions:[],memberships:[{org_id:"weidi",role:"member",permissions:["roster","export","payments","checkin","assign","events"]}]},
    {id:"s7",display_name:"志工 阿明",email:"volunteer@example.com",role:"event_staff",region_id:null,active:true,memberships:[]},
    {id:"s8",display_name:"心理道 查詢",email:"viewer@example.com",role:"event_staff",region_id:null,active:true,region_ids:[],platform_permissions:[],memberships:[{org_id:"xinlidao",role:"member",permissions:["roster"]}]}],
  // 志工指派：阿明幫晁人「今日共修」報到（不能看完整名單）、幫維諦工作坊看名單與報到
  event_staff: [{event_id:"evt-0",user_id:"s7",can_view_roster:false,can_checkin:true,expires_at:new Date(Date.now()+3*864e5).toISOString(),assigned_by:"s1"},
    {event_id:"evt-w1",user_id:"s7",can_view_roster:true,can_checkin:true,expires_at:null,assigned_by:"s6"}],
  events: [
    { id:"evt-0", title:"今日共修（展示）", theme:"掃碼報到測試用，開始時間＝打開展示版後一小時", starts_at:new Date(Date.now()+3600e3).toISOString(), registration_deadline:new Date(Date.now()+1800e3).toISOString(), location:"晁人文鼎協會", capacity:50, status:"published", registration_count:1, fee_note:"免費" },
    { id:"evt-1", title:"城市留白｜閱讀與默想", theme:"從忙碌中重新聽見自己", starts_at:"2026-11-15T14:00:00+08:00", registration_deadline:"2026-11-13T23:59:00+08:00", location:"晁人文鼎協會", capacity:24, status:"published", registration_count:4, fee_mode:"single", fee_amount:300, fee_note:"體驗活動 NT$300" },
    { id:"evt-2", title:"24 節氣冥想體驗", theme:"給第一次接觸冥想的你", starts_at:"2026-12-06T10:00:00+08:00", registration_deadline:"2026-12-03T23:59:00+08:00", location:"線上＋實體", capacity:30, status:"draft", registration_count:1, fee_note:"免費" },
    { id:"evt-3", title:"正念減壓八週課（展示・多費用方案）", theme:"示範多種費用方案：早鳥、一般、會員價", starts_at:"2026-12-20T09:30:00+08:00", registration_deadline:"2026-12-18T23:59:00+08:00", location:"晁人文鼎協會", capacity:40, status:"published", registration_count:0, fee_mode:"plans", fee_note:"多種方案" },
    { id:"evt-w1", title:"維諦｜身心整合工作坊", theme:"維諦主辦，共享給晁人", starts_at:"2026-11-22T13:30:00+08:00", registration_deadline:"2026-11-20T23:59:00+08:00", location:"維諦教室", capacity:20, status:"published", registration_count:1, fee_note:"免費", org_id:"weidi", visibility:"selected", shared_org_ids:["chaoren"] },
    { id:"evt-x1", title:"心理道｜讀書會", theme:"心理道內部活動", starts_at:"2026-11-29T19:00:00+08:00", registration_deadline:"2026-11-27T23:59:00+08:00", location:"線上", capacity:15, status:"published", registration_count:0, fee_note:"免費", org_id:"xinlidao", visibility:"org", shared_org_ids:[] }
  ].map(e => ({ org_id:"chaoren", visibility:"org", shared_org_ids:[], ...e })),
  contacts: [
    { id:"c1", member_no:"T0001", name:"王小美", display_name:"May", phone:"+886912345678", email:"may@example.com", gender:"女", birth_date:"1962-03-18", region_id:"north", residence_city:"臺北市", address:"台北市大安區和平東路一段 1 號", national_id:"A223456781", notes:"清明法會固定志工", line_user_id:"Udemo01", line_status:"active", marketing_consent:true, tags:["閱讀","睡眠"], last_interaction_at:"2026-10-15", created_at:"2026-10-01" },
    { id:"c2", member_no:"T0002", name:"陳志明", display_name:"Jim", phone:"+886987654321", email:"jim@example.com", gender:"男", birth_date:"1958-11-02", region_id:"north", residence_city:"新北市", address:"新北市板橋區文化路二段 2 號", national_id:"F123456782", notes:"", line_user_id:"Udemo02", line_status:"active", marketing_consent:true, tags:["冥想"], last_interaction_at:"2026-10-12", created_at:"2026-10-05" },
    { id:"c3", member_no:"T0003", name:"林雅婷", display_name:"Ting", phone:"+886922111222", email:"ting@example.com", gender:"女", birth_date:"1975-07-21", region_id:"central", residence_city:"臺中市", address:"台中市西區公益路 3 號", national_id:"B223456783", notes:"行動不便，需安排座位", line_user_id:"Udemo03", line_status:"blocked", marketing_consent:true, tags:["閱讀"], last_interaction_at:"2026-10-08", created_at:"2026-10-08" },
    { id:"c4", member_no:"T0004", name:"周文豪", display_name:"Howard", phone:"+886933000111", email:"howard@example.com", gender:"男", birth_date:"1949-01-30", region_id:"south", residence_city:"高雄市", address:"高雄市苓雅區四維三路 4 號", national_id:"E123456784", notes:"", line_user_id:"Udemo04", line_status:"active", marketing_consent:false, tags:["冥想"], last_interaction_at:"2026-10-10", created_at:"2026-10-10" },
    { id:"c5", member_no:"T0005", name:"黃淑芬", display_name:"Fen", phone:"+886955666777", email:"", gender:"女", birth_date:"1968-09-09", region_id:null, address:"", national_id:"", notes:"舊名冊匯入，尚未分區", line_user_id:null, line_status:"unknown", marketing_consent:false, tags:[], last_interaction_at:"2026-09-30", created_at:"2026-09-30" }
  ],
  registrations: [
    { id:"r1", event_id:"evt-1", contact_id:"c1", attendance_status:"attended", payment_status:"paid", registered_at:"2026-10-10", cancelled_at:null },
    { id:"r2", event_id:"evt-1", contact_id:"c2", attendance_status:"registered", payment_status:"pending", registered_at:"2026-10-11", cancelled_at:null },
    { id:"r3", event_id:"evt-1", contact_id:"c3", attendance_status:"registered", payment_status:"paid", registered_at:"2026-10-12", cancelled_at:null },
    { id:"r4", event_id:"evt-2", contact_id:"c4", attendance_status:"registered", payment_status:"free", registered_at:"2026-10-13", cancelled_at:null },
    { id:"r5", event_id:"evt-1", contact_id:"c4", attendance_status:"registered", payment_status:"pending", registered_at:"2026-10-14", cancelled_at:null },
    { id:"r6", event_id:"evt-0", contact_id:"c2", attendance_status:"registered", payment_status:"free", registered_at:"2026-10-18", cancelled_at:null },
    { id:"r7", event_id:"evt-w1", contact_id:"c3", attendance_status:"registered", payment_status:"free", registered_at:"2026-11-05", cancelled_at:null }
  ],
  // 多費用方案（展示）：單場活動 evt-3，group_id＝活動自己的 id
  fee_plans: [
    { id:"fp1", group_id:"evt-3", org_id:"chaoren", name:"早鳥價", amount:2800, eligibility:"12/10 前報名", session_ids:[], quota:10, opens_at:null, closes_at:null, sort_order:1, is_active:true },
    { id:"fp2", group_id:"evt-3", org_id:"chaoren", name:"一般價", amount:3200, eligibility:"", session_ids:[], quota:null, opens_at:null, closes_at:null, sort_order:2, is_active:true },
    { id:"fp3", group_id:"evt-3", org_id:"chaoren", name:"會員價", amount:2500, eligibility:"限協會會員", session_ids:[], quota:null, opens_at:null, closes_at:null, sort_order:3, is_active:true }
  ],
  sponsorships: [
    { id:"sp1", contact_id:"c1", item:"2026 清明", amount:200, paid:true, paid_at:"2026-04-02", note:"" },
    { id:"sp2", contact_id:"c2", item:"2026 清明", amount:200, paid:false, paid_at:null, note:"" },
    { id:"sp3", contact_id:"c4", item:"2025 中元", amount:500, paid:true, paid_at:"2025-08-20", note:"現金" }
  ],
  campaigns: [{ id:"m1", name:"城市留白行前提醒", event_id:"evt-1", body:"提醒您：城市留白活動將於 11/15 下午 2 點開始，期待與您相見。", status:"draft", eligible_count:2, success_count:0, failed_count:0 }],
  audit: [{ at:"2026-10-17 09:20", actor:"louis趙", action:"登入展示系統", target:"CRM" }]
};

// 雲端模式未登入前不能帶著展示資料，否則未登入的人也看得到假會員畫面。
let state = live ? {role:"none",region_id:null,regions:[],staff:[],events:[],contacts:[],registrations:[],campaigns:[],audit:[],fee_plans:[]} : loadDemo();
if(!live) pruneDemoTags();

function loadDemo(){
  try {
    const saved=JSON.parse(localStorage.getItem("chaoren-crm-demo"));
    return saved?.version===SEED_VERSION ? saved : structuredClone(seed);
  } catch { return structuredClone(seed); }
}
// 展示模式配發下一個會員編號（雲端由資料庫自動配發）
function nextMemberNo(){ const max=Math.max(0,...state.contacts.map(c=>Number(String(c.member_no||"").replace(/\D/g,""))||0)); const n=max+1; return "T"+String(n).padStart(4,"0"); }
// ───── 多單位身分（2026-11-12）─────
// state.role 只用來分「總管理／一般工作人員／未登入／學員」；在各單位能做什麼看 who()（單位角色＋志工指派），
// 規則在 lib.js，和資料庫 RLS（2026-11-12_multi_org.sql）一致。前端只是讓畫面對得上，真正把關在資料庫。
function who(){
  if(live) return {admin:state.role==="admin",memberships:state.memberships||[],assignments:state.assignments||[],platform_permissions:state.platform_permissions||[],region_ids:state.region_ids||[]};
  const s=state.staff.find(x=>x.id===state.as)||{};
  return {admin:s.role==="admin",memberships:s.memberships||[],assignments:(state.event_staff||[]).filter(a=>a.user_id===s.id),platform_permissions:s.platform_permissions||[],region_ids:s.region_ids||[]};
}
// 目前登入者的帳號 id（LINE 訊息判斷「是不是自己寫的」用）
function myUserId(){ return live?state.user_id:state.as; }
// 看完整手機、Email、地址：總管理或有「完整個資」權限（雲端由 contacts_safe 決定給不給，這裡只決定畫面要不要再遮）
const fullPii=()=>isAdmin()||hasPlatformPerm(who(),"full_pii");
// 2026-11-20：看完整手機（Email、地址仍遮罩）、標籤管理、會員資料管理（新增、編輯、匯入）
const phoneOk=()=>fullPii()||hasPlatformPerm(who(),"phone");
const canTags=()=>isAdmin()||hasPlatformPerm(who(),"tags");
const canManageMembers=()=>isAdmin()||hasPlatformPerm(who(),"import");
// 我的區域範圍（空字串＝全部區域）
const scopeText=()=>regionScopeOf(who()).map(regionName).join("、");
// 資料庫已升級成多單位（有 organizations 資料表）。展示版一律算已升級。
const multiOrgReady=()=>!live||(state.orgs||[]).length>0;
const NOT_READY_MSG="資料庫還沒升級成多單位，請先在 Supabase 執行 2026-11-12_multi_org.sql，再使用這個功能";
function orgList(){ return state.orgs?.length?state.orgs:ORGS; }
function orgName(id){ return orgList().find(o=>o.id===id)?.name||id||""; }
// 目前所在的單位：沒選過或已經沒有這個單位的角色，就用第一個；完全沒有單位（純志工）是 null
function curOrg(){ const list=orgsOf(who(),orgList()); return list.includes(state.org)?state.org:list[0]||null; }
// 舊頁面用的身分（role／permissions／region_id），換成「我在目前單位」的身分
function viewer(){ return orgViewer(who(),curOrg()); }
function isAdmin(){ return state.role==="admin"; }
function regionName(id){ return state.regions?.find(r=>r.id===id)?.name||"未分區"; }
function myContacts(){ return scopeContacts(state.contacts,viewer()); }
function myRegistrations(){ return scopeRegistrations(state.registrations,state.contacts,viewer()); }
// 這個畫面列的活動：目前單位主辦的＋指派給我的（不是成員的單位）；別的單位共享的不列（2026-11-22）
function visibleEvents(){
  const w=who(), o=curOrg(), list=o?eventsInOrgView(state.events,w,o):[];
  return [...list,...assignedEvents(state.events,w).filter(e=>!list.includes(e))];
}
// 2026-12-21：活動／課程列表改成一次顯示「我所有單位」主辦的活動＋指派給我的（不再依右上角單位切換）。去重。
function eventsAllOrgs(){
  const w=who(), seen=new Set(), out=[];
  for(const o of orgsOf(w,orgList())) for(const e of eventsInOrgView(state.events,w,o)){ if(!seen.has(e.id)){ seen.add(e.id); out.push(e); } }
  for(const e of assignedEvents(state.events,w)){ if(!seen.has(e.id)){ seen.add(e.id); out.push(e); } }
  return out;
}
// 不帶活動＝在「任何一個單位」能不能建立／收費（右上角單位切換已移除）；帶活動＝那場活動所屬單位的權限
function canEvents(e){ return e?canManageEventOf(who(),e):orgsOf(who(),orgList()).some(o=>hasOrgPerm(who(),o,"events")); }
function canPay(e){ return e?canPayEvent(who(),e):orgsOf(who(),orgList()).some(o=>hasOrgPerm(who(),o,"payments")); }
// 某一筆報名的繳費、報到按鈕：有區域範圍的人只能處理範圍內的會員（同資料庫 can_pay_registration、set_attendance）
const canPayReg=(e,r)=>Boolean(e&&r)&&canPayRegistration(who(),e,r.region_id||null);
const canCheckinReg=(e,r)=>Boolean(e&&r)&&canCheckinRegistration(who(),e,r.region_id||null);
const canRosterOf=e=>canSeeEventRoster(who(),e);
// 名單頁（含繳費狀態）：只被指派「操作報到」、沒勾「看名單」的志工不開名單頁，只用報到頁
const canRosterPageOf=e=>["roster","checkin","payments","events"].some(p=>hasOrgPerm(who(),eventOrg(e),p))||Boolean(assignmentFor(who(),e.id)?.can_view_roster);
const canCheckinOf=e=>canCheckinEvent(who(),e);
// 審核報名（錄取／候補／不錄取／遞補）：那場活動單位的「名單」或「活動管理」，或被指派可看名單的志工。區域範圍已由名單本身過濾；伺服器端 set_registration_review 才是真正把關。
const canReviewReg=e=>Boolean(e)&&(hasOrgPerm(who(),eventOrg(e),"roster")||hasOrgPerm(who(),eventOrg(e),"events")||Boolean(assignmentFor(who(),e.id)?.can_view_roster));
// 代為修改報名答案：只有總管理員，或該單位有「修改報名資料(edit_reg)」權限的人（指定人員）。區域範圍由伺服器端 admin_update_registration 再把關。
const canEditReg=e=>Boolean(e)&&(isAdmin()||hasOrgPerm(who(),eventOrg(e),"edit_reg"));
// 活動名單匯出（下載成檔案）：那場活動單位的「活動名單匯出」，跟登記繳費分開（2026-11-20）
const canExportOf=e=>hasOrgPerm(who(),eventOrg(e),"export");
const canAssignOf=e=>canAssignIn(who(),eventOrg(e));
// 報名名單：雲端由 event_roster view 決定範圍；展示版用同一規則（lib.rosterForEvents）。只留這個畫面列的活動。
function roster(){
  // 2026-12-22：改用 eventsAllOrgs()（所有單位），與活動列表一致——v29 拿掉單位切換鈕後，用 visibleEvents()（只目前單位）會把別單位活動的名單整組濾成空白。每場仍各自檢查權限、雲端 event_roster view 有 RLS 把關。
  const evs=eventsAllOrgs(), ids=new Set(evs.map(e=>e.id));
  if(live) return (state.roster||[]).filter(r=>ids.has(r.event_id)).map(r=>({...r,id:r.registration_id}));
  return rosterForEvents(evs,state.registrations,state.contacts,who(),regionName);
}
// 2026-11-17：LINE 訊息、週報、匯入名冊改成可以個別開放；2026-11-20 標籤管理也可以個別開放。資料治理、使用者、待開通仍只有總管理
// 2026-11-19 起操作手冊也只給總管理（louis趙 決定）；手冊檔本身沒有個資，直接開網址仍看得到
const ADMIN_ONLY_ROUTES=["governance","users","applications","manual"];
// 這個身分能不能進這一頁（側邊選單也照這個藏起來）
function canOpen(route){
  if(ADMIN_ONLY_ROUTES.includes(route)) return isAdmin();
  if(route==="tags") return canTags();
  if(route==="sponsors") return canManageMoney(viewer());
  if(route==="weekly") return isAdmin()||hasPlatformPerm(who(),"weekly");
  if(route==="import") return isAdmin()||hasPlatformPerm(who(),"import");
  if(route==="messages") return canUseMessages(who(),orgList());
  if(route==="contacts") return canBrowseMembers(viewer());
  if(route==="checkin") return canCheckin(viewer())||eventsAllOrgs().some(canCheckinOf);
  if(route==="pending") return isAdmin()||eventsAllOrgs().some(canReviewReg);
  return true;
}
// 右上角的單位切換：只有一個單位也顯示（讓人知道自己在哪個單位）；純志工沒有單位就藏起來
function renderOrgPicker(){
  const el=$("#orgPicker"); if(!el) return;
  // 2026-12-21：移除右上角單位切換下拉——活動／課程列表改成一次顯示所有單位（每列標單位、依日期排序），不再需要切換。
  el.hidden=true; el.innerHTML="";
}
function switchOrg(id){ state.org=id; try{ localStorage.setItem("chaoren-crm-org",id); }catch{} persist(); showUser(); render(); }
// 學員看的頁面：不顯示後台選單，資料只走 LINE 身分。
const STUDENT_ROUTES=["me","myevents","checkinarea","scan","signin","activate","apply"];
// 學員前台只開放這些頁面，其他頁面一律轉到 /admin/
const PUBLIC_ROUTES=["register",...STUDENT_ROUTES];
// 對外分享的報名網址一律指向學員前台，工作人員在後台打開報名頁也一樣
const publicUrl=(hash=location.hash)=>STUDENT_HOME+hash;
// 「複製」給 LINE／FB 貼的連結：正式站用 /e/<活動 id>/ 分享頁（預覽卡片會顯示活動名稱、日期、DM）；展示版沒有分享頁，照舊用報名頁網址
const shareLink=event=>live&&config.siteUrl&&isEventId(event?.id)?shareUrl(config.siteUrl,event.id,event.share_slug):publicUrl();
function switchDemoUser(staffId){
  const s=state.staff.find(x=>x.id===staffId); if(!s)return;
  Object.assign(state,{as:s.id,role:s.role,region_id:s.region_id||null,permissions:s.permissions??null,display_name:s.display_name});
  persist(); showUser(s.display_name); render();
}
// 右上角：姓名・總管理／工作人員（有區域範圍加上區域；純志工顯示「活動志工」）
function showUser(name){
  if(name) state.display_name=name;
  const v=viewer(), label=isAdmin()?"總管理":v.role==="none"?(who().assignments.length?"活動志工":"尚未設定單位"):"工作人員";
  $("#userLabel").textContent=`${state.display_name||""}・${label}${!isAdmin()&&scopeText()?`（${scopeText()}）`:""}`;
}
function persist(){ if(!live) localStorage.setItem("chaoren-crm-demo", JSON.stringify(state)); }
// 視窗（dialog）開著時，它在瀏覽器最上層，提示放在外面會被蓋住；所以提示跟著搬進開著的視窗裡
function toast(message){ const el=$("#toast"), dlg=document.querySelector("dialog[open]"); const home=dlg||document.body; if(el.parentNode!==home) home.appendChild(el); el.textContent=message; el.classList.add("show"); setTimeout(()=>el.classList.remove("show"),2200); }
function escapeHtml(value=""){ if(value==null) return ""; return String(value).replace(/[&<>'"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"}[c])); }
function fmtDate(value){ if(!value) return ""; return new Intl.DateTimeFormat("zh-TW",{dateStyle:"medium",timeStyle:value?.includes("T")?"short":undefined}).format(new Date(value)).replace(/年(\d)月/,"年0$1月"); }
// 活動時間顯示：沒填開始時間就顯示「時間未定」（四欄選填）
const eventWhen=e=>e?.starts_at?fmtDate(e.starts_at):"時間未定";
function modal(html){ $("#modalBody").innerHTML=html; $("#modalBody").scrollTop=0; $("#modal").showModal(); }
// 點視窗外的暗色區域也能關閉（點擊目標是 dialog 本身時，代表點在 backdrop 上）。
// 但編輯／填寫類（視窗內有輸入框、下拉或表單）不因誤觸外圍而關，避免把填到一半的內容清掉；要關請按 ✕ 或「取消」。
document.getElementById("modal").addEventListener("click",event=>{ if(event.target.id==="modal"&&!$("#modalBody").querySelector("input,textarea,select,form")) closeModal(); });
function closeModal(){ $("#modal").close(); }
function route(){ return (location.hash.slice(1).split("?")[0] || (IS_ADMIN?"dashboard":"register")); }
function query(){ return new URLSearchParams(location.hash.split("?")[1] || ""); }
// 手機欄位：國碼下拉＋號碼。存檔時用 readPhone 組成國際格式（+886912345678）。
function phoneField(label,value="",{required=false,autocomplete=""}={}){
  const {code,local}=splitPhone(value||"");
  const options=COUNTRY_CODES.map(([c,text])=>`<option value="${c}" ${c===code?"selected":""}>${text}</option>`).join("")+`<option value="other" ${code==="other"?"selected":""}>其他（號碼請以 + 開頭）</option>`;
  return `<div class="field"><label>${label}${required?" *":""}</label><div class="phone-input"><select name="phone_code" aria-label="國碼">${options}</select><input name="phone" inputmode="tel" ${required?"required":""} ${autocomplete?`autocomplete="${autocomplete}"`:""} placeholder="912345678" value="${escapeHtml(local)}"></div></div>`;
}
// 2026-11-24：同一支手機只能有一位會員（資料庫 PHONE_DUPLICATE）；註冊、申請、後台新增時手機／生日／縣市必填，Email 選填（年長學員多無 Email；用 Email 當登入帳號時才要）
const PHONE_TAKEN_MSG="這支手機已經是會員了，不能重複建立。請先搜尋這支手機，確認是不是同一個人。";
const isPhoneDup=e=>/PHONE_DUPLICATE|contacts_phone_unique/.test(String(e?.message||e||""));
const phoneOwner=(phone,exceptId)=>phone&&state.contacts.find(c=>c.id!==exceptId&&!c.anonymized_at&&c.phone===phone);
function missingRequired(d,opts={}){
  if(!d.phone) return "請填寫手機";
  if(!d.birth_date) return "請填寫出生年月日";
  if(!d.residence_city) return "請選擇居住縣市";
  if(!opts.emailOptional&&!String(d.email||"").trim()) return "請填寫 Email";  // 2026-11-27 後台新增會員 Email 改選填（年長學員多無 Email）
  return "";
}
function readPhone(data){
  if(!String(data.phone||"").trim()) return {phone:null};
  const code=data.phone_code==="other"?"":data.phone_code||"886";
  const raw=String(data.phone).trim();
  if(!code&&!raw.startsWith("+")) return {error:"選「其他」時，請輸入 + 開頭的完整號碼，例如 +639171234567"};
  const phone=normalizePhone(raw,code||"886");
  return phone?{phone}:{error:code==="886"?"台灣手機請輸入 09 開頭的 10 碼":"手機號碼格式不正確，請確認國碼與號碼"};
}
// 今天的日期（本地時間 YYYY-MM-DD）；toISOString 是 UTC，台灣早上 8 點前會變成前一天
const localToday=()=>new Date().toLocaleDateString("sv-SE");
const showPhone=v=>!v?"":String(v).includes("*")?v:displayPhone(v);

// 操作手冊：檔案放在網站根目錄 /manual/（正式站與展示版一樣）；更新手冊時改這兩個檔名
// 手冊內容更新時改這個版本字串，網址會帶上它，瀏覽器才不會給舊的快取
const MANUAL_VER="20261127d";
const MANUAL_HTML=encodeURI("/manual/2026-11-15_SW-II活動CRM操作手冊.html")+"?v="+MANUAL_VER, MANUAL_PDF=encodeURI("/manual/2026-11-15_SW-II活動CRM操作手冊.pdf")+"?v="+MANUAL_VER;
// 2026-11-18：手冊依權限只顯示用得到的章節（手冊裡的 data-need 對到這裡的代號）；總管理看完整版。
// 只是讓畫面清楚，不是保密：手冊沒有個資，直接開網址仍是完整版。
function manualCaps(){
  if(isAdmin()) return null;
  const w=who(), orgs=orgList(), anyOrg=p=>orgs.some(o=>hasOrgPerm(w,o.id,p));
  const caps={events:anyOrg("events"),roster:["roster","checkin","payments","events"].some(anyOrg)||eventsAllOrgs().some(canRosterPageOf),
    pay:anyOrg("payments"),checkin:canOpen("checkin"),assign:orgs.some(o=>canAssignIn(w,o.id)),
    members:canOpen("contacts"),tags:canTags(),export:eventsAllOrgs().some(canExportOf),messages:canOpen("messages"),weekly:canOpen("weekly"),import:canOpen("import")};
  return Object.keys(caps).filter(k=>caps[k]);
}
function manualPage(){
  const caps=manualCaps(), url=caps?`${MANUAL_HTML}#can=${caps.join(",")}`:MANUAL_HTML;
  // PDF：總管理下載完整版檔案；其他人用列印存成 PDF，內容和畫面一樣只有自己用得到的章節
  const pdf=caps?`<button data-action="manual-print">下載 PDF</button>`:`<a class="button" href="${MANUAL_PDF}" download="SW-II活動CRM操作手冊.pdf">匯出 PDF</a>`;
  const sub=caps?"只列出你的權限用得到的章節。按「下載 PDF」會打開列印視窗，目的地選「另存為 PDF」。":"後台每一頁怎麼用、權限怎麼勾。每章開頭標有「適用身分」。";
  return `${pageHead("操作手冊",sub,`<a class="button secondary" href="${url}" target="_blank" rel="noopener">另開視窗／列印</a>${pdf}`)}<iframe class="manual-frame" id="manualFrame" src="${url}" title="SW-II 活動 CRM 操作手冊"></iframe>`;
}
function pageHead(title,subtitle,actions=""){ return `<section class="page-head"><div><h1>${title}</h1><p>${subtitle}</p></div><div class="actions">${actions}</div></section>`; }

async function boot(){
  $("#modeBadge").textContent=live?"已連雲端":"展示模式"; $("#modeBadge").hidden=live&&!IS_ADMIN;
  // LINE 登入回來時網址的 # 可能被丟掉，用存下來的報名頁補回來
  const draft=live&&readRegDraft();
  if(draft&&!location.hash) history.replaceState(null,"",location.pathname+location.search+draft.hash);
  if(draft&&!draft.data) clearRegDraft();
  // 從 liff.line.me/… 進來時，真正的頁面（例如 #me、#scan）放在 liff.state，要等 LIFF 初始化把網址還原後再判斷路由
  if(live && new URLSearchParams(location.search).has("liff.state")) { try { await liffReady; } catch {} }
  // 走錯邊就換邊：舊書籤（#dashboard 等）到後台；學員的「我的活動」「報到」回前台
  if(!IS_ADMIN&&!PUBLIC_ROUTES.includes(route())) return location.replace(ADMIN_HOME+location.search+location.hash);
  if(IS_ADMIN&&STUDENT_ROUTES.includes(route())) return location.replace(publicUrl());
  if(live && !IS_ADMIN){ if(route()==="register") await loadPublicEvent(); else state.role="public"; }
  else if(live && await handleAuthLink()) { /* 已切到設定密碼頁或顯示錯誤 */ }
  else if(live){
    // 後台的報名頁只給工作人員看；學員拿到這種網址，送回前台的同一個報名頁
    const hash=location.hash; await loadLiveData();
    // 已登入但不是工作人員（真的學員拿到後台報名連結）→ 送回前台同一報名頁。
    // 未登入時 loadLiveData 已把畫面導到登入頁；此時要留在後台顯示登入，不可彈去學員站，否則工作人員只要網址停在 #register 就永遠看不到後台登入（2026-12-06 加固）。
    const { data:{ session:bootSession } }=await supabase.auth.getSession();
    if(bootSession&&hash.startsWith("#register")&&!STAFF_ROLES.includes(state.role)) return location.replace(publicUrl(hash));
  }
  else {
    if(IS_ADMIN) document.querySelectorAll("[data-demo-only]").forEach(el=>el.hidden=false);
    const picker=$("#demoUser"); picker.hidden=!IS_ADMIN;
    picker.innerHTML=state.staff.filter(s=>s.active).map(s=>`<option value="${s.id}" ${s.id===state.as?"selected":""}>以「${escapeHtml(s.display_name)}」身分檢視</option>`).join("");
    showUser(state.staff.find(s=>s.id===state.as)?.display_name||"");
  }
  addEventListener("hashchange",render);
  document.addEventListener("click",onClick);
  document.addEventListener("submit",onSubmit);
  initToTop();
  render();
}

// 右下角「回到最頂端」浮動按鈕：捲到下面才出現，點一下平順捲回頂端。長名單（會員資料等）用。
function initToTop(){
  if($("#toTop")) return;
  const btn=document.createElement("button");
  btn.id="toTop"; btn.type="button"; btn.className="to-top"; btn.title="回到最頂端"; btn.setAttribute("aria-label","回到最頂端"); btn.textContent="↑";
  btn.addEventListener("click",()=>window.scrollTo({top:0,behavior:"smooth"}));
  const toggle=()=>btn.classList.toggle("show",(window.scrollY||document.documentElement.scrollTop||0)>300);
  addEventListener("scroll",()=>window.requestAnimationFrame(toggle),{passive:true});
  document.body.appendChild(btn); toggle();
}

// 邀請／重設密碼連結：Supabase 會把使用者帶回 ?flow=set-password，並在網址 # 後面附上登入憑證或錯誤。
async function handleAuthLink(){
  const search=new URLSearchParams(location.search); const hash=new URLSearchParams(location.hash.slice(1));
  const linkError=hash.get("error_description")||search.get("error_description");
  if(search.get("flow")!=="set-password"&&!linkError) return false;
  history.replaceState(null,"",location.pathname+"#set-password");
  // 總管理產生的連結只帶 token_hash：要等本人按下按鈕才兌換，避免 LINE 預覽機器人先把一次性連結用掉。
  if(search.get("th")&&["invite","recovery"].includes(search.get("type"))){ state.pendingLink={token_hash:search.get("th"),type:search.get("type")}; state.role="link-pending"; return true; }
  if(linkError){ state.authNotice="這個連結已失效或已經使用過，請總管理重新產生一次。"; return true; }
  const {data:{session}}=await supabase.auth.getSession();
  if(!session) state.authNotice="這個連結已失效或已經使用過，請總管理重新產生一次。";
  else { state.authEmail=session.user.email; state.role="setting-password"; }
  return true;
}

async function loadPublicEvent(){
  // 載入所有公開活動：連結裡的活動找不到時，至少能列出目前可報名的活動，不讓學員卡在死路
  const {data}=await supabase.from("public_events").select("*").order("starts_at");
  // 多費用方案：公開 view（資料庫還沒跑 migration 時回錯誤，就當作沒有方案）
  const plans=await supabase.from("public_fee_plans").select("*").order("sort_order");
  state={role:"public",eventsLoaded:true,region_id:null,regions:[],staff:[],events:data||[],contacts:[],registrations:[],campaigns:[],audit:[],fee_plans:plans.error?[]:plans.data||[]};
}

// 2026-12-22：分批抓到完。Supabase/PostgREST 一次最多回 1000 筆，報名數破千後
// 直接 select("*") 會被默默截斷，排在 1000 之後的活動名單整組載不進來（名單顯示空白）。
// 傳入「每次重建的查詢工廠」，用 .range() 一頁頁抓直到回傳不足一頁為止。
// 需要穩定且唯一的排序（已在呼叫端用唯一欄位當最後一個 .order()），否則跨頁可能漏抓或重複。
async function fetchAllRows(buildQuery){
  const SIZE=1000; let from=0; const rows=[];
  for(;;){
    const { data, error } = await buildQuery().range(from, from+SIZE-1);
    if(error) return { data: rows, error };
    if(data&&data.length) rows.push(...data);
    if(!data || data.length < SIZE) break;
    from += SIZE;
  }
  return { data: rows, error: null };
}

// 2026-12-31 加速（辦法2）：載入拆成「先輕後重」。
// 輕量（活動含人數、權限、標籤、費用方案等小查詢）先抓好→畫面（總覽）立刻可用；
// 笨重的名單(event_roster)、會員(contacts)、報名(registrations)、贊助在背景抓，抓完再補上重畫。
// loadLiveData 只讀、不寫，壞掉最多顯示怪、重新部署前一版即還原；heavyToken 確保只有最新一次的背景結果會套用。
let heavyLoaded = false;   // 第一次把笨重資料抓回來後變 true，之後刷新保持 true（刷新時沿用舊資料、不閃「載入中」）
let heavyToken = 0;        // 併發保護：只有最後一次背景載入的結果會套進 state
async function loadLiveData(){
  const { data:{ session } } = await supabase.auth.getSession();
  if(!session){ if(IS_ADMIN&&route()==="messages") try{ sessionStorage.setItem("afterLogin","messages"); }catch{} location.hash="login"; return; }
  // 範圍限制由資料庫負責（contacts_safe 與 RLS），前端的過濾只是第二道保險。
  // 輕量批次1（需要 session）：身分、區域、活動（含人數）、訊息、稽核、單位
  const [profile,regions,events,campaigns,audit,orgs,myOrgs,myAssign] = await Promise.all([
    // 用 * 讀：資料庫還沒加 permissions 欄位時也不會壞
    supabase.from("staff_profiles").select("*").eq("user_id",session.user.id).single(),
    supabase.from("regions").select("id,name").order("sort_order"),
    fetchAllRows(()=>supabase.from("events_with_counts").select("*").order("starts_at").order("id")),
    supabase.from("message_campaigns").select("*").order("created_at",{ascending:false}),
    supabase.from("audit_log").select("created_at,actor_id,action,target_type,target_id").order("created_at",{ascending:false}).limit(50),
    // 多單位：資料庫還沒跑 2026-11-12_multi_org.sql 時這三個會回錯誤，畫面就當作只有晁人
    supabase.from("organizations").select("id,name").order("sort_order"),
    supabase.from("org_members").select("org_id,role,permissions,region_id").eq("user_id",session.user.id),
    supabase.from("event_staff").select("event_id,can_view_roster,can_checkin,expires_at").eq("user_id",session.user.id)
  ]);
  const role=profile.data?.role;
  const pp=Array.isArray(profile.data?.platform_permissions)?profile.data.platform_permissions:[];
  // 2026-11-22：有「標籤管理」權限的工作人員也要讀標籤（原本只有總管理會讀，標籤頁顯示 0 個）
  const tagsOk = role==="admin" || pp.includes("tags");
  // 輕量批次2（依身分決定、彼此獨立→並行；原本是一個等一個，改成同時跑）：工作人員清單、點擊統計、標籤、待開通、費用方案、週報來源
  const [staff,clickStats,tags,applications,feePlans,weeklySrc] = await Promise.all([
    role==="admin" ? supabase.from("staff_profiles").select("*") : Promise.resolve({data:[]}),
    role==="admin" ? supabase.from("campaign_click_stats").select("*") : Promise.resolve({data:[]}),
    tagsOk ? supabase.from("tag_stats").select("*") : Promise.resolve({data:[]}),
    role==="admin" ? supabase.from("student_applications").select("*").eq("status","pending").order("created_at") : Promise.resolve({data:[]}),
    supabase.from("fee_plans").select("*").order("sort_order"),          // 工作人員讀得到（RLS）；還沒跑 migration 時回錯誤→當作沒方案
    (role!=="admin"&&pp.includes("weekly")) ? supabase.rpc("weekly_report_source") : Promise.resolve({data:null})
  ]);
  let savedOrg=null; try{ savedOrg=localStorage.getItem("chaoren-crm-org"); }catch{}
  const prev=state||{};  // 刷新時先保留上一份笨重資料（名單/會員/報名/贊助），背景抓好再換，避免閃空白
  state={user_id:session.user.id,platform_permissions:pp,region_ids:Array.isArray(profile.data?.region_ids)?profile.data.region_ids:[],weeklySource:weeklySrc.data||null,role:profile.data?.role||"none",org:savedOrg,orgs:orgs.error?[]:orgs.data||[],memberships:myOrgs.error?legacyMembership(profile.data):myOrgs.data||[],assignments:myAssign.error?[]:myAssign.data||[],eventsLoaded:true,region_id:profile.data?.region_id||null,permissions:profile.data?.permissions??null,display_name:profile.data?.display_name||session.user.email,regions:regions.data||[],staff:staff.data||[],clickStats:clickStats.data||[],applications:applications.data||[],tags:tags.data||[],events:events.data||[],campaigns:campaigns.data||[],fee_plans:feePlans.error?[]:feePlans.data||[],audit:(audit.data||[]).map(x=>({at:x.created_at,actor:auditActor(x.actor_id,staff.data),action:x.action,target:`${x.target_type}:${x.target_id||""}`})),contacts:prev.contacts||[],registrations:prev.registrations||[],roster:prev.roster||[],sponsorships:prev.sponsorships||[]};
  showUser(profile.data?.display_name||session.user.email);
  $("#logoutBtn").hidden=state.role==="none";
  // 笨重資料在背景抓，抓完才重畫（不擋輕量畫面）。只有最新一次（token 相符）的結果會套用。
  const token=++heavyToken, money=canManageMoney(profile.data||{});
  Promise.all([
    fetchAllRows(()=>supabase.from("contacts_safe").select("*").order("last_interaction_at",{ascending:false}).order("id")),
    fetchAllRows(()=>supabase.from("registrations").select("*").order("registered_at",{ascending:false}).order("id")),
    fetchAllRows(()=>supabase.from("event_roster").select("*").order("registration_id")),
    money ? fetchAllRows(()=>supabase.from("sponsorships").select("*").order("created_at",{ascending:false}).order("id")) : Promise.resolve({data:[]})
  ]).then(([contacts,registrations,rosterRows,sponsorships])=>{
    if(token!==heavyToken) return;  // 已有更新一次的載入，丟棄這次舊結果
    state.contacts=contacts.data||[]; state.registrations=registrations.data||[]; state.roster=rosterRows.data||[]; state.sponsorships=sponsorships.error?[]:sponsorships.data||[];
    heavyLoaded=true; render();
  }).catch(()=>{ /* 背景載入失敗：保留現有資料、不改畫面，使用者可重新整理 */ });
}

// 快速更新（2026-12-30）：報名破千後，每個動作後都整包重抓（loadLiveData：所有活動＋會員＋全部報名＋名單）要 5-10 秒。
// 單筆熱點動作（報到／繳費／審核／修改／取消）改用這個：只重抓「動到的那一筆」相關資料
// （該筆 event_roster＋registrations，加該場人數 events_with_counts、該會員 contacts_safe），畫面幾乎即時。
// 只讀、authoritative（仍以伺服器為準）；任何一個查詢出錯就不動該部分 state，畫面維持原狀、可重試或重新整理，不會改壞資料。
async function refreshOne(regId){
  if(!live||!regId) return;
  try{
    const [rr,reg]=await Promise.all([
      supabase.from("event_roster").select("*").eq("registration_id",regId).maybeSingle(),
      supabase.from("registrations").select("*").eq("id",regId).maybeSingle()
    ]);
    if(!rr.error){ const a=state.roster=state.roster||[]; const i=a.findIndex(x=>x.registration_id===regId);
      if(rr.data){ i>=0?a[i]=rr.data:a.push(rr.data); } else if(i>=0) a.splice(i,1); }
    if(!reg.error){ const a=state.registrations=state.registrations||[]; const i=a.findIndex(x=>x.id===regId);
      if(reg.data){ i>=0?a[i]=reg.data:a.push(reg.data); } else if(i>=0) a.splice(i,1); }
    const evId=reg.data?.event_id||rr.data?.event_id, cId=reg.data?.contact_id||rr.data?.contact_id;
    await Promise.all([
      evId&&supabase.from("events_with_counts").select("*").eq("id",evId).maybeSingle().then(({data,error})=>{ if(!error&&data){ const i=(state.events||[]).findIndex(e=>e.id===evId); if(i>=0) state.events[i]=data; } }),
      cId&&supabase.from("contacts_safe").select("*").eq("id",cId).maybeSingle().then(({data,error})=>{ if(!error&&data){ const i=(state.contacts||[]).findIndex(c=>c.id===cId); if(i>=0) state.contacts[i]=data; } })
    ].filter(Boolean));
  }catch(e){ /* 失敗就不動 state；維持原狀，使用者可重試或重新整理 */ }
}

// 資料庫還沒升級成多單位時：照舊版角色當作晁人的成員，畫面和以前一樣
function legacyMembership(p){
  if(!p||p.role==="admin"||!ORG_ROLE_PERMS[p.role]) return [];
  return [{org_id:"chaoren",role:p.role,permissions:Array.isArray(p.permissions)?p.permissions.filter(x=>x!=="sponsors"):null,region_id:p.region_id||null}];
}
// ───── 新年裝飾（農曆春節・丁未羊年）：只動這一段，好拆；不改 styles.css ─────
// 顯示窗：到 2027-02-22（元宵後）自動消失；使用者可按 ✕ 關掉（記在本機）。只出現在後台桌面與學員報名頁。
const NY_KEY="ny2027_hide";
const NY_UNTIL=new Date("2027-02-22T23:59:59+08:00");
function nyActive(){ try{ if(localStorage.getItem(NY_KEY)) return false; }catch{} return new Date()<=NY_UNTIL; }
function nyStyleOnce(){
  if(document.getElementById("ny-style")) return;
  const css=`
.ny-banner{position:relative;margin:0 0 20px;padding:16px 46px 16px 20px;border-radius:14px;
  background:linear-gradient(135deg,#b3122a 0%,#8c0f22 55%,#7a0c1d 100%);
  color:#fff6e6;box-shadow:0 10px 30px rgba(140,15,34,.28);border:1px solid #e8c877;overflow:hidden;
  animation:ny-in .5s ease both}
.ny-banner::before{content:"";position:absolute;inset:0;pointer-events:none;background:
  radial-gradient(circle at 12% 30%,rgba(232,200,119,.22),transparent 40%),
  radial-gradient(circle at 88% 70%,rgba(232,200,119,.18),transparent 42%)}
.ny-row{display:flex;align-items:center;gap:14px;position:relative;z-index:1;flex-wrap:wrap}
.ny-lanterns{font-size:30px;line-height:1;filter:drop-shadow(0 2px 3px rgba(0,0,0,.3));
  transform-origin:top center;animation:ny-sway 3.2s ease-in-out infinite}
.ny-text{flex:1;min-width:200px}
.ny-title{font-family:"Noto Serif TC",serif;font-size:21px;font-weight:800;letter-spacing:2px;color:#ffe9b0;margin:0}
.ny-sub{margin:3px 0 0;font-size:13px;color:#ffe9c2;opacity:.92}
.ny-close{position:absolute;top:8px;right:10px;z-index:2;background:rgba(255,255,255,.14);color:#fff;
  border:0;border-radius:999px;width:28px;height:28px;font-size:16px;line-height:1;padding:0;cursor:pointer}
.ny-close:hover{background:rgba(255,255,255,.28)}
@keyframes ny-in{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
@keyframes ny-sway{0%,100%{transform:rotate(-6deg)}50%{transform:rotate(6deg)}}
@media(max-width:820px){.ny-title{font-size:18px}.ny-lanterns{font-size:24px}}
@media(prefers-reduced-motion:reduce){.ny-lanterns,.ny-banner{animation:none}}`;
  const st=document.createElement("style"); st.id="ny-style"; st.textContent=css; document.head.appendChild(st);
}
function nyBanner(){
  return `<div class="ny-banner" role="note" aria-label="新年祝福">
    <button type="button" class="ny-close" data-action="ny-hide" aria-label="關閉新年祝福">✕</button>
    <div class="ny-row">
      <span class="ny-lanterns" aria-hidden="true">🏮🧧🏮</span>
      <div class="ny-text">
        <p class="ny-title">恭賀新禧・丁未羊年 🐏</p>
        <p class="ny-sub">晁人文鼎協會　敬祝　平安喜樂・萬事如意</p>
      </div>
    </div>
  </div>`;
}

function render(){
  const name=route();
  if(!IS_ADMIN&&!PUBLIC_ROUTES.includes(name)){ location.replace(ADMIN_HOME+location.hash); return; }
  if(IS_ADMIN&&(STUDENT_ROUTES.includes(name)||live&&name==="register"&&!STAFF_ROLES.includes(state.role))){ location.replace(publicUrl()); return; }
  if(state.role!=="public"&&!canOpen(name)){ location.hash="dashboard"; return; }
  // 雲端模式未登入（或帳號未開通）：只能看登入頁與學員頁，後台選單整個藏起來。
  // 未登入、設定密碼中、或是學員（public）：都不顯示工作人員選單；學員前台永遠不顯示
  const signedOut=!IS_ADMIN||live&&["none","setting-password","link-pending","public"].includes(state.role);
  if(signedOut&&!["login","register","set-password",...STUDENT_ROUTES].includes(name)){ if(IS_ADMIN&&name==="messages") try{ sessionStorage.setItem("afterLogin","messages"); }catch{} location.hash="login"; return; }
  document.body.classList.toggle("signed-out",signedOut);
  // 自訂代稱連結：/e/<代稱>/ 會先帶到 #register?event=<代稱>。這裡把代稱換成真正的活動 id，
  // 之後的報名、會員檢查都用 id（和正式分享頁的轉址一致，避免 checkRegisterMember 拿到代稱打 API）。
  if(name==="register"){ const w=query().get("event");
    if(w&&!state.events.some(e=>e.id===w)){ const m=findEventByKey(state.events,w);
      if(m){ const p=query(); p.set("event",m.id); history.replaceState(null,"","#register?"+p.toString()); } } }
  document.body.classList.toggle("auth-screen",name==="login");  // 登入頁全螢幕（藏 topbar／sidebar）
  renderOrgPicker();
  document.body.classList.toggle("student-view",STUDENT_ROUTES.includes(name));
  const appLink=document.querySelector('.sidebar a[data-route="applications"]'); if(appLink) appLink.textContent=`待開通${(state.applications||[]).length?`（${state.applications.length}）`:""}`;
  const pendLink=document.querySelector('.sidebar a[data-route="pending"]'); if(pendLink){ let pc=0; try{ pc=canOpen("pending")?pendingNow().count:0; }catch{} pendLink.textContent=`待處理${pc?`（${pc}）`:""}`; }
  document.querySelectorAll(".sidebar a").forEach(a=>{ a.classList.toggle("active",a.dataset.route===name); if(!a.hasAttribute("data-demo-only"))a.hidden=!canOpen(a.dataset.route); });
  document.querySelectorAll(".tabbar a").forEach(a=>a.classList.toggle("on",a.getAttribute("href")==="#"+name));  // 學員前台底部三入口高亮
  document.body.classList.remove("booting");  // 選單已依身分藏好，才顯示出來（見 styles.css 的 body.booting）
  // 學員從個人頁點「報名」進來時，報名頁還沒載入過活動資料：先去雲端抓再畫
  // 左上角：學員前台回活動清單，後台回總覽
  $(".brand").setAttribute("href",IS_ADMIN?"#dashboard":"#register");
  // 學員前台右上角的「回首頁」：已經在活動清單就不顯示
  if($("#homeBtn")) $("#homeBtn").hidden=name==="register"&&!query().get("event");
  // 工作人員已有完整活動資料，不能被公開活動資料蓋掉
  if(live&&name==="register"&&!state.eventsLoaded&&!STAFF_ROLES.includes(state.role)){ $("#app").innerHTML="<div class='empty'>載入活動中…</div>"; loadPublicEvent().then(render); return; }
  const views={dashboard,events,courses,roster:rosterPage,pending:pendingPage,contacts,tags:tagsPage,checkin,messages,governance,users,register,login,me,"myevents":me,checkinarea:checkinArea,scan,import:importPage,sponsors,weekly,"set-password":setPassword,signin,activate,apply,applications,manual:manualPage};
  $("#app").innerHTML=(views[name]||dashboard)();
  if(nyActive()&&(name==="dashboard"||name==="register")){ nyStyleOnce(); $("#app").insertAdjacentHTML("afterbegin",nyBanner()); }
  if(name==="me"||name==="myevents")loadMe();
  if(name==="checkinarea")loadCheckinArea();
  if(name==="roster"){ filterRoster(); const k=kindOf(state.events.find(e=>e.id===query().get("event"))); document.querySelector(`.sidebar a[data-route="${KIND_ROUTES[k]}"]`)?.classList.add("active"); }
  if(name==="tags")filterTagRows();
  if(name==="users")loadStaffList();
  if(name==="scan")runScan();
  if(name==="activate")loadActivate();
  if(name==="register"&&$(".reg-form")) refreshConditional(document);
  if(name==="register"){ const id=query().get("event")||(live||!IS_ADMIN?"":state.events[0]?.id); if(id&&$("#regAction")&&regMember?.eventId!==id) checkRegisterMember(id); }
  if(name==="register"&&window.qrcode&&$("#qr")){ const code=window.qrcode(0,"M");code.addData(publicUrl());code.make();$("#qr").innerHTML=code.createSvgTag(4,0); }
  initCarousels();
  $("#app").focus();
}

function dashboard(){
  const regs=roster();
  const s=dashboardStats(visibleEvents(),regs,myContacts());
  const next=visibleEvents().filter(e=>new Date(e.starts_at)>new Date()).sort((a,b)=>new Date(a.starts_at)-new Date(b.starts_at))[0];
  const v=viewer(), unit=curOrg()?`【${escapeHtml(orgName(curOrg()))}】`:"";
  const scopeNote=isAdmin()?`${unit}把活動、參加者與後續關懷放在同一個地方。右上角可以切換單位。`
    :v.role==="member"?`${unit}依你在本單位勾選的功能顯示${scopeText()?`；名單、報到、繳費與會員資料只限${escapeHtml(scopeText())}`:""}。報名名單只顯示姓名、區域與手機後三碼${phoneOk()?"（你有完整手機權限，會看到完整手機）":""}。`
    :"你被指派協助下列活動（指派到期後自動收回）。";
  const unassigned=isAdmin()?state.contacts.filter(c=>!c.region_id&&!c.anonymized_at).length:0;
  return `${pageHead("營運總覽",scopeNote)}
  <section class="stats">
    <div class="stat"><span>活動數</span><strong>${s.events}</strong></div><div class="stat"><span>有效報名</span><strong>${s.registrations}</strong></div>
    <div class="stat"><span>出席率</span><strong>${s.attendanceRate}%</strong></div><div class="stat"><span>取消率</span><strong>${s.cancellationRate}%</strong></div>${canBrowseMembers(viewer())?`<div class="stat"><span>會員</span><strong>${s.contacts}</strong></div>`:""}
  </section>
  <section class="grid"><article class="card"><h2>下一場活動</h2>${next?`<h3>${escapeHtml(eventLabel(next))}</h3><p>${eventWhen(next)}${next.location?`・${escapeHtml(next.location)}`:""}</p><div class="kpi-line"><span>報名</span><strong>${next.registration_count}/${next.capacity??"不限"}</strong></div><div class="actions">${canOpen("checkin")?`<a class="button" href="#checkin?event=${next.id}">開啟報到</a>`:""}<a class="button secondary" href="#register?event=${next.id}">查看報名頁</a></div>`:"<p class='muted'>目前沒有未來活動。</p>"}</article>
  <article class="card"><h2>需要注意</h2><div class="kpi-line"><span>待繳費</span><strong>${regs.filter(r=>r.payment_status==="pending"&&!r.cancelled_at&&!isFreeEvent(state.events.find(e=>e.id===r.event_id))&&(!r.review_status||r.review_status==="accepted")).length}</strong></div>${isAdmin()?`<div class="kpi-line"><span><a href="#applications">待開通學員</a></span><strong>${(state.applications||[]).length}</strong></div><div class="kpi-line"><span>訊息草稿</span><strong>${state.campaigns.filter(c=>c.status==="draft").length}</strong></div><div class="kpi-line"><span>尚未分區的會員</span><strong>${unassigned}</strong></div>`:""}${pendingCampaigns().length||isAdmin()||hasPlatformPerm(who(),"msg_approve")?`<div class="kpi-line"><span><a href="#messages">待審核 LINE 訊息</a></span><strong>${pendingCampaigns().length}</strong></div>`:""}${canBrowseMembers(viewer())?`<div class="kpi-line"><span>無法 LINE 聯絡</span><strong>${myContacts().filter(c=>!campaignEligible(c)).length}</strong></div>`:""}</article></section>`;
}

// 活動與課程共用同一套（場次、報名、名單、報到、繳費都一樣），只差 kind 與顯示的字
const KIND_LABELS={event:"免費活動",course:"付費課程"};
const kindOf=e=>e?.kind==="course"?"course":"event";
// ───── 週報（只有總管理）：2026-11-15 起不做營收分析，金額改由會計的繳費程式處理 ─────
const ymd=d=>d.toLocaleDateString("sv-SE");
// 預設看上一個完整的週（和 MAAC 週報一樣）；本週可以按「本週累計」看
// 非總管理的週報權限：雲端讀 weekly_report_source（三個單位合計、只有統計欄位）
function weeklySource(){
  const s=live&&!isAdmin()?state.weeklySource:null;
  if(!s) return {contacts:state.contacts,registrations:state.registrations,events:state.events,campaigns:state.campaigns,clickStats:clickStats()};
  return {contacts:(s.contacts||[]).map(c=>({...c,tags:Array(Number(c.tag_count)||0).fill("")})),registrations:s.registrations||[],events:s.events||[],campaigns:s.campaigns||[],clickStats:s.clickStats||[]};
}
function weeklyData(){ const w=query().get("w"); const start=weekStart(w?new Date(`${w}T00:00:00`):new Date(Date.now()-7*864e5)); return {start,r:weeklyReport(weeklySource(),start)}; }
function weekly(){
  const {start,r}=weeklyData(), c=r.current, d=r.diff;
  const shift=n=>{ const x=new Date(start); x.setDate(x.getDate()+n*7); return `#weekly?w=${ymd(x)}`; };
  const isThisWeek=ymd(start)===ymd(weekStart());
  const sign=n=>n>0?`+${n.toLocaleString()}`:n.toLocaleString();
  const stat=(label,value,delta,unit="")=>`<div class="stat"><span>${label}</span><strong>${value}${unit?`<small class="muted"> ${unit}</small>`:""}</strong>${delta===undefined?"":`<small class="${delta<0?"down":delta>0?"up":"muted"}">與上週相比 ${sign(delta)}</small>`}</div>`;
  const best=(label,b,fmt)=>`<div class="kpi-line"><span>${label}</span><strong>${b?fmt(b):"—"}</strong></div>`;
  return `${pageHead("成效週報",`${ymd(r.from)} ～ ${ymd(r.to)}${isThisWeek?"（本週，還在累計中）":""}`,`<a class="button secondary" href="${shift(-1)}">← 上一週</a>${isThisWeek?"":`<a class="button secondary" href="${shift(1)}">${ymd(new Date(start.getTime()+7*864e5))===ymd(weekStart())?"本週累計 →":"下一週 →"}</a>`}<button class="secondary" data-action="export-weekly">匯出 CSV</button><button data-action="copy-weekly">複製文字摘要</button>`)}
  <h2>本週概覽 👀</h2><section class="stats week-stats">${stat("本週新會員",c.newMembers,d.newMembers)}${stat("累積有效會員",r.activeMembers.toLocaleString())}${stat("標籤覆蓋率",r.tagCoverage,undefined,"%")}${stat("可收 LINE 推播",r.lineReachable,undefined,"位")}</section>
  <h2>活動與課程 📅</h2><section class="stats week-stats">${stat("新報名",c.registrations,d.registrations)}${stat("取消報名",c.cancellations,d.cancellations)}${stat("報到人次",c.checkins,d.checkins)}${stat("舉辦場次",c.sessionsHeld,d.sessionsHeld)}${stat("出席率（本週場次）",c.attendanceRate,d.attendanceRate,"%")}</section>
  <h2>LINE 推播 💬</h2><section class="stats week-stats">${stat("送出推播專案",c.campaigns,d.campaigns)}${stat("推播送達則數",c.pushMessages,d.pushMessages)}${stat("官方帳號群發",c.broadcasts,d.broadcasts,"次")}</section>
  <h2>推播成效 📈</h2><section class="stats week-stats">${stat("連結點擊",c.clicks,d.clicks,"次")}${stat("點擊率 CTR",c.ctr,d.ctr,"%")}${stat("訂單數（推播帶來的報名）",c.orders,d.orders)}</section>
  <p class="muted">群發沒有送達人數，不算點擊率。</p>
  ${r.campaigns.length?`<div class="table-wrap"><table><thead><tr><th>推播</th><th>送達</th><th>點擊（不重複）</th><th>CTR</th><th>訂單</th></tr></thead><tbody>${r.campaigns.map(x=>`<tr><td>${escapeHtml(x.name)}${x.broadcast?` <span class="pill off">群發</span>`:""}<br><small class="muted">${x.sent_at?fmtDate(x.sent_at):""}</small></td><td>${x.broadcast?"—":x.delivered}</td><td>${x.clicks}（${x.uniqueClicks}）</td><td>${x.ctr==null?"—":x.ctr+"%"}</td><td>${x.orders}</td></tr>`).join("")}</tbody></table></div>`:`<p class="muted">這週沒有送出推播。</p>`}
  <h2>本週最佳表現 🏆</h2><article class="card">${best("報名最多",r.best.event,b=>`${escapeHtml(b.name)}・${b.count} 人`)}${best("出席率最高的場次",r.best.attendance,b=>`${escapeHtml(b.name)}・${b.rate}%（${b.count} 人報名）`)}${best("送達最多的推播",r.best.campaign,b=>`${escapeHtml(b.name)}・${b.count} 則`)}${best("最佳訂單數推播",r.best.orders,b=>`${escapeHtml(b.name)}・${b.orders} 筆`)}${best("最佳 CTR 推播",r.best.ctr,b=>`${escapeHtml(b.name)}・${b.ctr}%`)}</article>
  <p class="muted" style="margin-top:14px">一週從週一 00:00 算到週日 23:59。推播成效看這週送出的推播，點擊與訂單會持續累計（訊息裡的網址發送時自動換成追蹤短網址，報名連結會記下是哪則推播帶來的）；標籤覆蓋率、可收推播是目前的數字。</p>`;
}
function exportWeekly(){
  const {r}=weeklyData(), c=r.current, p=r.previous;
  const rows=[["概覽","本週新會員","newMembers"],["活動與課程","新報名","registrations"],["活動與課程","取消報名","cancellations"],["活動與課程","報到人次","checkins"],["活動與課程","舉辦場次","sessionsHeld"],["活動與課程","出席率（%）","attendanceRate"],["LINE 推播","送出推播專案","campaigns"],["LINE 推播","推播送達則數","pushMessages"],["LINE 推播","官方帳號群發","broadcasts"],["推播成效","連結點擊","clicks"],["推播成效","點擊率 CTR（%）","ctr"],["推播成效","訂單數","orders"]]
    .map(([g,label,k])=>({group:g,label,cur:c[k],prev:p[k],diff:Math.round((c[k]-p[k])*100)/100}));
  rows.splice(1,0,{group:"概覽",label:"累積有效會員",cur:r.activeMembers},{group:"概覽",label:"標籤覆蓋率（%）",cur:r.tagCoverage},{group:"概覽",label:"可收 LINE 推播",cur:r.lineReachable});
  const summary=rowsToCsv(rows,[["區塊","group"],["項目","label"],["本週","cur"],["上週","prev"],["與上週相比","diff"]]);
  const detail=rowsToCsv(r.campaigns.map(x=>({...x,type:x.broadcast?"群發":"推播",sent_at:x.sent_at?fmtDate(x.sent_at):"",ctr:x.ctr??"",delivered:x.broadcast?"":x.delivered})),[["推播","name"],["類型","type"],["送出時間","sent_at"],["送達","delivered"],["點擊","clicks"],["不重複點擊","uniqueClicks"],["CTR（%）","ctr"],["訂單","orders"]]);
  download(`成效週報_${ymd(r.from)}_${ymd(r.to)}.csv`,`成效週報 ${ymd(r.from)} ～ ${ymd(r.to)}\r\n${summary}\r\n\r\n推播明細\r\n${detail}`,"text/csv;charset=utf-8");
}
function copyWeekly(){
  const {r}=weeklyData(), c=r.current, d=r.diff, s=n=>n>0?`+${n}`:`${n}`;
  const text=[`SW-II 成效週報 ${ymd(r.from)} ～ ${ymd(r.to)}`,
    `【概覽】新會員 ${c.newMembers}（${s(d.newMembers)}）・累積有效會員 ${r.activeMembers}・標籤覆蓋率 ${r.tagCoverage}%`,
    `【活動與課程】新報名 ${c.registrations}（${s(d.registrations)}）・報到 ${c.checkins}（${s(d.checkins)}）・舉辦 ${c.sessionsHeld} 場・出席率 ${c.attendanceRate}%`,
    `【LINE 推播】專案 ${c.campaigns}・送達 ${c.pushMessages} 則・群發 ${c.broadcasts} 次`,
    `【推播成效】點擊 ${c.clicks}・CTR ${c.ctr}%・訂單 ${c.orders}`,
    ...(r.best.event?[`【報名最多】${r.best.event.name}（${r.best.event.count} 人）`]:[])].join("\n");
  navigator.clipboard.writeText(text).then(()=>toast("已複製，可以貼到 LINE 群組"),()=>{ modal(`<h2>週報摘要</h2><textarea style="width:100%;min-height:200px">${escapeHtml(text)}</textarea>`); });
}
// 活動管理（#events）和課程管理（#courses）分兩頁，各自只列、只建立自己這一類
const KIND_ROUTES={event:"events",course:"courses"};
const events=()=>eventsPage("event"), courses=()=>eventsPage("course");
function eventsPage(kind){
  if(kind==="event"&&query().get("kind")==="course"){ location.replace("#courses"); return ""; } // 舊書籤 #events?kind=course
  const K=KIND_LABELS[kind], home=KIND_ROUTES[kind], showEnded=query().get("ended")==="1";
  // 預設隱藏「已結束」活動讓列表清爽；上方一行可一鍵展開（已結束仍可查名單，只是收起來）
  const all=eventsAllOrgs().filter(e=>kindOf(e)===kind);
  const endedCount=all.filter(e=>eventState(e)==="已結束").length;
  const list=showEnded?all:all.filter(e=>eventState(e)!=="已結束");
  // 2026-12-21：依活動日期排序（早到晚）；沒有日期（時間未定）排最後
  list.sort((a,b)=>{ const ta=a.starts_at?new Date(a.starts_at).getTime():Infinity, tb=b.starts_at?new Date(b.starts_at).getTime():Infinity; return ta-tb; });
  const ops=e=>[canRosterPageOf(e)&&`<a href="#roster?event=${e.id}">名單</a>`,canCheckinOf(e)&&`<a href="#checkin?event=${e.id}">報到</a>`,
    canAssignOf(e)&&`<a href="#${home}" data-action="assign-staff" data-id="${e.id}">志工</a>`,
    canEvents(e)&&`<a href="#${home}" data-action="edit-event" data-id="${e.id}">編輯</a>`,isAdmin()&&`<a href="#${home}" class="danger-link" data-action="delete-event" data-id="${e.id}">刪除</a>`].filter(Boolean).join("　")||`<span class="muted">—</span>`;
  const create=`${all.some(canExportOf)?`<button class="secondary" data-action="export-pick" data-kind="${kind}">匯出</button>`:""}${canEvents()?`<button data-action="edit-event" data-kind="${kind}">＋ 建立${K}</button>`:""}`;
  const endedToggle=endedCount?`<p class="muted" style="margin:0 0 10px">${showEnded?`顯示全部（含 <strong>${endedCount}</strong> 場已結束）　<a href="#${home}">只看進行中</a>`:`已隱藏 <strong>${endedCount}</strong> 場已結束　<a href="#${home}?ended=1">顯示已結束</a>`}</p>`:"";
  return `${pageHead(`${K}管理`,`建立${K}、查看報名進度並取得公開連結。`,create)}${endedToggle}<div class="table-wrap"><table><thead><tr><th>單位</th><th>${K}</th><th>日期</th><th>地點</th><th>報名</th><th>狀態</th><th>操作</th></tr></thead><tbody>${list.map(e=>`<tr><td><span class="pill">${escapeHtml(orgName(eventOrg(e)))}</span></td><td><a href="#register?event=${e.id}" title="打開報名頁"><strong>${escapeHtml(eventLabel(e))}</strong></a>${e.unlisted?`<span class="pill off">🔒不公開</span>`:""}${e.hide_sessions?`<span class="pill off">隱藏場次</span>`:""}${e.checkin_enabled?`<span class="pill">🪧報到專區</span>`:""}</td><td>${eventWhen(e)}</td><td>${escapeHtml(e.location||"")}</td><td>${e.registration_count}/${e.capacity??"不限"}</td><td><span class="pill">${eventState(e)}</span></td><td>${ops(e)}</td></tr>`).join("")||`<tr><td colspan="7" class="empty">${endedCount&&!showEnded?"目前沒有進行中的活動（已結束的已收起，可按上方「顯示已結束」）":`還沒有${K}`}</td></tr>`}</tbody></table></div>`;
}

// only：只列這些區域（有區域範圍的人新增／編輯會員時，區域只能選範圍內的）
function regionOptions(selected,{withAll=false,withNone=false,only=null}={}){
  return `${withAll?`<option value="">全部區域</option>`:""}${withNone?`<option value="">未分區</option>`:""}${(state.regions||[]).filter(r=>!only||only.includes(r.id)).map(r=>`<option value="${r.id}" ${r.id===selected?"selected":""}>${escapeHtml(r.name)}</option>`).join("")}`;
}

function contacts(){
  if(live&&!heavyLoaded) return `${pageHead("會員資料","")}<div class="empty">資料載入中…</div>`;
  // 2026-11-20：會員資料看全平台「會員資料查看」；有區域範圍的人只看範圍內（myContacts 已篩），區域下拉也只列範圍內
  const scope=regionScopeOf(who()), filter=query().get("region")||"", sortKey=CONTACT_SORTS.some(([k])=>k===query().get("sort"))?query().get("sort"):"member_no";
  const base=myContacts().filter(c=>!c.anonymized_at&&(!filter||(filter==="none"?!c.region_id:c.region_id===filter)));
  const rows=sortContacts(base.map(c=>{ const vc=visibleContact(c,fullPii()?"admin":viewer().role,{phone:phoneOk()}); return {...vc,age:vc.birth_date?(c.age??ageFrom(c.birth_date)):null}; }),sortKey);
  const sortMenu=`<select id="contactSort" aria-label="排序方式">${CONTACT_SORTS.map(([k,l])=>`<option value="${k}" ${k===sortKey?"selected":""}>排序：${l}</option>`).join("")}</select>`;
  const actions=`${canManageMembers()?`<button data-action="edit-contact">＋ 新增會員</button><a class="button secondary" href="#import">匯入 Excel</a>`:""}${isAdmin()?`<button class="secondary" data-action="export-contacts">匯出 CSV</button>`:""}`;
  const subtitle=isAdmin()?"總管理看得到全部會員；身分證只顯示遮罩，需要時另按「查看」。"
    :`三個單位共用同一份會員名冊${scope.length?`；你只看得到${escapeHtml(scopeText())}的會員`:""}。${fullPii()?"你有完整個資權限。":`${phoneOk()?"手機完整顯示；":"手機、"}Email、地址與身分證會遮罩，生日只顯示月日。`}`;
  const regionFilter=scope.length===1?"":`<select id="regionFilter" aria-label="依區域篩選"><option value="">全部區域</option>${(state.regions||[]).filter(r=>!scope.length||scope.includes(r.id)).map(r=>`<option value="${r.id}" ${r.id===filter?"selected":""}>${escapeHtml(r.name)}</option>`).join("")}${scope.length?"":`<option value="none" ${filter==="none"?"selected":""}>未分區</option>`}</select>`;
  return `${pageHead("會員資料",subtitle,actions)}<div class="toolbar"><input class="search" id="contactSearch" placeholder="搜尋會員編號、姓名、手機、LINE 名稱或標籤" aria-label="搜尋會員">${regionFilter}${sortMenu}</div><p class="muted">共 ${rows.length} 位</p><div class="table-wrap freeze-head"><table><thead><tr><th>編號</th><th>會員</th><th>性別／年齡</th><th>區域</th><th>手機</th><th>標籤</th><th>LINE</th><th>接收訊息</th></tr></thead><tbody id="contactRows">${contactRows(rows)||`<tr><td colspan="8" class="empty">沒有符合的會員</td></tr>`}</tbody></table></div>`;
}
// 從舊系統匯入的會員常有幾十個標籤：清單只顯示前 3 個，其餘在詳細頁展開。
function tagPills(tags=[],limit=3){ const shown=tags.slice(0,limit).map(t=>`<span class="pill">${escapeHtml(t)}</span>`).join(" "); return tags.length>limit?`${shown} <span class="pill off">＋${tags.length-limit}</span>`:shown; }
// 活動名單：分「已報到」「已報名、未報到」「已取消」三區；範圍和報到頁一樣（區負責人只看自己區域）
// 匯出某場活動的報名名單（CSV，Excel 可直接開）：總管理看得到完整手機與 Email，其他人照權限只有末三碼
// 報名的繳費狀態（payment_status：pending 未繳、paid 已繳、installment 分期繳費、free 免費、refunded 已退款）
// 分期繳費和已繳費同樣算「已繳」（課程已繳費標籤、名單已繳人數），見 lib.js isPaidStatus
const PAY_LABELS={pending:"未繳費",paid:"已繳費",installment:"分期繳費",free:"免費",refunded:"已退款"};
const payLabel=r=>`<span class="pill${isPaidStatus(r.payment_status)||r.payment_status==="free"?"":" warn"}">${PAY_LABELS[r.payment_status]||"未繳費"}</span>${Number(r.installments)>=2?`<span class="pill" style="margin-left:4px" title="學員報名時選的分期期數，實際繳費由工作人員確認">學員想分 ${Math.floor(Number(r.installments))} 期</span>`:""}`;
// 名單裡按「繳費」：只選繳費狀態（2026-11-15 起不再記錄金額、繳費日期、收據／發票編號），儲存後回到名單（不提供一鍵切換，避免誤按）
function regPayForm(regId,eventId){
  const r=roster().find(x=>(x.registration_id||x.id)===regId); if(!r||!canPayReg(state.events.find(e=>e.id===r.event_id),r)) return;
  const opt=(v,t)=>`<label><input type="radio" name="payment_status" value="${v}" ${(r.payment_status||"pending")===v?"checked":""}> ${t}</label>`;
  modal(`<h2>繳費紀錄</h2><p>${escapeHtml(r.name)} ${escapeHtml(r.member_no||"")}</p><form id="regPayForm"><input type="hidden" name="reg_id" value="${regId}"><input type="hidden" name="event_id" value="${eventId}"><div class="form-grid">
    <div class="field full"><label>繳費狀態</label><div class="actions">${opt("pending","未繳費")}${opt("paid","已繳費")}${opt("installment","分期繳費")}${opt("free","免費")}${opt("refunded","已退款")}</div></div>
    <button class="field full">儲存</button></div></form>`);
}
async function saveRegPay(data){
  const status=PAY_LABELS[data.payment_status]?data.payment_status:"pending";
  // 2026-11-15 起只記繳費狀態：金額、繳費日期、收據傳空值，資料庫的 set_registration_payment 遇到空值會保留原本的舊資料（不清掉）
  const patch={payment_status:status};
  // 雲端走 set_registration_payment，會計也能用（會計沒有改報名其他欄位的權限）
  if(live){ const {error}=await supabase.rpc("set_registration_payment",{p_registration_id:data.reg_id,p_status:patch.payment_status,p_amount:null,p_paid_at:null,p_receipt_no:null}); if(error) return toast("儲存失敗："+(error.message.includes("FORBIDDEN")?"你沒有登記繳費的權限":error.message)); await refreshOne(data.reg_id); }
  else { const r=state.registrations.find(x=>x.id===data.reg_id); if(r){ Object.assign(r,patch); syncFeeDemo(r); tagPaidCourseDemo(r); } }
  audit("更新報名繳費",PAY_LABELS[status]); persist(); closeModal(); render(); toast("已儲存繳費紀錄");
}
// ───── 審核報名（B08-09）：錄取／候補／不錄取／遞補＋內部備註＋批次 ─────
const REVIEW_ACTION_LABEL={accepted:"錄取",waitlisted:"候補",rejected:"不錄取"};
function regReviewForm(regId,eventId,status){
  if(!REVIEW_ACTION_LABEL[status]) return;
  const r=roster().find(x=>(x.registration_id||x.id)===regId), e=state.events.find(ev=>ev.id===eventId);
  if(!r||!e||!canReviewReg(e)) return toast("沒有權限");
  const act=status==="accepted"&&r.review_status==="waitlisted"?"遞補錄取":REVIEW_ACTION_LABEL[status];
  modal(`<h2>${act}</h2><p>${escapeHtml(r.name)} ${escapeHtml(r.member_no||"")}</p><form id="reviewForm"><input type="hidden" name="reg_id" value="${escapeHtml(regId)}"><input type="hidden" name="event_id" value="${escapeHtml(eventId)}"><input type="hidden" name="status" value="${escapeHtml(status)}"><div class="form-grid">
    <div class="field full"><label>內部備註（選填，只有工作人員看得到）</label><textarea name="note" maxlength="500">${escapeHtml(r.review_note||"")}</textarea></div>
    <button class="field full">確認${act}</button></div></form>`);
}
// 套用一筆審核；回傳錯誤字串或 null。不重新載入、不 persist、不 toast（由呼叫者統一處理，批次才不會洗版）。
async function applyReview(regId,eventId,status,note){
  const e=state.events.find(ev=>ev.id===eventId); if(!e||!canReviewReg(e)) return "沒有權限";
  if(!REVIEW_ACTION_LABEL[status]) return "狀態不正確";
  if(live){
    const {error}=await supabase.rpc("set_registration_review",{p_registration_id:regId,p_status:status,p_note:note==null?null:note});
    if(error){ const m=error.message||""; return m.includes("FORBIDDEN")?"你沒有審核這場名單的權限":m.includes("EVENT_FULL")?"正式名額已滿，請先遞補或調整名額":m.includes("FEE_PLAN_FULL")?"這個費用方案名額已滿":("儲存失敗："+m); }
    return null;
  }
  const err=demoReview(regId,status); if(err) return err;
  const r=state.registrations.find(x=>x.id===regId);
  if(r&&note!=null) r.review_note=(note&&note.trim())?note.trim().slice(0,500):null;
  return null;
}
// 展示版模擬 set_registration_review 的名額防呆（錄取／遞補時再驗活動名額與方案名額）
function demoReview(regId,status){
  const r=state.registrations.find(x=>x.id===regId); if(!r) return "找不到這筆報名";
  if(status==="accepted"&&!r.cancelled_at&&["pending","waitlisted","rejected"].includes(r.review_status)){
    const occupied=x=>!x.cancelled_at&&(x.review_status==null||x.review_status==="accepted");
    const occ=state.registrations.filter(x=>x.event_id===r.event_id&&occupied(x)).length;
    const e=state.events.find(ev=>ev.id===r.event_id);
    if(e&&occ>=e.capacity) return "正式名額已滿，請先遞補或調整名額";
    if(r.fee_plan_id){ const p=(state.fee_plans||[]).find(x=>x.id===r.fee_plan_id);
      if(p&&p.quota!=null){ const taken=state.registrations.filter(x=>x.fee_plan_id===p.id&&occupied(x)).length; if(taken>=p.quota) return "這個費用方案名額已滿"; } }
  }
  r.review_status=status; r.review_at=new Date().toISOString();
  return null;
}
async function submitRegReview(data){
  const err=await applyReview(data.reg_id,data.event_id,data.status,data.note||"");
  if(err) return toast(err);
  if(live) await refreshOne(data.reg_id); else persist();
  audit("審核報名",REVIEW_ACTION_LABEL[data.status]||data.status); closeModal(); render(); toast(`已${REVIEW_ACTION_LABEL[data.status]||"處理"}`);
}
async function regReviewBatch(eventId,status){
  const e=state.events.find(ev=>ev.id===eventId); if(!e||!canReviewReg(e)) return toast("沒有權限");
  if(!REVIEW_ACTION_LABEL[status]) return;
  const ids=[...reviewPick]; if(!ids.length) return toast("請先勾選要處理的報名");
  let ok=0, fail=0;
  for(const rid of ids){ const err=await applyReview(rid,eventId,status,null); err?fail++:ok++; }
  if(live) await loadLiveData(); else persist();
  reviewPick=new Set(); audit("批次審核報名",`${REVIEW_ACTION_LABEL[status]} ${ok} 筆`); render();
  toast(`已${REVIEW_ACTION_LABEL[status]} ${ok} 筆${fail?`，${fail} 筆未成功（名額滿或無權限）`:""}`);
}

// ───── 待處理（批次3）：取消報名審核（#7）＋修改報名資料通知（#4） ─────
const regKey=r=>r.registration_id||r.id;
// 我能審核的名單列（範圍已由 roster() 過濾，再留下我能審的活動）
function pendingRows(){ return roster().filter(r=>{ const e=state.events.find(ev=>ev.id===r.event_id); return e&&canReviewReg(e); }); }
// 有勾「新報名通知」的活動 id。notify_new 存檔時已由 cleanForm 清成布林，這裡直接讀旗標即可
//（不要每次重畫都對每個活動跑整包 cleanForm——那是 render 的無謂負擔）。
function notifyEventIds(){ return new Set((state.events||[]).filter(e=>e.form&&e.form.notify_new).map(e=>e.id)); }
function pendingNow(){ return pendingTasks(pendingRows(),{notifyEvents:notifyEventIds()}); }
function pendingPage(){
  if(live&&!heavyLoaded) return `${pageHead("待處理","")}<div class="empty">資料載入中…</div>`;
  const p=pendingNow(), evOf=id=>state.events.find(e=>e.id===id)||{};
  const who2=r=>`${escapeHtml(r.name||"")} <small class="muted">${escapeHtml(r.member_no||"")}</small>`;
  const cancelItem=r=>`<li class="student-item"><div><strong>${escapeHtml(eventLabel(evOf(r.event_id)))}</strong><small>${who2(r)}・申請取消 ${r.cancel_requested_at?fmtDate(r.cancel_requested_at):""}</small></div><div class="actions" style="gap:6px"><button class="danger small" data-action="cancel-approve" data-id="${escapeHtml(regKey(r))}">核准取消</button><button class="secondary small" data-action="cancel-reject" data-id="${escapeHtml(regKey(r))}">駁回</button></div></li>`;
  const editItem=r=>{
    const ev=evOf(r.event_id), le=r.last_edit;
    const by=le&&le.source==="staff"?`工作人員${le.actor&&le.actor!=="工作人員"?`（${escapeHtml(le.actor)}）`:""}代改`:"學員自行修改";
    const rows=(ev&&le&&le.before&&le.before.answers)?answersDiffRows(ev,le.before.answers,r.answers):[];
    const diff=rows.length?`<div style="margin-top:4px">${rows.map(c=>`<small class="muted" style="display:block">${escapeHtml(c.label)}：${escapeHtml(c.from)} → <strong>${escapeHtml(c.to)}</strong></small>`).join("")}</div>`:(le?"":`<small class="muted" style="display:block">（舊版修改，無法比對變更內容）</small>`);
    return `<li class="student-item"><div><strong>${escapeHtml(eventLabel(ev))}</strong><small>${who2(r)}・${by} ${r.edited_at?fmtDate(r.edited_at):""}</small>${diff}</div><div class="actions" style="gap:6px"><a class="secondary small" href="#roster?event=${encodeURIComponent(r.event_id)}">看名單</a><button class="small" data-action="edit-seen" data-id="${escapeHtml(regKey(r))}">標記已讀</button></div></li>`;
  };
  const newItem=r=>`<li class="student-item"><div><strong>${escapeHtml(eventLabel(evOf(r.event_id)))}</strong><small>${who2(r)}・報名 ${r.registered_at?fmtDate(r.registered_at):""}</small></div><div class="actions" style="gap:6px"><a class="secondary small" href="#roster?event=${encodeURIComponent(r.event_id)}">看名單</a><button class="small" data-action="reg-seen" data-id="${escapeHtml(regKey(r))}">標記已看</button></div></li>`;
  return `<h2>待處理 ${p.count?`<span class="pill warn">${p.count}</span>`:""}</h2>
    <section class="card"><h3>取消申請（${p.cancels.length}）</h3>${p.cancels.length?`<p class="muted">核准＝真的取消並釋出名額；駁回＝保留這筆報名。只有「取消需審核」的活動才會進這裡。</p><ul class="student-list">${p.cancels.map(cancelItem).join("")}</ul>`:`<p class="muted">沒有待審核的取消申請。</p>`}</section>
    <section class="card"><h3>修改報名資料（${p.edits.length}）</h3>${p.edits.length?`<p class="muted">學員改過報名資料，看過名單後可標記已讀。</p><ul class="student-list">${p.edits.map(editItem).join("")}</ul>`:`<p class="muted">沒有待確認的修改。</p>`}</section>
    <section class="card"><h3>新報名（${p.news.length}）</h3>${p.news.length?`<p class="muted">勾了「新報名通知」的活動，有學員自己線上報名就會出現，讓你掌握第一手。核對後可標記已看。 <button class="small secondary" data-action="reg-seen-all">全部標記已看</button></p><ul class="student-list">${p.news.map(newItem).join("")}</ul>`:`<p class="muted">沒有待看的新報名。（活動要在報名表單設定勾「新報名時在待處理通知」才會顯示。）</p>`}</section>`;
}
async function cancelDecide(regId,approve){
  const r=roster().find(x=>regKey(x)===regId); if(!r) return toast("找不到這筆報名");
  const e=state.events.find(ev=>ev.id===r.event_id); if(!e||!canReviewReg(e)) return toast("沒有權限");
  if(live){
    const {error}=await supabase.rpc("set_registration_cancel_decision",{p_registration_id:regId,p_approve:approve});
    if(error){ const m=error.message||""; return toast(m.includes("FORBIDDEN")?"你沒有處理這場名單的權限":m.includes("NOT_PENDING")?"這筆已經處理過了":"處理失敗："+m); }
    await refreshOne(regId);
  }else{
    const reg=state.registrations.find(x=>x.id===regId); if(!reg||!reg.cancel_requested_at||reg.cancelled_at) return toast("這筆已經處理過了");
    if(approve){ reg.cancelled_at=new Date().toISOString(); reg.attendance_status="cancelled"; reg.cancel_requested_at=null; syncFeeDemo(reg);
      const e2=state.events.find(x=>x.id===reg.event_id); if(e2&&e2.registration_count>0)e2.registration_count--; }
    else reg.cancel_requested_at=null;
    persist();
  }
  audit(approve?"核准取消報名":"駁回取消申請",eventLabel(e)); render(); toast(approve?"已核准取消":"已駁回，報名保留");
}
async function markEditSeen(regId){
  const r=roster().find(x=>regKey(x)===regId); if(!r) return toast("找不到這筆報名");
  const e=state.events.find(ev=>ev.id===r.event_id); if(!e||!canReviewReg(e)) return toast("沒有權限");
  if(live){ const {error}=await supabase.rpc("mark_registration_edit_seen",{p_registration_id:regId}); if(error) return toast("處理失敗："+error.message); await refreshOne(regId); }
  else { const reg=state.registrations.find(x=>x.id===regId); if(reg) reg.edit_seen_at=new Date().toISOString(); persist(); }
  render(); toast("已標記已讀");
}
// 新報名「標記已看」：單筆
async function markRegSeen(regId){
  const r=roster().find(x=>regKey(x)===regId); if(!r) return toast("找不到這筆報名");
  const e=state.events.find(ev=>ev.id===r.event_id); if(!e||!canReviewReg(e)) return toast("沒有權限");
  if(live){ const {error}=await supabase.rpc("mark_registrations_seen",{p_ids:[regId]}); if(error) return toast("處理失敗："+error.message); await refreshOne(regId); }
  else { const reg=state.registrations.find(x=>x.id===regId); if(reg) reg.reg_seen_at=new Date().toISOString(); persist(); }
  render(); toast("已標記已看");
}
// 新報名「全部標記已看」：把目前待看的新報名一次標完
async function markRegSeenAll(){
  const ids=pendingNow().news.map(r=>regKey(r)); if(!ids.length) return;
  if(live){ const {error}=await supabase.rpc("mark_registrations_seen",{p_ids:ids}); if(error) return toast("處理失敗："+error.message); await loadLiveData(); }
  else { const now=new Date().toISOString(); ids.forEach(id=>{ const reg=state.registrations.find(x=>x.id===id); if(reg) reg.reg_seen_at=now; }); persist(); }
  render(); toast(`已標記 ${ids.length} 筆新報名已看`);
}
// 展示版模擬資料庫觸發器：課程已繳費就貼「課程名稱 已繳費」標籤（正式站由 tag_paid_course 處理）
function tagPaidCourseDemo(r){
  const e=state.events.find(x=>x.id===r.event_id), c=state.contacts.find(x=>x.id===r.contact_id); if(!e||!c||kindOf(e)!=="course") return;
  const others=state.registrations.filter(x=>x.contact_id===r.contact_id&&x.id!==r.id&&isPaidStatus(x.payment_status)&&!x.cancelled_at).map(x=>state.events.find(ev=>ev.id===x.event_id)).filter(ev=>kindOf(ev)==="course");
  c.tags=courseTagsAfterPayment(c.tags||[],e,isPaidStatus(r.payment_status)&&!r.cancelled_at,others);
}
// 展示版模擬資料庫觸發器：報名費同步到贊助紀錄（正式站由 sync_registration_fee 處理）
function syncFeeDemo(r){
  if(!SPONSORSHIPS_ENABLED) return;
  const list=state.sponsorships||(state.sponsorships=[]); const i=list.findIndex(s=>s.registration_id===r.id);
  if(["pending","paid"].includes(r.payment_status)&&r.amount>0&&(!r.cancelled_at||r.payment_status==="paid")){
    const e=state.events.find(x=>x.id===r.event_id)||{};
    const row={contact_id:r.contact_id,item:eventLabel(e).slice(0,60),amount:r.amount,paid:r.payment_status==="paid",paid_at:r.payment_status==="paid"?r.paid_at:null,receipt_no:r.receipt_no,registration_id:r.id};
    if(i>=0) Object.assign(list[i],row); else list.unshift({id:crypto.randomUUID(),note:"活動報名費",...row});
  } else if(i>=0) list.splice(i,1);
}
// 展示版模擬 registration_default_amount：收費場次一報名就帶入費用說明的金額，贊助紀錄出現未收
function registerFeeDemo(r){
  if(r.amount==null&&["pending","paid"].includes(r.payment_status)){ const a=feeAmount(state.events.find(x=>x.id===r.event_id)); if(a>0) r.amount=a; }
  syncFeeDemo(r);
}
// demo：plans 模式驗證方案（回傳 {plan} 或 {error}），用於鎖金額快照
function demoPlanSnapshot(event,fee_plan_id,checkQuota=true){
  const plan=plansForEvent(state.fee_plans,event).find(p=>p.id===fee_plan_id);
  if(!plan) return {error:"請先選擇費用方案"};
  if(plan.opens_at&&new Date()<new Date(plan.opens_at)) return {error:"這個費用方案目前未開放"};
  if(plan.closes_at&&new Date()>new Date(plan.closes_at)) return {error:"這個費用方案目前未開放"};
  // 只在「會立刻佔名額」時擋方案名額（候補／審核中不擋）；佔名額＝未取消且 null/accepted
  if(checkQuota&&plan.quota!=null&&state.registrations.filter(r=>r.fee_plan_id===plan.id&&!r.cancelled_at&&(r.review_status==null||r.review_status==="accepted")).length>=plan.quota) return {error:"這個費用方案名額已滿，請選其他方案"};
  return {plan};
}
// 展示版：決定一筆新報名的審核狀態（對應資料庫 decide_review_status）。回傳 null/pending/waitlisted，或 "__FULL__" 表示額滿擋下。
function demoDecideReview(event,needed){
  if(event.signup_mode==="review") return "pending";
  const occ=state.registrations.filter(r=>r.event_id===event.id&&!r.cancelled_at&&(r.review_status==null||r.review_status==="accepted")).length;
  if(occ+needed<=event.capacity) return null;
  if(event.waitlist_on) return "waitlisted";
  return "__FULL__";
}
// 活動／課程管理右上角「匯出」：只列這一頁的類別，勾選一或多場（可依狀態、關鍵字篩選），合併成一個 CSV；多場時每列前面加名稱與日期
function exportPicker(kind){
  const K=KIND_LABELS[kind]||"免費活動", mine=eventsAllOrgs().filter(e=>kindOf(e)===kind&&canExportOf(e));
  const states=[...new Set(mine.map(e=>eventState(e)))];
  const sel=(id,opts)=>`<select id="${id}">${opts.map(([v,t])=>`<option value="${v}">${t}</option>`).join("")}</select>`;
  const rows=[...mine].sort((a,b)=>String(a.starts_at||"").localeCompare(String(b.starts_at||""))).map(e=>{
    const n=roster().filter(r=>r.event_id===e.id).length;
    return `<li class="student-item" data-export-row data-state="${escapeHtml(eventState(e))}" data-search="${escapeHtml(`${eventLabel(e)} ${e.location||""}`.toLowerCase())}"><label><input type="checkbox" name="export_event" value="${e.id}" ${n?"":"disabled"}> <strong>${escapeHtml(eventLabel(e))}</strong><small>${fmtDate(e.starts_at)}・${escapeHtml(e.location||"")}・${eventState(e)}・${n?`${n} 筆報名`:"沒有報名"}</small></label></li>`;
  }).join("");
  modal(`<h2>匯出${K}報名名單</h2><p class="muted">勾選要匯出的${K}，可複選；多場會合併成一個 CSV。</p>
    <div class="toolbar">${sel("exportState",[["","全部狀態"],...states.map(s=>[escapeHtml(s),escapeHtml(s)])])}<input id="exportSearch" placeholder="搜尋名稱或地點" autocomplete="off"></div>
    <div class="actions"><button class="secondary small" data-action="export-all">全選篩選結果</button><button class="secondary small" data-action="export-none">全部取消</button><span class="muted" id="exportCount"></span></div>
    <ul class="student-list" id="exportList">${rows||`<li class="muted">還沒有${K}</li>`}</ul>
    <div class="actions"><button data-action="export-selected">匯出 CSV</button><button class="secondary" data-action="close-modal">關閉</button></div>`);
  filterExportList();
}
// 投保名單：含完整身分證，只有「完整個資」而且看得到這場名單的人能匯出；雲端每次匯出都記在操作紀錄
async function exportInsurance(id){
  const e=state.events.find(x=>x.id===id); if(!e) return;
  if(!(fullPii()&&canSeeEventRoster(who(),e))) return toast("投保名單只有「完整個資」權限、而且看得到這場名單的人能匯出");
  let list;
  if(live){
    const {data,error}=await supabase.rpc("admin_insurance_list",{p_event_id:id});
    if(error) return toast(error.message.includes("FORBIDDEN")?"沒有權限匯出投保名單":"匯出失敗："+error.message);
    list=data||[];
  } else {
    list=state.registrations.filter(r=>r.event_id===id&&!r.cancelled_at).sort((a,b)=>String(a.registered_at||"").localeCompare(String(b.registered_at||""))).map(r=>{ const c=state.contacts.find(x=>x.id===r.contact_id)||{};
      return {contact_id:c.id,member_no:c.member_no,name:c.name,gender:c.gender,birth_date:c.birth_date,national_id:c.national_id||null,phone:c.phone,relation:r.relation,registered_by:r.registered_by}; });
    audit("匯出投保名單",e.title);
  }
  if(!list.length) return toast("這場活動還沒有人報名");
  const nameOf=cid=>list.find(x=>x.contact_id===cid)?.name||state.contacts.find(x=>x.id===cid)?.name||"";
  const rows=list.map(x=>({member_no:x.member_no||"",name:x.name||"",gender:x.gender||"",birth:x.birth_date||"",nid:x.national_id||"",phone:x.phone?displayPhone(x.phone):"",
    relation:x.registered_by?(x.relation||"家人"):"本人",registrant:x.registered_by?nameOf(x.registered_by):"",missing:!x.birth_date||!x.national_id?"缺出生日期或身分證":""}));
  const cols=[["會員編號","member_no"],["姓名","name"],["性別","gender"],["出生日期","birth"],["身分證字號／護照號碼","nid"],["手機","phone"],["與報名人關係","relation"],["由誰報名","registrant"],["資料缺漏","missing"]];
  download(`投保名單_${eventLabel(e).replace(/[/:*?"<>|]/g,"_")}_${String(e.starts_at||"").slice(0,10)}.csv`,rowsToCsv(rows,cols),"text/csv;charset=utf-8");
  const miss=rows.filter(r=>r.missing).length;
  toast(`已匯出 ${rows.length} 人${miss?`，其中 ${miss} 人缺出生日期或身分證`:""}`);
}
function filterExportList(){
  const st=$("#exportState")?.value||"", q=($("#exportSearch")?.value||"").toLowerCase().trim();
  document.querySelectorAll("[data-export-row]").forEach(li=>li.hidden=(st&&li.dataset.state!==st)||(q&&!li.dataset.search.includes(q)));
  updateExportCount();
}
const exportChecked=()=>[...document.querySelectorAll('[data-export-row]:not([hidden]) input[name="export_event"]:checked')].map(x=>x.value);
function updateExportCount(){ const el=$("#exportCount"); if(el) el.textContent=`已選 ${exportChecked().length} 場`; }
function exportRoster(ids){
  const list=ids.map(id=>state.events.find(x=>x.id===id)).filter(Boolean); if(!list.length) return toast("請至少勾選一場");
  if(list.some(e=>!canExportOf(e))) return toast("你沒有這個單位的「活動名單匯出」權限");
  const multi=list.length>1;
  const status={attended:"已報到",registered:"已報名",cancelled:"已取消",absent:"未出席"};
  const rows=list.flatMap(e=>roster().filter(r=>r.event_id===e.id).sort((a,b)=>String(a.registered_at||"").localeCompare(String(b.registered_at||""))).map(r=>{ const c=state.contacts.find(x=>x.id===r.contact_id)||{}, free=isFreeEvent(e);
    return {_r:r,event:eventLabel(e),event_date:e.starts_at?fmtDate(e.starts_at):"",member_no:r.member_no||c.member_no||"",name:r.name||c.name||"",gender:c.gender||"",region:r.region_name||regionName(c.region_id),city:c.residence_city||"",
      phone:phoneOk()&&c.phone&&!String(c.phone).includes("*")?displayPhone(c.phone):(r.phone_last3?`***${r.phone_last3}`:""),email:fullPii()?(c.email||""):"",
      status:r.cancelled_at?"已取消":status[r.attendance_status]||r.attendance_status||"",pay:free?"免費":PAY_LABELS[r.payment_status]||"未繳費",
      installments:Number(r.installments)>=2?`分 ${Math.floor(Number(r.installments))} 期`:"",
      fee_plan:feeModeOf(e)==="plans"?(r.fee_plan_name||""):"",fee_amount:feeModeOf(e)==="plans"&&r.amount!=null?amountText(r.amount):"",
      registered_at:r.registered_at?fmtDate(r.registered_at):"",checked_in_at:r.checked_in_at?fmtDate(r.checked_in_at):""}; }));
  if(!rows.length) return toast(multi?"勾選的場次都還沒有人報名":"這場活動還沒有人報名");
  const form=multi?cleanForm({}):cleanForm(list[0].form||{}), qs=form.questions, extra=[];
  if(!multi&&formEnabled(form)){
    const regs=roster().filter(r=>r.event_id===list[0].id).sort((a,b)=>String(a.registered_at||"").localeCompare(String(b.registered_at||"")));
    const nameOf=cid=>regs.find(x=>x.contact_id===cid)?.name||state.contacts.find(x=>x.id===cid)?.name||"";
    rows.forEach(row=>{ const r=row._r||{}, c=state.contacts.find(x=>x.id===r.contact_id)||{};
      row.relation=r.registered_by?(r.relation||"家人"):"本人"; row.registrant=r.registered_by?nameOf(r.registered_by):"";
      row.emergency=[c.emergency_name,c.emergency_relation].filter(Boolean).join("／"); row.emergency_phone=c.emergency_phone?(phoneOk()&&!String(c.emergency_phone).includes("*")?displayPhone(c.emergency_phone):c.emergency_phone):"";
      for(const q of qs) row["a_"+q.id]=answerText((r.answers||{})[q.id]); });
    extra.push(["與報名人關係","relation"],["由誰報名","registrant"],...(form.emergency?[["緊急聯絡人","emergency"],["緊急聯絡電話","emergency_phone"]]:[]),...qs.map(q=>[q.label,"a_"+q.id]));
  }
  // 2026-11-15 起只看繳費狀態，不匯出金額、繳費日期、收據
  const cols=[...(multi?[["活動／課程","event"],["活動日期","event_date"]]:[]),["會員編號","member_no"],["姓名","name"],["性別","gender"],["區域","region"],["居住縣市","city"],["手機","phone"],...(fullPii()?[["Email","email"]]:[]),["狀態","status"],...(list.every(isFreeEvent)?[]:[["繳費","pay"]]),...(list.some(e=>maxInstallments(e)>=2)?[["學員想分期","installments"]]:[]),...(list.some(e=>feeModeOf(e)==="plans")?[["費用方案","fee_plan"],["應繳金額","fee_amount"]]:[]),["報名時間","registered_at"],["報到時間","checked_in_at"],...extra];
  const name=multi?`報名名單_${list.length}場_${localToday()}.csv`:`報名名單_${eventLabel(list[0]).replace(/[\/:*?"<>|]/g,"_")}_${String(list[0].starts_at||"").slice(0,10)}.csv`;
  download(name,rowsToCsv(rows,cols),"text/csv;charset=utf-8"); toast(`已匯出 ${rows.length} 筆`);
}
// 名單頁（#roster?event=…）：一場可能有 100～500 人，所以做成整頁表格，可打姓名／會員編號／手機末三碼搜尋，
// 並依報到狀態、繳費狀態篩選；篩選條件記在 rosterView，存完繳費重畫頁面時還在。範圍和報到頁一樣（區負責人只看自己區域）
let rosterView={event:null,q:"",status:"",pay:""};
let regEventFetching="";  // 報名頁已重抓過哪個活動（避免重複抓、避免無限重繪）
// 重抓單一活動的最新設定（含問卷 form）；form 有變才重繪，不會無限迴圈
async function refreshRegEvent(id){
  try{
    const {data}=await supabase.from("public_events").select("*").eq("id",id).maybeSingle();
    if(!data) return;
    const i=state.events.findIndex(e=>e.id===id);
    const oldForm=i>=0?JSON.stringify(state.events[i]?.form||{}):"";
    if(i>=0) state.events[i]={...state.events[i],...data}; else state.events.push(data);
    if(JSON.stringify(data.form||{})!==oldForm&&(route()==="register")) render();
  }catch(e){}
}
const ROSTER_STATUS={attended:"已報到",waiting:"已報名、未報到",cancelled:"已取消"};
const rosterStatusOf=r=>r.cancelled_at?"cancelled":r.attendance_status==="attended"?"attended":"waiting";
// 審核／候補（B08-09）：報名的審核狀態（與報到狀態分開）
const REVIEW_LABELS={pending:"審核中",accepted:"已錄取",waitlisted:"候補",rejected:"未錄取"};
const REVIEW_PILLCLS={pending:"warn",accepted:"",waitlisted:"warn",rejected:"off"};
const reviewOn=e=>Boolean(e)&&(e.signup_mode==="review"||e.waitlist_on);  // 這場活動要不要顯示審核／候補欄
let reviewPick=new Set();  // 名單頁批次審核勾選
function rosterPage(){
  const id=query().get("event"), e=eventsAllOrgs().find(x=>x.id===id);
  if(e&&!canRosterPageOf(e)) return `${pageHead("報名名單","這場活動只開放活動資訊，名單只有主辦單位與被指派的志工看得到。",`<a class="button secondary" href="#events">回活動管理</a>`)}`;
  if(live&&!heavyLoaded) return `${pageHead("報名名單","")}<div class="empty">資料載入中…</div>`;
  if(!e) return `${pageHead("報名名單","找不到這場活動，可能已刪除。",`<a class="button secondary" href="#events">回免費活動管理</a>`)}`;
  if(rosterView.event!==id){ rosterView={event:id,q:"",status:"",pay:"",ans:"",review:""}; reviewPick=new Set(); }
  const form=cleanForm(e.form||{}), hasForm=formEnabled(form), qs=form.questions;
  const K=KIND_LABELS[kindOf(e)], home=KIND_ROUTES[kindOf(e)], free=isFreeEvent(e); // 免費活動／課程不顯示繳費
  const order={attended:0,waiting:1,cancelled:2};
  let regs=roster().filter(r=>r.event_id===id).sort((a,b)=>order[rosterStatusOf(a)]-order[rosterStatusOf(b)]||String(a.registered_at||"").localeCompare(String(b.registered_at||"")));
  // 有家人一起報名時，同一家排在一起（報名人在前）
  if(regs.some(r=>r.group_id)) regs=groupRoster(regs);
  // 審核制／候補：未取消者依審核狀態排序（審核中→候補→已錄取→未錄取），待處理的排前面
  if(reviewOn(e)){ const ro={pending:0,waitlisted:1,accepted:2,rejected:3}; regs=[...regs].sort((a,b)=>(a.cancelled_at?9:ro[a.review_status]??4)-(b.cancelled_at?9:ro[b.review_status]??4)); }
  // 依答案篩選（例如交通安排＝台中高鐵站），值是「題目 id｜選項」
  const [ansQ,...ansRest]=(rosterView.ans||"").split("|"), ansV=ansRest.join("|");
  const allRegs=regs; if(ansQ&&ansV) regs=filterByAnswer(regs,ansQ,ansV);
  const nameOf=cid=>allRegs.find(x=>x.contact_id===cid)?.name||state.contacts.find(x=>x.id===cid)?.name||"";
  const famTag=r=>r.registered_by?`<br><small class="muted">家人・${escapeHtml(r.relation||"")}（由 ${escapeHtml(nameOf(r.registered_by)||"報名人")} 報名）</small>`:"";
  const ansCells=r=>qs.map(q=>`<td class="answer-cell">${escapeHtml(answerText((r.answers||{})[q.id]))}</td>`).join("");
  const count=k=>regs.filter(r=>rosterStatusOf(r)===k).length;
  const when=r=>r.cancelled_at?`取消 ${fmtDate(r.cancelled_at)}`:r.checked_in_at?`報到 ${fmtDate(r.checked_in_at)}`:r.registered_at?`報名 ${fmtDate(r.registered_at)}`:"";
  // 選項可能來自活動問卷（工作人員輸入），一律跳脫
  const sel=(id,value,opts)=>`<select id="${id}">${opts.map(([v,t])=>`<option value="${escapeHtml(v)}" ${v===value?"selected":""}>${escapeHtml(t)}</option>`).join("")}</select>`;
  const actions=`<a class="button secondary" href="#${home}">回${K}管理</a>${canCheckinOf(e)?`<a class="button secondary" href="#checkin?event=${e.id}">到報到頁</a>`:""}${canExportOf(e)?`<button class="secondary" data-action="export-one" data-id="${e.id}">匯出 CSV</button>`:""}${hasForm&&fullPii()&&canSeeEventRoster(who(),e)?`<button class="secondary" data-action="export-insurance" data-id="${e.id}">投保名單</button>`:""}`;
  // 有「完整個資」或「看完整手機」的人看完整手機，其他人只看後三碼
  const rosterPhone=r=>{ const p=phoneOk()?state.contacts.find(x=>x.id===r.contact_id)?.phone:""; return p&&!String(p).includes("*")?displayPhone(p):(r.phone_last3||"---"); };
  // 審核／候補（B08-09）：這場要顯示審核欄嗎、我能不能審
  const rv=reviewOn(e), canRev=canReviewReg(e), regIdOf=r=>r.registration_id||r.id;
  const canEdit=canEditReg(e)&&hasForm;  // 代為編輯報名答案：總管理員或有「修改報名資料」權限的指定人員（後端 admin_update_registration 再把關）
  // 名單姓名＋序號：有「會員查看」權限的人可點開會員個人資料視窗（viewContact 本身再按範圍把關）；沒權限者維持純文字
  const canMembers=canBrowseMembers(viewer());
  const rosterName=r=>{ const nm=`<strong>${escapeHtml(r.name)}</strong> <span class="muted">${escapeHtml(r.member_no||"")}</span>`;
    return canMembers&&r.contact_id?`<span class="reg-name-link" data-action="view-contact" data-id="${escapeHtml(r.contact_id)}" style="cursor:pointer;text-decoration:underline;text-underline-offset:3px" title="開啟會員個人資料">${nm}</span>`:nm; };
  const reviewCell=r=>{ const s=r.review_status;
    const pill=s?`<span class="pill ${REVIEW_PILLCLS[s]}">${REVIEW_LABELS[s]}</span>`:`<span class="muted">—</span>`;
    const note=r.review_note?`<br><small class="muted">備註：${escapeHtml(r.review_note)}</small>`:"";
    const btn=(st,label,cls)=>s===st?"":`<button class="${cls} small" data-action="reg-review" data-id="${regIdOf(r)}" data-event="${id}" data-status="${st}">${label}</button>`;
    const btns=(canRev&&!r.cancelled_at)?`<div class="actions" style="margin-top:4px;gap:4px;flex-wrap:wrap">${btn("accepted",s==="waitlisted"?"遞補":"錄取","secondary")}${btn("waitlisted","候補","secondary")}${btn("rejected","不錄取","danger")}</div>`:"";
    return `<td>${pill}${note}${btns}</td>`; };
  const pickCell=r=>(canRev&&!r.cancelled_at)?`<td><input type="checkbox" data-review-pick="${regIdOf(r)}" ${reviewPick.has(regIdOf(r))?"checked":""} aria-label="選取 ${escapeHtml(r.name)}"></td>`:`<td></td>`;
  const row=r=>{ const st=rosterStatusOf(r);
    return `<tr data-roster-row data-status="${st}" data-review="${escapeHtml(r.review_status||"")}" data-pay="${escapeHtml(r.payment_status||"pending")}" data-search="${escapeHtml([r.name,r.member_no,r.phone_last3,r.region_name].join(" ").toLowerCase())}">
      ${rv?pickCell(r):""}
      <td>${rosterName(r)}${famTag(r)}${canEdit&&!r.cancelled_at?`<br><button class="secondary small" data-action="reg-edit-staff" data-id="${escapeHtml(regIdOf(r))}" data-event="${id}">修改</button>`:""}</td><td>${escapeHtml(r.region_name||"未分區")}</td><td>${escapeHtml(rosterPhone(r))}</td>
      <td><span class="pill${st==="cancelled"?" off":""}">${ROSTER_STATUS[st]}</span>${r.cancel_requested_at&&!r.cancelled_at?` <span class="pill warn">取消待審</span>`:""}${r.source==="walk-in"?` <small class="muted">現場報名</small>`:""}<br><small class="muted">${when(r)}</small></td>
      ${rv?reviewCell(r):""}
      ${free?"":`<td>${payLabel(r)}${feeModeOf(e)==="plans"&&!r.cancelled_at&&(r.fee_plan_name||r.amount!=null)?`<br><small class="muted">${escapeHtml(r.fee_plan_name||"")}${r.amount!=null?` 應繳 ${amountText(r.amount)}`:""}</small>`:""}</td>
      <td>${canPayReg(e,r)&&!r.cancelled_at?`<button class="secondary small" data-action="reg-pay" data-id="${r.registration_id||r.id}" data-event="${id}">繳費</button>`:""}</td>`}${ansCells(r)}</tr>`; };
  const ansOpts=qs.filter(q=>["single","yesno","multi"].includes(q.type)).flatMap(q=>questionOptions(q).map(o=>[`${q.id}|${o}`,`${q.label.slice(0,16)}：${o}（${filterByAnswer(allRegs.filter(r=>!r.cancelled_at),q.id,o).length}）`]));
  const baseCols=4+(free?0:2)+qs.length+(rv?2:0);
  return `${pageHead(escapeHtml(eventLabel(e)),`${K}・${fmtDate(e.starts_at)}・${escapeHtml(e.location||"")}・報名 ${count("attended")+count("waiting")}／${e.capacity??"不限"}`,actions)}
    ${rosterScopeFor(who(),e)?`<p class="muted">只顯示${escapeHtml(rosterScopeFor(who(),e).map(regionName).join("、"))}的會員</p>`:""}
    ${rv?`<p class="muted">這場是${e.signup_mode==="review"?"「需要審核」報名":"直接報名"}${e.waitlist_on?"、有開候補":""}：${["pending","waitlisted","accepted","rejected"].map(s=>`${REVIEW_LABELS[s]} <strong>${regs.filter(r=>!r.cancelled_at&&r.review_status===s).length}</strong>`).join("・")}</p>`:""}
    <p>已報到 <strong>${count("attended")}</strong>・未報到 <strong>${count("waiting")}</strong>・已取消 <strong>${count("cancelled")}</strong>${free?"":`・已繳費 <strong>${regs.filter(r=>!r.cancelled_at&&isPaidStatus(r.payment_status)).length}</strong>`}</p>
    <div class="toolbar" style="margin-bottom:14px"><input id="rosterSearch" class="search" type="search" placeholder="輸入姓名、會員編號或手機末三碼" value="${escapeHtml(rosterView.q)}" autocomplete="off">
      ${sel("rosterStatus",rosterView.status,[["","全部狀態"],...Object.entries(ROSTER_STATUS)])}${rv?sel("rosterReview",rosterView.review||"",[["","全部審核狀態"],...Object.entries(REVIEW_LABELS)]):""}${free?"":sel("rosterPay",rosterView.pay,[["","全部繳費狀態"],...Object.entries(PAY_LABELS)])}${ansOpts.length?sel("rosterAnswer",rosterView.ans||"",[["","依答案篩選（全部）"],...ansOpts]):""}<span class="muted" id="rosterShown"></span></div>
    ${rv&&canRev?`<div class="toolbar" style="margin-bottom:14px;gap:8px;align-items:center"><span class="muted">勾選後批次處理（已勾 <strong id="reviewPickCount">${reviewPick.size}</strong> 筆）：</span><button class="secondary small" data-action="reg-review-batch" data-event="${id}" data-status="accepted">批次錄取</button><button class="secondary small" data-action="reg-review-batch" data-event="${id}" data-status="waitlisted">批次候補</button><button class="danger small" data-action="reg-review-batch" data-event="${id}" data-status="rejected">批次不錄取</button></div>`:""}
    <div class="table-wrap"><table><thead><tr>${rv?"<th></th>":""}<th>姓名</th><th>區域</th><th>手機末三碼</th><th>狀態</th>${rv?"<th>審核</th>":""}${free?"":"<th>繳費</th><th></th>"}${qs.map(q=>`<th>${escapeHtml(q.label.slice(0,20))}</th>`).join("")}</tr></thead><tbody>${regs.map(row).join("")||`<tr><td colspan="${baseCols}" class="empty">${ansV?"沒有人選這個答案":"還沒有人報名"}</td></tr>`}</tbody></table></div>`;
}
function filterRoster(){
  const q=rosterView.q.toLowerCase().trim(); let shown=0;
  document.querySelectorAll("[data-roster-row]").forEach(tr=>{ tr.hidden=(q&&!tr.dataset.search.includes(q))||(rosterView.status&&tr.dataset.status!==rosterView.status)||(rosterView.pay&&tr.dataset.pay!==rosterView.pay)||(rosterView.review&&tr.dataset.review!==rosterView.review); if(!tr.hidden) shown++; });
  const el=$("#rosterShown"); if(el) el.textContent=`顯示 ${shown}／${document.querySelectorAll("[data-roster-row]").length} 人`;
}
// 標籤管理（參考 MAAC 標籤頁）：搜尋、依時效／分類篩選、建立（一行一個）、編輯、刪除、CSV 匯入匯出、看名單、批次貼標／撕標。
// 總管理與有「標籤管理」的人能進。雲端資料來自 tag_stats（人數只算未過期、未刪除的會員）；展示版從會員身上的標籤算。
let tagView={q:"",expiry:"",category:""}, tagPick=new Set(), tagImport=null, tagAssign=null;
function tagList(){
  if(live) return state.tags||[];
  const defs=new Map((state.tagDefs||[]).map(t=>[t.name,{...t}]));
  for(const c of state.contacts) if(!c.anonymized_at) for(const n of c.tags||[]){ if(!defs.has(n)) defs.set(n,{name:n,category:null,valid_days:null,created_at:c.created_at||""}); }
  return [...defs.values()].map(t=>({...t,id:t.name,member_count:state.contacts.filter(c=>!c.anonymized_at&&(c.tags||[]).includes(t.name)).length}));
}
// 展示版：過期的標籤從會員身上拿掉（雲端由 contacts_safe 只列未過期的）
function pruneDemoTags(){
  const now=new Date().toISOString();
  for(const c of state.contacts||[]) for(const [n,at] of Object.entries(c.tag_expires||{})) if(at<=now){ c.tags=(c.tags||[]).filter(t=>t!==n); delete c.tag_expires[n]; }
}
function tagsPage(){
  const all=tagList().sort((a,b)=>String(b.created_at||"").localeCompare(String(a.created_at||""))||a.name.localeCompare(b.name,"zh-Hant"));
  const cats=[...new Set(all.map(t=>t.category).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"zh-Hant"));
  tagPick=new Set([...tagPick].filter(id=>all.some(t=>t.id===id)));
  const sel=(id,value,opts)=>`<select id="${id}">${opts.map(([v,t])=>`<option value="${escapeHtml(v)}" ${v===value?"selected":""}>${escapeHtml(t)}</option>`).join("")}</select>`;
  const actions=`<button class="secondary" data-action="tag-assign">批次貼標／撕標</button><button class="secondary" data-action="tag-import">匯入 CSV</button><button class="secondary" data-action="tag-export">匯出 CSV</button><button data-action="tag-new">＋ 建立標籤</button>`;
  const row=t=>`<tr data-tag-row="${escapeHtml(t.id)}"><td><input type="checkbox" data-tag-pick="${escapeHtml(t.id)}" ${tagPick.has(t.id)?"checked":""} aria-label="選取 ${escapeHtml(t.name)}"></td>
    <td><strong>${escapeHtml(t.name)}</strong></td><td>${t.category?`<span class="pill">${escapeHtml(t.category)}</span>`:`<span class="muted">未分類</span>`}</td>
    <td><button class="link" data-action="tag-members" data-id="${escapeHtml(t.id)}">${t.member_count} 人</button></td><td>${t.valid_days?`<span class="pill warn">${escapeHtml(tagExpiryLabel(t.valid_days))}</span>`:"永久"}</td>
    <td class="actions"><button class="secondary small" data-action="tag-edit" data-id="${escapeHtml(t.id)}">編輯</button>${canTagDelete()?`<button class="danger small" data-action="tag-delete" data-id="${escapeHtml(t.id)}">刪除</button>`:""}</td></tr>`;
  return `${pageHead("標籤",`共 ${all.length} 個標籤。時效標籤貼上後過了天數會自動失效；活動報到、課程繳費的標籤由系統自動貼。`,actions)}
    <div class="toolbar" style="margin-bottom:14px"><input id="tagSearch" class="search" type="search" placeholder="搜尋標籤名稱" value="${escapeHtml(tagView.q)}" autocomplete="off">
      ${sel("tagExpiry",tagView.expiry,[["","全部時效"],["permanent","永久標籤"],["temporary","暫時性標籤"]])}${sel("tagCategory",tagView.category,[["","全部分類"],...cats.map(c=>[c,c]),["none","未分類"]])}<span class="muted" id="tagShown"></span></div>
    <div class="notice" id="tagBulk" ${tagPick.size?"":"hidden"}>已選 <strong id="tagPickCount">${tagPick.size}</strong> 個標籤　${canTagExport()?`<button class="small" data-action="tag-members-export">匯出名單</button> `:""}<button class="secondary small" data-action="tag-bulk-category">設定分類</button> ${canTagDelete()?`<button class="danger small" data-action="tag-bulk-delete">刪除</button> `:""}<button class="link" data-action="tag-pick-clear">取消選取</button></div>
    <div class="table-wrap"><table><thead><tr><th><input type="checkbox" id="tagPickAll" aria-label="全選目前顯示的標籤"></th><th>標籤名稱</th><th>分類</th><th>貼標人數</th><th>時效</th><th>動作</th></tr></thead><tbody>${all.map(row).join("")||`<tr><td colspan="6" class="empty">還沒有標籤</td></tr>`}</tbody></table></div>`;
}
function filterTagRows(){
  const shown=new Set(filterTags(tagList(),tagView).map(t=>String(t.id))); let n=0;
  document.querySelectorAll("[data-tag-row]").forEach(tr=>{ tr.hidden=!shown.has(tr.dataset.tagRow); if(!tr.hidden)n++; });
  const el=$("#tagShown"); if(el) el.textContent=`顯示 ${n}／${document.querySelectorAll("[data-tag-row]").length} 個`;
}
function updateTagBulk(){ const bar=$("#tagBulk"); if(bar){ bar.hidden=!tagPick.size; $("#tagPickCount").textContent=tagPick.size; } }
const tagById=id=>tagList().find(t=>String(t.id)===String(id));
async function refreshTags(msg){ if(live) await loadLiveData(); else persist(); render(); if(msg) toast(msg); }

function tagCreateForm(){
  const cats=[...new Set(tagList().map(t=>t.category).filter(Boolean))];
  modal(`<h2>建立標籤</h2><form id="tagCreateForm">
    <div class="field"><label>標籤名稱（一行一個，最多 100 個、每個 40 字內）</label><textarea name="names" id="tagNames" placeholder="區域_桃園市&#10;完成問卷&#10;2026_春節小禮" required></textarea></div>
    <div class="field" style="margin-top:12px"><label>標籤時效（這一批共用）</label><div class="actions"><label><input type="radio" name="expiry" value="permanent" checked> 永久</label><label><input type="radio" name="expiry" value="temporary"> 貼標後 <input name="valid_days" type="number" min="1" max="3650" style="width:90px"> 天內有效</label></div></div>
    <div class="field" style="margin-top:12px"><label>分類（選填，20 字內；例如：區域、來源、問卷）</label><input name="category" maxlength="20" list="tagCats"><datalist id="tagCats">${cats.map(c=>`<option value="${escapeHtml(c)}">`).join("")}</datalist></div>
    <p class="muted" id="tagCreateNote"></p>
    <div class="actions"><button id="tagCreateBtn">新增標籤</button><button type="button" class="secondary" data-action="close-modal">取消</button></div></form>`);
}
function updateTagCreateCount(){ const p=parseTagNames($("#tagNames")?.value||""); $("#tagCreateBtn").textContent=`新增 ${p.names.length} 個標籤`; $("#tagCreateNote").textContent=p.errors.join("；"); }
async function saveTagCreate(data){
  const p=parseTagNames(data.names); if(p.errors.length) return toast(p.errors[0]); if(!p.names.length) return toast("請至少輸入一個標籤名稱");
  let valid_days=null; if(data.expiry==="temporary"){ const d=parseValidDays(data.valid_days); if(d.error||d.value==null) return toast(d.error||"請填有效天數"); valid_days=d.value; }
  const category=(data.category||"").trim()||null, exist=new Set(tagList().map(t=>t.name));
  const fresh=p.names.filter(n=>!exist.has(n)), skipped=p.names.length-fresh.length;
  if(!fresh.length) return toast("這些標籤都已經存在");
  if(live){ const {error}=await supabase.from("tags").insert(fresh.map(name=>({name,valid_days,category}))); if(error) return toast("建立失敗："+error.message); }
  else { state.tagDefs=[...(state.tagDefs||[]),...fresh.map(name=>({name,valid_days,category,created_at:new Date().toISOString()}))]; }
  audit("建立標籤",fresh.join("、").slice(0,80)); closeModal(); refreshTags(`已新增 ${fresh.length} 個標籤${skipped?`（${skipped} 個已存在，略過）`:""}`);
}
function tagEditForm(id){
  const t=tagById(id); if(!t) return toast("找不到這個標籤");
  modal(`<h2>編輯標籤</h2><form id="tagEditForm"><input type="hidden" name="tag_id" value="${escapeHtml(t.id)}">
    <div class="form-grid"><div class="field full"><label>標籤名稱</label><input name="name" maxlength="40" value="${escapeHtml(t.name)}" required></div>
    <div class="field"><label>時效天數（空白＝永久）</label><input name="valid_days" type="number" min="1" max="3650" value="${t.valid_days||""}"></div>
    <div class="field"><label>分類（空白＝未分類）</label><input name="category" maxlength="20" value="${escapeHtml(t.category||"")}"></div></div>
    <p class="muted">改時效只影響之後貼上的人；已經貼上的照原本的到期日。目前貼在 ${t.member_count} 位會員身上。</p>
    <div class="actions"><button>儲存</button><button type="button" class="secondary" data-action="close-modal">取消</button></div></form>`);
}
async function saveTagEdit(data){
  const t=tagById(data.tag_id); if(!t) return toast("找不到這個標籤");
  const name=data.name.trim(), d=parseValidDays(data.valid_days), category=(data.category||"").trim()||null;
  if(!name||name.length>40) return toast("標籤名稱要 1～40 字"); if(d.error) return toast(d.error);
  if(name!==t.name&&tagList().some(x=>x.name===name)) return toast("已經有同名的標籤");
  if(live){ const {error}=await supabase.from("tags").update({name,valid_days:d.value,category}).eq("id",t.id); if(error) return toast("儲存失敗："+error.message); }
  else {
    state.tagDefs=(state.tagDefs||[]).filter(x=>x.name!==t.name).concat({name,valid_days:d.value,category,created_at:t.created_at||new Date().toISOString()});
    if(name!==t.name) for(const c of state.contacts){ if((c.tags||[]).includes(t.name)) c.tags=c.tags.map(x=>x===t.name?name:x); if(c.tag_expires?.[t.name]){ c.tag_expires[name]=c.tag_expires[t.name]; delete c.tag_expires[t.name]; } }
  }
  audit("修改標籤",name); closeModal(); refreshTags("已儲存");
}
function tagDeleteConfirm(ids){
  if(!canTagDelete()) return toast("刪除標籤只有總管理可以操作");
  const ts=ids.map(tagById).filter(Boolean); if(!ts.length) return;
  const people=ts.reduce((s,t)=>s+t.member_count,0);
  modal(`<h2>刪除 ${ts.length} 個標籤</h2><p>${ts.slice(0,20).map(t=>`<span class="pill">${escapeHtml(t.name)}</span>`).join(" ")}${ts.length>20?` 等 ${ts.length} 個`:""}</p>
    <div class="notice">會從 ${people} 人次的會員身上一起拿掉，不能復原。活動報到、課程繳費的標籤之後有人報到／繳費時會自動再建立。</div>
    <div class="actions"><button class="danger" data-action="tag-delete-go" data-ids="${escapeHtml(JSON.stringify(ts.map(t=>t.id)))}">確定刪除</button><button class="secondary" data-action="close-modal">取消</button></div>`);
}
async function deleteTags(ids){
  if(!canTagDelete()) return toast("刪除標籤只有總管理可以操作");
  const ts=ids.map(tagById).filter(Boolean);
  if(live){ const {error}=await supabase.from("tags").delete().in("id",ts.map(t=>t.id)); if(error) return toast("刪除失敗："+error.message); }
  else { const names=new Set(ts.map(t=>t.name)); state.tagDefs=(state.tagDefs||[]).filter(t=>!names.has(t.name)); for(const c of state.contacts){ c.tags=(c.tags||[]).filter(n=>!names.has(n)); for(const n of names) if(c.tag_expires) delete c.tag_expires[n]; } }
  ts.forEach(t=>tagPick.delete(t.id)); audit("刪除標籤",ts.map(t=>t.name).join("、").slice(0,80)); closeModal(); refreshTags(`已刪除 ${ts.length} 個標籤`);
}
function tagBulkCategoryForm(){
  modal(`<h2>設定分類</h2><form id="tagCategoryForm"><p>套用到已選的 ${tagPick.size} 個標籤。</p><div class="field"><label>分類（空白＝改成未分類）</label><input name="category" maxlength="20"></div>
    <div class="actions" style="margin-top:12px"><button>套用</button><button type="button" class="secondary" data-action="close-modal">取消</button></div></form>`);
}
async function saveTagBulkCategory(data){
  const category=(data.category||"").trim()||null, ts=[...tagPick].map(tagById).filter(Boolean);
  if(live){ const {error}=await supabase.from("tags").update({category}).in("id",ts.map(t=>t.id)); if(error) return toast("儲存失敗："+error.message); }
  else for(const t of ts){ const d=(state.tagDefs||=[]).find(x=>x.name===t.name); if(d) d.category=category; else state.tagDefs.push({name:t.name,valid_days:null,category,created_at:t.created_at||new Date().toISOString()}); }
  audit("設定標籤分類",`${ts.length} 個 → ${category||"未分類"}`); closeModal(); refreshTags("已套用分類");
}
function exportTags(){
  download(`標籤_${new Date().toISOString().slice(0,10)}.csv`,toCsv(filterTags(tagList(),tagView).map(t=>({name:t.name,valid_days:t.valid_days||"",category:t.category||"",member_count:t.member_count})),
    // 欄位名稱用中文；「標籤名稱、時效天數、分類」匯入時也認得，匯出的檔案改完可以直接匯回來（貼標人數匯入時會略過）
    [["標籤名稱","name"],["時效天數","valid_days"],["分類","category"],["貼標人數","member_count"]]),"text/csv;charset=utf-8");
}
function tagImportForm(){
  tagImport=null;
  modal(`<h2>匯入標籤 CSV</h2><p class="muted">第一列是欄位名稱：<code>name</code>（必填，40 字內）、<code>valid_days</code>（1～3650 天，空白＝永久）、<code>category</code>（分類）。檔案裡沒有的欄位不會改動既有標籤；一次最多 1000 列。同名標籤會更新，新的會建立。</p>
    <p><button class="link" data-action="tag-template">下載 CSV 範本</button></p>
    <div class="field"><label>選擇 CSV 檔</label><input type="file" id="tagCsvFile" accept=".csv,text/csv"></div><div id="tagImportPreview" style="margin-top:12px"></div>`);
}
async function readTagCsv(file){
  if(!file) return;
  const r=parseTagCsv(parseCsv((await file.text()).replace(/^﻿/,""))), names=new Set(tagList().map(t=>t.name));
  tagImport=r.errors.length?null:r.rows;
  const add=r.rows.filter(x=>!names.has(x.name)).length;
  $("#tagImportPreview").innerHTML=r.errors.length?`<div class="notice">有 ${r.errors.length} 個問題，請修正後再選一次檔案：<br>${r.errors.slice(0,10).map(escapeHtml).join("<br>")}</div>`
    :`<p>共 ${r.rows.length} 列：新增 <strong>${add}</strong> 個、更新 <strong>${r.rows.length-add}</strong> 個。</p><div class="actions"><button data-action="tag-import-go">確定匯入</button><button class="secondary" data-action="close-modal">取消</button></div>`;
}
async function runTagImport(){
  if(!tagImport?.length) return;
  if(live){
    const groups=new Map(); for(const r of tagImport){ const k=Object.keys(r).sort().join(); groups.set(k,[...(groups.get(k)||[]),r]); }
    for(const rows of groups.values()){ const {error}=await supabase.from("tags").upsert(rows,{onConflict:"name"}); if(error) return toast("匯入失敗："+error.message); }
  } else for(const r of tagImport){ const d=(state.tagDefs||=[]).find(x=>x.name===r.name); if(d) Object.assign(d,r); else state.tagDefs.push({valid_days:null,category:null,...r,created_at:new Date().toISOString()}); }
  audit("匯入標籤",`${tagImport.length} 列`); const n=tagImport.length; tagImport=null; closeModal(); refreshTags(`已匯入 ${n} 個標籤`);
}
function tagMembers(id){
  const t=tagById(id); if(!t) return;
  const people=myContacts().filter(c=>!c.anonymized_at&&(c.tags||[]).includes(t.name));
  modal(`<h2>${escapeHtml(t.name)}</h2><p class="muted">${people.length} 位會員${t.valid_days?`・${escapeHtml(tagExpiryLabel(t.valid_days))}內有效`:""}</p>
    <div class="table-wrap" style="max-height:55vh"><table style="min-width:0"><thead><tr><th>會員</th><th>區域</th><th></th></tr></thead><tbody>${people.slice(0,500).map(c=>`<tr><td><strong>${escapeHtml(c.name)}</strong> <span class="muted">${escapeHtml(c.member_no||"")}</span></td><td>${escapeHtml(c.region_name||regionName(c.region_id))}</td><td><button class="secondary small" data-action="tag-untag-one" data-id="${escapeHtml(t.id)}" data-contact="${c.id}">撕下</button></td></tr>`).join("")||`<tr><td colspan="3" class="empty">沒有會員有這個標籤</td></tr>`}</tbody></table></div>
    ${people.length>500?`<p class="muted">只列前 500 位</p>`:""}<div class="actions" style="margin-top:12px">${canTagExport()&&people.length?`<button data-action="tag-export-one" data-id="${escapeHtml(t.id)}">匯出名單 CSV</button>`:""}<button class="secondary" data-action="close-modal">關閉</button></div>`);
}
// 2026-11-22 依標籤匯出會員名單（分眾）：勾幾個標籤 → 選「有任一個」或「全部都有」→ 下載 CSV。
// 名單含會員個資，和會員資料頁的「匯出 CSV」一樣只給總管理（之後 2B 的「會員資料庫下載」權限可以再開放）。
// 資料來自畫面上已載入的會員（雲端是 contacts_safe），手機、Email 依登入者的權限顯示。
// 標籤名單匯出：總管理，或有「標籤名單匯出」權限的工作人員（工作人員匯出只給限定欄位，見 tagExportDownload）
const canTagExport=()=>isAdmin()||hasPlatformPerm(who(),"tag_export");
// 刪除標籤（標籤定義本身）：只有總管理。資料庫端由 tags_admin_delete 政策把關（2026-12-16 SQL）
const canTagDelete=()=>isAdmin();
function tagSegment(names,mode){
  return myContacts().filter(c=>!c.anonymized_at).filter(c=>{ const has=new Set(c.tags||[]); return mode==="all"?names.every(n=>has.has(n)):names.some(n=>has.has(n)); });
}
function tagExportForm(ids){
  if(!canTagExport()) return toast("匯出會員名單只有總管理可以操作");
  const names=ids.map(tagById).filter(Boolean).map(t=>t.name); if(!names.length) return toast("請先勾選標籤");
  modal(`<h2>依標籤匯出名單</h2><form id="tagExportForm"><input type="hidden" name="names" value="${escapeHtml(JSON.stringify(names))}">
    <p>已選標籤：${names.map(n=>`<span class="pill">${escapeHtml(n)}</span>`).join(" ")}</p>
    ${names.length>1?`<div class="field"><label>條件</label><div class="actions"><label><input type="radio" name="mode" value="any" checked> 有任一個標籤</label><label><input type="radio" name="mode" value="all"> 這些標籤全部都有</label></div></div>`:`<input type="hidden" name="mode" value="any">`}
    <p class="notice" id="tagExportCount"></p>
    <small class="muted">檔案含會員個資，用完請刪除，不要轉寄到私人信箱或公開群組。</small>
    <div class="actions" style="margin-top:12px"><button>匯出 CSV</button><button type="button" class="secondary" data-action="close-modal">取消</button></div></form>`);
  tagExportCount();
}
function tagExportCount(){
  const f=$("#tagExportForm"), el=$("#tagExportCount"); if(!f||!el) return;
  const names=JSON.parse(f.elements.names.value), mode=f.querySelector("[name=mode]:checked")?.value||f.elements.mode.value;
  el.textContent=`符合的會員：${tagSegment(names,mode).length} 位`;
}
function tagExportDownload(f){
  if(!canTagExport()) return toast("匯出會員名單只有總管理或有「標籤名單匯出」權限的人可以操作");
  const names=JSON.parse(f.elements.names.value), mode=f.querySelector("[name=mode]:checked")?.value||f.elements.mode.value;
  const people=tagSegment(names,mode); if(!people.length) return toast("沒有符合條件的會員");
  const LINE={active:"可聯絡",blocked:"已封鎖",unlinked:"未綁定",unknown:"未知"};
  let rows,cols;
  if(isAdmin()){
    rows=people.map(c=>({member_no:c.member_no||"",name:c.name||"",gender:c.gender||"",region:c.region_name||regionName(c.region_id),city:c.residence_city||"",
      phone:c.phone?(String(c.phone).includes("*")?c.phone:displayPhone(c.phone)):"",email:fullPii()?(c.email||""):"",line:LINE[c.line_status]||c.line_status||"",
      matched:(c.tags||[]).filter(t=>names.includes(t)).join("、"),tags:(c.tags||[]).join("、")}));
    cols=[["會員編號","member_no"],["姓名","name"],["性別","gender"],["區域","region"],["居住縣市","city"],["手機","phone"],...(fullPii()?[["Email","email"]]:[]),["LINE 狀態","line"],["符合的標籤","matched"],["全部標籤","tags"]];
  }else{
    // 被授權的工作人員：只給編號、姓名、性別、區域（不含年齡、手機、Email、地址、身分證、其他標籤）
    rows=people.map(c=>({member_no:c.member_no||"",name:c.name||"",gender:c.gender||"",region:c.region_name||regionName(c.region_id)}));
    cols=[["會員編號","member_no"],["姓名","name"],["性別","gender"],["區域","region"]];
  }
  const label=names.length===1?names[0]:`${names.length}個標籤_${mode==="all"?"全部都有":"任一"}`;
  download(`標籤名單_${label.replace(/[\/:*?"<>|]/g,"_")}_${localToday()}.csv`,rowsToCsv(rows,cols),"text/csv;charset=utf-8");
  audit("匯出標籤名單",`${names.join("、")}（${mode==="all"?"全部都有":"任一"}）${rows.length} 位`);
  closeModal(); toast(`已匯出 ${rows.length} 位`);
}
function tagAssignForm(){
  tagAssign=null; const all=tagList().sort((a,b)=>a.name.localeCompare(b.name,"zh-Hant"));
  if(!all.length) return toast("請先建立標籤");
  modal(`<h2>批次貼標／撕標</h2><form id="tagAssignForm">
    <div class="form-grid"><div class="field"><label>標籤</label><select name="tag_id">${all.map(t=>`<option value="${escapeHtml(t.id)}">${escapeHtml(t.name)}${t.valid_days?`（${t.valid_days} 天）`:""}</option>`).join("")}</select></div>
    <div class="field"><label>動作</label><select name="mode"><option value="add">貼上標籤</option><option value="remove">撕下標籤</option></select></div>
    <div class="field full"><label>會員（一行一位：會員編號、手機或姓名；可以直接從 Excel 貼一整欄）</label><textarea name="keys" required placeholder="T0001&#10;0912345678&#10;王小美"></textarea></div></div>
    <div id="tagAssignPreview" style="margin-top:10px"></div>
    <div class="actions" style="margin-top:12px"><button>檢查名單</button><button type="button" class="secondary" data-action="close-modal">取消</button></div></form>`);
}
function previewTagAssign(data){
  const t=tagById(data.tag_id); if(!t) return toast("請選擇標籤");
  const r=matchContactsByKeys(myContacts().filter(c=>!c.anonymized_at),data.keys);
  tagAssign={tag:t,mode:data.mode==="remove"?"remove":"add",contacts:r.matched};
  const verb=tagAssign.mode==="add"?"貼上":"撕下";
  $("#tagAssignPreview").innerHTML=`<div class="notice">找到 <strong>${r.matched.length}</strong> 位會員，將${verb}「${escapeHtml(t.name)}」${tagAssign.mode==="add"&&t.valid_days?`（${t.valid_days} 天後失效）`:""}。
    ${r.missing.length?`<br>找不到 ${r.missing.length} 筆：${r.missing.slice(0,15).map(escapeHtml).join("、")}${r.missing.length>15?"…":""}`:""}
    ${r.ambiguous.length?`<br>同名不只一位（請改填會員編號）：${r.ambiguous.slice(0,15).map(escapeHtml).join("、")}`:""}</div>
    ${r.matched.length?`<button type="button" data-action="tag-assign-go">確定${verb} ${r.matched.length} 位</button>`:""}`;
}
async function applyTagAssign(){
  const a=tagAssign; if(!a?.contacts.length) return;
  const ids=a.contacts.map(c=>c.id), expires_at=tagExpiresAt(a.tag.valid_days);
  if(live){
    for(let i=0;i<ids.length;i+=200){ const part=ids.slice(i,i+200);
      const {error}=a.mode==="add"?await supabase.from("contact_tags").upsert(part.map(contact_id=>({contact_id,tag_id:a.tag.id,expires_at})),{onConflict:"contact_id,tag_id"})
        :await supabase.from("contact_tags").delete().eq("tag_id",a.tag.id).in("contact_id",part);
      if(error) return toast("處理失敗："+error.message); }
  } else for(const c of state.contacts.filter(c=>ids.includes(c.id))){
    c.tag_expires||={};
    if(a.mode==="add"){ if(!(c.tags||[]).includes(a.tag.name)) c.tags=[...(c.tags||[]),a.tag.name]; if(expires_at) c.tag_expires[a.tag.name]=expires_at; else delete c.tag_expires[a.tag.name]; }
    else { c.tags=(c.tags||[]).filter(n=>n!==a.tag.name); delete c.tag_expires[a.tag.name]; }
  }
  audit(a.mode==="add"?"批次貼標":"批次撕標",`${a.tag.name}・${ids.length} 位`); tagAssign=null; closeModal(); refreshTags(`已${a.mode==="add"?"貼上":"撕下"} ${ids.length} 位`);
}
async function untagOne(tagId,contactId){
  const t=tagById(tagId); if(!t) return;
  if(live){ const {error}=await supabase.from("contact_tags").delete().eq("tag_id",t.id).eq("contact_id",contactId); if(error) return toast("處理失敗："+error.message); await loadLiveData(); }
  else { const c=state.contacts.find(x=>x.id===contactId); if(c){ c.tags=(c.tags||[]).filter(n=>n!==t.name); if(c.tag_expires) delete c.tag_expires[t.name]; } persist(); }
  audit("撕下標籤",t.name); render(); tagMembers(tagId); toast("已撕下");
}

// ── 會員資料頁的標籤（只有總管理；參考 MAAC 聯絡人檔案）──
// 直接看到全部標籤、每個標籤旁 ✕ 撕下；「＋ 增加標籤」開選單：搜尋、一次勾最多 10 個，也能當場建立新標籤並勾選。
let ctag=null; // {contactId, picked:Set(標籤名稱), q}
function contactTagBox(raw){
  const tags=raw.tags||[];
  return `<div class="tag-box contact-tags"><div class="tag-head"><strong>標籤（${tags.length}）</strong><button class="link" data-action="ctag-open" data-id="${raw.id}">＋ 增加標籤</button></div>
    <div>${tags.length?tags.map(t=>`<span class="pill tag-x">${escapeHtml(t)}<button type="button" data-action="ctag-remove" data-id="${raw.id}" data-name="${escapeHtml(t)}" aria-label="撕下 ${escapeHtml(t)}" title="撕下">✕</button></span>`).join(""):`<span class="muted">還沒有標籤</span>`}</div></div>`;
}
// 同名標籤（例如系統自動貼標用的）可能不只一個；貼標優先用手動建立的那個
const tagsNamed=name=>tagList().filter(t=>t.name===name);
const tagForName=name=>{ const ts=tagsNamed(name); return ts.find(t=>!t.is_system)||ts[0]; };
function ctagOpen(contactId,picked=[]){
  ctag={contactId,picked:new Set(picked),q:""};
  modal(`<h2>選擇要貼上的標籤</h2>
    <input id="ctagSearch" class="search" type="search" placeholder="搜尋分類或標籤名稱" autocomplete="off" style="width:100%">
    <div id="ctagChosen" class="ctag-chosen"></div>
    <div id="ctagList" class="ctag-list"></div>
    <p><button class="link" data-action="ctag-new">＋ 新增標籤</button></p>
    <div class="ctag-foot"><span id="ctagCount" class="muted"></span><div class="actions"><button type="button" class="secondary" data-action="ctag-cancel">取消</button><button type="button" id="ctagApply" data-action="ctag-apply">確認</button></div></div>`);
  renderCtag(); $("#ctagSearch")?.focus();
}
function renderCtag(list=true){
  if(!ctag||!$("#ctagList")) return;
  const raw=list?myContacts().find(c=>c.id===ctag.contactId):null, opts=list?tagPickerOptions(tagList(),ctag.q,raw?.tags||[]):[];
  $("#ctagChosen").innerHTML=[...ctag.picked].map(n=>`<span class="pill tag-x">${escapeHtml(n)}<button type="button" data-action="ctag-unpick" data-name="${escapeHtml(n)}" aria-label="取消勾選 ${escapeHtml(n)}">✕</button></span>`).join("");
  if(list) $("#ctagList").innerHTML=opts.length?opts.slice(0,300).map(t=>`<label class="ctag-row"><input type="checkbox" data-ctag="${escapeHtml(t.name)}" ${ctag.picked.has(t.name)?"checked":""}><span>${escapeHtml(t.name)}${t.valid_days?` <span class="pill warn">${escapeHtml(tagExpiryLabel(t.valid_days))}</span>`:""}</span><small class="muted">${escapeHtml(t.category||"未分類")}</small></label>`).join("")+(opts.length>300?`<p class="muted">還有 ${opts.length-300} 個，請用搜尋縮小範圍</p>`:"")
    :`<p class="muted">${ctag.q?"找不到符合的標籤，可以按下方「＋ 新增標籤」建立":"這位會員已經有全部的標籤了"}</p>`;
  $("#ctagCount").textContent=`已選 ${ctag.picked.size} / ${TAG_PICK_MAX} 個標籤`;
  $("#ctagApply").disabled=!ctag.picked.size;
}
function ctagToggle(box){
  const n=box.dataset.ctag;
  if(box.checked){ if(ctag.picked.size>=TAG_PICK_MAX){ box.checked=false; return toast(`一次最多選 ${TAG_PICK_MAX} 個標籤`); } ctag.picked.add(n); }
  else ctag.picked.delete(n);
  renderCtag(false); // 只更新上方已選與計數，清單不重畫，捲動位置不跳
}
function ctagCreateForm(){
  const cats=[...new Set(tagList().map(t=>t.category).filter(Boolean))];
  modal(`<form id="ctagCreateForm"><h2><button type="button" class="link" data-action="ctag-back" aria-label="返回">‹</button> 建立標籤</h2>
    <div class="field"><label>標籤名稱（一行一個，最多 100 個、每個 40 字內）</label><textarea name="names" id="ctagNames" required placeholder="請輸入標籤名稱，一行一個"></textarea><small class="muted" id="ctagNamesNote"></small></div>
    <div class="field" style="margin-top:12px"><label>標籤時效（這一批共用）</label><div class="actions"><label><input type="radio" name="expiry" value="permanent" checked> 永久</label><label><input type="radio" name="expiry" value="temporary"> 貼標後 <input name="valid_days" type="number" min="1" max="3650" style="width:90px"> 天內有效</label></div></div>
    <div class="field" style="margin-top:12px"><label>分類（選填，20 字內）</label><input name="category" maxlength="20" list="ctagCats"><datalist id="ctagCats">${cats.map(c=>`<option value="${escapeHtml(c)}">`).join("")}</datalist></div>
    <div class="actions" style="margin-top:14px"><button type="button" class="secondary" data-action="ctag-back">返回</button><button id="ctagCreateBtn" disabled>建立並勾選</button></div></form>`);
  $("#ctagNames")?.focus();
}
function updateCtagNames(){
  const p=parseTagNames($("#ctagNames")?.value||""), room=TAG_PICK_MAX-ctag.picked.size;
  $("#ctagNamesNote").textContent=p.errors.length?p.errors.join("；"):p.names.length?`共 ${p.names.length} 個${p.names.length>room?`，但只能再勾 ${room} 個（一次最多 ${TAG_PICK_MAX} 個）`:""}`:"";
  $("#ctagCreateBtn").disabled=!p.names.length||!!p.errors.length||p.names.length>room;
}
async function saveCtagCreate(data){
  if(!ctag) return;
  const p=parseTagNames(data.names); if(p.errors.length) return toast(p.errors[0]); if(!p.names.length) return toast("請至少輸入一個標籤名稱");
  if(ctag.picked.size+p.names.length>TAG_PICK_MAX) return toast(`一次最多選 ${TAG_PICK_MAX} 個標籤`);
  let valid_days=null; if(data.expiry==="temporary"){ const d=parseValidDays(data.valid_days); if(d.error||d.value==null) return toast(d.error||"請填有效天數"); valid_days=d.value; }
  const category=(data.category||"").trim()||null, exist=new Set(tagList().map(t=>t.name)), fresh=p.names.filter(n=>!exist.has(n));
  if(fresh.length){
    if(live){ const {error}=await supabase.from("tags").insert(fresh.map(name=>({name,valid_days,category}))); if(error) return toast("建立失敗："+error.message); await loadLiveData(); }
    else { state.tagDefs=[...(state.tagDefs||[]),...fresh.map(name=>({name,valid_days,category,created_at:new Date().toISOString()}))]; persist(); }
    audit("建立標籤",fresh.join("、").slice(0,80));
  }
  const owned=new Set(myContacts().find(c=>c.id===ctag.contactId)?.tags||[]), add=p.names.filter(n=>!owned.has(n));
  ctagOpen(ctag.contactId,[...ctag.picked,...add]);
  toast(fresh.length?`成功新增 ${fresh.length} 個標籤${fresh.length<p.names.length?`（${p.names.length-fresh.length} 個已存在，直接勾選）`:""}`:"這些標籤都已經存在，已幫你勾選");
}
async function applyCtag(){
  if(!ctag?.picked.size) return;
  const id=ctag.contactId, raw=myContacts().find(c=>c.id===id); if(!raw) return toast("找不到這位會員");
  const picks=[...ctag.picked].map(n=>tagForName(n)).filter(Boolean); if(!picks.length) return toast("找不到選取的標籤，請重新整理");
  const btn=$("#ctagApply"); if(btn){ btn.disabled=true; btn.textContent="貼標中…"; }
  if(live){
    const {error}=await supabase.from("contact_tags").upsert(picks.map(t=>({contact_id:id,tag_id:t.id,expires_at:tagExpiresAt(t.valid_days)})),{onConflict:"contact_id,tag_id"});
    if(error){ if(btn){ btn.disabled=false; btn.textContent="確認"; } return toast("貼標失敗："+error.message); }
    await loadLiveData();
  } else {
    const c=state.contacts.find(x=>x.id===id); c.tag_expires||={};
    for(const t of picks){ if(!(c.tags||[]).includes(t.name)) c.tags=[...(c.tags||[]),t.name]; const at=tagExpiresAt(t.valid_days); if(at) c.tag_expires[t.name]=at; else delete c.tag_expires[t.name]; }
    persist();
  }
  audit("貼上標籤",`${raw.member_no||""}・${picks.map(t=>t.name).join("、")}`.slice(0,80)); ctag=null; render(); viewContact(id); toast(`已貼上 ${picks.length} 個標籤`);
}
// 用 CRM 自己的確認視窗，不用瀏覽器的 confirm()：Chrome 若被勾過「防止這個網頁產生其他對話方塊」，confirm() 會直接當成取消，按 ✕ 就像沒反應。
function removeCtagConfirm(contactId,name){
  const raw=myContacts().find(c=>c.id===contactId); if(!raw) return toast("找不到這位會員");
  modal(`<h2>撕下標籤</h2><p>要把「<strong>${escapeHtml(name)}</strong>」從 ${escapeHtml(raw.name)} 身上撕下嗎？</p><p class="muted">只會拿掉這位會員身上的標籤，標籤本身和其他會員不受影響。</p>
    <div class="actions"><button class="danger" id="ctagRemoveGo" data-action="ctag-remove-go" data-id="${escapeHtml(contactId)}" data-name="${escapeHtml(name)}">撕下</button><button type="button" class="secondary" data-action="view-contact" data-id="${escapeHtml(contactId)}">取消</button></div>`);
}
async function removeCtag(contactId,name){
  const raw=myContacts().find(c=>c.id===contactId); if(!raw) return;
  const go=$("#ctagRemoveGo"); if(go){ go.disabled=true; go.textContent="撕下中…"; }
  if(live){
    const ids=tagsNamed(name).map(t=>t.id); if(!ids.length){ viewContact(contactId); return toast("找不到這個標籤，請重新整理"); }
    const {data,error}=await supabase.from("contact_tags").delete().eq("contact_id",contactId).in("tag_id",ids).select("tag_id");
    if(error){ viewContact(contactId); return toast("撕下失敗："+error.message); }
    // 資料庫沒報錯但一筆都沒刪到（例如權限不足），不要假裝成功
    if(!data?.length){ viewContact(contactId); return toast("沒有撕下任何標籤，可能沒有權限或資料已變更，請重新整理"); }
    await loadLiveData();
  } else { const c=state.contacts.find(x=>x.id===contactId); c.tags=(c.tags||[]).filter(n=>n!==name); if(c.tag_expires) delete c.tag_expires[name]; persist(); }
  audit("撕下標籤",`${raw.member_no||""}・${name}`.slice(0,80)); render(); viewContact(contactId); toast("已撕下");
}
function contactRows(rows){ return rows.map(c=>{ const pd=String(c.phone||"").replace(/\D/g,""); const pl=pd.startsWith("886")?"0"+pd.slice(3):pd; return `<tr class="clickable" data-action="view-contact" data-id="${c.id}" data-search="${escapeHtml([c.member_no,c.name,c.display_name,...(c.tags||[]),c.phone,pd,pl].join(" ").toLowerCase())}"><td class="member-no">${escapeHtml(c.member_no||"")}</td><td><strong>${escapeHtml(c.name)}</strong>${c.merge_hint?` <span class="pill merge-hint" title="${escapeHtml(c.merge_hint)}">待合併</span>`:""}<br><small>${escapeHtml(c.display_name)}</small></td><td>${escapeHtml(c.gender||"—")}／${c.age??"—"}</td><td>${escapeHtml(c.region_name||regionName(c.region_id))}</td><td>${escapeHtml(showPhone(c.phone))}</td><td>${tagPills(c.tags)}</td><td><span class="pill ${c.line_status!=="active"?"off":""}">${({active:"可聯絡",blocked:"已封鎖"})[c.line_status]||"未綁定"}</span></td><td><span class="pill ${c.marketing_consent?"":"off"}">${c.marketing_consent?"已同意":"未同意"}</span></td></tr>`;}).join(""); }

function viewContact(id){
  const raw=myContacts().find(c=>c.id===id); if(!raw)return toast("找不到這位會員，或你沒有權限查看");
  const c=visibleContact(raw,fullPii()?"admin":viewer().role,{phone:phoneOk()}); const age=raw.age??ageFrom(raw.birth_date);
  const history=recentRegistrations(myRegistrations().filter(r=>r.contact_id===id).map(r=>({...r,event:state.events.find(e=>e.id===r.event_id)})));
  const line=(label,value)=>`<div class="kpi-line"><span>${label}</span><strong>${escapeHtml(value||"—")}</strong></div>`;
  const nid=c.national_id_masked?`${escapeHtml(c.national_id_masked)}${isAdmin()?` <button class="link" data-action="reveal-nid" data-id="${id}">查看</button>`:""}`:"—";
  modal(`<div class="profile-head"><div class="avatar" aria-hidden="true">${escapeHtml((c.name||"?").slice(0,1))}</div><div><h2>${escapeHtml(c.name)}</h2><p class="muted">${raw.line_user_id||raw.line_status==="active"?`已綁定 LINE${c.display_name?`（${escapeHtml(c.display_name)}）`:""}`:"尚未綁定 LINE"}</p></div></div>
    ${line("會員編號",c.member_no)}${line("性別",c.gender)}${c.birth_date?line("出生年月日",`${c.birth_date}（${age} 歲）`):line("生日",c.birth_md?c.birth_md.replace("-","月")+"日":"")}${line("區域",c.region_name||regionName(c.region_id))}${line("居住縣市",c.residence_city)}${line("手機",showPhone(c.phone))}${line("Email",c.email)}${line("地址",c.address)}<div class="kpi-line"><span>接收活動訊息</span><strong>${raw.marketing_consent?"已同意":"未同意（LINE 群發不會發給他）"}</strong></div>
    ${raw.emergency_name?line("緊急聯絡人",[raw.emergency_name,raw.emergency_relation].filter(Boolean).join("／")+(c.emergency_phone?`・${showPhone(c.emergency_phone)}`:"")):""}
    ${raw.merge_hint?`<div class="notice merge-hint">待合併：${escapeHtml(raw.merge_hint)}${canManageMembers()?"（到「編輯資料」確認後清除）":""}</div>`:""}
    <div class="kpi-line"><span>身分證／護照</span><strong id="nidValue">${nid}</strong></div>${isAdmin()?line("LINE UID",raw.line_user_id||"未綁定"):""}${line("備註",c.notes)}${canTags()?contactTagBox(raw):(raw.tags||[]).length?`<details class="tag-box"><summary>標籤與參加紀錄（${raw.tags.length}）</summary><div>${raw.tags.map(t=>`<span class="pill">${escapeHtml(t)}</span>`).join(" ")}</div></details>`:""}
    <h3>活動與課程</h3>${history.length?`<ul class="plain">${history.map(h=>`<li>${escapeHtml(h.event?.title||"已刪除的活動")}・${({attended:"已參加",registered:"已報名",cancelled:"已取消",absent:"未出席"})[h.attendance_status]||h.attendance_status}</li>`).join("")}</ul>`:`<p class="muted">尚無紀錄</p>`}
    ${isAdmin()&&SPONSORSHIPS_ENABLED?sponsorBlock(id):""}
    ${canManageMembers()?`<div class="actions"><button data-action="edit-contact" data-id="${id}">編輯資料</button>${isAdmin()?`<button class="secondary" data-action="student-link" data-id="${id}">學員登入連結</button><button class="danger" data-action="delete-contact" data-id="${id}">刪除會員</button>`:""}</div>`:""}`);
}

// 性別必填（員工表單、學員首次填資料、新人報名表共用）；LINE 一鍵報到與匯入舊名冊不擋，之後再補。
function genderField(selected){ return `<div class="field"><label>性別 *</label><select name="gender" required><option value="">請選擇</option>${GENDERS.map(g=>`<option ${selected===g?"selected":""}>${g}</option>`).join("")}</select></div>`; }
function cityField(selected,required=false){ return `<div class="field"><label>居住縣市${required?" *":""}</label><select name="residence_city" ${required?"required":""}><option value="">${required?"請選擇":"未填"}</option>${CITIES.map(c=>`<option ${selected===c?"selected":""}>${c}</option>`).join("")}</select></div>`; }

function contactForm(id){
  if(!canManageMembers())return toast("你沒有「會員資料管理」權限");
  const c=id?state.contacts.find(x=>x.id===id):{};
  if(id&&!myContacts().some(x=>x.id===id)) return toast("這位會員不在你的區域範圍");
  // 沒有完整個資的人看到的是遮罩過的資料：手機、Email、地址、生日留空＝不變更（資料庫 admin_save_contact 同規則）
  const keepNote=id?'<small class="muted">留空＝不變更（你看不到完整資料）</small>':"", hideP=Boolean(id)&&!phoneOk(), hideF=Boolean(id)&&!fullPii(), scope=regionScopeOf(who());
  const v=key=>escapeHtml(c?.[key]||"");
  modal(`<h2>${id?"編輯會員":"新增會員"}</h2><form id="contactForm"><input type="hidden" name="contact_id" value="${id||""}"><div class="form-grid">
    <div class="field"><label>姓名 *</label><input name="name" required maxlength="40" value="${v("name")}"></div>
    ${hideP?phoneField("手機","")+keepNote:phoneField("手機",c?.phone||"",{required:!id})}
    ${genderField(c?.gender)}
    <div class="field"><label>出生年月日${id?"":" *"}</label><input name="birth_date" type="date" min="1900-01-01" ${id?"":"required"} value="${hideF?"":v("birth_date")}">${hideF?keepNote:""}</div>
    <div class="field"><label>區域</label><select name="region_id">${regionOptions(c?.region_id,{withNone:!scope.length,only:scope.length?scope:null})}</select></div>
    ${cityField(c?.residence_city,!id)}
    <div class="field"><label>Email</label><input name="email" type="email" maxlength="120" value="${hideF?"":v("email")}">${hideF?keepNote:""}</div>
    <div class="field full"><label>地址</label><input name="address" maxlength="200" value="${hideF?"":v("address")}">${hideF?keepNote:""}</div>
    ${!fullPii()?"":`<div class="field full"><label>身分證字號／護照號碼</label><input name="national_id" maxlength="20" autocomplete="off" placeholder="${c?.national_id_masked||maskNationalId(c?.national_id)||"身分證或護照號碼"}"><small class="muted">${id?"留空＝不變更；":""}海外人士可填護照號碼；選填。只有總管理看得到完整號碼，存檔後加密保存。</small></div>`}
    <div class="field full"><label>備註</label><textarea name="notes" maxlength="2000">${v("notes")}</textarea></div>
    <div class="field"><label>緊急聯絡人</label><input name="emergency_name" maxlength="40" value="${v("emergency_name")}"></div>
    <div class="field"><label>緊急聯絡人關係</label><input name="emergency_relation" maxlength="20" value="${v("emergency_relation")}" placeholder="例如：配偶"></div>
    <div class="field"><label>緊急聯絡電話</label><input name="emergency_phone" type="tel" maxlength="20" value="${hideP?"":escapeHtml(displayPhone(c?.emergency_phone||""))}">${hideP?keepNote:""}</div>
    ${c?.merge_hint?`<div class="field full merge-hint"><strong>待合併：</strong>${escapeHtml(c.merge_hint)}<label class="check-line"><input type="checkbox" name="clear_merge_hint"> 已確認處理，清除這個提醒</label></div>`:""}
    <button class="field full">儲存</button></div></form>`);
}

async function saveContact(data){
  if(!GENDERS.includes(data.gender))return toast("請選擇性別");
  const ph=readPhone(data); if(ph.error) return toast(ph.error); data.phone=ph.phone||"";
  const nid=fullPii()?String(data.national_id||"").trim().toUpperCase().slice(0,20):"";  // 2026-11-27 不限格式（海外護照）、選填
  const emPhoneRaw=String(data.emergency_phone||"").trim(), emPhone=emPhoneRaw?normalizePhone(emPhoneRaw,"886"):"";
  if(emPhoneRaw&&!emPhone) return toast("緊急聯絡電話格式不正確");
  const extra={emergency_name:String(data.emergency_name||"").trim(),emergency_relation:String(data.emergency_relation||"").trim(),emergency_phone:emPhone||"",clear_merge_hint:data.clear_merge_hint==="on"};
  const fields={name:data.name.trim(),phone:data.phone,email:data.email,gender:data.gender,birth_date:data.birth_date,region_id:data.region_id||null,residence_city:data.residence_city||null,address:data.address,notes:data.notes};
  if(!data.contact_id){ const miss=missingRequired(fields,{emailOptional:true}); if(miss) return toast(miss); }
  if(phoneOwner(fields.phone,data.contact_id||null)) return toast(PHONE_TAKEN_MSG);
  if(live){
    const {data:savedId,error}=await supabase.rpc("admin_save_contact",{p_contact_id:data.contact_id||null,p_data:fields,p_national_id:nid||null});
    if(error)return toast(error.message.includes("FORBIDDEN")?"沒有權限":isPhoneDup(error)?PHONE_TAKEN_MSG:"儲存失敗："+error.message);
    const id=data.contact_id||savedId, old=state.contacts.find(x=>x.id===id)||{};
    const changed=extra.clear_merge_hint||extra.emergency_name!==(old.emergency_name||"")||extra.emergency_relation!==(old.emergency_relation||"")||extra.emergency_phone!==(old.emergency_phone||"");
    if(id&&changed){ const r=await supabase.rpc("admin_save_contact_extra",{p_contact_id:id,p_data:extra}); if(r.error) toast("基本資料已存，但緊急聯絡人沒有存到："+r.error.message); }
    await loadLiveData();
  } else if(data.contact_id){
    // 展示版照資料庫規則：看不到完整資料的欄位留空＝不變更
    if(!phoneOk()&&!fields.phone) delete fields.phone;
    if(!fullPii()) for(const k of ["email","address","birth_date"]) if(!fields[k]) delete fields[k];
    const c=state.contacts.find(x=>x.id===data.contact_id); Object.assign(c,fields); if(nid)c.national_id=nid;
    Object.assign(c,{emergency_name:extra.emergency_name||null,emergency_relation:extra.emergency_relation||null,...(!phoneOk()&&!extra.emergency_phone?{}:{emergency_phone:extra.emergency_phone||null})}); if(extra.clear_merge_hint) c.merge_hint=null;
    const em=String(c.email||"").toLowerCase(); if(em) state.staff.filter(x=>String(x.email||"").toLowerCase()===em).forEach(x=>x.display_name=c.name);
  } else {
    state.contacts.push({id:crypto.randomUUID(),member_no:nextMemberNo(),...fields,emergency_name:extra.emergency_name||null,emergency_relation:extra.emergency_relation||null,emergency_phone:extra.emergency_phone||null,national_id:nid,display_name:"",line_user_id:null,line_status:"unknown",marketing_consent:false,tags:[],last_interaction_at:new Date().toISOString(),created_at:new Date().toISOString()});
  }
  audit(data.contact_id?"修改會員資料":"新增會員",fields.name+(nid?"（含身分證）":"")); persist(); closeModal(); render(); toast("會員資料已儲存");
}

// 刪除會員（只限總管理）：連同報名紀錄、標籤、同意紀錄一起移除，無法復原。
// 有贊助紀錄的會員不能直接刪，避免金錢帳目跟著消失。
function deleteContactForm(id){
  if(!isAdmin()) return toast("只有總管理可以刪除會員");
  const c=state.contacts.find(x=>x.id===id); if(!c) return;
  const regs=state.registrations.filter(r=>r.contact_id===id).length;
  const sps=SPONSORSHIPS_ENABLED?(state.sponsorships||[]).filter(s=>s.contact_id===id):[];
  modal(`<h2>刪除會員</h2><div class="notice">刪除後<strong>無法復原</strong>：會員資料、${regs} 筆報名／出席紀錄、標籤都會一起移除。${sps.length?`<br>這位會員的 ${sps.length} 筆贊助紀錄會<strong>保留</strong>，在贊助紀錄顯示為「已刪除會員」。`:""}</div>
    <form id="deleteContactForm"><input type="hidden" name="contact_id" value="${id}"><div class="field"><label>請輸入會員姓名「${escapeHtml(c.name)}」確認</label><input name="confirm_name" required autocomplete="off"></div>
    <div class="actions" style="margin-top:14px"><button class="danger">確認刪除</button><button type="button" class="secondary" data-action="close-modal">取消</button></div></form>`);
}
async function deleteContact(data){
  const c=state.contacts.find(x=>x.id===data.contact_id); if(!c) return;
  if(data.confirm_name.trim()!==c.name) return toast("姓名不符，未刪除");
  if(live){
    const {error}=await supabase.rpc("admin_delete_contact",{p_contact_id:c.id,p_confirm_name:data.confirm_name.trim()});
    if(error) return toast(error.message.includes("NAME_MISMATCH")?"姓名不符，未刪除":error.message.includes("FORBIDDEN")?"沒有權限":"刪除失敗："+error.message);
    await loadLiveData();
  } else {
    state.registrations.filter(r=>r.contact_id===c.id).forEach(r=>{ const e=state.events.find(x=>x.id===r.event_id); if(e&&!r.cancelled_at&&e.registration_count>0) e.registration_count--; });
    state.registrations=state.registrations.filter(r=>r.contact_id!==c.id);
    (state.sponsorships||[]).filter(s=>s.contact_id===c.id).forEach(s=>Object.assign(s,{contact_id:null,contact_name:c.name,member_no:c.member_no}));
    state.contacts=state.contacts.filter(x=>x.id!==c.id);
  }
  audit("刪除會員","（已刪除）"); persist(); closeModal(); render(); toast("已刪除會員");
}

async function revealNationalId(id){
  if(!isAdmin())return;
  let value;
  if(live){ const {data,error}=await supabase.rpc("reveal_national_id",{p_contact_id:id}); if(error)return toast("無法查看身分證"); value=data; }
  else value=state.contacts.find(c=>c.id===id)?.national_id;
  audit("查看完整身分證",state.contacts.find(c=>c.id===id)?.name||id); persist();
  $("#nidValue").textContent=value||"—";
}

// 多場次活動（同 series_id 有多場）：報到時段是整個活動共用，對個別場次沒有意義，
// 所以封存／報到時段要忽略它、改用每場自己的時間（見 lib.js checkinWindow 的 multi 參數）。
function isMultiSession(e){ return !!e && !!e.series_id && (state.events||[]).some(x=>x.series_id===e.series_id && x.id!==e.id); }

function checkin(){
  const mine=eventsAllOrgs().filter(canCheckinOf);
  // 預設選第一場還沒封存的活動；結束的活動仍可選來看（唯讀）
  const eventId=query().get("event")||(mine.find(e=>!checkinArchived(e,new Date(),isMultiSession(e)))||mine[0])?.id; const event=mine.find(e=>e.id===eventId);
  const archived=event?checkinArchived(event,new Date(),isMultiSession(event)):false;
  if(!event&&query().get("event")) return `${pageHead("現場報到","找不到這場活動，或你沒有這場活動的報到權限。")}`;
  const regs=roster().filter(r=>r.event_id===eventId&&!r.cancelled_at);
  const done=regs.filter(r=>r.attendance_status==="attended").length;
  const sc=event?rosterScopeFor(who(),event):null, scope=sc?`只顯示${sc.map(regionName).join("、")}`:"全部區域";
  const pay=r=>r.payment_status==="installment"?"分期繳費":r.payment_status==="paid"?"已繳":r.payment_status==="free"?"免費":"待確認款項";
  const qrBtn=event&&canEvents(event)&&!archived?`<button data-action="show-qr" data-event="${event.id}">報到 QR Code</button>`:"";
  // 2026-11-24 louis趙：活動變多時可以直接打字搜尋
  // 預設不把「已結束・封存」活動列進下拉（活動多會很亂）；打字搜尋時才一併比對，仍找得到
  checkinPick={items:mine.map(e=>{const ar=checkinArchived(e,new Date(),isMultiSession(e));return {id:e.id,label:`${eventLabel(e)}${ar?"（已結束・封存）":""}`,archived:ar};}),current:eventId,active:0};
  const curLabel=checkinPick.items.find(x=>x.id===eventId)?.label||"";
  const picker=`<div class="event-search"><input id="eventSwitchSearch" type="search" role="combobox" aria-expanded="false" aria-controls="eventSwitchList" aria-label="輸入活動名稱搜尋" placeholder="輸入活動名稱搜尋" autocomplete="off" value="${escapeHtml(curLabel)}"><div class="event-search-list" id="eventSwitchList" role="listbox" hidden></div></div>`;
  const stateBox=r=>archived?`<span class="pill${r.attendance_status==="attended"?"":" off"}">${r.attendance_status==="attended"?"已報到":"未報到"}</span>`:`<button data-action="toggle-checkin" data-id="${r.id}" class="${r.attendance_status==="attended"?"secondary":""}">${r.attendance_status==="attended"?"已報到 ✓":"確認報到"}</button>`;
  const archNote=archived?`<div class="notice">這場活動已結束，報到資料已封存，不能再修改報到。報到時系統自動貼的活動標籤，之後如需新增或修改，請管理者到「標籤」頁或會員資料頁手動處理。</div>`:"";
  const rows=regs.map(r=>`<div class="checkin-item" data-search="${escapeHtml(`${r.member_no||""} ${r.name} ${r.phone_last3}`.toLowerCase())}"><div><strong>${escapeHtml(r.name)}</strong> <span class="muted">${escapeHtml(r.member_no||"")}</span><small>${escapeHtml(r.region_name||"未分區")}・手機末三碼 ${escapeHtml(r.phone_last3||"---")}・${r.source==="walk-in"?"現場報名・":""}${pay(r)}</small></div>${stateBox(r)}</div>`).join("");
  return `${pageHead("現場報到",event?`${escapeHtml(eventLabel(event))}・${fmtDate(event.starts_at)}`:"請先建立活動",qrBtn+picker)}${archNote}<p class="muted">${scope}・已報到 ${done}／${regs.length}</p><input class="search" id="checkinSearch" placeholder="搜尋姓名或手機末三碼"><div class="checkin-list" style="margin-top:15px">${rows||"<div class='empty'>目前沒有報名者</div>"}</div>`;
}

// 2026-11-17：非總管理寫草稿 → 送審 → 總管理或核准人員送出／退回（規則在 lib.js，資料庫與 send-campaign 再檢查一次）
function pendingCampaigns(){ const w=who(), me=myUserId(); return (state.campaigns||[]).filter(c=>c.status==="pending"&&canSendCampaign(w,c,me)); }
function messages(){
  const w=who(), me=myUserId(), canNew=canWriteCampaign(w,orgList()), approver=isAdmin()||hasPlatformPerm(w,"msg_approve");
  const mine=c=>Boolean(c.created_by&&c.created_by===me);
  // 總管理、核准人員看全部；只會寫草稿的人只看自己寫的
  const list=(state.campaigns||[]).filter(c=>approver||mine(c)).map((c,i)=>[c,i]).sort((a,b)=>(a[0].status==="pending"?0:1)-(b[0].status==="pending"?0:1)||a[1]-b[1]).map(([c])=>c); // 待審核排最前面
  const pill=c=>c.status==="pending"||c.status==="rejected"?"warn":c.status==="draft"?"":"off";
  const actions=c=>[
    isAdmin()&&["sending","sent","partial","failed"].includes(c.status)?`<button class="secondary" data-action="campaign-deliveries" data-id="${c.id}">發送明細</button>`:"",
    canSendCampaign(w,c,me)?`<button data-action="review-campaign" data-id="${c.id}">${["partial","failed"].includes(c.status)?"重送失敗對象":c.status==="pending"?"核准並送出":"檢查並送出"}</button>`:"",
    canRejectCampaign(w,c,me)?`<button class="secondary" data-action="reject-campaign" data-id="${c.id}">退回</button>`:"",
    !isAdmin()&&canEditCampaign(w,c,me)?`<button data-action="submit-campaign" data-id="${c.id}">送審</button>`:"",
    !isAdmin()&&mine(c)&&c.status==="pending"?`<button class="secondary" data-action="withdraw-campaign" data-id="${c.id}">撤回修改</button>`:"",
    canEditCampaign(w,c,me)?`<button class="secondary" data-action="edit-campaign" data-id="${c.id}">修改</button>`:"",
    (isAdmin()&&c.status!=="sending")||(mine(c)&&canNew&&["draft","rejected"].includes(c.status))?`<button class="danger" data-action="delete-campaign" data-id="${c.id}">刪除</button>`:""].join("");
  const sub=isAdmin()?"訊息必須由幹部檢查對象與內容後，才能送出。":approver&&!canNew?"檢查別人送審的訊息：核准後送出，或寫原因退回。":"寫好草稿後按「送審」，由總管理或核准人員檢查後送出。";
  return `${pageHead("LINE 訊息",sub,canNew?`<button data-action="new-campaign">＋ 新增專案</button>`:"")}<div class="notice">系統不會自動發送。送出前一定會再顯示一次實際對象與訊息全文；寫草稿的人不能自己送出，核准人員也不能核准自己寫的。</div>${list.length?"":`<div class="empty">${approver?"目前沒有訊息。":"你還沒有寫過訊息。"}</div>`}<div class="grid">${list.map(c=>`<article class="card"><span class="pill ${pill(c)}">${CAMPAIGN_STATUS_LABELS[c.status]||escapeHtml(c.status)}</span><h3>${escapeHtml(c.name)}</h3><p class="muted">發送對象：${escapeHtml(audienceLabel(c))}${c.status==="pending"&&c.submitted_at?`・${fmtDate(c.submitted_at)} 送審`:""}</p>${c.status==="rejected"&&c.review_note?`<div class="notice">退回原因：${escapeHtml(c.review_note)}</div>`:""}${c.image_url?`<img class="camp-img" src="${escapeHtml(c.image_url)}" alt="附加圖片">`:""}<p>${escapeHtml(c.body)}</p><div class="kpi-line"><span>符合條件</span><strong>${c.audience==="broadcast"?"全部好友":c.eligible_count}</strong></div><div class="kpi-line"><span>成功／失敗</span><strong>${c.success_count}/${c.failed_count}</strong></div><div class="actions" style="margin-top:10px">${actions(c)}</div></article>`).join("")}</div>`;
}
// 正式模式讀不到 student_accounts（有 RLS），改用後端回傳的清單，讓「還沒有帳號」的人數算得準
async function ensureStudentAccounts(){
  if(!live||!isAdmin()||state._saLoaded) return; state._saLoaded=true;
  const r=await callStaff("student_account_ids",{});
  if(r&&r.accounts){ state.student_accounts=Object.fromEntries(r.accounts.map(a=>[a.contact_id,{login_type:a.login_type,login:a.login}])); if(route()==="governance"||route()==="import") render(); }
}
function governance(){
  ensureStudentAccounts();
  const old=state.contacts.filter(c=>!c.anonymized_at&&new Date(c.last_interaction_at)<new Date(Date.now()-730*864e5));
  return `${pageHead("資料治理","備份、操作紀錄與兩年閒置資料匿名化。")}<section class="two-col"><article class="card"><h2>資料保存</h2><p>目前符合「閒置滿兩年」的聯絡人：<strong>${old.length}</strong> 位。</p><button data-action="preview-anonymize" ${!isAdmin()?"disabled":""}>預覽匿名化名單</button><p class="muted">匿名化只保留活動統計，姓名、手機、Email 與 LINE 識別碼將不可還原。</p></article><article class="card"><h2>備份</h2><p>管理者可匯出不含系統秘密的 JSON 備份。</p><button class="secondary" data-action="backup" ${!isAdmin()?"disabled":""}>匯出資料備份</button></article></section>
  <section><article class="card"><h2>批次建立手機登入</h2><p>幫系統裡<b>有手機＋生日、還沒有登入帳號</b>的會員一次建立手機登入，預設密碼用生日（西元8碼，例：19581102）。還沒有帳號、可建立：<strong>${eligiblePhoneLogins().length}</strong> 位${live&&!state._saLoaded?"（計算中…）":""}。</p><button data-action="bulk-phone-login" ${!isAdmin()?"disabled":""}>批次建立手機登入</button><p class="muted">已有帳號、沒生日的會自動略過。密碼是生日較好猜，請提醒學員登入後自行修改。</p></article></section><h2>最近操作</h2>${(()=>{const isView=a=>String(a.action||"").startsWith("查看");const row=a=>`<tr><td>${escapeHtml(a.at)}</td><td>${escapeHtml(a.actor)}</td><td>${escapeHtml(a.action)}</td><td>${escapeHtml(a.target)}</td></tr>`;const head=`<thead><tr><th>時間</th><th>人員</th><th>動作</th><th>對象</th></tr></thead>`;const main=state.audit.filter(a=>!isView(a)),views=state.audit.filter(isView);return `<div class="table-wrap"><table>${head}<tbody>${main.map(row).join("")||`<tr><td colspan="4" class="muted">沒有紀錄</td></tr>`}</tbody></table></div>${views.length?`<details class="audit-views" style="margin-top:10px"><summary style="cursor:pointer">查看類紀錄（${views.length} 筆，含查看完整身分證；僅檢視、未變更資料，收合以免洗版）</summary><div class="table-wrap" style="margin-top:8px"><table>${head}<tbody>${views.map(row).join("")}</tbody></table></div></details>`:""}`;})()}`;
}

function users(){
  if(!isAdmin())return `${pageHead("使用者","只有總管理可以管理帳號。")}<div class="notice">你沒有使用者管理權限。</div>`;
  // 2026-11-20 權限改版：沒有固定角色，A 單位逐項勾、B 全平台、C 只有總管理（和 lib 的 ORG_PERMS、PLATFORM_PERMS 一致）
  const rows=[...ORG_PERMS.map(([,l])=>["A 單位權限（每個單位分開勾）",l]),...PLATFORM_PERMS.map(([,l])=>["B 全平台權限（開一次，三個單位都適用）",l]),...ADMIN_ONLY_PERMS.map(f=>["C 只有總管理",f])];
  return `${pageHead("使用者管理","邀請工作人員，逐項勾選他在每個單位能做的事、全平台權限與區域範圍。",`<button data-action="invite-user">＋ 邀請工作人員</button>`)}<div id="staffArea"><div class="empty">載入中…</div></div>
    <h2 style="margin-top:22px">權限項目</h2><p class="muted">每個人逐項勾。區域範圍一人一組：設了之後，三個單位的名單、報到、繳費和會員資料都只看那幾區；被指派的志工看那一整場。</p>
    <div class="table-wrap"><table><thead><tr><th>類別</th><th>功能</th></tr></thead><tbody>${rows.map(([g,f])=>`<tr><td>${g}</td><td>${escapeHtml(f)}</td></tr>`).join("")}</tbody></table></div>`;
}
const shortPermLabel=label=>label.replace("（全部區域，個資遮罩）","（個資遮罩）").replace("（全部區域）","");

// 主辦單位名稱：雲端學員頁來自 public_events.org_name，後台與展示版用單位清單
const hostName=e=>e?.org_name||(e?.org_id?orgName(e.org_id):"");
function register(){
  const wanted=query().get("event");
  const q=query(); const outdoor=q.get("campaign")==="outdoor";
  const leadCity=q.get("city")||""; const contactMode=q.get("mode")||"現場圍觀者"; const sourceTheme=q.get("theme")||"";
  const event=findEventByKey(state.events,wanted||(live||!IS_ADMIN?"":state.events[0]?.id));
  // 進入某活動報名頁時，重新抓這場的最新設定（後台剛加的問卷欄位不用重新整理就會出現）
  if(live&&event&&regEventFetching!==event.id){ regEventFetching=event.id; refreshRegEvent(event.id); }
  if(!event){
    regEventFetching="";
    const cat=["event","course"].includes(q.get("cat"))?q.get("cat"):"all";
    const shown=state.events
      .filter(e=>!e.unlisted)
      .filter(e=>!["已截止","已結束","已取消","草稿"].includes(eventState(e)))
      .filter((e,i,all)=>all.findIndex(x=>(x.series_id||x.title.trim())===(e.series_id||e.title.trim()))===i)
      .filter(e=>cat==="all"||kindOf(e)===cat)
      .sort((x,y)=>new Date(x.starts_at)-new Date(y.starts_at));
    const tab=(k,l)=>`<a class="cat-tab${cat===k?" on":""}" href="#register${k==="all"?"":"?cat="+k}">${l}</a>`;
    const bc={"報名中":"ok","已額滿":"full","已截止":"off","已取消":"off"};
    const card=e=>{const st=eventState(e),n=eventSessions(state.events,e).length;
      return `<a class="event-card" href="#register?event=${e.id}"><div class="ev-cover"${e.image_url?` style="background-image:url(&quot;${escapeHtml(e.image_url)}&quot;)"`:""}>${e.image_url?"":`<span class="ev-cover-ph">SW-II</span>`}<span class="ev-badge ${bc[st]||""}">${st}</span></div><div class="ev-body"><h3>${escapeHtml(e.title)}</h3><div class="ev-meta">📅 ${e.starts_at?(n>1?`${fmtDate(e.starts_at)} 起・共 ${n} 場`:fmtDate(e.starts_at)):(n>1?`共 ${n} 場`:"時間未定")}</div>${e.location?`<div class="ev-meta">📍 ${escapeHtml(e.location)}</div>`:""}<div class="ev-meta">💲 ${escapeHtml(feeDisplay(e))}</div></div></a>`;};
    return `<section class="home">${wanted?`<div class="notice">找不到這場活動，連結可能已過期或已下架。以下是目前開放的活動：</div>`:""}<h1 class="home-title">近期活動／課程</h1><div class="cat-tabs">${tab("all","全部")}${tab("event","活動")}${tab("course","課程")}</div>${shown.length?`<div class="event-grid">${shown.map(card).join("")}</div>`:`<p class="empty">目前沒有開放報名的活動。</p>`}</section>`;
  }
  const sessions=eventSessions(state.events,event), multi=sessions.length>1;
  // 多場次共用同一張活動圖／必讀：這一場自己沒圖時，退回同系列（seriesOf，不論狀態）有圖的那一場，修正第2、3場點進去沒海報
  const imgEvent=eventImages(event).length?event:(seriesOf(state.events,event).find(s=>eventImages(s).length)||event);
  const info=dmBlock(imgEvent)+(multi
    ?`<h2>場次</h2>${sessions.map(s=>`<div class="kpi-line"><span>${s.session_name?`<strong>${escapeHtml(s.session_name)}</strong><br>`:""}${fmtDate(s.starts_at)}<br><small class="muted">${escapeHtml(s.location||"")}</small></span><strong>${eventState(s)}</strong></div>`).join("")}<div class="kpi-line"><span>費用</span><strong>${escapeHtml(feeDisplay(event))}</strong></div>${event.registration_deadline?`<div class="kpi-line"><span>報名截止</span><strong>${fmtDate(event.registration_deadline)}</strong></div>`:""}`
    :`<h2>活動資訊</h2><div class="kpi-line"><span>時間</span><strong>${eventWhen(event)}</strong></div>${event.location?`<div class="kpi-line"><span>地點</span><strong>${escapeHtml(event.location)}</strong></div>`:""}<div class="kpi-line"><span>費用</span><strong>${escapeHtml(feeDisplay(event))}</strong></div>${event.registration_deadline?`<div class="kpi-line"><span>報名截止</span><strong>${fmtDate(event.registration_deadline)}</strong></div>`:""}`);
  const tracking=["utm_source","utm_medium","utm_campaign","utm_content"].map(k=>`<input type="hidden" name="${k}" value="${escapeHtml(q.get(k)||"")}">`).join("");
  const outdoorFields=outdoor?`<input type="hidden" name="campaign_type" value="outdoor"><input type="hidden" name="lead_city" value="${escapeHtml(leadCity)}"><input type="hidden" name="source_theme" value="${escapeHtml(sourceTheme)}"><div class="field full"><label>你是從哪裡認識我們？</label><select name="contact_mode"><option ${contactMode==="正式參加者"?"selected":""}>正式參加者</option><option ${contactMode==="現場圍觀者"?"selected":""}>現場圍觀者</option><option ${contactMode==="親友介紹"?"selected":""}>親友介紹</option></select></div><div class="field full"><h3>30 秒自我狀態了解</h3><p class="muted">這不是醫療診斷，只協助你了解最近的狀態。</p></div><div class="field full"><label>最近是否難入睡、睡不飽或醒來仍疲累？</label><select name="sleep_issue" required><option value="">請選擇</option><option>經常</option><option>偶爾</option><option>很少</option></select></div><div class="field full"><label>最近是否容易緊繃、煩躁或腦袋停不下來？</label><select name="stress_issue" required><option value="">請選擇</option><option>經常</option><option>偶爾</option><option>很少</option></select></div><label class="field full"><span><input type="checkbox" name="weekly_practice_interest"> 我願意每週留一小段時間練習放鬆。</span></label><label class="field full"><span><input type="checkbox" name="online_trial_interest" checked> 我想預約免費、限額的新手線上體驗課。</span></label>`:"";
  return `${demoLinePicker()}${pageHead(escapeHtml(multi?event.title:eventLabel(event)),event.theme?`<span class="ev-desc">${escapeHtml(event.theme)}</span>`:"")}<section class="two-col"><article class="card">${info}${mustReadConfirm(imgEvent)}<details class="share-box"><summary>分享這個活動</summary><p class="muted" style="margin-top:8px">分享報名 QR Code${multi?"（所有場次共用這一張）":""}</p><div id="qr" aria-label="活動報名 QR Code"></div><div class="link-box"><input id="linkText" readonly aria-label="報名網址" value="${escapeHtml(shareLink(event))}"><button type="button" class="secondary small" data-action="copy-link">複製</button></div><div class="actions" style="margin-top:8px"><button type="button" class="secondary small" data-action="download-share-qr">下載 QR 圖檔</button></div></details></article><article class="card" id="regAction">${registerAction(event,sessions,`<form id="registrationForm">${multi?"":`<input type="hidden" name="event_id" value="${event.id}">`}${tracking}<div class="form-grid">${multi?sessionPicker(sessions):""}<div class="field"><label>姓名 *</label><input name="name" required maxlength="40"></div>${phoneField("手機","",{required:true,autocomplete:"tel"})}${genderField()}${cityField()}<div class="field full"><label>Email</label><input name="email" type="email"></div>${outdoorFields}${planPicker(event)}${installmentPicker(event)}${useRegForm(event,sessions)?regFormBlock(event,{guest:true}):""}<label class="field full"><span><input type="checkbox" name="privacy" required> 我已閱讀並同意<a href="${STUDENT_HOME}privacy.html" target="_blank">個資告知</a>，資料僅用於活動與會員服務。</span></label><label class="field full"><span><input type="checkbox" name="marketing"> 我同意接收後續活動與課程訊息，可隨時撤回。</span></label><button class="field full" type="submit">使用 LINE 身分送出報名</button></div></form>`)}</article></section>`;
}

// 報名頁右側：先用 LINE 確認身分。會員一鍵報名（不用再填資料）、已報名顯示狀態與取消；不是會員才顯示報名表。
let regMember=null; // {eventId, status:"checking"|"member"|"guest", name, registered, regIds, loggedOut}
const STAFF_ROLES=["admin","event_staff","region_lead","accountant"];
// 同名多場次的勾選清單：已報名、截止或額滿的場次不能勾
function sessionPicker(sessions,mine=new Set()){
  const single=sessions.some(s=>s.single_session_pick);  // 多場次「只能選一場」：場次選單改用 radio 單選
  return `<div class="field full"><label>選擇場次 *（${single?"擇一":"可複選"}）</label>${sessions.map(s=>{const st=eventState(s),done=mine.has(s.id);return `<label class="session-option"><input type="${single?"radio":"checkbox"}" name="session" value="${s.id}" data-action="plan-pick" ${st!=="報名中"||done?"disabled":""}><span>${s.session_name?`<strong>${escapeHtml(s.session_name)}</strong><br>`:""}${fmtDate(s.starts_at)}・${escapeHtml(s.location||"")}</span><small class="muted">${done?"已報名":st}</small></label>`}).join("")}</div>`;
}
// 方案是否額滿（demo 無 sold_out 欄位時用報名數即時算；學員公開 view 會帶 sold_out）
function planSoldOut(p){
  if(p.sold_out!==undefined) return p.sold_out;
  return p.quota!=null && state.registrations.filter(r=>r.fee_plan_id===p.id&&!r.cancelled_at).length>=p.quota;
}
// 報名頁的費用方案選單（plans 模式才顯示）；選了會即時算應繳
function planPicker(event){
  if(feeModeOf(event)!=="plans") return "";
  const plans=plansForEvent(state.fee_plans,event);
  if(!plans.length) return `<div class="notice">這個活動的費用方案還在設定中，請稍後再報名或洽工作人員。</div>`;
  return `<div class="field full"><label>費用方案 *</label><div class="plan-picker">${plans.map(p=>{const full=planSoldOut(p);return `<label class="plan-opt${full?" sold-out":""}"><input type="radio" name="fee_plan" value="${p.id}" data-amount="${p.amount}" data-action="plan-pick" ${full?"disabled":""}><span>${escapeHtml(p.name)}${p.eligibility?`<br><small class="muted">${escapeHtml(p.eligibility)}</small>`:""}${full?`<br><small class="muted">名額已滿</small>`:""}</span><span class="plan-amt">${amountText(p.amount)||"NT$0"}</span></label>`}).join("")}</div><div class="fee-due" data-fee-due></div></div>`;
}
// 報名頁的分期繳費選單：只有單一費用、金額>0、後台設了可分期（≥2）才顯示。
// 每個選項顯示每期約多少；學員選的期數會跟著報名一起送出、存進報名紀錄。
function installmentPicker(event){
  const n=maxInstallments(event);
  if(n<2) return "";
  const amt=feeAmount(event)||0;
  const opts=Array.from({length:n},(_,i)=>i+1).map(i=>{
    const label=i===1?`一次繳清（${amountText(amt)}）`:`分 ${i} 期（每期約 ${amountText(installmentEach(amt,i))}）`;
    return `<label class="radio-pill"><input type="radio" name="installments" value="${i}" ${i===1?"checked":""}> ${label}</label>`;
  }).join("");
  return `<div class="field full"><label>繳費方式</label><div class="fee-modes">${opts}</div><small class="muted">實際繳費時間與方式，報名後由工作人員與你確認。</small></div>`;
}
// 讀出學員選的期數（沒有分期選單時＝1，一次繳清）
function pickedInstallments(scope){
  const el=(scope||document).querySelector("[name=installments]:checked");
  const v=el?Math.floor(Number(el.value)):1;
  return Number.isFinite(v)&&v>=1?Math.min(6,v):1;
}
// 即時顯示應繳：單場＝方案金額；多場＝方案金額×勾選場數（依場次計費）
function updateFeeDue(el){
  const form=el.closest("form"); if(!form) return;
  const box=form.querySelector("[data-fee-due]"); if(!box) return;
  const picked=form.querySelector("[name=fee_plan]:checked");
  if(!picked){ box.textContent=""; return; }
  const amt=Number(picked.dataset.amount)||0, hasSessions=!!form.querySelector("[name=session]");
  const count=hasSessions?form.querySelectorAll("[name=session]:checked").length:1;
  if(!count){ box.textContent="請先勾選場次，再看應繳金額"; return; }
  box.innerHTML=`應繳：<strong>${amountText(amt*count)||"免費"}</strong>${hasSessions&&count>1?`（每場 ${amountText(amt)||"NT$0"} × ${count} 場）`:""}`;
}
function registerAction(event,sessions,formHtml){
  const m=regMember?.eventId===event.id?regMember:{status:"checking"};
  // 取消待審（#7）：已送出取消申請、工作人員還沒確認時，不再顯示取消／修改，改提示處理中
  const cancelCtrl=m.cancelPending?`<span class="pill warn">取消申請處理中，待工作人員確認</span>`:`<button class="secondary" data-action="cancel-registration" data-event="${event.id}">取消報名</button>`;
  if(m.status==="pending") return `<h2>報名</h2><div class="notice">你的帳號還在等待工作人員開通，開通後就能報名。</div>`;
  if(m.status==="checking") return `<h2>報名</h2><div class="empty">正在用 LINE 確認你的會員身分…</div>`;
  // 候補／審核制：額滿時仍可報名（送出後進候補或審核中）；截止／取消／已結束仍擋。
  const regBlocked=eventState(event)!=="報名中"&&!(eventState(event)==="已額滿"&&(!!event.waitlist_on||event.signup_mode==="review"));
  const wlNote=eventState(event)==="已額滿"&&event.waitlist_on&&event.signup_mode!=="review"?`<div class="notice">目前名額已滿，送出後會進入候補名單；有名額釋出時，工作人員會為你遞補並通知你。</div>`:"";
  if(useRegForm(event,sessions)&&m.status==="member"){
    const famNote=(m.family||[]).length?`<p class="muted">取消報名只會取消你自己；家人要取消請洽工作人員。</p>`:"";
    if(m.registered&&!m.editing) return `<h2>會員報名</h2><div class="notice">${registeredNotice(event,m.name)}</div>${regFormSummary(event,m)}${famNote}<div class="actions" style="margin-top:14px"><a class="button" href="#myevents">查看我的報名資料</a>${eventState(event)==="報名中"&&!m.cancelPending?`<button class="secondary" data-action="edit-reg-form">修改報名資料</button>`:""}${cancelCtrl}</div>`;
    if(regBlocked) return `<h2>報名</h2><div class="notice">目前${eventState(event)}，暫停接受報名。</div>`;
    return `<h2>${m.registered?"修改報名資料":"會員報名"}</h2>${m.registered?"":wlNote}<p>${escapeHtml(m.name)}，你已經是會員，基本資料不用再填。</p><form id="regFormMember" data-event="${event.id}"><div class="form-grid">${m.registered?"":planPicker(event)}${m.registered?"":installmentPicker(event)}${regFormBlock(event,{contact:m.contact||{},answers:m.answers||{},familyNow:m.family||[]})}<button class="big field full" type="submit">${m.registered?"更新報名資料":"送出報名"}</button>${m.registered?`<button type="button" class="secondary field full" data-action="cancel-edit-reg-form">取消修改</button>`:""}</div></form>`;
  }
  if(sessions.length>1&&m.status==="member"){
    const mine=m.regIds||new Set(), regd=sessions.filter(s=>mine.has(s.id)), canPick=sessions.some(s=>!mine.has(s.id)&&eventState(s)==="報名中");
    return `<h2>會員報名</h2><p>${escapeHtml(m.name)}，你已經是會員，不用再填資料。</p>${regd.length?`<div class="notice">✓ 你已報名：<ul class="plain">${regd.map(s=>`<li>${s.session_name?`${escapeHtml(s.session_name)}・`:""}${fmtDate(s.starts_at)}・${escapeHtml(s.location||"")}　<button class="secondary small" data-action="cancel-registration" data-event="${s.id}">取消這場</button></li>`).join("")}</ul></div>`:""}${canPick?`<form id="quickRegisterForm" data-event="${event.id}" style="margin-top:14px"><div class="form-grid">${sessionPicker(sessions,mine)}${planPicker(event)}${installmentPicker(event)}<button class="big field full" type="submit">報名勾選的場次</button></div></form><p class="muted" style="margin-top:10px">報名後，${remindText()}。</p>`:`<div class="actions" style="margin-top:14px"><a class="button" href="#myevents">查看我的報名資料</a></div>`}`;
  }
  if(sessions.length>1) return `<h2>立即報名</h2>${live&&m.loggedOut?`<div class="notice">已經是會員？<button type="button" class="secondary small" data-action="line-login-register">LINE 一鍵登入</button> 或 <a href="#signin">帳號密碼登入</a></div>`:""}${formHtml}`;
  if(m.status==="member"&&m.registered) return `<h2>會員報名</h2><div class="notice">${registeredNotice(event,m.name)}</div><div class="actions" style="margin-top:14px"><a class="button" href="#myevents">查看我的報名資料</a>${cancelCtrl}</div>`;
  if(regBlocked) return `<h2>報名</h2><div class="notice">目前${eventState(event)}，暫停接受報名。</div>`;
  if(m.status==="member"&&feeModeOf(event)==="plans") return `<h2>會員報名</h2>${wlNote}<p>${escapeHtml(m.name)}，你已經是會員，選擇費用方案後送出。</p><form id="planRegisterForm" data-event="${event.id}"><div class="form-grid">${planPicker(event)}<button class="big field full" type="submit">送出報名</button></div></form><p class="muted" style="margin-top:10px">報名後，${remindText()}。</p>`;
  if(m.status==="member"){ const np=maxInstallments(event);
    return `<h2>會員報名</h2>${wlNote}<p>${escapeHtml(m.name)}，你已經是會員，不用再填資料。</p>${np>=2?`<div class="form-grid">${installmentPicker(event)}</div>`:""}<button class="big" style="width:100%" data-action="quick-register" data-event="${event.id}">${np>=2?"送出報名":"一鍵報名"}</button><p class="muted" style="margin-top:10px">報名後，${remindText()}。</p>`; }
  return `<h2>立即報名</h2>${live&&m.loggedOut?`<div class="notice">已經是會員？<button type="button" class="secondary small" data-action="line-login-register">LINE 一鍵登入</button> 或 <a href="#signin">帳號密碼登入</a></div>`:""}${formHtml}`;
}
async function checkRegisterMember(eventId){
  regMember={eventId,status:"checking"};
  if(live&&!studentMode()){
    let loggedIn=false;
    if(lineReady()){ try{ await liffReady; loggedIn=lineSignedIn(); }catch{} }
    // 帳密學員（含同時是會員的工作人員）剛登入或用深連結首次開頁時，LINE 身分為空；只要有 Supabase 登入就當學員去問 me，避免誤顯示訪客報名表單（純訪客沒有登入，行為不變）
    // 只在學員前台這樣做：後台（/admin/）的工作人員預覽報名頁時不可進學員模式，否則 member 回 NOT_STUDENT 會把整個登入 session 登出（2026-12-06 修）
    if(!loggedIn&&!IS_ADMIN){ try{ const {data:{session}}=await supabase.auth.getSession(); if(session){ setStudentMode(true); loggedIn=true; } }catch{} }
    if(!loggedIn){ regMember={eventId,status:"guest",loggedOut:true}; return route()==="register"&&render(); }
  }
  const data=await memberApi("me"); if(data.pending)return;
  const regIds=new Set((data.registrations||[]).filter(r=>!r.cancelled_at).map(r=>r.event_id));
  if(data.code==="PENDING"){ regMember={eventId,status:"pending"}; return route()==="register"&&render(); }
  regMember=data.ok&&data.contact?{eventId,status:"member",name:data.contact.name,registered:regIds.has(eventId),regIds,contact:data.contact,
    cancelPending:(data.registrations||[]).some(r=>r.event_id===eventId&&!r.cancelled_at&&r.cancel_requested_at),
    answers:(data.registrations||[]).find(r=>r.event_id===eventId&&!r.cancelled_at)?.answers||{},family:(data.family||[]).filter(f=>f.event_id===eventId&&!f.cancelled_at)}:{eventId,status:"guest"};
  const draft=live&&readRegDraft();
  if(draft?.data&&route()==="register"){ clearRegDraft(); $("#app").innerHTML="<div class='empty'>已用 LINE 登入，正在送出報名…</div>"; return submitRegistration(draft.data,draft.ids,true); }
  if(route()==="register") render();
}
// 報名或取消後重新抓名額，避免畫面上的人數停在舊的
async function refreshEventCounts(){
  if(!live) return;
  if(STAFF_ROLES.includes(state.role)) return loadLiveData();
  const {data}=await supabase.from("public_events").select("*").order("starts_at"); if(data) state.events=data;
}
async function quickRegister(btn){
  if(!requiredReadsOk()) return;
  const eventId=btn.dataset.event; btn.disabled=true; btn.textContent="報名中…";
  const data=await memberApi("register",{event_id:eventId,installments:pickedInstallments(document)}); if(data.pending)return;
  if(data.error){ btn.disabled=false; btn.textContent=maxInstallments(state.events.find(e=>e.id===eventId)||{})>=2?"送出報名":"一鍵報名"; return toast(data.error); }
  if(data.code==="NOT_MEMBER"){ regMember={eventId,status:"guest"}; return render(); }
  await refreshEventCounts(); regMember={...regMember,registered:true};
  registeredView(eventId,data.already?"你已經報名過了":"報名完成",data.already?null:data.review);
}
// 會員選費用方案一鍵報名（單場 plans 模式）
async function submitPlanRegister(formEl){
  if(!requiredReadsOk()) return;
  const eventId=formEl.dataset.event, plan=formEl.querySelector("[name=fee_plan]:checked");
  if(!plan) return toast("請選擇費用方案");
  const btn=formEl.querySelector("button[type=submit]"); btn.disabled=true; btn.textContent="報名中…";
  const data=await memberApi("register",{event_id:eventId,fee_plan_id:plan.value}); if(data.pending)return;
  if(data.error){ btn.disabled=false; btn.textContent="送出報名"; return toast(data.error); }
  if(data.code==="NOT_MEMBER"){ regMember={eventId,status:"guest"}; return render(); }
  await refreshEventCounts(); regMember={...regMember,registered:true};
  registeredView(eventId,data.already?"你已經報名過了":"報名完成",data.already?null:data.review);
}
// 會員一次報名多個場次：逐場送出，某場額滿或截止不影響其他場
async function quickRegisterMany(form,ids){
  if(!requiredReadsOk()) return;
  if(!ids.length) return toast("請至少勾選一個場次");
  const ev=state.events.find(e=>e.id===ids[0]), plan=form.querySelector("[name=fee_plan]:checked");
  if(ev&&feeModeOf(ev)==="plans"&&!plan) return toast("請選擇費用方案");
  const btn=form.querySelector("button[type=submit]"); btn.disabled=true; btn.textContent="報名中…";
  const results=[];
  for(const id of ids){
    const data=await memberApi("register",{event_id:id,fee_plan_id:plan?plan.value:null,installments:pickedInstallments(form)}); if(data.pending)return;
    if(data.code==="NOT_MEMBER"){ regMember={eventId:regMember?.eventId,status:"guest"}; return render(); }
    results.push({id,error:data.error||null});
  }
  await refreshEventCounts(); results.filter(r=>!r.error).forEach(r=>regMember?.regIds?.add(r.id));
  sessionsDoneView(results,regMember?.eventId||ids[0]);
}
function sessionsDoneView(results,backId){
  const ok=results.filter(r=>!r.error), bad=results.filter(r=>r.error);
  const line=r=>{const e=state.events.find(x=>x.id===r.id);return `<li>${e?`${e.session_name?`${escapeHtml(e.session_name)}・`:""}${fmtDate(e.starts_at)}・${escapeHtml(e.location||"")}`:"場次"}${r.error?`：${escapeHtml(r.error)}`:""}</li>`;};
  $("#app").innerHTML=`<article class="card" style="max-width:560px;margin:40px auto;text-align:center"><h1>${ok.length?"報名完成":"報名沒有成功"}</h1>${ok.length?`<p>謝謝你完成報名 🙏 已報名以下場次，${remindText()}：</p><ul class="plain">${ok.map(line).join("")}</ul>`:""}${bad.length?`<div class="notice">以下場次沒有報名成功：<ul class="plain">${bad.map(line).join("")}</ul></div>`:""}<div class="actions" style="justify-content:center"><a class="button" href="#myevents">看我的活動</a><a class="button secondary" href="#register?event=${backId}" data-action="back-to-event">回到活動頁</a><a class="button secondary" href="#register">回首頁</a></div></article>`;
}
function forgetRegistration(eventId){
  if(!regMember) return; regMember.regIds?.delete(eventId); if(regMember.eventId===eventId) regMember.registered=false;
}
function registeredView(eventId,title,review){
  // 審核制／候補：送出後顯示對應狀態（決策：先錄取→再通知繳費）
  const map={pending:{h:"報名審核中",p:"我們已收到你的報名，工作人員審核後會通知你結果，可到「我的活動」查看。"},waitlisted:{h:"已加入候補",p:"目前名額已滿，你已進入候補名單；有名額釋出時，工作人員會為你遞補並通知你。"}};
  const v=review&&map[review];
  $("#app").innerHTML=`<article class="card" style="max-width:560px;margin:40px auto;text-align:center"><h1>${v?v.h:title}</h1><p style="text-align:left">${v?v.p:regThanksBody(state.events.find(e=>e.id===eventId))}</p><div class="actions" style="justify-content:center"><a class="button" href="#myevents">看我的活動</a><a class="button secondary" href="#register?event=${eventId}" data-action="back-to-event">回到活動頁</a><a class="button secondary" href="#register">回首頁</a></div></article>`;
}

// ───── 報名問卷與家庭報名（學員報名頁）─────
// 只用在「單一場次、有設定問卷或家庭報名」的活動；其他活動維持原本的一鍵報名。
const useRegForm=(event,sessions)=>sessions.length===1&&formEnabled(cleanForm(event?.form||{}));
let regUid=0;
function questionField(q,value,uid){
  const name=`${uid}_${q.id}`, opts=questionOptions(q), req=q.required?" *":"";
  const when=q.when?` data-when-q="${escapeHtml(q.when.q)}" data-when-is="${escapeHtml(q.when.is)}"`:"";
  const help=q.help?`<small class="muted">${escapeHtml(q.help)}</small>`:"";
  let input;
  if(q.type==="multi") input=opts.map(o=>`<label class="choice"><input type="checkbox" name="${name}" value="${escapeHtml(o)}" ${(Array.isArray(value)?value:[]).includes(o)?"checked":""}> ${escapeHtml(o)}</label>`).join("");
  else if(q.type==="single"||q.type==="yesno") input=opts.map(o=>`<label class="choice"><input type="radio" name="${name}" value="${escapeHtml(o)}" ${value===o?"checked":""}> ${escapeHtml(o)}</label>`).join("");
  else input=`<input name="${name}" maxlength="500" value="${escapeHtml(value??"")}">`;
  return `<div class="field full" data-qid="${escapeHtml(q.id)}" data-qtype="${q.type}"${when}><label>${escapeHtml(q.label)}${req}</label>${help}${input}</div>`;
}
// 一個人的題目區（報名人：兩種題目都答；家人：只答「每人各答」）
function answerBlock(form,answers,scopes){
  const uid="p"+(++regUid);
  return `<div class="person-answers" data-uid="${uid}">${(form.questions||[]).filter(q=>scopes.includes(q.per)).map(q=>questionField(q,answers?.[q.id],uid)).join("")}</div>`;
}
function familyCard(form,preset={}){
  const rel=RELATIONS.map(r=>`<option ${preset.relation===r?"selected":""}>${r}</option>`).join("");
  const gen=GENDERS.map(g=>`<option ${preset.gender===g?"selected":""}>${g}</option>`).join("");
  return `<div class="family-card"><div class="card-title"><strong>同行家人</strong><button type="button" class="secondary small" data-action="remove-family">移除</button></div><div class="form-grid">
    <div class="field"><label>姓名 *</label><input data-f="name" maxlength="40" value="${escapeHtml(preset.name||"")}"></div>
    <div class="field"><label>關係 *</label><select data-f="relation"><option value="">請選擇</option>${rel}</select></div>
    <div class="field"><label>性別 *</label><select data-f="gender"><option value="">請選擇</option>${gen}</select></div>
    <div class="field"><label>出生日期${form.insurance?" *":""}</label><input data-f="birth_date" type="date" value="${escapeHtml(preset.birth_date||"")}"></div>
    <div class="field"><label>身分證字號／護照號碼${form.insurance?" *（投保用）":""}</label><input data-f="national_id" maxlength="20" autocomplete="off" value="${escapeHtml(preset.national_id||"")}" placeholder="身分證或護照號碼"></div>
    <div class="field"><label>手機（選填）</label><input data-f="phone" type="tel" maxlength="20" value="${escapeHtml(preset.phone||"")}" placeholder="0912345678"></div>
  </div>${answerBlock(form,preset.answers||{},["person"])}</div>`;
}
// 問卷區：guest＝新朋友（報名表裡一起填）；member＝已是會員（contact 是會員資料，用來判斷投保資料要不要填）
function regFormBlock(event,{guest=false,contact={},answers={},familyNow=[]}={}){
  const form=cleanForm(event.form||{}), left=Math.max(0,form.family_max-familyNow.length);
  const needBirth=form.insurance&&!contact.birth_date, needNid=form.insurance&&!contact.has_national_id;
  const hasBirth=form.insurance&&contact.birth_date, hasNid=form.insurance&&contact.has_national_id&&!guest;
  const qs=(form.questions||[]).length;
  return `<div class="reg-form field full" data-event="${event.id}">
    ${qs?`<fieldset><legend>報名問卷</legend>${answerBlock(form,answers,["registration","person"])}</fieldset>`:""}
    ${form.insurance?`<fieldset><legend>投保資料（只用於活動保險）</legend>
      ${guest||needBirth?`<div class="field"><label>${guest?"":"你的"}出生日期 *</label><input data-p="birth_date" type="date" value="${escapeHtml(guest?"":contact.birth_date||"")}"></div>`
        :`<div class="field"><label>出生日期</label><input type="date" value="${escapeHtml(contact.birth_date||"")}" readonly><small class="muted">系統已有你的出生日期（投保沿用），請確認；如需更正請洽工作人員。</small></div>`}
      ${hasNid?`<div class="notice">系統已有你的身分證字號／護照號碼，投保會沿用，<b>不用再填</b>。要更新才在下面填。</div><div class="field"><label>身分證字號／護照號碼（要更新才填）</label><input data-p="national_id" maxlength="20" autocomplete="off" placeholder="不填＝沿用原本的"></div>`
        :`<div class="field"><label>${guest?"":"你的"}身分證字號／護照號碼 *</label><input data-p="national_id" maxlength="20" autocomplete="off" placeholder="身分證或護照號碼"></div><small class="muted">海外人士沒有身分證請填護照號碼。</small>`}
    </fieldset>`:""}
    ${form.emergency?`<fieldset><legend>緊急聯絡人</legend><div class="field"><label>姓名 *</label><input data-p="emergency_name" maxlength="40" value="${escapeHtml(contact.emergency_name||"")}"></div><div class="field"><label>關係 *</label><input data-p="emergency_relation" maxlength="20" value="${escapeHtml(contact.emergency_relation||"")}" placeholder="例如：配偶"></div><div class="field"><label>電話 *</label><input data-p="emergency_phone" type="tel" maxlength="20" value="${escapeHtml(displayPhone(contact.emergency_phone||""))}" placeholder="0912345678"></div></fieldset>`:""}
    ${form.want_address&&(guest||!contact.address)?`<fieldset><legend>聯絡地址</legend><div class="field"><label>${guest?"":"你的"}地址 *</label><input data-p="address" maxlength="200" value="" placeholder="縣市＋街道門牌，例如：台北市大安區和平東路一段 1 號"></div><small class="muted">會存進你的會員基本資料，方便活動通知與寄送。</small></fieldset>`:""}
    ${form.family_max?`<fieldset><legend>幫家人一起報名（${familyNow.length?`已報 ${familyNow.length} 位，還可加 ${left} 位`:`最多 ${form.family_max} 位`}）</legend>
      ${familyNow.length?`<p class="muted">已一起報名：${familyNow.map(f=>`${escapeHtml(f.name)}（${escapeHtml(f.relation||"")}）`).join("、")}</p>`:""}
      <div id="familyRows" data-max="${left}"></div>${left?`<button type="button" class="secondary" data-action="add-family">＋ 加一位家人</button>`:""}
      <label class="check-line" id="familyConsentLine" hidden><input type="checkbox" id="familyConsent"> 我已取得以上家人同意，提供他們的資料報名本活動與投保</label>
      <small class="muted">每位家人會各建一筆會員資料，報到時各自掃碼。</small></fieldset>`:""}
  </div>`;
}
// 條件題：上一題選到指定選項才顯示
function refreshConditional(root){
  for(const box of root.querySelectorAll(".person-answers")){
    const val=id=>box.querySelector(`[data-qid="${CSS.escape(id)}"] input:checked`)?.value||"";
    for(const w of box.querySelectorAll("[data-when-q]")) w.hidden=val(w.dataset.whenQ)!==w.dataset.whenIs;
  }
  const consent=root.querySelector("#familyConsentLine"); if(consent) consent.hidden=!root.querySelector("#familyRows .family-card");
}
function readAnswerBlock(box){
  const out={};
  if(!box) return out;
  for(const w of box.querySelectorAll("[data-qid]")){
    if(w.hidden) continue;
    const t=w.dataset.qtype, id=w.dataset.qid;
    if(t==="multi") out[id]=[...w.querySelectorAll("input:checked")].map(x=>x.value);
    else if(t==="single"||t==="yesno") out[id]=w.querySelector("input:checked")?.value||"";
    else out[id]=w.querySelector("input")?.value||"";
  }
  return out;
}
const phoneOrNull=v=>{ const s=String(v||"").trim(); return s?(normalizePhone(s,"886")||"bad"):null; };
// 從畫面讀出：答案、報名人補充資料、家人
function readRegForm(root){
  const block=root.querySelector(".reg-form"); if(!block) return null;
  const p=k=>block.querySelector(`[data-p=${k}]`)?.value?.trim()||"";
  const profile={birth_date:p("birth_date"),national_id:p("national_id").toUpperCase()};
  if(block.querySelector("[data-p=address]")) profile.address=p("address");
  if(block.querySelector("[data-p=emergency_name]")) Object.assign(profile,{emergency_name:p("emergency_name"),emergency_relation:p("emergency_relation"),emergency_phone:phoneOrNull(p("emergency_phone"))||""});
  const family=[...block.querySelectorAll("#familyRows .family-card")].map(c=>{ const f=k=>c.querySelector(`[data-f=${k}]`)?.value?.trim()||"";
    return {name:f("name"),relation:f("relation"),gender:f("gender"),birth_date:f("birth_date"),national_id:f("national_id").toUpperCase(),phone:phoneOrNull(f("phone")),answers:readAnswerBlock(c.querySelector(".person-answers"))}; });
  return {answers:readAnswerBlock(block.querySelector("fieldset .person-answers")),profile,family,family_consent:Boolean(block.querySelector("#familyConsent")?.checked)};
}
// 送出前先在手機上檢查一次（伺服器還會再檢查）
function checkRegPayload(event,payload,have){
  const form=cleanForm(event.form||{});
  const a=checkAnswers(form,payload.answers); if(a.error) return a.error;
  if(payload.profile.emergency_phone==="bad") return "緊急聯絡人電話格式不正確";
  const x=checkRegistrantExtra(payload.profile,form,have); if(x.error) return x.error;
  for(const [i,m] of payload.family.entries()){ if(m.phone==="bad") return `第 ${i+1} 位家人的手機格式不正確`; const r=checkFamilyMember(m,form,i); if(r.error) return r.error; }
  if(payload.family.length&&!payload.family_consent) return "請勾選「已取得家人同意提供資料」";
  return null;
}
function addFamilyCard(btn){
  const block=btn.closest(".reg-form"), box=block.querySelector("#familyRows"), max=Number(box.dataset.max||0);
  if(box.children.length>=max) return toast(`最多可以再加 ${max} 位家人`);
  const event=state.events.find(e=>e.id===block.dataset.event); if(!event) return;
  // 每人各答的題目，預設跟報名人目前的選擇一樣，可以再改
  const mine=readAnswerBlock(block.querySelector("fieldset .person-answers")), form=cleanForm(event.form||{});
  const preset={answers:Object.fromEntries(form.questions.filter(q=>q.per==="person"&&mine[q.id]!=null).map(q=>[q.id,mine[q.id]]))};
  box.insertAdjacentHTML("beforeend",familyCard(form,preset));
  refreshConditional(block); box.lastElementChild.querySelector("[data-f=name]").focus();
  if(box.children.length>=max) btn.hidden=true;
}
function removeFamilyCard(btn){
  const block=btn.closest(".reg-form"); btn.closest(".family-card").remove();
  const add=block.querySelector("[data-action=add-family]"); if(add) add.hidden=false;
  refreshConditional(block);
}
// 問卷答案「舊 → 新」的變更清單（學員二次確認、後台顯示改了哪裡、工作人員代改都用）
function answersDiffRows(event,oldA,newA){
  const form=cleanForm(event?.form||{}), out=[], o=oldA||{}, n=newA||{};
  for(const q of (form.questions||[])){ const a=answerText(o[q.id]), b=answerText(n[q.id]); if(a!==b) out.push({label:q.label,from:a||"（空白）",to:b||"（空白）"}); }
  return out;
}
function regEditDiff(event,m,payload){ return answersDiffRows(event,m?.answers,payload?.answers); }
function regEditConfirm(changes){
  const rows=changes.map(c=>`<div class="kpi-line"><span>${escapeHtml(c.label)}</span><strong>${escapeHtml(c.from)} → ${escapeHtml(c.to)}</strong></div>`).join("");
  modal(`<h2>確認修改報名資料</h2><p>你更改了以下資料，確定要修改嗎？</p>${rows}<div class="actions" style="margin-top:16px"><button data-action="confirm-reg-edit">確定修改</button><button class="secondary" data-action="close-modal">再檢查一下</button></div>`);
}
// ───── 工作人員代為編輯報名答案（功能 C2）─────
// 名單頁「編輯答案」：跳出問卷表單、預帶現值，只改問卷答案（不碰付款/繳費）。後端 admin_update_registration 再把關權限。
function regEditStaffForm(regId,eventId){
  const e=eventsAllOrgs().find(x=>x.id===eventId); if(!e) return toast("找不到活動");
  if(!canEditReg(e)) return toast("沒有權限修改報名資料");
  const r=roster().find(x=>(x.registration_id||x.id)===regId); if(!r) return toast("找不到這筆報名");
  if(r.cancelled_at) return toast("這筆報名已取消，無法編輯");
  const form=cleanForm(e.form||{}); if(!(form.questions||[]).length) return toast("這個活動沒有報名問卷");
  // 多費用方案活動：可改費用方案（預設「不變」；選一個就重鎖金額）
  const plans=feeModeOf(e)==="plans"?plansForEvent(state.fee_plans,e):[];
  const feeSel=plans.length?`<div class="field" style="margin:0 0 12px"><label>費用方案</label><select id="regEditFeePlan">
      <option value="">（不變${r.fee_plan_name?"：目前 "+escapeHtml(r.fee_plan_name):"／尚未設定"}）</option>
      ${plans.map(p=>`<option value="${escapeHtml(p.id)}" ${r.fee_plan_id===p.id?"selected":""}>${escapeHtml(p.name)}${p.amount!=null?`（應繳 ${amountText(p.amount)}）`:""}</option>`).join("")}
    </select></div>`:"";
  modal(`<h2>代為修改報名答案</h2>
    <p class="muted" style="margin:0 0 10px">${escapeHtml(r.name||"")} ${escapeHtml(r.member_no||"")}・${escapeHtml(eventLabel(e))}</p>
    ${feeSel}
    <div class="reg-edit-staff" data-reg="${escapeHtml(regId)}" data-event="${escapeHtml(eventId)}">${answerBlock(form,r.answers||{},["registration","person"])}</div>
    <div class="actions" style="margin-top:16px"><button data-action="confirm-reg-edit-staff">儲存修改</button><button class="secondary" data-action="close-modal">取消</button></div>`);
  const box=$(".reg-edit-staff"); if(box){ refreshConditional(box); box.addEventListener("change",()=>refreshConditional(box)); }
}
async function submitRegEditStaff(){
  const box=$(".reg-edit-staff"); if(!box) return;
  const regId=box.dataset.reg, eventId=box.dataset.event;
  const e=eventsAllOrgs().find(x=>x.id===eventId); if(!e) return;
  if(!canEditReg(e)) return toast("沒有權限修改報名資料");
  const r=roster().find(x=>(x.registration_id||x.id)===regId); if(!r) return toast("找不到這筆報名");
  const newAnswers=readAnswerBlock(box.querySelector(".person-answers"));
  const changes=answersDiffRows(e,r.answers,newAnswers);
  const feeEl=$("#regEditFeePlan"); const newPlanId=feeEl&&feeEl.value?feeEl.value:null;
  const feeChanged=Boolean(newPlanId)&&newPlanId!==r.fee_plan_id;
  if(!changes.length&&!feeChanged){ closeModal(); return toast("沒有變更"); }
  const doneMsg=feeChanged?`已儲存修改${changes.length?`（${changes.length} 項＋費用方案）`:"（費用方案）"}`:`已儲存修改（${changes.length} 項）`;
  if(live){
    const {error}=await supabase.rpc("admin_update_registration",{p_registration_id:regId,p_answers:newAnswers,p_fee_plan_id:newPlanId});
    if(error){ const msg=/FORBIDDEN/.test(error.message)?"你沒有權限修改這筆報名":/NOT_EDITABLE/.test(error.message)?"這筆報名已取消，無法編輯":/NOT_FOUND/.test(error.message)?"找不到這筆報名":/FEE_PLAN/.test(error.message)?"費用方案無效，請重新選擇":error.message; return toast("修改失敗："+msg); }
    await refreshOne(regId); closeModal(); render(); toast(doneMsg);
  } else {
    const reg=state.registrations.find(x=>x.id===regId);
    if(reg){ const before={answers:reg.answers||{},fee_plan_name:reg.fee_plan_name,amount:reg.amount}; reg.answers=newAnswers; reg.edited_at=new Date().toISOString();
      if(feeChanged){ const plan=plansForEvent(state.fee_plans,e).find(p=>p.id===newPlanId); if(plan) Object.assign(reg,{fee_plan_id:plan.id,fee_plan_name:plan.name,amount:plan.amount}); }
      reg.last_edit={at:reg.edited_at,source:"staff",actor:who()?.display_name||who()?.name||"工作人員",before}; }
    persist(); closeModal(); render(); toast(doneMsg);
  }
}
// 已是會員：送出問卷（新報名，或已報名後修改答案／追加家人）
async function submitRegFormMember(formEl,confirmed){
  const event=state.events.find(e=>e.id===formEl.dataset.event); if(!event) return;
  if(!regMember?.registered&&!requiredReadsOk()) return;  // 第一次報名才要求必讀同意；修改已報名資料不重複擋
  const payload=readRegForm(formEl), c=regMember?.contact||{};
  const err=checkRegPayload(event,payload,{birth_date:Boolean(c.birth_date),national_id:Boolean(c.has_national_id),address:Boolean(c.address)}); if(err) return toast(err);
  const plan=formEl.querySelector("[name=fee_plan]:checked");
  if(feeModeOf(event)==="plans"&&!regMember?.registered&&!plan) return toast("請選擇費用方案");
  // 修改報名二次確認：編輯既有報名、且問卷答案有變更時，先列出「舊 → 新」讓本人確認（避免長者誤改）
  if(!confirmed&&regMember?.registered){ const changes=regEditDiff(event,regMember,payload); if(changes.length) return regEditConfirm(changes); }
  const btn=formEl.querySelector("button[type=submit]"); btn.disabled=true; btn.textContent="送出中…";
  const data=await memberApi("register_form",{event_id:event.id,...payload,fee_plan_id:plan?plan.value:null,installments:pickedInstallments(formEl)}); if(data.pending)return;
  if(data.error){ btn.disabled=false; btn.textContent=regMember?.registered?"更新報名資料":"送出報名"; return toast(data.error); }
  if(data.code==="NOT_MEMBER"){ regMember={eventId:event.id,status:"guest"}; return render(); }
  await refreshEventCounts();
  const fam=data.family?`，並幫 ${data.family} 位家人報名`:"";
  regMember=null;
  registeredView(event.id,data.already?`已更新報名資料${fam}`:`報名完成${fam}`,data.already?null:data.review);
}
// 已報名：顯示自己的答案與一起報名的家人，可以修改
function regFormSummary(event,m){
  const form=cleanForm(event.form||{}), a=m.answers||{};
  const rows=visibleQuestions(form,a).filter(q=>answerText(a[q.id])).map(q=>`<div class="kpi-line"><span>${escapeHtml(q.label)}</span><strong>${escapeHtml(answerText(a[q.id]))}</strong></div>`).join("");
  const fam=(m.family||[]).length?`<p>一起報名的家人：${m.family.map(f=>`${escapeHtml(f.name)}（${escapeHtml(f.relation||"")}）`).join("、")}</p>`:"";
  return `${rows}${fam}`;
}

// ───── 學員頁面 ─────
// 雲端：每次都帶 LINE ID Token 呼叫 member 函式，後端驗證後只回本人的資料。
// 展示：用 state 模擬同一套回應格式，規則與資料庫函式一致（見 lib.js）。
async function memberApi(action,payload={}){
  if(live){
    if(studentMode()){
      const {data:{session}}=await supabase.auth.getSession();
      if(!session){ setStudentMode(false); location.hash="#signin"; return {pending:true}; }
      const {res,body}=await memberCall({...payload,action,accessToken:session.access_token});
      if(res.status===401||body.code==="NOT_STUDENT"){ await studentSignOut(); location.hash="#signin"; toast(body.error||"請重新登入"); return {pending:true}; }
      return res.ok?body:{error:body.error||"暫時無法完成"};
    }
    if(!lineReady()) return {error:LINE_NOT_READY};
    await liffReady;
    if(!lineSignedIn()){ lineLogin(); return {pending:true}; }
    const {res,body}=await memberCall({...payload,action,idToken:window.liff.getIDToken()});
    return res.ok?body:{error:body.error||"暫時無法完成"};
  }
  return demoMemberApi(action,payload);
}
async function memberCall(payload){
  const res=await fetch(`${config.supabaseUrl}/functions/v1/member`,{method:"POST",headers:{"Content-Type":"application/json",apikey:config.supabasePublishableKey},body:JSON.stringify(payload)});
  return {res,body:await res.json().catch(()=>({error:"連線失敗，請稍後再試"}))};
}

// ───── 沒有 LINE 的學員：帳號密碼登入 ─────
// 登入成功時記下「帳密學員」，之後學員頁改用 Supabase 登入憑證（同網域的工作人員登入不會被當成學員）。
const STUDENT_FLAG="chaoren-student-login";
// 帳密學員沒有綁 LINE，收不到 LINE 提醒
const remindText=()=>studentMode()?"活動前請留意工作人員的通知":"活動前將透過 LINE 發送提醒";
// 報名成功／已報名的提示內文（Rosanna 建議：加感謝詞；付費活動加繳費提醒。免費活動不提繳費。）
function regThanksBody(event){
  let base;
  if(!event||isFreeEvent(event)) base=`謝謝您完成報名 🙏 ${remindText()}。`;
  else { const amt=event.fee_mode==="single"&&event.fee_amount!=null?amountText(event.fee_amount):""; base=`謝謝您完成報名 🙏 ${amt?`本活動費用 ${amt}，`:"本活動需繳費，"}請依活動繳費資訊完成付款；${remindText()}。`; }
  // 第1區D：活動自訂完成訊息接在系統預設下面（跳脫後換行轉 <br>，避免 XSS；http/https 網址自動變連結）
  const custom=cleanDoneMessage(event?.done_message);
  const customHtml=escapeHtml(custom).replace(/\n/g,"<br>").replace(/(https?:\/\/[^\s<，。、）】」]+)/g,'<a href="$1" target="_blank" rel="noopener">$1</a>');
  return custom?`${base}<br><br>${customHtml}`:base;
}
const registeredNotice=(event,name)=>`✓ ${escapeHtml(name)}，${regThanksBody(event)}`;
function studentMode(){ if(!live) return Boolean(state.demoStudent||state.demoApplicant); try{ return localStorage.getItem(STUDENT_FLAG)==="1"; }catch{ return false; } }
function setStudentMode(on){ try{ on?localStorage.setItem(STUDENT_FLAG,"1"):localStorage.removeItem(STUDENT_FLAG); }catch{} }
async function studentSignOut(){
  if(live){ setStudentMode(false); await supabase.auth.signOut(); } else { state.demoStudent=null; state.demoApplicant=null; persist(); }
}
function signin(){
  const phoneFirst = query().get("as")==="phone";  // 從「用手機號碼登入」進來時預設選手機，免學員自己切
  return `<article class="card student-card" style="max-width:480px;margin:20px auto"><h1>${phoneFirst?"手機號碼登入":"帳號密碼登入"}</h1><p class="muted">用手機號碼（或 Email）加密碼登入。密碼由工作人員設定，預設是你的西元出生年月日 8 碼（例：1958 年 11 月 2 日 → 19581102）。</p>
    <form id="signinForm"><div class="form-grid">
      <div class="field full"><label>帳號</label><div class="actions"><label><input type="radio" name="login_type" value="email" ${phoneFirst?"":"checked"}> Email</label><label><input type="radio" name="login_type" value="phone" ${phoneFirst?"checked":""}> 手機</label></div></div>
      <div class="field full" data-login="email" ${phoneFirst?"hidden":""}><label>Email</label><input name="email" type="email" autocomplete="username"></div>
      <div class="full" data-login="phone" ${phoneFirst?"":"hidden"}>${phoneField("手機")}</div>
      <div class="field full"><label>密碼</label><input name="password" type="password" required autocomplete="current-password"></div>
      <button class="field full" type="submit">登入</button></div></form>
    <p style="margin-top:12px">第一次使用？<a href="#apply">申請帳號</a></p><p class="muted">忘記密碼？請洽工作人員重新產生連結。</p><p><a href="#me">改用 LINE 登入</a></p></article>`;
}
async function submitSignin(data){
  const type=data.login_type==="phone"?"phone":"email";
  let value=data.email;
  if(type==="phone"){ const ph=readPhone(data); if(ph.error||!ph.phone) return toast(ph.error||"請輸入手機"); value=ph.phone; }
  const email=studentAuthEmail(type,value); if(!email) return toast(type==="phone"?"請輸入正確的手機":"請輸入正確的 Email");
  if(live){
    const {error}=await supabase.auth.signInWithPassword({email,password:data.password});
    if(error) return toast("帳號或密碼不正確");
    setStudentMode(true);
  } else {
    const a=Object.entries(state.student_accounts||{}).find(([,x])=>studentAuthEmail(x.login_type,x.login)===email&&x.password&&x.password===data.password);
    if(!a){ const p=(state.student_applications||[]).find(x=>x.status==="pending"&&studentAuthEmail(x.login_type,x.login)===email&&x.password===data.password); if(!p) return toast("帳號或密碼不正確"); state.demoApplicant=p.id; state.demoStudent=null; persist(); location.hash="#me"; return toast("登入成功"); }
    state.demoStudent=a[0]; state.demoApplicant=null; persist();
  }
  location.hash="#me"; toast("登入成功");
}
// 沒有 LINE 的學員自己申請帳號密碼；總管理在後台「待開通」開通後才能看資料、報名
function apply(){
  return `<article class="card student-card" style="max-width:560px;margin:20px auto"><h1>申請帳號</h1><p class="muted">給沒有 LINE 的學員（例如海外）。送出後請等工作人員開通，開通後就能用帳號密碼登入、報名活動。有 LINE 的朋友請直接用 LINE 登入。</p>
    <form id="applyForm"><div class="form-grid">
      <div class="field full"><label>登入帳號用</label><div class="actions"><label><input type="radio" name="login_type" value="phone" checked> 手機</label><label><input type="radio" name="login_type" value="email"> Email</label></div></div>
      <div class="field"><label>姓名 *</label><input name="name" required maxlength="40" autocomplete="name"></div>
      ${phoneField("手機",'',{required:true,autocomplete:"tel"})}
      <div class="field"><label id="applyEmailLabel">Email（選填）</label><input name="email" type="email" maxlength="120" autocomplete="email"></div>
      ${genderField()}
      <div class="field"><label>出生年月日 *</label><input name="birth_date" type="date" required min="1900-01-01"></div>
      ${cityField("",true)}
      <div class="field"><label>密碼 *（至少 8 個字）</label><input name="password" type="password" required minlength="8" maxlength="72" autocomplete="new-password"></div>
      <div class="field"><label>再輸入一次密碼 *</label><input name="again" type="password" required minlength="8" maxlength="72" autocomplete="new-password"></div>
      <label class="field full"><span><input type="checkbox" name="privacy" required> 我已閱讀並同意<a href="${STUDENT_HOME}privacy.html" target="_blank">個資告知</a>，資料僅用於活動與會員服務。</span></label>
      <label class="field full"><span><input type="checkbox" name="marketing"> 我同意接收後續活動與課程訊息，可隨時撤回。</span></label>
      <button class="field full" type="submit">送出申請</button></div></form>
    <p style="margin-top:12px">已經申請過？<a href="#signin">帳號密碼登入</a></p></article>`;
}
async function submitApply(form,data){
  const ph=readPhone(data); if(ph.error||!ph.phone) return toast(ph.error||"請填寫手機");
  const checked=checkProfile({...data,phone:ph.phone}); if(checked.error) return toast(checked.error);
  const type=data.login_type==="email"?"email":"phone";
  const miss=missingRequired(checked.value,{emailOptional:type!=="email"}); if(miss) return toast(miss);
  if(type==="email"&&!checked.value.email) return toast("用 Email 當帳號時，請填寫 Email");
  const problem=checkNewPassword(data.password,data.again); if(problem) return toast(problem);
  if(!data.privacy) return toast("請先同意個資告知");
  const btn=form.querySelector("button[type=submit]"); btn.disabled=true; btn.textContent="送出中…";
  const payload={...checked.value,login_type:type,password:data.password,privacy:true,marketing:data.marketing==="on"};
  const res=live?(await memberCall({action:"apply",...payload})).body:demoApply(payload);
  if(!res.ok){ btn.disabled=false; btn.textContent="送出申請"; return toast(res.error||"暫時無法完成"); }
  if(live){ const {error}=await supabase.auth.signInWithPassword({email:res.email,password:data.password}); if(!error) setStudentMode(true); }
  location.hash="#me"; toast("申請已送出");
}
const pendingCard=name=>`<article class="card result-card"><div class="result-icon" aria-hidden="true">…</div><h1>申請已送出</h1><p>${escapeHtml(name||"")}，謝謝你！工作人員開通後，你就能在這裡看到自己的資料並報名活動。</p><p class="muted">開通後不會另外通知，請過一段時間再回來看看；急的話可以洽工作人員。</p><button class="secondary" data-action="student-logout">登出</button></article>`;
// 展示版：申請存在 state.student_applications；用申請的帳號密碼登入時，先記成「申請中」
function demoApply(p){
  const email=studentAuthEmail(p.login_type,p.login_type==="email"?p.email:p.phone);
  const taken=Object.values(state.student_accounts||{}).some(a=>studentAuthEmail(a.login_type,a.login)===email)||(state.student_applications||[]).some(a=>a.status==="pending"&&studentAuthEmail(a.login_type,a.login)===email);
  if(taken) return {error:"這個帳號已經申請過或已有人使用；忘記密碼請洽工作人員"};
  if(phoneOwner(p.phone)) return {error:"這支手機已經是會員了，不能重複註冊。請改用 LINE 登入，或洽工作人員協助。"};
  if((state.student_applications||[]).some(a=>a.status==="pending"&&a.phone===p.phone)) return {error:"這支手機已經送出申請，請等工作人員開通；有問題請洽工作人員。"};
  const app={id:crypto.randomUUID(),...p,login:p.login_type==="email"?p.email:p.phone,status:"pending",created_at:new Date().toISOString()};
  state.student_applications=[...(state.student_applications||[]),app]; state.applications=state.student_applications.filter(a=>a.status==="pending");
  state.demoApplicant=app.id; state.demoStudent=null; persist(); return {ok:true};
}

// ───── 總管理：待開通的學員申請 ─────
function applications(){
  const list=state.applications||[];
  const row=a=>`<article class="card" style="margin-bottom:12px"><div class="card-title"><h2>${escapeHtml(a.name)}</h2><span class="muted">${fmtDate(a.created_at)} 申請</span></div>
    <div class="kpi-line"><span>登入帳號</span><strong>${a.login_type==="phone"?"手機":"Email"} ${escapeHtml(a.login_type==="phone"?displayPhone(a.login):a.login)}</strong></div>
    <div class="kpi-line"><span>手機</span><strong>${escapeHtml(displayPhone(a.phone))}</strong></div><div class="kpi-line"><span>Email</span><strong>${escapeHtml(a.email||"—")}</strong></div>
    <div class="kpi-line"><span>性別／生日</span><strong>${escapeHtml(a.gender)}・${escapeHtml(a.birth_date||"—")}</strong></div><div class="kpi-line"><span>居住縣市</span><strong>${escapeHtml(a.residence_city||"—")}</strong></div>
    <div class="actions" style="margin-top:12px"><button data-action="approve-application" data-id="${a.id}">開通（建立新會員）</button><button class="danger" data-action="reject-application" data-id="${a.id}">拒絕</button></div></article>`;
  return `${pageHead("待開通的學員","沒有 LINE 的學員自己申請帳號密碼。確認是本人後按開通，系統會建立一位新會員；拒絕會刪掉他的登入帳號，對方可以重新申請。")}${list.length?list.map(row).join(""):`<div class="empty">目前沒有待開通的申請。</div>`}`;
}
async function reviewApplication(id,approve){
  const a=(state.applications||[]).find(x=>x.id===id); if(!a||!isAdmin()) return;
  if(!confirm(approve?`開通「${a.name}」並建立新會員？`:`拒絕「${a.name}」的申請？他的登入帳號會被刪除。`)) return;
  if(live){
    if(approve){ const {error}=await supabase.rpc("admin_approve_student_application",{p_id:id}); if(error) return toast(error.message.includes("NOT_PENDING")?"這筆申請已經處理過了":isPhoneDup(error)?"開通失敗：這支手機已經是其他會員，請先到會員資料搜尋這支手機確認":"開通失敗："+error.message); }
    else { const res=await callStaff("reject_application",{id}); if(res.error) return toast(res.error); }
    await loadLiveData();
  } else {
    const app=state.student_applications.find(x=>x.id===id); app.status=approve?"approved":"rejected";
    if(approve){
      const c={id:crypto.randomUUID(),member_no:nextMemberNo(),name:app.name,display_name:"",phone:app.phone,email:app.email||"",gender:app.gender,birth_date:app.birth_date,region_id:null,residence_city:app.residence_city,address:"",national_id:"",notes:"自行申請帳號密碼登入（沒有 LINE）",line_user_id:null,line_status:"unknown",marketing_consent:app.marketing,tags:[],last_interaction_at:new Date().toISOString(),created_at:new Date().toISOString()};
      state.contacts.push(c); state.student_accounts={...(state.student_accounts||{}),[c.id]:{login_type:app.login_type,login:app.login,password:app.password,used:true}};
      if(state.demoApplicant===id){ state.demoApplicant=null; state.demoStudent=c.id; }
    }
    state.applications=state.student_applications.filter(x=>x.status==="pending");
  }
  audit(approve?"開通學員申請":"拒絕學員申請",a.name); persist(); render(); toast(approve?`已開通，已建立會員「${a.name}」`:"已拒絕");
}

// 一次性連結：打開頁面只查詢不兌換（聊天軟體的預覽機器人不會用掉連結），按下「設定密碼」才兌換
function activate(){ return `<div id="studentArea"><div class="empty">正在確認連結…</div></div>`; }
async function loadActivate(){
  const token=query().get("t")||"";
  const info=live?(await memberCall({action:"link_info",token})).body:demoStudentLink("link_info",{token});
  const area=$("#studentArea"); if(!area) return;
  if(!info.ok){ area.innerHTML=`<article class="card result-card fail"><div class="result-icon" aria-hidden="true">!</div><h1>無法開通</h1><p>${escapeHtml(info.error||"這個連結已失效，請洽工作人員重新產生")}</p></article>`; return; }
  const login=info.login_type==="phone"?displayPhone(info.login):info.login;
  area.innerHTML=`<article class="card student-card" style="max-width:480px;margin:20px auto"><h1>設定登入密碼</h1><p>${escapeHtml(info.name||"")}，你的登入帳號是<strong>${info.login_type==="phone"?"手機":" Email"} ${escapeHtml(login)}</strong>。設定密碼後，之後就用這個帳號加密碼登入。</p>
    <form id="activateForm"><input type="hidden" name="token" value="${escapeHtml(token)}"><div class="form-grid">
      <div class="field full"><label>新密碼（至少 8 個字）</label><input name="password" type="password" required minlength="8" maxlength="72" autocomplete="new-password"></div>
      <div class="field full"><label>再輸入一次</label><input name="again" type="password" required minlength="8" maxlength="72" autocomplete="new-password"></div>
      <button class="field full" type="submit">設定密碼並登入</button></div></form></article>`;
}
async function submitActivate(form,data){
  const problem=checkNewPassword(data.password,data.again); if(problem) return toast(problem);
  const btn=form.querySelector("button[type=submit]"); btn.disabled=true; btn.textContent="設定中…";
  const res=live?(await memberCall({action:"activate",token:data.token,password:data.password})).body:demoStudentLink("activate",data);
  if(!res.ok){ btn.disabled=false; btn.textContent="設定密碼並登入"; return toast(res.error||"暫時無法完成"); }
  if(live){
    const {error}=await supabase.auth.signInWithPassword({email:res.email,password:data.password});
    if(error){ location.hash="#signin"; return toast("密碼已設定，請用帳號密碼登入"); }
    setStudentMode(true);
  }
  history.replaceState(null,"",location.pathname+"#me"); render(); toast("密碼已設定，歡迎！");
}

function demoMemberApi(action,payload){
  if(state.demoApplicant){ const app=(state.student_applications||[]).find(x=>x.id===state.demoApplicant); if(app?.status==="pending") return {code:"PENDING",name:app.name}; state.demoApplicant=null; persist(); return {error:"登入已過期，請重新登入"}; }
  const line=state.demoLine; let me=state.demoStudent?state.contacts.find(c=>c.id===state.demoStudent&&!c.anonymized_at):state.contacts.find(c=>c.line_user_id===line&&!c.anonymized_at);
  const notMember={code:"NOT_MEMBER",displayName:"LINE 新朋友",regions:state.regions};
  if(action==="me"){
    if(!me)return notMember;
    const regs=state.registrations.filter(r=>r.contact_id===me.id).map(r=>({...r,events:state.events.find(e=>e.id===r.event_id)}));
    const events=state.events.filter(e=>e.status==="published"&&new Date(e.starts_at)>new Date()).sort((a,b)=>new Date(a.starts_at)-new Date(b.starts_at));
    const family=state.registrations.filter(r=>r.registered_by===me.id).map(r=>({event_id:r.event_id,relation:r.relation,cancelled_at:r.cancelled_at,name:state.contacts.find(c=>c.id===r.contact_id)?.name||""}));
    return {ok:true,contact:{...me,national_id:undefined,has_national_id:Boolean(me.national_id||me.national_id_masked),region_name:regionName(me.region_id)},registrations:regs,family,events};
  }
  if(action==="update_profile"){
    if(!me)return notMember;
    const checked=checkProfile(payload); if(checked.error)return {error:checked.error};
    if(phoneOwner(checked.value.phone,me.id)) return {error:"這支手機已經是其他會員在使用，請確認號碼，或洽工作人員協助。"};
    Object.assign(me,checked.value,{marketing_consent:Boolean(payload.marketing),last_interaction_at:new Date().toISOString()}); audit("學員自行修改資料",me.name); persist();
    return {ok:true};
  }
  if(action==="signup"){
    if(me)return {ok:true,contactId:me.id,existing:true};
    const legacy=findLegacyContact(state.contacts,payload);
    if(!legacy&&phoneOwner(payload.phone)) return {error:"這支手機已經是會員了，不能重複註冊。請改用 LINE 登入，或洽工作人員協助。"};
    const fields={gender:payload.gender||null,birth_date:payload.birth_date||null,region_id:payload.region_id||null,residence_city:payload.residence_city||null,email:payload.email||""};
    let id;
    if(legacy){ id=legacy.id; for(const [k,v] of Object.entries(fields)) if(!legacy[k]&&v)legacy[k]=v; Object.assign(legacy,{line_user_id:line,display_name:"LINE 新朋友",line_status:"active",marketing_consent:Boolean(payload.marketing),last_interaction_at:new Date().toISOString()}); }
    else { id=crypto.randomUUID(); state.contacts.push({id,member_no:nextMemberNo(),name:payload.name.trim(),phone:payload.phone,...fields,address:"",national_id:"",notes:"",display_name:"LINE 新朋友",line_user_id:line,line_status:"active",marketing_consent:Boolean(payload.marketing),tags:[],last_interaction_at:new Date().toISOString(),created_at:new Date().toISOString()}); }
    persist(); return {ok:true,contactId:id,linked:Boolean(legacy)};
  }
  if(action==="register"){
    if(!me)return notMember;
    const event=state.events.find(e=>e.id===payload.event_id);
    let reg=state.registrations.find(r=>r.event_id===event.id&&r.contact_id===me.id);
    if(reg&&!reg.cancelled_at)return {ok:true,already:true,name:me.name,eventTitle:event.title,review:reg.review_status};
    const review=demoDecideReview(event,1); if(review==="__FULL__") return {error:"活動已額滿"};
    let snap=null;
    if(feeModeOf(event)==="plans"){ snap=demoPlanSnapshot(event,payload.fee_plan_id,review===null); if(snap.error) return {error:snap.error}; }
    if(reg) Object.assign(reg,{attendance_status:"registered",cancelled_at:null,registered_at:new Date().toISOString(),review_status:review});
    else state.registrations.push(reg={id:crypto.randomUUID(),event_id:event.id,contact_id:me.id,attendance_status:"registered",payment_status:"pending",source:"line",registered_at:new Date().toISOString(),cancelled_at:null,review_status:review});
    if(snap) Object.assign(reg,{amount:snap.plan.amount,fee_plan_id:snap.plan.id,fee_plan_name:snap.plan.name}); else registerFeeDemo(reg);
    reg.installments=Math.min(maxInstallments(event),Math.max(1,Math.floor(Number(payload.installments))||1));
    event.registration_count=state.registrations.filter(r=>r.event_id===event.id&&!r.cancelled_at).length; persist();
    return {ok:true,already:false,name:me.name,eventTitle:event.title,review};
  }
  if(action==="register_form") return demoRegisterForm(me,payload);
  if(action==="checkin"){
    const event=state.events.find(e=>e.id===payload.event_id);
    const problem=checkinProblem(event,payload.token,state.checkin_codes?.[payload.event_id],new Date(),isMultiSession(event));
    if(problem)return {error:CHECKIN_MESSAGES[problem],code:problem};
    let joined=false;
    if(!me&&payload.quickJoin){ me={id:crypto.randomUUID(),member_no:nextMemberNo(),name:"LINE 新朋友",phone:"",email:"",gender:null,birth_date:null,region_id:null,address:"",national_id:"",notes:"LINE 掃碼快速報到建立，尚未填電話等資料",display_name:"LINE 新朋友",line_user_id:line,line_status:"active",marketing_consent:false,tags:[],last_interaction_at:new Date().toISOString(),created_at:new Date().toISOString()}; state.contacts.push(me); joined=true; }
    if(!me)return notMember;
    let reg=state.registrations.find(r=>r.event_id===event.id&&r.contact_id===me.id); let already=false;
    if(!reg){ reg={id:crypto.randomUUID(),event_id:event.id,contact_id:me.id,payment_status:"pending",source:"walk-in",registered_at:new Date().toISOString()}; state.registrations.push(reg); event.registration_count=(event.registration_count||0)+1; }
    else if(reg.attendance_status==="attended"&&!reg.cancelled_at) already=true;
    if(!already){ Object.assign(reg,{attendance_status:"attended",cancelled_at:null,checked_in_at:new Date().toISOString()}); registerFeeDemo(reg); me.last_interaction_at=new Date().toISOString(); me.tags=eventTagsAfterCheckin(me.tags||[],eventTagName(event),true); }
    persist(); return {ok:true,already,joined,checkedInAt:reg.checked_in_at,name:me.name,eventTitle:event.title,region:me.region_id?regionName(me.region_id):null};
  }
  // 會員報到專區（第4區）展示版：規則同 member 函式 checkin_list／self_checkin＋資料庫 member_self_checkin
  if(action==="checkin_list"){
    if(!me)return notMember;
    const now=new Date();
    const myTagIds=(state.tags||[]).filter(t=>(me.tags||[]).includes(t.name)).map(t=>String(t.id));
    const sessions=state.events.filter(e=>e.checkin_enabled&&["published","completed"].includes(e.status)&&checkinAreaOpen(e,now,isMultiSession(e))&&checkinAudienceAllows(myTagIds,e))
      .map(e=>{ const r=state.registrations.find(x=>x.event_id===e.id&&x.contact_id===me.id&&!x.cancelled_at); return {id:e.id,title:e.title,session_name:e.session_name,location:e.location,starts_at:e.starts_at,ends_at:e.ends_at,attended:r?.attendance_status==="attended"}; });
    return {ok:true,sessions};
  }
  if(action==="self_checkin"){
    const event=state.events.find(e=>e.id===payload.event_id);
    if(!event||!["published","completed"].includes(event.status))return {error:"這堂課目前未開放",code:"EVENT_CLOSED"};
    if(!event.checkin_enabled)return {error:"這堂課沒有開放報到專區自助報到",code:"NOT_CHECKIN_EVENT"};
    if(!checkinAreaOpen(event,new Date(),isMultiSession(event))){ const w=checkinWindow(event,isMultiSession(event)); const notOpen=w.opensAt&&new Date()<w.opensAt; return notOpen?{error:"報到還沒開放，請在報到時段內再試",code:"NOT_OPEN"}:{error:"這堂課的報到已結束",code:"CHECKIN_CLOSED"}; }
    if(!me)return notMember;
    const myTagIds=(state.tags||[]).filter(t=>(me.tags||[]).includes(t.name)).map(t=>String(t.id));
    if(!checkinAudienceAllows(myTagIds,event))return {error:"這堂課不開放給你報到",code:"NOT_ELIGIBLE"};
    let reg=state.registrations.find(r=>r.event_id===event.id&&r.contact_id===me.id); let already=false;
    if(!reg){ reg={id:crypto.randomUUID(),event_id:event.id,contact_id:me.id,payment_status:"pending",source:"self-checkin",registered_at:new Date().toISOString()}; state.registrations.push(reg); event.registration_count=(event.registration_count||0)+1; }
    else if(reg.attendance_status==="attended"&&!reg.cancelled_at) already=true;
    if(!already){ Object.assign(reg,{attendance_status:"attended",cancelled_at:null,checked_in_at:new Date().toISOString()}); registerFeeDemo(reg); me.last_interaction_at=new Date().toISOString(); me.tags=eventTagsAfterCheckin(me.tags||[],eventTagName(event),true); }
    persist(); return {ok:true,already,checkedInAt:reg.checked_in_at,name:me.name,eventTitle:event.title,region:me.region_id?regionName(me.region_id):null,online:event.online_url?{url:event.online_url,welcome:event.online_welcome||"",meeting_id:event.online_meeting_id||"",passcode:event.online_passcode||""}:null};
  }
}
// 展示版的會員報名（含問卷與家人）：規則同 member 函式＋資料庫 member_register_form
function demoRegisterForm(me,payload){
  if(!me) return {code:"NOT_MEMBER",displayName:"LINE 新朋友",regions:state.regions};
  const event=state.events.find(e=>e.id===payload.event_id);
  if(!event||event.status!=="published") return {error:"活動目前未開放"};
  if(new Date(event.registration_deadline)<new Date()) return {error:"報名已截止"};
  const form=cleanForm(event.form||{});
  const a=checkAnswers(form,payload.answers); if(a.error) return a;
  const x=checkRegistrantExtra(payload.profile||{},form,{birth_date:Boolean(me.birth_date),national_id:Boolean(me.national_id||me.national_id_masked),address:Boolean(me.address)}); if(x.error) return x;
  const fam=[]; for(const [i,m] of (payload.family||[]).entries()){ const r=checkFamilyMember(m,form,i); if(r.error) return r; fam.push(r.value); }
  if(fam.length&&!payload.family_consent) return {error:"請先勾選「已取得家人同意提供資料」"};
  const regs=state.registrations.filter(r=>r.event_id===event.id);
  const had=regs.filter(r=>r.registered_by===me.id&&!r.cancelled_at).length;
  if(had+fam.length>form.family_max) return {error:form.family_max?`這場活動最多可以幫 ${form.family_max} 位家人報名`:"這場活動不開放幫家人報名"};
  let reg=regs.find(r=>r.contact_id===me.id); const already=Boolean(reg&&!reg.cancelled_at);
  // 審核／候補：新報名者（含家人）整組決定；已報名者再加報家人時家人另算
  let review, reviewFam;
  if(!already){ review=demoDecideReview(event,1+fam.length); if(review==="__FULL__") return {error:"名額不足，無法全部報名（含家人）"}; reviewFam=review; }
  else if(fam.length){ reviewFam=demoDecideReview(event,fam.length); if(reviewFam==="__FULL__") return {error:"名額不足，無法幫家人報名"}; }
  let snap=null;
  if(feeModeOf(event)==="plans"&&!already){ snap=demoPlanSnapshot(event,payload.fee_plan_id,review===null); if(snap.error) return {error:snap.error}; }
  const now=new Date().toISOString(), p=x.value;
  if("emergency_name" in p) Object.assign(me,{emergency_name:p.emergency_name,emergency_relation:p.emergency_relation,emergency_phone:p.emergency_phone});
  if(p.birth_date&&!me.birth_date) me.birth_date=p.birth_date;
  if(p.national_id&&!me.national_id){ me.national_id=p.national_id; me.national_id_masked=maskNationalId(p.national_id); }
  if(p.address&&!me.address) me.address=p.address;
  if(!reg){ reg={id:crypto.randomUUID(),event_id:event.id,contact_id:me.id,attendance_status:"registered",payment_status:"pending",source:"line",registered_at:now,cancelled_at:null,answers:a.value}; state.registrations.push(reg); if(snap) Object.assign(reg,{amount:snap.plan.amount,fee_plan_id:snap.plan.id,fee_plan_name:snap.plan.name}); else registerFeeDemo(reg); }
  else if(!already){ Object.assign(reg,{attendance_status:"registered",cancelled_at:null,registered_at:now,answers:a.value}); if(snap) Object.assign(reg,{amount:snap.plan.amount,fee_plan_id:snap.plan.id,fee_plan_name:snap.plan.name}); else registerFeeDemo(reg); }
  else reg.answers=a.value;
  if(!already) reg.installments=Math.min(maxInstallments(event),Math.max(1,Math.floor(Number(payload.installments))||1));
  if(!already) reg.review_status=review;
  me.last_interaction_at=now;
  if(fam.length) reg.group_id=reg.group_id||reg.id;
  for(const m of fam){
    const dup=state.contacts.filter(c=>!c.anonymized_at&&((m.phone&&c.phone===m.phone)||(m.national_id&&c.national_id===m.national_id)||(m.birth_date&&c.birth_date===m.birth_date&&c.name===m.name))).map(c=>c.member_no).slice(0,5);
    const c={id:crypto.randomUUID(),member_no:nextMemberNo(),name:m.name,display_name:"",phone:m.phone||"",email:"",gender:m.gender,birth_date:m.birth_date,region_id:me.region_id||null,residence_city:me.residence_city||null,address:"",
      national_id:m.national_id||"",national_id_masked:m.national_id?maskNationalId(m.national_id):null,notes:`由 ${me.member_no} ${me.name} 代為報名「${event.title}」（${m.relation}）`,merge_hint:dup.length?`可能與既有會員重複：${dup.join("、")}`:null,
      line_user_id:null,line_status:"unknown",marketing_consent:false,tags:[],last_interaction_at:now,created_at:now};
    state.contacts.push(c);
    const fr={id:crypto.randomUUID(),event_id:event.id,contact_id:c.id,attendance_status:"registered",payment_status:"pending",source:"family",registered_at:now,cancelled_at:null,answers:m.answers,group_id:reg.group_id,registered_by:me.id,relation:m.relation,review_status:reviewFam};
    state.registrations.push(fr); registerFeeDemo(fr);
  }
  event.registration_count=state.registrations.filter(r=>r.event_id===event.id&&!r.cancelled_at).length;
  audit(already?"更新報名問卷":"會員報名（含問卷）",`${me.name}・${event.title}${fam.length?`＋家人 ${fam.length} 位`:""}`); persist();
  return {ok:true,already,name:me.name,eventTitle:event.title,family:fam.length,review:already?reg.review_status:review};
}
const CHECKIN_MESSAGES={INVALID_TOKEN:"這個報到 QR Code 已失效，請洽現場工作人員",NOT_OPEN:"報到尚未開放（活動開始前 3 小時開放）",CHECKIN_CLOSED:"這場活動的報到已結束",EVENT_CLOSED:"這場活動目前未開放"};

function demoLinePicker(){
  if(live)return "";
  const options=state.contacts.filter(c=>c.line_user_id&&!c.anonymized_at).map(c=>`<option value="${escapeHtml(c.line_user_id)}" ${c.line_user_id===state.demoLine?"selected":""}>${escapeHtml(c.name)}</option>`).join("");
  const isNew=!state.contacts.some(c=>c.line_user_id===state.demoLine);
  return `<div class="notice demo-line">展示模式：目前用 <select id="demoLine">${options}<option value="new" ${isNew?"selected":""}>第一次來的新朋友</option></select> 的 LINE 登入</div>`;
}

function me(){ return `${demoLinePicker()}<div id="studentArea"><div class="empty">正在用 LINE 確認身分…</div></div>`; }
function scan(){ return `${demoLinePicker()}<div id="studentArea"><div class="empty">正在用 LINE 確認身分並報到…</div></div>`; }

// 「我的資料」：修改表單用上一次載入的本人資料預先填好
let myProfile=null;
function profileForm(){
  const c=myProfile||{};
  modal(`<h2>修改我的資料</h2><form id="profileForm"><div class="form-grid">
    <div class="field"><label>姓名 *</label><input name="name" required maxlength="40" autocomplete="name" value="${escapeHtml(c.name||"")}"></div>
    ${phoneField("手機",c.phone||"",{required:true,autocomplete:"tel"})}
    <div class="field"><label>Email</label><input name="email" type="email" maxlength="120" autocomplete="email" value="${escapeHtml(c.email||"")}"></div>
    ${genderField(c.gender)}
    <div class="field"><label>生日</label><input name="birth_date" type="date" min="1900-01-01" value="${escapeHtml(c.birth_date||"")}"></div>
    ${cityField(c.residence_city)}
    <div class="field full"><label>地址</label><input name="address" maxlength="200" autocomplete="street-address" value="${escapeHtml(c.address||"")}"></div>
    <label class="field full"><span><input type="checkbox" name="marketing" ${c.marketing_consent?"checked":""}> 我同意接收後續活動與課程訊息（LINE 通知），可隨時取消。</span></label>
    <button class="field full" type="submit">儲存</button></div></form>`);
}
async function saveProfile(form,data){
  const ph=readPhone(data); if(ph.error) return toast(ph.error);
  const checked=checkProfile({...data,phone:ph.phone}); if(checked.error) return toast(checked.error);
  const btn=form.querySelector("button[type=submit]"); btn.disabled=true; btn.textContent="儲存中…";
  const res=await memberApi("update_profile",{...checked.value,marketing:data.marketing==="on"}); if(res.pending) return;
  btn.disabled=false; btn.textContent="儲存";
  if(res.error) return toast(res.error);
  closeModal(); toast("資料已更新"); loadMe();
}
// 同意接收訊息提醒：沒勾的人進會員中心時，每次開 App 跳一次小視窗；已同意不跳
function maybeConsentNudge(){
  try{ if(sessionStorage.getItem("swiiConsentNudged")==="1") return; sessionStorage.setItem("swiiConsentNudged","1"); }catch{}
  modal(`<h2>要收到活動通知嗎？</h2><p class="muted">開啟後，有新的活動與課程我們會用 LINE 通知你，不錯過報名時間。你隨時可以在「修改資料」裡取消。</p><div class="actions" style="margin-top:16px;justify-content:flex-end"><button class="secondary" data-action="close-modal">下次再說</button><button data-action="consent-agree">好，我願意收通知</button></div>`);
}
// 一鍵同意：用會員現有資料＋marketing:true 存回（走和「修改資料」同一條 update_profile）；資料不全就改開修改資料讓他補
async function consentAgree(btn){
  const c=myProfile||{};
  if(!c.name||!/^\+[1-9]\d{7,14}$/.test(c.phone||"")||!GENDERS.includes(c.gender)){ closeModal(); toast("請順便補一下基本資料，再開啟通知"); return profileForm(); }
  if(btn){ btn.disabled=true; btn.textContent="處理中…"; }
  const res=await memberApi("update_profile",{name:c.name,phone:c.phone,email:c.email||"",gender:c.gender,birth_date:c.birth_date||"",residence_city:c.residence_city||"",address:c.address||"",marketing:true}); if(res.pending) return;
  if(res.error){ if(btn){ btn.disabled=false; btn.textContent="好，我願意收通知"; } return toast(res.error); }
  closeModal(); toast("已開啟活動通知，謝謝你 🙏"); loadMe();
}

// ───── 登入選擇卡片（卡片式美編，LINE／手機／LINE 官方三種登入）─────
const ICON_LOGIN_USER=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 4-6 8-6s8 2 8 6"/></svg>`;
const ICON_LOGIN_LINE=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.5 8.5 0 0 1-12.2 7.6L3 21l1.9-5.8A8.5 8.5 0 1 1 21 11.5z"/></svg>`;
const ICON_LOGIN_PHONE=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="2" width="10" height="20" rx="2"/><line x1="11" y1="18" x2="13" y2="18"/></svg>`;
function loginChoiceCard(sub,hash){
  const openUrl=config.liffId?liffOpenUrl(hash):"";
  return `<article class="card login-card">
    <div class="login-avatar" aria-hidden="true">${ICON_LOGIN_USER}</div>
    <h1>會員登入</h1>
    <p class="login-sub">${sub}</p>
    <div class="login-methods">
      <button class="login-btn line" data-action="line-login-me">${ICON_LOGIN_LINE}使用 LINE 登入</button>
      <a class="login-btn ghost" href="#signin?as=phone">${ICON_LOGIN_PHONE}使用手機號碼登入</a>
      ${openUrl?`<a class="login-btn primary" href="${openUrl}">${ICON_LOGIN_LINE}使用 LINE 官方 直接開啟</a>`:""}
    </div>
    <p class="login-foot">第一次使用，請先<a href="#apply">申請帳號</a>。</p>
  </article>`;
}
async function loadMe(){
  // 一般瀏覽器、還沒登入 LINE：先讓學員選登入方式（沒有 LINE 的海外學員用帳號密碼），不要直接跳去 LINE
  if(live&&!studentMode()&&lineReady()){
    let ready=false; try{ await liffReady; ready=window.liff.isInClient()||lineSignedIn(); }catch{}
    if(!ready){ const area=$("#studentArea"); if(area) area.innerHTML=loginChoiceCard("登入後可查看會員權益、活動與報名紀錄。","#me"); return; }
  }
  const data=await memberApi("me"); if(data.pending)return;
  const area=$("#studentArea"); if(!area)return;
  if(data.error){ area.innerHTML=`<div class="notice">${escapeHtml(data.error)}</div>`; return; }
  if(data.code==="PENDING"){ area.innerHTML=pendingCard(data.name); return; }
  if(data.code==="NOT_MEMBER"){ area.innerHTML=signupForm(data,"me"); return; }
  const c=data.contact; const now=new Date(); myProfile=c;
  const regs=(data.registrations||[]).filter(r=>r.events);
  const upcoming=regs.filter(r=>historyStatus(r,now)==="registered").sort((a,b)=>new Date(a.events.starts_at)-new Date(b.events.starts_at));
  const history=[...regs].sort((a,b)=>new Date(b.events.starts_at)-new Date(a.events.starts_at));
  const mine=new Set(regs.filter(r=>!r.cancelled_at).map(r=>r.event_id));
  const item=(title,sub,right="",href="")=>`<li class="student-item"><div><strong>${href?`<a href="${escapeHtml(href)}">${escapeHtml(title)}</a>`:escapeHtml(title)}</strong><small>${sub}</small></div>${right}</li>`;
  const row=(label,value)=>`<div class="kpi-line"><span>${label}</span><strong>${value?escapeHtml(value):`<span class="muted">未填</span>`}</strong></div>`;
  const pillClass={attended:"",registered:"",cancelled:" off",absent:" warn",cancel_pending:" warn"};
  const head=`<section class="card profile-head student-card"><div class="avatar" aria-hidden="true">${escapeHtml((c.name||"?").slice(0,1))}</div><div><h1>${escapeHtml(c.name)}</h1><p class="muted">會員編號 ${escapeHtml(c.member_no||"")}・${escapeHtml(c.region_name||"尚未分區")}${c.display_name&&!studentMode()?`・LINE：${escapeHtml(c.display_name)}`:""}</p>${studentMode()?`<button class="secondary small" data-action="student-logout">登出</button>`:""}</div></section>`;
  // 待繳費只在「已錄取或直接報名」時顯示（審核中／候補／未錄取先不提繳費；決策：先錄取→再通知繳費）
  const feePill=r=>{ if(r.payment_status!=="pending"||isFreeEvent(r.events)) return ""; if(r.review_status&&r.review_status!=="accepted") return ""; const amt=amountText(r.amount); return ` <span class="pill warn">待繳費${amt?` ${amt}`:""}</span>`; };
  // 審核／候補狀態 pill（學員端）；null＝直接報名成功
  const regPill=r=>{ if(r.cancel_requested_at&&!r.cancelled_at) return `<span class="pill warn">取消待審</span>`; const s=r.review_status; return s==="pending"?`<span class="pill warn">審核中</span>`:s==="waitlisted"?`<span class="pill warn">候補中</span>`:s==="rejected"?`<span class="pill off">未錄取</span>`:s==="accepted"?`<span class="pill">已錄取</span>`:`<span class="pill">已報名</span>`; };
  const profile=`<section class="card student-card"><div class="card-title"><h2>個人資料</h2><button class="secondary small" data-action="edit-profile">修改資料</button></div>${row("姓名",c.name)}${row("手機",showPhone(c.phone))}${row("Email",c.email)}${row("性別",c.gender)}${row("生日",c.birth_date)}${row("居住縣市",c.residence_city)}${row("地址",c.address)}${row("接收活動訊息",c.marketing_consent?"已同意":"未同意")}</section>
    <p style="text-align:center;margin:12px 0 0"><a href="#myevents">查看我的活動 →</a></p>`;
  const events=`<section class="card student-card"><h2>即將參加</h2>${upcoming.length?`<p class="muted" style="margin:0 0 8px">點活動名稱可查看／修改報名資料。</p><ul class="student-list">${upcoming.map(r=>item(eventLabel(r.events),`${fmtDate(r.events.starts_at)}・${escapeHtml(r.events.location||"")}`,`${regPill(r)}${feePill(r)}`,`#register?event=${r.event_id}`)).join("")}</ul>`:`<p class="muted">目前沒有即將參加的活動。</p>`}</section>
    <section class="card student-card"><h2>歷史紀錄</h2>${history.length?`<ul class="student-list">${history.map(r=>{const st=historyStatus(r,now);return item(eventLabel(r.events),`${fmtDate(r.events.starts_at)}・${escapeHtml(r.events.location||"")}${st==="attended"&&r.checked_in_at?`・報到 ${fmtDate(r.checked_in_at)}`:""}`,`<span class="pill${pillClass[st]}">${ATTENDANCE_LABELS[st]}</span>`)}).join("")}</ul>`:`<p class="muted">還沒有活動紀錄，期待在活動見到你。</p>`}</section>
    <section class="card student-card"><h2>近期活動推薦</h2>${(data.events||[]).length?`<ul class="student-list">${data.events.map(e=>item(eventLabel(e),`${fmtDate(e.starts_at)}・${escapeHtml(e.location||"")}・${escapeHtml(e.fee_note||"")}`,mine.has(e.id)?`<span class="pill">已報名</span>`:eventState(e)==="報名中"?`<a class="button" href="#register?event=${e.id}">報名</a>`:`<span class="pill off">${eventState(e)}</span>`)).join("")}</ul>`:`<p class="muted">近期沒有公開活動。</p>`}</section>
    <p style="text-align:center;margin:12px 0 0"><a href="#me">← 回會員中心</a></p>`;
  area.innerHTML=head+(route()==="myevents"?events:profile);
  if(route()==="me"&&!c.marketing_consent) maybeConsentNudge(); // 沒勾同意接收訊息：每次開 App 提醒一次
}

async function runScan({quickJoin=false}={}){
  const q=query(); const eventId=q.get("event"); const token=q.get("t");
  const area=$("#studentArea"); if(!area)return;
  if(!eventId||!token){ area.innerHTML=`<div class="notice">QR Code 內容不完整，請重新掃描或洽現場工作人員。</div>`; return; }
  const data=await memberApi("checkin",{event_id:eventId,token,quickJoin}); if(data.pending)return;
  if(!$("#studentArea"))return;
  // 第一次來：不用填資料，按一下同意個資告知就完成報到（電話等資料之後再補）
  if(data.code==="NOT_MEMBER"){ $("#studentArea").innerHTML=`<article class="card result-card"><h1>歡迎第一次來！</h1><p>${data.displayName?`${escapeHtml(data.displayName)}，`:""}按下按鈕就完成報到，不用填資料。</p><button class="big" style="width:100%" data-action="quick-join">同意並完成報到</button><p class="muted" style="margin-top:12px">按下即表示同意<a href="${STUDENT_HOME}privacy.html" target="_blank">個資告知</a>：協會會記錄你的 LINE 名稱與參加紀錄，僅用於活動與會員服務。</p></article>`; return; }
  if(data.error){ $("#studentArea").innerHTML=`<article class="card result-card fail"><div class="result-icon" aria-hidden="true">!</div><h1>無法報到</h1><p>${escapeHtml(data.error)}</p></article>`; return; }
  $("#studentArea").innerHTML=`<article class="card result-card ok"><div class="result-icon" aria-hidden="true">✓</div><h1>${data.already?"你已經報到過了":data.joined?"報到成功，歡迎加入！":"報到成功"}</h1><p class="result-name">${escapeHtml(data.name)}${data.region?`・${escapeHtml(data.region)}`:""}</p><p>${escapeHtml(data.eventTitle)}</p><p class="muted">報到時間 ${fmtDate(data.checkedInAt)}</p><a class="button" href="#myevents">看我的活動紀錄</a></article>`;
}

// ───── 會員報到專區（第4區）：用點的自助報到 ─────
function checkinArea(){ return `${demoLinePicker()}<div id="studentArea"><div class="empty">正在用 LINE 確認身分…</div></div>`; }
async function loadCheckinArea(){
  // 同 loadMe：一般瀏覽器還沒登入 LINE，先讓學員選登入方式
  if(live&&!studentMode()&&lineReady()){
    let ready=false; try{ await liffReady; ready=window.liff.isInClient()||lineSignedIn(); }catch{}
    if(!ready){ const area=$("#studentArea"); if(area) area.innerHTML=loginChoiceCard("登入後即可自助完成活動報到。","#checkinarea"); return; }
  }
  const data=await memberApi("checkin_list"); if(data.pending)return;
  const area=$("#studentArea"); if(!area)return;
  if(data.error){ area.innerHTML=`<div class="notice">${escapeHtml(data.error)}</div>`; return; }
  if(data.code==="PENDING"){ area.innerHTML=pendingCard(data.name); return; }
  if(data.code==="NOT_MEMBER"){ area.innerHTML=signupForm(data,"checkinarea"); return; }
  const sessions=data.sessions||[];
  const list=sessions.length?`<ul class="student-list">${sessions.map(s=>`<li class="student-item"><div><strong>${escapeHtml(s.session_name?`${s.title}｜${s.session_name}`:s.title)}</strong><small>${s.starts_at?fmtDate(s.starts_at):"時間未定"}${s.location?`・${escapeHtml(s.location)}`:""}</small></div>${s.attended?`<button class="button secondary small checkin-done" data-action="self-checkin" data-id="${escapeHtml(s.id)}" title="點可再看報到卡與線上課程連結">✓ 已報到・再看</button>`:`<button class="button" data-action="self-checkin" data-id="${escapeHtml(s.id)}">確認報到</button>`}</li>`).join("")}</ul>`:`<p class="muted">目前沒有開放報到的課程。報到時段開始後再回來，或改用掃現場 QR 報到。</p>`;
  area.innerHTML=`<section class="card student-card"><h1>會員報到專區</h1><p class="muted" style="margin:0 0 10px">點「確認報到」就完成，不用填資料、不用先報名。只會顯示目前開放、而且開放給你的課程。</p>${list}</section><p style="text-align:center;margin:12px 0 0"><a href="#me">← 回會員中心</a></p>`;
}
async function doSelfCheckin(eventId,btn){
  if(btn){ btn.disabled=true; btn.textContent="報到中…"; }
  const data=await memberApi("self_checkin",{event_id:eventId}); if(data.pending)return;
  const area=$("#studentArea"); if(!area)return;
  if(data.code==="NOT_MEMBER"){ area.innerHTML=signupForm(data,"checkinarea"); return; }
  if(data.error){ toast(data.error); if(btn){ btn.disabled=false; btn.textContent="確認報到"; } loadCheckinArea(); return; }
  const on=data.online, onOk=on&&on.url&&/^https?:\/\//i.test(on.url); // 報到後線上課程連結：只接受 http/https，擋掉 javascript: 之類
  const onlineHtml=onOk?`<div class="online-join" style="margin-top:22px"><a class="button" style="display:inline-block;margin-bottom:16px;padding:16px 34px;font-size:1.15em;font-weight:700;background:#16a34a;border-color:#16a34a;color:#fff" href="${escapeHtml(on.url)}" target="_blank" rel="noopener">點此進入 線上課程</a>${on.meeting_id?`<p class="muted" style="margin:10px 0">會議 ID：${escapeHtml(on.meeting_id)}</p>`:""}${on.passcode?`<p class="muted" style="margin:10px 0">密碼：${escapeHtml(on.passcode)}</p>`:""}</div>`:"";
  area.innerHTML=`<article class="card result-card ok"><div class="result-icon" aria-hidden="true">✓</div><h1>${data.already?"你已經報到過了":"報到成功"}</h1><p class="result-name">${escapeHtml(data.name)}${data.region?`・${escapeHtml(data.region)}`:""}</p><p>${escapeHtml(data.eventTitle)}</p>${data.checkedInAt?`<p class="muted">報到時間 ${fmtDate(data.checkedInAt)}</p>`:""}${onlineHtml}<div class="actions" style="justify-content:center;margin-top:24px;gap:14px"><a class="button" href="#checkinarea">回報到專區</a><a class="button secondary" href="#myevents">看我的活動紀錄</a></div></article>`;
}

function signupForm(data,next){
  return `<article class="card student-card"><h1>第一次見面，請填基本資料</h1><p class="muted">以前填過紙本或報名表的朋友，手機和姓名都對得上時，系統會自動接上你的舊紀錄。</p>
  <form id="signupForm"><input type="hidden" name="next" value="${next}"><div class="form-grid">
    <div class="field"><label>姓名 *</label><input name="name" required maxlength="40" autocomplete="name"></div>
    ${phoneField("手機","",{required:true,autocomplete:"tel"})}
    ${genderField()}
    <div class="field"><label>出生年月日 *</label><input name="birth_date" type="date" required min="1900-01-01"></div>
    <div class="field"><label>所屬區域</label><select name="region_id"><option value="">不確定</option>${(data.regions||[]).map(r=>`<option value="${r.id}">${escapeHtml(r.name)}</option>`).join("")}</select></div>
    ${cityField("",true)}
    <div class="field"><label>Email（選填）</label><input name="email" type="email" maxlength="120" autocomplete="email"></div>
    <label class="field full"><span><input type="checkbox" name="privacy" required> 我已閱讀並同意<a href="${STUDENT_HOME}privacy.html" target="_blank">個資告知</a>。</span></label>
    <label class="field full"><span><input type="checkbox" name="marketing"> 我同意接收活動與課程訊息，可隨時撤回。</span></label>
    <button class="field full big">${next==="scan"?"送出並完成報到":"送出"}</button></div></form></article>`;
}

async function submitSignup(data){
  if(!GENDERS.includes(data.gender))return toast("請選擇性別");
  const ph=readPhone(data); if(ph.error) return toast(ph.error); data.phone=ph.phone;
  const miss=missingRequired(data,{emailOptional:true}); if(miss) return toast(miss);
  const btn=$("#signupForm button"); if(btn)btn.disabled=true;
  const result=await memberApi("signup",{...data,privacy:data.privacy==="on",marketing:data.marketing==="on"}); if(result.pending)return;
  if(result.error){ if(btn)btn.disabled=false; return toast(result.error); }
  toast(result.linked?"已接上你以前的紀錄":"註冊完成");
  if(data.next==="scan")runScan(); else if(data.next==="checkinarea")loadCheckinArea(); else loadMe();
}

// ───── 總管理：產生報到 QR Code ─────
// 雲端用 liff.line.me 網址：手機相機或 LINE 掃描後直接在 LINE 裡開啟、自動登入，不必另外按 LINE 登入
function checkinUrl(eventId,token){
  if(live&&config.liffId) return `https://liff.line.me/${config.liffId}/#scan?event=${encodeURIComponent(eventId)}&t=${encodeURIComponent(token)}`;
  const base=live&&config.siteUrl?config.siteUrl.replace(/\/$/,"")+"/":STUDENT_HOME;
  return `${base}#scan?event=${encodeURIComponent(eventId)}&t=${encodeURIComponent(token)}`;
}
async function showCheckinQr(eventId,{renew=false}={}){
  const event=state.events.find(e=>e.id===eventId); if(!event)return;
  if(!canEvents(event))return toast("只有這個單位的管理者與活動管理者可以產生報到 QR Code");
  let token;
  if(live){
    if(!renew){ const {data}=await supabase.from("event_checkin_codes").select("token").eq("event_id",eventId).maybeSingle(); token=data?.token; }
    if(!token){ const {data,error}=await supabase.rpc("admin_issue_checkin_token",{p_event_id:eventId}); if(error)return toast("無法產生 QR Code："+error.message); token=data.token; }
  } else {
    state.checkin_codes=state.checkin_codes||{};
    if(renew||!state.checkin_codes[eventId]) state.checkin_codes[eventId]=Array.from(crypto.getRandomValues(new Uint8Array(18)),b=>b.toString(16).padStart(2,"0")).join("");
    token=state.checkin_codes[eventId];
  }
  if(renew)audit("重新產生報到 QR Code",event.title); else audit("開啟報到 QR Code",event.title); persist();
  const url=checkinUrl(eventId,token); const {opensAt,closesAt}=checkinWindow(event,isMultiSession(event));
  const code=window.qrcode(0,"M"); code.addData(url); code.make();
  modal(`<h2>報到 QR Code</h2><p><strong>${escapeHtml(eventLabel(event))}</strong><br><span class="muted">${fmtDate(event.starts_at)}・${escapeHtml(event.location)}</span></p>
    <div class="qr-big">${code.createSvgTag(6,0)}</div>
    <div class="notice">可報到時間：${fmtDate(opensAt.toISOString())} ～ ${fmtDate(closesAt.toISOString())}。請把這張 QR Code 傳給各區負責人，或印出來貼在報到桌；學員掃碼後會自動歸到自己的區域。</div>
    <div class="actions"><button class="secondary" data-action="download-qr" data-event="${eventId}">下載圖檔</button><button class="danger" data-action="renew-qr" data-event="${eventId}">重新產生（舊的立即失效）</button></div>
    ${live?"":`<p class="muted">展示用：<a href="${escapeHtml(url)}" data-action="close-modal">直接開啟掃碼後的頁面</a></p>`}`);
}

// 下載分享報名 QR Code（高解析 PNG）：直接用 QR 產生器重畫，每格用整數像素＝邊緣最銳利，
// 比截圖清楚、也比 SVG 通用（可直接貼 LINE／印出）。內容＝畫面上那張 QR 的同一個報名網址 publicUrl()。
function downloadShareQr(){
  if(!window.qrcode) return toast("QR 產生器尚未載入，請重新整理後再試");
  const code=window.qrcode(0,"M"); code.addData(publicUrl()); code.make();
  const n=code.getModuleCount(), quiet=4, px=Math.max(8,Math.ceil(1200/(n+quiet*2))), size=(n+quiet*2)*px;
  const cv=document.createElement("canvas"); cv.width=cv.height=size;
  const ctx=cv.getContext("2d"); ctx.fillStyle="#fff"; ctx.fillRect(0,0,size,size); ctx.fillStyle="#000";
  for(let r=0;r<n;r++) for(let c=0;c<n;c++) if(code.isDark(r,c)) ctx.fillRect((c+quiet)*px,(r+quiet)*px,px,px);
  cv.toBlob(b=>{ if(!b) return toast("產生圖檔失敗，請改用截圖"); const u=URL.createObjectURL(b); const a=document.createElement("a"); a.href=u; a.download="報名QRCode.png"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(u),1000); toast("已下載報名 QR Code 圖檔"); },"image/png");
}

// ───── 設定／重設密碼（邀請連結、重設連結共用）─────
function setPassword(){
  if(state.authNotice) return `<article class="card result-card fail" style="max-width:520px;margin:30px auto"><div class="result-icon" aria-hidden="true">!</div><h1>無法設定密碼</h1><p>${escapeHtml(state.authNotice)}</p><a class="button" href="#login">回到登入頁</a></article>`;
  if(live&&state.role==="link-pending") return `${pageHead(state.pendingLink.type==="invite"?"歡迎加入晁人活動 CRM":"重設登入密碼","按下按鈕後，就可以設定你自己的登入密碼。")}<article class="card" style="max-width:460px;margin:auto;text-align:center"><p>這條連結只能使用一次。</p><button class="big" style="width:100%" data-action="redeem-link">開始設定密碼</button></article>`;
  if(!live||state.role!=="setting-password") return `<article class="card" style="max-width:520px;margin:30px auto"><p>請從總管理傳給你的邀請或重設連結進入此頁。</p><a class="button" href="#login">回到登入頁</a></article>`;
  return `${pageHead("設定登入密碼",`帳號：${escapeHtml(state.authEmail||"")}`)}<article class="card" style="max-width:460px;margin:auto"><form id="setPasswordForm">
    <div class="field"><label>新密碼（至少 8 個字）</label><input type="password" name="password" minlength="8" required autocomplete="new-password"></div>
    <div class="field" style="margin-top:12px"><label>再輸入一次</label><input type="password" name="confirm" minlength="8" required autocomplete="new-password"></div>
    <button style="margin-top:16px;width:100%">儲存並登入</button></form></article>`;
}
async function redeemLink(btn){
  btn.disabled=true; btn.textContent="確認中…";
  const {data,error}=await supabase.auth.verifyOtp({token_hash:state.pendingLink.token_hash,type:state.pendingLink.type});
  state.pendingLink=null;
  if(error||!data?.session){ state.role="none"; state.authNotice="這個連結已失效或已經使用過，請總管理重新產生一次。"; return render(); }
  state.authEmail=data.session.user.email; state.role="setting-password"; render();
}
async function savePassword(data){
  if(data.password!==data.confirm) return toast("兩次輸入的密碼不一樣");
  if(data.password.length<8) return toast("密碼至少 8 個字");
  const {error}=await supabase.auth.updateUser({password:data.password});
  if(error) return toast(/same|different/i.test(error.message)?"新密碼不能和舊密碼相同":"設定失敗："+error.message);
  state.role="none"; await loadLiveData();
  if(state.role==="none"){ await supabase.auth.signOut(); location.hash="login"; return toast("密碼已設定，但帳號尚未開通，請洽總管理"); }
  location.hash="dashboard"; toast("密碼已設定，歡迎使用");
}
function forgotPassword(){
  modal(`<h2>忘記密碼</h2><p class="muted">輸入登入用的 Email。若系統寄得到你的信箱，會收到重設密碼信；<strong>沒收到的話，請總管理在「使用者」頁幫你產生重設連結</strong>。</p><form id="forgotForm"><div class="field"><label>Email</label><input type="email" name="email" required></div><button style="margin-top:12px">寄出重設信</button></form>`);
}
async function sendResetEmail(data){
  if(!live){ closeModal(); return toast("展示模式不會寄信"); }
  await supabase.auth.resetPasswordForEmail(data.email.trim(),{redirectTo:`${SITE_BASE}/?flow=set-password`});
  closeModal(); toast("如果這個 Email 有帳號，重設信已寄出；沒收到請找總管理");
}

// ───── 工作人員管理（只有總管理）：邀請與重設都產生連結，由總管理用 LINE 傳給對方 ─────
async function callStaff(action,payload={}){
  if(!live) return demoStaff(action,payload);
  const {data,error}=await supabase.functions.invoke("manage-staff",{body:{action,...payload}});
  if(error){ let message="暫時無法完成"; try{ message=(await error.context.json()).error||message; }catch{} return {error:message}; }
  return data;
}
function demoStaff(action,payload){
  const fakeLink=`${SITE_BASE}/?flow=set-password#展示用連結`;
  if(action==="list") return {staff:state.staff.map(s=>({...s,user_id:s.id,invited_pending:false}))};
  if(action==="invite"){ const id=crypto.randomUUID(); state.staff.push({id,memberships:[],display_name:payload.display_name,email:payload.email,role:payload.role,region_id:null,permissions:null,region_ids:[],platform_permissions:[],active:true}); persist(); return {ok:true,link:fakeLink,email:payload.email}; }
  if(action==="reset") return {ok:true,link:fakeLink,email:state.staff.find(s=>s.id===payload.user_id)?.email};
  if(action==="student_status"){ const a=(state.student_accounts||{})[payload.contact_id]; return {ok:true,account:a?{login_type:a.login_type,login:a.login,last_sign_in_at:null}:null}; }
  if(action==="student_link"){
    const c=state.contacts.find(x=>x.id===payload.contact_id); const type=payload.login_type==="phone"?"phone":"email";
    const login=type==="email"?String(c?.email||"").trim().toLowerCase():c?.phone||"";
    if(!c||!studentAuthEmail(type,login)) return {error:"這位會員沒有正確的"+(type==="email"?" Email":"手機")};
    state.student_accounts={...(state.student_accounts||{}),[c.id]:{...(state.student_accounts||{})[c.id],login_type:type,login,used:false}};
    return {ok:true,link:`${STUDENT_HOME}#activate?t=demo-${c.id}`,login,login_type:type,name:c.name};
  }
  if(action==="student_bulk_phone"){
    const phones=(payload.phones||[]).map(String); const skipped=[]; let created=0;
    for(const phone of phones){
      const c=state.contacts.find(x=>!x.anonymized_at&&x.phone===phone);
      if(!/^\+[1-9]\d{7,14}$/.test(phone)){ skipped.push({phone,reason:"手機格式不正確"}); continue; }
      if(!c){ skipped.push({phone,reason:"找不到會員"}); continue; }
      const pw=defaultStudentPassword(phone,c.birth_date||""); if(!pw){ skipped.push({phone,reason:"沒有生日，無法設預設密碼"}); continue; }
      if((state.student_accounts||{})[c.id]){ skipped.push({phone,reason:"已有登入帳號"}); continue; }
      state.student_accounts={...(state.student_accounts||{}),[c.id]:{login_type:"phone",login:phone,password:pw,used:true}}; created++;
    }
    persist(); return {ok:true,created,skipped};
  }
  if(action==="student_set_password"){
    const c=state.contacts.find(x=>x.id===payload.contact_id); const type=payload.login_type==="phone"?"phone":"email";
    const login=type==="email"?String(c?.email||"").trim().toLowerCase():c?.phone||"";
    if(!c||!studentAuthEmail(type,login)) return {error:"這位會員沒有正確的"+(type==="email"?" Email":"手機")};
    if(!payload.password||payload.password.length<6) return {error:"密碼請設定 6 到 72 個字"};
    state.student_accounts={...(state.student_accounts||{}),[c.id]:{...(state.student_accounts||{})[c.id],login_type:type,login,password:payload.password,used:true}};
    persist(); return {ok:true,login,login_type:type,name:c.name};
  }
  if(action==="update"){ const s=state.staff.find(x=>x.id===payload.user_id); if(s.id===state.as&&(payload.active===false||(payload.role&&payload.role!=="admin"))) return {error:"不能停用或降級自己的帳號，避免沒有總管理"}; Object.assign(s,{...(payload.role?{role:payload.role,region_id:payload.role==="region_lead"?payload.region_id:null}:{}),...("permissions" in payload?{permissions:(payload.role||s.role)==="admin"?null:payload.permissions}:{}),...(typeof payload.active==="boolean"?{active:payload.active}:{})}); persist(); return {ok:true}; }
  if(action==="delete"){ const s=state.staff.find(x=>x.id===payload.user_id); if(!s) return {error:"找不到這位工作人員"}; if(s.id===state.as) return {error:"不能刪除自己的帳號"}; if(payload.confirm_name!==s.display_name) return {error:"姓名不符，未刪除"}; if(s.role==="admin"&&s.active&&state.staff.filter(x=>x.role==="admin"&&x.active).length<=1) return {error:"至少要留一位使用中的總管理"}; state.staff=state.staff.filter(x=>x!==s); persist(); return {ok:true}; }
}
let usersQuery="";  // 使用者管理的姓名搜尋字（只篩畫面，不重抓）
// 工作人員是否符合搜尋：比對姓名、Email、對應會員編號（去空白、不分大小寫）
function staffMatchesQuery(s,q){
  if(!q) return true;
  const norm=x=>String(x||"").toLowerCase().replace(/\s+/g,"");
  const m=memberByEmail(s.email);
  return [s.display_name,s.email,m?.member_no].map(norm).some(h=>h.includes(norm(q)));
}
// 只重畫表身：搜尋時輸入框不失焦、按鈕的 data-action 照常運作
function fillStaffTbody(){
  const tb=$("#staffTbody"); if(!tb) return;
  const status=s=>!s.active?"<span class='pill off'>已停用</span>":s.invited_pending?"<span class='pill warn'>等待設定密碼</span>":"<span class='pill'>使用中</span>";
  const list=(state.staffList||[]).filter(s=>staffMatchesQuery(s,usersQuery));
  if(!list.length){ tb.innerHTML=`<tr><td colspan="6" class="muted" style="padding:16px">找不到符合「${escapeHtml(usersQuery)}」的工作人員</td></tr>`; return; }
  tb.innerHTML=list.map(s=>{ const m=memberByEmail(s.email); return `<tr><td>${escapeHtml(s.display_name)}${m?`<br><small class="muted">會員 ${escapeHtml(m.member_no||"")}・姓名已同步</small>`:""}</td><td>${escapeHtml(s.email||"")}</td><td>${s.role==="admin"?"總管理":"工作人員"}</td><td>${s.role==="admin"?"三個單位全部":orgRolesLabel(s.user_id)}</td><td>${status(s)}</td><td class="row-actions"><button class="secondary" data-action="staff-edit" data-id="${s.user_id}">修改</button><button class="secondary" data-action="staff-reset" data-id="${s.user_id}">${s.invited_pending?"重新產生邀請":"重設密碼連結"}</button></td></tr>`; }).join("");
}
async function loadStaffList(){
  if(!isAdmin()) return;
  const area=$("#staffArea"); if(!area) return;
  if(!multiOrgReady()){ area.innerHTML=`<div class="notice">${NOT_READY_MSG}。在那之前請不要邀請或修改工作人員。</div>`; return; }
  const res=await callStaff("list"); if(!$("#staffArea")) return;
  if(res.error){ $("#staffArea").innerHTML=`<div class="notice">${escapeHtml(res.error)}</div>`; return; }
  state.staffList=res.staff; await loadOrgMembers(); if(!$("#staffArea")) return;
  $("#staffArea").innerHTML=`<div class="field" style="max-width:340px;margin:0 0 12px"><input id="userSearch" type="search" placeholder="搜尋姓名、Email 或會員編號" value="${escapeHtml(usersQuery)}" autocomplete="off"></div>
    <div class="table-wrap"><table><thead><tr><th>姓名</th><th>Email</th><th>帳號</th><th>各單位權限</th><th>狀態</th><th></th></tr></thead><tbody id="staffTbody"></tbody></table></div>`;
  fillStaffTbody();
  const si=$("#userSearch"); if(si) si.addEventListener("input",e=>{ usersQuery=e.target.value; fillStaffTbody(); });
}
// 工作人員與會員以 Email 對應（不分大小寫）；資料庫會自動把工作人員名稱同步成會員姓名
// 邀請工作人員：輸入顯示名稱時，從有 Email 的會員找同名的人帶入 Email（同名多位就不自動帶）
function inviteMembers(){ return state.contacts.filter(c=>c.email&&!c.anonymized_at&&!String(c.email).includes("***")); }
function inviteMemberDatalist(){ return `<datalist id="inviteMembers">${inviteMembers().map(c=>`<option value="${escapeHtml(c.name)}" label="${escapeHtml(`${c.member_no||""} ${c.email}`.trim())}">`).join("")}</datalist>`; }
function fillInviteEmail(input){
  const email=input.form.elements.email, hint=$("#invitePicked"), name=input.value.trim(), hits=name?inviteMembers().filter(c=>c.name===name):[];
  if(hits.length===1){ if(!email.value||email.dataset.auto==="1"){ email.value=hits[0].email; email.dataset.auto="1"; } if(hint) hint.textContent=`已帶入會員 ${hits[0].member_no||""} 的 Email`; return; }
  if(email.dataset.auto==="1"){ email.value=""; email.dataset.auto=""; }
  if(hint) hint.textContent=hits.length>1?`同名會員有 ${hits.length} 位，請手動填 Email`:"";
}
function memberByEmail(email){ const e=String(email||"").trim().toLowerCase(); return e?state.contacts.find(c=>String(c.email||"").trim().toLowerCase()===e&&!c.anonymized_at):null; }
function showLinkModal(title,email,link){
  modal(`<h2>${title}</h2><p>請把下面這條連結<strong>用 LINE 私訊傳給 ${escapeHtml(email||"對方")}</strong>。對方點開後自己設定密碼就能登入。</p>
    <div class="link-box"><input id="linkText" readonly value="${escapeHtml(link)}"><button data-action="copy-link">複製</button></div>
    <div class="notice">這條連結等同一次性的登入鑰匙：只傳給本人、不要貼在群組；用過一次或超過約 24 小時就會失效，失效後再產生一次即可。</div>`);
}
// 沒有 LINE 的學員（例如海外）：總管理選 Email 或手機當帳號，產生一次性設定密碼連結傳給本人
async function studentLinkModal(id){
  const c=state.contacts.find(x=>x.id===id); if(!c||!isAdmin()) return;
  modal(`<h2>學員登入連結</h2><div class="empty">讀取中…</div>`);
  const st=await callStaff("student_status",{contact_id:id});
  if(st.error) return modal(`<h2>學員登入連結</h2><div class="notice">${escapeHtml(st.error)}</div>`);
  const a=st.account, hasEmail=Boolean(studentAuthEmail("email",c.email||"")), hasPhone=Boolean(studentAuthEmail("phone",c.phone||""));
  const pick=a?.login_type||(hasEmail?"email":"phone");
  modal(`<h2>學員登入連結</h2><p>給沒有 LINE 的學員（例如海外）用帳號密碼登入。連結傳給 <strong>${escapeHtml(c.name)}</strong> 本人，對方點開後自己設定密碼。</p>
    ${a?`<div class="notice">目前帳號：${a.login_type==="phone"?"手機":"Email"} ${escapeHtml(a.login_type==="phone"?displayPhone(a.login):a.login)}（${a.last_sign_in_at?`最後登入 ${fmtDate(a.last_sign_in_at)}`:"還沒登入過"}）</div>`:""}
    ${hasEmail||hasPhone?`<form id="studentLinkForm"><input type="hidden" name="contact_id" value="${id}"><div class="field"><label>登入帳號用</label>
      <label><input type="radio" name="login_type" value="email" ${hasEmail?"":"disabled"} ${pick==="email"&&hasEmail?"checked":""}> Email：${escapeHtml(c.email||"（沒有填）")}</label>
      <label><input type="radio" name="login_type" value="phone" ${hasPhone?"":"disabled"} ${pick==="phone"&&hasPhone?"checked":""}> 手機：${escapeHtml(showPhone(c.phone)||"（沒有填）")}</label></div>
      <button type="submit">${a?"重新產生連結":"產生連結"}</button></form>`:`<div class="notice">這位會員沒有 Email 或手機，請先按「編輯資料」補上。</div>`}
    <p class="muted" style="margin-top:12px">連結 7 天內有效、只能用一次；重新產生會讓舊連結失效。學員忘記密碼時，也是重新產生一次。</p>
    ${hasPhone?`<hr style="margin:18px 0;border:0;border-top:1px solid var(--line)">
      <h3 style="margin:0 0 4px">或：直接設定手機登入密碼</h3>
      <p class="muted">給年長、沒有 Email 的學員：用手機 <strong>${escapeHtml(showPhone(c.phone))}</strong> 登入，由你設一組密碼、當面告訴他，不用他自己開連結。</p>
      <form id="studentPwForm"><input type="hidden" name="contact_id" value="${id}"><input type="hidden" name="login_type" value="phone">
        <div class="field"><label>初始密碼</label><input name="password" minlength="6" maxlength="72" required value="${escapeHtml(defaultStudentPassword(c.phone,c.birth_date))}">
        <p class="muted">預設帶生日（西元8碼，例：19581102），可自行修改；登入後學員可自行改密碼。</p></div>
        <button type="submit">設定手機登入密碼</button></form>`:""}`);
}
// 批次建立手機登入：手機去重、分批（每批 50 支）呼叫後端，彙整結果。密碼由後端用生日算（西元8碼，例：19581102）。
async function bulkCreatePhoneLogins(phones){
  const list=[...new Set(phones.filter(p=>/^\+[1-9]\d{7,14}$/.test(String(p||""))))];
  let created=0; const skipped=[];
  for(let i=0;i<list.length;i+=50){
    const res=await callStaff("student_bulk_phone",{phones:list.slice(i,i+50)});
    if(res.error) return {error:res.error};
    created+=res.created||0; skipped.push(...(res.skipped||[]));
  }
  return {total:list.length,created,skipped};
}
// 資料治理：把現在系統裡「有手機＋生日、還沒有登入帳號」的會員一次建立手機登入
function eligiblePhoneLogins(){
  return [...new Set((state.contacts||[]).filter(c=>!c.anonymized_at&&/^\+[1-9]\d{7,14}$/.test(c.phone||"")&&c.birth_date&&!(state.student_accounts||{})[c.id]).map(c=>c.phone))];
}
async function runBulkPhoneLogins(){
  if(!isAdmin()) return;
  const phones=eligiblePhoneLogins();
  if(!phones.length) return toast("沒有符合條件的會員（需要有手機＋生日、且還沒有登入帳號）");
  if(!confirm(`要幫 ${phones.length} 位會員建立手機登入嗎？\n預設密碼一律用生日（西元8碼，例：19581102），已有帳號或沒生日的會略過。`)) return;
  const btn=$("[data-action='bulk-phone-login']"); if(btn){btn.disabled=true;btn.textContent="建立中…";}
  const res=await bulkCreatePhoneLogins(phones);
  if(res.error){ if(btn){btn.disabled=false;btn.textContent="批次建立手機登入";} return toast(res.error); }
  audit("批次建立學員手機登入",`建立 ${res.created}、略過 ${res.skipped.length}`); persist();
  const reasons={}; res.skipped.forEach(s=>{reasons[s.reason]=(reasons[s.reason]||0)+1;});
  const rlist=Object.entries(reasons).map(([r,n])=>`${r} ${n} 位`).join("、")||"無";
  modal(`<h2>批次建立手機登入完成</h2><p>成功建立 <strong>${res.created}</strong> 位；略過 <strong>${res.skipped.length}</strong> 位（${escapeHtml(rlist)}）。</p>
    <p class="muted">學員用<b>手機號碼＋生日</b>登入；西元8碼，例：19581102。提醒他們登入後可自行改密碼。</p>
    <div class="actions"><button data-action="close-modal">好</button></div>`);
}
async function setStudentPassword(data){
  if(!data.password||data.password.length<6) return toast("密碼至少 6 碼");
  const res=await callStaff("student_set_password",data); if(res.error) return toast(res.error);
  audit("設定學員登入密碼",res.name||""); persist();
  const label=res.login_type==="phone"?`手機 ${displayPhone(res.login)}`:`Email ${res.login}`;
  modal(`<h2>手機登入已設定</h2><p><strong>${escapeHtml(res.name||"學員")}</strong> 現在可以用 <strong>${escapeHtml(label)}</strong> 加你剛設定的密碼登入了。</p>
    <p class="muted">請當面或用紙條把密碼告訴學員（不要貼在群組）；提醒他登入後可自行改密碼。</p>
    <div class="actions"><button data-action="close-modal">好</button></div>`);
}
async function createStudentLink(data){
  if(!data.login_type) return toast("請選擇登入帳號用 Email 或手機");
  const res=await callStaff("student_link",data); if(res.error) return toast(res.error);
  audit("產生學員登入連結",res.name||""); persist();
  const label=res.login_type==="phone"?`手機 ${displayPhone(res.login)}`:`Email ${res.login}`;
  modal(`<h2>學員登入連結</h2><p>請把連結傳給 <strong>${escapeHtml(res.name||"學員")}</strong> 本人（Email、WhatsApp、LINE 都可以）。對方點開後設定密碼，之後用 <strong>${escapeHtml(label)}</strong> 加密碼登入。</p>
    <div class="link-box"><input id="linkText" readonly value="${escapeHtml(res.link)}"><button data-action="copy-link">複製</button></div>
    <div class="notice">這條連結等同開通鑰匙：只傳給本人、不要貼在群組。7 天內有效、只能用一次。</div>`);
}
// 展示版：學員帳號存在 state.student_accounts（以會員 id 為鍵），連結的 t 就是 demo-會員 id
function demoStudentLink(action,payload){
  const id=String(payload.token||"").replace(/^demo-/,""), a=(state.student_accounts||{})[id], c=state.contacts.find(x=>x.id===id);
  if(!a||!c||a.used) return {error:"這個連結已失效或已經用過，請洽工作人員重新產生"};
  if(action==="link_info") return {ok:true,login_type:a.login_type,login:a.login,name:c.name};
  Object.assign(a,{password:payload.password,used:true}); state.demoStudent=id; persist(); return {ok:true};
}

// 2026-11-20 權限改版：每個人逐項勾；總管理全部都有、不能取消。只有總管理的功能列出來但不能勾。
const PERM_SHORT={roster:"名單",export:"匯出",payments:"繳費",checkin:"報到",assign:"志工",events:"活動編輯",edit_reg:"改報名"};
const PLATFORM_SHORT={members:"會員查看",phone:"完整手機",full_pii:"完整個資",import:"會員管理",tags:"標籤",tag_export:"標籤匯出",messages:"LINE 訊息",weekly:"週報"};
const ADMIN_ONLY_PERMS=[...(SPONSORSHIPS_ENABLED?["贊助紀錄：刪除"]:[]),"刪除活動、永久刪除會員","刪除標籤","使用者、資料治理、待開通"];
// 全平台權限：雲端存在 staff_profiles.platform_permissions（總管理載入的 state.staff 有），展示版存在 staff 上
const staffRow=userId=>(state.staff||[]).find(x=>(live?x.user_id:x.id)===userId);
function platformOf(userId){ return cleanPlatformPerms(staffRow(userId)?.platform_permissions); }
function scopeOf(userId){ const r=staffRow(userId)?.region_ids; return Array.isArray(r)?r:[]; }
// 全平台權限：畫面上的「LINE 訊息管理」一項，存成 msg_advanced＋msg_approve
function platformPermBox(list=[]){
  const on=platformUiKeys(list);
  return `<fieldset class="perm-box"><legend>B 全平台權限（開一次，三個單位都適用；預設都不勾）</legend>${PLATFORM_PERMS.map(([k,label])=>`<label style="display:block"><input type="checkbox" name="platform_perm" value="${k}" ${on.includes(k)?"checked":""}> ${label}</label>`).join("")}<small class="muted">刪除活動、永久刪除會員、使用者、資料治理、待開通只有總管理能用。</small></fieldset>`;
}
// 區域範圍：一人一組，空的＝全部區域
function regionScopeBox(ids=[]){
  const some=ids.length>0;
  return `<fieldset class="perm-box"><legend>區域範圍（套用到三個單位的名單、報到、繳費和會員資料）</legend><label><input type="radio" name="scope_mode" value="all" ${some?"":"checked"}> 全部區域</label>　<label><input type="radio" name="scope_mode" value="some" ${some?"checked":""}> 只限指定區域</label>
    <div data-scope-box ${some?"":"hidden"} style="margin-top:6px">${(state.regions||[]).map(r=>`<label><input type="checkbox" name="scope_region" value="${r.id}" ${ids.includes(r.id)?"checked":""}> ${escapeHtml(r.name)}</label>`).join(" ")}</div></fieldset>`;
}
function readScope(form){
  if(form.elements.scope_mode?.value!=="some") return {ids:[]};
  const ids=[...form.querySelectorAll("[name=scope_region]:checked")].map(x=>x.value);
  return ids.length?{ids}:{error:"選了「只限指定區域」，請至少勾一區"};
}
async function saveStaffPerms(userId,picked,regionIds){
  const pp=platformPermsToSave(picked,platformOf(userId)), ids=[...regionIds];
  if(!live){ const s=state.staff.find(x=>x.id===userId); if(s){ s.platform_permissions=pp; s.region_ids=ids; } return null; }
  const {data,error}=await supabase.from("staff_profiles").update({platform_permissions:pp,region_ids:ids}).eq("user_id",userId).select("user_id");
  if(error) return "全平台權限／區域範圍更新失敗："+error.message; if(!data?.length) return "全平台權限沒有更新（資料庫可能還沒升級）";
  const s=(state.staff||[]).find(x=>x.user_id===userId); if(s){ s.platform_permissions=pp; s.region_ids=ids; } return null;
}
// ───── 多單位：每個單位逐項勾（org_members.permissions，角色一律 member）。只有總管理能設定 ─────
function membershipsOf(userId){ return live?(state.orgMembers||[]).filter(m=>m.user_id===userId):(state.staff.find(s=>s.id===userId)?.memberships||[]); }
function orgRolesLabel(userId){
  const list=membershipsOf(userId);
  const pp=platformUiKeys(platformOf(userId)), sc=scopeOf(userId);
  const extra=(pp.length?`<br><small class="muted">全平台：${pp.map(k=>PLATFORM_SHORT[k]||k).join("、")}</small>`:"")+`<br><small class="muted">區域：${sc.length?escapeHtml(sc.map(regionName).join("、")):"全部"}</small>`;
  return (list.length?list.map(m=>`${escapeHtml(orgName(m.org_id))}：${orgPermsOf({memberships:[m]},m.org_id).map(k=>PERM_SHORT[k]||k).join("、")||"只看活動資訊"}`).join("<br>"):`<span class="muted">還沒有單位（只能當志工）</span>`)+extra;
}
async function loadOrgMembers(){
  if(!live) return;
  const {data,error}=await supabase.from("org_members").select("user_id,org_id,role,permissions,region_id");
  state.orgMembers=error?[]:data||[];
}
// A 單位權限：勾「屬於這個單位」才能勾下面的功能；屬於但都不勾＝只看得到活動資訊
function orgPermBox(orgId,m){
  const on=m?orgPermsOf({memberships:[m]},orgId):[];
  return `<div data-org-perms="${orgId}" ${m?"":"hidden"}>${ORG_PERMS.map(([k,label])=>`<label><input type="checkbox" name="org_perm_${orgId}" value="${k}" ${on.includes(k)?"checked":""}> ${label}</label>`).join(" ")}</div>`;
}
function orgRoleFields(list=[]){
  return `<fieldset class="perm-box"><legend>A 單位權限（每個單位分開勾；活動志工用活動列表的「志工」指派，不用在這裡設）</legend>${orgList().map(o=>{ const m=list.find(x=>x.org_id===o.id)||null;
    return `<div class="field" data-org-box="${o.id}"><label><input type="checkbox" name="org_in_${o.id}" ${m?"checked":""}> <strong>屬於${escapeHtml(o.name)}</strong></label>${orgPermBox(o.id,m)}</div>`; }).join("")}</fieldset>`;
}
function readOrgRoles(form){
  return orgList().map(o=>{ if(!form.elements[`org_in_${o.id}`]?.checked) return null;
    const picked=[...form.querySelectorAll(`[name=org_perm_${o.id}]:checked`)].map(x=>x.value);
    return {org_id:o.id,role:"member",permissions:orgPermsToSave(picked),region_id:null}; }).filter(Boolean);
}
async function saveMemberships(userId,list){
  if(!live){ const s=state.staff.find(x=>x.id===userId); if(s) s.memberships=list.map(m=>({...m})); return null; }
  const keep=list.map(m=>m.org_id);
  const old=membershipsOf(userId).filter(m=>!keep.includes(m.org_id)).map(m=>m.org_id);
  if(old.length){ const {error}=await supabase.from("org_members").delete().eq("user_id",userId).in("org_id",old); if(error) return "單位角色更新失敗："+error.message; }
  if(list.length){ const {error}=await supabase.from("org_members").upsert(list.map(m=>({user_id:userId,...m})),{onConflict:"user_id,org_id"}); if(error) return "單位角色更新失敗："+error.message; }
  return null;
}
const ACCOUNT_TYPES={event_staff:"工作人員（依各單位勾選）",admin:"總管理（三個單位全部）"};
function accountTypeSelect(role){ const v=role==="admin"?"admin":"event_staff"; return `<div class="field"><label>帳號類型</label><select name="account_type">${Object.entries(ACCOUNT_TYPES).map(([k,t])=>`<option value="${k}" ${k===v?"selected":""}>${t}</option>`).join("")}</select></div>`; }
async function staffEditForm(userId){
  const s=(state.staffList||[]).find(x=>x.user_id===userId); if(!s) return;
  modal(`<h2>修改：${escapeHtml(s.display_name)}</h2><form id="staffEditForm"><input type="hidden" name="user_id" value="${s.user_id}"><div class="form-grid">
    ${accountTypeSelect(s.role)}<input type="hidden" name="old_type" value="${s.role==="admin"?"admin":"event_staff"}">
    <div class="field full" data-org-roles ${s.role==="admin"?"hidden":""}>${orgRoleFields(membershipsOf(s.user_id))}${platformPermBox(platformOf(s.user_id))}${regionScopeBox(scopeOf(s.user_id))}</div>
    <label class="field full"><span><input type="checkbox" name="active" ${s.active?"checked":""}> 帳號啟用中（取消勾選＝停用，對方將無法登入後台）</span></label>
    <button class="field full">儲存</button></div></form>
    <div class="actions" style="margin-top:18px;justify-content:flex-end"><button type="button" class="danger" data-action="staff-delete" data-id="${s.user_id}">刪除這位工作人員</button></div>`);
}
// 刪除工作人員：要輸入顯示名稱確認。只是暫時不用的話，用「停用」就好（可以再啟用）
function staffDeleteForm(userId){
  const s=(state.staffList||[]).find(x=>x.user_id===userId); if(!s) return;
  modal(`<h2>刪除工作人員</h2><div class="notice">刪除後，<strong>${escapeHtml(s.display_name)}</strong>（${escapeHtml(s.email||"")}）會從工作人員名單移除，<strong>不能再登入後台</strong>。<br>操作紀錄、建立過的活動都會保留；會員資料不受影響。之後同一個 Email 可以重新邀請。<br>只是暫時不用的話，建議改用「停用」。</div>
    <form id="staffDeleteForm"><input type="hidden" name="user_id" value="${s.user_id}"><div class="field"><label>請輸入顯示名稱「${escapeHtml(s.display_name)}」確認</label><input name="confirm_name" required autocomplete="off"></div>
    <div class="actions" style="margin-top:14px"><button class="danger">確認刪除</button><button type="button" class="secondary" data-action="close-modal">取消</button></div></form>`);
}

// ───── 志工指派（單位管理者、總管理）：指派某人協助一場活動，可分開勾「看名單」「操作報到」，到期自動失效 ─────
// 規則由資料庫 event_staff 的 RLS 把關：只有活動所屬單位的管理者能新增／移除；被指派的人必須是啟用中的工作人員。
async function assignStaffModal(eventId){
  if(!multiOrgReady()) return toast(NOT_READY_MSG);
  const e=state.events.find(x=>x.id===eventId); if(!e||!canAssignOf(e)) return toast("只有這個單位的管理者可以指派志工");
  modal(`<h2>指派志工</h2><div class="empty">讀取中…</div>`);
  let people, rows;
  if(live){
    const [p,r]=await Promise.all([supabase.rpc("list_assignable_staff"),supabase.from("event_staff").select("user_id,can_view_roster,can_checkin,expires_at").eq("event_id",e.id)]);
    if(p.error||r.error) return modal(`<h2>指派志工</h2><div class="notice">讀取失敗：${escapeHtml((p.error||r.error).message)}</div>`);
    people=p.data||[]; rows=r.data||[];
  } else {
    people=state.staff.filter(x=>x.active&&x.role!=="admin").map(x=>({user_id:x.id,display_name:x.display_name}));
    rows=(state.event_staff||[]).filter(a=>a.event_id===e.id);
  }
  const nameOf=id=>people.find(p=>p.user_id===id)?.display_name||"（已停用的帳號）";
  const rights=a=>[a.can_view_roster&&"看名單",a.can_checkin&&"操作報到"].filter(Boolean).join("、");
  const expired=a=>a.expires_at&&new Date(a.expires_at)<=new Date();
  const list=rows.map(a=>`<li class="student-item"><div><strong>${escapeHtml(nameOf(a.user_id))}</strong><small>${rights(a)}・${a.expires_at?`${expired(a)?"已於":"到"} ${fmtDate(a.expires_at)}${expired(a)?" 到期":""}`:"不設到期"}</small></div><button type="button" class="secondary small" data-action="unassign-staff" data-event="${e.id}" data-id="${a.user_id}">收回</button></li>`).join("");
  const free=people.filter(p=>!rows.some(a=>a.user_id===p.user_id));
  modal(`<h2>指派志工：${escapeHtml(eventLabel(e))}</h2><p class="muted">${escapeHtml(orgName(eventOrg(e)))}主辦・${fmtDate(e.starts_at)}。被指派的人只看得到這一場，到期後自動收回。</p>
    <ul class="student-list">${list||`<li class="muted">目前沒有指派</li>`}</ul>
    ${free.length?`<form id="assignForm"><input type="hidden" name="event_id" value="${e.id}"><div class="form-grid">
      <div class="field"><label>工作人員</label><select name="user_id" required><option value="">請選擇</option>${free.map(p=>`<option value="${p.user_id}">${escapeHtml(p.display_name)}</option>`).join("")}</select></div>
      <div class="field"><label>到期時間（預設：活動結束隔天 23:59）</label><input name="expires_at" type="datetime-local" value="${toLocalInput(defaultAssignmentExpiry(e).toISOString())}"></div>
      <div class="field full"><label><input type="checkbox" name="can_view_roster" checked> 看名單（名單頁、繳費狀態）</label><label><input type="checkbox" name="can_checkin" checked> 操作報到（報到頁看得到姓名、區域、手機後三碼、是否已繳）</label></div>
      <button class="field full">指派</button></div></form>`:`<p class="muted">沒有可以再指派的工作人員。要指派新的人，請總管理先邀請帳號。</p>`}`);
}
async function saveAssignment(data){
  const e=state.events.find(x=>x.id===data.event_id); if(!e||!canAssignOf(e)) return toast("沒有權限");
  const row={event_id:e.id,user_id:data.user_id,can_view_roster:data.can_view_roster==="on",can_checkin:data.can_checkin==="on",expires_at:data.expires_at?new Date(data.expires_at).toISOString():null};
  if(!row.user_id) return toast("請選擇工作人員");
  if(!row.can_view_roster&&!row.can_checkin) return toast("至少勾一項：看名單或操作報到");
  if(row.expires_at&&new Date(row.expires_at)<=new Date()) return toast("到期時間要晚於現在");
  if(live){ const {error}=await supabase.from("event_staff").insert(row); if(error) return toast("指派失敗："+error.message); }
  else state.event_staff=[...(state.event_staff||[]).filter(a=>!(a.event_id===e.id&&a.user_id===row.user_id)),{...row,assigned_by:state.as}];
  audit("指派志工",`${eventLabel(e)}`); persist(); toast("已指派"); assignStaffModal(e.id);
}
async function removeAssignment(eventId,userId){
  const e=state.events.find(x=>x.id===eventId); if(!e||!canAssignOf(e)) return toast("沒有權限");
  if(live){ const {error}=await supabase.from("event_staff").delete().eq("event_id",eventId).eq("user_id",userId); if(error) return toast("收回失敗："+error.message); }
  else state.event_staff=(state.event_staff||[]).filter(a=>!(a.event_id===eventId&&a.user_id===userId));
  audit("收回志工指派",eventLabel(e)); persist(); toast("已收回"); assignStaffModal(eventId);
}

// ───── 活動建立與編輯（總管理、活動幹部）─────
const EVENT_STATUS_LABELS={draft:"草稿（不公開）",published:"公開報名",completed:"已結束",cancelled:"已取消"};
function toLocalInput(value){ if(!value)return ""; const d=new Date(value); return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16); }
// MAAC 式標籤選擇器：可搜尋＋分類收合＋下拉多選。勾選框保留傳入的 name，呼叫端的讀取邏輯不用改。
// items 省略時＝用 state.tags（value=標籤 id）；也可傳入自訂 [{value,label,category}]（例：分眾用標籤「名稱」當 value）。
function audienceTagPicker(name,selectedValues,items){
  items=items||(state.tags||[]).map(t=>({value:t.id,label:t.name,category:t.category}));
  if(!items.length) return `<small class="muted">目前沒有標籤，可到「標籤」頁建立</small>`;
  const sel=new Set((selectedValues||[]).map(String));
  const groups=new Map();
  for(const it of items){ const c=it.category||"未分類"; if(!groups.has(c)) groups.set(c,[]); groups.get(c).push(it); }
  const cats=[...groups.keys()].sort((a,b)=> a==="未分類"?1 : b==="未分類"?-1 : a.localeCompare(b,"zh-Hant"));
  const count=items.filter(it=>sel.has(String(it.value))).length;
  return `<div class="tagpick" data-tagpick>
    <button type="button" class="tagpick-toggle" data-action="tagpick-toggle"><span class="tagpick-count" data-tagpick-count>${count?`已選 ${count} 個標籤`:"選擇標籤"}</span><span class="tagpick-caret">▾</span></button>
    <div class="tagpick-panel" data-tagpick-panel hidden>
      <input type="search" class="tagpick-search" data-tagpick-search placeholder="搜尋分類或標籤名稱" autocomplete="off">
      <div class="tagpick-empty" data-tagpick-empty hidden>找不到符合的標籤</div>
      <div class="tagpick-cats">${cats.map(c=>{
        const list=groups.get(c), picked=list.filter(it=>sel.has(String(it.value))).length;
        return `<details class="tagpick-cat" data-tagpick-cat${picked?" open":""}><summary><span class="tagpick-cat-name">${escapeHtml(c)}</span><span class="tagpick-cat-n">${picked?`${picked}/${list.length}`:list.length}</span></summary><div class="tagpick-items">${list.map(it=>`<label class="tagpick-item" data-tp="${escapeHtml((c+" "+it.label).toLowerCase())}"><input type="checkbox" name="${name}" value="${escapeHtml(it.value)}" ${sel.has(String(it.value))?"checked":""}><span>${escapeHtml(it.label)}</span></label>`).join("")}</div></details>`;
      }).join("")}</div>
    </div>
  </div>`;
}
function tagPickFilter(panel,q){
  const query=(q||"").toLowerCase().trim();
  let any=false;
  panel.querySelectorAll("[data-tagpick-cat]").forEach(cat=>{
    let shown=0;
    cat.querySelectorAll("[data-tp]").forEach(it=>{ const hit=!query||it.dataset.tp.includes(query); it.hidden=!hit; if(hit){ shown++; any=true; } });
    cat.hidden=shown===0;
    if(query&&shown) cat.open=true;
  });
  const empty=panel.querySelector("[data-tagpick-empty]"); if(empty) empty.hidden=any;
}
function tagPickCount(box){
  if(!box) return;
  const n=box.querySelectorAll("input[type=checkbox]:checked").length;
  const el=box.querySelector("[data-tagpick-count]"); if(el) el.textContent=n?`已選 ${n} 個標籤`:"選擇標籤";
  box.querySelectorAll("[data-tagpick-cat]").forEach(cat=>{ const all=cat.querySelectorAll("input[type=checkbox]").length, ck=cat.querySelectorAll("input[type=checkbox]:checked").length; const n2=cat.querySelector(".tagpick-cat-n"); if(n2) n2.textContent=ck?`${ck}/${all}`:all; });
}
// 主辦單位與共享：新活動預設目前單位；只能選自己有「活動管理」的單位。共享只影響「看得到活動資訊」，名單仍只給主辦單位。
function eventOrgFields(e){
  const mineOrgs=orgList().filter(o=>hasOrgPerm(who(),o.id,"events")), org=eventOrg(e), vis=e.visibility||"org", shared=e.shared_org_ids||[];
  return `<div class="field"><label>主辦單位</label><select name="org_id">${mineOrgs.map(o=>`<option value="${o.id}" ${o.id===org?"selected":""}>${escapeHtml(o.name)}</option>`).join("")}</select></div>
    <input type="hidden" name="visibility" value="${vis}"><!-- 2026-11-22 louis趙：拿掉「共享給其他單位」欄位；保留原本的值 -->
    <div class="field full" data-shared-box hidden><label>指定分享給</label>${orgList().map(o=>`<label data-shared-org="${o.id}" ${o.id===org?"hidden":""}><input type="checkbox" name="shared_org" value="${o.id}" ${shared.includes(o.id)?"checked":""}> ${escapeHtml(o.name)}</label>`).join("　")}<br><small class="muted">分享出去的單位只看得到活動資訊；報名名單只有主辦單位與被指派的志工看得到。</small></div>`;
}
// 活動 DM 新上傳圖片的暫存清單（{file,mr}）：累加、可排序、可移除，不被瀏覽器檔案框「重選即覆蓋」限制影響。表單開啟時重置。
let eventNewImgs=[];
function renderEventImgPreview(){
  const box=$("#eventImagesPreview"); if(!box) return;
  const n=eventNewImgs.length;
  box.innerHTML=eventNewImgs.map((x,i)=>`<div class="img-current"><img alt="預覽" src="${URL.createObjectURL(x.file)}"><div class="img-reorder" style="display:flex;gap:4px;margin-top:4px"><button type="button" class="secondary" style="padding:2px 10px" data-action="img-up" data-idx="${i}" ${i===0?"disabled":""}>↑ 上移</button><button type="button" class="secondary" style="padding:2px 10px" data-action="img-down" data-idx="${i}" ${i===n-1?"disabled":""}>↓ 下移</button><button type="button" class="secondary" style="padding:2px 10px" data-action="img-del" data-idx="${i}">移除</button></div><label><input type="checkbox" name="new_must_read" value="${i}" ${x.mr?"checked":""}> 設為必讀（報名前要點開看過並同意）</label></div>`).join("");
}
function eventForm(id,newKind){
  const e=id?state.events.find(x=>x.id===id):{fee_note:"免費",status:"published",kind:newKind==="course"?"course":"event",org_id:curOrg(),visibility:"org",shared_org_ids:[]}; if(!e)return;
  if(!canEvents(e))return toast("只有這個單位的管理者與活動管理者可以編輯活動");
  const v=key=>escapeHtml(e[key]??""), rows=id?seriesOf(state.events,e):[e], K=KIND_LABELS[kindOf(e)];
  const checkinTagIds=Array.isArray(e.checkin_audience_tags)?e.checkin_audience_tags.map(String):[]; // 報到專區開放對象（標籤 id）
  const siteBase=(config.siteUrl||"https://crm.sw-ii.com").replace(/\/+$/,""); // 自訂連結預覽用的網站網址
  eventNewImgs=[]; // 每次開表單清空新圖暫存
  modal(`<h2>${id?"編輯":"建立"}${K}</h2><form id="eventForm"><input type="hidden" name="event_id" value="${id||""}"><input type="hidden" name="removed_sessions" value=""><div class="form-grid">
    <input type="hidden" name="kind" value="${kindOf(e)}"><!-- 類型由所在頁面（活動／課程）決定，不讓使用者改 -->
    <div class="field full"><label>名稱 *</label><input name="title" required maxlength="120" value="${v("title")}"></div>
    <div class="field full"><label>說明</label><textarea name="theme" maxlength="1000">${v("theme")}</textarea></div>
    <div class="field full"><label>活動 DM／須知圖片（選填，最多 8 張，JPG／PNG／WebP；會公開顯示在報名頁，請不要放含學員個資的圖片）</label>${eventImages(e).filter(safeDmUrl).map(u=>`<div class="img-current"><img src="${escapeHtml(u)}" alt="目前的圖片"><label><input type="checkbox" name="remove_image" value="${escapeHtml(u)}"> 移除這張</label><label><input type="checkbox" name="must_read_image" value="${escapeHtml(u)}" ${mustReadUrls(e).includes(u)?"checked":""}> 設為必讀（報名前要點開看過並同意）</label></div>`).join("")}<input type="file" id="eventImages" accept="image/jpeg,image/png,image/webp" multiple><div id="eventImagesPreview" class="img-preview-row"></div><small class="muted">最多 8 張；可以一次選多張、或分次一張張加（新加的不會蓋掉前面的）。用每張下方的「↑ 上移／↓ 下移」排順序，排第一張的是主圖（分享時顯示）；按「移除」拿掉不要的。勾「必讀」的圖，學員報名前要點開看過並勾同意才能完成報名。想換舊圖就勾它的「移除這張」再上傳新的。</small></div>
    <div class="field full"><label>場次</label><div id="sessionRows">${rows.map(sessionRow).join("")}</div><div class="actions"><button type="button" class="secondary" data-action="add-session">＋ 新增場次</button></div><small class="muted">只有一場就不用填場次名稱。兩場以上會共用一張報名 QR，學員報名時勾選要參加哪幾場；每場各自計算名額、各自報到。</small></div>
    <div class="field"><label>報名截止（選填，留空＝不設截止）</label><input name="registration_deadline" type="datetime-local" value="${toLocalInput(e.registration_deadline)}"></div>
    <div class="field"><label>地點（選填）</label><input name="location" value="${v("location")}"></div>
    <div class="field full"><label>線上課程連結（報到成功後顯示給學員，選填）</label>
      <input name="online_url" type="url" maxlength="500" placeholder="線上課程連結，https:// 開頭（例：Zoom）" value="${v("online_url")}" style="margin-bottom:6px">
      <div class="actions"><input name="online_meeting_id" maxlength="60" placeholder="會議 ID（選填）" value="${v("online_meeting_id")}"><input name="online_passcode" maxlength="60" placeholder="密碼（選填）" value="${v("online_passcode")}"></div>
      <small class="muted">填了連結，學員在「報到專區」自助報到成功後，就會看到「點此進入線上課程」按鈕；只有報到的人看得到。留空＝不顯示。</small></div>
    ${rows.length>1?"":`<div class="field full"><label>自訂報名連結代稱（選填）</label>
      <input name="share_slug" maxlength="50" value="${v("share_slug")}" placeholder="2026-qingming" autocapitalize="off" autocomplete="off" spellcheck="false" data-base="${escapeHtml(siteBase)}">
      <small class="muted">只能用小寫英文、數字、減號，例如 <code>2026-qingming</code>。留空＝用系統預設的長連結。原本的長連結永遠有效。</small>
      <small class="muted" data-slug-preview>${e.share_slug?escapeHtml(`${siteBase}/e/${normalizeSlug(e.share_slug)}/`):""}</small>
      <small data-slug-err style="color:#c0392b" hidden></small>
    </div>`}
    ${feeModeBlock(e,rows)}
    ${signupModeBlock(e)}
    ${eventOrgFields(e)}
    ${formEditor(e,rows.length)}
    <div class="field"><label>狀態</label><select name="status">${Object.entries(EVENT_STATUS_LABELS).map(([k,label])=>`<option value="${k}" ${e.status===k?"selected":""}>${label}</option>`).join("")}</select></div>
    <div class="field full"><label>顯示設定</label>
      <label style="display:block;margin-top:4px"><input type="checkbox" name="unlisted" ${e.unlisted?"checked":""}> 不公開（不列在學員端活動清單，仍可用報名連結／QR 報名）</label>
      <label style="display:block;margin-top:8px"><input type="checkbox" name="hide_sessions" ${e.hide_sessions?"checked":""}> 隱藏場次選單（報名頁不顯示場次選單，學員直接報名這個連結的場次）</label>
      ${rows.length>1?`<label style="display:block;margin-top:8px"><input type="checkbox" name="single_session_pick" ${e.single_session_pick?"checked":""}> 這個活動報名只能選一場（場次選單改成單選，不能複選）</label>`:""}
    </div>
    <div class="field full"><label>報到設定（會員報到專區・第4區）</label>
      <label style="display:block;margin-top:4px"><input type="checkbox" name="checkin_enabled" ${e.checkin_enabled?"checked":""}> 開放「會員報到專區」自助報到（這堂課會出現在報到專區，會員 LINE 一鍵登入後點確認即完成報到，不用先報名）</label>
      <div class="form-grid" style="margin-top:8px">
        <div class="field"><label>報到開放時間（選填）</label><input name="checkin_opens_at" type="datetime-local" value="${toLocalInput(e.checkin_opens_at)}"></div>
        <div class="field"><label>報到結束時間（選填）</label><input name="checkin_closes_at" type="datetime-local" value="${toLocalInput(e.checkin_closes_at)}"></div>
      </div>
      <small class="muted">留空＝依場次時間自動（開始前 3 小時～結束後 2 小時）。報到時段外，會員看得到課程但點不了。</small>
      <label style="display:block;margin-top:10px">開放對象</label>
      <div class="fee-modes"><label class="radio-pill"><input type="radio" name="checkin_audience" value="all" ${checkinTagIds.length?"":"checked"}> 全體會員</label><label class="radio-pill"><input type="radio" name="checkin_audience" value="tags" ${checkinTagIds.length?"checked":""}> 只限指定標籤</label></div>
      <div style="margin-top:6px">${audienceTagPicker("checkin_tag",checkinTagIds)}</div>
      <small class="muted">選「只限指定標籤」時，只有被貼到勾選標籤的會員能在報到專區看到並報到（後端強制）；「全體會員」時忽略勾選。報到課程若不想出現在一般報名清單，可一併勾上面的「不公開」。</small>
    </div>
    <div class="field full"><label>報名完成訊息（選填）</label><textarea name="done_message" maxlength="500" rows="3" placeholder="會接在系統預設（感謝＋繳費提醒）下面，例如：集合在一樓大廳、記得攜帶瑜伽墊、加入 LINE 群：…">${v("done_message")}</textarea><small class="muted">留空＝只顯示系統預設訊息。這段會顯示在學員報名完成的畫面。</small></div>
    <button class="field full">儲存${K}</button>${id&&rows.length===1&&isAdmin()?`<button type="button" class="field full danger" data-action="delete-event" data-id="${id}">刪除${K}</button>`:""}</div></form>`);
  refreshWhenRows();
}
// 編輯活動裡的一個場次：已存在的場次帶 data-id，新增的沒有
function sessionRow(s={}){
  return `<div class="session-row" data-id="${s.id||""}" data-regs="${s.registration_count||0}"><div class="field"><label>場次名稱</label><input name="s_name" maxlength="60" placeholder="例如：放鬆實驗室" value="${escapeHtml(s.session_name||"")}"></div><div class="field"><label>開始時間（選填）</label><input name="s_start" type="datetime-local" value="${toLocalInput(s.starts_at)}"></div><div class="field"><label>結束時間</label><input name="s_end" type="datetime-local" value="${toLocalInput(s.ends_at)}"></div><div class="field"><label>名額（選填，留空＝不限）</label><input name="s_capacity" type="number" min="1" max="3000" value="${s.capacity??""}"></div><button type="button" class="secondary small" data-action="remove-session">移除</button></div>`;
}
// ───── 費用（免費／單一費用／多種費用方案）編輯 ─────
function feeModeBlock(e,rows){
  const mode=feeModeOf(e), g=e.series_id||e.id;
  const plans=(state.fee_plans||[]).filter(p=>p.group_id===g).sort((a,b)=>(a.sort_order??0)-(b.sort_order??0));
  return `<div class="field full fee-block"><label>費用</label>
    <div class="fee-modes">${[["free","免費"],["single","單一費用"],["plans","多種費用方案"]].map(([k,l])=>`<label class="radio-pill"><input type="radio" name="fee_mode" value="${k}" data-action="fee-mode" ${mode===k?"checked":""}> ${l}</label>`).join("")}</div>
    <div data-fee="single" ${mode==="single"?"":"hidden"}><div class="form-grid">
      <div class="field"><label>金額（數字，免費填 0）</label><input name="fee_amount" type="number" min="0" max="10000000" value="${e.fee_amount??""}"></div>
      <div class="field"><label>費用說明（補充文字，選填）</label><input name="fee_note" value="${escapeHtml(e.fee_note||"")}"></div>
      <div class="field full"><label>最多可分幾期（學員報名時可選）</label><select name="max_installments">${[1,2,3,4,5,6].map(i=>`<option value="${i}"${(Number(e.max_installments)||1)===i?" selected":""}>${i===1?"不分期（一次繳清）":`最多分 ${i} 期`}</option>`).join("")}</select><small class="muted">設了期數，學員報名時才會出現分期選項（只適用單一費用、金額大於 0）；例如設「5 期」，學員可選分 1～5 期。</small></div>
    </div></div>
    <div data-fee="plans" ${mode==="plans"?"":"hidden"}>
      <div id="planRows">${plans.map(p=>feePlanRow(p,rows)).join("")}</div>
      <div class="actions"><button type="button" class="secondary" data-action="add-plan">＋ 新增方案</button></div>
      <small class="muted">多場次「依場次計費」：方案金額是每一場的價格，學員勾幾場就付幾場。名額留空＝不限。</small>
    </div></div>`;
}
function feePlanRow(p={},sessions=[]){
  const multi=(sessions||[]).length>1;
  const sessBox=multi?`<div class="field full"><label>適用場次（不勾＝全部場次）</label><div class="plan-sessions">${sessions.filter(s=>s.id).map(s=>`<label><input type="checkbox" data-p="session" value="${s.id}" ${(p.session_ids||[]).includes(s.id)?"checked":""}> ${escapeHtml(s.session_name||fmtDate(s.starts_at))}</label>`).join("　")}</div></div>`:"";
  return `<div class="plan-row" data-id="${p.id||""}">
    <div class="field"><label>方案名稱 *</label><input data-p="name" maxlength="60" value="${escapeHtml(p.name||"")}" placeholder="例如：早鳥價"></div>
    <div class="field"><label>金額（每場） *</label><input data-p="amount" type="number" min="0" max="10000000" value="${p.amount??""}"></div>
    <div class="field"><label>名額（選填）</label><input data-p="quota" type="number" min="0" max="100000" value="${p.quota??""}"></div>
    <div class="field full"><label>資格說明（選填）</label><input data-p="eligibility" maxlength="200" value="${escapeHtml(p.eligibility||"")}" placeholder="例如：限協會會員"></div>
    <div class="field"><label>開放時間（選填）</label><input data-p="opens_at" type="datetime-local" value="${toLocalInput(p.opens_at)}"></div>
    <div class="field"><label>截止時間（選填）</label><input data-p="closes_at" type="datetime-local" value="${toLocalInput(p.closes_at)}"></div>
    ${sessBox}
    <div class="actions"><button type="button" class="danger small" data-action="remove-plan">刪除方案</button></div>
  </div>`;
}
// ───── 報名方式（直接／審核）＋候補開關 編輯 ─────
function signupModeBlock(e){
  const mode=e.signup_mode==="review"?"review":"direct", wl=!!e.waitlist_on, cr=!!e.cancel_needs_review;
  return `<div class="field full"><label>報名方式</label>
    <div class="fee-modes">${[["direct","直接報名"],["review","需要審核"]].map(([k,l])=>`<label class="radio-pill"><input type="radio" name="signup_mode" value="${k}" ${mode===k?"checked":""}> ${l}</label>`).join("")}</div>
    <label style="display:block;margin-top:8px"><input type="checkbox" name="waitlist_on" ${wl?"checked":""}> 開放候補名單（名額滿了仍可報名候補，由工作人員手動遞補）</label>
    <label style="display:block;margin-top:8px"><input type="checkbox" name="cancel_needs_review" ${cr?"checked":""}> 取消報名需審核（學員按取消＝送出申請，名額先保留，工作人員核准才真的取消）</label>
    <small class="muted">直接報名＝按了就報名成功；需要審核＝學員送出後顯示「審核中」，由工作人員錄取／候補／不錄取。</small>
  </div>`;
}
function syncFeeMode(){
  const mode=document.querySelector("#eventForm [name=fee_mode]:checked")?.value||"single";
  const s=document.querySelector("#eventForm [data-fee=single]"), p=document.querySelector("#eventForm [data-fee=plans]");
  if(s) s.hidden=mode!=="single"; if(p) p.hidden=mode!=="plans";
}
// 從畫面讀出目前的場次列（給方案「適用場次」勾選用）
function currentSessionRows(){
  return [...document.querySelectorAll("#sessionRows .session-row")].map(r=>({id:r.dataset.id||"",session_name:r.querySelector("[name=s_name]").value,starts_at:r.querySelector("[name=s_start]").value}));
}
// 讀出方案編輯區；空名稱的列略過
function readPlansEditor(){
  return [...document.querySelectorAll("#planRows .plan-row")].map(r=>{
    const get=k=>r.querySelector(`[data-p=${k}]`)?.value||"";
    const session_ids=[...r.querySelectorAll("[data-p=session]:checked")].map(c=>c.value);
    const clean=cleanFeePlan({name:get("name"),amount:get("amount"),eligibility:get("eligibility"),quota:get("quota"),opens_at:get("opens_at"),closes_at:get("closes_at"),session_ids});
    return clean?{id:r.dataset.id||null,...clean}:null;
  }).filter(Boolean);
}
// ───── 報名問卷與家庭報名（活動編輯）─────
// 題目 id 建立後就不變（答案用 id 對應），改題目文字不影響已收到的答案
function formEditor(e,sessionCount){
  const f=cleanForm(e.form||{}), open=formEnabled(f);
  return `<details class="field full form-editor" ${open?"open":""}><summary>報名問卷（選填）${open?"・已設定":""}</summary>
    ${sessionCount>1?`<div class="notice">多場次的活動目前不支援報名問卷，學員報名時不會看到題目。</div>`:""}
    <p class="muted">沒有設定時，報名頁和原本一樣（會員一鍵報名）。有設定時，會員報名要先回答題目。</p>
    <div class="form-grid">
      <input type="hidden" id="fFamilyMax" value="${f.family_max}"><!-- 2026-11-22 louis趙：拿掉「最多可幫幾位家人報名」欄位；保留原本的值 -->
      <div class="field"><label class="check-line"><input type="checkbox" id="fInsurance" ${f.insurance?"checked":""}> 要投保資料（每人出生日期＋身分證必填）</label><label class="check-line"><input type="checkbox" id="fEmergency" ${f.emergency?"checked":""}> 緊急聯絡人必填</label><label class="check-line"><input type="checkbox" id="fWantAddr" ${f.want_address?"checked":""}> 要地址（報名時填，會寫回會員基本資料，只補空白、不覆蓋）</label><label class="check-line"><input type="checkbox" id="fNotifyNew" ${f.notify_new?"checked":""}> 新報名時在「待處理」通知（學員自己線上報名就會出現，看過可標記已看）</label></div>
    </div>
    <div id="questionRows">${f.questions.map((q,i)=>questionRow(q,i)).join("")}</div>
    <div class="actions"><button type="button" class="secondary" data-action="add-question">＋ 新增題目</button></div>
    <small class="muted">選項的價格請直接寫在選項文字裡，例如「台中高鐵站（車資 400）」；系統只記錄選項，不算金額。</small>
  </details>`;
}
function questionRow(q={},i=0){
  const id=q.id||"q"+Math.random().toString(36).slice(2,8), type=q.type||"single";
  return `<div class="question-row" data-qid="${escapeHtml(id)}">
    <div class="field full"><label>題目 *</label><input data-q="label" maxlength="100" value="${escapeHtml(q.label||"")}" placeholder="例如：交通安排"></div>
    <div class="field"><label>題型</label><select data-q="type">${QUESTION_TYPES.map(([k,l])=>`<option value="${k}" ${type===k?"selected":""}>${l}</option>`).join("")}</select></div>
    <div class="field"><label>誰要回答</label><select data-q="per"><option value="registration" selected>每筆報名答一次</option></select></div><!-- 2026-11-23 louis趙：只保留「每筆報名答一次」，拿掉「每人各答」；舊題目再存檔也會改成每筆報名答一次 -->
    <div class="field full" data-q-options ${["single","multi"].includes(type)?"":"hidden"}><label>選項（一行一個）</label><textarea data-q="options" rows="4">${escapeHtml((q.options||[]).join("\n"))}</textarea></div>
    <div class="field full"><label>說明（選填）</label><input data-q="help" maxlength="200" value="${escapeHtml(q.help||"")}"></div>
    <div class="field full"><label class="check-line"><input type="checkbox" data-q="required" ${q.required?"checked":""}> 必填</label>
      <div data-when-box hidden><label class="check-line"><input type="checkbox" data-q="when_on" ${q.when?"checked":""}> 只有在上一題選到下面這個答案時，才問這一題</label><select data-q="when_is" data-saved="${escapeHtml(q.when?.is||"")}"></select><small class="muted" data-when-note></small></div></div>
    <div class="actions"><button type="button" class="secondary small" data-action="move-question">上移</button><button type="button" class="danger small" data-action="remove-question">刪除這題</button></div>
  </div>`;
}
// 2026-11-22：條件題改成下拉選單，選項直接帶上一題的答案（單選的選項、是／否）；上一題不是單選或是／否就不顯示。
// 勾了條件，「誰要回答」自動跟上一題一樣（規則要求相同）。
function refreshWhenRows(){
  const rows=[...document.querySelectorAll("#questionRows .question-row")];
  rows.forEach((r,i)=>{
    const box=r.querySelector("[data-when-box]"), on=r.querySelector("[data-q=when_on]"), sel=r.querySelector("[data-q=when_is]"), per=r.querySelector("[data-q=per]"), note=r.querySelector("[data-when-note]");
    if(!box) return;
    const prev=rows[i-1], ptype=prev?.querySelector("[data-q=type]")?.value;
    const opts=!prev?[]:ptype==="yesno"?questionOptions({type:"yesno"}):ptype==="single"?prev.querySelector("[data-q=options]").value.split("\n").map(x=>x.trim()).filter(Boolean):[];
    box.hidden=!opts.length;
    if(!opts.length){ on.checked=false; per.disabled=false; return; }
    const keep=sel.value||sel.dataset.saved||"";
    sel.innerHTML=opts.map(o=>`<option ${o===keep?"selected":""}>${escapeHtml(o)}</option>`).join("");
    sel.disabled=!on.checked;
    if(on.checked){ per.value=prev.querySelector("[data-q=per]").value; per.disabled=true; note.textContent=`上一題：「${prev.querySelector("[data-q=label]").value||"（未命名）"}」。`; }
    else { per.disabled=false; note.textContent=""; }
  });
}
// 從畫面讀出問卷設定；條件題接在「上一題」，最後交給 cleanForm 統一整理（不合規則的條件會被拿掉）
function readFormEditor(){
  const rows=[...document.querySelectorAll("#questionRows .question-row")];
  const questions=rows.map((r,i)=>{ const get=k=>r.querySelector(`[data-q=${k}]`);
    const q={id:r.dataset.qid,label:get("label").value,type:get("type").value,per:get("per").value,options:get("options").value,help:get("help").value,required:get("required").checked};
    if(get("when_on").checked&&i>0) q.when={q:rows[i-1].dataset.qid,is:get("when_is").value.trim()};
    return q; });
  return cleanForm({questions,family_max:$("#fFamilyMax")?.value,insurance:$("#fInsurance")?.checked,emergency:$("#fEmergency")?.checked,want_address:$("#fWantAddr")?.checked,notify_new:$("#fNotifyNew")?.checked});
}
function addSessionRow(){
  const box=$("#sessionRows"), last=[...box.children].at(-1), get=n=>last?.querySelector(`[name=${n}]`).value||"";
  box.insertAdjacentHTML("beforeend",sessionRow({capacity:get("s_capacity")})); // 名額沿用上一場；上一場空白＝新場也空白（不預設 24）
  // 新場次預設接在上一場之後：開始＝上一場結束（沒填結束就同一時間），方便只改時間
  const row=box.lastElementChild; row.querySelector("[name=s_start]").value=get("s_end")||get("s_start");
  row.querySelector("[name=s_name]").focus();
}
function removeSessionRow(btn){
  const row=btn.closest(".session-row"), box=$("#sessionRows");
  if(box.children.length===1) return toast("至少要有一個場次");
  const regs=Number(row.dataset.regs||0);
  if(regs) return toast(`這個場次已有 ${regs} 人報名，不能在這裡移除。可以改時間，或從活動列表刪除這個場次`);
  if(row.dataset.id){ const f=$("#eventForm").elements.removed_sessions; f.value=[f.value,row.dataset.id].filter(Boolean).join(","); }
  row.remove();
}
// 刪除活動：沒有報名紀錄的，總管理與活動幹部都可刪；有報名／報到紀錄的只限總管理，且要輸入活動名稱確認（資料庫也會再檢查一次）
function deleteEventForm(id){
  const e=state.events.find(x=>x.id===id); if(!e)return;
  if(!canEvents(e))return toast("沒有權限");
  const regs=Math.max(state.registrations.filter(r=>r.event_id===id).length,e.registration_count||0);
  if(regs&&!isAdmin()) return modal(`<h2>無法刪除</h2><p><strong>${escapeHtml(e.title)}</strong> 已有 ${regs} 筆報名／報到紀錄，只有總管理可以刪除。<br>如果只是活動不辦了，可以在「編輯」把狀態改成「已取消」，紀錄會保留。</p><button value="cancel" data-action="close-modal">知道了</button>`);
  modal(`<h2>刪除活動</h2><p><strong>${escapeHtml(eventLabel(e))}</strong><br><span class="muted">${fmtDate(e.starts_at)}・${escapeHtml(e.location||"")}</span></p>
    <div class="notice">刪除後<strong>無法復原</strong>${regs?`：這場活動的 ${regs} 筆報名／報到紀錄會一起移除。如果只是活動不辦了，建議改用「編輯」把狀態改成「已取消」，紀錄會保留`:"。這場活動還沒有人報名"}。</div>
    <form id="deleteEventForm"><input type="hidden" name="event_id" value="${id}">${regs?`<div class="field"><label>請輸入活動名稱「${escapeHtml(e.title)}」確認</label><input name="confirm_title" required autocomplete="off"></div>`:""}
    <div class="actions" style="margin-top:14px"><button class="danger">確認刪除</button><button type="button" class="secondary" data-action="close-modal">取消</button></div></form>`);
}
async function deleteEvent(data){
  const e=state.events.find(x=>x.id===data.event_id); if(!e)return;
  if(data.confirm_title!==undefined&&data.confirm_title.trim()!==e.title.trim()) return toast("活動名稱不符，未刪除");
  if(live){
    const {error}=await supabase.rpc("admin_delete_event",{p_event_id:e.id,p_confirm_title:data.confirm_title?.trim()||null});
    if(error) return toast(error.message.includes("HAS_REGISTRATIONS")?"已有報名紀錄，只有總管理可以刪除":error.message.includes("TITLE_MISMATCH")?"活動名稱不符，未刪除":error.message.includes("FORBIDDEN")?"沒有權限":"刪除失敗："+error.message);
    await loadLiveData();
  } else {
    state.registrations=state.registrations.filter(r=>r.event_id!==e.id);
    if(state.checkin_codes) delete state.checkin_codes[e.id];
    state.events=state.events.filter(x=>x.id!==e.id);
  }
  audit("刪除活動",e.title); persist(); closeModal(); location.hash="#"+KIND_ROUTES[kindOf(e)]; render(); toast(`已刪除${KIND_LABELS[kindOf(e)]}`);
}
let savingEvent=false; // 活動存檔防連按旗標：上一次存檔還沒跑完時擋掉第二次送出
async function saveEvent(data){
  if(savingEvent) return; // 防連按：多場次是逐筆寫入資料庫，存檔途中重送會把還沒拿到編號的新場次重複建立
  if(!multiOrgReady()) return toast(NOT_READY_MSG);
  const saveBtn=$("#eventForm button:not([type])"); // 存檔鈕（表單內唯一沒有 type＝submit 的 button）
  savingEvent=true; if(saveBtn){ saveBtn.disabled=true; saveBtn.dataset.saveLabel=saveBtn.textContent; saveBtn.textContent="儲存中…"; }
  try{
  const iso=value=>value?new Date(value).toISOString():null;
  const before=state.events.find(e=>e.id===data.event_id);
  const org_id=orgList().some(o=>o.id===data.org_id)?data.org_id:eventOrg(before||{org_id:curOrg()});
  if((before&&!canEvents(before))||!hasOrgPerm(who(),org_id,"events"))return toast("沒有權限");
  const visibility=VISIBILITY_LABELS[data.visibility]?data.visibility:"org";
  const shared_org_ids=visibility==="selected"?[...document.querySelectorAll("#eventForm [name=shared_org]:checked")].map(x=>x.value).filter(x=>x!==org_id):[];
  if(visibility==="selected"&&!shared_org_ids.length)return toast("請勾選要分享給哪些單位，或把共享改成「單位內部」");
  // 費用：免費／單一費用（數字金額＋補充文字）／多種費用方案
  const feeMode=["free","single","plans"].includes(data.fee_mode)?data.fee_mode:"single";
  let fee_amount=null, fee_note="免費";
  if(feeMode==="single"){
    fee_amount=data.fee_amount===""||data.fee_amount==null?null:Math.max(0,Math.min(10000000,Math.round(Number(data.fee_amount))||0));
    fee_note=(data.fee_note||"").trim()||(fee_amount!=null?feeDisplay({fee_mode:"single",fee_amount}):"免費");
  } else if(feeMode==="plans"){ fee_note="多種方案"; }
  // 分期繳費：只有單一費用存得到（其他模式一律 1＝不分期）；範圍 1～6
  const maxInstall=feeMode==="single"?Math.max(1,Math.min(6,Math.floor(Number(document.querySelector("#eventForm [name=max_installments]")?.value)||1))):1;
  // 報名方式（直接／審核）＋候補開關
  const signupMode=document.querySelector("#eventForm [name=signup_mode]:checked")?.value==="review"?"review":"direct";
  const waitlistOn=!!document.querySelector("#eventForm [name=waitlist_on]")?.checked;
  const cancelNeedsReview=!!document.querySelector("#eventForm [name=cancel_needs_review]")?.checked;
  // 顯示設定（第1區B）：不公開＝不列在學員清單仍可連結報名；隱藏場次選單＝報名頁不顯示場次選單
  const unlisted=!!document.querySelector("#eventForm [name=unlisted]")?.checked;
  const hideSessions=!!document.querySelector("#eventForm [name=hide_sessions]")?.checked;
  const singleSessionPick=!!document.querySelector("#eventForm [name=single_session_pick]")?.checked;
  // 報到專區（第4區）：是否報到課程、自訂報到時段、開放對象（全體／指定標籤）
  const checkinEnabled=!!document.querySelector("#eventForm [name=checkin_enabled]")?.checked;
  const checkinOpensAt=iso(data.checkin_opens_at), checkinClosesAt=iso(data.checkin_closes_at);
  if(checkinOpensAt&&checkinClosesAt&&new Date(checkinClosesAt)<=new Date(checkinOpensAt))return toast("報到結束時間要晚於報到開放時間");
  const checkinAudienceMode=document.querySelector("#eventForm [name=checkin_audience]:checked")?.value;
  const checkinTags=checkinAudienceMode==="tags"?[...document.querySelectorAll("#eventForm [name=checkin_tag]:checked")].map(x=>x.value):[];
  const checkinAudience=checkinTags.length?checkinTags:null;
  // 線上課程連結（報到成功後顯示）：連結要 http/https，其餘（歡迎句／會議ID／密碼）選填
  const onlineUrl=data.online_url?.trim()||null;
  if(onlineUrl&&!/^https?:\/\//i.test(onlineUrl)) return toast("線上課程連結要用 http:// 或 https:// 開頭");
  const shared={org_id,visibility,shared_org_ids,title:data.title.trim(),theme:data.theme||"",registration_deadline:iso(data.registration_deadline),location:data.location?.trim()||null,fee_mode:feeMode,fee_amount,fee_note,max_installments:maxInstall,signup_mode:signupMode,waitlist_on:waitlistOn,cancel_needs_review:cancelNeedsReview,unlisted,hide_sessions:hideSessions,single_session_pick:singleSessionPick,online_url:onlineUrl,online_welcome:data.online_welcome?.trim()||null,online_meeting_id:data.online_meeting_id?.trim()||null,online_passcode:data.online_passcode?.trim()||null,done_message:cleanDoneMessage(data.done_message),checkin_enabled:checkinEnabled,checkin_opens_at:checkinOpensAt,checkin_closes_at:checkinClosesAt,checkin_audience_tags:checkinAudience,status:data.status,kind:data.kind==="course"?"course":"event"};
  if(feeMode==="plans"&&!readPlansEditor().length) return toast("多種費用方案：請至少新增一個方案，或改回單一費用／免費");
  // 活動 DM／須知圖片（第1區C，最多 8 張）：保留沒被勾「移除」的舊圖，加上新上傳的，取前 8 張；第一張當主圖（image_url）。
  const prevImages=eventImages(before||{});
  const removedUrls=[...document.querySelectorAll("#eventForm [name=remove_image]:checked")].map(x=>x.value);
  let images=prevImages.filter(u=>!removedUrls.includes(u));
  const keepMustRead=[...document.querySelectorAll("#eventForm [name=must_read_image]:checked")].map(x=>x.value);
  const newFiles=eventNewImgs.map(x=>x.file); // 用暫存清單（累加＋排序後的順序），不再讀瀏覽器檔案框
  const newMustReadIdx=new Set(eventNewImgs.map((x,i)=>x.mr?i:-1).filter(i=>i>=0));
  const newMustRead=[];
  for(let i=0;i<newFiles.length;i++){ if(images.length>=8) break; const up=await uploadCampaignImage(newFiles[i],"event-images"); if(up.error) return toast(up.error); images.push(up.url); if(newMustReadIdx.has(i)) newMustRead.push(up.url); }
  images=images.slice(0,8);
  const mustRead=[...keepMustRead,...newMustRead].filter(u=>images.includes(u));
  const prevMustRead=mustReadUrls(before||{});
  if(JSON.stringify(images)!==JSON.stringify(prevImages)){ shared.image_urls=images; shared.image_url=images[0]||null; }
  if(JSON.stringify(mustRead)!==JSON.stringify(prevMustRead)){ shared.must_read_urls=mustRead; }
  if($("#questionRows")){
    const form=readFormEditor(), prev=cleanForm(before?.form||{});
    if(document.querySelectorAll("#questionRows .question-row").length>form.questions.length) return toast("有題目沒填題目文字，或單選／多選沒有選項；請補上或刪除那一題");
    const whenRows=[...document.querySelectorAll("#questionRows [data-q=when_on]:checked")].length;
    if(whenRows>form.questions.filter(q=>q.when).length) return toast("「只有上一題選到這個選項時才問」：上一題要是單選或是／否、誰要回答要相同，而且選項文字要完全一樣");
    if(JSON.stringify(form)!==JSON.stringify(prev)) shared.form=form;
  }
  const K=KIND_LABELS[shared.kind];
  const rows=[...document.querySelectorAll("#sessionRows .session-row")].map(r=>{const val=n=>r.querySelector(`[name=${n}]`).value;return {id:r.dataset.id||null,session_name:val("s_name").trim(),starts_at:iso(val("s_start")),ends_at:iso(val("s_end")),capacity:val("s_capacity").trim()===""?null:Number(val("s_capacity"))};});
  for(const [i,r] of rows.entries()){
    const which=rows.length>1?`第 ${i+1} 場（${r.session_name||fmtDate(r.starts_at)}）`:"";
    // 四欄選填：只在都有填時才檢查前後順序
    if(shared.registration_deadline&&r.starts_at&&new Date(shared.registration_deadline)>new Date(r.starts_at))return toast(`報名截止不能晚於${which||""}開始時間`);
    if(r.ends_at&&r.starts_at&&new Date(r.ends_at)<=new Date(r.starts_at))return toast(`${which}結束時間要晚於開始時間`);
  }
  // 自訂報名連結代稱：只在單場活動用（多場次共用一張 QR，同 series 多列會撞唯一限制，一律清掉）
  const slugRaw=rows.length<=1?normalizeSlug(data.share_slug):"";
  const slugTaken=state.events.filter(e=>e.id!==data.event_id&&e.share_slug).map(e=>e.share_slug);
  const slugErr=shareSlugError(slugRaw,{taken:slugTaken});
  if(slugErr) return toast("自訂連結代稱："+slugErr);
  shared.share_slug=slugRaw||null;
  // 兩場以上用同一個 series_id 綁成一個活動；剩一場就解除綁定，和一般活動一樣
  const current=state.events.find(e=>e.id===data.event_id);
  const series_id=rows.length>1?(seriesOf(state.events,current||{}).find(e=>e.series_id)?.series_id||crypto.randomUUID()):null;
  const removed=(data.removed_sessions||"").split(",").filter(Boolean);
  // 多費用方案：讀出方案列（存完活動、拿到場次 id 後再寫 fee_plans）
  const planRows=feeMode==="plans"?readPlansEditor():[];
  const savedIds=[];
  if(live){
    for(const id of removed){ const {error}=await supabase.rpc("admin_delete_event",{p_event_id:id,p_confirm_title:null}); if(error)return toast("移除場次失敗："+error.message); }
    for(const r of rows){
      const fields={...shared,session_name:r.session_name,starts_at:r.starts_at,ends_at:r.ends_at,capacity:r.capacity,series_id};
      if(r.id){ const {error}=await supabase.from("events").update(fields).eq("id",r.id); if(error){ await loadLiveData(); return toast("儲存失敗："+error.message); } savedIds.push(r.id); }
      else { const {data:ins,error}=await supabase.from("events").insert(fields).select("id").single(); if(error){ await loadLiveData(); return toast("儲存失敗："+error.message); } savedIds.push(ins.id); }
    }
    const err=await syncFeePlans({live:true,feeMode,group_id:series_id||savedIds[0],org_id,planRows});
    if(err) return toast(err);
    await loadLiveData();
  } else {
    state.events=state.events.filter(e=>!removed.includes(e.id));
    for(const r of rows){
      const fields={...shared,session_name:r.session_name,starts_at:r.starts_at,ends_at:r.ends_at,capacity:r.capacity,series_id};
      if(r.id){ Object.assign(state.events.find(e=>e.id===r.id),fields); savedIds.push(r.id); }
      else { const nid=crypto.randomUUID(); state.events.push({id:nid,...fields,registration_count:0}); savedIds.push(nid); }
    }
    await syncFeePlans({live:false,feeMode,group_id:series_id||savedIds[0],org_id,planRows});
  }
  audit(`${data.event_id?"編輯":"建立"}${K}`,shared.title+(rows.length>1?`（${rows.length} 場）`:"")); persist(); closeModal();
  // 在編輯表單把類型改成另一類時，跳到那一類的管理頁，才看得到剛存的這筆
  const home=KIND_ROUTES[shared.kind]; if(["events","courses"].includes(route())&&route()!==home) location.hash=home; else render();
  toast(`${K}已${data.event_id?"更新":"建立"}`);
  } finally { savingEvent=false; if(saveBtn){ saveBtn.disabled=false; if(saveBtn.dataset.saveLabel!=null) saveBtn.textContent=saveBtn.dataset.saveLabel; } }
}
// 把方案編輯區的結果寫回 fee_plans：非 plans 模式＝清掉這組的方案；plans 模式＝新增/更新/刪除。
// 回傳錯誤字串（live 寫入失敗）或 undefined。
async function syncFeePlans({live:isLive,feeMode,group_id,org_id,planRows}){
  if(!group_id) return;
  const existing=(state.fee_plans||[]).filter(p=>p.group_id===group_id);
  const keep=new Set(planRows.map(p=>p.id).filter(Boolean));
  if(isLive){
    for(const ex of existing){ if(!keep.has(ex.id)){ const {error}=await supabase.from("fee_plans").delete().eq("id",ex.id); if(error) return "費用方案刪除失敗："+error.message; } }
    if(feeMode==="plans"){
      for(const [i,p] of planRows.entries()){
        const fields={group_id,org_id,name:p.name,amount:p.amount,eligibility:p.eligibility,quota:p.quota,session_ids:p.session_ids,opens_at:p.opens_at,closes_at:p.closes_at,sort_order:i+1,is_active:true};
        const {error}=p.id?await supabase.from("fee_plans").update(fields).eq("id",p.id):await supabase.from("fee_plans").insert(fields);
        if(error) return "費用方案儲存失敗："+error.message;
      }
    }
    return;
  }
  // demo：整組重寫
  state.fee_plans=(state.fee_plans||[]).filter(p=>p.group_id!==group_id);
  if(feeMode==="plans") planRows.forEach((p,i)=>state.fee_plans.push({id:p.id||crypto.randomUUID(),group_id,org_id,name:p.name,amount:p.amount,eligibility:p.eligibility,quota:p.quota,session_ids:p.session_ids,opens_at:p.opens_at,closes_at:p.closes_at,sort_order:i+1,is_active:true}));
}

// ───── Excel／CSV 匯入（總管理）─────
let importState=null;
const XLSX_URL="https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js";
function loadScript(src){ return new Promise((ok,fail)=>{ if(window.XLSX)return ok(); const el=document.createElement("script"); el.src=src; el.onload=ok; el.onerror=()=>fail(new Error("無法載入 Excel 讀取元件，請改存成 CSV 再匯入")); document.head.appendChild(el); }); }
function parseCsv(text){
  const rows=[]; let row=[], cell="", quoted=false;
  for(let i=0;i<text.length;i++){ const ch=text[i];
    if(quoted){ if(ch==='"'&&text[i+1]==='"'){cell+='"';i++;} else if(ch==='"')quoted=false; else cell+=ch; }
    else if(ch==='"')quoted=true; else if(ch===","){row.push(cell);cell="";} else if(ch==="\n"){row.push(cell);rows.push(row);row=[];cell="";} else if(ch!=="\r")cell+=ch; }
  if(cell||row.length){row.push(cell);rows.push(row);}
  return rows.filter(r=>r.some(c=>String(c).trim()!==""));
}
async function readImportFile(file){
  if(!file)return;
  try{
    let rows;
    if(/\.csv$/i.test(file.name)) rows=parseCsv((await file.text()).replace(/^\ufeff/,""));
    else { await loadScript(XLSX_URL); const book=window.XLSX.read(await file.arrayBuffer(),{type:"array"}); rows=window.XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]],{header:1,raw:true,defval:""}).filter(r=>r.some(c=>String(c).trim()!=="")); }
    if(rows.length<2)return toast("檔案裡沒有資料列（第一列要是欄位名稱）");
    if(rows.length>1001)return toast("一次最多匯入 1000 筆，請分檔");
    const headers=rows[0].map(h=>String(h).trim());
    const feeGuess=headers.findIndex(h=>/費用方案|繳費方案|方案/.test(String(h)));
    importState={fileName:file.name,headers,rows:rows.slice(1),map:guessColumns(headers,rows.slice(1)),result:null,eventId:"",fmap:{extra:{},answers:{}},feeCol:feeGuess<0?undefined:feeGuess};
    render();
  }catch(error){ toast(error.message); }
}
function preparedRows(){
  const seen=new Set();
  const ev=importEvent();
  return importState.rows.map((raw,i)=>{
    const p={line:i+2,...prepareImportRow(raw,importState.map,{regions:state.regions,existing:state.contacts,seen})};
    p.fileDup=p.warnings.includes("檔案內重複");
    if(ev&&p.status!=="error"){ const a=prepareImportAnswers(raw,importState.fmap,ev.form||{}); p.answers=a.answers; p.extra=a.extra; p.warnings.push(...a.warnings); }
    // 費用方案（只 plans 模式）：用填的方案名稱對應，帶出 id／名稱／應繳金額；對不到就提醒
    if(ev&&feeModeOf(ev)==="plans"&&importState.feeCol!=null&&p.status!=="error"){
      const cell=String(raw[importState.feeCol]??"").trim();
      if(cell){ const plan=matchFeePlan(cell,plansForEvent(state.fee_plans,ev));
        if(plan){ p.fee_plan_id=plan.id; p.fee_plan_name=plan.name; p.amount=plan.amount; }
        else p.warnings.push(`費用方案對不到：「${cell}」`); }
    }
    return p;
  });
}
const importEvent=()=>importState?.eventId?state.events.find(e=>e.id===importState.eventId):null;
// 選填：匯入的人同時報名到某場活動（例如 Google 表單收的清明報名），連問卷答案、緊急聯絡人一起進來
function importEventCard(){
  const list=[...state.events].filter(e=>e.status!=="archived").sort((a,b)=>String(b.starts_at).localeCompare(String(a.starts_at)));
  const ev=importEvent(), form=cleanForm(ev?.form||{});
  const opts=sel=>`<option value="">（不匯入）</option>${importState.headers.map((h,i)=>`<option value="${i}" ${sel===i?"selected":""}>${escapeHtml(h||`第 ${i+1} 欄`)}</option>`).join("")}`;
  const extra=ev&&form.emergency!==false?IMPORT_EXTRA_FIELDS.map(([key,label])=>`<div class="field"><label>${label}</label><select data-fmap="extra:${key}">${opts(importState.fmap.extra[key])}</select></div>`).join(""):"";
  const qs=ev?form.questions.map(q=>`<div class="field"><label>${escapeHtml(q.label.slice(0,30))}</label><select data-fmap="answers:${escapeHtml(q.id)}">${opts(importState.fmap.answers[q.id])}</select></div>`).join(""):"";
  // 多費用方案活動：可對應 Excel 的「費用方案」欄；填方案名稱自動對應、帶出應繳金額
  const plansMode=ev&&feeModeOf(ev)==="plans";
  const feeField=plansMode?`<div class="field"><label>費用方案</label><select id="importFeeCol">${opts(importState.feeCol)}</select><p class="muted" style="margin:4px 0 0">Excel 填方案名稱（例「方案二：金運亨通」），系統自動對應、帶出應繳金額；對不到會留空並在預覽提醒。</p></div>`:"";
  return `<article class="card" style="margin-top:16px"><h2>（選填）同時報名到活動</h2><p class="muted">Google 表單收的報名：選一場活動，匯入的每個人都會報名這場，答案也一起存。重複匯入同一份檔案不會多出報名。</p>
    <div class="field"><label>報名到</label><select id="importEvent"><option value="">不報名，只匯入會員</option>${list.map(e=>`<option value="${e.id}" ${importState.eventId===e.id?"selected":""}>${escapeHtml(eventLabel(e))}</option>`).join("")}</select></div>
    ${ev?`${feeField||qs||extra?`<div class="form-grid map-grid" style="margin-top:12px">${feeField}${extra}${qs}</div>`:`<p class="muted">這場活動沒有設定問卷，只會建立報名。</p>`}`:""}</article>`;
}
function importPage(){
  if(!canOpen("import"))return `${pageHead("匯入名冊","你沒有匯入名冊的權限。")}`;
  ensureStudentAccounts();
  const head=pageHead("匯入會員名冊","從 Excel 或 CSV 一次建立舊會員；姓名＋手機與現有會員相同的會自動略過。",`<button class="secondary" data-action="import-template">下載範本</button>`);
  if(!importState) return `${head}<article class="card"><h2>1. 選擇檔案</h2><p class="muted">第一列要是欄位名稱，例如：姓名、手機、性別、出生年月日、區域、地址、Email、身分證、備註。欄位順序不拘，系統會自動辨認。</p><input type="file" id="importFile" accept=".xlsx,.xls,.csv"><p class="muted">資料只在你的瀏覽器裡整理，按下「確認匯入」之前不會寫入系統。</p></article>`;
  if(importState.result){ const r=importState.result; return `${head}<article class="card result-card ok"><div class="result-icon" aria-hidden="true">✓</div><h1>匯入完成</h1><p>新增 <strong>${r.created}</strong> 位・補資料 <strong>${r.updated||0}</strong> 位・略過 <strong>${r.skipped}</strong> 位（已存在或重複）・失敗 <strong>${r.errors.length}</strong> 列</p>${r.event?`<p>報名到「${escapeHtml(r.event)}」：新報名 <strong>${r.registered}</strong> 位・更新答案 <strong>${r.regUpdated}</strong> 位</p>`:""}${r.logins?`<p>手機登入：建立 <strong>${r.logins.created}</strong> 位・略過 <strong>${r.logins.skipped.length}</strong> 位（已有帳號或沒生日）。密碼用生日（西元8碼，例：19581102）。</p>`:""}<div class="actions" style="justify-content:center">${r.errors.length?`<button class="secondary" data-action="import-errors">下載失敗清單</button>`:""}<a class="button" href="#contacts">看會員資料</a><button class="secondary" data-action="import-reset">再匯入一個檔案</button></div></article>`; }
  const prepared=preparedRows(); const count=k=>prepared.filter(p=>p.status===k).length;
  const opts=sel=>`<option value="">（不匯入）</option>${importState.headers.map((h,i)=>`<option value="${i}" ${sel===i?"selected":""}>${escapeHtml(h||`第 ${i+1} 欄`)}</option>`).join("")}`;
  const mapping=IMPORT_FIELDS.map(([key,label])=>`<div class="field"><label>${label}${key==="name"?" *":""}</label><select data-map-field="${key}">${opts(importState.map[key])}</select></div>`).join("");
  const badge={new:"<span class='pill'>新增</span>",update:"<span class='pill'>補資料</span>",duplicate:"<span class='pill off'>略過</span>",error:"<span class='pill warn'>錯誤</span>"};
  const preview=prepared.slice(0,100).map(p=>`<tr><td>${p.line}</td><td>${badge[p.status]}</td><td>${escapeHtml(p.row.name)}</td><td>${escapeHtml(p.row.phone||"")}</td><td>${escapeHtml(p.row.gender||"")}</td><td>${escapeHtml(p.row.birth_date||"")}</td><td>${escapeHtml(p.row.region_id?regionName(p.row.region_id):"未分區")}</td><td>${p.row.national_id?"有":""}</td><td>${p.row.line_user_id?"已綁":""}</td><td>${p.row.tags.length||""}</td>${importEvent()?`<td>${p.answers?Object.keys(p.answers).length+" 題":""}${p.extra?.emergency_name?"＋緊急聯絡人":""}${p.fee_plan_name?"＋"+escapeHtml(p.fee_plan_name):""}</td>`:""}<td class="muted">${escapeHtml([...p.errors,...p.warnings].join("；"))}</td></tr>`).join("");
  return `${head}<article class="card"><h2>2. 確認欄位對應</h2><p class="muted">檔案：${escapeHtml(importState.fileName)}・共 ${prepared.length} 列</p><div class="form-grid map-grid">${mapping}</div></article>${importEventCard()}
    <article class="card" style="margin-top:16px"><h2>3. 預覽</h2>${importEvent()?`<div class="kpi-line"><span>報名到「${escapeHtml(importEvent().title)}」</span><strong>${prepared.filter(p=>p.status!=="error"&&!p.fileDup).length} 人</strong></div>`:""}<div class="kpi-line"><span>會新增</span><strong>${count("new")}</strong></div><div class="kpi-line"><span>已存在、補上空白欄位與新標籤（不覆蓋）</span><strong>${count("update")}</strong></div><div class="kpi-line"><span>會略過（已存在且不需補／檔案內重複）</span><strong>${count("duplicate")}</strong></div><div class="kpi-line"><span>有錯誤、不會匯入</span><strong>${count("error")}</strong></div>
    ${importState.map.name===undefined?`<div class="notice">請先指定哪一欄是「姓名」。</div>`:""}
    <div class="table-wrap" style="margin-top:12px"><table><thead><tr><th>列</th><th>結果</th><th>姓名</th><th>手機</th><th>性別</th><th>生日</th><th>區域</th><th>身分證</th><th>LINE</th><th>標籤</th>${importEvent()?"<th>答案</th>":""}<th>說明</th></tr></thead><tbody>${preview}</tbody></table></div>${prepared.length>100?`<p class="muted">只顯示前 100 列，匯入時會處理全部。</p>`:""}
    ${isAdmin()?`<label class="field" style="display:flex;gap:8px;align-items:flex-start;margin:12px 0 0"><input type="checkbox" id="importMakeLogin"><span>同時幫有手機＋生日的人建立「手機登入」，預設密碼用生日（西元8碼，例：19581102）。已有帳號、沒生日的會略過。</span></label>`:""}
    <div class="actions" style="margin-top:14px"><button data-action="import-run" ${!(count("new")+count("update")+(importEvent()?count("duplicate"):0))||importState.map.name===undefined?"disabled":""}>確認匯入（新增 ${count("new")}、補資料 ${count("update")}${importEvent()?`、報名 ${prepared.filter(p=>p.status!=="error"&&!p.fileDup).length}`:""}）</button><button class="secondary" data-action="import-reset">換一個檔案</button></div></article>`;
}
async function runImport(){
  if(!canOpen("import")||!importState)return;
  const prepared=preparedRows(); const todo=prepared.filter(p=>p.status==="new"||p.status==="update");
  const makeLogin=$("#importMakeLogin")?.checked;  // 先記下勾選，之後畫面會重繪
  const btn=$("[data-action='import-run']"); if(btn){btn.disabled=true;btn.textContent="匯入中…";}
  const result={created:0,updated:0,skipped:prepared.filter(p=>p.status==="duplicate").length,errors:prepared.filter(p=>p.status==="error").map(p=>({row:p.line,error:p.errors.join("；"),name:p.row.name}))};
  if(live){
    for(let i=0;i<todo.length;i+=200){
      const chunk=todo.slice(i,i+200).map(p=>({...p.row,_row:p.line}));
      const {data,error}=await supabase.rpc("admin_import_contacts",{p_rows:chunk});
      if(error){ result.errors.push(...chunk.map(c=>({row:c._row,error:"上傳失敗："+error.message,name:c.name}))); continue; }
      result.created+=data.created; result.updated+=data.updated||0; result.skipped+=data.skipped; result.errors.push(...data.errors.map(e=>isPhoneDup(e.error)?{...e,error:"手機已是其他會員"}:e));
    }
    const ev=importEvent();
    if(ev){
      const regRows=prepared.filter(p=>p.status!=="error"&&!p.fileDup).map(p=>({name:p.row.name,phone:p.row.phone||"",line_user_id:p.row.line_user_id||"",answers:p.answers||{},fee_plan_id:p.fee_plan_id||"",...(p.extra||{}),_row:p.line}));
      Object.assign(result,{event:ev.title,registered:0,regUpdated:0});
      for(let i=0;i<regRows.length;i+=200){
        const chunk=regRows.slice(i,i+200);
        const {data,error}=await supabase.rpc("admin_import_registrations",{p_event_id:ev.id,p_rows:chunk});
        if(error){ result.errors.push(...chunk.map(c=>({row:c._row,error:"報名上傳失敗："+error.message,name:c.name}))); continue; }
        result.registered+=data.registered; result.regUpdated+=data.updated; result.errors.push(...data.errors.map(e=>({...e,error:"報名："+e.error})));
      }
    }
    await loadLiveData();
  } else {
    for(const p of todo){
      const ex=p.status==="update"&&state.contacts.find(c=>c.id===p.row.existing_id);
      if(ex){ for(const k of ["phone","gender","birth_date","region_id","residence_city","address","email","national_id","line_user_id"]) if(!ex[k]&&p.row[k]) ex[k]=p.row[k]; ex.tags=[...new Set([...(ex.tags||[]),...p.row.tags])]; if(ex.line_user_id&&ex.line_status==="unknown") ex.line_status="active"; result.updated++; continue; }
      const {existing_id,...row}=p.row; state.contacts.push({id:crypto.randomUUID(),member_no:nextMemberNo(),display_name:"",...row,line_status:row.line_user_id?"active":"unknown",marketing_consent:false,last_interaction_at:new Date().toISOString(),created_at:new Date().toISOString()}); result.created++;
    }
    const ev=importEvent();
    if(ev){ Object.assign(result,{event:ev.title,registered:0,regUpdated:0}); for(const p of prepared.filter(p=>p.status!=="error"&&!p.fileDup)) demoImportRegistration(ev,p,result); ev.registration_count=state.registrations.filter(r=>r.event_id===ev.id&&!r.cancelled_at).length; }
  }
  if(makeLogin&&isAdmin()){
    const phones=prepared.filter(p=>p.status!=="error"&&p.row.phone&&p.row.birth_date).map(p=>p.row.phone);
    if(phones.length){ const lg=await bulkCreatePhoneLogins(phones); if(!lg.error){ result.logins=lg; audit("批次建立學員手機登入",`匯入時建立 ${lg.created}、略過 ${lg.skipped.length}`); } }
  }
  importState.result=result; audit("匯入會員名冊",`${importState.fileName}：新增 ${result.created}、補資料 ${result.updated}、略過 ${result.skipped}、失敗 ${result.errors.length}${result.event?`；報名「${result.event}」新增 ${result.registered}、更新 ${result.regUpdated}`:""}`); persist(); render();
}
// 展示版：規則同資料庫 admin_import_registrations
function demoImportRegistration(ev,p,result){
  const c=(p.row.line_user_id&&state.contacts.find(x=>x.line_user_id===p.row.line_user_id))||state.contacts.find(x=>!x.anonymized_at&&String(x.name||"").replace(/\s/g,"")===p.row.name&&(x.phone||null)===(p.row.phone||null));
  if(!c) return result.errors.push({row:p.line,name:p.row.name,error:"報名：找不到這位會員"});
  const reg=state.registrations.find(r=>r.event_id===ev.id&&r.contact_id===c.id), answers=p.answers||{};
  const plans=feeModeOf(ev)==="plans"&&p.fee_plan_id;
  if(!reg){ const r={id:crypto.randomUUID(),event_id:ev.id,contact_id:c.id,attendance_status:"registered",payment_status:"pending",source:"import",registered_at:new Date().toISOString(),cancelled_at:null,answers}; state.registrations.push(r);
    if(plans) Object.assign(r,{amount:p.amount,fee_plan_id:p.fee_plan_id,fee_plan_name:p.fee_plan_name}); else registerFeeDemo(r); result.registered++; }
  else if(reg.source==="import"&&(JSON.stringify(reg.answers||{})!==JSON.stringify(answers)||(plans&&reg.fee_plan_id!==p.fee_plan_id))){ reg.answers=answers; if(plans) Object.assign(reg,{amount:p.amount,fee_plan_id:p.fee_plan_id,fee_plan_name:p.fee_plan_name}); result.regUpdated++; }
  if(p.extra?.emergency_name&&!c.emergency_name) Object.assign(c,{emergency_name:p.extra.emergency_name,emergency_relation:p.extra.emergency_relation||null,emergency_phone:p.extra.emergency_phone||null});
}
function downloadImportErrors(){
  const errors=importState?.result?.errors||[];
  download("匯入失敗清單.csv",rowsToCsv(errors,[["檔案列號","row"],["姓名","name"],["原因","error"]]),"text/csv;charset=utf-8");
}

// ───── 贊助紀錄（只有總管理）─────
// 贊助紀錄的會員：會員刪除後紀錄保留，改用當時記下的姓名與會員編號
function sponsorLabel(s){ return s.contact_id&&state.contacts.some(c=>c.id===s.contact_id)?contactLabel(s.contact_id):s.contact_name?`${s.contact_name}（${s.member_no||"—"}・已刪除會員）`:"已移除的會員"; }
function contactLabel(id){ const c=state.contacts.find(x=>x.id===id); return c?`${c.name}（${regionName(c.region_id)}）`:"已移除的會員"; }
function sponsorBlock(contactId){
  const list=(state.sponsorships||[]).filter(s=>s.contact_id===contactId);
  return `<h3>贊助紀錄 <small class="muted">（只有總管理看得到）</small></h3>${list.length?`<ul class="plain">${list.map(s=>`<li>${escapeHtml(s.item)}・NT$${Number(s.amount).toLocaleString()}・${s.paid?`已收${s.paid_at?`（${s.paid_at}）`:""}`:"未收"}</li>`).join("")}</ul>`:`<p class="muted">尚無紀錄</p>`}<button class="secondary" data-action="new-sponsor" data-contact="${contactId}">＋ 新增贊助</button>`;
}
function sponsors(){
  if(!canManageMoney(viewer()))return pageHead("贊助紀錄","只有總管理與會計可以查看。");
  if(live&&!heavyLoaded) return `${pageHead("贊助紀錄","")}<div class="empty">資料載入中…</div>`;
  const q=query(); const item=q.get("item")||""; const paid=q.get("paid")||"";
  const all=state.sponsorships||[]; const items=[...new Set(all.map(s=>s.item))].sort((a,b)=>b.localeCompare(a,"zh-Hant"));
  const list=all.filter(s=>(!item||s.item===item)&&(!paid||String(s.paid)===paid));
  // 目前明細（依篩選）的合計：應收、已收、未收
  const sum=sponsorshipSummary(list.map(s=>({...s,item:"_"})))[0]||{count:0,total:0,paid:0,paidCount:0};
  const money=n=>`NT$${n.toLocaleString()}`;
  const totals=sponsorshipSummary(all).reduce((t,x)=>({count:t.count+x.count,total:t.total+x.total,paid:t.paid+x.paid,paidCount:t.paidCount+x.paidCount}),{count:0,total:0,paid:0,paidCount:0});
  const summary=sponsorshipSummary(all).map(s=>`<tr><td>${escapeHtml(s.item)}</td><td>${s.count}</td><td>NT$${s.total.toLocaleString()}</td><td>NT$${s.paid.toLocaleString()}（${s.paidCount} 筆）</td><td>NT$${(s.total-s.paid).toLocaleString()}</td></tr>`).join("");
  return `${pageHead("贊助紀錄","與金錢有關的資料只有總管理與會計看得到；活動幹部、區負責人與學員都看不到。刪除紀錄只有總管理可以。",`<button data-action="new-sponsor">＋ 新增一筆</button><button class="secondary" data-action="batch-sponsor">批次建立</button><button class="secondary" data-action="export-sponsors">匯出 CSV</button>`)}
    <h2>各項目統計</h2><div class="table-wrap"><table><thead><tr><th>項目</th><th>筆數</th><th>應收</th><th>已收</th><th>未收</th></tr></thead><tbody>${summary||`<tr><td colspan="5" class="empty">尚無資料</td></tr>`}</tbody>${all.length?`<tfoot><tr class="total-row"><td>合計</td><td>${totals.count}</td><td>${money(totals.total)}</td><td>${money(totals.paid)}（${totals.paidCount} 筆）</td><td>${money(totals.total-totals.paid)}</td></tr></tfoot>`:""}</table></div>
    <h2 style="margin-top:22px">明細</h2><div class="toolbar"><select id="sponsorItemFilter"><option value="">全部項目</option>${items.map(i=>`<option ${i===item?"selected":""}>${escapeHtml(i)}</option>`).join("")}</select><select id="sponsorPaidFilter"><option value="">已收＋未收</option><option value="true" ${paid==="true"?"selected":""}>已收</option><option value="false" ${paid==="false"?"selected":""}>未收</option></select></div>
    <div class="sum-bar"><span>${item?escapeHtml(item):"全部項目"}${paid==="true"?"・只看已收":paid==="false"?"・只看未收":""}</span><span>${sum.count} 筆</span><span>應收 <strong>${money(sum.total)}</strong></span><span>已收 <strong>${money(sum.paid)}</strong></span><span>未收 <strong>${money(sum.total-sum.paid)}</strong></span></div>
    <div class="table-wrap" style="margin-top:12px"><table><thead><tr><th>會員</th><th>項目</th><th>金額</th><th>狀態</th><th>感謝狀／收據編號</th><th>備註</th><th></th></tr></thead><tbody>${list.map(s=>`<tr><td>${escapeHtml(sponsorLabel(s))}</td><td>${escapeHtml(s.item)}</td><td>NT$${Number(s.amount).toLocaleString()}</td><td>${s.paid?`<span class="pill">已收</span> <small>${escapeHtml(s.paid_at||"")}</small>`:`<span class="pill warn">未收</span>`}</td><td>${escapeHtml(s.receipt_no||"")}</td><td>${escapeHtml(s.note||"")}</td><td>${s.registration_id?`<small class="muted">活動報名費・到活動名單的「繳費」修改</small>`:`<div class="row-actions">${s.paid?"":`<button data-action="mark-paid" data-id="${s.id}">標記已收</button>`}<button class="secondary" data-action="edit-sponsor" data-id="${s.id}">修改</button>${isAdmin()?`<button class="danger" data-action="delete-sponsor" data-id="${s.id}">刪除</button>`:""}</div>`}</td></tr>`).join("")||`<tr><td colspan="7" class="empty">沒有符合的紀錄</td></tr>`}</tbody>${list.length?`<tfoot><tr class="total-row"><td>合計（${sum.count} 筆）</td><td>${item?escapeHtml(item):"全部項目"}</td><td>應收 ${money(sum.total)}</td><td colspan="4">已收 ${money(sum.paid)}（${sum.paidCount} 筆）・未收 ${money(sum.total-sum.paid)}（${sum.count-sum.paidCount} 筆）</td></tr></tfoot>`:""}</table></div>`;
}
// 會員欄位：直接打姓名、會員編號或手機末三碼，下拉清單會篩出符合的人（志工不用在長清單裡找）
const memberLabel=c=>`${c.member_no||""} ${c.name}・${regionName(c.region_id)}・${String(c.phone||"").slice(-3)}`.trim();
function memberPicker(selected){
  const list=state.contacts.filter(c=>!c.anonymized_at).sort((a,b)=>a.name.localeCompare(b.name,"zh-Hant"));
  const cur=list.find(c=>c.id===selected);
  return `<div class="field full"><label>會員 *（輸入姓名、會員編號或手機末三碼）</label><input name="member_query" list="memberList" autocomplete="off" required placeholder="例如：王小美、T0001、678" value="${cur?escapeHtml(memberLabel(cur)):""}"><datalist id="memberList">${list.map(c=>`<option value="${escapeHtml(memberLabel(c))}">`).join("")}</datalist><small class="muted" id="memberPicked">${cur?`已選：${escapeHtml(contactLabel(cur.id))}`:"從下拉清單點選一位"}</small></div>`;
}
// 打的字對到哪一位：完整選項文字優先，其次是唯一符合的姓名、會員編號或手機末三碼
function pickMember(q){
  const text=String(q||"").trim(); if(!text) return null;
  const list=state.contacts.filter(c=>!c.anonymized_at);
  const exact=list.find(c=>memberLabel(c)===text); if(exact) return exact;
  const hits=list.filter(c=>c.name===text||(c.member_no||"").toUpperCase()===text.toUpperCase()||(text.length>=3&&String(c.phone||"").endsWith(text)));
  return hits.length===1?hits[0]:null;
}
function itemDatalist(){ return `<datalist id="sponsorItems">${[...new Set((state.sponsorships||[]).map(s=>s.item))].map(i=>`<option value="${escapeHtml(i)}">`).join("")}</datalist>`; }
function sponsorForm(contactId,editId){
  if(!canManageMoney(viewer()))return;
  const e=editId?(state.sponsorships||[]).find(x=>x.id===editId):null;
  modal(`<h2>${e?"修改":"新增"}贊助紀錄</h2><form id="sponsorForm">${e?`<input type="hidden" name="sponsor_id" value="${e.id}">`:""}<div class="form-grid">
    ${e&&!e.contact_id?`<div class="field full"><label>會員</label><p>${escapeHtml(sponsorLabel(e))}</p></div>`:memberPicker(e?e.contact_id:contactId)}
    <div class="field"><label>項目 *</label><input name="item" required maxlength="60" list="sponsorItems" placeholder="例如：2026 清明" value="${escapeHtml(e?.item||"")}">${itemDatalist()}</div>
    <div class="field"><label>金額（元）*</label><input name="amount" type="number" min="0" max="10000000" required value="${e?e.amount:200}"></div>
    <div class="field"><label>收款狀態</label><label class="check-line"><input type="checkbox" name="paid" ${e?.paid?"checked":""}> 已收款</label></div>
    <div class="field"><label>收款日期</label><input name="paid_at" type="date" value="${escapeHtml(e?.paid_at||"")}"></div>
    <div class="field full"><label>感謝狀／收據編號</label><input name="receipt_no" maxlength="40" autocomplete="off" value="${escapeHtml(e?.receipt_no||"")}"></div>
    <div class="field full"><label>備註</label><input name="note" maxlength="500" value="${escapeHtml(e?.note||"")}"></div>
    <button class="field full">儲存</button></div></form>`);
}
function batchSponsorForm(){
  if(!canManageMoney(viewer()))return;
  modal(`<h2>批次建立贊助紀錄</h2><p class="muted">例如每年清明，替指定區域的每位會員各建一筆「未收」，收到款後再逐筆標記已收。已經有同一項目的會員會略過。</p><form id="batchSponsorForm"><div class="form-grid">
    <div class="field"><label>項目 *</label><input name="item" required maxlength="60" list="sponsorItems" placeholder="例如：2026 清明">${itemDatalist()}</div>
    <div class="field"><label>每人金額（元）*</label><input name="amount" type="number" min="0" max="10000000" required value="200"></div>
    <div class="field full"><label>對象</label><select name="region_id"><option value="">全部會員</option>${regionOptions(null)}</select></div>
    <button class="field full">建立</button></div></form>`);
}
async function insertSponsorships(rows){
  if(live){ const {error}=await supabase.from("sponsorships").insert(rows); if(error){ toast("儲存失敗："+error.message); return false; } const {data}=await supabase.from("sponsorships").select("*").order("created_at",{ascending:false}); state.sponsorships=data||[]; }
  else { state.sponsorships=state.sponsorships||[]; state.sponsorships.push(...rows.map(r=>({id:crypto.randomUUID(),...r}))); }
  return true;
}
async function saveSponsor(data){
  const editing=data.sponsor_id?(state.sponsorships||[]).find(x=>x.id===data.sponsor_id):null;
  const contactId=editing&&!editing.contact_id?null:(data.contact_id||pickMember(data.member_query)?.id);
  if(!contactId&&!(editing&&!editing.contact_id)) return toast("找不到這位會員，請從下拉清單選一位");
  if(editing){
    const patch={...(contactId?{contact_id:contactId}:{}),item:data.item.trim(),amount:Number(data.amount),paid:data.paid==="on",paid_at:data.paid==="on"?(data.paid_at||editing.paid_at||localToday()):null,receipt_no:(data.receipt_no||"").trim()||null,note:data.note||""};
    if(live){ const {error}=await supabase.from("sponsorships").update(patch).eq("id",editing.id); if(error) return toast("儲存失敗："+error.message); }
    Object.assign(editing,patch); audit("修改贊助紀錄",`${sponsorLabel(editing)} ${editing.item}`); persist(); closeModal(); render(); return toast("已儲存");
  }
  const row={receipt_no:(data.receipt_no||"").trim()||null,contact_id:contactId,item:data.item.trim(),amount:Number(data.amount),paid:data.paid==="on",paid_at:data.paid==="on"?(data.paid_at||localToday()):null,note:data.note||""};
  if(!(await insertSponsorships([row])))return;
  audit("新增贊助紀錄",`${contactLabel(row.contact_id)} ${row.item}`); persist(); closeModal(); render(); toast("已新增贊助紀錄");
}
async function saveBatchSponsor(data){
  const item=data.item.trim(); const has=new Set((state.sponsorships||[]).filter(s=>s.item===item).map(s=>s.contact_id));
  const targets=state.contacts.filter(c=>!c.anonymized_at&&(!data.region_id||c.region_id===data.region_id)&&!has.has(c.id));
  if(!targets.length)return toast("沒有需要建立的對象");
  if(!confirm(`將替 ${targets.length} 位會員建立「${item}」NT$${Number(data.amount)} 的未收紀錄，確定嗎？`))return;
  if(!(await insertSponsorships(targets.map(c=>({contact_id:c.id,item,amount:Number(data.amount),paid:false,paid_at:null,note:""})))))return;
  audit("批次建立贊助紀錄",`${item} × ${targets.length}`); persist(); closeModal(); location.hash=`sponsors?item=${encodeURIComponent(item)}`; render(); toast(`已建立 ${targets.length} 筆`);
}
// 標記已收：先開小視窗填收款日期與感謝狀／收據編號，按確認才改。改回未收只能從「修改」刻意取消勾選，避免誤按。
function markPaidForm(id){
  const s=(state.sponsorships||[]).find(x=>x.id===id); if(!s||!canManageMoney(viewer()))return;
  modal(`<h2>標記已收</h2><p>${escapeHtml(sponsorLabel(s))}・${escapeHtml(s.item)}・NT$${Number(s.amount||0).toLocaleString()}</p><form id="markPaidForm"><input type="hidden" name="sponsor_id" value="${s.id}"><div class="form-grid">
    <div class="field"><label>收款日期 *</label><input name="paid_at" type="date" required value="${localToday()}"></div>
    <div class="field"><label>感謝狀／收據編號</label><input name="receipt_no" maxlength="40" autocomplete="off" value="${escapeHtml(s.receipt_no||"")}"></div>
    <button class="field full">確認已收款</button></div></form>`);
}
async function togglePaid(id,{paid_at,receipt_no}={}){
  const s=(state.sponsorships||[]).find(x=>x.id===id); if(!s||!canManageMoney(viewer())||s.paid)return;
  const next={paid:true,paid_at:paid_at||localToday(),receipt_no:(receipt_no||"").trim()||s.receipt_no||null};
  if(live){ const {error}=await supabase.from("sponsorships").update(next).eq("id",id); if(error)return toast("更新失敗："+error.message); }
  Object.assign(s,next); audit("贊助標記已收",`${sponsorLabel(s)} ${s.item}`); persist(); closeModal(); render(); toast("已標記已收");
}
async function deleteSponsor(id){
  const s=(state.sponsorships||[]).find(x=>x.id===id); if(!s||!isAdmin())return;
  if(!confirm(`刪除「${sponsorLabel(s)}」的「${s.item}」NT$${Number(s.amount||0).toLocaleString()}（${s.paid?"已收":"未收"}）？刪除後無法復原。`)) return;
  if(live){ const {error}=await supabase.from("sponsorships").delete().eq("id",id); if(error)return toast("刪除失敗："+error.message); }
  state.sponsorships=state.sponsorships.filter(x=>x.id!==id); audit("刪除贊助紀錄",`${sponsorLabel(s)} ${s.item}`); persist(); render(); toast("已刪除");
}
function exportSponsors(){
  const rows=(state.sponsorships||[]).map(s=>({...s,member:sponsorLabel(s),status:s.paid?"已收":"未收"}));
  download("贊助紀錄.csv",rowsToCsv(rows,[["會員","member"],["項目","item"],["金額","amount"],["狀態","status"],["收款日期","paid_at"],["感謝狀／收據編號","receipt_no"],["備註","note"]]),"text/csv;charset=utf-8");
}

// 登入頁（2026-11-26 品牌版）：左側品牌＋使命，右側表單；手機收成單欄、表單上方顯示 LOGO。
// 全螢幕（render() 會加 body.auth-screen 把 topbar／sidebar 藏掉）。表單 id、欄位名與 forgot-password 不變。
function login(){ return `<div class="auth">
    <div class="auth-brand">
      <span class="deco d1"></span><span class="deco d2"></span>
      <div class="head"><img src="/assets/sw-ii-icon.png" alt="SW-II" width="56" height="56"><span class="name">CRM</span></div>
      <div>
        <div class="eyebrow">使命　Mission</div>
        <h2>建立一個全球性的正念生命<br><span class="hl">教育與涵養教育的網絡</span></h2>
        <p class="mission">Create a world-wide network of Mindfulness Life and Self-cultivation Education.</p>
      </div>
      <div class="foot">晁人文鼎協會</div>
    </div>
    <div class="auth-form">
      <span class="auth-cloud">${live?"已連雲端":"展示模式"}</span>
      <div class="auth-panel">
        <div class="mhead"><img src="/assets/sw-ii-icon.png" alt="SW-II" width="48" height="48"><span class="name">CRM</span></div>
        <div class="accent"></div>
        <h1>登入</h1>
        <p class="sub">工作人員與學員，請用自己的帳號登入</p>
        <form id="loginForm">
          <div class="field"><label>帳號</label><div class="actions"><label><input type="radio" name="login_type" value="email" checked> Email</label><label><input type="radio" name="login_type" value="phone"> 手機</label></div></div>
          <div class="field" data-login="email"><label>Email</label><input name="email" type="email" autocomplete="username"></div>
          <div class="full" data-login="phone" hidden>${phoneField("手機")}</div>
          <div class="field"><label>密碼</label><input type="password" name="password" required autocomplete="current-password"></div>
          <button class="btn" type="submit">登　入</button>
        </form>
        <button class="forgot" data-action="forgot-password">忘記密碼？</button>
      </div>
    </div>
  </div>`; }

async function onClick(event){
  const btn=event.target.closest("[data-action]");
  if(!btn){ if(event.target.id==="contactSearch"||event.target.id==="checkinSearch")return; return; }
  const action=btn.dataset.action;
  if(action==="tagpick-toggle"){ const box=btn.closest("[data-tagpick]"), panel=box?.querySelector("[data-tagpick-panel]"); if(panel){ document.querySelectorAll("[data-tagpick-panel]").forEach(p=>{ if(p!==panel) p.hidden=true; }); panel.hidden=!panel.hidden; } return; }
  if(action==="close-modal") return closeModal();
  if(action==="edit-profile") return profileForm();
  if(action==="consent-agree") return consentAgree(btn);
  if(action==="student-logout"){ await studentSignOut(); location.hash="#register"; return toast("已登出"); }
  if(action==="line-login-me"){ if(!lineReady()) return toast(LINE_NOT_READY); await liffReady; return lineLogin(); }
  if(action==="student-link") return studentLinkModal(btn.dataset.id);
  if(action==="bulk-phone-login") return runBulkPhoneLogins();
  if(action==="approve-application") return reviewApplication(btn.dataset.id,true);
  if(action==="reject-application") return reviewApplication(btn.dataset.id,false);
  if(action==="logout"){ await supabase?.auth.signOut(); location.hash="login"; return location.reload(); }
  if(action==="copy-weekly") return copyWeekly();
  if(action==="export-weekly") return exportWeekly();
  if(action==="edit-event"){ event.preventDefault(); return eventForm(btn.dataset.id,btn.dataset.kind); }
  if(action==="manual-print"){ const f=$("#manualFrame"); try{ f.contentWindow.focus(); f.contentWindow.print(); }catch{ window.open(f.src,"_blank","noopener"); } return; }
  if(action==="add-session") return addSessionRow();
  if(action==="img-up"||action==="img-down"){ const i=Number(btn.dataset.idx), j=action==="img-up"?i-1:i+1; if(j<0||j>=eventNewImgs.length) return; [eventNewImgs[i],eventNewImgs[j]]=[eventNewImgs[j],eventNewImgs[i]]; return renderEventImgPreview(); }
  if(action==="img-del"){ eventNewImgs.splice(Number(btn.dataset.idx),1); return renderEventImgPreview(); }
  if(action==="fee-mode") return syncFeeMode();
  if(action==="plan-pick") return updateFeeDue(btn);
  if(action==="add-plan"){ const box=$("#planRows"); box.insertAdjacentHTML("beforeend",feePlanRow({},currentSessionRows())); return box.lastElementChild.querySelector("[data-p=name]").focus(); }
  if(action==="remove-plan") return btn.closest(".plan-row").remove();
  if(action==="add-family") return addFamilyCard(btn);
  if(action==="remove-family") return removeFamilyCard(btn);
  if(action==="edit-reg-form"){ if(regMember) regMember.editing=true; return render(); }
  if(action==="cancel-edit-reg-form"){ if(regMember) regMember.editing=false; return render(); }
  if(action==="confirm-reg-edit"){ closeModal(); const f=$("#regFormMember"); if(f) submitRegFormMember(f,true); return; }
  if(action==="add-question"){ const box=$("#questionRows"); box.insertAdjacentHTML("beforeend",questionRow({},box.children.length)); refreshWhenRows(); return box.lastElementChild.querySelector("[data-q=label]").focus(); }
  if(action==="remove-question"){ btn.closest(".question-row").remove(); return refreshWhenRows(); }
  if(action==="move-question"){ const row=btn.closest(".question-row"); if(row.previousElementSibling) row.parentNode.insertBefore(row,row.previousElementSibling); return refreshWhenRows(); }
  if(action==="remove-session") return removeSessionRow(btn);
  if(action==="forgot-password") return forgotPassword();
  if(action==="redeem-link") return redeemLink(btn);
  if(action==="copy-link"){ const el=$("#linkText"); el.select(); try{ await navigator.clipboard.writeText(el.value); }catch{ document.execCommand("copy"); }
    // 新活動的分享頁每 10 分鐘左右才產生一次；還沒產生時連結照樣能報名，但 LINE 會先記住通用的預覽卡片
    if(/\/e\/[0-9a-f-]{36}\/$/i.test(el.value)){ const ready=await fetch(el.value,{method:"HEAD",cache:"no-store"}).then(r=>r.ok,()=>true); if(!ready) return toast("已複製。分享卡片還在產生，約 10～20 分鐘後再貼到 LINE，才會顯示活動名稱與 DM"); }
    toast("已複製"); return; }
  if(action==="staff-edit") return staffEditForm(btn.dataset.id);
  if(action==="assign-staff"){ event.preventDefault(); return assignStaffModal(btn.dataset.id); }
  if(action==="unassign-staff") return removeAssignment(btn.dataset.event,btn.dataset.id);
  if(action==="staff-delete") return staffDeleteForm(btn.dataset.id);
  if(action==="staff-reset"){ const s=(state.staffList||[]).find(x=>x.user_id===btn.dataset.id); const res=s?.invited_pending?await callStaff("invite",{email:s.email,display_name:s.display_name,role:s.role,region_id:s.region_id,permissions:s.permissions??null}):await callStaff("reset",{user_id:btn.dataset.id}); if(res.error&&s?.invited_pending){ const again=await callStaff("reset",{user_id:btn.dataset.id}); if(again.error) return toast(again.error); return showLinkModal("邀請連結（重新產生）",again.email,again.link); } if(res.error) return toast(res.error); return showLinkModal(s?.invited_pending?"邀請連結（重新產生）":"重設密碼連結",res.email,res.link); }
  if(action==="invite-user") return modal(`<h2>邀請工作人員</h2><p class="muted">建立後會產生一條邀請連結，請用 LINE 傳給對方；對方點開自己設定密碼。</p><form id="inviteForm"><div class="field"><label>顯示名稱（輸入會員姓名會自動帶入 Email）</label><input name="display_name" list="inviteMembers" autocomplete="off" required>${inviteMemberDatalist()}<small class="muted" id="invitePicked"></small></div><div class="field"><label>Email</label><input name="email" type="email" required></div>${accountTypeSelect("event_staff")}<div data-org-roles>${orgRoleFields([])}${platformPermBox([])}${regionScopeBox([])}</div><button style="margin-top:12px">建立並產生邀請連結</button></form>`);
  if(action==="view-contact") return viewContact(btn.dataset.id);
  if(action==="delete-contact") return deleteContactForm(btn.dataset.id);
  if(action==="delete-event"){ event.preventDefault(); return deleteEventForm(btn.dataset.id); }
  if(action==="export-one") return exportRoster([btn.dataset.id]);
  if(action==="export-insurance") return exportInsurance(btn.dataset.id);
  if(action==="reg-pay") return regPayForm(btn.dataset.id,btn.dataset.event);
  if(action==="reg-review") return regReviewForm(btn.dataset.id,btn.dataset.event,btn.dataset.status);
  if(action==="reg-review-batch") return regReviewBatch(btn.dataset.event,btn.dataset.status);
  if(action==="tag-new") return tagCreateForm();
  if(action==="tag-edit") return tagEditForm(btn.dataset.id);
  if(action==="tag-delete") return tagDeleteConfirm([btn.dataset.id]);
  if(action==="tag-bulk-delete") return tagDeleteConfirm([...tagPick]);
  if(action==="tag-delete-go") return deleteTags(JSON.parse(btn.dataset.ids));
  if(action==="tag-bulk-category") return tagBulkCategoryForm();
  if(action==="tag-pick-clear"){ tagPick.clear(); document.querySelectorAll("[data-tag-pick]").forEach(x=>x.checked=false); const all=$("#tagPickAll"); if(all) all.checked=false; return updateTagBulk(); }
  if(action==="tag-export") return exportTags();
  if(action==="tag-import") return tagImportForm();
  if(action==="tag-template") return download("標籤匯入範本.csv",toCsv([{name:"區域_桃園市",valid_days:"",category:"區域"},{name:"2026_春節小禮",valid_days:"30",category:"活動"}],[["name","name"],["valid_days","valid_days"],["category","category"]]),"text/csv;charset=utf-8");
  if(action==="tag-import-go") return runTagImport();
  if(action==="checkin-event-pick") return chooseCheckinEvent(btn.dataset.id);
  if(action==="tag-members") return tagMembers(btn.dataset.id);
  if(action==="tag-members-export") return tagExportForm([...tagPick]);
  if(action==="tag-export-one") return tagExportForm([btn.dataset.id]);
  if(action==="tag-untag-one") return untagOne(btn.dataset.id,btn.dataset.contact);
  if(action==="tag-assign") return tagAssignForm();
  if(action==="ctag-open") return ctagOpen(btn.dataset.id);
  if(action==="ctag-remove") return removeCtagConfirm(btn.dataset.id,btn.dataset.name);
  if(action==="ctag-remove-go") return removeCtag(btn.dataset.id,btn.dataset.name);
  if(action==="ctag-unpick"){ ctag?.picked.delete(btn.dataset.name); return renderCtag(); }
  if(action==="ctag-new") return ctagCreateForm();
  if(action==="ctag-back") return ctag&&ctagOpen(ctag.contactId,[...ctag.picked]);
  if(action==="ctag-cancel"){ const id=ctag?.contactId; ctag=null; return id?viewContact(id):closeModal(); }
  if(action==="ctag-apply") return applyCtag();
  if(action==="tag-assign-go") return applyTagAssign();
  if(action==="export-pick") return exportPicker(btn.dataset.kind);
  if(action==="export-all"||action==="export-none"){ document.querySelectorAll('[data-export-row]:not([hidden]) input[name="export_event"]:not(:disabled)').forEach(x=>x.checked=action==="export-all"); return updateExportCount(); }
  if(action==="export-selected") return exportRoster(exportChecked());
  if(action==="import-template") return download("會員名冊範本.csv",IMPORT_FIELDS.map(([,label])=>label).join(",")+"\r\n王小美,0912345678,女,51/03/18,北區,台北市大安區和平東路一段 1 號,may@example.com,,清明法會志工","text/csv;charset=utf-8");
  if(action==="import-run") return runImport();
  if(action==="import-reset"){ importState=null; return render(); }
  if(action==="import-errors") return downloadImportErrors();
  if(action==="new-sponsor") return sponsorForm(btn.dataset.contact);
  if(action==="batch-sponsor") return batchSponsorForm();
  if(action==="mark-paid") return markPaidForm(btn.dataset.id);
  if(action==="edit-sponsor") return sponsorForm(null,btn.dataset.id);
  if(action==="delete-sponsor") return deleteSponsor(btn.dataset.id);
  if(action==="export-sponsors") return exportSponsors();
  if(action==="show-qr") return showCheckinQr(btn.dataset.event);
  if(action==="renew-qr"){ if(!confirm("重新產生後，已經發出去的舊 QR Code 會立刻不能用。確定嗎？"))return; return showCheckinQr(btn.dataset.event,{renew:true}); }
  if(action==="zoom-dm"){ const src=btn.querySelector("img")?.getAttribute("src"); if(!safeDmUrl(src)) return; return modal(`<img class="dm-full" src="${escapeHtml(src)}" alt="活動 DM"><div class="actions" style="margin-top:12px"><button type="button" class="secondary" data-action="close-modal">關閉</button></div>`); }
  if(action==="read-image"){ const u=btn.dataset.url; if(!safeDmUrl(u)) return; const i=btn.dataset.mr; document.querySelectorAll(`.must-read-chk[data-mr="${i}"]`).forEach(c=>{c.disabled=false;}); return modal(`<img class="dm-full" src="${escapeHtml(u)}" alt="活動須知"><div class="actions" style="margin-top:12px"><button type="button" class="secondary" data-action="close-modal">我已閱讀，關閉</button></div>`); }
  if(action==="download-qr") return download("報到QRCode.svg",$(".qr-big").innerHTML,"image/svg+xml");
  if(action==="download-share-qr") return downloadShareQr();
  if(action==="ny-hide"){ try{ localStorage.setItem(NY_KEY,"1"); }catch{} return render(); }
  if(action==="edit-contact") return contactForm(btn.dataset.id);
  if(action==="reveal-nid") return revealNationalId(btn.dataset.id);
  if(action==="toggle-checkin") return toggleCheckin(btn.dataset.id);
  // 匯出檔不含身分證：檔案一旦被轉寄就無法收回。
  if(action==="export-contacts") return download("會員資料.csv",toCsv(myContacts().map(c=>({...c,region_name:c.region_name||regionName(c.region_id),age:c.age??ageFrom(c.birth_date),line_bound:c.line_status==="active"||c.line_user_id?"是":"否",tag_list:(c.tags||[]).join("、"),created_date:String(c.created_at||"").slice(0,10),consent_text:c.marketing_consent?"已同意":"未同意"})),[["會員編號","member_no"],["姓名","name"],["LINE 名稱","display_name"],["性別","gender"],["出生年月日","birth_date"],["年齡","age"],["區域","region_name"],["手機","phone"],["Email","email"],["地址","address"],["LINE 綁定","line_bound"],["LINE UID","line_user_id"],["接收訊息","consent_text"],["標籤","tag_list"],["備註","notes"],["建立日期","created_date"],["最後互動","last_interaction_at"]]),"text/csv;charset=utf-8");
  if(action==="backup"){
    if(live){const {data,error}=await supabase.functions.invoke("export-backup",{body:{}});if(error)return toast(error.message);return download(`crm-backup-${localToday()}.json`,JSON.stringify(data,null,2),"application/json");}
    return download(`crm-backup-${localToday()}.json`,JSON.stringify(state,null,2),"application/json");
  }
  if(action==="preview-anonymize") return previewAnonymize();
  if(action==="new-campaign") return campaignDraftForm();
  if(action==="edit-campaign") return campaignDraftForm(btn.dataset.id);
  if(action==="delete-campaign") return deleteCampaign(btn.dataset.id);
  if(action==="campaign-deliveries") return campaignDeliveries(btn.dataset.id);
  if(action==="pick-all"){ pickCandidates().forEach(c=>campaignPick.add(c.id)); return renderPickList(); }
  if(action==="pick-none"){ pickCandidates().forEach(c=>campaignPick.delete(c.id)); return renderPickList(); }
  if(action==="review-campaign") return reviewCampaign(btn.dataset.id);
  if(action==="submit-campaign") return setCampaignStatus(btn.dataset.id,"pending");
  if(action==="withdraw-campaign") return setCampaignStatus(btn.dataset.id,"draft");
  if(action==="reject-campaign") return rejectCampaignForm(btn.dataset.id);
  if(action==="cancel-registration") return cancelRegistration(btn.dataset.event);
  if(action==="cancel-approve") return cancelDecide(btn.dataset.id,true);
  if(action==="cancel-reject") return cancelDecide(btn.dataset.id,false);
  if(action==="edit-seen") return markEditSeen(btn.dataset.id);
  if(action==="reg-seen") return markRegSeen(btn.dataset.id);
  if(action==="reg-seen-all") return markRegSeenAll();
  if(action==="reg-edit-staff") return regEditStaffForm(btn.dataset.id,btn.dataset.event);
  if(action==="confirm-reg-edit-staff") return submitRegEditStaff();
  if(action==="quick-register") return quickRegister(btn);
  if(action==="back-to-event"){ event.preventDefault(); if(location.hash===btn.getAttribute("href")) return render(); location.hash=btn.getAttribute("href"); return; }
  if(action==="line-login-register"){ if(!lineReady()) return toast(LINE_NOT_READY); await liffReady; return lineLogin(); }
  if(action==="quick-join"){ btn.disabled=true; btn.textContent="報到中…"; return runScan({quickJoin:true}); }
  if(action==="self-checkin") return doSelfCheckin(btn.dataset.id,btn);
}

// 現場報到的活動搜尋：點一下列出全部，打字即時篩選，方向鍵＋Enter 或滑鼠選擇
let checkinPick={items:[],current:null,active:0};
function checkinPickMatches(){
  const box=$("#eventSwitchSearch"), q=(box?.dataset.typing?box.value:"").trim().toLowerCase();
  // 沒打字（預設清單）：只列未封存的，目前這場例外保留；有打字：全部比對，含已封存
  return checkinPick.items.filter(x=> q ? x.label.toLowerCase().includes(q) : (!x.archived||x.id===checkinPick.current));
}
function renderCheckinPick(){
  const box=$("#eventSwitchSearch"), list=$("#eventSwitchList"); if(!box||!list) return;
  const found=checkinPickMatches(); checkinPick.active=Math.min(checkinPick.active,Math.max(found.length-1,0));
  list.innerHTML=found.length?found.map((x,i)=>`<button type="button" role="option" aria-selected="${x.id===checkinPick.current}" class="${i===checkinPick.active?"active":""}" data-action="checkin-event-pick" data-id="${escapeHtml(x.id)}">${escapeHtml(x.label)}</button>`).join(""):`<p class="muted">找不到符合的活動</p>`;
  // 預設清單（沒打字）且有已封存活動時，提示可用搜尋找回封存的
  if(!box.dataset.typing&&checkinPick.items.some(x=>x.archived)) list.innerHTML+=`<p class="muted" style="padding:8px 10px;margin:0;border-top:1px solid #e5e7eb">已結束・封存的活動不列在這裡，輸入名稱即可搜尋。</p>`;
  list.hidden=false; box.setAttribute("aria-expanded","true");
  list.querySelector(".active")?.scrollIntoView({block:"nearest"});
}
function closeCheckinPick(){
  const box=$("#eventSwitchSearch"), list=$("#eventSwitchList"); if(!box||!list) return;
  list.hidden=true; box.setAttribute("aria-expanded","false"); delete box.dataset.typing;
  box.value=checkinPick.items.find(x=>x.id===checkinPick.current)?.label||"";
}
function chooseCheckinEvent(id){
  if(id===checkinPick.current){ closeCheckinPick(); return $("#eventSwitchSearch")?.blur(); }
  location.hash=`checkin?event=${id}`;
}
document.addEventListener("focusin",event=>{ if(event.target.id==="eventSwitchSearch"){ checkinPick.active=Math.max(checkinPick.items.findIndex(x=>x.id===checkinPick.current),0); event.target.value=""; renderCheckinPick(); } });
document.addEventListener("focusout",event=>{ if(event.target.id==="eventSwitchSearch") closeCheckinPick(); });
document.addEventListener("mousedown",event=>{ if(event.target.closest?.("#eventSwitchList")) event.preventDefault(); });
// 日期時間欄位支援「貼上／打字自動填」：貼或打「2026-12-25 20:30」「2026/12/25 下午8:30」「12/25 20:30」都能解析，省得一格一格點選擇器
function parsePastedDateTime(text){
  let s=String(text||"").trim(); if(!s) return null;
  const pm=/下午|PM/i.test(s), am=/上午|AM/i.test(s);
  s=s.replace(/上午|下午|AM|PM/ig," ").replace(/[年月]/g,"-").replace(/日/g," ").replace(/[\/.]/g,"-").replace(/\s+/g," ").trim();
  let m=s.match(/(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/); // 完整年-月-日
  if(!m){ const mt=s.match(/(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/); if(mt){ m=[mt[0],String(new Date().getFullYear()),mt[1],mt[2],mt[3],mt[4]]; } } // 沒年份＝今年
  if(!m) return null;
  const Y=+m[1], Mo=+m[2], D=+m[3]; let hh=m[4]!=null?+m[4]:0; const mi=m[5]!=null?+m[5]:0;
  if(Mo<1||Mo>12||D<1||D>31||hh>23||mi>59) return null;
  if(pm&&hh<12) hh+=12; if(am&&hh===12) hh=0;
  const p=n=>String(n).padStart(2,"0");
  return `${Y}-${p(Mo)}-${p(D)}T${p(hh)}:${p(mi)}`;
}
document.addEventListener("paste",event=>{
  const t=event.target; if(!(t instanceof HTMLInputElement)||t.type!=="datetime-local") return;
  const txt=(event.clipboardData||window.clipboardData)?.getData("text"); const parsed=parsePastedDateTime(txt);
  if(parsed){ event.preventDefault(); t.value=parsed; t.dispatchEvent(new Event("change",{bubbles:true})); toast("已填入 "+parsed.replace("T"," ")); }
});
document.addEventListener("keydown",event=>{
  if(event.target.id!=="eventSwitchSearch"||event.isComposing||event.keyCode===229) return; // 注音選字時按 Enter 不算選活動
  const found=checkinPickMatches();
  if(event.key==="ArrowDown"||event.key==="ArrowUp"){ event.preventDefault(); if(found.length){ checkinPick.active=(checkinPick.active+(event.key==="ArrowDown"?1:found.length-1))%found.length; renderCheckinPick(); } }
  else if(event.key==="Enter"){ event.preventDefault(); if(found[checkinPick.active]) chooseCheckinEvent(found[checkinPick.active].id); }
  else if(event.key==="Escape"){ event.preventDefault(); closeCheckinPick(); event.target.blur(); }
});
document.addEventListener("input",event=>{
  if(event.target.id==="eventSwitchSearch"){ event.target.dataset.typing="1"; checkinPick.active=0; return renderCheckinPick(); }
  if(["options","label"].includes(event.target.dataset?.q)&&event.target.closest?.("#questionRows")) refreshWhenRows();
  if(event.target.id==="pickSearch") return renderPickList();
  if(event.target.id==="exportSearch") return filterExportList();
  if(event.target.id==="rosterSearch"){ rosterView.q=event.target.value; return filterRoster(); }
  if(event.target.id==="tagSearch"){ tagView.q=event.target.value; return filterTagRows(); }
  if(event.target.id==="tagNames") return updateTagCreateCount();
  if(event.target.id==="ctagSearch"&&ctag){ ctag.q=event.target.value; return renderCtag(); }
  if(event.target.id==="ctagNames") return updateCtagNames();
  if(event.target.name==="display_name"&&event.target.form?.id==="inviteForm") return fillInviteEmail(event.target);
  if(event.target.name==="email"&&event.target.form?.id==="inviteForm"){ event.target.dataset.auto=""; return; }
  if(event.target.name==="member_query"){ const c=pickMember(event.target.value), el=$("#memberPicked"); if(el) el.textContent=c?`已選：${contactLabel(c.id)}`:"從下拉清單點選一位"; return; }
  if(event.target.name==="share_slug"&&event.target.form?.id==="eventForm"){
    const inp=event.target, raw=normalizeSlug(inp.value), f=inp.form;
    const taken=state.events.filter(x=>x.id!==f.elements.event_id.value&&x.share_slug).map(x=>x.share_slug);
    const err=shareSlugError(raw,{taken});
    const errEl=f.querySelector("[data-slug-err]"), preEl=f.querySelector("[data-slug-preview]");
    if(errEl){ errEl.textContent=err; errEl.hidden=!err; }
    if(preEl) preEl.textContent=(!err&&raw)?`連結會是：${inp.dataset.base}/e/${raw}/`:"";
    return;
  }
  if(event.target.id==="contactSearch"||event.target.id==="checkinSearch"){
    const value=event.target.value.toLowerCase().trim();
    document.querySelectorAll("[data-search]").forEach(row=>row.hidden=!row.dataset.search.includes(value));
  }
  if(event.target.dataset?.tagpickSearch!==undefined){ const panel=event.target.closest("[data-tagpick-panel]"); if(panel) tagPickFilter(panel,event.target.value); return; }
});
document.addEventListener("change",event=>{
  if(event.target.name==="checkin_tag"){ tagPickCount(event.target.closest("[data-tagpick]")); return; }
  if(event.target.name==="pick_tag"){ tagPickCount(event.target.closest("[data-tagpick]")); return renderPickList(); }
  if(event.target.name==="mode"&&event.target.closest?.("#tagExportForm")) tagExportCount();
  if(event.target.closest?.(".reg-form")) refreshConditional(document);
  if(event.target.name==="account_type"){ const box=event.target.form.querySelector("[data-org-roles]"); if(box) box.hidden=event.target.value==="admin"; return; }
  if(/^org_in_/.test(event.target.name||"")){ const box=event.target.closest("[data-org-box]")?.querySelector("[data-org-perms]"); if(box) box.hidden=!event.target.checked; return; }
  if(event.target.name==="scope_mode"){ const box=event.target.form.querySelector("[data-scope-box]"); if(box) box.hidden=event.target.value!=="some"; return; }
  if(event.target.dataset?.q==="type"){ const box=event.target.closest(".question-row")?.querySelector("[data-q-options]"); if(box) box.hidden=!["single","multi"].includes(event.target.value); }
  if(event.target.closest?.("#questionRows")) refreshWhenRows();
  if(event.target.form?.id==="eventForm"&&["visibility","org_id"].includes(event.target.name)){ const f=event.target.form, box=f.querySelector("[data-shared-box]"); box.hidden=f.elements.visibility.value!=="selected"; box.querySelectorAll("[data-shared-org]").forEach(l=>{ l.hidden=l.dataset.sharedOrg===f.elements.org_id.value; if(l.hidden) l.querySelector("input").checked=false; }); return; }
  if(event.target.id==="eventImages"){ const keptOld=[...document.querySelectorAll("#eventForm [name=remove_image]")].filter(x=>!x.checked).length; const room=Math.max(0,8-keptOld-eventNewImgs.length); const picked=[...(event.target.files||[])]; const add=picked.slice(0,room); eventNewImgs.push(...add.map(f=>({file:f,mr:false}))); event.target.value=""; renderEventImgPreview(); if(picked.length>add.length) toast("最多 8 張，超過的沒有加入"); return; }
  if(event.target.name==="new_must_read"){ const i=Number(event.target.value); if(eventNewImgs[i]) eventNewImgs[i].mr=event.target.checked; return; }
  if(event.target.id==="campaignImage"){ const f=event.target.files?.[0], img=$("#campaignImagePreview"); if(img){ img.hidden=!f; if(f) img.src=URL.createObjectURL(f); } return; }
  if(event.target.dataset.pick){ event.target.checked?campaignPick.add(event.target.dataset.pick):campaignPick.delete(event.target.dataset.pick); return updateAudienceCount(); }
  if(event.target.id==="pickRegion") return renderPickList();
  if(event.target.id==="exportState") return filterExportList();
  if(event.target.id==="tagExpiry"||event.target.id==="tagCategory"){ tagView[event.target.id==="tagExpiry"?"expiry":"category"]=event.target.value; return filterTagRows(); }
  if(event.target.dataset.tagPick){ event.target.checked?tagPick.add(event.target.dataset.tagPick):tagPick.delete(event.target.dataset.tagPick); return updateTagBulk(); }
  if(event.target.id==="tagPickAll"){ document.querySelectorAll("[data-tag-row]:not([hidden]) [data-tag-pick]").forEach(x=>{ x.checked=event.target.checked; event.target.checked?tagPick.add(x.dataset.tagPick):tagPick.delete(x.dataset.tagPick); }); return updateTagBulk(); }
  if(event.target.id==="tagCsvFile") return readTagCsv(event.target.files?.[0]);
  if(event.target.dataset?.ctag!==undefined&&ctag) return ctagToggle(event.target);
  if(event.target.id==="rosterAnswer"){ rosterView.ans=event.target.value; render(); return filterRoster(); }
  if(event.target.id==="rosterStatus"||event.target.id==="rosterPay"){ rosterView[event.target.id==="rosterStatus"?"status":"pay"]=event.target.value; return filterRoster(); }
  if(event.target.id==="rosterReview"){ rosterView.review=event.target.value; return filterRoster(); }
  if(event.target.dataset.reviewPick){ const rid=event.target.dataset.reviewPick; event.target.checked?reviewPick.add(rid):reviewPick.delete(rid); const c=$("#reviewPickCount"); if(c) c.textContent=reviewPick.size; return; }
  if(event.target.name==="export_event") return updateExportCount();
  if(event.target.name==="audience"&&event.target.closest("#campaignForm")){ document.querySelectorAll("#campaignForm [data-audience]").forEach(el=>el.hidden=el.dataset.audience!==event.target.value); return updateAudienceCount(); }
  if(event.target.name==="event_id"&&event.target.closest("#campaignForm")) return updateAudienceCount();
  if(event.target.name==="login_type"){ const f=event.target.closest("#signinForm,#loginForm"); if(f) f.querySelectorAll("[data-login]").forEach(el=>el.hidden=el.dataset.login!==event.target.value); }
  if(event.target.name==="login_type"&&event.target.closest("#applyForm")){ const isEmail=event.target.value==="email"; $("#applyEmailLabel").textContent=isEmail?"Email *（登入帳號）":"Email（選填）"; const em=$("#applyForm [name=email]"); if(em) em.required=isEmail; }
  if(event.target.id==="regionFilter"||event.target.id==="contactSort"){ const q=new URLSearchParams(); const r=$("#regionFilter")?.value, s=$("#contactSort")?.value; if(r)q.set("region",r); if(s&&s!=="member_no")q.set("sort",s); location.hash="contacts"+(q.toString()?"?"+q:""); }
  if(event.target.id==="demoUser")switchDemoUser(event.target.value);
  if(event.target.id==="orgPicker")switchOrg(event.target.value);
  if(event.target.id==="importFile")readImportFile(event.target.files[0]);
  if(event.target.dataset.mapField){ importState.map[event.target.dataset.mapField]=event.target.value===""?undefined:Number(event.target.value); render(); }
  if(event.target.id==="importEvent"&&importState){ importState.eventId=event.target.value; const ev=importEvent(); importState.fmap=ev?guessFormColumns(importState.headers,ev.form||{},importState.map):{extra:{},answers:{}}; render(); }
  if(event.target.dataset.fmap&&importState){ const [kind,key]=event.target.dataset.fmap.split(":"); importState.fmap[kind][key]=event.target.value===""?undefined:Number(event.target.value); render(); }
  if(event.target.id==="importFeeCol"&&importState){ importState.feeCol=event.target.value===""?undefined:Number(event.target.value); render(); }
  if(event.target.id==="sponsorItemFilter"||event.target.id==="sponsorPaidFilter"){ const p=new URLSearchParams(); const i=$("#sponsorItemFilter").value, pd=$("#sponsorPaidFilter").value; if(i)p.set("item",i); if(pd)p.set("paid",pd); location.hash="sponsors"+(p.toString()?"?"+p:""); }
  if(event.target.id==="demoLine"){ regMember=null; state.demoLine=event.target.value==="new"?`Unew${Date.now()}`:event.target.value; persist(); render(); }
});

async function onSubmit(event){
  if(!["assignForm","rejectCampaignForm","eventForm","campaignForm","registrationForm","quickRegisterForm","planRegisterForm","loginForm","anonymizeForm","inviteForm","contactForm","signupForm","sponsorForm","markPaidForm","regPayForm","reviewForm","tagCreateForm","tagEditForm","tagCategoryForm","tagExportForm","tagAssignForm","ctagCreateForm","batchSponsorForm","setPasswordForm","forgotForm","staffEditForm","staffDeleteForm","deleteContactForm","deleteEventForm","regFormMember","profileForm","signinForm","activateForm","studentLinkForm","studentPwForm","applyForm"].includes(event.target.id))return;
  event.preventDefault(); const data=Object.fromEntries(new FormData(event.target));
  if(event.target.id==="contactForm") return saveContact(data);
  if(event.target.id==="profileForm") return saveProfile(event.target,data);
  if(event.target.id==="signinForm") return submitSignin(data);
  if(event.target.id==="activateForm") return submitActivate(event.target,data);
  if(event.target.id==="studentLinkForm") return createStudentLink(data);
  if(event.target.id==="studentPwForm") return setStudentPassword(data);
  if(event.target.id==="applyForm") return submitApply(event.target,data);
  if(event.target.id==="signupForm") return submitSignup(data);
  if(event.target.id==="sponsorForm") return saveSponsor(data);
  if(event.target.id==="markPaidForm") return togglePaid(data.sponsor_id,data);
  if(event.target.id==="regPayForm") return saveRegPay(data);
  if(event.target.id==="reviewForm") return submitRegReview(data);
  if(event.target.id==="tagCreateForm") return saveTagCreate(data);
  if(event.target.id==="ctagCreateForm") return saveCtagCreate(data);
  if(event.target.id==="tagEditForm") return saveTagEdit(data);
  if(event.target.id==="tagCategoryForm") return saveTagBulkCategory(data);
  if(event.target.id==="tagExportForm") return tagExportDownload(event.target);
  if(event.target.id==="tagAssignForm") return previewTagAssign(data);
  if(event.target.id==="batchSponsorForm") return saveBatchSponsor(data);
  if(event.target.id==="eventForm") return saveEvent(data);
  if(event.target.id==="regFormMember") return submitRegFormMember(event.target);
  if(event.target.id==="planRegisterForm") return submitPlanRegister(event.target);
  if(event.target.id==="campaignForm"){
    const audience=["all","selected","broadcast"].includes(data.audience)?data.audience:"event";
    if(!campaignAudiences(who(),orgList()).includes(audience)) return toast("你沒有權限選這種發送對象");
    if(audience==="event"&&!canDraftForEvent(who(),state.events.find(e=>e.id===data.event_id))) return toast("你只能替自己單位的活動寫訊息");
    const intent=!isAdmin()&&event.submitter?.value==="pending"?"pending":"draft";
    if(audience==="selected"&&!campaignPick.size) return toast("請至少勾選一位學員");
    if(audience==="event"&&!data.event_id) return toast("請選擇活動");
    let image_url=data.campaign_id?(state.campaigns.find(x=>x.id===data.campaign_id)?.image_url||null):null;
    if(data.remove_image) image_url=null;
    const file=$("#campaignImage")?.files?.[0];
    if(file){ const up=await uploadCampaignImage(file); if(up.error) return toast(up.error); image_url=up.url; }
    const draft={name:data.name,body:data.body,audience,event_id:audience==="event"?data.event_id:null,contact_ids:audience==="selected"?[...campaignPick]:null,image_url};
    const count=campaignRecipients(draft).length;
    if(live){
      const q=data.campaign_id?supabase.from("message_campaigns").update({...draft,status:intent,eligible_count:count}).eq("id",data.campaign_id).in("status",["draft","rejected"]).select("id"):supabase.from("message_campaigns").insert({...draft,status:intent,eligible_count:count}).select("id");
      const {data:saved,error}=await q; if(error)return toast(error.message); if(!saved?.length) return toast("這份草稿已經送出，不能再修改");
      if(intent==="pending") notifyReview(saved[0].id,"submitted");
      await loadLiveData();
    } else if(data.campaign_id){ const c=state.campaigns.find(x=>x.id===data.campaign_id); if(!canEditCampaign(who(),c,myUserId())) return toast("這份草稿已經送出，不能再修改"); Object.assign(c,draft,{status:intent,eligible_count:count,...(intent==="pending"?{submitted_at:new Date().toISOString()}:{})}); }
    else state.campaigns.push({id:crypto.randomUUID(),...draft,status:intent,created_by:myUserId(),eligible_count:count,success_count:0,failed_count:0,...(intent==="pending"?{submitted_at:new Date().toISOString()}:{})});
    audit(intent==="pending"?"送審 LINE 訊息":data.campaign_id?"修改訊息草稿":"建立訊息草稿",data.name);persist();closeModal();render();toast(intent==="pending"?"已送審，等總管理或核准人員送出":"已儲存，尚未發送");
  }
  if(event.target.id==="registrationForm") return submitRegistration(data,sessionIds(event.target));
  if(event.target.id==="quickRegisterForm") return quickRegisterMany(event.target,sessionIds(event.target));
  if(event.target.id==="loginForm"){
    // 2026-11-26 同一個登入頁：工作人員進後台；帳密學員（登入成功但沒有工作人員身分）導到學員頁（報名／報到／改資料）
    const type=data.login_type==="phone"?"phone":"email";
    let value=data.email;
    if(type==="phone"){ const ph=readPhone(data); if(ph.error||!ph.phone) return toast(ph.error||"請輸入手機"); value=ph.phone; }
    const email=studentAuthEmail(type,value); if(!email) return toast(type==="phone"?"請輸入正確的手機":"請輸入正確的 Email");
    const {error}=await supabase.auth.signInWithPassword({email,password:data.password}); if(error)return toast("登入失敗，請確認帳號與密碼");
    setStudentMode(false); await loadLiveData();
    if(state.role==="none"){ setStudentMode(true); location.replace(publicUrl("#me")); return; }  // 不是工作人員 → 當學員
    let back=""; try{ back=sessionStorage.getItem("afterLogin")||""; sessionStorage.removeItem("afterLogin"); }catch{}
    location.hash=back==="messages"?"messages":"dashboard";  // 從 LINE 待審通知點進來的，登入後直接到 LINE 訊息頁
  }
  if(event.target.id==="anonymizeForm") return executeAnonymize(data.confirmText);
  if(event.target.id==="setPasswordForm") return savePassword(data);
  if(event.target.id==="deleteContactForm") return deleteContact(data);
  if(event.target.id==="deleteEventForm") return deleteEvent(data);
  if(event.target.id==="forgotForm") return sendResetEmail(data);
  if(event.target.id==="assignForm") return saveAssignment(data);
  if(event.target.id==="rejectCampaignForm") return rejectCampaign(data);
  if(event.target.id==="staffDeleteForm"){ const s=(state.staffList||[]).find(x=>x.user_id===data.user_id); if(data.confirm_name.trim()!==s?.display_name) return toast("姓名不符，未刪除"); const res=await callStaff("delete",{user_id:data.user_id,confirm_name:data.confirm_name.trim()}); if(res.error) return toast(res.error); closeModal(); audit("刪除工作人員",s.email||s.display_name); persist(); render(); return toast("已刪除工作人員"); }
  if(["staffEditForm","inviteForm","assignForm"].includes(event.target.id)&&!multiOrgReady()) return toast(NOT_READY_MSG);
  if(event.target.id==="staffEditForm"){
    // 帳號類型有換才送角色；單位勾選另外寫進 org_members，全平台權限和區域範圍寫進 staff_profiles
    const changed=data.account_type!==data.old_type, list=data.account_type==="admin"?null:readOrgRoles(event.target);
    const scope=list?readScope(event.target):{ids:[]}; if(scope.error) return toast(scope.error);
    const res=await callStaff("update",{user_id:data.user_id,active:data.active==="on",...(changed?{role:data.account_type==="admin"?"admin":"event_staff",region_id:null,permissions:null}:{})}); if(res.error) return toast(res.error);
    if(list){ const err=await saveMemberships(data.user_id,list); if(err) return toast(err); }
    { const err=await saveStaffPerms(data.user_id,list?[...event.target.querySelectorAll("[name=platform_perm]:checked")].map(x=>x.value):[],scope.ids); if(err) return toast(err); }
    closeModal(); audit("修改工作人員",data.user_id); persist(); render(); return toast("已更新"); }
  if(event.target.id==="inviteForm"){
    const list=data.account_type==="admin"?null:readOrgRoles(event.target);
    const scope=list?readScope(event.target):{ids:[]}; if(scope.error) return toast(scope.error);
    const res=await callStaff("invite",{email:data.email,display_name:data.display_name,role:data.account_type==="admin"?"admin":"event_staff",region_id:null,permissions:null});
    if(res.error) return toast(res.error);
    // 邀請完再找出新帳號，寫入各單位角色（manage-staff 不用改）
    const pp=list?[...event.target.querySelectorAll("[name=platform_perm]:checked")].map(x=>x.value):[];
    if(list?.length||pp.length||scope.ids.length){ const all=await callStaff("list"); const u=(all.staff||[]).find(x=>String(x.email||"").toLowerCase()===String(data.email).trim().toLowerCase());
      if(live){ await loadOrgMembers(); const st=await supabase.from("staff_profiles").select("*"); state.staff=st.data||state.staff; }
      const err=!u?"找不到剛建立的帳號":(list?.length?await saveMemberships(u.user_id,list):null)||(pp.length||scope.ids.length?await saveStaffPerms(u.user_id,pp,scope.ids):null); if(err) toast(`帳號已建立，但${err}；請到「修改」再設定一次`); }
    audit("邀請工作人員",data.email); persist(); render(); showLinkModal("邀請連結",res.email,res.link);
  }
}

// 報名表要報的場次：多場次的勾選框，或單場活動的隱藏欄位
function sessionIds(form){
  const boxes=[...form.querySelectorAll("[name=session]")];
  return boxes.length?boxes.filter(b=>b.checked).map(b=>b.value):[form.elements.event_id?.value].filter(Boolean);
}

async function submitRegistration(data,ids,skipReads=false){
  if(!ids.length) return toast("請至少勾選一個場次");
  if(!skipReads&&!requiredReadsOk()) return;  // 必讀同意；LINE 登入回來重送草稿時跳過（送出前已確認過）
  if(!GENDERS.includes(data.gender))return toast("請選擇性別");
  // 多費用方案：plans 模式要先選方案；把 fee_plan 正規化成 fee_plan_id 一路帶下去
  const planEvent=state.events.find(e=>e.id===ids[0]);
  if(planEvent&&feeModeOf(planEvent)==="plans"&&!data.fee_plan) return toast("請選擇費用方案");
  data.fee_plan_id=data.fee_plan||null; delete data.fee_plan;
  // 分期繳費：把學員選的期數正規化成 1～6（沒選＝1），一路帶給後端存進報名
  data.installments=Math.min(6,Math.max(1,Math.floor(Number(data.installments))||1));
  // 有問卷的單場活動：先在手機上檢查問卷；資料先放進 data，LINE 登入回來後才不會不見
  const formEvent=ids.length===1&&state.events.find(e=>e.id===ids[0]);
  let regPayload=null;
  if(formEvent&&useRegForm(formEvent,[formEvent])){
    try{ regPayload=data.form_payload?JSON.parse(data.form_payload):readRegForm($("#registrationForm")); }catch{ regPayload=null; }
    if(!regPayload) return toast("請重新填寫報名問卷");
    const err=checkRegPayload(formEvent,regPayload,{}); if(err) return toast(err);
    data.form_payload=JSON.stringify(regPayload);
  }
  if(live&&lineReady()){ try{ await liffReady; if(!lineSignedIn()) return lineLogin({data:{...data},ids}); }catch(error){ return toast(error.message); } }
  const ph=readPhone(data); if(ph.error) return toast(ph.error); data.phone=ph.phone;
  delete data.session; delete data.form_payload;
  for(const k of Object.keys(data)) if(/^p\d+_/.test(k)) delete data[k];   // 問卷的選項欄位不送給 line-auth
  if(ids.length>1) return submitSessions(data,ids);
  data.event_id=ids[0];
  if(live){
    if(!lineReady()) return toast(LINE_NOT_READY);
    try{ await liffReady; const idToken=window.liff.getIDToken(); const res=await fetch(`${config.supabaseUrl}/functions/v1/line-auth`,{method:"POST",headers:{"Content-Type":"application/json","apikey":config.supabasePublishableKey},body:JSON.stringify({...data,idToken,marketing:data.marketing==="on"})}); const body=await res.json(); if(!res.ok)throw new Error(body.error||"報名失敗"); }
    catch(error){return toast(error.message);}
    await refreshEventCounts(); regMember=null;
  } else { const error=demoRegister(data); if(error) return toast(error); }
  let famNote="";
  if(regPayload){
    const r=await memberApi("register_form",{event_id:data.event_id,...regPayload,fee_plan_id:data.fee_plan_id||null,installments:data.installments}); if(r.pending) return;
    famNote=r.error?`。報名已完成，但問卷沒有存到（${escapeHtml(r.error)}），請回到活動頁按「修改問卷」補填`:r.family?`，也幫 ${r.family} 位家人報名了`:"";
    await refreshEventCounts();
  }
  regMember=null; persist(); $("#app").innerHTML=`<article class="card" style="max-width:560px;margin:40px auto;text-align:center"><h1>報名完成</h1><p>謝謝你完成報名 🙏 我們已收到你的資料${famNote}。${(() => {const ev=state.events.find(e=>e.id===data.event_id); return ev&&!isFreeEvent(ev)?`${ev.fee_mode==="single"&&ev.fee_amount!=null?`本活動費用 ${amountText(ev.fee_amount)}，`:"本活動需繳費，"}報名後請依工作人員的通知完成繳費；`:"";})()}${remindText()}。</p><div class="actions" style="justify-content:center"><a class="button" href="#myevents">看我的活動</a><a class="button secondary" href="#register?event=${data.event_id}" data-action="back-to-event">回到活動頁</a><a class="button secondary" href="#register">回首頁</a></div></article>`;
}

// 新朋友一次報名多個場次：同一份資料逐場送出（後端只補空白欄位，重複送不會覆蓋），每場各自記錄來源
async function submitSessions(data,ids){
  const backId=query().get("event")||ids[0], results=[];
  if(live){
    if(!lineReady()) return toast(LINE_NOT_READY);
    let idToken;
    try{ await liffReady; idToken=window.liff.getIDToken(); }catch(error){ return toast(error.message); }
    for(const id of ids){
      try{ const res=await fetch(`${config.supabaseUrl}/functions/v1/line-auth`,{method:"POST",headers:{"Content-Type":"application/json","apikey":config.supabasePublishableKey},body:JSON.stringify({...data,event_id:id,idToken,marketing:data.marketing==="on"})}); const body=await res.json().catch(()=>({})); results.push({id,error:res.ok?null:(body.error||"報名失敗")}); }
      catch(error){ results.push({id,error:error.message}); }
    }
    await refreshEventCounts();
  } else for(const id of ids) results.push({id,error:demoRegister({...data,event_id:id})});
  regMember=null; persist(); sessionsDoneView(results,backId);
}

// 展示：以目前選定的學員 LINE 身分報名，和雲端一樣「同一個 LINE＝同一位會員」；有問題回傳錯誤訊息
function demoRegister(data){
    let contact=state.contacts.find(c=>c.line_user_id===state.demoLine);
    const leadTags=data.campaign_type==="outdoor"?outdoorLeadTags({...data,theme:data.source_theme,online_trial_interest:data.online_trial_interest==="on"}):[];
    if(contact) Object.assign(contact,{gender:contact.gender||data.gender,residence_city:contact.residence_city||data.residence_city||null,name:data.name,phone:data.phone,email:data.email||contact.email,marketing_consent:data.marketing==="on",tags:[...new Set([...(contact.tags||[]),...(data.interest?[data.interest]:[]),...leadTags])],last_interaction_at:new Date().toISOString()});
    else { contact={id:crypto.randomUUID(),member_no:nextMemberNo(),name:data.name,display_name:"LINE 新朋友",phone:data.phone,email:data.email,gender:data.gender,birth_date:null,region_id:null,residence_city:data.residence_city||null,address:"",national_id:"",notes:"",line_user_id:state.demoLine,line_status:"active",marketing_consent:data.marketing==="on",tags:[...(data.interest?[data.interest]:[]),...leadTags],last_interaction_at:new Date().toISOString(),created_at:new Date().toISOString()}; state.contacts.push(contact); }
    const existing=state.registrations.find(r=>r.event_id===data.event_id&&r.contact_id===contact.id); const e=state.events.find(x=>x.id===data.event_id);
    if(existing&&!existing.cancelled_at) return "你已經報名過這場活動";
    if(eventState(e)!=="報名中") return `目前${eventState(e)}`;
    let snap=null;
    if(feeModeOf(e)==="plans"){ snap=demoPlanSnapshot(e,data.fee_plan_id); if(snap.error) return snap.error; }
    if(existing) Object.assign(existing,{attendance_status:"registered",cancelled_at:null,registered_at:new Date().toISOString()});
    else state.registrations.push({id:crypto.randomUUID(),event_id:data.event_id,contact_id:contact.id,attendance_status:"registered",payment_status:"pending",registered_at:new Date().toISOString(),cancelled_at:null,lead_city:data.lead_city||null,contact_mode:data.contact_mode||null,sleep_issue:data.sleep_issue||null,stress_issue:data.stress_issue||null,weekly_practice_interest:data.weekly_practice_interest==="on",online_trial_interest:data.online_trial_interest==="on",...snsAttribution(data)});
    const newReg=existing||state.registrations[state.registrations.length-1];
    if(snap) Object.assign(newReg,{amount:snap.plan.amount,fee_plan_id:snap.plan.id,fee_plan_name:snap.plan.name}); else registerFeeDemo(newReg);
    newReg.installments=Math.min(maxInstallments(e),Math.max(1,Math.floor(Number(data.installments))||1));
    e.registration_count++;
    return null;
}

async function cancelRegistration(eventId){
  const ev=state.events.find(x=>x.id===eventId);
  const CANCEL_SENT="已送出取消申請，待工作人員確認", CANCEL_ALREADY="你已送出取消申請，工作人員確認中";
  if(!live){
    const contact=state.demoStudent?state.contacts.find(c=>c.id===state.demoStudent):state.contacts.find(c=>c.line_user_id===state.demoLine);
    const reg=contact&&state.registrations.find(r=>r.event_id===eventId&&r.contact_id===contact.id&&!r.cancelled_at);
    if(!reg)return toast("找不到可取消的報名");
    if(ev?.cancel_needs_review){  // 取消需審核：只記申請、不釋名額、不忘記報名
      if(reg.cancel_requested_at)return toast(CANCEL_ALREADY);
      reg.cancel_requested_at=new Date().toISOString();
      if(regMember&&regMember.eventId===eventId)regMember.cancelPending=true;
      persist();toast(CANCEL_SENT);render();return;
    }
    reg.cancelled_at=new Date().toISOString();reg.attendance_status="cancelled"; syncFeeDemo(reg);
    const e=state.events.find(x=>x.id===eventId); if(e&&e.registration_count>0)e.registration_count--;persist();toast("已取消報名");
    forgetRegistration(eventId); render();return;
  }
  if(studentMode()){ const res=await memberApi("cancel",{event_id:eventId}); if(res.error)return toast(res.error);
    if(res.pending){ toast(res.already?CANCEL_ALREADY:CANCEL_SENT); await checkRegisterMember(eventId); return render(); }
    toast("已取消報名"); await refreshEventCounts(); forgetRegistration(eventId); return render(); }
  try{
    if(!lineReady()) return toast(LINE_NOT_READY);
    await liffReady;if(!lineSignedIn())return lineLogin();
    const res=await fetch(`${config.supabaseUrl}/functions/v1/line-auth`,{method:"POST",headers:{"Content-Type":"application/json",apikey:config.supabasePublishableKey},body:JSON.stringify({action:"cancel",event_id:eventId,idToken:window.liff.getIDToken()})});
    const body=await res.json();if(!res.ok)throw new Error(body.error||"取消失敗");
    if(body.pending){ toast(body.already?CANCEL_ALREADY:CANCEL_SENT); await checkRegisterMember(eventId); return render(); }
    toast("已取消報名");
    await refreshEventCounts(); forgetRegistration(eventId); render();
  }catch(error){toast(error.message);}
}

async function previewAnonymize(){
  let count=0;
  if(live){const {data,error}=await supabase.functions.invoke("anonymize-contacts",{body:{mode:"preview"}});if(error)return toast(error.message);count=data.count;}
  else count=state.contacts.filter(c=>!c.anonymized_at&&new Date(c.last_interaction_at)<new Date(Date.now()-730*864e5)).length;
  modal(`<h2>匿名化預覽</h2><p>符合條件：${count} 位。</p>${count?`<form id="anonymizeForm"><div class="field"><label>輸入「匿名化且無法還原」</label><input name="confirmText" required></div><button class="danger">執行匿名化</button></form>`:`<button value="cancel">關閉</button>`}`);
}

async function executeAnonymize(confirmText){
  if(confirmText!=="匿名化且無法還原")return toast("確認文字不符");
  if(live){const {data,error}=await supabase.functions.invoke("anonymize-contacts",{body:{mode:"execute",confirmText}});if(error)return toast(error.message);closeModal();await loadLiveData();render();return toast(`已匿名化 ${data.count} 位`);}
  const old=state.contacts.filter(c=>!c.anonymized_at&&new Date(c.last_interaction_at)<new Date(Date.now()-730*864e5));
  old.forEach(c=>Object.assign(c,{line_user_id:null,display_name:"",name:"匿名會員",phone:null,email:null,marketing_consent:false,line_status:"unknown",anonymized_at:new Date().toISOString()}));
  persist();closeModal();render();toast(`已匿名化 ${old.length} 位`);
}

async function toggleCheckin(id){
  const reg=roster().find(r=>r.id===id), ev=state.events.find(e=>e.id===reg?.event_id);
  if(!reg||!ev||!canCheckinReg(ev,reg))return toast("你沒有權限處理這位會員的報到");
  if(checkinArchived(ev,new Date(),isMultiSession(ev))) return toast("這場活動已結束，報到資料已封存，不能再修改");
  const next=reg.attendance_status==="attended"?"registered":"attended";
  if(live){ const {error}=await supabase.rpc("set_attendance",{p_registration_id:id,p_attended:next==="attended"}); if(error)return toast(error.message.includes("CHECKIN_ARCHIVED")?"這場活動已結束，報到資料已封存，不能再修改":error.message.includes("FORBIDDEN")?"你沒有權限處理這位會員的報到":error.message); await refreshOne(id); }
  else {
    const r=state.registrations.find(x=>x.id===id), c=state.contacts.find(x=>x.id===r.contact_id), e=state.events.find(x=>x.id===r.event_id);
    Object.assign(r,{attendance_status:next,checked_in_at:next==="attended"?new Date().toISOString():null});
    const others=state.registrations.filter(x=>x.contact_id===r.contact_id&&x.id!==r.id&&x.attendance_status==="attended"&&!x.cancelled_at).map(x=>eventTagName(state.events.find(ev=>ev.id===x.event_id)||{}));
    if(c&&e) c.tags=eventTagsAfterCheckin(c.tags||[],eventTagName(e),next==="attended",others);
  }
  audit(next==="attended"?"完成報到":"取消報到",reg.name);persist();render();toast(next==="attended"?"已完成報到":"已取消報到");
}
// LINE 訊息的發送對象：某場活動的報名者／全員／指定學員；都只算同意接收、LINE 可聯絡的人
let campaignPick=new Set();
function campaignRecipients(c){
  if(c.audience==="broadcast") return [];
  if(c.audience==="all") return state.contacts.filter(campaignEligible);
  if(c.audience==="selected"){ const ids=new Set(c.contact_ids||[]); return state.contacts.filter(x=>ids.has(x.id)&&campaignEligible(x)); }
  return eligibleForEvent(c.event_id);
}
function audienceLabel(c){
  if(c.audience==="broadcast") return "官方帳號全部好友（群發）";
  if(c.audience==="all") return "全員";
  if(c.audience==="selected") return `指定 ${(c.contact_ids||[]).length} 位學員`;
  const e=state.events.find(x=>x.id===c.event_id); return `活動報名者：${e?eventLabel(e):"（活動已刪除）"}`;
}
function campaignDraftForm(id){
  const c=id?state.campaigns.find(x=>x.id===id):null; if(id&&!canEditCampaign(who(),c,myUserId())) return toast("只有自己還沒送出的草稿（或被退回的）可以修改");
  if(!canWriteCampaign(who(),orgList())) return toast("你沒有寫 LINE 訊息的權限");
  campaignPick=new Set(c?.audience==="selected"?c.contact_ids||[]:[]);
  const auds=campaignAudiences(who(),orgList()), aud=auds.includes(c?.audience)?c.audience:auds[0];
  const audLabels={event:"某場活動的報名者",all:"全員",selected:"指定學員",broadcast:"官方帳號全部好友（群發）"};
  const evs=state.events.filter(e=>canDraftForEvent(who(),e));
  const tags=[...new Set(state.contacts.flatMap(c=>c.tags||[]))].sort((a,b)=>a.localeCompare(b,"zh-Hant"));
  // 分眾標籤篩選用「標籤名稱」當值（聯絡人身上存的是名稱）；分類取自 state.tags，退回聯絡人推導的名稱清單。
  const tagItems=(state.tags&&state.tags.length)?state.tags.map(t=>({value:t.name,label:t.name,category:t.category})):tags.map(n=>({value:n,label:n,category:null}));
  modal(`<h2>${c?"修改":"新增"} LINE 推播專案</h2><form id="campaignForm">${c?`<input type="hidden" name="campaign_id" value="${c.id}">`:""}<div class="field"><label>主旨</label><input name="name" required maxlength="80" autocomplete="off" value="${escapeHtml(c?.name||"")}"></div>
    <div class="field"><label>發送對象</label><div class="actions">${auds.map(a=>`<label><input type="radio" name="audience" value="${a}" ${aud===a?"checked":""}> ${audLabels[a]}</label>`).join("")}</div>${auds.length===1?`<small class="muted">你可以發給自己單位活動或課程的報名者。要發給全員或指定學員，請總管理開「進階對象」權限。</small>`:""}</div>
    <div class="field" data-audience="event" ${aud==="event"?"":"hidden"}><label>活動</label><select name="event_id">${evs.map(e=>`<option value="${e.id}" ${c?.event_id===e.id?"selected":""}>${escapeHtml(eventLabel(e))}・${fmtDate(e.starts_at)}</option>`).join("")}</select></div>
    <div data-audience="selected" ${aud==="selected"?"":"hidden"}>
      <div class="form-grid"><div class="field full"><label>標籤（可多選，符合任一個就入選；不選＝全部）</label>${audienceTagPicker("pick_tag",[],tagItems)}</div>
        <div class="field"><label>區域</label><select id="pickRegion"><option value="">全部區域</option>${state.regions.map(r=>`<option value="${r.id}">${escapeHtml(r.name)}</option>`).join("")}<option value="none">尚未分區</option></select></div>
        <div class="field full"><label>搜尋姓名或會員編號</label><input id="pickSearch" autocomplete="off"></div></div>
      <div class="actions" style="margin:8px 0"><button type="button" class="secondary small" data-action="pick-all">勾選目前清單全部</button><button type="button" class="secondary small" data-action="pick-none">取消勾選目前清單</button></div>
      <div id="pickList" class="pick-list"></div></div>
    <div class="notice" style="margin-top:10px" id="audienceNote"></div>
    <div class="field"><label>附加圖片（選填，JPG／PNG；學員會先看到圖片、再看到文字。不要放含個資的圖片）</label>${c?.image_url?`<div class="img-current"><img src="${escapeHtml(c.image_url)}" alt="目前的圖片"><label><input type="checkbox" name="remove_image"> 移除這張圖片</label></div>`:""}<input type="file" id="campaignImage" accept="image/jpeg,image/png"><img id="campaignImagePreview" alt="圖片預覽" hidden></div>
    <div class="field"><label>訊息內容（500 字以內）</label><textarea name="body" required maxlength="500">${escapeHtml(c?.body||"")}</textarea></div>${isAdmin()?`<button>儲存檔案</button>`:`<div class="actions"><button name="intent" value="pending">儲存並送審</button><button name="intent" value="draft" class="secondary">先存成草稿</button></div>`}</form>`);
  renderPickList();
}
// 已送出的訊息：列出實際送給誰、成功或失敗（群發沒有個別名單）
async function campaignDeliveries(id){
  const c=state.campaigns.find(x=>x.id===id); if(!c) return;
  const head=`<h2>發送明細</h2><p><strong>${escapeHtml(c.name)}</strong>・${escapeHtml(audienceLabel(c))}${c.sent_at?`・${fmtDate(c.sent_at)} 送出`:""}</p>`;
  if(c.audience==="broadcast") return modal(`${head}<div class="notice">這則是群發給官方帳號的全部好友，LINE 不提供個別收件人名單；送達人數可到官方帳號後台的「分析」查看。</div>`);
  modal(`${head}<div class="empty">讀取中…</div>`);
  let rows=c.deliveries||[];
  if(live){ const {data,error}=await supabase.from("message_deliveries").select("contact_id,status,error_code,attempted_at").eq("campaign_id",id).order("attempted_at"); if(error) return modal(`${head}<div class="notice">讀取失敗：${escapeHtml(error.message)}</div>`); rows=data||[]; }
  const label={sent:"成功",failed:"失敗",pending:"等待中",skipped:"略過"};
  const ok=rows.filter(r=>r.status==="sent").length;
  modal(`${head}<p>共 ${rows.length} 位：成功 ${ok}、失敗 ${rows.length-ok}</p>${rows.length?`<div class="table-wrap"><table><thead><tr><th>收件人</th><th>結果</th><th>時間</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${escapeHtml(r.contact_id?contactLabel(r.contact_id):"已移除的會員")}</td><td><span class="pill${r.status==="sent"?"":" warn"}">${label[r.status]||r.status}</span>${r.error_code?` <small class="muted">（LINE 回應 ${escapeHtml(r.error_code)}）</small>`:""}</td><td>${r.attempted_at?fmtDate(r.attempted_at):""}</td></tr>`).join("")}</tbody></table></div>`:`<div class="empty">沒有收件紀錄。</div>`}`);
}
// 刪除草稿或已送出的訊息；已送出的只是刪掉 CRM 裡的紀錄（含發送明細），學員手機上的訊息不會收回。發送中的不能刪。
async function deleteCampaign(id){
  const c=state.campaigns.find(x=>x.id===id), mineOk=c&&c.created_by===myUserId()&&["draft","rejected"].includes(c.status)&&canWriteCampaign(who(),orgList());
  if(!c||c.status==="sending"||!(isAdmin()||mineOk)) return toast("不能刪除這則訊息");
  const sent=!["draft","pending","rejected"].includes(c.status);
  if(!confirm(sent?`刪除已送出的訊息「${c.name}」？
只會刪掉 CRM 裡的紀錄和發送明細，學員已經收到的 LINE 訊息不會收回。刪除後無法復原。`:`刪除草稿「${c.name}」？刪除後無法復原。`)) return;
  if(live){ const {data,error}=await supabase.from("message_campaigns").delete().eq("id",id).neq("status","sending").select("id"); if(error) return toast(error.message); if(!data?.length) return toast("這則訊息正在發送，不能刪除"); await loadLiveData(); }
  else state.campaigns=state.campaigns.filter(x=>x.id!==id);
  audit(sent?"刪除已送出的訊息紀錄":"刪除訊息草稿",c.name); persist(); render(); toast(sent?"已刪除訊息紀錄":"已刪除草稿");
}
// 推播附圖：先在瀏覽器縮到最長邊 1600px 的 JPG（通常小於 1MB，LINE 預覽圖也能直接用），再上傳到公開的 campaign-images
async function uploadCampaignImage(file,bucket="campaign-images"){
  if(!/^image\/(jpeg|png|webp)$/.test(file.type)) return {error:"圖片請用 JPG、PNG 或 WebP"};
  if(file.size>20*1024*1024) return {error:"圖片太大（超過 20MB），請先縮小"};
  let blob;
  try{
    const bmp=await createImageBitmap(file); const k=Math.min(1,1600/Math.max(bmp.width,bmp.height));
    const cv=document.createElement("canvas"); cv.width=Math.round(bmp.width*k); cv.height=Math.round(bmp.height*k);
    const ctx=cv.getContext("2d"); ctx.fillStyle="#fff"; ctx.fillRect(0,0,cv.width,cv.height); ctx.drawImage(bmp,0,0,cv.width,cv.height);
    blob=await new Promise(r=>cv.toBlob(r,"image/jpeg",0.85));
  }catch{ return {error:"讀不到這張圖片，請換一張"}; }
  if(!live) return {url:await new Promise(r=>{ const fr=new FileReader(); fr.onload=()=>r(fr.result); fr.readAsDataURL(blob); })};
  const path=`${localToday()}/${crypto.randomUUID()}.jpg`;
  const {error}=await supabase.storage.from(bucket).upload(path,blob,{contentType:"image/jpeg",upsert:false});
  if(error) return {error:"圖片上傳失敗："+error.message};
  return {url:supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl};
}
// 活動 DM 網址只接受 https（雲端）或展示版存在瀏覽器裡的 JPG
function safeDmUrl(u){ return typeof u==="string"&&(/^https:\/\/[^\s"'<>]+$/.test(u)||(!live&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(u))); }
function dmBlock(event){
  const imgs=eventImages(event).filter(safeDmUrl);
  if(!imgs.length) return "";
  // 一張張直排往下（第1區C 多圖，最多 8 張）；必讀圖加「必讀」標籤；點任一張可放大
  const must=mustReadUrls(event);
  return imgs.map((u,i)=>`<button type="button" class="event-dm" data-action="zoom-dm" aria-label="放大活動圖片 第 ${i+1} 張"><img src="${escapeHtml(u)}" alt="${escapeHtml(event.title||"")} 活動圖片 ${i+1}">${must.includes(u)?`<span class="dm-badge">必讀</span>`:""}</button>`).join("");
}
// 必讀確認區（放在報名頁左側資訊卡）：每張必讀圖要「開啟閱讀」後才能勾「我已閱讀並同意」；送出時 requiredReadsOk 統一把關
function mustReadConfirm(event){
  const urls=mustReadUrls(event).filter(safeDmUrl);
  if(!urls.length) return "";
  return `<div class="must-read" data-must-read><h3>活動須知（必讀）</h3><p class="muted" style="margin:4px 0 10px">以下內容請點開閱讀後勾選同意，才能完成報名。</p>${urls.map((u,i)=>`<div class="must-read-item"><button type="button" class="secondary small" data-action="read-image" data-mr="${i}" data-url="${escapeHtml(u)}">📄 開啟閱讀 第 ${i+1} 份</button><label class="choice"><input type="checkbox" class="must-read-chk" data-mr="${i}" disabled> 我已閱讀並同意 第 ${i+1} 份</label></div>`).join("")}</div>`;
}
// 報名送出前統一檢查：有必讀圖時，每一份都要已勾「我已閱讀並同意」才放行
function requiredReadsOk(){
  const chks=[...document.querySelectorAll(".must-read-chk")];
  if(chks.some(c=>!c.checked)){ toast("請先點開並勾選所有「活動須知（必讀）」，才能完成報名"); return false; }
  return true;
}
// 輪播：捲動時更新小圓點、點圓點捲到該張。每次 render 後呼叫（DOM 會重建，用 data-wired 防重複綁定）。
function initCarousels(){
  document.querySelectorAll("[data-carousel]").forEach(c=>{
    const track=c.querySelector(".carousel-track"), dots=[...c.querySelectorAll(".carousel-dot")];
    if(!track||!dots.length||c.dataset.wired) return; c.dataset.wired="1";
    const sync=()=>{ const i=Math.round(track.scrollLeft/Math.max(1,track.clientWidth)); dots.forEach((d,k)=>d.classList.toggle("on",k===i)); };
    track.addEventListener("scroll",()=>window.requestAnimationFrame(sync),{passive:true});
    dots.forEach((d,k)=>d.addEventListener("click",()=>track.scrollTo({left:k*track.clientWidth,behavior:"smooth"})));
  });
}
function pickCandidates(){
  const tagSel=[...document.querySelectorAll("#campaignForm [name=pick_tag]:checked")].map(x=>x.value), region=$("#pickRegion")?.value||"", q=($("#pickSearch")?.value||"").trim().toLowerCase();
  return state.contacts.filter(campaignEligible).filter(c=>(!tagSel.length||tagSel.some(t=>(c.tags||[]).includes(t)))&&(!region||(region==="none"?!c.region_id:c.region_id===region))&&(!q||`${c.name} ${c.member_no||""}`.toLowerCase().includes(q)));
}
function renderPickList(){
  const box=$("#pickList"); if(!box) return;
  const list=pickCandidates();
  box.innerHTML=list.length?list.map(c=>`<label class="pick-row"><input type="checkbox" data-pick="${c.id}" ${campaignPick.has(c.id)?"checked":""}><span>${escapeHtml(c.name)}</span><small class="muted">${escapeHtml(c.member_no||"")}・${escapeHtml(regionName(c.region_id))}</small></label>`).join(""):`<p class="muted">沒有符合條件、可以收 LINE 訊息的學員。</p>`;
  updateAudienceCount();
}
function updateAudienceCount(){
  const f=$("#campaignForm"), el=$("#audienceNote"); if(!f||!el) return;
  const audience=f.querySelector("[name=audience]:checked")?.value||"event";
  if(audience==="broadcast"){ el.innerHTML="會群發給<strong>官方帳號的全部好友</strong>（包含還沒加入 CRM 的人），人數以官方帳號好友數為準，會用掉每月的訊息額度。"; return; }
  const n=audience==="selected"?campaignPick.size:campaignRecipients({audience,event_id:f.elements.event_id?.value}).length;
  el.innerHTML=`預計發送 <strong id="audienceCount">${n}</strong> 位。沒綁 LINE、沒同意接收活動訊息或已封鎖的人不會收到，也不會出現在清單。${audience!=="selected"&&!isAdmin()&&who().region_ids?.length?"<br><b>注意：</b>這個人數只算你負責區域內的學員；實際送出時不分區域，會發給所有符合條件的人。":""}`;
}
function eligibleForEvent(eventId){ const ids=new Set(state.registrations.filter(r=>r.event_id===eventId&&!r.cancelled_at).map(r=>r.contact_id)); return state.contacts.filter(c=>ids.has(c.id)&&campaignEligible(c)); }
function reviewCampaign(id){
  const c=state.campaigns.find(x=>x.id===id); if(!canSendCampaign(who(),c,myUserId())) return toast("你不能送出這則訊息");
  const people=campaignRecipients(c), names=isAdmin()||!live, n=names?people.length:Number(c.eligible_count)||0;
  modal(`<h2>${c.status==="pending"?"核准並送出":"最後確認"}</h2>${c.audience==="broadcast"?`<div class="notice">即將<strong>群發給官方帳號的全部好友</strong>（包含還沒加入 CRM 的好友），會用掉官方帳號每月的訊息額度；送出後無法收回。</div>`:`<div class="notice">即將發送給 <strong>${n}</strong> 位已同意且可聯絡的 LINE 好友（${escapeHtml(audienceLabel(c))}）。送出後無法收回。</div>${names?`<details class="tag-box"><summary>收件人名單（${people.length}）</summary><p>${people.map(x=>escapeHtml(x.name)).join("、")||"（沒有人）"}</p></details>`:""}`}<p><strong>${escapeHtml(c.name)}</strong></p>${c.image_url?`<img class="camp-img" src="${escapeHtml(c.image_url)}" alt="附加圖片">`:""}<p>${escapeHtml(c.body)}</p><form id="sendCampaignForm"><button type="button" data-send-id="${c.id}" id="confirmSend">確認送出</button> <button class="secondary" value="cancel">返回</button></form>`);
  $("#confirmSend").onclick=()=>sendCampaign(c,people);
}
// 發送前把訊息裡的網址換成追蹤短網址（/go/?k=…，已換過的跳過），週報用來算點擊率與訂單數；換不成就照原文發送
const shortCode=()=>{ const abc="ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789"; return [...crypto.getRandomValues(new Uint8Array(8))].map(n=>abc[n%abc.length]).join(""); };
async function trackCampaignLinks(c){
  const goBase=`${SITE_BASE}/go/?k=`, map={}, rows=[];
  for(const u of new Set(c.body.match(LINK_RE)||[])){ if(u.startsWith(goBase))continue; const code=shortCode(); map[u]=goBase+code; rows.push({code,campaign_id:c.id,url:addUtm(u,c.id)}); }
  if(!rows.length)return;
  const body=c.body.replace(LINK_RE,m=>map[m]||m); if(body.length>500)return;
  if(live){ const {error}=await supabase.from("campaign_links").insert(rows); if(error)return; const {error:e2}=await supabase.from("message_campaigns").update({body}).eq("id",c.id); if(e2)return; }
  else (state.campaign_links||(state.campaign_links=[])).push(...rows);
  c.body=body;
}
// LINE 審核通知：送審 → 總管理＋核准人員；退回 → 作者。伺服器會自己確認身分與狀態，同一次只發一次。
// 不等結果、失敗也不提示：通知只是提醒，送審／退回本身已經成功。
function notifyReview(campaignId,event){
  if(!live) return;
  supabase.functions.invoke("campaign-notify",{body:{campaignId,event}}).catch(()=>{});
}
// 送審／撤回：寫草稿的人自己的訊息
async function setCampaignStatus(id,status){
  const c=state.campaigns.find(x=>x.id===id), me=myUserId();
  const ok=status==="pending"?canEditCampaign(who(),c,me):Boolean(c&&c.created_by===me&&c.status==="pending");
  if(!ok) return toast("這則訊息目前不能這樣操作");
  if(live){ const {data,error}=await supabase.from("message_campaigns").update({status}).eq("id",id).in("status",status==="pending"?["draft","rejected"]:["pending"]).select("id"); if(error) return toast(error.message); if(!data?.length) return toast("這則訊息剛被處理過，請重新整理"); if(status==="pending") notifyReview(id,"submitted"); await loadLiveData(); }
  else Object.assign(c,{status,...(status==="pending"?{submitted_at:new Date().toISOString()}:{})});
  audit(status==="pending"?"送審 LINE 訊息":"撤回 LINE 訊息",c.name); persist(); render(); toast(status==="pending"?"已送審，等總管理或核准人員送出":"已撤回，可以修改後再送審");
}
function rejectCampaignForm(id){
  const c=state.campaigns.find(x=>x.id===id); if(!canRejectCampaign(who(),c,myUserId())) return toast("你不能退回這則訊息");
  modal(`<h2>退回訊息</h2><p><strong>${escapeHtml(c.name)}</strong></p><form id="rejectCampaignForm"><input type="hidden" name="campaign_id" value="${c.id}"><div class="field"><label>退回原因（作者會看到，300 字以內）</label><textarea name="note" required maxlength="300"></textarea></div><button>確認退回</button></form>`);
}
async function rejectCampaign(data){
  const c=state.campaigns.find(x=>x.id===data.campaign_id), note=String(data.note||"").trim();
  if(!canRejectCampaign(who(),c,myUserId())) return toast("你不能退回這則訊息"); if(!note) return toast("請寫退回原因");
  if(live){ const {error}=await supabase.rpc("reject_campaign",{p_campaign:c.id,p_note:note}); if(error) return toast(error.message); notifyReview(c.id,"rejected"); await loadLiveData(); }
  else Object.assign(c,{status:"rejected",review_note:note.slice(0,300),reviewed_by:myUserId(),reviewed_at:new Date().toISOString()});
  audit("退回 LINE 訊息",c.name); persist(); closeModal(); render(); toast("已退回，作者會看到原因");
}// 每則推播的點擊數：正式站讀 campaign_click_stats；展示版用本機紀錄
function clickStats(){
  if(live)return state.clickStats||[];
  const links=state.campaign_links||[], clicks=state.link_clicks||[], by={};
  for(const l of links){ const s=by[l.campaign_id]||(by[l.campaign_id]={campaign_id:l.campaign_id,clicks:0,v:new Set()}); for(const k of clicks.filter(x=>x.code===l.code)){ s.clicks++; s.v.add(k.visitor); } }
  return Object.values(by).map(s=>({campaign_id:s.campaign_id,clicks:s.clicks,unique_clicks:s.v.size}));
}
async function sendCampaign(c,people){
  $("#confirmSend").disabled=true;
  await trackCampaignLinks(c);
  if(live){ const {data,error}=await supabase.functions.invoke("send-campaign",{body:{campaignId:c.id}}); if(error){$("#confirmSend").disabled=false;return toast(error.message);} c.success_count=data.success;c.failed_count=data.failed; await loadLiveData(); }
  else { c.success_count=c.audience==="broadcast"?1:people.length;c.failed_count=0;c.status="sent";c.sent_at=new Date().toISOString();c.deliveries=c.audience==="broadcast"?[]:people.map(x=>({contact_id:x.id,status:"sent",error_code:null,attempted_at:c.sent_at})); }
  audit("確認並發送 LINE 訊息",c.name);persist();closeModal();render();toast(`已完成：成功 ${c.success_count}、失敗 ${c.failed_count}`);
}
// 資料庫紀錄的操作人：用工作人員名單對出真名；沒有 actor_id 是系統自動，對不到的是學員或已刪除的工作人員
function auditActor(id,staff){ if(!id) return "系統"; return (staff||[]).find(s=>s.user_id===id)?.display_name||"學員／已刪除帳號"; }
// 雲端：staff 列表沒有 id、也沒有 state.as，直接用登入者的名字（以前會誤配到名單第一位）
function audit(action,target){ state.audit.unshift({at:new Date().toLocaleString("zh-TW"),actor:(live?state.display_name:state.staff?.find(s=>s.id===state.as)?.display_name)||"工作人員",action,target}); }
function download(name,content,type){ const blob=new Blob([type.startsWith("text/csv")?"\ufeff"+content:content],{type});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=name;a.click();URL.revokeObjectURL(url);audit("匯出資料",name);persist();toast(`已下載 ${name}`); }

boot();
