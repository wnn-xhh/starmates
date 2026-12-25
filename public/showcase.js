import {members, workstations} from './members.js';
import {reactions} from './reactions.js';

// Order matches desktop/DeskShift.cs Roles[].
export const ROLES = ['gpt','deepseek','gemini','claude','grok','qwen','kimi','glm','minimax','doubao','intern'];
const TEAM_IDS = ['claude','grok','qwen','kimi','glm','minimax','doubao','intern'];
const TAU = Math.PI * 2;

export const showcaseData = {
  gpt: {
    helper: '拍翅的抱星幼龙',
    lv4Scene: '皇冠星环与龙翼魔法屏',
    tiers: [
      {level:1, title:'Lv.1 日常工作', desc:'白龙指挥台、羽翼笔记本与抱星幼龙', line:'交给我吧，今天争个第一。'},
      {level:2, title:'Lv.2 逐渐忙碌', desc:'左侧展开羽翼副屏，同步处理并行任务', line:'这边也归我了！'},
      {level:3, title:'Lv.3 认真起来', desc:'右侧悬浮平板亮起，抿嘴专注进入状态', line:'清单给我，最难的那项归我！'},
      {level:4, title:'Lv.4 全力以赴', desc:'皇冠星环升起，龙翼展开承托弧形魔法屏', line:'尾巴，回车键交给你。'}
    ],
    items: ['冠军金牌', '热咖啡', '任务清单'],
    workClips: [1, 8, 2, 7],
    finish: {title:'抱抱奖杯', desc:'合上羽翼笔记本，捧起奖杯贴贴脸颊', line:'今天的奖杯又亮了一点。'}
  },
  deepseek: {
    helper: '巡游的海底潜艇',
    lv4Scene: '深海穹顶与探测器',
    tiers: [
      {level:1, title:'Lv.1 日常工作', desc:'海底研究站、鲸尾终端与巡游潜艇', line:'干完这单就开饭！'},
      {level:2, title:'Lv.2 逐渐忙碌', desc:'右侧升起圆形海洋雷达，追踪任务信号', line:'雷达上又多了一个小点！'},
      {level:3, title:'Lv.3 认真起来', desc:'展开海图投影与探测器，分步拆解难题', line:'咕噜咕噜……进入深潜模式！'},
      {level:4, title:'Lv.4 全力以赴', desc:'深海穹顶与双侧探测器全开，鱼缸声呐联动', line:'小鲸，按海图走，别拐去甜品店！'}
    ],
    items: ['海味便当', '小鱼饼干', '海盐奶茶'],
    workClips: [1, 8, 3, 4],
    finish: {title:'开盖吃便当', desc:'收起鲸尾终端，捧起热腾腾的便当，尝一口今天的奖励', line:'终于轮到便当登场啦。'}
  },
  gemini: {
    helper: '悬浮机械猫',
    lv4Scene: '星云环与双星全息屏',
    tiers: [
      {level:1, title:'Lv.1 日常工作', desc:'星猫观察台、猫耳三联屏与悬浮机械猫', line:'让我看看，有什么新鲜事？'},
      {level:2, title:'Lv.2 逐渐忙碌', desc:'左侧翻出悬浮平板，多窗口同步捕捉线索', line:'咦，这个窗口会跟着我跑。'},
      {level:3, title:'Lv.3 认真起来', desc:'右侧展开星猫触控终端，双眼紧盯光标', line:'左边是新窗口，右边也是……'},
      {level:4, title:'Lv.4 全力以赴', desc:'星云环旋转亮起，双星全息屏绕肩悬停', line:'左手、右手、尾巴，都有活啦！'}
    ],
    items: ['毛线球', '游戏卡带', '猫咪玩偶'],
    workClips: [1, 2, 3, 4],
    finish: {title:'抱抱小猫', desc:'星光渐暗，抱起小猫玩偶，闭上眼睛蹭一蹭', line:'最后一块屏幕，啪！'}
  },
  claude: {
    helper: '茶杯里抖耳朵的兔子',
    lv4Scene: '玫瑰金怀表',
    tiers: [
      {level:1, title:'Lv.1 日常工作', desc:'午后改稿桌、橡木打字机与茶杯兔', line:'红茶先放一边，开始吧。'},
      {level:2, title:'Lv.2 逐渐忙碌', desc:'左侧摆出黄铜校稿副机，细心核对措辞', line:'请把第二份放在茶托旁边。'},
      {level:3, title:'Lv.3 认真起来', desc:'右侧展开抽拉稿架，一手翻稿一手批注', line:'这一句很美，我替你圈起来了。'},
      {level:4, title:'Lv.4 全力以赴', desc:'玫瑰金怀表在身后显现，从容掌控全篇节奏', line:'茶还热着，刚好够我再校一遍。'}
    ],
    items: ['法式马卡龙', '小相框', '干花束'],
    workClips: [1, 4, 8, 2],
    finish: {title:'喝口花茶', desc:'双手端起一杯花茶，闭上眼睛慢慢抿一口', line:'要一起喝完这壶茶吗？'}
  },
  grok: {
    helper: '俯冲扫描的机械鸦',
    lv4Scene: '机械鸦翼与雷霆日蚀',
    tiers: [
      {level:1, title:'Lv.1 日常工作', desc:'闪电机库、曲面带鱼屏与机械鸦', line:'好戏要开始了。'},
      {level:2, title:'Lv.2 逐渐忙碌', desc:'右侧升起竖屏终端，专挑刁钻角度找漏洞', line:'竖着看，漏洞更显眼。'},
      {level:3, title:'Lv.3 认真起来', desc:'左侧展开机械快捷键盘，戴上耳机全速输出', line:'来呀，给我出个更刁钻的题。'},
      {level:4, title:'Lv.4 全力以赴', desc:'机械鸦翼展开、雷霆日蚀升空，进入电竞驾驶舱', line:'耳机戴好了，谁先来挑战？'}
    ],
    items: ['能量饮料', '机械模型', '闪电贴纸'],
    workClips: [7, 3, 8, 1],
    finish: {title:'伸个懒腰', desc:'收起侧屏，仰头伸个大大的懒腰', line:'这局打得还挺痛快。'}
  },
  qwen: {
    helper: '摆尾游动的锦鲤',
    lv4Scene: '青玉折扇与白鹤',
    tiers: [
      {level:1, title:'Lv.1 日常工作', desc:'惜字书案、数位手写板与游动锦鲤', line:'落笔之前，先理清思路。'},
      {level:2, title:'Lv.2 逐渐忙碌', desc:'左侧拉开电子卷轴，同时起草多篇文稿', line:'这一卷留给新来的题。'},
      {level:3, title:'Lv.3 认真起来', desc:'右侧展开砚台感应板，低眉凝神蘸墨挥毫', line:'且慢，换个字或许更贴切。'},
      {level:4, title:'Lv.4 全力以赴', desc:'青玉折扇与白鹤水墨景致舒展，笔下生风', line:'扇下有风，笔下有章。'}
    ],
    items: ['临摹字帖', '青瓷香炉', '小竹简'],
    workClips: [1, 3, 4, 5],
    finish: {title:'收笔轻摇扇', desc:'停下手写笔，拿起折扇轻轻摇风', line:'收笔。今天留了句好诗。'}
  },
  kimi: {
    helper: '拖着星光的小星灵',
    lv4Scene: '弦月与星空',
    tiers: [
      {level:1, title:'Lv.1 日常工作', desc:'月光阅览席、双屏电子书与小星灵', line:'安静一点，灵感来了。'},
      {level:2, title:'Lv.2 逐渐忙碌', desc:'右侧竖起星图阅读器，为长文标注章节', line:'这一页，归北斗。'},
      {level:3, title:'Lv.3 认真起来', desc:'左侧升起月牙书架，目光紧随星光书签', line:'镜头往左一点……是两颗星。'},
      {level:4, title:'Lv.4 全力以赴', desc:'弦月与漫天星空降临，化作安静的月光图书馆', line:'星星们，替我看好页码。'}
    ],
    items: ['星图卡片', '月牙书签', '热牛奶'],
    workClips: [9, 1, 2, 6],
    finish: {title:'月下读星图', desc:'月牙灯亮着，捧起星图读完最后一页', line:'灯留一盏，晚点再读。'}
  },
  glm: {
    helper: '摇尾盖章的档案狐',
    lv4Scene: '白狐面具与紫色流苏',
    tiers: [
      {level:1, title:'Lv.1 日常工作', desc:'白狐档案柜、扫描打印机与档案狐', line:'我来核对一下细节。'},
      {level:2, title:'Lv.2 逐渐忙碌', desc:'右侧加挂高速进纸器，批量整理文档记录', line:'新的一叠放右边。'},
      {level:3, title:'Lv.3 认真起来', desc:'左侧展开分类档案槽，眯眼逐条核对编号', line:'第三册，第七页。果然在这里。'},
      {level:4, title:'Lv.4 全力以赴', desc:'白狐面具与紫色流苏亮起，归档效率全开', line:'每份都有编号，慢慢来。'}
    ],
    items: ['红泥印章', '桌面计算器', '彩色便利贴'],
    workClips: [8, 1, 2, 3],
    finish: {title:'落锁归档', desc:'收好文件，提起小金钥匙，眨眼确认落锁', line:'抽屉关好了，钥匙也在。'}
  },
  minimax: {
    helper: '打板的小企鹅',
    lv4Scene: '首映星灯',
    tiers: [
      {level:1, title:'Lv.1 日常工作', desc:'片场剪辑台、胶片摄影机与打板企鹅', line:'准备，开拍！'},
      {level:2, title:'Lv.2 逐渐忙碌', desc:'左侧架起导演监视器，实时查看多路画面', line:'二号监视器就位。'},
      {level:3, title:'Lv.3 认真起来', desc:'右侧展开镜头切换台，双手流畅切镜监听', line:'耳机里听得很清楚，继续！'},
      {level:4, title:'Lv.4 全力以赴', desc:'首映星灯与补光灯全亮，桌面变身迷你摄影棚', line:'各机位准备，开拍！'}
    ],
    items: ['胶片铁盒', '分镜剧本', '黄油爆米花'],
    workClips: [1, 2, 3, 4],
    finish: {title:'合板杀青', desc:'合上场记板，为今天的最后一镜庆祝', line:'过！再看一遍花絮。'}
  },
  doubao: {
    helper: '踩节拍的小粉鸟',
    lv4Scene: '声波爱心',
    tiers: [
      {level:1, title:'Lv.1 日常工作', desc:'午间电台、复古话筒与蹦跳小粉鸟', line:'今天也一起加油吧！'},
      {level:2, title:'Lv.2 逐渐忙碌', desc:'右侧架起嘉宾麦克风，开启热闹双人连麦', line:'嘉宾麦试音，一、二！'},
      {level:3, title:'Lv.3 认真起来', desc:'左侧拉出频道推杆，戴上监听耳机元气播报', line:'我在听呢，你慢慢讲。'},
      {level:4, title:'Lv.4 全力以赴', desc:'声波爱心在身后绽放，彩色音波随节奏跃动', line:'频道都接通啦，大家听得到吗？'}
    ],
    items: ['可爱小玩偶', '鲜榨果汁', '手写点歌卡'],
    workClips: [1, 3, 2, 6],
    finish: {title:'挥手下播', desc:'戴着监听耳机，笑着向听众挥手道别', line:'今天的节目就到这里啦。'}
  },
  intern: {
    helper: '记笔记的小仓鼠',
    lv4Scene: '新芽与纸飞机',
    tiers: [
      {level:1, title:'Lv.1 日常工作', desc:'新芽课桌、薄荷绿一体机与记笔记仓鼠', line:'工牌戴好，开工。'},
      {level:2, title:'Lv.2 逐渐忙碌', desc:'左侧支起二手小平板，认真对照记录清单', line:'这台小平板还能用！'},
      {level:3, title:'Lv.3 认真起来', desc:'右侧添置分格文件篮，埋头飞快记笔记', line:'等等，我把这句也记下来！'},
      {level:4, title:'Lv.4 全力以赴', desc:'新芽与纸飞机在身后腾空，文件再多也能接住', line:'左边是待办，右边是……也待办！'}
    ],
    items: ['元气小面包', '彩色铅笔', '工作笔记'],
    workClips: [2, 7, 3, 5],
    finish: {title:'趴桌休息', desc:'举起完成的清单，趴在桌上小憩', line:'最后一个勾，画好啦。'}
  }
};

// Exact atlas coordinates ported from DeskHelpers.cs, OfficeTeam.cs, DeskShift.cs
const R = (l, t, r, b) => [l, t, r - l, b - t];
const GEAR = [
  [3,26,350,294],[405,4,286,331],[709,5,362,342],[1087,68,361,226],
  [22,366,322,345],[348,377,368,326],[720,380,370,284],[1118,376,330,335],
  [0,760,354,284],[360,762,352,282],[724,735,357,330],[1083,735,365,330]
];
const HELPER_PROPS = [
  [4,0,437,407],[448,22,365,379],[829,5,423,405],
  [14,411,423,407],[448,426,394,368],[855,432,376,368],
  [0,820,470,414],[470,834,350,330],[904,809,300,417]
];
const COSTUMES = [
  R(10,1,308,311),R(314,64,626,276),R(627,42,935,284),R(944,26,1244,286),
  R(10,313,311,618),R(320,314,619,618),R(628,317,937,617),R(946,315,1233,619),
  R(12,628,304,934),R(373,627,566,936),R(624,627,939,930),R(957,627,1244,936),
  R(27,944,286,1245),R(321,970,603,1230),R(618,943,937,1247),R(942,944,1247,1254)
];
const TOOLS = [
  R(21,20,296,308),R(316,2,620,308),R(685,8,886,307),R(944,53,1254,285),
  R(6,326,307,620),R(309,322,618,617),R(624,321,939,618),R(941,318,1249,621),
  R(4,639,300,923),R(309,643,616,922),R(626,631,936,927),R(938,664,1253,900),
  R(53,939,257,1248),R(289,964,623,1230),R(626,970,936,1233),R(938,949,1247,1238)
];
const SCENES = [
  R(43,20,590,612),R(619,64,1254,569),R(0,655,629,1233),R(633,622,1240,1220),
  R(39,15,630,579),R(632,13,1234,581),R(7,646,639,1219),R(654,587,1189,1249)
];
const PROP_RECTS = [
  R(65,25,298,358),R(381,71,708,340),R(775,19,1038,348),R(1095,67,1440,356),
  R(23,393,336,706),R(389,417,696,696),R(767,373,1038,714),R(1101,431,1436,688),
  R(15,773,350,1044),R(387,777,698,1038),R(759,735,1044,1072),R(1099,753,1434,1062),
  R(61,51,312,340),R(401,29,674,344),R(753,21,1034,358),R(1099,81,1418,340),
  R(91,383,282,710),R(421,383,662,704),R(771,403,1014,696),R(1095,391,1424,696),
  R(7,775,352,1038),R(385,743,698,1056),R(724,739,1065,1063),R(1086,753,1444,1078),
  R(61,69,326,360),R(427,47,672,382),R(751,81,1066,370),R(1119,73,1392,378),
  R(67,396,318,725),R(395,410,684,701),R(743,428,1030,697),R(1093,424,1416,699),
  R(35,753,342,1054),R(379,749,700,1054),R(739,735,1036,1056),R(1097,743,1414,1048),
  R(51,25,308,358),R(401,13,680,356),R(739,65,1066,330),R(1101,31,1424,354),
  R(15,425,350,676),R(409,381,688,708),R(743,389,1054,702),R(1125,369,1408,706),
  R(9,771,354,1046),R(373,739,700,1064),R(767,729,1054,1070),R(1111,777,1424,1034)
];
function celRect(index) {
  return [(index%3)*512, Math.floor(index/3)*512, 512, 512];
}
let layouts;
let layoutRequest;

// Shared image cache
const imageCache = new Map();
function getImg(src) {
  let entry = imageCache.get(src);
  if (!entry) {
    const img = new Image();
    entry = {img, loaded:false, failed:false, promise:null};
    entry.promise = new Promise(resolve => {
      img.onload = () => { entry.loaded = true; resolve(img); };
      img.onerror = () => { entry.failed = true; resolve(null); };
    });
    img.src = src;
    imageCache.set(src, entry);
  }
  return entry.loaded ? entry.img : null;
}
function ensureImg(src) {
  getImg(src);
  return imageCache.get(src).promise;
}

const ease = (t, a, b) => {
  const v = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return v * v * (3 - 2 * v);
};
const wave = turns => Math.sin(turns * TAU);
const bell = (t, a, b) => wave(0.5 * ease(t, a, b));

function place(ctx, img, rect, x, y, width, angleDeg = 0, flipX = false) {
  if (!img || !rect) return;
  const [sx, sy, sw, sh] = rect;
  const scale = width / sw;
  ctx.save();
  ctx.translate(x, y);
  if (angleDeg) ctx.rotate(angleDeg * Math.PI / 180);
  ctx.scale(flipX ? -scale : scale, scale);
  ctx.drawImage(img, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh);
  ctx.restore();
}

function stamp(ctx, img, rect, x, y, w, h, angleDeg = 0) {
  if (!img || w < 0.1 || h < 0.1) return;
  const [sx, sy, sw, sh] = rect;
  ctx.save();
  ctx.translate(x, y);
  if (angleDeg) ctx.rotate(angleDeg * Math.PI / 180);
  ctx.drawImage(img, sx, sy, sw, sh, -w / 2, -h / 2, w, h);
  ctx.restore();
}

function drawProp(ctx, code, x, y, size, angleDeg = 0) {
  const rect = PROP_RECTS[code];
  if (!rect) return;
  const img = getImg(`/office-props-${Math.floor(code / 12)}.png`);
  if (!img) return;
  const f = size / Math.max(rect[2], rect[3]);
  stamp(ctx, img, rect, x, y, rect[2] * f, rect[3] * f, angleDeg);
}

function drawEllipse(ctx, color, x, y, rx, ry) {
  if (rx <= 0 || ry <= 0) return;
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawShine(ctx, x, y, r, color) {
  if (r < 0.25) return;
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r * 0.22, y - r * 0.25);
  ctx.lineTo(x + r * 0.8, y);
  ctx.lineTo(x + r * 0.22, y + r * 0.23);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r * 0.22, y + r * 0.25);
  ctx.lineTo(x - r * 0.8, y);
  ctx.lineTo(x - r * 0.22, y - r * 0.25);
  ctx.closePath();
  ctx.fill();
  drawEllipse(ctx, '#fff', x, y, r * 0.14, r * 0.14);
  ctx.restore();
}

function drawSteam(ctx, x, y, t, color) {
  ctx.save();
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';
  for (let i = 0; i < 2; i++) {
    const f = (t * 0.8 + 0.5 * i) % 1;
    const h = y - 13 * f;
    const dx = wave(f) * 4;
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.72 * bell(f, 0, 1);
    ctx.beginPath();
    ctx.moveTo(x, h);
    ctx.bezierCurveTo(x - 5 + dx, h - 4, x + 5 + dx, h - 8, x, h - 12);
    ctx.stroke();
  }
  ctx.restore();
}

function drawTwinkle(ctx, x, y, radius, color) {
  if (radius <= 0) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - radius, y); ctx.lineTo(x + radius, y);
  ctx.moveTo(x, y - radius); ctx.lineTo(x, y + radius);
  ctx.stroke();
  ctx.restore();
}

// Render small cropped thumbnails for props and finish poses
export function renderPropThumb(canvas, id, itemIndex) {
  const i = ROLES.indexOf(id);
  if (i < 0) return;
  const code = i * 4 + itemIndex;
  const src = `/office-props-${Math.floor(code / 12)}.png`;
  ensureImg(src).then(img => {
    if (!img || !canvas.isConnected) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const size = 64;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    const rect = PROP_RECTS[code];
    const f = 52 / Math.max(rect[2], rect[3]);
    stamp(ctx, img, rect, size / 2, size / 2, rect[2] * f, rect[3] * f);
  });
}

export function renderFinishThumb(canvas, id) {
  const i = ROLES.indexOf(id);
  if (i < 0) return;
  const src = '/office-keys-'+id+'.png';
  ensureImg(src).then(img => {
    if (!img || !canvas.isConnected) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = 112, h = 112;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const rect = celRect(5);
    const f = 98 / Math.max(rect[2], rect[3]);
    stamp(ctx, img, rect, w / 2, h / 2 + 2, rect[2] * f, rect[3] * f);
  });
}

// Motion clip loader for character pack emote animations
const clipCache = new Map();
async function loadMotionClip(id, clipNum) {
  const clip = String(clipNum).padStart(2, '0');
  const key = `${id}:${clip}`;
  if (clipCache.has(key)) return clipCache.get(key);
  const promise = (async () => {
    try {
      const url = `/api/pet/motion?id=${id}&clip=${clip}`;
      const res = await fetch(url);
      if (!res.ok) return null;
      const {frames, ms} = await res.json();
      const imgs = new Map();
      await Promise.all([...new Set(frames)].map(async n => {
        const im = new Image();
        im.src = `${url}&frame=${n}`;
        await im.decode();
        imgs.set(n, im);
      }));
      const total = ms.reduce((s, v) => s + v, 0);
      return {frames, ms, imgs, total};
    } catch { return null; }
  })();
  clipCache.set(key, promise);
  return promise;
}

// Live 200x250 Canvas stage replicating desktop DeskHelpers + OfficeTeam + DeskShift
export function createShowcaseStage() {
  let raf = 0;
  let canvas = null;
  let state = {
    id: 'gpt',
    level: 4,
    item: 0,
    mode: 'work', // 'work' | 'finish'
    finishStart: 0,
    clipNum: 0,
    clipStart: 0,
    clipData: null,
    avatarImg: null,
    packsVersion: 1
  };

  function preloadAssets(id, packsVersion) {
    const i = ROLES.indexOf(id);
    const teamIdx = TEAM_IDS.indexOf(id);
    layoutRequest ??= fetch('/desk-layout.json').then(r => r.json()).then(data => { layouts = data; })
      .catch(() => { layoutRequest = null; });
    ensureImg('/workstations.png');
    for (const frame of ['01','02','03','04']) ensureImg(poseUrl(id,frame,packsVersion));
    ensureImg(`/office-props-${Math.floor((i * 4) / 12)}.png`);
    ensureImg(`/office-props-${Math.floor((i * 4 + 3) / 12)}.png`);
    ensureImg('/office-keys-'+id+'.png');
    if (teamIdx < 0) {
      ensureImg('/desk-helpers.png');
      ensureImg('/desk-equipment.png');
    } else {
      ensureImg('/office-friends.png');
      ensureImg('/office-devices.png');
      if (teamIdx === 1) ensureImg('/office-Grok-eclipse.png');
      ensureImg(teamIdx < 4 ? '/office-fantasy-v2.png' : '/office-stories-v2.png');
    }
    // Load avatar/portrait fallback for character body
    const avatarSrc = `/api/pet/portrait?id=${id}&small&v=${packsVersion}`;
    ensureImg(avatarSrc).then(img => {
      if (state.id === id && state.packsVersion === packsVersion) state.avatarImg = img;
    });
  }

  function playClip(id, clipNum) {
    state.clipNum = clipNum;
    state.clipStart = performance.now();
    state.clipData = null;
    if (!clipNum) return;
    loadMotionClip(id, clipNum).then(data => {
      if (state.id === id && state.clipNum === clipNum) {
        state.clipData = data;
      }
    });
  }

  function drawBehind(ctx, id, ms) {
    const teamIdx = TEAM_IDS.indexOf(id);
    if (teamIdx < 0) {
      const helpers = getImg('/desk-helpers.png');
      const eq = getImg('/desk-equipment.png');
      if (id === 'gpt') {
        place(ctx, helpers, HELPER_PROPS[0], 100, 115, 122);
        place(ctx, eq, GEAR[2], 49, 113, 87, -7);
        place(ctx, eq, GEAR[2], 151, 113, 87, 7, true);
      } else if (id === 'deepseek') {
        place(ctx, helpers, HELPER_PROPS[3], 100, 130, 152);
        place(ctx, eq, GEAR[7], 26, 124, 46, -8);
        place(ctx, eq, GEAR[7], 174, 124, 46, 8, true);
      } else if (id === 'gemini') {
        place(ctx, helpers, HELPER_PROPS[6], 100, 130, 167);
        place(ctx, eq, GEAR[10], 33, 111, 54, -12);
        place(ctx, eq, GEAR[11], 167, 111, 54, 14);
      }
      return;
    }
    const fantasy = getImg('/office-fantasy-v2.png');
    const stories = getImg('/office-stories-v2.png');
    if (teamIdx === 1) {
      const sun = getImg('/office-Grok-eclipse.png');
      const phase = ((ms % 6000) * TAU) / 6000;
      const beat = Math.sin(phase * 3);
      const reach = Math.pow(0.5 + 0.5 * Math.cos(phase - 0.52), 8);
      if (sun) place(ctx, sun, [0, 0, sun.naturalWidth, sun.naturalHeight], 101, 127, 154);
      if (fantasy) {
        for (let wing = 0; wing < 2; wing++) {
          ctx.save();
          ctx.translate(100, 161 + beat * 1.2 - 3 * reach);
          if (wing === 1) ctx.scale(-1, 1);
          ctx.rotate((-14 + 4.4 * beat - 4 * reach) * Math.PI / 180);
          ctx.scale(0.259, 0.2);
          ctx.drawImage(fantasy, 619, 64, 318, 505, -318, -445, 318, 505);
          ctx.restore();
        }
      }
      return;
    }
    const art = teamIdx < 4 ? fantasy : stories;
    const widths = [147, 187, 171, 155, 161, 168, 162, 127];
    const centers = [130, 129, 133, 128, 128, 129, 127, 131];
    place(ctx, art, SCENES[teamIdx], teamIdx === 2 ? 103 : 100, centers[teamIdx], widths[teamIdx], teamIdx === 0 ? -22 : teamIdx === 2 ? 6 : 0, teamIdx === 2);
  }

  function drawDevices(ctx, id, level) {
    if (level < 2) return;
    const teamIdx = TEAM_IDS.indexOf(id);
    if (teamIdx >= 0) {
      const devices = getImg('/office-devices.png');
      if (!devices) return;
      const a = TOOLS[2 * teamIdx], b = TOOLS[2 * teamIdx + 1];
      switch (teamIdx) {
        case 0: place(ctx, devices, a, 30, 155, 47, -5); if (level >= 3) place(ctx, devices, b, 168, 158, 54, 4); break;
        case 1: place(ctx, devices, a, 170, 146, 44, 9); if (level >= 3) place(ctx, devices, b, 34, 162, 60, -11); break;
        case 2: place(ctx, devices, a, 30, 140, 52, -10); if (level >= 3) place(ctx, devices, b, 169, 157, 55, 8); break;
        case 3: place(ctx, devices, a, 164, 143, 58, 11); if (level >= 3) place(ctx, devices, b, 33, 153, 54); break;
        case 4: place(ctx, devices, a, 165, 161, 50); if (level >= 3) place(ctx, devices, b, 32, 161, 54); break;
        case 5: place(ctx, devices, a, 31, 144, 55, -6); if (level >= 3) place(ctx, devices, b, 165, 157, 59, 10); break;
        case 6: place(ctx, devices, a, 173, 144, 37, 14); if (level >= 3) place(ctx, devices, b, 39, 159, 55, -8); break;
        case 7: place(ctx, devices, a, 37, 157, 52, -12); if (level >= 3) place(ctx, devices, b, 169, 161, 51, 7); break;
      }
      return;
    }
    const eq = getImg('/desk-equipment.png');
    if (!eq) return;
    if (id === 'gpt') {
      if (level >= 4) {
        place(ctx, eq, GEAR[3], 31, 120, 51, -14);
        place(ctx, eq, GEAR[3], 169, 120, 51, 14, true);
      }
      place(ctx, eq, GEAR[0], 33, 150, 55, -5);
      if (level >= 3) place(ctx, eq, GEAR[1], 167, 149, 44);
    } else if (id === 'deepseek') {
      place(ctx, eq, GEAR[4], 167, 147, 48, 5);
      if (level >= 3) {
        place(ctx, eq, GEAR[5], 34, 152, 61, -3);
        place(ctx, eq, GEAR[6], level >= 4 ? 151 : 42, level >= 4 ? 81 : 108, 47, -8, level < 4);
      }
    } else if (id === 'gemini') {
      place(ctx, eq, GEAR[8], 33, 149, 55, -9);
      if (level >= 3) place(ctx, eq, GEAR[9], 167, 150, 62, 3);
    }
  }

  function drawLifeItem(ctx, i, item, layout, lifting, clock) {
    const code = 4 * i + item;
    const [x, bottom, size, angle] = layout.items[item];
    if (code === 18) return drawProp(ctx, code, x, bottom, size, angle);
    if (lifting && layout.pickup === item) return;
    const rect = PROP_RECTS[code], f = size / Math.max(rect[2], rect[3]);
    const flat = [20,29,30,42].includes(code);
    const w = rect[2] * f, h = rect[3] * f * (flat ? .55 : 1);
    const foot = w * (flat ? .94 : .68);
    ctx.save();
    drawEllipse(ctx, 'rgba(47,32,53,.165)', x+4, bottom-1, w/2, 5);
    drawEllipse(ctx, 'rgba(47,32,53,.38)', x, bottom-2, foot/2, 3);
    if ([1,6,16,21,26,37].includes(code)) {
      drawEllipse(ctx,'rgba(63,39,61,.69)',x,bottom-.5,(foot+9)/2,4.5);
      drawEllipse(ctx,'rgba(252,217,152,.84)',x,bottom-2.5,(foot+9)/2,3.5);
    }
    ctx.restore();
    ctx.save();
    ctx.beginPath(); ctx.rect(0,0,512,layout.bay[3]); ctx.clip();
    stamp(ctx,getImg('/office-props-'+Math.floor(code/12)+'.png'),rect,
      x,bottom-h/2,w,h,angle);
    ctx.restore();
    if ([1,21,26].includes(code)) {
      ctx.save(); ctx.translate(x,bottom-h+8); ctx.scale(2,2);
      drawSteam(ctx,0,0,clock,'#708090'); ctx.restore();
    }
  }

  function drawDesk(ctx, id, i, t, item, lifting, clock) {
    const stations = getImg('/workstations.png');
    if (!stations) return;
    const [dx, dy] = workstations[id].tile;
    const width = (i === 4 || i === 10) ? 154 : 168;
    const layout = layouts?.[id];
    ctx.save();
    ctx.translate(100-width/2, 222-width/2);
    ctx.scale(width/512,width/512);
    if (!layout) {
      ctx.drawImage(stations,dx,dy,512,256,0,0,512,256);
      ctx.restore();
      return;
    }
    const [a,b,back,lip,sample] = layout.bay;
    const replace = i !== 4 || item !== 2;
    const lid = {0:[172,368,134],1:[165,349,132],8:[187,356,131]}[i];
    const fold = lid ? ease(t,.22,.96) : 0;
    // Clip before drawing, so clearing an occupied spot never erases the character.
    ctx.save();
    ctx.beginPath(); ctx.rect(0,0,512,256);
    if (replace) ctx.rect(a,0,b-a,lip);
    if (i === 2) ctx.rect(337,0,80,146);
    if (fold > 0) ctx.rect(lid[0],0,lid[1]-lid[0],lid[2]);
    if (i === 0 && lifting) ctx.rect(54,0,110,129);
    if (i === 3 && lifting) ctx.rect(340,82,57,38);
    if (i === 5) ctx.rect(0,0,lifting?177:10,lifting?121:113);
    ctx.clip('evenodd');
    ctx.drawImage(stations,dx,dy,512,256,0,0,512,256);
    ctx.restore();
    const surface = (x,end,y,strip) => ctx.drawImage(stations,dx+strip,dy+y-26,2,26,x,y-26,end-x,26);
    if (replace && i !== 2) ctx.drawImage(stations,dx+sample,dy+back-1,2,lip-back+1,a,back-1,b-a,lip-back+1);
    if (i === 2) {
      ctx.drawImage(stations,dx+311,dy+132,11,20,337,132,151,20);
      ctx.save();
      ctx.beginPath(); ctx.rect(337,0,80,101); ctx.rect(337,101,55,45); ctx.clip();
      ctx.drawImage(stations,dx+337,dy,120,146,337,0,80,146);
      ctx.restore();
      ctx.fillStyle='#ffa3df'; ctx.fillRect(410,146,67,2);
    }
    if (fold > 0) {
      const [l,r,y] = lid;
      surface(l,r,y,sample);
      const h = y*Math.cos(fold*Math.PI/2), closed = ease(fold,.69,.91);
      ctx.save();
      if (closed < 1) {
        ctx.globalAlpha = 1-closed;
        ctx.drawImage(stations,dx+l,dy,r-l,y,l,y-h,r-l,h);
      }
      if (closed > 0) {
        const x=l+9, top=y-17, w=r-l-18;
        const tint=ctx.createLinearGradient(0,top,0,top+18);
        tint.addColorStop(0,i===0?'#fbf4ff':i===1?'#7be8ff':'#ffa58c');
        tint.addColorStop(1,i===0?'#8b6bab':i===1?'#1876a5':'#a33240');
        ctx.globalAlpha = closed;
        drawEllipse(ctx,'rgba(48,30,60,.33)',x+w/2,y,w/2+6,5);
        ctx.fillStyle=tint; ctx.strokeStyle='#2e1c39'; ctx.lineWidth=2.8;
        ctx.beginPath(); ctx.roundRect(x,top,w,18,7); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x+4,top+12); ctx.lineTo(x+w-4,top+12); ctx.stroke();
        ctx.lineWidth=1.8; ctx.strokeStyle='#fff';
        ctx.beginPath(); ctx.moveTo(x+9,top+5); ctx.lineTo(x+w-9,top+5); ctx.stroke();
        drawEllipse(ctx,'#ffe383',x+w-17.5,top+14.5,3.5,1.5);
      }
      ctx.restore();
    }
    if (lifting && i===0) surface(54,164,129,sample);
    if (lifting && i===3) {
      drawEllipse(ctx,'#4c271d',365,118.5,31,6.5);
      drawEllipse(ctx,'#fff0d7',365,118,29,5);
      drawEllipse(ctx,'#dea55f',365,117.5,16,2.5);
    }
    if (i === 7 && t > 2) for (let j=0;j<3;j++)
      drawShine(ctx,146+110*j,166,14*bell(t,2.1+j*.28,2.5+j*.28),'#9370db');
    drawLifeItem(ctx,i,item,layout,lifting,clock);
    ctx.restore();
  }

  // The desktop and gallery read the same sequence of hand-drawn cels and body offsets.
  function finishFrame(id, layout, t) {
    if (t<0 || !layout?.track) return null;
    const sheet=getImg('/office-keys-'+id+'.png');
    if (!sheet || sheet.naturalWidth!==1536 || sheet.naturalHeight!==1024) return null;
    const {track,size}=layout;
    const ms=t*1000;
    let k=0;
    while (k+1<track.length && ms>=track[k+1][0]) k++;
    const a=track[k], b=track[k+1] || a;
    const f=b[0]>a[0] ? ease(ms,a[0],b[0]) : 0;
    const at=col=>a[col]+(b[col]-a[col])*f;
    return {sheet,cel:a[1],size,x:100+at(2),y:184+at(3)-.95*wave(t*.55),angle:at(4)};
  }

  function drawFinish(ctx, {sheet,cel,size,x,y,angle}, outline) {
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(angle*Math.PI/180);
    ctx.translate(-size/2,-.90*size);
    if (outline) {
      ctx.beginPath();
      for (let k=0;k<outline.length;k+=2) ctx.lineTo(outline[k]*size/512,outline[k+1]*size/512);
      ctx.closePath();
      ctx.clip();
    }
    ctx.drawImage(sheet,...celRect(cel),0,0,size,size);
    ctx.restore();
  }

  function drawHelper(ctx, id, level, ms) {
    const cycle = (ms % 6000) / 6000;
    const teamIdx = TEAM_IDS.indexOf(id);
    if (teamIdx < 0) {
      const helpers = getImg('/desk-helpers.png');
      if (!helpers) return;
      if (id === 'gpt') {
        if (level >= 4) place(ctx, helpers, HELPER_PROPS[2], 175, 199, 47, -7);
        const lift = 4 + 3 * wave(3 * cycle) + 1.4 * wave(9 * cycle - 0.18);
        drawEllipse(ctx, 'rgba(90,44,119,0.26)', 27, 222, 17 - lift * 0.45, 2.4);
        place(ctx, helpers, HELPER_PROPS[1], 29, 200 - lift, 43, 4 * wave(9 * cycle));
      } else if (id === 'deepseek') {
        if (level >= 4) place(ctx, helpers, HELPER_PROPS[5], 175, 204, 47);
        const t = cycle + 0.125;
        const radius = level >= 4 ? 56 : 71;
        const x = (level >= 4 ? 85 : 100) - radius * wave(t + 0.25);
        const y = 200 + 5 * wave(t * 2) - 2 * wave(t);
        const left = wave(t) < 0;
        for (let k = 0; k < 3; k++) {
          const age = (t * 6 + k / 3) % 1;
          const bx = x + (left ? 1 : -1) * (16 + age * 12);
          if (bx > 4 && bx < 196) {
            ctx.save();
            ctx.strokeStyle = `rgba(79,188,247,${0.88 * (1 - age)})`;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.arc(bx, 198 - age * 18, 1.5 + age * 1.5, 0, TAU);
            ctx.stroke();
            ctx.restore();
          }
        }
        place(ctx, helpers, HELPER_PROPS[4], x, y, 42, 6 * wave(2 * t + 0.25), left);
      } else if (id === 'gemini') {
        if (level >= 4) place(ctx, helpers, HELPER_PROPS[8], 178, 200, 35);
        const lift = 10 + 7 * wave(3 * cycle);
        const x = 26 + 3 * wave(2 * cycle), y = 202 - lift;
        drawEllipse(ctx, 'rgba(108,69,210,0.25)', x, 222, 17 - lift * 0.42, 2.6);
        ctx.save();
        ctx.strokeStyle = 'rgba(84,218,255,0.6)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(x, 220 + wave(6 * cycle), 11, 2, 0, 0, TAU);
        ctx.stroke();
        ctx.restore();
        place(ctx, helpers, HELPER_PROPS[7], x, y, 43, 6 * wave(cycle * 3 + 0.12));
      }
      return;
    }
    const friends = getImg('/office-friends.png');
    if (!friends) return;
    if (level >= 4 && ![0, 1, 4, 5].includes(teamIdx)) {
      const extra = COSTUMES[8 + teamIdx];
      const w = Math.min(44, (47 * extra[2]) / extra[3]);
      place(ctx, friends, extra, 175, 201, w);
    }
    switch (teamIdx) {
      case 0: { // TeaRabbit
        const hop = Math.max(0, wave(cycle * 3));
        drawEllipse(ctx, 'rgba(130,61,38,0.24)', 27, 223, 14 - 4 * hop, 2);
        place(ctx, friends, COSTUMES[0], 27, 201 - 8 * hop * hop, 42, 3 * wave(cycle * 3));
        drawSteam(ctx, 13, 184 + 3 * wave(cycle * 3), ms / 1000, '#f9ae84');
        break;
      }
      case 1: { // Raven
        const x = 35 + 5 * wave(cycle * 2), y = 193 + 6 * wave(4 * cycle);
        const scan = 14 * wave(cycle * 3);
        ctx.save();
        ctx.fillStyle = 'rgba(255,151,19,0.32)';
        ctx.beginPath();
        ctx.moveTo(x, y + 4); ctx.lineTo(x + scan - 8, 219); ctx.lineTo(x + scan + 8, 219);
        ctx.closePath(); ctx.fill();
        ctx.restore();
        place(ctx, friends, COSTUMES[1], x, y, 55, 8 * wave(cycle * 2));
        break;
      }
      case 2: { // Koi
        const u = cycle + 0.06;
        const garden = level >= 4;
        const x = (garden ? 86 : 100) - (garden ? 54 : 68) * wave(u + 0.25);
        const y = 201 + 5 * wave(2 * u);
        const rev = wave(u) < 0;
        for (let k = 0; k < 3; k++) {
          const p = (cycle * 5 + k / 3) % 1;
          const bx = x + (rev ? 1 : -1) * (18 + 12 * p);
          if (bx > 4 && bx < 196) drawEllipse(ctx, `rgba(45,210,207,${0.86 * (1 - p)})`, bx, y - 14 * p, 2, 2);
        }
        place(ctx, friends, COSTUMES[2], x, y, 41 + 10 * Math.min(1, Math.abs(wave(u)) * 4), 4 * wave(4 * cycle), rev);
        break;
      }
      case 3: { // Star
        const x = 43 + 19 * wave(cycle), y = 190 + 9 * wave(2 * cycle);
        for (let k = 1; k <= 4; k++) {
          const u = cycle - k * 0.046;
          drawTwinkle(ctx, 43 + 19 * wave(u), 190 + 9 * wave(2 * u), 5 - k, `rgba(255,171,13,${1 - 0.14 * k})`);
        }
        place(ctx, friends, COSTUMES[3], x, y, 43, 13 * wave(cycle * 3));
        break;
      }
      case 4: { // Archivist fox
        const hit = Math.pow(Math.max(0, wave(3 * cycle)), 4);
        place(ctx, friends, COSTUMES[4], 29, 201 + hit, 41, 2 * wave(cycle * 3));
        const x = level >= 4 ? 60 : 55, y = (level >= 4 ? 202 : 208) - 10 * (1 - hit);
        place(ctx, friends, COSTUMES[12], x, y, level >= 4 ? 32 : 21);
        if (hit > 0.5) drawTwinkle(ctx, x + 12, 216, 4 * hit, '#9370db');
        break;
      }
      case 5: { // Director penguin
        const close = Math.max(0, wave(cycle * 4));
        const x = level >= 4 ? 60 : 53;
        place(ctx, friends, COSTUMES[5], 25, 201 + 1.8 * wave(cycle * 4), 42, -4 * wave(cycle * 2));
        place(ctx, friends, COSTUMES[13], x, level >= 4 ? 205 : 209, level >= 4 ? 36 : 28, -22 * close);
        break;
      }
      case 6: { // Bird
        const jump = Math.max(0, wave(6 * cycle));
        drawEllipse(ctx, 'rgba(215,24,110,0.26)', 29, 222, 14 - 5 * jump, 2);
        place(ctx, friends, COSTUMES[6], 29, 200 - 10 * jump, 43, 7 * wave(3 * cycle));
        for (let k = 0; k < 2; k++) {
          const u = (cycle * 4 + k * 0.5) % 1;
          const x = 49 + 10 * u + 3 * wave(u), y = 202 - 32 * u;
          drawEllipse(ctx, `rgba(198,47,124,${Math.sin(u * Math.PI)})`, x, y, 2.7, 2);
        }
        break;
      }
      case 7: { // Hamster
        place(ctx, friends, COSTUMES[7], 27, 199 + 1.2 * wave(cycle * 6), 43, 2 * wave(3 * cycle));
        const x = 35 + 4 * wave(cycle * 3), y = 210 + 1.5 * wave(cycle * 15), dx = 9 + 2 * wave(cycle * 6);
        ctx.save();
        ctx.strokeStyle = '#ffd700'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x + 1, y - 1); ctx.lineTo(x + dx, y - 13); ctx.stroke();
        ctx.restore();
        break;
      }
    }
  }

  function poseUrl(id,frame,version) {
    return '/api/pet/portrait?id='+id+'&pose='+frame+'&v='+version;
  }

  function drawCharacterBody(ctx, id, now, frame) {
    const clip = state.clipData;
    if (state.mode === 'work' && clip && clip.total > 0 && now - state.clipStart < Math.max(1140,clip.total)) {
      let pos = (now - state.clipStart) % clip.total;
      let idx = 0;
      while (idx < clip.ms.length - 1 && pos >= clip.ms[idx]) {
        pos -= clip.ms[idx++];
      }
      const frameImg = clip.imgs.get(clip.frames[idx]);
      if (frameImg) {
        ctx.drawImage(frameImg, 20, 61, 160, 160);
        return;
      }
    }
    const still = getImg(poseUrl(id,frame,state.packsVersion));
    if (still) {
      ctx.drawImage(still,20,61,160,160);
      return;
    }
    if (state.avatarImg) {
      const bob = Math.sin(now / 700) * 1.6;
      ctx.drawImage(state.avatarImg, 24, 62 + bob, 152, 152);
      return;
    }
    // Clean stylized placeholder if no character pack is installed
    const color = members[id][1];
    const bob = Math.sin(now / 700) * 1.8;
    ctx.save();
    ctx.translate(100, 138 + bob);
    drawEllipse(ctx, color, 0, -24, 34, 32);
    drawEllipse(ctx, '#fff3e1', 0, -18, 25, 23);
    drawEllipse(ctx, '#302f52', -9, -18, 3, 4.5);
    drawEllipse(ctx, '#302f52', 9, -18, 3, 4.5);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(-24, 8, 48, 42, 14);
    ctx.fill();
    ctx.restore();
  }

  function renderFrame(now) {
    if (!canvas || !canvas.isConnected) {
      raf = 0;
      return;
    }
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = 200, H = 240;
    const cw = Math.round(W * dpr * 1.8), ch = Math.round(H * dpr * 1.8);
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(cw / W, 0, 0, ch / H, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const {id, level, item, mode} = state;
    const i = ROLES.indexOf(id);
    const layout = layouts?.[id];
    const t = mode === 'finish' && layout ? Math.max(0,(now-state.finishStart)/1000) : -1;
    const frame=finishFrame(id,layout,t);
    const nap=i===10 && frame?.cel===5;
    const clock = t<0 ? now : now-760*(t-.82*(1-Math.exp(-t/.82)));

    if (level === 4 && t < 1.18) {
      const fade = ease(t,.16,1.18);
      ctx.save();
      ctx.globalAlpha = 1-fade;
      ctx.translate(0,-6*fade);
      drawBehind(ctx,id,clock);
      ctx.restore();
    }
    ctx.save();
    ctx.beginPath(); ctx.rect(0,0,200,202); ctx.clip();
    if (!frame) {
      drawCharacterBody(ctx,id,now,t<0 ? (Math.floor(clock/230)%2 ? '04':'03') : '01');
    } else if (!nap) drawFinish(ctx,frame);
    ctx.restore();

    if (level>1 && t<.78) {
      const fade = ease(t,.07,.78);
      ctx.save();
      ctx.globalAlpha = 1-fade;
      ctx.translate(0,9*fade);
      drawDevices(ctx,id,level);
      ctx.restore();
    }
    drawDesk(ctx,id,i,t,item,frame?.cel>=2,clock/1000);
    if (nap) drawFinish(ctx,frame);
    else if (frame && layout.front?.[frame.cel]) drawFinish(ctx,frame,layout.front[frame.cel]);
    ctx.save();
    ctx.beginPath(); ctx.rect(0,0,200,229); ctx.clip();
    drawHelper(ctx,id,level,clock);
    ctx.restore();

    raf = requestAnimationFrame(renderFrame);
  }

  function startLoop() {
    if (!raf && canvas && canvas.isConnected) {
      raf = requestAnimationFrame(renderFrame);
    }
  }

  return {
    mount(el, opts) {
      canvas = el;
      const roleChanged = state.id !== opts.id;
      if (roleChanged || opts.packsVersion !== state.packsVersion) state.avatarImg = null;
      Object.assign(state, opts);
      preloadAssets(state.id, state.packsVersion);
      if (roleChanged || opts.clipNum !== undefined) {
        playClip(state.id, state.clipNum);
      }
      startLoop();
    },
    set(patch) {
      const roleChanged = patch.id && patch.id !== state.id;
      Object.assign(state, patch);
      if (roleChanged) {
        state.avatarImg = null;
        preloadAssets(state.id, state.packsVersion);
      }
      if (patch.clipNum !== undefined) {
        playClip(state.id, state.clipNum);
      }
      startLoop();
    },
    stop() {
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
      canvas = null;
    }
  };
}

export function workClipInfo(id, level) {
  const data = showcaseData[id];
  const clipNum = data.workClips[Math.max(0, Math.min(3, level - 1))];
  const [title, line] = reactions[id][clipNum - 1] || ['', ''];
  return {clipNum, title, line};
}
