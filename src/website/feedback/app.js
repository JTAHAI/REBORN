"use strict";
const $=id=>document.getElementById(id);
let current={markdown:"",json:null};
function val(id){return ($(id).value||"").trim();}
function slug(s){return (s||"reborn-feedback").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,70)||"reborn-feedback";}
function build(){
 const now=new Date().toISOString();
 const report={
  project:"99½ REBORN",build:"0.39.0-thermal-governor-p042",pass:16,createdAt:now,
  title:val('fb-title')||'Untitled feedback',severity:val('fb-severity'),area:val('fb-area'),
  actual:val('fb-actual'),steps:val('fb-steps'),expected:val('fb-expected'),deviceBrowser:val('fb-browser'),launchCheck:val('fb-launch'),
  localOnly:true,uploadedBySite:false
 };
 const md=`# ${report.title}\n\n`+
 `**Build:** ${report.build}\n**Severity:** ${report.severity}\n**Area:** ${report.area}\n**Created:** ${report.createdAt}\n\n`+
 `## What happened\n${report.actual||'_Not provided_'}\n\n`+
 `## Steps to reproduce\n${report.steps||'_Not provided_'}\n\n`+
 `## Expected result\n${report.expected||'_Not provided_'}\n\n`+
 `## Device / browser\n${report.deviceBrowser||'_Not provided_'}\n\n`+
 `## Launch Check / notes\n${report.launchCheck||'_Not provided_'}\n\n`+
 `---\nGenerated locally by /feedback/. This site did not upload the report.\n`;
 current={markdown:md,json:report};$('fb-output').textContent=md;return current;
}
async function copy(){if(!current.markdown)build();await navigator.clipboard.writeText(current.markdown);}
function download(name,type,text){const blob=new Blob([text],{type});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
$('build-report').addEventListener('click',build);
$('copy-report').addEventListener('click',()=>copy().catch(()=>{if(!current.markdown)build();$('fb-output').textContent=current.markdown+'\n\nCopy failed; select this text manually.';}));
$('download-md').addEventListener('click',()=>{if(!current.markdown)build();download(slug(current.json.title)+'.md','text/markdown',current.markdown);});
$('download-json').addEventListener('click',()=>{if(!current.json)build();download(slug(current.json.title)+'.json','application/json',JSON.stringify(current.json,null,2)+'\n');});
