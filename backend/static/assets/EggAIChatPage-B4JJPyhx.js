import{c as R,b as ke,r as l,j as e,I as we,K as Re,s as E,O as ze}from"./index-DcRNqz9O.js";import{H as ne}from"./history-vDTLxsDZ.js";import{T as M,X as se}from"./x-B6rvWqTn.js";import{L as oe}from"./loader-fYIzhsVn.js";import{C as Ie}from"./camera-CxqZcSSe.js";import{R as Ce}from"./refresh-cw-Bxqsv9o_.js";import{a as _e,C as Ae}from"./clock-BiEGzPbD.js";import{S as We}from"./sparkles-gMToER1p.js";/**
 * @license lucide-react v0.395.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const le=R("Bot",[["path",{d:"M12 8V4H8",key:"hb8ula"}],["rect",{width:"16",height:"12",x:"4",y:"8",rx:"2",key:"enze0r"}],["path",{d:"M2 14h2",key:"vft8re"}],["path",{d:"M20 14h2",key:"4cs60a"}],["path",{d:"M15 13v2",key:"1xurst"}],["path",{d:"M9 13v2",key:"rq6x2g"}]]);/**
 * @license lucide-react v0.395.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const Fe=R("MessageSquare",[["path",{d:"M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z",key:"1lielz"}]]);/**
 * @license lucide-react v0.395.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const Te=R("Paperclip",[["path",{d:"m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48",key:"1u3ebp"}]]);/**
 * @license lucide-react v0.395.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const De=R("Send",[["path",{d:"m22 2-7 20-4-9-9-4Z",key:"1q3vgg"}],["path",{d:"M22 2 11 13",key:"nzbqef"}]]);/**
 * @license lucide-react v0.395.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const Ee=R("User",[["path",{d:"M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2",key:"975kel"}],["circle",{cx:"12",cy:"7",r:"4",key:"17ys0d"}]]);/**
 * @license lucide-react v0.395.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const U=R("Volume2",[["polygon",{points:"11 5 6 9 2 9 2 15 6 15 11 19 11 5",key:"16drj5"}],["path",{d:"M15.54 8.46a5 5 0 0 1 0 7.07",key:"ltjumu"}],["path",{d:"M19.07 4.93a10 10 0 0 1 0 14.14",key:"1kegas"}]]);/**
 * @license lucide-react v0.395.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const B=R("VolumeX",[["polygon",{points:"11 5 6 9 2 9 2 15 6 15 11 19 11 5",key:"16drj5"}],["line",{x1:"22",x2:"16",y1:"9",y2:"15",key:"1ewh16"}],["line",{x1:"16",x2:"22",y1:"9",y2:"15",key:"5ykzw1"}]]);function q(){const a=new Date,s=a.getFullYear(),h=String(a.getMonth()+1).padStart(2,"0"),i=String(a.getDate()).padStart(2,"0");return`${s}-${h}-${i}`}function ce(a){var y;const s=a.dateStr||q(),h=a.title||"KR Poultry Farm Intelligence Report";let i=`===================================================================
`;i+=`       KR GROUP POULTRY FARM MANAGEMENT SYSTEM
`,i+=`           OFFICIAL FARM INTELLIGENCE REPORT
`,i+=`===================================================================
`,i+=`Report Title : ${h}
`,i+=`Generated At : ${new Date().toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} IST
`,i+=`System       : GioTag AI Vision & Egg Verification System
`,i+=`-------------------------------------------------------------------

`,(y=a.chartData)!=null&&y.metrics&&a.chartData.metrics.length>0&&(i+=`[ KEY PERFORMANCE METRICS ]
`,a.chartData.metrics.forEach(u=>{i+=`• ${String(u.label).padEnd(25)} : ${String(u.value).padStart(8)} ${u.unit||""}
`}),i+=`
-------------------------------------------------------------------

`),i+=`[ REPORT DETAILS & SUMMARY ]
`,i+=`${a.text.replace(/•/g,"- ")}

`,i+=`-------------------------------------------------------------------
`,i+=`Verified by KR Group AI Vision Intelligence Engine.
`,i+=`===================================================================
`;const d=new Blob([i],{type:"text/plain;charset=utf-8"}),g=URL.createObjectURL(d),x=document.createElement("a");x.href=g,x.download=`KR_Farm_Report_${s}.txt`,document.body.appendChild(x),x.click(),document.body.removeChild(x),URL.revokeObjectURL(g)}function Ne(a){var b;const s=a.dateStr||q(),i=[["Report Title",a.title||"KR Poultry Farm Intelligence Report","",""],["Generated At",new Date().toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})+" IST","",""],["System","GioTag KR Poultry Intelligence Platform","",""],["","","",""],["Section","Metric / Item","Value","Unit / Note"]];(b=a.chartData)!=null&&b.metrics&&a.chartData.metrics.length>0&&a.chartData.metrics.forEach(c=>{i.push(["Key Metrics",String(c.label),String(c.value),c.unit||""])}),a.text.split(`
`).map(c=>c.trim()).filter(Boolean).forEach(c=>{if(c.startsWith("•")||c.startsWith("-")){const m=c.replace(/^[•\-]\s*/,"").split(":");m.length>=2?i.push(["Details",m[0].trim(),m.slice(1).join(":").trim(),""]):i.push(["Details",c.replace(/^[•\-]\s*/,""),"",""])}});const g="\uFEFF"+i.map(c=>c.map(m=>`"${m.replace(/"/g,'""')}"`).join(",")).join(`\r
`),x=new Blob([g],{type:"text/csv;charset=utf-8"}),y=URL.createObjectURL(x),u=document.createElement("a");u.href=y,u.download=`KR_Farm_Report_${s}.csv`,document.body.appendChild(u),u.click(),document.body.removeChild(u),URL.revokeObjectURL(y)}function Ve(a){var u;const s=a.dateStr||q(),h=a.title||"KR Poultry Farm Intelligence Report",i=new Date().toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})+" IST",d=window.open("","_blank","width=850,height=950");if(!d){ce(a);return}let g="";(u=a.chartData)!=null&&u.metrics&&a.chartData.metrics.length>0&&(g=`
      <div class="metrics-grid">
        ${a.chartData.metrics.map(b=>`
          <div class="metric-card">
            <div class="metric-label">${b.label}</div>
            <div class="metric-value" style="color: ${b.color||"#0284c7"}">${Number(b.value).toLocaleString()}</div>
            ${b.unit?`<div class="metric-unit">${b.unit}</div>`:""}
          </div>
        `).join("")}
      </div>
    `);const x=a.text.replace(/\n\n/g,"</p><p>").replace(/\n/g,"<br/>").replace(/• (.*?)(<br\/>|<\/p>|$)/g,"<li>$1</li>"),y=`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>${h} - ${s}</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      margin: 0;
      padding: 30px;
      color: #1e293b;
      background: #fff;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 2px solid #0284c7;
      padding-bottom: 16px;
      margin-bottom: 24px;
    }
    .logo-title h1 {
      margin: 0;
      font-size: 20px;
      font-weight: 800;
      color: #0f172a;
      letter-spacing: -0.5px;
    }
    .logo-title .sub {
      margin-top: 4px;
      font-size: 13px;
      color: #64748b;
    }
    .report-badge {
      text-align: right;
    }
    .badge-tag {
      background: #e0f2fe;
      color: #0369a1;
      padding: 4px 10px;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .badge-date {
      margin-top: 5px;
      font-size: 12px;
      color: #64748b;
    }
    .title-banner {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 14px 18px;
      margin-bottom: 20px;
    }
    .title-banner h2 {
      margin: 0;
      font-size: 16px;
      color: #0f172a;
    }
    .metrics-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
      gap: 12px;
      margin-bottom: 24px;
    }
    .metric-card {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 12px;
      text-align: center;
    }
    .metric-label {
      font-size: 11px;
      font-weight: 700;
      color: #64748b;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      margin-bottom: 4px;
    }
    .metric-value {
      font-size: 22px;
      font-weight: 800;
      line-height: 1.1;
    }
    .metric-unit {
      font-size: 11px;
      color: #94a3b8;
      margin-top: 4px;
    }
    .content-box {
      background: #fff;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 18px;
      font-size: 14px;
      line-height: 1.6;
      color: #334155;
    }
    .content-box p {
      margin: 0 0 12px 0;
    }
    .content-box ul {
      margin: 8px 0 16px 20px;
      padding: 0;
    }
    .content-box li {
      margin-bottom: 6px;
    }
    .footer {
      margin-top: 30px;
      padding-top: 14px;
      border-top: 1px solid #e2e8f0;
      display: flex;
      justify-content: space-between;
      font-size: 11px;
      color: #94a3b8;
    }
    @media print {
      body {
        padding: 0;
      }
      .no-print {
        display: none;
      }
    }
  </style>
</head>
<body>
  <div class="header">
    <div class="logo-title">
      <h1>KR GROUP POULTRY FARM</h1>
      <div class="sub">Farm Intelligence & Live Surveillance Portal</div>
    </div>
    <div class="report-badge">
      <span class="badge-tag">Verified Report</span>
      <div class="badge-date">${i}</div>
    </div>
  </div>

  <div class="title-banner">
    <h2>📊 ${h}</h2>
  </div>

  ${g}

  <div class="content-box">
    <p>${x}</p>
  </div>

  <div class="footer">
    <div>GioTag AI Vision Engine • Evidence Integrity Verified</div>
    <div>Page 1 of 1</div>
  </div>

  <script>
    window.onload = function() {
      setTimeout(function() {
        window.print();
      }, 300);
    };
  <\/script>
</body>
</html>`;d.document.open(),d.document.write(y),d.document.close()}const K=a=>a==="high"?"#10b981":a==="medium"?"#f59e0b":"#ef4444",Pe=a=>a.charAt(0).toUpperCase()+a.slice(1),I=()=>Math.random().toString(36).slice(2);function de(a,s=!1){if(!a)return null;if(s)return a;const h=a.split(`
`);return e.jsx("div",{style:{display:"flex",flexDirection:"column",gap:6},children:h.map((i,d)=>{const g=i.trim();if(!g)return e.jsx("div",{style:{height:6}},d);const x=g.startsWith("•")||g.startsWith("- ")||g.startsWith("* "),b=(x?g.replace(/^[•\-\*]\s*/,""):g).split(/(\*\*[^*]+\*\*)/g).map((c,m)=>{if(c.startsWith("**")&&c.endsWith("**")){const w=c.slice(2,-2).trim();return e.jsx("strong",{style:{color:"var(--brand-400, #38bdf8)",fontWeight:700},children:w},m)}return c.replace(/\*{1,3}/g,"")});return x?e.jsxs("div",{style:{display:"flex",alignItems:"flex-start",gap:8,paddingLeft:4,lineHeight:1.5},children:[e.jsx("span",{style:{color:"var(--brand-400, #38bdf8)",fontSize:"1rem",lineHeight:"1.4"},children:"•"}),e.jsx("span",{style:{flex:1},children:b})]},d):e.jsx("div",{style:{lineHeight:1.55},children:b},d)})})}function $e({chart:a}){return a?e.jsxs("div",{className:"in-chat-graph-card",style:{background:"var(--bg-elevated, #1e293b)",border:"1px solid rgba(56, 189, 248, 0.28)",borderRadius:14,padding:"14px 16px",width:"100%",maxWidth:440,boxSizing:"border-box",boxShadow:"0 6px 24px rgba(0,0,0,0.3)",marginTop:8},children:[e.jsxs("div",{style:{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:12},children:[e.jsxs("div",{style:{display:"flex",alignItems:"center",gap:8},children:[e.jsx("div",{style:{width:28,height:28,borderRadius:8,background:"linear-gradient(135deg, rgba(56,189,248,0.25), rgba(99,102,241,0.25))",display:"flex",alignItems:"center",justifyContent:"center"},children:e.jsx(ze,{size:16,color:"var(--brand-400, #38bdf8)"})}),e.jsx("span",{style:{fontSize:"0.88rem",fontWeight:700,color:"var(--text-primary)"},children:a.title})]}),e.jsx("span",{style:{fontSize:"0.68rem",fontWeight:800,color:"var(--brand-400, #38bdf8)",background:"rgba(56,189,248,0.12)",padding:"2px 8px",borderRadius:12,border:"1px solid rgba(56,189,248,0.25)",letterSpacing:"0.5px"},children:"LIVE GRAPH"})]}),a.metrics&&a.metrics.length>0&&e.jsx("div",{style:{display:"grid",gridTemplateColumns:`repeat(${Math.min(a.metrics.length,3)}, 1fr)`,gap:8,marginBottom:14},children:a.metrics.map((s,h)=>e.jsxs("div",{style:{background:"rgba(0,0,0,0.3)",border:`1px solid ${s.color}35`,borderRadius:10,padding:"8px 10px",textAlign:"center"},children:[e.jsx("div",{style:{fontSize:"0.66rem",color:"var(--text-muted, #94a3b8)",fontWeight:600,textTransform:"uppercase",marginBottom:2},children:s.label}),e.jsx("div",{style:{fontSize:"1.15rem",fontWeight:800,color:s.color,lineHeight:1.1},children:typeof s.value=="number"?s.value.toLocaleString():s.value}),s.unit&&e.jsx("div",{style:{fontSize:"0.65rem",color:"var(--text-muted, #94a3b8)",fontWeight:500,marginTop:2},children:s.unit})]},h))}),a.bars&&a.bars.length>0&&e.jsx("div",{style:{display:"flex",flexDirection:"column",gap:10},children:a.bars.map((s,h)=>{const i=Math.min(100,Math.max(6,Math.round(s.value/(s.max||1)*100)));return e.jsxs("div",{children:[e.jsxs("div",{style:{display:"flex",justifyContent:"space-between",fontSize:"0.74rem",marginBottom:4,fontWeight:600},children:[e.jsx("span",{style:{color:"var(--text-secondary, #cbd5e1)"},children:s.label}),e.jsx("span",{style:{color:s.color,fontWeight:700},children:s.value.toLocaleString()})]}),e.jsx("div",{style:{height:8,width:"100%",background:"rgba(255,255,255,0.08)",borderRadius:6,overflow:"hidden",position:"relative"},children:e.jsx("div",{style:{height:"100%",width:`${i}%`,background:`linear-gradient(90deg, ${s.color}88, ${s.color})`,borderRadius:6,boxShadow:`0 0 10px ${s.color}66`,transition:"width 0.6s cubic-bezier(0.4, 0, 0.2, 1)"}})})]},h)})})]}):null}function He(a){return a?a.replace(/[•\-\*]\s+/g,". ").replace(/\bapprox\b/gi,"approximately").replace(/\bvs\b/gi,"versus").replace(/\b(\d+)\s*nov\b/gi,"$1 November").replace(/\b(\d+)\s*dec\b/gi,"$1 December").replace(/[*_#`~]/g,"").replace(/[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F1E6}-\u{1F1FF}]/gu,"").replace(/\(([^)]+)\)/g,", $1,").replace(/\s+/g," ").replace(/,\s*,/g,",").replace(/\.\s*\./g,".").replace(/\s*([.,?!])\s*/g,"$1 ").trim():""}function Ye(){var ie;const{t:a,i18n:s}=ke(),[h,i]=l.useState([{id:I(),role:"assistant",text:`👋 Hello there! I am your friendly KR Poultry Farm AI partner, here to assist you with all our farm intelligence.

Feel free to ask me anything in plain English:
• "What is today's verified egg and tray count?"
• "How many hens are tracked today?"
• "Were any suspicious evidence files uploaded?"
• "Show me yesterday's egg inventory report"

You can also upload or capture egg tray photos anytime, and I will count them live for you! How can I help you today? 🥚📦📊`}]),[d,g]=l.useState(null),[x,y]=l.useState(null),[u,b]=l.useState(null),[c,m]=l.useState(""),[w,O]=l.useState(!1),[pe,F]=l.useState(!1),[C,N]=l.useState([]),[G,Y]=l.useState(!1),[S,ge]=l.useState(()=>{const t=localStorage.getItem("egg_ai_auto_voice");return t!==null?t==="true":!0}),[z,X]=l.useState(()=>localStorage.getItem("egg_ai_voice_tone")||"cute"),[k,V]=l.useState(()=>localStorage.getItem("egg_ai_lang")||"auto"),[v,T]=l.useState(null),[Z,ue]=l.useState([]);l.useEffect(()=>{if(typeof window>"u"||!window.speechSynthesis)return;const t=()=>{const r=window.speechSynthesis.getVoices();r&&r.length>0&&ue(r)};return t(),window.speechSynthesis.onvoiceschanged=t,()=>{typeof window<"u"&&window.speechSynthesis&&(window.speechSynthesis.onvoiceschanged=null,window.speechSynthesis.cancel())}},[]);const P=()=>{typeof window<"u"&&window.speechSynthesis&&window.speechSynthesis.cancel(),T(null)},$=(t,r)=>{if(typeof window>"u"||!window.speechSynthesis)return;window.speechSynthesis.cancel();const p=He(t);if(!p)return;T(r||"active");const n=new SpeechSynthesisUtterance(p);n.lang="en-US",z==="cute"?(n.pitch=1.25,n.rate=1.02):z==="friendly"?(n.pitch=1.08,n.rate=1):(n.pitch=1,n.rate=.95);const f=Z.length>0?Z:window.speechSynthesis.getVoices(),j=f.filter(o=>o.lang.startsWith("en")),_=j.find(o=>/Jenny|Aria/i.test(o.name))||j.find(o=>/Google UK English Female|Google US English/i.test(o.name))||j.find(o=>/Samantha|Victoria|Zira/i.test(o.name))||j.find(o=>/Natural|Neural/i.test(o.name))||j.find(o=>/female/i.test(o.name))||j.find(o=>!/David|Desktop/i.test(o.name))||j[0]||f[0];_&&(n.voice=_),n.onend=()=>{T(null)},n.onerror=()=>{T(null)},window.speechSynthesis.speak(n)};l.useEffect(()=>()=>{typeof window<"u"&&window.speechSynthesis&&window.speechSynthesis.cancel()},[]);const J=l.useRef(null),Q=l.useRef(null),ee=l.useRef(null),he=l.useRef(null),D=async()=>{try{Y(!0);const t=await E.getChatHistoryDaily();Array.isArray(t.data)&&N(t.data)}catch(t){console.error("Error fetching chat history:",t)}finally{Y(!1)}};l.useEffect(()=>{D()},[]),l.useEffect(()=>{var t;(t=ee.current)==null||t.scrollIntoView({behavior:"smooth"})},[h]);const te=t=>{var p;const r=(p=t.target.files)==null?void 0:p[0];r&&(g(r),y(URL.createObjectURL(r)),t.target.value="")},xe=()=>{g(null),y(null)},be=()=>{b(null),g(null),y(null),i([{id:I(),role:"assistant",text:"🔄 Session cleared. Upload a new image or ask a question to start fresh."}])},ye=async(t,r)=>{r&&r.stopPropagation();try{await E.deleteChatHistory(t),N(p=>p.map(n=>({...n,conversations:n.conversations.filter(f=>f.id!==t),total_messages:n.conversations.filter(f=>f.id!==t).length})).filter(n=>n.total_messages>0))}catch(p){console.error("Failed to delete history item:",p)}},fe=async()=>{if(window.confirm("Are you sure you want to clear all saved chat history?"))try{await E.clearChatHistory(),N([])}catch(t){console.error("Failed to clear chat history:",t)}},me=t=>{let r,p;if(t.structured_data)try{const n=JSON.parse(t.structured_data);n.chart_data&&(p=n.chart_data),n.analysis?r=n.analysis:n.egg_count!==void 0&&(r=n)}catch{}i(n=>[...n,{id:I(),role:"user",text:t.user_message},{id:I(),role:"assistant",text:t.assistant_reply,analysis:r,chart_data:p}]),F(!1)},ae=async t=>{var j,_;const r=t.trim();if(!r&&!d)return;const p=d||u,n={id:I(),role:"user",text:r||"(image attached)",imagePreview:x||void 0},f={id:I(),role:"assistant",text:"",loading:!0};i(o=>[...o,n,f]),m(""),O(!0),d&&b(d),g(null),y(null);try{const o=new FormData;o.append("message",r||"Please analyze this image."),o.append("language",k),p&&o.append("image",p);const H=await E.chatAnalyze(o),{reply:A,analysis:W,chart_data:je}=H.data;i(Se=>Se.map(L=>L.id===f.id?{...L,text:A,analysis:W||void 0,chart_data:je||void 0,loading:!1}:L)),S&&A&&$(A,f.id),D()}catch(o){const H=((_=(j=o.response)==null?void 0:j.data)==null?void 0:_.detail)||"Unable to process your request. Please try again.";i(A=>A.map(W=>W.id===f.id?{...W,text:`❌ ${H}`,loading:!1}:W))}finally{O(!1)}},re=()=>{ae(c)},ve=t=>{t.key==="Enter"&&!t.shiftKey&&(t.preventDefault(),re())};return e.jsxs("div",{className:"ai-vision-chat-layout",children:[e.jsxs("header",{className:"page-header ai-chat-header",style:{flexShrink:0},children:[e.jsxs("div",{className:"ai-chat-header-top",children:[e.jsxs("div",{style:{display:"flex",alignItems:"center",gap:10},children:[e.jsx("div",{className:"page-icon-wrapper",style:{background:"var(--brand-500)",width:34,height:34},children:e.jsx(le,{size:18,color:"white"})}),e.jsxs("div",{children:[e.jsxs("div",{style:{display:"flex",alignItems:"center",gap:6},children:[e.jsx("h1",{className:"page-title",style:{fontSize:"1.05rem",margin:0},children:a("aiVisionChat.title","AI Vision Chat")}),e.jsx("span",{style:{width:7,height:7,borderRadius:"50%",background:"#10b981",boxShadow:"0 0 6px #10b981"}})]}),e.jsx("p",{className:"page-subtitle ai-chat-subtitle",style:{fontSize:"0.74rem",margin:0},children:a("aiVisionChat.subtitle","Daily egg counts, hen flock tracking, suspicious evidence & date-wise reports")})]})]}),e.jsxs("div",{style:{display:"flex",alignItems:"center",gap:6},children:[e.jsxs("button",{className:"btn btn-secondary btn-sm",onClick:()=>{F(!0),D()},title:"View saved day-by-day chat history",style:{display:"flex",alignItems:"center",gap:5,fontWeight:600,padding:"5px 9px"},children:[e.jsx(ne,{size:14,color:"var(--brand-400, #38bdf8)"}),e.jsx("span",{className:"desktop-only",children:a("aiVisionChat.chatHistory","History")}),C.length>0&&e.jsx("span",{style:{background:"var(--brand-500)",color:"white",borderRadius:10,padding:"0 5px",fontSize:"0.68rem",fontWeight:700},children:C.reduce((t,r)=>t+r.total_messages,0)})]}),e.jsx("button",{className:"btn btn-secondary btn-sm",onClick:be,title:"Clear current screen messages",style:{padding:"5px 9px"},children:e.jsx(M,{size:14})})]})]}),e.jsxs("div",{className:"ai-chat-controls-bar",children:[e.jsxs("div",{style:{display:"flex",background:"var(--bg-elevated, #1e293b)",borderRadius:20,padding:2,border:"1px solid var(--border-subtle, rgba(255,255,255,0.12))",gap:2,flexShrink:0},children:[e.jsx("button",{type:"button",onClick:()=>{V("auto"),localStorage.setItem("egg_ai_lang","auto")},style:{padding:"3px 8px",borderRadius:14,border:"none",fontSize:"0.72rem",fontWeight:700,cursor:"pointer",background:k==="auto"?"var(--brand-500, #38bdf8)":"transparent",color:k==="auto"?"#fff":"var(--text-muted, #94a3b8)",transition:"all 0.2s"},title:"Automatically identify English or Tanglish",children:"🌐 Auto"}),e.jsx("button",{type:"button",onClick:()=>{V("en"),localStorage.setItem("egg_ai_lang","en")},style:{padding:"3px 8px",borderRadius:14,border:"none",fontSize:"0.72rem",fontWeight:700,cursor:"pointer",background:k==="en"?"var(--brand-500, #38bdf8)":"transparent",color:k==="en"?"#fff":"var(--text-muted, #94a3b8)",transition:"all 0.2s"},title:"Speak & reply in English",children:"🇬🇧 English"}),e.jsx("button",{type:"button",onClick:()=>{V("tanglish"),localStorage.setItem("egg_ai_lang","tanglish")},style:{padding:"3px 8px",borderRadius:14,border:"none",fontSize:"0.72rem",fontWeight:700,cursor:"pointer",background:k==="tanglish"?"var(--brand-500, #38bdf8)":"transparent",color:k==="tanglish"?"#fff":"var(--text-muted, #94a3b8)",transition:"all 0.2s"},title:"Speak & reply in pure Tamil (in English script)",children:"🇮🇳 Tanglish"})]}),e.jsxs("div",{style:{display:"flex",background:"var(--bg-elevated, #1e293b)",borderRadius:20,padding:2,border:"1px solid var(--border-subtle, rgba(255,255,255,0.12))",gap:2,flexShrink:0},children:[e.jsx("button",{type:"button",onClick:()=>{X("cute"),localStorage.setItem("egg_ai_voice_tone","cute")},style:{padding:"3px 8px",borderRadius:14,border:"none",fontSize:"0.72rem",fontWeight:700,cursor:"pointer",background:z==="cute"?"linear-gradient(135deg, #ec4899, #d946ef)":"transparent",color:z==="cute"?"#fff":"var(--text-muted, #94a3b8)",transition:"all 0.2s"},title:"Sweet, cute cheerful voice",children:"🌸 Cute"}),e.jsx("button",{type:"button",onClick:()=>{X("friendly"),localStorage.setItem("egg_ai_voice_tone","friendly")},style:{padding:"3px 8px",borderRadius:14,border:"none",fontSize:"0.72rem",fontWeight:700,cursor:"pointer",background:z==="friendly"?"var(--brand-500, #38bdf8)":"transparent",color:z==="friendly"?"#fff":"var(--text-muted, #94a3b8)",transition:"all 0.2s"},title:"Warm, friendly natural voice",children:"🌟 Friendly"})]}),e.jsxs("button",{type:"button",className:`btn btn-sm ${S?"btn-primary":"btn-secondary"}`,onClick:()=>{const t=!S;ge(t),localStorage.setItem("egg_ai_auto_voice",String(t)),t||P()},title:S?"Voice narration is ON (Click to Mute)":"Voice narration is OFF (Click to Unmute)",style:{display:"flex",alignItems:"center",gap:5,fontWeight:600,fontSize:"0.72rem",padding:"3px 8px",borderRadius:14,flexShrink:0,background:S?"linear-gradient(135deg, #10b981, #059669)":void 0,borderColor:S?"#10b981":void 0,color:S?"#fff":void 0},children:[S?e.jsx(U,{size:13}):e.jsx(B,{size:13}),e.jsx("span",{children:S?"Voice: ON":"Voice: OFF"})]}),u&&e.jsxs("div",{style:{display:"flex",alignItems:"center",gap:5,padding:"3px 8px",background:"rgba(59,130,246,0.12)",borderRadius:14,fontSize:"0.72rem",color:"var(--brand-400)",border:"1px solid rgba(59,130,246,0.25)",flexShrink:0},children:[e.jsx(we,{size:12}),e.jsx("span",{children:"Image loaded"})]})]})]}),e.jsxs("div",{className:"ai-chat-messages-container",style:{flex:1,overflowY:"auto",padding:"8px 0 16px",display:"flex",flexDirection:"column",gap:16},children:[h.map(t=>e.jsxs("div",{style:{display:"flex",gap:10,alignItems:"flex-start",flexDirection:t.role==="user"?"row-reverse":"row"},children:[e.jsx("div",{className:"chat-avatar",style:{width:34,height:34,borderRadius:"50%",flexShrink:0,display:"flex",alignItems:"center",justifyContent:"center",background:t.role==="assistant"?"linear-gradient(135deg, var(--brand-500), var(--brand-700))":"var(--bg-elevated)",border:t.role==="user"?"1px solid var(--border-subtle)":"none"},children:t.role==="assistant"?e.jsx(le,{size:18,color:"white"}):e.jsx(Ee,{size:18,color:"var(--text-secondary)"})}),e.jsxs("div",{className:"chat-bubble-container",style:{maxWidth:"78%",display:"flex",flexDirection:"column",gap:8,alignItems:t.role==="user"?"flex-end":"flex-start"},children:[t.imagePreview&&e.jsx("img",{src:t.imagePreview,alt:"Attached",style:{maxWidth:200,maxHeight:160,objectFit:"cover",borderRadius:10,border:"1px solid var(--border-subtle)"}}),e.jsx("div",{style:{padding:"12px 16px",borderRadius:t.role==="user"?"16px 16px 4px 16px":"16px 16px 16px 4px",background:t.role==="user"?"var(--brand-500)":"var(--bg-elevated)",color:t.role==="user"?"#fff":"var(--text-primary)",border:t.role==="assistant"?"1px solid var(--border-subtle)":"none",fontSize:"0.9rem",lineHeight:1.6,wordBreak:"break-word",minWidth:60},children:t.loading?e.jsxs("span",{style:{display:"flex",alignItems:"center",gap:8,color:"var(--text-muted)"},children:[e.jsx(oe,{size:14,className:"spinner"}),"Analyzing…"]}):de(t.text,t.role==="user")}),t.role==="assistant"&&!t.loading&&t.text&&e.jsxs("div",{style:{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap",marginTop:-2},children:[e.jsx("button",{type:"button",onClick:()=>{v===t.id?P():$(t.text,t.id)},title:v===t.id?"Stop speaking":"Listen to this reply aloud",style:{background:v===t.id?"rgba(239,68,68,0.15)":"rgba(255,255,255,0.06)",border:v===t.id?"1px solid #ef4444":"1px solid var(--border-subtle)",borderRadius:14,padding:"3px 10px",fontSize:"0.74rem",color:v===t.id?"#ef4444":"var(--text-secondary)",cursor:"pointer",display:"flex",alignItems:"center",gap:5,fontWeight:600,transition:"all 0.2s"},children:v===t.id?e.jsxs(e.Fragment,{children:[e.jsx(B,{size:13,color:"#ef4444"}),e.jsx("span",{children:"Stop Voice"})]}):e.jsxs(e.Fragment,{children:[e.jsx(U,{size:13,color:"var(--brand-400, #38bdf8)"}),e.jsx("span",{children:"Listen Voice"})]})}),e.jsxs("div",{style:{display:"inline-flex",alignItems:"center",background:"rgba(255,255,255,0.05)",border:"1px solid var(--border-subtle)",borderRadius:14,padding:"2px 6px",gap:4},children:[e.jsxs("span",{style:{display:"flex",alignItems:"center",gap:3,fontSize:"0.72rem",fontWeight:700,color:"var(--text-muted, #94a3b8)",marginRight:2},children:[e.jsx(Re,{size:12,color:"var(--brand-400, #38bdf8)"}),e.jsx("span",{children:"Download:"})]}),e.jsx("button",{type:"button",onClick:()=>{var r;return Ve({title:((r=t.chart_data)==null?void 0:r.title)||"KR Farm Intelligence Report",text:t.text,chartData:t.chart_data})},title:"Print or Save as PDF",style:{background:"rgba(56,189,248,0.12)",border:"1px solid rgba(56,189,248,0.3)",borderRadius:10,padding:"2px 7px",fontSize:"0.7rem",fontWeight:700,color:"#38bdf8",cursor:"pointer",transition:"all 0.15s"},children:"📄 PDF"}),e.jsx("button",{type:"button",onClick:()=>{var r;return Ne({title:((r=t.chart_data)==null?void 0:r.title)||"KR Farm Intelligence Report",text:t.text,chartData:t.chart_data})},title:"Download Spreadsheet CSV",style:{background:"rgba(16,185,129,0.12)",border:"1px solid rgba(16,185,129,0.3)",borderRadius:10,padding:"2px 7px",fontSize:"0.7rem",fontWeight:700,color:"#10b981",cursor:"pointer",transition:"all 0.15s"},children:"📊 CSV"}),e.jsx("button",{type:"button",onClick:()=>{var r;return ce({title:((r=t.chart_data)==null?void 0:r.title)||"KR Farm Intelligence Report",text:t.text,chartData:t.chart_data})},title:"Download Formatted Text",style:{background:"rgba(148,163,184,0.12)",border:"1px solid rgba(148,163,184,0.3)",borderRadius:10,padding:"2px 7px",fontSize:"0.7rem",fontWeight:700,color:"#cbd5e1",cursor:"pointer",transition:"all 0.15s"},children:"📝 TXT"})]})]}),t.chart_data&&!t.loading&&e.jsx($e,{chart:t.chart_data}),t.analysis&&!t.loading&&e.jsxs("div",{className:"in-chat-analysis-card",style:{background:"var(--bg-elevated)",border:"1px solid var(--border-subtle)",borderRadius:12,padding:14,width:"100%",maxWidth:340,boxSizing:"border-box"},children:[e.jsx("div",{style:{fontSize:"0.72rem",fontWeight:700,color:"var(--text-muted)",textTransform:"uppercase",letterSpacing:"0.6px",marginBottom:10},children:"AI Analysis Result"}),e.jsxs("div",{style:{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:12},children:[e.jsxs("div",{style:{background:"rgba(59,130,246,0.1)",border:"1px solid rgba(59,130,246,0.2)",borderRadius:8,padding:"8px 12px",textAlign:"center"},children:[e.jsx("div",{style:{fontSize:"0.7rem",color:"var(--brand-400)",fontWeight:600,marginBottom:2},children:"EGGS"}),e.jsx("div",{style:{fontSize:"1.6rem",fontWeight:"bold",color:"var(--text-primary)",lineHeight:1},children:t.analysis.egg_count})]}),e.jsxs("div",{style:{background:"rgba(16,185,129,0.1)",border:"1px solid rgba(16,185,129,0.2)",borderRadius:8,padding:"8px 12px",textAlign:"center"},children:[e.jsx("div",{style:{fontSize:"0.7rem",color:"#10b981",fontWeight:600,marginBottom:2},children:"TRAYS"}),e.jsx("div",{style:{fontSize:"1.6rem",fontWeight:"bold",color:"var(--text-primary)",lineHeight:1},children:t.analysis.tray_count})]})]}),t.analysis.tray_count>0&&e.jsx("div",{style:{marginBottom:8},children:[{label:"🟢 Green Plastic",key:"green_plastic"},{label:"📦 Paper/Cardboard",key:"paper_cardboard"},{label:"🔵 Other",key:"other"},{label:"❓ Unknown",key:"unknown"}].map(({label:r,key:p})=>{const n=t.analysis.tray_types[p];return n===0?null:e.jsxs("div",{style:{display:"flex",justifyContent:"space-between",fontSize:"0.8rem",padding:"3px 0",color:"var(--text-secondary)"},children:[e.jsx("span",{children:r}),e.jsx("span",{style:{fontWeight:700,color:"var(--text-primary)"},children:n})]},p)})}),e.jsxs("span",{style:{background:`${K(t.analysis.confidence)}20`,color:K(t.analysis.confidence),border:`1px solid ${K(t.analysis.confidence)}40`,borderRadius:5,padding:"3px 8px",fontSize:"0.75rem",fontWeight:600},children:["Confidence: ",Pe(t.analysis.confidence)]}),t.analysis.notes&&e.jsx("div",{style:{marginTop:8,fontSize:"0.78rem",color:"var(--text-muted)",lineHeight:1.5,borderLeft:"2px solid var(--brand-500)",paddingLeft:8},children:t.analysis.notes})]})]})]},t.id)),e.jsx("div",{ref:ee})]}),e.jsxs("div",{className:"ai-chat-input-area",style:{flexShrink:0,borderTop:"1px solid var(--border-subtle)",paddingTop:14},children:[e.jsx("div",{className:"ai-chat-suggestions",style:{display:"flex",gap:8,overflowX:"auto",paddingBottom:10,scrollbarWidth:"none",msOverflowStyle:"none"},children:(k==="tanglish"||k==="auto"?[{label:"🥚 Inraiya Muttai Ennikkai",query:"Inraiya thedhiyil total egg and tray count evolo?"},{label:"🐔 Inraiya Kozhi Kankaanipu",query:"Inraiya live hen tracking count evolo?"},{label:"⚠️ Sandhega Aavanangal",query:"Suspicious evidence yaru upload panna?"},{label:"📊 Pannai Muzhu Arikkai",query:"Pannaiyin muzhu vivara report arikkai sollunga"},{label:"📅 27 Nov Arikkai",query:"27 Nov thedhiyil egg count evolo?"}]:[{label:"🥚 Today Egg Count",query:"What is today's total egg and tray count?"},{label:"🐔 Today Hen Count",query:"What is today's hen tracking count?"},{label:"⚠️ Suspicious Evidence",query:"Who uploaded suspicious evidence images and what was flagged?"},{label:"📊 All Reports Summary",query:"Give me a complete farm report summary"},{label:"📅 27 Nov Report",query:"What was the egg and hen count on 27 Nov?"}]).map(t=>e.jsx("button",{type:"button",disabled:w,onClick:()=>ae(t.query),style:{whiteSpace:"nowrap",padding:"6px 14px",borderRadius:20,border:"1px solid var(--border-subtle, rgba(255,255,255,0.15))",background:"var(--bg-elevated)",color:"var(--text-secondary)",fontSize:"0.8rem",fontWeight:600,cursor:"pointer",transition:"all 0.2s",flexShrink:0},children:t.label},t.label))}),x&&e.jsxs("div",{style:{display:"flex",alignItems:"center",gap:10,padding:"6px 12px",background:"var(--bg-elevated)",borderRadius:8,marginBottom:8,border:"1px solid var(--border-subtle)",width:"fit-content"},children:[e.jsx("img",{src:x,alt:"Preview",style:{width:36,height:36,objectFit:"cover",borderRadius:4}}),e.jsx("span",{style:{fontSize:"0.8rem",color:"var(--text-secondary)"},children:d==null?void 0:d.name}),e.jsx("button",{type:"button",onClick:xe,style:{background:"none",border:"none",cursor:"pointer",color:"var(--text-muted)",display:"flex",alignItems:"center",padding:2},children:e.jsx(se,{size:14})})]}),e.jsxs("div",{className:"ai-chat-input-bar",children:[e.jsx("button",{type:"button",className:"btn btn-secondary chat-attach-btn",onClick:()=>{var t;return(t=J.current)==null?void 0:t.click()},disabled:w,title:"Attach an image from files",children:e.jsx(Te,{size:18})}),e.jsx("input",{ref:J,type:"file",accept:"image/jpeg,image/png,image/webp,image/jpg",onChange:te,style:{display:"none"}}),e.jsx("button",{type:"button",className:"btn btn-secondary chat-attach-btn",onClick:()=>{var t;return(t=Q.current)==null?void 0:t.click()},disabled:w,title:"Take a photo with camera",children:e.jsx(Ie,{size:18})}),e.jsx("input",{ref:Q,type:"file",accept:"image/*",capture:"environment",onChange:te,style:{display:"none"}}),e.jsx("textarea",{ref:he,id:"chat-message-input",value:c,onChange:t=>m(t.target.value),onKeyDown:ve,placeholder:u||d?(ie=s.language)!=null&&ie.startsWith("ta")?"படத்தைப் பற்றி கேளுங்கள்… (Enter)":"Ask about the image… (Enter to send)":a("aiVisionChat.inputPlaceholder","Ask anything about eggs, hens, reports, or attach an image…"),disabled:w,rows:1,className:"chat-textarea"}),e.jsx("button",{id:"chat-send-button",className:"btn btn-primary chat-send-btn",onClick:re,disabled:w||!c.trim()&&!d,title:"Send message",children:w?e.jsx(oe,{size:16,className:"spinner"}):e.jsx(De,{size:16})})]})]}),pe&&e.jsx("div",{style:{position:"fixed",top:0,left:0,right:0,bottom:0,zIndex:999,display:"flex",justifyContent:"flex-end",background:"rgba(0, 0, 0, 0.65)",backdropFilter:"blur(3px)"},onClick:()=>F(!1),children:e.jsxs("div",{style:{width:"min(500px, 94vw)",height:"100%",background:"var(--bg-surface, #0f172a)",borderLeft:"1px solid var(--border-subtle, rgba(255,255,255,0.1))",display:"flex",flexDirection:"column",boxShadow:"-8px 0 32px rgba(0,0,0,0.5)"},onClick:t=>t.stopPropagation(),children:[e.jsxs("div",{style:{padding:"18px 20px",borderBottom:"1px solid var(--border-subtle)",display:"flex",alignItems:"center",justifyContent:"space-between",background:"var(--bg-elevated, #1e293b)"},children:[e.jsxs("div",{style:{display:"flex",alignItems:"center",gap:10},children:[e.jsx(ne,{size:20,color:"var(--brand-400, #38bdf8)"}),e.jsxs("div",{children:[e.jsx("h3",{style:{margin:0,fontSize:"1.05rem",fontWeight:700,color:"var(--text-primary)"},children:"AI Chat History"}),e.jsx("p",{style:{margin:0,fontSize:"0.75rem",color:"var(--text-muted)"},children:"Saved questions & reports day-by-day"})]})]}),e.jsxs("div",{style:{display:"flex",alignItems:"center",gap:8},children:[e.jsx("button",{type:"button",onClick:D,disabled:G,title:"Refresh history",style:{background:"none",border:"none",cursor:"pointer",color:"var(--text-secondary)",padding:6,borderRadius:6},children:e.jsx(Ce,{size:16,className:G?"spinner":""})}),C.length>0&&e.jsx("button",{type:"button",onClick:fe,title:"Clear all chat history",style:{background:"none",border:"none",cursor:"pointer",color:"#ef4444",padding:6,borderRadius:6},children:e.jsx(M,{size:16})}),e.jsx("button",{type:"button",onClick:()=>F(!1),style:{background:"none",border:"none",cursor:"pointer",color:"var(--text-primary)",padding:6,borderRadius:6},children:e.jsx(se,{size:20})})]})]}),e.jsx("div",{style:{flex:1,overflowY:"auto",padding:"16px 20px",display:"flex",flexDirection:"column",gap:18},children:C.length===0?e.jsxs("div",{style:{textAlign:"center",padding:"50px 20px",color:"var(--text-muted)"},children:[e.jsx(Fe,{size:44,style:{margin:"0 auto 12px",opacity:.4}}),e.jsx("div",{style:{fontSize:"1rem",fontWeight:600,color:"var(--text-primary)",marginBottom:6},children:"No Saved History Yet"}),e.jsx("div",{style:{fontSize:"0.85rem"},children:"Ask questions or request farm counts in the chat, and your queries will be automatically saved here grouped by date!"})]}):C.map(t=>e.jsxs("div",{style:{background:"var(--bg-elevated, #1e293b)",borderRadius:12,border:"1px solid var(--border-subtle)",overflow:"hidden"},children:[e.jsxs("div",{style:{padding:"10px 14px",background:"rgba(59,130,246,0.08)",borderBottom:"1px solid var(--border-subtle)",display:"flex",alignItems:"center",justifyContent:"space-between"},children:[e.jsxs("div",{style:{display:"flex",alignItems:"center",gap:8,fontSize:"0.85rem",fontWeight:700,color:"var(--brand-400)"},children:[e.jsx(_e,{size:14}),e.jsx("span",{children:t.formatted_date})]}),e.jsxs("span",{style:{fontSize:"0.72rem",background:"rgba(255,255,255,0.1)",padding:"2px 8px",borderRadius:10,color:"var(--text-secondary)",fontWeight:600},children:[t.total_messages," query(ies)"]})]}),e.jsx("div",{style:{display:"flex",flexDirection:"column"},children:t.conversations.map(r=>e.jsxs("div",{style:{padding:"12px 14px",borderBottom:"1px solid var(--border-subtle)",display:"flex",flexDirection:"column",gap:8},children:[e.jsxs("div",{style:{display:"flex",alignItems:"center",justifyContent:"space-between"},children:[e.jsxs("div",{style:{display:"flex",alignItems:"center",gap:6,fontSize:"0.72rem",color:"var(--text-muted)"},children:[e.jsx(Ae,{size:12}),e.jsx("span",{children:r.time}),r.has_image&&e.jsx("span",{style:{background:"rgba(59,130,246,0.15)",color:"var(--brand-400)",borderRadius:4,padding:"1px 5px",fontSize:"0.68rem"},children:"📷 Image"})]}),e.jsx("button",{type:"button",onClick:p=>ye(r.id,p),title:"Delete this query from history",style:{background:"none",border:"none",cursor:"pointer",color:"var(--text-muted)",padding:2},children:e.jsx(M,{size:13})})]}),e.jsxs("div",{style:{fontSize:"0.85rem",fontWeight:600,color:"var(--text-primary)",display:"flex",gap:6},children:[e.jsx("span",{style:{color:"var(--brand-400)"},children:"Q:"}),e.jsx("span",{children:r.user_message})]}),e.jsx("div",{style:{fontSize:"0.8rem",color:"var(--text-secondary)",background:"var(--bg-surface, #0f172a)",padding:"8px 10px",borderRadius:8,maxHeight:140,overflowY:"auto",lineHeight:1.5},children:de(r.assistant_reply)}),e.jsxs("div",{style:{display:"flex",alignItems:"center",gap:12},children:[e.jsxs("button",{type:"button",onClick:()=>me(r),style:{alignSelf:"flex-start",background:"none",border:"none",cursor:"pointer",color:"var(--brand-400)",fontSize:"0.75rem",fontWeight:600,padding:"2px 0",display:"flex",alignItems:"center",gap:4},children:[e.jsx(We,{size:12}),"Load into chat view"]}),e.jsxs("button",{type:"button",onClick:()=>{v===r.id?P():$(r.assistant_reply,r.id)},style:{alignSelf:"flex-start",background:"none",border:"none",cursor:"pointer",color:v===r.id?"#ef4444":"var(--text-secondary)",fontSize:"0.75rem",fontWeight:600,padding:"2px 0",display:"flex",alignItems:"center",gap:4},children:[v===r.id?e.jsx(B,{size:12}):e.jsx(U,{size:12}),e.jsx("span",{children:v===r.id?"Stop Voice":"Listen Voice"})]})]})]},r.id))})]},t.date))})]})})]})}export{Ye as default};
