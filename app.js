import {loadAI,enhance} from './ai.js';
const $=id=>document.getElementById(id);let draft='',candidate='',ready=false,busy=false,timer,copyTimer,revision=0;
const types={Email:['a business communication specialist','Draft a ready-to-send email','Include a clear subject line, greeting, purpose, polite request and closing. Express appreciation when appropriate. Use placeholders for missing names or dates.'], 'Sales strategy':['a sales strategy consultant','Create an actionable sales management plan','Assess the current sales process; define targets and KPIs; outline pipeline management, lead qualification, team responsibilities, coaching, reporting and review cadence.'],Marketing:['a marketing strategist','Create an actionable marketing plan','Identify the target audience, positioning, channels, campaign ideas, budget assumptions and measurable success indicators.'],Coding:['an experienced software developer','Provide a practical software solution','Explain the approach, provide runnable code when requested, handle edge cases and include testing steps.'],Research:['a research analyst','Produce a structured research brief','Define the research question, distinguish evidence from assumptions, cite verifiable sources where available and identify limitations.'],General:['a specialist in the relevant field','Produce a clear, actionable deliverable','Break the task into logical steps, prioritize relevant information and explain important assumptions.']};
function detect(s){if(/\b(email|e-mail|internship extension)\b/i.test(s))return 'Email';if(/\b(sales|pipeline|crm)\b/i.test(s))return 'Sales strategy';if(/\b(marketing|campaign|branding)\b/i.test(s))return 'Marketing';if(/\b(code|coding|javascript|python|software|debug)\b/i.test(s))return 'Coding';if(/\b(research|literature review)\b/i.test(s))return 'Research';return 'General';}
function build(){const goal=$('goal').value.trim();if(!goal)throw Error('Enter your task first.');const type=$('type').value==='Auto detect'?detect(goal):$('type').value;const [role,out,req]=types[type];const extra=$('extra').value.trim();return `## Role\nAct as ${role}.\n\n## Objective\n${goal}\n\n## Instructions\n- ${req}\n- Use a ${$('tone').value.toLowerCase()} tone.\n- Do not invent missing facts; use placeholders or identify information needed.\n${extra?'\n## Additional requirements\n'+extra+'\n':''}\n## Expected Output\n${out}, tailored to the stated objective.`;}
function render(el,text){el.replaceChildren();for(const line of text.split('\n')){if(!line.trim())continue;const m=line.match(/^#{1,6}\s+(.+)/);const n=document.createElement(m?'h3':'p');n.textContent=m?m[1]:line;el.append(n);}}
function toast(msg,error=false){clearTimeout(timer);const t=$('toast');t.className=error?'error':'';$('toastText').textContent=(error?'! ':'✓ ')+msg;void t.offsetWidth;t.classList.add('show');timer=setTimeout(()=>t.classList.remove('show'),3000);}
function controls(){
  $('quick').disabled=false;
  $('load').disabled=ready||busy;
  $('enhance').disabled=!ready||!draft||busy;
  $('copy').disabled=!draft;
  $('apply').disabled=!candidate;
  $('copyCandidate').disabled=!candidate;
}
function setDraft(text,label){draft=text;render($('output'),draft);$('mode').textContent=label;clearTimeout(copyTimer);$('copy').textContent='Copy prompt';controls();}
function clearCandidate(){candidate='';$('candidateBox').hidden=true;$('candidate').replaceChildren();$('candidateNote').textContent='';controls();}
function newRequest(){revision++;clearCandidate();}
$('quick').onclick=()=>{try{const text=build();newRequest();setDraft(text,'Quick mode · template-generated');}catch(e){toast(e.message,true);}};
$('newTask').onclick=()=>{newRequest();$('goal').value='';$('extra').value='';$('type').value='Auto detect';$('tone').value='Professional';setDraft('','Your prompt will appear here.');$('goal').focus();};
$('load').onclick=async()=>{busy=true;controls();try{const name=await loadAI(r=>{$('status').textContent=r.text;$('progress').value=r.progress*100;});ready=true;$('progress').value=100;$('status').textContent='AI ready: '+name;}catch(e){$('status').textContent=e.message;toast('Model initialization failed',true);}finally{busy=false;controls();}};
$('enhance').onclick=async()=>{
  if(busy||!ready||!draft)return;
  newRequest();const request=revision;const original=draft;
  busy=true;controls();$('candidateBox').hidden=false;$('candidateNote').textContent='Generating… You can start a new task while this runs.';$('status').textContent='Generating optional AI enhancement…';const start=performance.now();
  try{
    const result=await enhance(original,t=>{if(request===revision)render($('candidate'),t);});
    if(request===revision){
      candidate=result.trim();
      if(!candidate){clearCandidate();toast('AI returned no text. Original retained.',true);}
      else{
        render($('candidate'),candidate);
        const structured=['Role','Objective','Instructions','Expected Output'].every(s=>new RegExp('^#{1,6}\\s+'+s+'\\s*:?\\s*$','im').test(candidate));
        $('candidateNote').textContent=structured?'Review the AI output before applying it.':'AI returned a different format or a direct draft. You can still use or copy it if you prefer. Check for missing or invented details.';
      }
    }
    $('status').textContent='AI ready · Last enhancement '+((performance.now()-start)/1000).toFixed(1)+'s';
  }catch(e){if(request===revision){clearCandidate();toast('Enhancement failed. Original retained.',true);}$('status').textContent='Enhancement failed: '+e.message;}
  finally{busy=false;controls();}
};
$('apply').onclick=()=>{if(candidate){const text=candidate;newRequest();setDraft(text,'AI output · manually approved');toast('AI version applied');}};
$('discard').onclick=()=>{newRequest();toast('Original prompt retained');};
async function copyText(text,button){if(!text)return;try{await navigator.clipboard.writeText(text);toast('Copied to clipboard!');if(button===$('copy')&&draft===text){button.textContent='✓ Copied!';clearTimeout(copyTimer);copyTimer=setTimeout(()=>button.textContent='Copy prompt',3000);}}catch{toast('Copy failed. Select and copy manually.',true);}}
$('copy').onclick=()=>copyText(draft,$('copy'));
$('copyCandidate').onclick=()=>copyText(candidate,$('copyCandidate'));
$('dismiss').onclick=()=>{$('toast').classList.remove('show');clearTimeout(timer);};controls();
