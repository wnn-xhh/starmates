import {members} from './members.js';
import {scripts} from './pair-scripts.js';
import {performanceFor} from './duets.js';

const spaces={tea:'tea',cart:'handoff',snacks:'snack',board:'join',printer:'print',party:'highfive'};
const byId=new Map();
for(const [i,entry] of scripts.entries()){
  const id=[entry.a,entry.b].sort().join('-');
  byId.set(id,{...entry,id,number:i+1,tier:'full',open:entry.scripts.chat.map(lines=>lines[0])});
}
export const pairs=[...byId.values()];
export function pairing(a,b){return byId.get([a,b].sort().join('-'));}
export const moments={join:'打招呼',chat:'搭档日常',help:'搭把手',handoff:'接力',farewell:'道别',celebrate:'庆祝'};

// Only explicit address slots change as the two partners grow closer.
function linesFor(p,k,scene,level){
  const ids=[p.a,p.b];
  return p.scripts[scene][k].map((text,i)=>{
    const speaker=k^i;
    const nick=p.nick[speaker];
    const target=level>=2?nick:members[ids[1-speaker]][0];
    return text.replaceAll('@',target);
  });
}

const goodbye={gpt:1,claude:9,deepseek:5,gemini:9,grok:9,doubao:1,minimax:9,qwen:9,kimi:5,glm:9,intern:2};

// Scripts have a stable identity in both directions. Neither previews nor
// encounters read or write task text, relationship counters or unlock state.
// The authored pose order stays chronological in both directions. Mirroring
// both characters together preserves the grip, eyelines, and ownership of props.
// Absolute exposure starts in milliseconds. Short contact frames are bracketed
// by longer holds for anticipation, recognition, and the final reaction.
const takes={
  1:[2080,2390,2620,2880,3120,3310,3590,3770,4020,4250,4480,4890], // rival toast
  2:[2070,2410,2610,2870,3140,3350,3610,3810,4070,4380,4580,4950], // tail delivery
  3:[2050,2440,2650,2940,3150,3340,3530,3710,3910,4280,4530,4930], // star pounce
  4:[2070,2420,2620,2840,3140,3350,3560,3940,4150,4360,4730,4940], // challenge
  5:[2030,2370,2580,2810,3110,3310,3570,3770,4140,4390,4600,4950],
  6:[2010,2360,2560,2800,3000,3290,3580,3860,4070,4360,4730,4940],
  7:[2060,2400,2610,2820,3020,3390,3650,3850,4170,4380,4580,4950],
  8:[2110,2390,2610,2880,3090,3320,3680,3930,4170,4460,4680,4940], // clap and bow
  9:[2040,2380,2590,2830,3150,3360,3570,3780,4150,4360,4570,4940],
  10:[2040,2380,2580,2830,3040,3240,3530,3900,4100,4380,4590,4950],
  11:[1990,2330,2540,2810,3020,3230,3500,3840,4050,4400,4740,4950],
  12:[2080,2450,2700,2950,3190,3420,3620,3820,4000,4270,4600,4930],
  13:[2020,2360,2570,2780,3130,3340,3670,3880,4120,4400,4610,4950],
  14:[2040,2380,2590,2850,3190,3400,3620,3820,4150,4360,4570,4940],
  15:[1990,2320,2520,2840,3170,3420,3620,3930,4130,4400,4600,4960],
  16:[2060,2400,2600,2820,3030,3390,3660,3970,4170,4380,4750,4950],
  17:[2010,2350,2660,2930,3170,3390,3660,3940,4170,4420,4660,4930], // pour and inspect
  18:[2060,2410,2610,2830,3040,3310,3590,3800,4080,4360,4730,4940],
  19:[2030,2370,2570,2830,3040,3250,3610,3920,4130,4490,4700,4950],
  20:[2100,2410,2650,2900,3170,3380,3600,3820,4030,4240,4520,4890],
  21:[2090,2430,2640,2870,3180,3390,3600,3810,4120,4360,4570,4940],
  22:[2010,2340,2540,2780,3100,3310,3660,3930,4130,4390,4600,4960],
  23:[2020,2410,2670,2960,3200,3390,3610,3790,3970,4250,4560,4920], // fish jumps
  24:[2060,2400,2600,2850,3170,3380,3600,3800,4160,4380,4590,4950],
  25:[1990,2330,2540,2850,3140,3420,3630,3950,4160,4370,4740,4950],
  26:[2030,2370,2580,2830,3100,3310,3570,3770,4120,4370,4580,4950],
  27:[2060,2410,2660,2870,3080,3300,3510,3720,3990,4350,4560,4940],
  28:[2050,2440,2690,2910,3130,3360,3580,3890,4060,4230,4460,4870], // tug, release, landing
  29:[2080,2430,2650,2890,3110,3380,3610,4040,4290,4510,4750,5020],
  30:[2030,2360,2560,2780,3110,3310,3650,3860,4150,4410,4610,4960],
  31:[2050,2390,2600,2850,3160,3370,3580,3790,4130,4390,4600,4940],
  32:[2090,2420,2660,2890,3090,3310,3670,3880,4050,4230,4410,4660], // ears, jump, landing
  33:[2070,2390,2640,2860,3170,3390,3570,3750,3960,4160,4460,4890],
  34:[2060,2460,2730,2980,3290,3490,3720,4030,4250,4530,4740,4990],
  35:[2050,2390,2590,2850,3140,3350,3560,3760,4130,4380,4580,4950],
  36:[2010,2340,2540,2820,3020,3360,3620,3820,4100,4400,4760,4960],
  37:[2060,2410,2610,2870,3250,3450,3670,3880,4090,4360,4560,4940], // stamp
  38:[2040,2380,2590,2820,3150,3350,3570,3780,4080,4370,4580,4950],
  39:[2070,2420,2630,2850,3060,3360,3580,3790,4090,4340,4550,4940],
  40:[2050,2390,2600,2850,3110,3310,3610,3930,4130,4360,4570,4950],
  41:[2000,2330,2530,2770,3120,3330,3620,3830,4140,4410,4620,4960],
  42:[2030,2370,2570,2850,3120,3330,3600,3810,4090,4380,4580,4950],
  43:[2020,2350,2560,2770,3080,3280,3620,3820,4170,4400,4600,4960],
  44:[2080,2420,2620,2870,3140,3340,3620,3990,4190,4410,4610,4950],
  45:[2010,2350,2550,2760,3110,3320,3660,3860,4150,4390,4590,4950],
  46:[2040,2370,2570,2830,3190,3390,3670,3870,4150,4400,4600,4960],
  47:[2050,2410,2620,2840,3170,3380,3600,3810,4030,4330,4540,4930],
  48:[1990,2310,2530,2780,3010,3250,3480,3890,4240,4530,4740,5010], // held breath
  49:[2070,2410,2610,2850,3160,3360,3600,3800,4110,4390,4600,4950],
  50:[2020,2360,2560,2830,3150,3350,3630,3830,4180,4420,4620,4950],
  51:[2040,2380,2590,2820,3120,3330,3580,3780,4130,4370,4580,4950],
  52:[2030,2370,2570,2790,3120,3330,3640,3840,4140,4420,4630,4960],
  53:[2070,2410,2610,2870,3190,3390,3590,3800,4070,4390,4590,4960],
  54:[2030,2350,2580,2860,3080,3330,3610,3830,4090,4280,4460,4910],
  55:[2020,2360,2560,2840,3120,3330,3580,3790,4150,4400,4600,4950]
};
export function partnerTake(p,from){
  const first=from===p.a;
  const times=takes[p.number].map((t,i)=>
    t+(first?0:Math.max(0,120-i*24)));
  return {pair:p.number,left:p.a,reverse:false,times,until:5440};
}
export function encounter(scene,from,to,level=1){
  const p=pairing(from,to);
  if(!p||!Object.hasOwn(moments,scene))return;
  const k=from===p.a?0:1;
  const kind=scene==='celebrate'?'highfive':scene==='chat'?spaces[p.facility]:
    scene==='help'?p.help[k]:scene;
  const personal=scene==='chat'||scene==='farewell';
  const beats=[from,to].map((id,i)=>{
    const beat=performanceFor(kind==='farewell'?'join':kind,id,!i);
    if(scene==='chat'){
      const [cue,feature,response]=[...p.moves[i^k]].map(Number);
      return {...beat,cue,feature,response,hold:(i?3100:2600)+beat.lead,
        exit:(i?4690:4420)+beat.lead};
    }
    const track=p.cues[scene][k];
    beat.cue=Number(track[2*i]);
    beat.response=Number(track[2*i+1]);
    if(scene==='farewell'){
      // Let the departing partner say goodbye first. The listener reacts
      // after the wave, then returns to their own activity.
      beat.feature=goodbye[id];
      beat.hold=(i?3400:2600)+beat.lead;
      beat.exit=(i?4700:4420)+beat.lead;
    }
    return beat;
  });
  const take=scene==='chat'?{duet:partnerTake(p,from)}:{};
  return {...take,pairId:p.id,scene,kind,personal,beats,lines:linesFor(p,k,scene,level)};
}
