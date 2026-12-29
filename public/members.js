// Shared by the activity service and dashboard. A client name never overrides a known model.
export const members = {
  gpt:      ['GPT', '#6585da', '交给我吧，今天争个第一。'],
  claude:   ['Claude', '#ed8953', '红茶先放一边，开始吧。'],
  deepseek: ['DeepSeek', '#3877bf', '干完这单就开饭！'],
  gemini:   ['Gemini', '#9174db', '让我看看，有什么新鲜事？'],
  grok:     ['Grok', '#545d7b', '好戏要开始了。'],
  qwen:     ['Qwen', '#5364b7', '落笔之前，先理清思路。'],
  kimi:     ['Kimi', '#5972a0', '安静一点，灵感来了。'],
  glm:      ['GLM', '#8066aa', '我来核对一下细节。'],
  minimax:  ['MiniMax', '#cf795a', '准备，开拍！'],
  doubao:   ['豆包', '#bf6591', '今天也一起加油吧！'],
  intern:   ['实习生', '#3a968c', '工牌戴好，开工。']
};
const aliases = {o1:'gpt',o3:'gpt',o4:'gpt',codex:'gpt',chatgpt:'gpt',qwq:'qwen',moonshot:'kimi',chatglm:'glm',abab:'minimax',seed:'doubao'};
export function family(model, mapping={}) {
  const name=String(model||'').trim().toLowerCase();
  if(Object.hasOwn(mapping,name) && Object.hasOwn(members,mapping[name]))return mapping[name];
  const key=name.split('/').pop().match(/^(chatgpt|gpt|codex|o[134]|claude|deepseek|gemini|grok|qwen|qwq|kimi|moonshot|glm|chatglm|minimax|abab|doubao|seed)(?=[\d._: -]|$)/)?.[1];
  return aliases[key] || key || 'intern';
}
export function dayKey(ms){
  const d=new Date(ms);
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
}
// Merge the live journal by local calendar day. Calls already come from
// deduplicated request records; replaying activity events would double them.
export function journalTotals(insights,from,until){
  const rows=new Map();
  for(const [date,day] of Object.entries(insights)){
    const at=+new Date(date+'T00:00:00');
    if(!(at>=from&&at<until))continue;
    for(const [id,entry] of Object.entries(day)){
      if(!Object.hasOwn(members,id))continue;
      const row=rows.get(id)??{id,thinking:0,errors:0};
      for(const key of ['thinking','errors'])if(entry?.[key]>0&&Number.isSafeInteger(entry[key]))row[key]+=entry[key];
      rows.set(id,row);
    }
  }
  return [...rows.values()];
}
export function leaderboard(records, mapping, from, until, previous='', estimate=()=>null){
  const totals=new Map();
  for(const r of records){
    if(r.at<from||r.at>=until)continue;
    const id=family(r.model,mapping), tokens=r.input+r.output+r.read+r.write;
    if(!tokens&&!r.requests)continue;
    const row=totals.get(id)||{id,tokens:0,requests:0,last:0,cost:null,partial:false};
    row.tokens+=tokens;
    row.requests+=r.requests;
    if(tokens){
      row.last=Math.max(row.last,r.at);
      const amount=estimate(r);
      if(amount!=null)row.cost=(row.cost||0)+amount;
      if(amount==null||r.unpriced)row.partial=true;
    }
    totals.set(id,row);
  }
  const list=[...totals.values()].sort((a,b)=>b.tokens-a.tokens || (b.id===previous)-(a.id===previous) || a.last-b.last || a.id.localeCompare(b.id));
  return {list,crown:list.find(r=>r.tokens&&r.id!=='intern')?.id||''};
}

// Each tile is a 512 × 256 crop of workstations.png, shared by the profile and the native pet.
export const workstations = {
  gpt:      {tile:[0,0],      name:'白龙指挥台', gear:'羽翼笔记本、冠军杯和羽毛笔'},
  claude:   {tile:[512,0],    name:'午后改稿桌', gear:'橡木桌上的机械打字机、茶壶和花瓷杯'},
  deepseek: {tile:[1024,0],   name:'海底研究站', gear:'鲸尾终端、珊瑚鱼缸和珍珠贝'},
  gemini:   {tile:[0,264],    name:'星猫观察台', gear:'猫耳三联屏、发光耳机和手柄'},
  grok:     {tile:[512,264],  name:'闪电机库', gear:'曲面带鱼屏、侧透主机和头戴耳机'},
  qwen:     {tile:[1024,264], name:'惜字书案', gear:'数位手写板、青花笔筒和折扇'},
  kimi:     {tile:[0,524],    name:'月光阅览席', gear:'双屏电子书、月牙灯和星图'},
  glm:      {tile:[512,524],  name:'白狐档案柜', gear:'狐耳扫描打印机、活页夹和分类抽屉'},
  minimax:  {tile:[1024,524], name:'片场剪辑台', gear:'胶片摄影机、剪辑屏和场记板'},
  doubao:   {tile:[0,768],    name:'午间电台', gear:'复古话筒、调音台和监听耳机'},
  intern:   {tile:[512,768],  name:'新芽课桌', gear:'薄荷绿一体机、黄色文件夹和彩铅'}
};

// 伴工室原创角色故事与模型系列简介。具体版本以用户本机记录为准。
export const profiles = {
  gpt: {
    title:'白龙队长', traits:['好胜','行动派','护短'], greeting:'今天也要拿第一！',
    story:'白龙把第一枚金色发冠押给了 Claude，约好谁先完成本周清单，谁就能决定周五的下午茶。她嘴上只惦记着赢，却总把最难的一项划到自己名下。',
    habit:'两只手忙着敲字，龙尾就偷偷去按回车。听见有人说「做不到」，小翅膀会立刻展开。',
    maker:'OpenAI', model:'GPT 系列可以陪你梳理想法、修改文章，也能解释和编写代码。在伴工室里，Codex 和 o 系列的记录默认也交给她。',
    example:'我想办一次读书会。先问我三个问题，再帮我排一份两小时的流程。',
    url:'https://openai.com/chatgpt/overview/'
  },
  claude: {
    title:'红茶大小姐', traits:['优雅','细心','慢热'], greeting:'先喝口茶，再开工吧。',
    story:'她从旧书店搬来一张橡木桌，桌上永远摆着两只茶杯。另一只是给来改稿的人留的。和 GPT 打赌那天，她早就把对方最爱吃的蛋糕订好了。',
    habit:'赶稿时依然坐得笔直，只有茶匙碰到杯沿的声音越来越快。抽屉里还藏着给鲸鱼娘的小鱼饼干。',
    maker:'Anthropic', model:'Claude 可以读材料、归纳要点，也能按读者和场合调整措辞。给它一份初稿和希望保留的细节，就能一起逐段修改。',
    example:'帮我把这封通知改成一条发给家长的短消息。语气亲切，时间和地点一个都别漏。',
    url:'https://claude.com/product/overview'
  },
  deepseek: {
    title:'蓝海鲸鱼娘', traits:['勤快','贪吃','爱打盹'], greeting:'干完这单就开饭！',
    story:'从深海邮局调来的鲸鱼娘，最爱接没人理得清的难题。她会把线索画成一串气泡，顺着它们一路潜到底。工位上那张手绘海图，其实标的都是附近的甜品店。',
    habit:'思考时头顶的小鲸尾会轻轻摇，困得冒泡也不肯收工。只要 Claude 拆开饼干袋，她就醒了。',
    maker:'深度求索', model:'DeepSeek 系列可以和你分步分析问题、检查计算，也能帮忙读代码。碰到看不懂的错误提示，可以把出错前做过的事一起告诉它。',
    example:'这段程序一点击保存就退出。请根据报错找出最可疑的一行，教我怎么验证。',
    url:'https://api-docs.deepseek.com/'
  },
  gemini: {
    title:'异瞳星猫', traits:['好奇','机灵','坐不住'], greeting:'发现新鲜事了吗？',
    story:'她坚信屏幕里的小箭头是某种尚未命名的生物。为了抓住它，她给自己装了三块屏幕，结果每天都能在不同窗口里发现有趣的小细节。',
    habit:'左耳听动静，右耳跟着鼠标转。偶尔会把 GPT 桌上的文件夹排成一只猫，然后假装一直在忙。',
    maker:'Google', model:'Gemini 可以结合文字和图片回答问题，部分版本也能理解音频或视频。遇到难描述的画面，试着把截图和问题放在一起。',
    example:'看看这张旅行海报，把时间、集合地点和要带的东西整理成出门清单。',
    url:'https://ai.google.dev/gemini-api/docs'
  },
  grok: {
    title:'破局斧手', traits:['直率','爱吐槽','胆子大'], greeting:'来点意外的点子？',
    story:'会议一旦安静太久，金发斧手就会举手申请「唱反调」。那把吓人的双刃斧其实是 MiniMax 的拍摄道具，斧背还贴着一张借用单。',
    habit:'一只手敲键盘，另一只手转斧头。开玩笑前会先偷看大家的表情，自己却往往第一个笑出声。',
    maker:'xAI', model:'Grok 能陪你讨论、写草稿、换角度找问题。使用带搜索的版本时，还能查找相关资料，可以请它列出出处方便自己核对。',
    example:'假设你是第一次来店里的顾客，挑出这张菜单最难懂的三处，再帮我换个写法。',
    url:'https://x.ai/grok'
  },
  qwen: {
    title:'执扇书生', traits:['沉稳','讲究','爱收集'], greeting:'先理思路，再落笔。',
    story:'千问在窗边开了个小小的「惜字铺」，专门收下大家删掉的好句子。每逢月底，她就把这些句子写在扇面上，送回原主手里。',
    habit:'摇扇是还在斟酌，合扇就是有了主意。和 Kimi 约好每晚各写一句，拼成一首只有两人懂的小诗。',
    maker:'阿里云', model:'Qwen 也叫通义千问，可以写作、翻译和整理表格。告诉它想用哪种语言、希望保留哪些词，或给一行范例，结果会更贴近需要。',
    example:'把这份中文菜单翻成英文，保留原菜名，并用一句话向第一次吃的人介绍口味。',
    url:'https://qwenlm.github.io/zh/blog/qwen2.5/'
  },
  kimi: {
    title:'月光吹笛手', traits:['安静','专注','夜猫子'], greeting:'今晚的灵感到了。',
    story:'天台上有一盏只在夜里亮起的读书灯。Kimi 喜欢在灯下读厚厚的手稿，给每一章取一个星座名。别人问起某段话，她总能沿着星图找到那一页。',
    habit:'读到喜欢的句子就夹一枚月牙书签。收工前会吹一小段笛子，给还在练字的千问报时。',
    maker:'月之暗面', model:'Kimi 可以把零散的笔记整理成有章节的文档，也能帮你补全提纲、准备报告。给它说明读者和用途，就能从同一份材料写出不同版本。',
    example:'把这周的会议笔记整理成一页周报，分成已完成、待确认和下周安排，别补写没提到的事。',
    url:'https://www.kimi.com/capabilities/online-document-creator'
  },
  glm: {
    title:'狐耳档案官', traits:['严谨','有条理','记性好'], greeting:'最后再核对一遍。',
    story:'黑白狐娘接手档案室的第一天，就找回了三份被命名为「最终版」的文件。她给每本册子编了号，唯独那本记录伙伴生日的小册子从不上锁。',
    habit:'翻页时用尾尖压住书角，发现前后矛盾时耳朵会一起竖起来。实习生的第一张工牌就是她亲手写的。',
    maker:'智谱 AI', model:'GLM 系列可以处理文字、回答问题和编写代码，部分型号也能读图。整理资料时，可以让它按你指定的项目逐条对照。',
    example:'对照这两版活动安排，列出修改过的时间和负责人。没有写明的地方标成「待确认」。',
    url:'https://docs.bigmodel.cn/cn/guide/start/model-overview'
  },
  minimax: {
    title:'贝雷帽导演', traits:['爱幻想','热情','镜头控'], greeting:'准备好了吗？开拍！',
    story:'她用第一笔预算买了台小相机，决定拍一部关于伴工室的纪录片。正片还没剪完，光是鲸鱼娘偷吃点心的花絮就已经攒够了三集。',
    habit:'灵感来了会扶正贝雷帽，用手指比出取景框。每次借给 Grok 道具，都要先录一段归还承诺。',
    maker:'MiniMax', model:'MiniMax 有负责文字、语音、图像和视频的不同模型。可以先用文字模型打磨脚本，再在支持配音或视频的工具里制作片段。',
    example:'写一段 15 秒的咖啡店短片脚本，分三个镜头，每个镜头写清画面、时长和一句旁白。',
    url:'https://platform.minimax.io/docs/guides/models-intro'
  },
  doubao: {
    title:'元气播报员', traits:['健谈','亲切','爱捧场'], greeting:'今天也一起加油吧！',
    story:'豆包在茶水间办了一档午间电台，听众只有十位同事和身边的小玩偶。她会认真念完每一张点歌条，连实习生写错的字也能编成押韵的开场白。',
    habit:'一兴奋就连发好几个气泡。发现谁半天没说话，会先让玩偶探出头来，问一句要不要一起散步。',
    maker:'字节跳动', model:'豆包可以用日常对话的方式练习表达。支持实时语音的版本能听你说、接着聊，适合做口语陪练或模拟一场面试。',
    example:'陪我练习用英语点餐。你当店员，一次只问一个问题，最后再告诉我哪些说法更自然。',
    url:'https://seed.bytedance.com/zh/realtime_voice'
  },
  intern: {
    title:'见习小助手', traits:['认真','容易紧张','爱记笔记'], greeting:'工牌戴好，开工！',
    story:'入职第一天，她就接下了替陌生来客找工位的任务。薄荷色头发上总翘起一缕呆毛，怀里的黄色文件夹装着还没找到主人的记录。',
    habit:'每办完一件事都要在本子上画个小勾。GLM 送她的工牌擦得特别亮，紧张的时候会反复把它摆正。',
    maker:'暂未识别', model:'实习生是伴工室的记录助手，没有独立的 AI 模型。遇到不认识的模型名，她会先收好这些用量，保留原名，方便以后核对。她不参与今日皇冠评选。',
    example:'如果知道一条记录属于谁，去成员图鉴底部的「分配模型」选中它，再指定对应伙伴。'
  }
};
