import test from 'node:test';
import assert from 'node:assert/strict';
import {issueSearches,pullRequestStatus} from '../dist/core.js';
import {normalizeIssue,filterIssues,buildQuery,scoreIssue,programStatus,safeUrl,escapeHtml} from '../dist/core.js';
const base={id:1,number:2,title:'Fix query bug',repository_url:'https://api.github.com/repos/run-llama/llama_index',html_url:'https://github.com/run-llama/llama_index/issues/2',body:'Repro',state:'open',labels:[{name:'good first issue'}],assignees:[],updated_at:'2026-12-10T00:00:00Z'};
test('normalizes actual issues, excludes PRs and closed or unwatched items',()=>{const i=normalizeIssue(base);assert.equal(i.area,'RAG & retrieval');assert.equal(i.hours,12);assert.equal(i.beginner,true);for(const change of [{pull_request:{}},{state:'closed'},{repository_url:'https://api.github.com/repos/other/repo'}])assert.equal(normalizeIssue({...base,...change}),null)});
test('filters by relevance, effort, and assignment together',()=>{const i=normalizeIssue(base);assert.equal(filterIssues([i],{q:'query',area:'RAG & retrieval',hours:12,unassigned:true}).length,1);assert.equal(filterIssues([i],{hours:4}).length,0);assert.equal(filterIssues([{...i,assigned:true}],{unassigned:true}).length,0)});
test('query scopes to allowed projects and excludes claimed issues',()=>{assert.equal(buildQuery(['run-llama/llama_index','unsafe/repo'],'good first issue'),'is:issue is:open no:assignee label:"good first issue" repo:run-llama/llama_index');assert.throws(()=>buildQuery([],'help wanted'))});
test('ranks fresh unassigned issues above stale or assigned ones',()=>{const i=normalizeIssue(base),now=Date.parse('2026-12-10');assert.ok(scoreIssue(i,now)>scoreIssue({...i,updated:'2025-01-01',assigned:true},now))});
test('program windows distinguish future, active, and past deadlines',()=>{const a='2027-03-15T18:00:00Z',b='2027-03-30T18:00:00Z';assert.equal(programStatus(a,b,Date.parse('2026-12-10')),'Upcoming');assert.equal(programStatus(a,b,Date.parse('2027-03-20')),'Open');assert.equal(programStatus(a,b,Date.parse('2027-04-01')),'Closed')});
test('remote issue contents cannot inject markup or executable URLs',()=>{assert.equal(safeUrl('javascript:alert(1)'),'#');assert.equal(safeUrl('https://github.com/a/b/issues/1'),'https://github.com/a/b/issues/1');assert.equal(escapeHtml('<img onerror="x">'),'&lt;img onerror=&quot;x&quot;&gt;')});
test('bug reports mentioning docstrings retain a bug effort estimate',()=>{assert.equal(normalizeIssue({...base,title:'[Bug]: Evaluator ignores reference though its docstring requires it'}).kind,'Bug fix')});
test('an unassigned issue can still have a prepared fix',()=>{const i=normalizeIssue({...base,body:'A focused fix is prepared.'});assert.equal(i.assigned,false);assert.equal(i.coordinationNeeded,true);assert.ok(scoreIssue(i)<scoreIssue({...i,coordinationNeeded:false}))});
test('ML and deep learning get separate query limits', () => {
 const queries = issueSearches(['run-llama/llama_index', 'scikit-learn/scikit-learn', 'pytorch/pytorch']);
 assert.equal(queries.length, 6);
 for (const query of queries) assert.equal(query.match(/repo:/g).length, 1);
});
test('GitHub merged PRs take precedence over the closed state', () => {
 assert.equal(pullRequestStatus({state:'closed',pull_request:{merged_at:'2026-12-10'}}),'Merged');
 assert.equal(pullRequestStatus({state:'closed'}),'Closed');
 assert.equal(pullRequestStatus({state:'open',draft:true}),'Draft');
 assert.equal(pullRequestStatus({state:'open',draft:false}),'Open');
});
