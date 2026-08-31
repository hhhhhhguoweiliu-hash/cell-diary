const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const mini=(...parts)=>path.join(__dirname,'..','miniprogram',...parts)

const app=JSON.parse(fs.readFileSync(mini('app.json'),'utf8'))
for(const page of ['pages/failure-diary/failure-diary','pages/failure-card/failure-card']){
  assert.ok(app.pages.includes(page),`failure diary page missing: ${page}`)
}

const shared=fs.readFileSync(mini('utils','shared-cloud.js'),'utf8')
assert.match(shared,/resolved:true/,'resolved Help cases must be marked in local failure history')
assert.match(shared,/actualAction:/,'failure history must retain the action actually taken')
assert.match(shared,/outcomeNote:/,'failure history must retain follow-up outcome notes')

const helpJs=fs.readFileSync(mini('pages','help-case','help-case.js'),'utf8')
const helpView=fs.readFileSync(mini('pages','help-case','help-case.wxml'),'utf8')
assert.match(helpJs,/openFailureDiary/,'resolved Help cases must open the failure diary story')
assert.match(helpJs,/category!=='cell_resource_lead'/,'resource lead cases must stay outside Failure Diary')
assert.match(helpView,/生成翻车日记/,'saving eligible Outcome must expose failure diary generation')
assert.match(helpView,/Action \+ Outcome/,'Help UI must preserve outcome-grounded case semantics')

const diaryJs=fs.readFileSync(mini('pages','failure-diary','failure-diary.js'),'utf8')
assert.match(diaryJs,/x\.resolved&&x\.category!=='cell_resource_lead'/,'Failure Diary history must require resolved non-resource cases')

const cardJs=fs.readFileSync(mini('pages','failure-card','failure-card.js'),'utf8')
const cardView=fs.readFileSync(mini('pages','failure-card','failure-card.wxml'),'utf8')
assert.match(cardJs,/c\.status!==['"]resolved['"]/,'Failure Diary story must require a resolved case')
assert.match(cardJs,/judgmentSummary/,'Failure Diary must summarize peer judgments separately')
assert.match(cardJs,/outcomeLabel/,'Failure Diary must foreground the final Outcome')
assert.match(cardJs,/hideShareMenu/,'Failure Diary must hide reshare UI when the original access token is unavailable')
assert.match(cardView,/同行判断不是 Ground Truth/,'peer judgment must never be presented as ground truth')
assert.match(cardView,/真实后续 Outcome/,'final user-reported outcome must remain the truth-bearing layer')
assert.match(cardView,/OUTCOME RECORDED/,'UI must not overclaim user-reported Outcome as independently verified')
assert.match(cardView,/open-type="share"/,'Failure Diary must be shareable as a WeChat card when access can be preserved')
assert.match(cardView,/分享 \/ 保存翻车卡/,'Failure Diary must generate a visual sharing asset')

const me=fs.readFileSync(mini('pages','me','me.wxml'),'utf8')
assert.match(me,/翻车日记/,'My page must expose Failure Diary history')

console.log('[OK] Failure Diary preserves Observation -> Judgment -> Action -> Outcome semantics')
