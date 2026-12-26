import {duetCels} from './duet-cels.js';

// The first member is drawn on the left. Only a handoff transfers ownership.
export const cast={
  handoff:['gpt','deepseek'],highfive:['minimax','gpt'],
  tea:['claude','qwen'],snack:['doubao','gemini'],
  join:['kimi','grok'],print:['glm','intern']
};
export function duetFor(kind,from,to){
  const [left,right]=cast[kind]||[];
  const swapped=left===to&&right===from;
  if(!swapped&&(left!==from||right!==to))return;
  return {left,reverse:swapped&&kind==='handoff',times:duetCels[kind]};
}

// First and second turns are written separately. Keep each line short enough
// for one desktop bubble, even when its partner is standing at the edge.
const voices={
  gpt:[
    ['赢了这局，喝杯茶？','难的我搞定了，接力！','第一名的饼干，分你！','最后一步，跟我来！','终稿出炉，帮我把关？','来，冠军搭档！'],
    ['好，尾巴替我看着表。','接好了，冲刺交给我！','给我那块星星的！','有办法了，看我的！','最后一行也对上了。','赢啦！这次是双冠军！']],
  deepseek:[
    ['茶有啦，饼干呢？','拿稳呀，别掉进海里！','小鱼饼，尾巴最脆！','我冒个泡，说个想法。','刚捞上来的新稿子！','开饭前，击个掌！'],
    ['咕噜……杯底有茶叶！','收到，干完就开饭！','嗷呜！还剩半块给你。','这个点子浮起来啦！','嗯，一页也没捞漏。','啪！浪花打得好高！']],
  claude:[
    ['红茶正好，要方糖吗？','书签夹在要改的那页。','烤好了，趁热尝一块？','这句读给你听听？','页边的批注也印好了。','手借我一下，好吗？'],
    ['谢谢，我慢慢喝。','接好了，我从书签读起。','嗯，配红茶刚刚好。','容我添一句，好吗？','连标点都照顾到了。','呵呵，配合得真好。']],
  gemini:[
    ['杯子里有我的猫耳朵！','接住！爪印是我签的。','这块像不像小肉垫？','我发现一个小秘密！','纸跑出来了，快抓！','爪爪准备好啦！'],
    ['先让我闻一下，喵。','抓住了！没挠破哦。','咔嚓，胡须沾上屑啦。','让我从另一边看看！','喵，这一行没跑掉！','喵！再来一爪！']],
  grok:[
    ['敢试试我的特调吗？','这摊好戏交给你了！','赌不赌，里面有辣椒？','我有个大胆的主意。','热乎的，来挑个刺？','敢不敢接我这一掌？'],
    ['我先说好，不许加班。','嘿，轮到我上场了。','没毒吧？逗你的！','好戏这才刚开始！','挑不出刺，算你赢。','哈！这声够响！']],
  qwen:[
    ['新茶初沏，请。','落款留给你，可好？','茶点一碟，与你同享。','此处换个字如何？','墨色尚新，请过目。','以掌为约，如何？'],
    ['多谢，正好润嗓。','稿已收下，我来续笔。','一口酥香，恰好。','妙，我再添上一笔。','字句妥帖，可以定稿。','一拍即合。']],
  kimi:[
    ['茶面映着一颗星。','折角那页，藏了颗星。','给你一小片月亮。','安静听，这里有节拍。','这行像不像星座？','听，下一拍，一、二…'],
    ['轻一点，别晃散月光。','嗯，我接着往下读。','月牙也能这么甜呀。','听见了，正好合拍。','每一行都排齐了。','三。刚好合上拍子。']],
  glm:[
    ['三分钟到了，茶正好。','附件两份，请查收。','两块，分量完全相同。','这里有个细节要确认。','请核对右下角的页码。','最后一项，击掌确认。'],
    ['嗯，温度刚好。','我放大核对一下。','收到，碎屑也没漏。','对上了，原来在背面。','页码连续，核对完毕。','确认，配合无误。']],
  minimax:[
    ['中场休息，喝口茶！','下一场，你来接镜！','道具组留的，真能吃！','这个镜头咱俩一起拍。','新剧本印好了，看看？','杀青镜头，三二一！'],
    ['好，停机五分钟！','收到，我来接下一镜！','这口要给个特写！','有画面了，开拍！','看过了，一条就能过！','漂亮！这条保留！']],
  doubao:[
    ['茶歇电台，开播啦！','给你给你，辛苦啦！','大的那块归你啦！','我跟你说个新点子！','新鲜出炉，帮我看嘛。','来，给今天的咱俩点赞！'],
    ['好呀，我陪你聊会儿。','收到啦，放心交给我！','好甜！送你一颗心。','我在听呢，然后呢？','这段念起来好顺呀！','耶！两只手都给你赞！']],
  intern:[
    ['我泡的第一杯，尝尝？','文件送到！请签收。','前辈，给你留了一块！','我能问个小问题吗？','第一次排版，帮我看下？','我也能一起击掌吗？'],
    ['谢谢前辈！我捧稳啦。','收到！我这就登记。','那我就吃一小口哦！','等一下，我记下来！','我再对一遍……没错！','接住啦！我做到了！']]
};
export function dialogue(kind,from,to,fallback){
  const index=['tea','handoff','snack','join','print','highfive'].indexOf(kind);
  if(index<0||!Object.hasOwn(voices,from)||!Object.hasOwn(voices,to))return fallback;
  // In these two illustrations the object always originates on the same side.
  if(kind==='snack'&&from==='gemini'&&to==='doubao')return ['喵，这块是给我的吗？','对呀，大的那块归你！'];
  if(kind==='print'&&from==='glm'&&to==='intern')return ['请把打印稿给我核对。','前辈，一页也没少吧？'];
  return [voices[from][0][index],voices[to][1][index]];
}

// Per-member staging, shared by the desktop and the theatre. Columns in each
// six-digit string follow tea, handoff, snack, discussion, print and high five.
// Each number is the 1-based index of a named clip in reactions.js.
const acting={
  // stride, bounce, start delay, anticipation, release, greeting, response
  gpt:     [.051,2.2,  0,-125,4510,'116117','636339'],
  deepseek:[.038,3.1, 90,  45,4710,'858585','852455'],
  claude:  [.045, .8,135,  70,4700,'111441','299589'],
  minimax: [.046,2.5,  0,-130,4480,'223271','369269'],
  gemini:  [.035,3.7, 25, -65,4470,'655456','795659'],
  doubao:  [.040,2.8,  0, -90,4530,'111321','696789'],
  grok:    [.054,2.1,105, -30,4430,'636373','284829'],
  kimi:    [.048, .6,170, 110,4770,'555155','593539'],
  qwen:    [.050, .9,110,  50,4660,'111331','792389'],
  glm:     [.044,1.1,140, 100,4690,'811181','136636'],
  intern:  [.030,2.4, 65,  80,4620,'222772','232382']
};
export function performanceFor(kind,id,first){
  const i=['tea','handoff','snack','join','print','highfive'].indexOf(kind);
  const [stride,bounce,delay,lead,finish,cues,answers]=acting[id];
  const enter=Math.max(1880,1830+lead+(first?0:85));
  const hold=enter+(kind==='highfive'?870:kind==='join'?680:610);
  const exit=Math.max(kind==='highfive'?4540:4660,finish)+(first?0:kind==='join'?292:100);
  let cue=Number(cues[i]),response=Number(answers[i]);
  if(kind==='handoff'){
    if(id==='glm'&&first)response=9;
    if(id==='intern'&&first)response=2;
    if(id==='intern'&&!first)cue=2;
    if(id==='gpt'&&!first)cue=8;
    if(id==='claude'&&!first)response=4;
  }
  if(kind==='snack'&&first){
    if(id==='deepseek')response=3;
    if(id==='doubao')response=5;
  }
  return {stride,bounce,delay,lead,enter,hold,exit,cue,response};
}

const stationery=['gpt','deepseek','claude','gemini','grok','qwen','kimi','glm','minimax','doubao','intern'];
export function handheld(kind,id){
  if(kind==='handoff')return stationery.indexOf(id);
  if(kind==='snack')return id==='deepseek'?14:15;
  if(kind==='tea')return id==='kimi'?13:12;
  return kind==='print'||kind==='join'?11:-1;
}
