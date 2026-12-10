export const REPOS = [
 {id:'langchain-ai/langchain',name:'LangChain',area:'LLM apps & agents',language:'Python',color:'#31766c',initial:'L',guide:'https://github.com/langchain-ai/langchain/blob/master/CONTRIBUTING.md',about:'Build agents, integrations, and application workflows.'},
 {id:'run-llama/llama_index',name:'LlamaIndex',area:'RAG & retrieval',language:'Python',color:'#a55093',initial:'Li',guide:'https://docs.llamaindex.ai/en/stable/CONTRIBUTING/',about:'Work on retrieval, ingestion, evaluation, and data connectors.'},
 {id:'huggingface/datasets',name:'Hugging Face Datasets',area:'Data & evaluation',language:'Python',color:'#b58a22',initial:'HF',guide:'https://github.com/huggingface/datasets/blob/main/CONTRIBUTING.md',about:'Help improve dataset loading, processing, and testing.'},
 {id:'mlflow/mlflow',name:'MLflow',area:'MLOps',language:'Python',color:'#397db3',initial:'Ml',guide:'https://github.com/mlflow/mlflow/blob/master/CONTRIBUTING.md',about:'Experiment tracking, evaluation, and model lifecycle tooling.'},
 {id:'vllm-project/vllm',name:'vLLM',area:'Inference & serving',language:'Python',color:'#b77533',initial:'v',guide:'https://docs.vllm.ai/en/latest/contributing/',about:'Learn inference infrastructure, serving, and performance engineering.'},
 {id:'ray-project/ray',name:'Ray',area:'MLOps',language:'Python',color:'#556bc3',initial:'R',guide:'https://docs.ray.io/en/latest/ray-contribute/getting-involved.html',about:'Distributed training, serving, and scalable AI workloads.'},
 {id:'scikit-learn/scikit-learn',name:'scikit-learn',area:'Machine learning',language:'Python',color:'#a1631c',initial:'sk',guide:'https://scikit-learn.org/stable/developers/contributing.html',about:'Practice model evaluation, preprocessing, estimator tests, and numerical debugging.'},
 {id:'dmlc/xgboost',name:'XGBoost',area:'Machine learning',language:'Python / C++',color:'#974633',initial:'XG',guide:'https://xgboost.readthedocs.io/en/stable/contrib/',about:'Work on boosting, model behavior, tests, and training workflows.'},
 {id:'pytorch/pytorch',name:'PyTorch',area:'Deep learning',language:'Python / C++',color:'#b14d3a',initial:'PT',guide:'https://github.com/pytorch/pytorch/blob/main/CONTRIBUTING.md',about:'Investigate tensors, autograd, operators, and training behavior.'},
 {id:'keras-team/keras',name:'Keras',area:'Deep learning',language:'Python',color:'#a13d57',initial:'K',guide:'https://github.com/keras-team/keras/blob/master/CONTRIBUTING.md',about:'Improve layers, losses, training, serialization, and backend compatibility.'}
];
export const LEARNING_AREAS = ['Machine learning', 'Deep learning'];
export function issueSearches(repoIds) {
 const groups = [
  REPOS.filter(repo => !LEARNING_AREAS.includes(repo.area)).map(repo => repo.id),
  ...LEARNING_AREAS.map(area => REPOS.filter(repo => repo.area === area).map(repo => repo.id))
 ];
 return groups.flatMap(group => {
  const selected = group.filter(id => repoIds.includes(id));
  return selected.length ? ['good first issue', 'help wanted'].map(label => buildQuery(selected, label)) : [];
 });
}
export const STAGES=['Saved','Investigating','Building','In review','Merged'];
export const CHECKLIST=['Read CONTRIBUTING and the project’s AI policy','Confirm the issue is available; check linked PRs and comments','Reproduce the problem or validate the proposed improvement','Make a focused change and add meaningful tests','Run project checks and explain the change in your own words','Open a PR, link the issue, and respond to review'];
export function safeUrl(value){try{const u=new URL(value);return u.protocol==='https:'?u.href:'#'}catch{return '#'}}
export function escapeHtml(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
export function normalizeIssue(i){
 const repoId=(i.repository_url||'').replace('https://api.github.com/repos/','');
 const repo=REPOS.find(r=>r.id===repoId);if(!repo||i.pull_request||i.state!=='open')return null;
 const labels=(i.labels||[]).map(l=>typeof l==='string'?l:l.name).filter(Boolean);
 const text=(i.title+' '+labels.join(' ')).toLowerCase();
 const kind=/\bbug\b|\bfix\b|\berror\b|incorrect|conflict/.test(text)?'Bug fix':/\btest\b|\btests\b|coverage/.test(text)?'Tests':/\bdocs?\b|documentation|tutorial|\bexample\b/.test(text)?'Documentation':'Enhancement';
 const beginner=labels.some(l=>/good.?first|beginner|easy/.test(l.toLowerCase()));
 const hours=kind==='Documentation'?4:kind==='Tests'?8:kind==='Bug fix'?12:20;
 const coordinationNeeded=/fix is prepared|working on (this|it)|i.?ll (work|take)|pull request.*(opened|submitted)|PR (is )?(open|submitted)/i.test(i.body||'');
 return {id:String(i.id),number:i.number,title:i.title,url:safeUrl(i.html_url),body:(i.body||'No description provided. Read the issue discussion on GitHub.').slice(0,18000),repoId,labels,kind,beginner,hours,updated:i.updated_at,comments:i.comments||0,assigned:!!i.assignees?.length,coordinationNeeded,area:repo.area,language:repo.language};
}
export function scoreIssue(i,now=Date.now()){
 const age=Math.max(0,(now-Date.parse(i.updated))/86400000);
 return Math.max(0,Math.round((i.beginner?35:15)+(i.assigned?0:25)+(age<7?25:age<30?15:5)+(i.kind==='Documentation'?15:i.kind==='Tests'?12:8)-(i.coordinationNeeded?30:0)));
}
export function filterIssues(items,f){return items.filter(i=>(!f.q||`${i.title} ${i.repoId} ${i.labels.join(' ')}`.toLowerCase().includes(f.q.toLowerCase()))&&(!f.area||i.area===f.area)&&(!f.kind||i.kind===f.kind)&&(!f.level||i.beginner)&&(!f.hours||i.hours<=Number(f.hours))&&(!f.unassigned||!i.assigned));}
export function buildQuery(repoIds,label){const allowed=repoIds.filter(id=>REPOS.some(r=>r.id===id));if(!allowed.length)throw Error('Select at least one repository.');return `is:issue is:open no:assignee label:"${label}" ${allowed.map(id=>'repo:'+id).join(' ')}`;}
export function programStatus(start,end,now=Date.now()){return now<Date.parse(start)?'Upcoming':now>Date.parse(end)?'Closed':'Open';}

export function pullRequestStatus(pr) {
 if (pr.merged_at || pr.pull_request?.merged_at) return 'Merged';
 if (pr.state === 'closed') return 'Closed';
 return pr.draft ? 'Draft' : 'Open';
}
